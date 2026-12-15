"""
===============================================================================
🎙️ GIỌNG ĐĂNG LOCAL GPU SIDECAR — MÁY CHỦ FASTAPI + WEBSOCKET + LAN QR (v182-W2)
(scripts/giong-dang-server/server.py)
===============================================================================
Chạy cục bộ tại `0.0.0.0:7865`:
  - PC truy cập thẳng qua `http://127.0.0.1:7865`
  - Điện thoại cùng Wi-Fi quét mã QR hoặc nhập `http://<LAN-IP>:7865` trong Tab 4
    của `Mod 55 — Giọng Đăng`!
===============================================================================
"""
from __future__ import annotations

import asyncio
from contextlib import asynccontextmanager
import json
import os
import re
import secrets
import shutil
import subprocess
import sys
import threading
import time
import urllib.request
from pathlib import Path
from typing import Dict, List, Optional, Set

from fastapi import FastAPI, File, Form, HTTPException, Request, UploadFile, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, Response, StreamingResponse

from audio_pipeline import (
    analyze_voice_acoustic_passport,
    encode_mono_f32_to_wav_bytes,
    get_active_mp3_decoder_name,
    ingest_reference_clip,
    load_profile_reference_bank,
    probe_mp3_decoder,
)
from config import (
    DEFAULT_HOST,
    DEFAULT_PORT,
    HardwareProfile,
    SERVER_VERSION,
    VOICE_BANK_DIR,
    detect_hardware_profile,
    get_process_memory_mb,
)


def _safe_id(raw_id: str) -> str:
    cleaned = re.sub(r"[^a-zA-Z0-9._-]+", "_", str(raw_id or "default")).strip("_")
    return (cleaned or "default")[:96]


# v220: Mở cổng :7865 tức thì (< 500ms)! Chuyển toàn bộ dò phần cứng & nạp mô hình nặng
# sang tác vụ nền bên trong FastAPI lifespan để /health phản hồi ngay với stage & progress!
hw_profile: HardwareProfile = HardwareProfile(
    gpu_name="Đang dò phần cứng...",
    vram_total_mb=0,
    driver_version="",
    driver_cuda_max="",
    torch_available=False,
    torch_cuda_ready=False,
    device="cpu",
    fp16_enabled=False,
    sequential_offload=True,
    driver_upgrade_hint="",
    ffmpeg_available=False,
    lan_ips=[],
)
orchestrator = None
ocr_icr_engine = None
_boot_ready_event: Optional[asyncio.Event] = None
_boot_state: Dict[str, object] = {
    "ready": False,
    "stage": "starting",
    "progress": 10,
    "error": "",
}


async def _ensure_subsystems_ready(timeout: float = 35.0) -> None:
    if orchestrator is not None and ocr_icr_engine is not None and _boot_state.get("ready"):
        return
    ev = _boot_ready_event
    if ev is not None:
        try:
            await asyncio.wait_for(ev.wait(), timeout=timeout)
        except asyncio.TimeoutError:
            pass
    if orchestrator is None:
        raise HTTPException(
            status_code=503,
            detail="Trạm Giọng Đăng đang khởi động mô hình âm thanh — vui lòng thử lại sau 2 giây.",
        )


def _init_subsystems_sync() -> None:
    global hw_profile, orchestrator, ocr_icr_engine
    from engines import VoiceEngineOrchestrator
    from ocr_icr_engine import LocalVietnameseIcrEngine

    _boot_state["stage"] = "detecting_hardware"
    _boot_state["progress"] = 25
    probe_mp3_decoder()
    detected = detect_hardware_profile()
    hw_profile = detected

    _boot_state["stage"] = "init_engines"
    _boot_state["progress"] = 55
    orch = VoiceEngineOrchestrator(detected)
    icr = LocalVietnameseIcrEngine(detected.device)
    orchestrator = orch
    ocr_icr_engine = icr

    from job_queue_sqlite import AutonomousJobQueue

    _boot_state["stage"] = "loading_models"
    _boot_state["progress"] = 78
    global job_queue
    job_queue = AutonomousJobQueue(orchestrator_getter=lambda: orchestrator)
    job_queue.recover_on_startup(max_age_days=7.0)
    _boot_state["ready"] = True
    print(f"[HW] GPU: {hw_profile.gpu_name} | VRAM: {hw_profile.vram_total_mb} MB | Device: {hw_profile.device.upper()}", flush=True)
    for ip in hw_profile.lan_ips:
        print(f"[LAN]    http://{ip}:{DEFAULT_PORT}", flush=True)


async def _background_boot_pipeline() -> None:
    try:
        await asyncio.to_thread(_init_subsystems_sync)
        if _boot_ready_event is not None:
            _boot_ready_event.set()
        if orchestrator is not None:
            await asyncio.to_thread(orchestrator.warmup_default_models)
        if job_queue is not None and job_queue.get_active_job_count() > 0:
            job_queue._ensure_runner_started()
        _boot_state["stage"] = "ready"
        _boot_state["progress"] = 100
    except Exception as exc:
        _boot_state["error"] = str(exc)
        _boot_state["stage"] = "degraded"
        if _boot_ready_event is not None:
            _boot_ready_event.set()


@asynccontextmanager
async def _app_lifespan(_app: FastAPI):
    global _boot_ready_event
    _boot_ready_event = asyncio.Event()
    asyncio.create_task(_background_boot_pipeline())
    threading.Thread(target=_start_cloudflared_tunnel_worker, daemon=True, name="gd-cloudflared").start()
    try:
        yield
    finally:
        proc = _tunnel_state.get("proc")
        if proc is not None:
            try:
                proc.terminate()
            except Exception:
                pass

# v207: Mã PIN 6 số bảo vệ đường hầm HTTPS công khai (localhost 127.0.0.1 miễn PIN để giữ tương thích ngược 100%)
BRIDGE_PIN = str(os.environ.get("GD_BRIDGE_PIN") or f"{secrets.randbelow(900000) + 100000}").strip()
_tunnel_state: Dict[str, object] = {
    "url": "",
    "status": "starting",
    "error": "",
    "proc": None,
}
_CLOUDFLARED_WIN_URL = "https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-windows-amd64.exe"
_CLOUDFLARED_LINUX_URL = "https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-linux-amd64"


def _resolve_cloudflared_binary() -> Optional[str]:
    existing = shutil.which("cloudflared")
    if existing:
        return existing
    base_dir = Path(os.environ.get("LOCALAPPDATA") or Path.home() / ".giongdang_local_ai") / "GiongDangLocalAI"
    base_dir.mkdir(parents=True, exist_ok=True)
    bin_name = "cloudflared.exe" if sys.platform == "win32" else "cloudflared"
    target = base_dir / bin_name
    if target.exists() and target.stat().st_size > 5_000_000:
        return str(target)
    try:
        dl_url = _CLOUDFLARED_WIN_URL if sys.platform == "win32" else _CLOUDFLARED_LINUX_URL
        print(f"[GiongDang v207] Dang tai cloudflared tu dong cho ket noi dien thoai HTTPS...")
        tmp = base_dir / f"{bin_name}.part"
        urllib.request.urlretrieve(dl_url, str(tmp))
        if tmp.exists() and tmp.stat().st_size > 5_000_000:
            tmp.replace(target)
            if sys.platform != "win32":
                os.chmod(target, 0o755)
            return str(target)
    except Exception as e:
        _tunnel_state["error"] = f"Khong tai duoc cloudflared: {e}"
    return None


