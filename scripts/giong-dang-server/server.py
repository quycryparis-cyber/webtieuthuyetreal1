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
import json
import time
from typing import Dict, List, Optional, Set

from fastapi import FastAPI, File, Form, HTTPException, UploadFile, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, Response

from audio_pipeline import (
    encode_mono_f32_to_wav_bytes,
    ingest_reference_clip,
    load_profile_reference_bank,
)
from config import (
    DEFAULT_HOST,
    DEFAULT_PORT,
    SERVER_VERSION,
    detect_hardware_profile,
)
from engines import VoiceEngineOrchestrator
from ocr_icr_engine import LocalVietnameseIcrEngine

hw_profile = detect_hardware_profile()
orchestrator = VoiceEngineOrchestrator(hw_profile)
ocr_icr_engine = LocalVietnameseIcrEngine(hw_profile.device)

app = FastAPI(
    title="Giọng Đăng Local GPU Sidecar",
    version=SERVER_VERSION,
    description="Cầu nối nhân bản giọng nói đa ngữ khí 6 ngôn ngữ tối ưu RTX 3060 6GB VRAM.",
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
    ],
)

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


@app.get("/health")
async def health_check():
    engines = orchestrator.get_available_engines()
    ocr_st = ocr_icr_engine.get_status()
    lan_urls = [f"http://{ip}:{DEFAULT_PORT}" for ip in hw_profile.lan_ips]
    return JSONResponse(
        {
            "ok": True,
            "version": SERVER_VERSION,
            "gpu": hw_profile.gpu_name,
            "ocr_ready": bool(ocr_st.get("ready")),
            "ocr_details": ocr_st,
            "vram_total_mb": hw_profile.vram_total_mb,
            "driver_version": hw_profile.driver_version,
            "driver_cuda_max": hw_profile.driver_cuda_max,
            "device": hw_profile.device,
            "fp16_enabled": hw_profile.fp16_enabled,
            "sequential_offload": hw_profile.sequential_offload,
            "ffmpeg_available": hw_profile.ffmpeg_available,
            "driver_upgrade_hint": hw_profile.driver_upgrade_hint,
            "engines": [e["id"] for e in engines if e["ready"]],
            "vieneu_ready": any(e["id"] == "vieneu_tts_vi" and e["ready"] for e in engines),
            "openvoice_ready": any(e["id"] == "openvoice_v2_clone" and e["ready"] for e in engines),
            "engine_details": engines,
            "local_url": f"http://127.0.0.1:{DEFAULT_PORT}",
            "lan_urls": lan_urls,
        }
    )


@app.get("/api/v1/lan-info")
async def get_lan_info():
    lan_urls = [f"http://{ip}:{DEFAULT_PORT}" for ip in hw_profile.lan_ips]
    primary_mobile_url = lan_urls[0] if lan_urls else f"http://127.0.0.1:{DEFAULT_PORT}"
    return JSONResponse(
        {
            "ok": True,
            "local_url": f"http://127.0.0.1:{DEFAULT_PORT}",
            "lan_urls": lan_urls,
            "recommended_mobile_url": primary_mobile_url,
        }
    )


@app.post("/api/v1/profiles/{profile_id}/sync-bank")
async def sync_reference_bank(
    profile_id: str,
    ref_audio: List[UploadFile] = File(default=[]),
    ref_meta: List[str] = Form(default=[]),
):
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

    return JSONResponse({"ok": True, "profile_id": profile_id, "saved_count": len(saved), "clips": saved})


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
    wav_paths = [v["wav_path"] for v in bank.values() if v.get("wav_path")]
    if not wav_paths:
        raise HTTPException(status_code=400, detail="Chưa có mẫu ghi âm nào để tạo giọng thật.")

    if not orchestrator.openvoice.is_package_ready():
        raise HTTPException(
            status_code=503,
            detail="Máy chủ chưa cài xong OpenVoice v2 (PyTorch + OpenVoice). Hãy chạy Mo_Giong_Dang_Local_GPU.bat.",
        )

    try:
        train_res = orchestrator.openvoice.train_speaker_embedding(profile_id, wav_paths)
        return JSONResponse(
            {
                **train_res,
                "saved_clips": len(saved),
                "total_bank_clips": len(wav_paths),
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
    plan_json: str = Form(...),
    ref_audio: List[UploadFile] = File(default=[]),
    ref_meta: List[str] = Form(default=[]),
):
    t0 = time.perf_counter()
    try:
        plan = json.loads(plan_json)
        if not isinstance(plan, list) or not plan:
            raise ValueError("plan_json rỗng hoặc sai định dạng mảng.")
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Lỗi phân tích plan_json: {exc}")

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


@app.post("/api/v1/ocr/vietnamese-icr")
async def recognize_vietnamese_icr(
    image: UploadFile = File(...),
    lang: str = Form(default="vi"),
):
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


if __name__ == "__main__":
    import uvicorn

    print("=" * 72)
    print(f"🎙️  GIỌNG ĐĂNG LOCAL GPU SIDECAR ({SERVER_VERSION})")
    print(f"🖥️  GPU: {hw_profile.gpu_name} | VRAM: {hw_profile.vram_total_mb} MB | Device: {hw_profile.device.upper()}")
    if hw_profile.driver_upgrade_hint:
        print(f"💡 Lưu ý Driver: {hw_profile.driver_upgrade_hint}")
    print(f"🌐 Địa chỉ trên máy tính:  http://127.0.0.1:{DEFAULT_PORT}")
    for ip in hw_profile.lan_ips:
        print(f"📱 Địa chỉ Wi-Fi điện thoại: http://{ip}:{DEFAULT_PORT}")
    print("=" * 72)
    uvicorn.run(app, host=DEFAULT_HOST, port=DEFAULT_PORT, log_level="info")