def _start_cloudflared_tunnel_worker() -> None:
    if str(os.environ.get("GD_DISABLE_TUNNEL", "")).strip().lower() in ("1", "true", "yes"):
        _tunnel_state["status"] = "disabled"
        return
    bin_path = _resolve_cloudflared_binary()
    if not bin_path:
        _tunnel_state["status"] = "unavailable"
        return
    try:
        cmd = [bin_path, "tunnel", "--url", f"http://127.0.0.1:{DEFAULT_PORT}", "--no-autoupdate"]
        creationflags = 0x08000000 if sys.platform == "win32" else 0
        proc = subprocess.Popen(
            cmd,
            stdout=subprocess.PIPE,
            stderr=subprocess.STDOUT,
            text=True,
            encoding="utf-8",
            errors="ignore",
            creationflags=creationflags,
        )
        _tunnel_state["proc"] = proc
        url_re = re.compile(r"https://[a-zA-Z0-9-]+\.trycloudflare\.com")
        for line in iter(proc.stdout.readline, ""):
            m = url_re.search(line)
            if m and not _tunnel_state["url"]:
                t_url = m.group(0).strip()
                _tunnel_state["url"] = t_url
                _tunnel_state["status"] = "ready"
                print("\n" + "=" * 68)
                print(f"📱 [MOBILE HTTPS BRIDGE READY] Link: {t_url}")
                print(f"🔐 [MA PIN KET NOI DIEN THOAI] PIN : {BRIDGE_PIN}")
                print(f"📋 [MA NOI NHANH DAN VAO APP]      : gd://{t_url}#{BRIDGE_PIN}")
                print("=" * 68 + "\n", flush=True)
    except Exception as e:
        _tunnel_state["status"] = "error"
        _tunnel_state["error"] = str(e)


def _is_loopback_request(request: Request) -> bool:
    host_hdr = str(request.headers.get("host") or "").lower().split(":")[0]
    client_host = str(getattr(request.client, "host", "") or "").lower()
    forwarded_host = str(request.headers.get("x-forwarded-host") or "").lower()
    if "trycloudflare.com" in host_hdr or "trycloudflare.com" in forwarded_host:
        return False
    return client_host in ("127.0.0.1", "::1", "localhost") and host_hdr in ("127.0.0.1", "localhost", "")

app = FastAPI(
    title="Giọng Đăng Local GPU Sidecar",
    version=SERVER_VERSION,
    description="Cầu nối nhân bản giọng nói đa ngữ khí 6 ngôn ngữ tối ưu RTX 3060 6GB VRAM.",
    lifespan=_app_lifespan,
)

# Bật CORS đầy đủ cho cả Web PWA localhost, GitHub Pages, file:// & điện thoại cùng Wi-Fi LAN
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=[
        "X-GiongDang-Engine",
        "X-GiongDang-Device",
        "X-GiongDang-Latency-Ms",
        "X-GiongDang-Is-Cloned",
        "X-Sample-Rate",
        "X-Chunk-Index",
        "X-Engine",
    ],
)


@app.middleware("http")
async def _allow_private_network_cors(request: Request, call_next):
    """
    v194: Chuẩn CORS + Chrome Private Network Access (PNA / Local Network Access):
    - Phản chiếu chính xác `Origin` & `Access-Control-Request-Headers` thay vì trả wildcard `*`
      bị Chromium 130+ từ chối trên preflight từ HTTPS GitHub Pages/PWA -> 127.0.0.1:7865.
    """
    origin = request.headers.get("origin") or "*"
    req_headers = request.headers.get("access-control-request-headers") or "Content-Type, Authorization, X-Requested-With, X-GD-Bridge-Pin"
    if request.method == "OPTIONS":
        resp = Response(status_code=204)
    elif (
        request.url.path.startswith("/api/v1/")
        and not _is_loopback_request(request)
        and str(request.headers.get("x-gd-bridge-pin") or "").strip() != BRIDGE_PIN
    ):
        resp = JSONResponse({"ok": False, "detail": "Mã PIN kết nối điện thoại chưa đúng hoặc đã đổi. Hãy quét lại mã QR trên máy tính."}, status_code=401)
    else:
        resp = await call_next(request)
    resp.headers["Access-Control-Allow-Origin"] = origin
    resp.headers["Access-Control-Allow-Private-Network"] = "true"
    resp.headers["Access-Control-Allow-Methods"] = "GET, POST, PUT, DELETE, OPTIONS"
    resp.headers["Access-Control-Allow-Headers"] = req_headers
    resp.headers["Access-Control-Max-Age"] = "86400"
    resp.headers["Access-Control-Expose-Headers"] = (
        "X-GiongDang-Engine, X-GiongDang-Device, X-GiongDang-Backend, X-GiongDang-Latency-Ms, X-GiongDang-Is-Cloned, X-GiongDang-Sample-Rate"
    )
    resp.headers["Vary"] = "Origin, Access-Control-Request-Headers, Access-Control-Request-Private-Network"
    return resp

_active_ws_clients: Set[WebSocket] = set()


async def broadcast_progress(payload: Dict) -> None:
    if not _active_ws_clients:
        return
    dead: List[WebSocket] = []
    msg = json.dumps(payload, ensure_ascii=False)
    for ws in list(_active_ws_clients):
        try:
            await ws.send_text(msg)
        except Exception:
            dead.append(ws)
    for ws in dead:
        _active_ws_clients.discard(ws)


# v220: Startup warmup & shutdown tunnel được chuyển vào FastAPI lifespan (_app_lifespan) ở trên!


_mem_cache: Dict[str, object] = {"ts": 0.0, "data": {"rss_mb": 0.0, "private_mb": 0.0}}


def _get_cached_process_memory_mb() -> Dict[str, float]:
    now = time.monotonic()
    if now - float(_mem_cache.get("ts") or 0.0) < 1.5:
        return dict(_mem_cache.get("data") or {"rss_mb": 0.0, "private_mb": 0.0})
    data = get_process_memory_mb()
    _mem_cache["ts"] = now
    _mem_cache["data"] = data
    return data


def _get_process_rss_mb() -> float:
    return float(_get_cached_process_memory_mb().get("rss_mb") or 0.0)


@app.get("/health")
async def health_check():
    is_ready = bool(_boot_state.get("ready") and orchestrator is not None)
    engines = orchestrator.get_available_engines() if orchestrator is not None else []
    ocr_st = ocr_icr_engine.get_status() if ocr_icr_engine is not None else {"ready": False}
    lan_urls = [f"http://{ip}:{DEFAULT_PORT}" for ip in hw_profile.lan_ips]
    mem_info = _get_cached_process_memory_mb()
    rss_mb = float(mem_info.get("rss_mb") or 0.0)
    private_mb = float(mem_info.get("private_mb") or rss_mb)
    ram_cap_dyn_mb = float(mem_info.get("cap_mb") or 4096.0)
    safe_slots = orchestrator._resolve_desired_pool_slots("auto") if orchestrator is not None else 1
    safe_wave_size = orchestrator.compute_safe_wave_size("auto") if orchestrator is not None else 4
    return JSONResponse(
        {
            "ok": True,
            "ready": is_ready,
            "stage": str(_boot_state.get("stage") or "starting"),
            "progress": int(_boot_state.get("progress") or 0),
            "boot_error": str(_boot_state.get("error") or ""),
            "version": SERVER_VERSION,
            "gpu": hw_profile.gpu_name,
            "ocr_ready": bool(ocr_st.get("ready")),
            "ocr_details": ocr_st,
            "vram_total_mb": hw_profile.vram_total_mb,
            "driver_version": hw_profile.driver_version,
            "driver_cuda_max": hw_profile.driver_cuda_max,
            "device": hw_profile.device,
            "total_ram_gb": hw_profile.total_ram_gb,
            "available_ram_gb": hw_profile.available_ram_gb,
            "sidecar_rss_mb": rss_mb,
            "sidecar_private_mb": private_mb,
            "ram_cap_1_12_mb": ram_cap_dyn_mb,
            "ram_cap_mb": ram_cap_dyn_mb,
            "ram_cap_dynamic_mb": ram_cap_dyn_mb,
            "prosody_spec_version": "2.1.0",
            "bio_cues_ready": True,
            "autonomous_queue_ready": job_queue is not None,
            "active_server_jobs": job_queue.get_active_job_count() if job_queue is not None else 0,
            "mp3_decoder": get_active_mp3_decoder_name(),
            "turbo_stream_ready": True,
            "colab_gpu_mode": bool(str(os.environ.get("GD_COLAB_GPU_MODE", "")).strip().lower() in ("1", "true", "yes")),
            "cpu_physical_cores": hw_profile.cpu_physical_cores,
            "cpu_logical_threads": hw_profile.cpu_logical_threads,
            "parallel_slots": safe_slots if hw_profile.device == "cpu" else 1,
            "max_turbo_slots": safe_slots if hw_profile.device == "cpu" else 1,
            "safe_wave_size": safe_wave_size,
            "gpu_batch_size": max(int(hw_profile.gpu_batch_size or 12), safe_wave_size if hw_profile.device == "cuda" else int(hw_profile.gpu_batch_size or 12)),
            "batch_endpoint_ready": True,
            "fp16_enabled": hw_profile.fp16_enabled,
            "sequential_offload": hw_profile.sequential_offload,
            "ffmpeg_available": hw_profile.ffmpeg_available,
            "driver_upgrade_hint": hw_profile.driver_upgrade_hint,
            "engines": [e["id"] for e in engines if e["ready"]],
            "vieneu_ready": any(e["id"] == "vieneu_tts_vi" and e["ready"] for e in engines),
            "openvoice_ready": any(e["id"] == "openvoice_v2_clone" and e["ready"] for e in engines),
            "acoustic_postprocess_ready": True,
            "engine_details": engines,
            "local_url": f"http://127.0.0.1:{DEFAULT_PORT}",
            "lan_urls": lan_urls,
            "tunnel_url": str(_tunnel_state.get("url") or ""),
            "tunnel_status": str(_tunnel_state.get("status") or ""),
            "pin_required": bool(_tunnel_state.get("url")),
        }
    )


@app.get("/api/v1/lan-info")
async def get_lan_info(request: Request):
    lan_urls = [f"http://{ip}:{DEFAULT_PORT}" for ip in hw_profile.lan_ips]
    t_url = str(_tunnel_state.get("url") or "")
    primary_mobile_url = t_url or (lan_urls[0] if lan_urls else f"http://127.0.0.1:{DEFAULT_PORT}")
    is_local = _is_loopback_request(request)
    return JSONResponse(
        {
            "ok": True,
            "local_url": f"http://127.0.0.1:{DEFAULT_PORT}",
            "lan_urls": lan_urls,
            "tunnel_url": t_url,
            "tunnel_status": str(_tunnel_state.get("status") or ""),
            "bridge_pin": BRIDGE_PIN if is_local else "",
            "quick_pair_code": f"gd://{t_url}#{BRIDGE_PIN}" if (is_local and t_url) else "",
            "recommended_mobile_url": primary_mobile_url,
        }
    )


@app.post("/api/v1/profiles/{profile_id}/sync-bank")
async def sync_reference_bank(
    profile_id: str,
    ref_audio: List[UploadFile] = File(default=[]),
    ref_meta: List[str] = Form(default=[]),
):
    await _ensure_subsystems_ready()
    saved = []
    for idx, up in enumerate(ref_audio):
        raw = await up.read()
        if not raw:
            continue
        meta_obj = {}
        if idx < len(ref_meta):
            try:
                meta_obj = json.loads(ref_meta[idx])
            except Exception:
                meta_obj = {}
        anchor_id = str(meta_obj.get("anchorId") or up.filename or f"anchor_{idx}").replace(".wav", "")
        lang = str(meta_obj.get("lang") or "vi")
        prompt_text = str(meta_obj.get("promptText") or "")
        rec = ingest_reference_clip(profile_id, lang, anchor_id, prompt_text, raw)
        saved.append(rec)

    bio_manifest = None
    try:
        from bio_cue_extractor import extract_bio_cue_bank

        bank = load_profile_reference_bank(profile_id, "vi")
        bank_paths = {str(aid): Path(str(v["wav_path"])) for aid, v in bank.items() if v.get("wav_path")}
        if bank_paths:
            bio_manifest = await asyncio.to_thread(
                extract_bio_cue_bank, profile_id, bank_paths, VOICE_BANK_DIR / _safe_id(profile_id)
            )
    except Exception:
        bio_manifest = None

    return JSONResponse({
        "ok": True,
        "profile_id": profile_id,
        "saved_count": len(saved),
        "clips": saved,
        "bio_cues_bytes": (bio_manifest or {}).get("total_bytes", 0),
    })


@app.post("/api/v1/profiles/{profile_id}/train-voice")
async def train_user_voice(
    profile_id: str,
    lang: str = Form(default="vi"),
    embedding_b64: str = Form(default=""),
    ref_audio: List[UploadFile] = File(default=[]),
    ref_meta: List[str] = Form(default=[]),
):
    """
    Bước '✨ Lưu và Tạo Giọng':
    1. Làm sạch & lưu toàn bộ 9 mẫu ngữ khí vào kho đĩa.
    2. Trích xuất Neural Speaker Embedding thật (OpenVoice v2 ToneColorConverter)
       hoặc nạp lại từ embedding_b64 khi nhập gói .giongdang.zip từ máy khác!
    """
    await _ensure_subsystems_ready()
    saved = []
    for idx, up in enumerate(ref_audio):
        raw = await up.read()
        if not raw:
            continue
        meta_obj = {}
        if idx < len(ref_meta):
            try:
                meta_obj = json.loads(ref_meta[idx])
            except Exception:
                meta_obj = {}
        anchor_id = str(meta_obj.get("anchorId") or up.filename or f"anchor_{idx}").replace(".wav", "")
        clip_lang = str(meta_obj.get("lang") or lang or "vi")
        prompt_text = str(meta_obj.get("promptText") or "")
        rec = ingest_reference_clip(profile_id, clip_lang, anchor_id, prompt_text, raw)
        saved.append(rec)

    if embedding_b64 and orchestrator.openvoice.save_embedding_from_base64(profile_id, embedding_b64):
        return JSONResponse(
            {
                "ok": True,
                "profile_id": profile_id,
                "engine": "openvoice_v2_clone",
                "saved_clips": len(saved),
                "restored_from_pack": True,
                "embedding_b64": embedding_b64,
            }
        )

    bank = load_profile_reference_bank(profile_id, lang)
    anchor_wav_map = {str(aid): str(v["wav_path"]) for aid, v in bank.items() if v.get("wav_path")}
    wav_paths = list(anchor_wav_map.values())
    if not wav_paths:
        raise HTTPException(status_code=400, detail="Chưa có mẫu ghi âm nào để tạo giọng thật.")

    if not orchestrator.openvoice.is_package_ready():
        raise HTTPException(
            status_code=503,
            detail="Máy chủ chưa cài xong OpenVoice v2 (PyTorch + OpenVoice). Hãy chạy Mo_Giong_Dang_Local_GPU.bat.",
        )

    try:
        train_res = orchestrator.openvoice.train_speaker_embedding(
            profile_id, wav_paths, anchor_wav_map=anchor_wav_map
        )
        bio_manifest = None
        try:
            from bio_cue_extractor import extract_bio_cue_bank

            bank_paths = {str(aid): Path(str(wp)) for aid, wp in anchor_wav_map.items() if wp}
            bio_manifest = await asyncio.to_thread(
                extract_bio_cue_bank, profile_id, bank_paths, VOICE_BANK_DIR / _safe_id(profile_id)
            )
        except Exception:
            bio_manifest = None
        return JSONResponse(
            {
                **train_res,
                "saved_clips": len(saved),
                "total_bank_clips": len(wav_paths),
                "bio_cues_ready": bool(bio_manifest),
                "bio_cues_bytes": (bio_manifest or {}).get("total_bytes", 0),
            }
        )
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Lỗi huấn luyện/trích xuất giọng thật: {exc}")


@app.post("/api/v1/synthesize")
async def synthesize_voice(
    profile_id: str = Form(default="voice_giongdang_primary"),
    profile_id_host_b: str = Form(default=""),
    lang: str = Form(default="vi"),
    speed: float = Form(default=1.0),
    engine_preference: str = Form(default="auto"),
    require_real_clone: str = Form(default="true"),
    voice_seed: int = Form(default=0),
    breath_level: float = Form(default=0.55),
    preferred_anchor: str = Form(default=""),
    embedding_b64: str = Form(default=""),
    embedding_b64_host_b: str = Form(default=""),
    acoustic_passport_json: str = Form(default=""),
    plan_json: str = Form(...),
    ref_audio: List[UploadFile] = File(default=[]),
    ref_meta: List[str] = Form(default=[]),
):
    await _ensure_subsystems_ready()
    t0 = time.perf_counter()
    try:
        plan = json.loads(plan_json)
        if not isinstance(plan, list) or not plan:
            raise ValueError("plan_json rỗng hoặc sai định dạng mảng.")
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Lỗi phân tích plan_json: {exc}")

    acoustic_passport: Optional[Dict] = None
    if acoustic_passport_json:
        try:
            parsed_ap = json.loads(acoustic_passport_json)
            if isinstance(parsed_ap, dict):
                acoustic_passport = parsed_ap
        except Exception:
            acoustic_passport = None

    if embedding_b64:
        try:
            orchestrator.openvoice.save_embedding_from_base64(profile_id, embedding_b64)
        except Exception:
            pass
    if embedding_b64_host_b and profile_id_host_b:
        try:
            orchestrator.openvoice.save_embedding_from_base64(profile_id_host_b, embedding_b64_host_b)
        except Exception:
            pass

    # Nạp & cache các đoạn neo cảm xúc mới gửi kèm (nếu có)
    for idx, up in enumerate(ref_audio):
        raw = await up.read()
        if not raw:
            continue
        meta_obj = {}
        if idx < len(ref_meta):
            try:
                meta_obj = json.loads(ref_meta[idx])
            except Exception:
                meta_obj = {}
        anchor_id = str(meta_obj.get("anchorId") or up.filename or f"anchor_{idx}").replace(".wav", "")
        clip_lang = str(meta_obj.get("lang") or lang or "vi")
        prompt_text = str(meta_obj.get("promptText") or "")
        try:
            ingest_reference_clip(profile_id, clip_lang, anchor_id, prompt_text, raw)
        except Exception:
            continue

    if embedding_b64 and str(embedding_b64).strip():
        try:
            import base64
            emb_path = VOICE_BANK_DIR / _safe_id(profile_id) / "openvoice_v2_target_se.pt"
            if not emb_path.exists():
                emb_path.parent.mkdir(parents=True, exist_ok=True)
                emb_path.write_bytes(base64.b64decode(str(embedding_b64).strip()))
        except Exception:
            pass
    ref_bank = load_profile_reference_bank(profile_id, lang)
    loop = asyncio.get_running_loop()

    def on_progress(p: Dict) -> None:
        try:
            loop.create_task(broadcast_progress(p))
        except Exception:
            pass

    strict_clone = str(require_real_clone).lower() in ("1", "true", "yes")
    try:
        audio_f32, sr, engine_used, is_cloned = await orchestrator.synthesize_plan(
            plan=plan,
            lang=lang,
            speed=max(0.75, min(1.45, float(speed))),
            ref_bank=ref_bank,
            profile_id=profile_id,
            profile_id_host_b=profile_id_host_b,
            engine_preference=engine_preference,
            require_real_clone=strict_clone,
            voice_seed=int(voice_seed or 0),
            breath_level=max(0.0, min(1.0, float(breath_level))),
            preferred_anchor=str(preferred_anchor or "").strip(),
            acoustic_passport=acoustic_passport,
            progress_cb=on_progress,
        )
    except Exception as exc:
        raise HTTPException(status_code=412 if strict_clone else 500, detail=f"{exc}")

    wav_bytes = encode_mono_f32_to_wav_bytes(audio_f32, sr)
    elapsed_ms = int((time.perf_counter() - t0) * 1000)

    return Response(
        content=wav_bytes,
        media_type="audio/wav",
        headers={
            "X-GiongDang-Engine": engine_used,
            "X-GiongDang-Device": hw_profile.device,
            "X-GiongDang-Latency-Ms": str(elapsed_ms),
            "X-GiongDang-Is-Cloned": "true" if is_cloned else "false",
            "Cache-Control": "no-store",
        },
    )


@app.post("/api/v1/synthesize-stream")
async def synthesize_voice_stream(
    profile_id: str = Form(default="voice_giongdang_primary"),
    profile_id_host_b: str = Form(default=""),
    lang: str = Form(default="vi"),
    speed: float = Form(default=1.0),
    engine_preference: str = Form(default="auto"),
    require_real_clone: str = Form(default="true"),
    voice_seed: int = Form(default=0),
    breath_level: float = Form(default=0.55),
    preferred_anchor: str = Form(default=""),
    embedding_b64: str = Form(default=""),
    embedding_b64_host_b: str = Form(default=""),
    acoustic_passport_json: str = Form(default=""),
    plan_json: str = Form(...),
    ref_audio: List[UploadFile] = File(default=[]),
    ref_meta: List[str] = Form(default=[]),
):
    """
    v194: Endpoint Streaming PCM16 thời gian thực (GDA1 frame: 4B magic | 4B sr | 4B byteLen | PCM16).
    Phát âm thanh ngay từ ~0.85s đầu tiên bằng Vieneu.infer_stream() và nối mượt 0ms gap!
    """
    await _ensure_subsystems_ready()
    import struct
    import numpy as np
    from engines import _derive_profile_seed

    try:
        plan = json.loads(plan_json)
        if not isinstance(plan, list) or not plan:
            raise ValueError("plan_json rỗng hoặc sai định dạng mảng.")
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Lỗi phân tích plan_json: {exc}")

    acoustic_passport: Optional[Dict] = None
    if acoustic_passport_json:
        try:
            parsed_ap = json.loads(acoustic_passport_json)
            if isinstance(parsed_ap, dict):
                acoustic_passport = parsed_ap
        except Exception:
            acoustic_passport = None

    if embedding_b64:
        try:
            orchestrator.openvoice.save_embedding_from_base64(profile_id, embedding_b64)
        except Exception:
            pass
    if embedding_b64_host_b and profile_id_host_b:
        try:
            orchestrator.openvoice.save_embedding_from_base64(profile_id_host_b, embedding_b64_host_b)
        except Exception:
            pass

    for idx, up in enumerate(ref_audio):
        raw = await up.read()
        if not raw:
            continue
        meta_obj = {}
        if idx < len(ref_meta):
            try:
                meta_obj = json.loads(ref_meta[idx])
            except Exception:
                meta_obj = {}
        anchor_id = str(meta_obj.get("anchorId") or up.filename or f"anchor_{idx}").replace(".wav", "")
        clip_lang = str(meta_obj.get("lang") or lang or "vi")
        prompt_text = str(meta_obj.get("promptText") or "")
        try:
            ingest_reference_clip(profile_id, clip_lang, anchor_id, prompt_text, raw)
        except Exception:
            continue

    if embedding_b64 and str(embedding_b64).strip():
        try:
            import base64
            emb_path = VOICE_BANK_DIR / _safe_id(profile_id) / "openvoice_v2_target_se.pt"
            if not emb_path.exists():
                emb_path.parent.mkdir(parents=True, exist_ok=True)
                emb_path.write_bytes(base64.b64decode(str(embedding_b64).strip()))
        except Exception:
            pass
    ref_bank = load_profile_reference_bank(profile_id, lang)
    strict_clone = str(require_real_clone).lower() in ("1", "true", "yes")
    available = {e["id"]: e for e in orchestrator.get_available_engines()}
    use_vieneu_stream = (
        lang == "vi"
        and available.get("vieneu_tts_vi", {}).get("ready")
        and len(ref_bank) > 0
        and engine_preference in ("auto", "vieneu_tts_vi", "local_48khz")
    )

    locked_seed = _derive_profile_seed(profile_id, int(voice_seed or 0))
    clamped_speed = max(0.75, min(1.45, float(speed)))
    clamped_breath = max(0.0, min(1.0, float(breath_level)))

    async def _frame_generator():
        if use_vieneu_stream:
            async for arr_f32, sr_val in orchestrator.stream_vieneu_tts(
                plan=plan,
                base_speed=clamped_speed,
                ref_bank=ref_bank,
                profile_id=profile_id,
                profile_id_host_b=profile_id_host_b,
                locked_seed=locked_seed,
                preferred_anchor=str(preferred_anchor or "").strip(),
                acoustic_passport=acoustic_passport,
            ):
                if arr_f32 is None or len(arr_f32) == 0:
                    continue
                clipped = np.clip(arr_f32, -0.98, 0.98)
                pcm16 = (clipped * 32767.0).astype("<i2").tobytes()
                yield struct.pack("<4sII", b"GDA1", int(sr_val), len(pcm16)) + pcm16
        else:
            audio_f32, sr_val, _eng, _cl = await orchestrator.synthesize_plan(
                plan=plan,
                lang=lang,
                speed=clamped_speed,
                ref_bank=ref_bank,
                profile_id=profile_id,
                profile_id_host_b=profile_id_host_b,
                engine_preference=engine_preference,
                require_real_clone=strict_clone,
                voice_seed=int(voice_seed or 0),
                breath_level=clamped_breath,
                preferred_anchor=str(preferred_anchor or "").strip(),
                acoustic_passport=acoustic_passport,
            )
            step = max(4096, int(sr_val * 0.4))
            for off in range(0, len(audio_f32), step):
                part = np.clip(audio_f32[off : off + step], -0.98, 0.98)
                pcm16 = (part * 32767.0).astype("<i2").tobytes()
                yield struct.pack("<4sII", b"GDA1", int(sr_val), len(pcm16)) + pcm16

    backend_tag = "pytorch_cuda" if hw_profile.torch_cuda_ready else "onnx_cpu"
    return StreamingResponse(
        _frame_generator(),
        media_type="application/octet-stream",
        headers={
            "X-GiongDang-Engine": "vieneu_tts_vi_stream" if use_vieneu_stream else engine_preference,
            "X-GiongDang-Device": hw_profile.device,
            "X-GiongDang-Backend": backend_tag,
            "X-GiongDang-Is-Cloned": "true",
            "X-GiongDang-Sample-Rate": "48000" if use_vieneu_stream else "24000",
            "Cache-Control": "no-store",
        },
    )


@app.post("/api/v1/synthesize-chunk")
async def synthesize_single_chunk_endpoint(
    text: str = Form(...),
    chunk_index: int = Form(default=0),
    profile_id: str = Form(default="default"),
    lang: str = Form(default="vi"),
    speed: float = Form(default=1.0),
    voice_seed: int = Form(default=0),
    require_real_clone: str = Form(default="false"),
    preferred_anchor: str = Form(default=""),
    acoustic_passport_json: str = Form(default=""),
    emphasis_spans_json: str = Form(default=""),
    embedding_b64: str = Form(default=""),
    speed_tier: str = Form(default="auto"),
    emphasis_intensity: float = Form(default=0.60),
    emotion_tag: str = Form(default=""),
    use_emotion_anchors: str = Form(default="true"),
):
    """
    v206: Endpoint tổng hợp từng câu song song qua Pool ONNX CPU đa nhân (hoặc GPU CUDA),
    tự co giãn theo RAM/CPU (`speed_tier`: eco | auto | turbo), 0% mất câu!
    """
    t0 = time.perf_counter()
    clean_text = str(text or "").strip()
    if not clean_text:
        raise HTTPException(status_code=400, detail="Văn bản câu trống.")

    acoustic_passport: Optional[Dict] = None
    if acoustic_passport_json:
        try:
            parsed_ap = json.loads(acoustic_passport_json)
            if isinstance(parsed_ap, dict):
                acoustic_passport = parsed_ap
        except Exception:
            acoustic_passport = None

    emphasis_spans: Optional[List[Dict]] = None
    if emphasis_spans_json:
        try:
            parsed_emp = json.loads(emphasis_spans_json)
            if isinstance(parsed_emp, list):
                emphasis_spans = parsed_emp
        except Exception:
            emphasis_spans = None

    await _ensure_subsystems_ready()
    if embedding_b64 and str(embedding_b64).strip():
        try:
            orchestrator.openvoice.save_embedding_from_base64(profile_id, str(embedding_b64).strip())
        except Exception:
            pass
    ref_bank = load_profile_reference_bank(profile_id, lang)
    strict_clone = str(require_real_clone).lower() in ("1", "true", "yes")
    try:
        audio_f32, sr_val, eng_name, is_cl = await orchestrator.synthesize_single_chunk(
            text=clean_text,
            lang=lang,
            speed=max(0.75, min(1.45, float(speed))),
            ref_bank=ref_bank,
            profile_id=profile_id,
            voice_seed=int(voice_seed or 0),
            require_real_clone=strict_clone,
            preferred_anchor=str(preferred_anchor or "").strip(),
            acoustic_passport=acoustic_passport,
            emphasis_spans=emphasis_spans,
            speed_tier=str(speed_tier or "auto"),
            emphasis_intensity=max(0.0, min(1.0, float(emphasis_intensity))),
            emotion_tag=str(emotion_tag or "").strip(),
            use_emotion_anchors=str(use_emotion_anchors).lower() not in ("0", "false", "no"),
        )
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"CHUNK_SYNTH_FAILED: {exc}")

    wav_bytes = encode_mono_f32_to_wav_bytes(audio_f32, sr_val)
    latency_ms = int((time.perf_counter() - t0) * 1000)
    return Response(
        content=wav_bytes,
        media_type="audio/wav",
        headers={
            "X-Sample-Rate": str(int(sr_val)),
            "X-Chunk-Index": str(int(chunk_index)),
            "X-Engine": str(eng_name),
            "X-GiongDang-Engine": str(eng_name),
            "X-GiongDang-Is-Cloned": "true" if is_cl else "false",
            "X-GiongDang-Latency-Ms": str(latency_ms),
            "Cache-Control": "no-store",
        },
    )


@app.post("/api/v1/synthesize-batch")
async def synthesize_batch_chunks_endpoint(
    items_json: str = Form(...),
    profile_id: str = Form(default="default"),
    lang: str = Form(default="vi"),
    speed: float = Form(default=1.0),
    voice_seed: int = Form(default=0),
    require_real_clone: str = Form(default="false"),
    preferred_anchor: str = Form(default=""),
    acoustic_passport_json: str = Form(default=""),
    emphasis_spans_json: str = Form(default=""),
    embedding_b64: str = Form(default=""),
    speed_tier: str = Form(default="auto"),
    emphasis_intensity: float = Form(default=0.60),
    emotion_tag: str = Form(default=""),
    use_emotion_anchors: str = Form(default="true"),
):
    """
    v206: Endpoint tổng hợp hàng loạt nhiều câu trong 1 lượt (khung nhị phân GDB1):
    - GPU CUDA: dùng `infer_batch` gộp 12–32 câu/lượt.
    - CPU ONNX: bắn song song đồng thời qua Pool `K` thực thể theo RAM & CPU máy!
    """
    import struct
    import numpy as np

    t0 = time.perf_counter()
    try:
        items = json.loads(items_json)
        if not isinstance(items, list) or not items:
            raise ValueError("items_json rỗng.")
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"items_json không hợp lệ: {exc}")

    acoustic_passport: Optional[Dict] = None
    if acoustic_passport_json:
        try:
            parsed_ap = json.loads(acoustic_passport_json)
            if isinstance(parsed_ap, dict):
                acoustic_passport = parsed_ap
        except Exception:
            acoustic_passport = None

    await _ensure_subsystems_ready()
    if embedding_b64 and str(embedding_b64).strip():
        try:
            orchestrator.openvoice.save_embedding_from_base64(profile_id, str(embedding_b64).strip())
        except Exception:
            pass
    ref_bank = load_profile_reference_bank(profile_id, lang)
    strict_clone = str(require_real_clone).lower() in ("1", "true", "yes")
    results = await orchestrator.synthesize_batch_chunks(
        items=items,
        lang=lang,
        speed=max(0.60, min(1.80, float(speed))),
        ref_bank=ref_bank,
        profile_id=profile_id,
        voice_seed=int(voice_seed or 0),
        require_real_clone=strict_clone,
        preferred_anchor=str(preferred_anchor or "").strip(),
        acoustic_passport=acoustic_passport,
        speed_tier=str(speed_tier or "auto"),
        emphasis_intensity=max(0.0, min(1.0, float(emphasis_intensity))),
    )

    chunks_bytes = bytearray()
    any_cloned = False
    last_eng = "vieneu_tts_vi_batch"
    for c_idx, arr_f32, sr_val, eng, is_cl in results:
        if arr_f32 is not None and len(arr_f32) > 0:
            clipped = np.clip(arr_f32, -0.98, 0.98)
            pcm16 = (clipped * 32767.0).astype("<i2").tobytes()
            flags = 1 if is_cl else 0
            if is_cl:
                any_cloned = True
            last_eng = eng
        else:
            pcm16 = b""
            flags = 0
        chunks_bytes.extend(struct.pack("<4sIIII", b"GDB1", int(c_idx), int(sr_val), len(pcm16), flags))
        chunks_bytes.extend(pcm16)

    latency_ms = int((time.perf_counter() - t0) * 1000)
    return Response(
        content=bytes(chunks_bytes),
        media_type="application/octet-stream",
        headers={
            "X-GiongDang-Engine": str(last_eng),
            "X-GiongDang-Is-Cloned": "true" if any_cloned else "false",
            "X-GiongDang-Latency-Ms": str(latency_ms),
            "X-GiongDang-Trimmed": "true",
            "X-GiongDang-Wave-Size": str(len(items)),
            "Cache-Control": "no-store",
        },
    )


@app.post("/api/v1/synthesize-turbo-stream")
async def synthesize_turbo_stream_ndjson(
    items_json: str = Form(...),
    profile_id: str = Form(default="default"),
    lang: str = Form(default="vi"),
    voice_seed: int = Form(default=0),
    require_real_clone: str = Form(default="true"),
    preferred_anchor: str = Form(default=""),
    acoustic_passport_json: str = Form(default=""),
    embedding_b64: str = Form(default=""),
    speed_mode: str = Form(default="turbo"),
    emphasis_intensity: float = Form(default=0.72),
    use_emotion_anchors: str = Form(default="true"),
    enable_speaker_role_routing: str = Form(default="true"),
    has_ai_script: str = Form(default="false"),
    phonetic_mode: str = Form(default="A"),
    enable_bio_cues: str = Form(default="true"),
    speed: float = Form(default=1.0),
):
    """
    v233 (SPEC-BNS-MOD55-BG-v230 · Gates G5–G9): Endpoint NDJSON Streaming Producer–Consumer Siêu Tốc:
    - Tích hợp `director_runtime` (9 phong cách + `|nu` + `^nhấn^` + `[nghi]`/`[nghi_dai]` + 6 nhãn sinh học chống hen suyễn).
    - Concurrency Edge-TTS 6–8 luồng + Exponential Backoff 3 lần + Auto-QA Retry tối đa 2 lần + Cấm rơi im lặng về VieNeu CPU.
    """
    try:
        items = json.loads(items_json)
        if not isinstance(items, list) or not items:
            raise ValueError("items_json rỗng.")
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"items_json không hợp lệ: {exc}")

    acoustic_passport: Optional[Dict] = None
    if acoustic_passport_json:
        try:
            parsed_ap = json.loads(acoustic_passport_json)
            if isinstance(parsed_ap, dict):
                acoustic_passport = parsed_ap
        except Exception:
            acoustic_passport = None

    await _ensure_subsystems_ready()
    if embedding_b64 and str(embedding_b64).strip():
        try:
            orchestrator.openvoice.save_embedding_from_base64(profile_id, str(embedding_b64).strip())
        except Exception:
            pass

    ref_bank = load_profile_reference_bank(profile_id, lang)
    strict_clone = str(require_real_clone).lower() in ("1", "true", "yes")

    async def _ndjson_gen():
        async for rec in orchestrator.stream_turbo_chunks(
            items=items,
            lang=lang,
            ref_bank=ref_bank,
            profile_id=profile_id,
            voice_seed=int(voice_seed or 0),
            require_real_clone=strict_clone,
            preferred_anchor=str(preferred_anchor or "").strip(),
            acoustic_passport=acoustic_passport,
            speed_mode=str(speed_mode or "turbo"),
            emphasis_intensity=max(0.0, min(1.0, float(emphasis_intensity))),
            use_emotion_anchors=str(use_emotion_anchors).lower() not in ("0", "false", "no"),
            enable_speaker_role_routing=str(enable_speaker_role_routing).lower() not in ("0", "false", "no"),
            has_ai_script=str(has_ai_script).lower() in ("1", "true", "yes"),
            phonetic_mode=str(phonetic_mode or "A").strip().upper(),
            enable_bio_cues=str(enable_bio_cues).lower() not in ("0", "false", "no"),
            speed=max(0.65, min(1.55, float(speed or 1.0))),
        ):
            yield (json.dumps(rec, ensure_ascii=False) + "\n").encode("utf-8")

    return StreamingResponse(
        _ndjson_gen(),
        media_type="application/x-ndjson",
        headers={
            "X-GiongDang-Stream": "ndjson-v233",
            "X-GiongDang-Device": hw_profile.device,
            "Cache-Control": "no-store",
        },
    )


# =============================================================================
# v236 (Gate G11): 6 ENDPOINT HÀNG ĐỢI TỰ TRỊ SQLITE WAL (/api/v1/jobs/*)
# Độc lập hoàn toàn khỏi tab trình duyệt — ngắt socket stream KHÔNG hủy tác vụ!
# =============================================================================
job_queue = None


async def _ensure_job_queue():
    global job_queue
    await _ensure_subsystems_ready()
    if job_queue is None:
        from job_queue_sqlite import AutonomousJobQueue

        job_queue = AutonomousJobQueue(orchestrator_getter=lambda: orchestrator)
        job_queue.recover_on_startup(max_age_days=7.0)
    return job_queue


@app.post("/api/v1/jobs/submit")
async def api_jobs_submit(request: Request):
    jq = await _ensure_job_queue()
    try:
        body = await request.json()
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"JSON không hợp lệ: {exc}")

    emb_b64 = str(body.get("embeddingB64") or body.get("embedding_b64") or "").strip()
    profile_id = str(body.get("profileId") or body.get("profile_id") or "default").strip()
    if emb_b64 and orchestrator is not None:
        try:
            orchestrator.openvoice.save_embedding_from_base64(profile_id, emb_b64)
        except Exception:
            pass

    instructions = body.get("instructions")
    if not isinstance(instructions, list) or not instructions:
        compiled = str(body.get("compiledScript") or body.get("rawText") or "").strip()
        if compiled:
            lines = [ln.strip() for ln in compiled.splitlines() if ln.strip()]
            instructions = [{"chunk_index": i, "text": ln} for i, ln in enumerate(lines)]
    if not isinstance(instructions, list) or not instructions:
        raise HTTPException(status_code=400, detail="Thiếu instructions hoặc compiledScript.")

    try:
        res = jq.submit_job(
            client_job_id=str(body.get("clientJobId") or body.get("client_job_id") or ""),
            profile_id=profile_id,
            lang=str(body.get("lang") or "vi"),
            speed_mode=str(body.get("speedMode") or body.get("speed_mode") or "turbo"),
            has_ai_script=bool(body.get("hasAiScript") or body.get("has_ai_script")),
            instructions=instructions,
            options=body.get("options") if isinstance(body.get("options"), dict) else {},
            priority=int(body.get("priority") or 0),
        )
        return JSONResponse(res)
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@app.get("/api/v1/jobs")
async def api_jobs_list(limit: int = 50):
    jq = await _ensure_job_queue()
    mem = get_process_memory_mb()
    return JSONResponse(
        {
            "ok": True,
            "jobs": jq.list_jobs(limit=limit),
            "sidecar_rss_mb": mem["rss_mb"],
            "sidecar_private_mb": mem["private_mb"],
            "ram_cap_mb": float(mem.get("cap_mb") or 4096.0),
        }
    )


@app.get("/api/v1/jobs/{server_job_id}/stream")
async def api_jobs_stream(server_job_id: str, request: Request):
    jq = await _ensure_job_queue()
    job = jq.get_job(server_job_id)
    if not job:
        raise HTTPException(status_code=404, detail="Không tìm thấy tác vụ.")
    sub_q = jq.subscribe(server_job_id)

    async def _sse_ndjson_gen():
        try:
            yield (json.dumps({"type": "status", "ok": True, "job": job}, ensure_ascii=False) + "\n").encode("utf-8")
            if job["status"] in ("completed", "cancelled", "error"):
                return
            while True:
                if await request.is_disconnected():
                    # Gate G11: Chỉ đóng socket stream, TUYỆT ĐỐI không hủy asyncio.Task chạy nền!
                    break
                try:
                    evt = await asyncio.wait_for(sub_q.get(), timeout=1.5)
                except asyncio.TimeoutError:
                    cur = jq.get_job(server_job_id)
                    if not cur or cur["status"] in ("completed", "cancelled", "error"):
                        yield (json.dumps({"type": "done", "ok": True, "job": cur}, ensure_ascii=False) + "\n").encode("utf-8")
                        break
                    yield (json.dumps({"type": "heartbeat", "ok": True, "job": cur}, ensure_ascii=False) + "\n").encode("utf-8")
                    continue
                yield (json.dumps(evt, ensure_ascii=False) + "\n").encode("utf-8")
                if evt.get("type") in ("done", "error", "paused_network"):
                    break
        except asyncio.CancelledError:
            # Ngắt kết nối từ trình duyệt — tác vụ Python vẫn tiếp tục chạy nền!
            return
        finally:
            jq.unsubscribe(server_job_id, sub_q)

    return StreamingResponse(
        _sse_ndjson_gen(),
        media_type="application/x-ndjson",
        headers={"X-GiongDang-Autonomous-Queue": "sqlite-wal-v236", "Cache-Control": "no-store"},
    )


@app.get("/api/v1/jobs/{server_job_id}/sync")
async def api_jobs_sync(server_job_id: str, from_chunk: int = 0):
    jq = await _ensure_job_queue()
    try:
        return JSONResponse(jq.sync_chunks(server_job_id, from_chunk=from_chunk))
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=str(exc))


@app.post("/api/v1/jobs/{server_job_id}/{action}")
async def api_jobs_control(server_job_id: str, action: str):
    jq = await _ensure_job_queue()
    try:
        return JSONResponse(jq.control_job(server_job_id, action))
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=str(exc))
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@app.delete("/api/v1/jobs/{server_job_id}/artifacts")
async def api_jobs_delete_artifacts(server_job_id: str):
    jq = await _ensure_job_queue()
    return JSONResponse(jq.delete_artifacts(server_job_id))


@app.post("/api/v1/ocr/vietnamese-icr")
async def recognize_vietnamese_icr(
    image: UploadFile = File(...),
    lang: str = Form(default="vi"),
):
    await _ensure_subsystems_ready()
    raw = await image.read()
    if not raw or len(raw) < 64:
        raise HTTPException(status_code=400, detail="Ảnh đầu vào rỗng hoặc không hợp lệ.")
    res = ocr_icr_engine.recognize_image_bytes(raw, lang=lang)
    if not res.get("ok"):
        raise HTTPException(status_code=503, detail=res.get("detail") or "Chưa sẵn sàng lõi VietOCR/RapidOCR.")
    return JSONResponse(res)


@app.get("/api/v1/yt-resolve")
async def resolve_youtube_stream_oss(v: str = ""):
    """
    Cầu nối 100% OSS (yt-dlp cục bộ · 0% bị chặn bot) trả về trực tiếp URL video/audio HTML5
    cho Mod 39 Mobile Picture-in-Picture & Phát nhạc xuyên khóa màn hình qua Wi-Fi LAN / Localhost.
    """
    vid = str(v or "").strip()
    if not vid or len(vid) > 32:
        raise HTTPException(status_code=400, detail="Thiếu mã video YouTube hợp lệ (?v=...).")
    try:
        import yt_dlp  # type: ignore
    except Exception:
        return JSONResponse(
            {"ok": False, "detail": "Chưa cài gói yt-dlp trong môi trường Local OSS (.venv)."},
            status_code=503,
        )

    def _extract_sync(video_id: str) -> Dict:
        url = f"https://www.youtube.com/watch?v={video_id}"
        ydl_opts = {
            "quiet": True,
            "no_warnings": True,
            "skip_download": True,
            "noplaylist": True,
            "extract_flat": False,
        }
        with yt_dlp.YoutubeDL(ydl_opts) as ydl:
            info = ydl.extract_info(url, download=False)
        formats = info.get("formats") or []
        audio_url = ""
        muxed_url = ""
        video_url = ""
        for f in reversed(formats):
            f_url = f.get("url") or ""
            if not f_url:
                continue
            vcodec = str(f.get("vcodec") or "none")
            acodec = str(f.get("acodec") or "none")
            ext = str(f.get("ext") or "")
            if not audio_url and vcodec == "none" and acodec != "none" and ext in ("m4a", "webm", "mp4"):
                audio_url = f_url
            if not muxed_url and vcodec != "none" and acodec != "none" and ext == "mp4":
                muxed_url = f_url
            if not video_url and vcodec != "none" and ext == "mp4":
                video_url = f_url
        return {
            "ok": bool(audio_url or muxed_url or video_url),
            "videoId": video_id,
            "title": info.get("title") or "YouTube",
            "durationSec": int(info.get("duration") or 0),
            "isLive": bool(info.get("is_live")),
            "audioStreamUrl": audio_url or muxed_url,
            "videoStreamUrl": muxed_url or video_url,
            "muxedVideoUrl": muxed_url or video_url,
            "thumbnailUrl": info.get("thumbnail") or f"https://i.ytimg.com/vi/{video_id}/hqdefault.jpg",
            "source": "local-oss-yt-dlp",
            "fallback": False,
        }

    try:
        result = await asyncio.to_thread(_extract_sync, vid)
        if not result.get("ok"):
            return JSONResponse({"ok": False, "detail": "yt-dlp không tìm thấy luồng phát trực tiếp."}, status_code=404)
        return JSONResponse(result)
    except Exception as exc:
        return JSONResponse({"ok": False, "detail": f"Lỗi yt-dlp: {exc}"}, status_code=502)


@app.get("/api/v1/market-proxy")
async def market_cors_proxy(url: str = "", timeout: float = 9.0):
    """
    Cầu nối CORS-free cục bộ cho Mod 49 (Đầu Tư Hôm Nay) & Mod 50 (20/30 Phút Thông Thái):
    Lấy trực tiếp bảng giá vàng SJC/DOJI/PNJ, VN-Index, Chợ Tốt BĐS, RSS báo chí chính thống không bị chặn CORS!
    """
    import urllib.parse
    import urllib.request

    target = str(url or "").strip()
    if not target.startswith(("http://", "https://")) or len(target) > 1500:
        raise HTTPException(status_code=400, detail="URL không hợp lệ.")
    parsed = urllib.parse.urlparse(target)
    host = (parsed.hostname or "").lower()
    allowed_suffixes = (
        "vang.today",
        "sjc.com.vn",
        "doji.vn",
        "pnj.com.vn",
        "btmc.vn",
        "ssi.com.vn",
        "tcbs.com.vn",
        "vndirect.com.vn",
        "cafef.vn",
        "vnexpress.net",
        "tuoitre.vn",
        "thanhnien.vn",
        "vietstock.vn",
        "vneconomy.vn",
        "chotot.com",
        "news.google.com",
        "finance.yahoo.com",
        "query1.finance.yahoo.com",
        "query2.finance.yahoo.com",
        "stooq.com",
        "open.er-api.com",
        "exchangerate.fun",
        "currencyfreaks.com",
        "binance.vision",
        "api.worldbank.org",
        "api.fiscaldata.treasury.gov",
        "api.gdeltproject.org",
        "sbv.gov.vn",
        "gso.gov.vn",
        "vietcombank.com.vn",
    )
    if not any(host == s or host.endswith("." + s) for s in allowed_suffixes):
        raise HTTPException(status_code=403, detail=f"Tên miền không nằm trong danh sách tin cậy: {host}")

    def _fetch_sync() -> Dict:
        req = urllib.request.Request(
            target,
            headers={
                "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126.0 Safari/537.36",
                "Accept": "*/*",
            },
        )
        with urllib.request.urlopen(req, timeout=max(2.0, min(15.0, float(timeout)))) as resp:
            raw = resp.read(2_000_000)
            ct = resp.headers.get("Content-Type") or "text/plain; charset=utf-8"
            return {"status": resp.status, "content_type": ct, "text": raw.decode("utf-8", errors="replace")}

    try:
        res = await asyncio.to_thread(_fetch_sync)
        return JSONResponse({"ok": True, "url": target, **res})
    except Exception as exc:
        return JSONResponse({"ok": False, "url": target, "detail": str(exc)}, status_code=502)


@app.get("/api/v1/market-intel")
async def market_live_intel(area: str = ""):
    """
    Tổng hợp 1 chạm dữ liệu thực tế (0% CORS, 0 API Key):
    Vàng SJC/DOJI/PNJ + XAU/USD (vang.today / Binance Vision), tỷ giá USD/VND, VN-Index & dầu Brent (Stooq/SSI).
    """
    import urllib.request

    def _fetch_json(u: str, to: float = 6.0):
        req = urllib.request.Request(u, headers={"User-Agent": "Mozilla/5.0", "Accept": "application/json"})
        with urllib.request.urlopen(req, timeout=to) as r:
            return json.loads(r.read(1_500_000).decode("utf-8", errors="replace"))

    def _fetch_text(u: str, to: float = 6.0) -> str:
        req = urllib.request.Request(u, headers={"User-Agent": "Mozilla/5.0"})
        with urllib.request.urlopen(req, timeout=to) as r:
            return r.read(1_000_000).decode("utf-8", errors="replace")

    def _collect_sync() -> Dict:
        out: Dict = {"ok": True, "as_of_ts": int(time.time()), "area": area}
        # 1. Vàng VN + Thế giới (vang.today)
        try:
            out["vang_today"] = _fetch_json("https://www.vang.today/api/prices", 6.5)
        except Exception as e:
            out["vang_today_error"] = str(e)
        # 2. Vàng thế giới dự phòng (PAXG/USDT trên data-api.binance.vision)
        try:
            out["world_gold_binance"] = _fetch_json("https://data-api.binance.vision/api/v3/ticker/24hr?symbol=PAXGUSDT", 5.0)
        except Exception:
            pass
        # 3. Tỷ giá USD/VND
        try:
            fx = _fetch_json("https://open.er-api.com/v6/latest/USD", 5.0)
            out["usd_vnd"] = fx.get("rates", {}).get("VND")
        except Exception:
            pass
        # 4. VN-Index (SSI iBoard)
        try:
            out["vnindex_ssi"] = _fetch_json("https://iboard-query.ssi.com.vn/exchange-index/VNINDEX", 5.5)
        except Exception:
            pass
        # 5. Dầu Brent (Stooq CSV)
        try:
            csv_txt = _fetch_text("https://stooq.com/q/l/?s=cb.f&f=sd2t2ohlcv&h&e=csv", 5.0)
            lines = [ln.strip() for ln in csv_txt.splitlines() if ln.strip()]
            if len(lines) >= 2:
                cols = lines[1].split(",")
                if len(cols) >= 7:
                    out["brent_oil_usd"] = float(cols[6])
        except Exception:
            pass
        return out

    data = await asyncio.to_thread(_collect_sync)
    return JSONResponse(data)


@app.post("/api/v1/analyze-voice")
async def analyze_voice_endpoint(
    audio: UploadFile = File(...),
    prompt_text: str = Form(default=""),
):
    """v193: Phân tích 12 chỉ số âm học thật (F0, Formants F1-F4, Jitter, Shimmer, HNR, SNR, LUFS) trên Local Server."""
    raw = await audio.read()
    if not raw or len(raw) < 256:
        raise HTTPException(status_code=400, detail="Tệp âm thanh rỗng hoặc không hợp lệ.")
    try:
        res = await asyncio.to_thread(analyze_voice_acoustic_passport, raw, prompt_text)
        return JSONResponse(res)
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Lỗi phân tích âm học: {exc}")


@app.post("/api/v1/cloud-voice-proxy")
async def cloud_voice_cors_proxy(payload: Dict):
    """
    Cầu nối dự phòng cho ElevenLabs / Fish Audio / Cartesia / Gemini Voices khi mạng doanh nghiệp hoặc trình duyệt chặn CORS.
    Chỉ allowlist đúng 4 tên miền Voice Cloning tin cậy, không lưu API Key ra đĩa!
    """
    import urllib.parse
    import urllib.request
    import urllib.error

    target = str(payload.get("url") or "").strip()
    method = str(payload.get("method") or "GET").upper()
    if method not in ("GET", "POST"):
        raise HTTPException(status_code=405, detail="Chỉ hỗ trợ GET/POST.")
    parsed = urllib.parse.urlparse(target)
    host = (parsed.hostname or "").lower()
    if host not in ("api.elevenlabs.io", "api.fish.audio", "api.cartesia.ai", "generativelanguage.googleapis.com"):
        raise HTTPException(status_code=403, detail=f"Tên miền không nằm trong danh sách Voice Cloning tin cậy: {host}")

    raw_headers = payload.get("headers") if isinstance(payload.get("headers"), dict) else {}
    safe_headers = {str(k): str(v) for k, v in raw_headers.items() if str(k).lower() not in ("host", "origin", "referer", "content-length")}
    body_bytes = str(payload.get("body_text") or "").encode("utf-8") if method == "POST" else None

    def _call_sync():
        req = urllib.request.Request(target, data=body_bytes, headers=safe_headers, method=method)
        try:
            with urllib.request.urlopen(req, timeout=45.0) as resp:
                ct = resp.headers.get("Content-Type") or "application/octet-stream"
                return resp.status, ct, resp.read(25_000_000)
        except urllib.error.HTTPError as he:
            ct = he.headers.get("Content-Type") or "application/json"
            return he.code, ct, he.read(500_000)

    status_code, content_type, data = await asyncio.to_thread(_call_sync)
    return Response(content=data, status_code=status_code, media_type=content_type.split(";")[0].strip())


@app.websocket("/ws/progress")
async def websocket_progress(ws: WebSocket):
    await ws.accept()
    _active_ws_clients.add(ws)
    try:
        await ws.send_text(
            json.dumps(
                {
                    "type": "connected",
                    "gpu": hw_profile.gpu_name,
                    "device": hw_profile.device,
                },
                ensure_ascii=False,
            )
        )
        while True:
            await ws.receive_text()
    except WebSocketDisconnect:
        _active_ws_clients.discard(ws)
    except Exception:
        _active_ws_clients.discard(ws)


def _disable_windows_console_quickedit() -> None:
    """v238: Tat Windows Console QuickEdit Mode de click nham vao cua so .bat KHONG lam treo stdout/uvicorn."""
    if sys.platform != "win32":
        return
    try:
        import ctypes
        kernel32 = ctypes.windll.kernel32
        STD_INPUT_HANDLE = -10
        ENABLE_QUICK_EDIT_MODE = 0x0040
        ENABLE_EXTENDED_FLAGS = 0x0080
        handle = kernel32.GetStdHandle(STD_INPUT_HANDLE)
        if handle and handle != -1:
            mode = ctypes.c_uint32(0)
            if kernel32.GetConsoleMode(handle, ctypes.byref(mode)):
                new_mode = (mode.value & ~ENABLE_QUICK_EDIT_MODE) | ENABLE_EXTENDED_FLAGS
                kernel32.SetConsoleMode(handle, new_mode)
    except Exception:
        pass


if __name__ == "__main__":
    import sys
    import uvicorn

    _disable_windows_console_quickedit()

    try:
        if hasattr(sys.stdout, "reconfigure"):
            sys.stdout.reconfigure(encoding="utf-8", errors="replace")
        if hasattr(sys.stderr, "reconfigure"):
            sys.stderr.reconfigure(encoding="utf-8", errors="replace")
    except Exception:
        pass

    print("=" * 72, flush=True)
    print(f"[GIONG DANG] LOCAL AI SIDECAR ({SERVER_VERSION})", flush=True)
    print(f"[HW] GPU: {hw_profile.gpu_name} | VRAM: {hw_profile.vram_total_mb} MB | Device: {hw_profile.device.upper()}", flush=True)
    if hw_profile.driver_upgrade_hint:
        print(f"[INFO] {hw_profile.driver_upgrade_hint}", flush=True)
    print(f"[LOCAL]  http://127.0.0.1:{DEFAULT_PORT}", flush=True)
    for ip in hw_profile.lan_ips:
        print(f"[LAN]    http://{ip}:{DEFAULT_PORT}", flush=True)
    print("=" * 72, flush=True)
    uvicorn.run(app, host=DEFAULT_HOST, port=DEFAULT_PORT, log_level="info")
