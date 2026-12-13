"""
===============================================================================
🛠️ TRÌNH CÀI ĐẶT & TỰ CẬP NHẬT 1 CHẠM CHO GIỌNG ĐĂNG LOCAL AI (~2.7 GB · v239)
(scripts/giong-dang-server/setup_env.py)
===============================================================================
Tự động trên máy người dùng mới (0 cần Git!):
  1. Tạo môi trường ảo `.venv` cô lập trong `%LOCALAPPDATA%/GiongDangLocalAI/.venv`.
  2. Cài toàn bộ gói lõi (`requirements-base.txt`: FastAPI, Uvicorn, SciPy,
     Pedalboard, pyloudnorm, Edge-TTS, gTTS, librosa, huggingface_hub...).
  3. Tự nhận diện GPU NVIDIA để chọn đúng PyTorch (`cu121`/`cu118`/`cpu`),
     cài `MyShell-OpenVoice` trực tiếp từ URL `.zip` GitHub (KHÔNG CẦN GIT!)
     và cài `vieneu` (VieNeu-TTS v3 Turbo tiếng Việt 48 kHz).
  4. Tải sẵn bộ trọng số OpenVoice v2 (125 MB) + VieNeu-TTS v3 Turbo (~1.1 GB)
     (bỏ qua ngay nếu máy đã có sẵn, lần cập nhật sau chỉ mất ~5 giây!).
  5. Chạy Self-Verify kiểm chứng đủ mọi thư viện & tệp trọng số trước khi hoàn tất!
===============================================================================
"""
from __future__ import annotations

import argparse
import os
import subprocess
import sys
from pathlib import Path

from config import BASE_DIR, LOCAL_AI_HOME, MODELS_CACHE_DIR, detect_hardware_profile

VENV_DIR = LOCAL_AI_HOME / ".venv"
VENV_PYTHON = VENV_DIR / ("Scripts/python.exe" if os.name == "nt" else "bin/python")
OPENVOICE_ZIP_URL = "https://github.com/myshell-ai/OpenVoice/archive/refs/heads/main.zip"


def run_cmd(cmd: list[str], cwd: Path = BASE_DIR) -> int:
    print(f"\n▶ Đang chạy: {' '.join(cmd)}", flush=True)
    return subprocess.call(cmd, cwd=str(cwd))


def ensure_venv() -> Path:
    if not VENV_PYTHON.exists():
        print(f"📦 Đang tạo môi trường ảo Python tại: {VENV_DIR}", flush=True)
        rc = run_cmd([sys.executable, "-m", "venv", str(VENV_DIR)])
        if rc != 0 or not VENV_PYTHON.exists():
            raise RuntimeError("Không thể tạo môi trường ảo .venv.")
        run_cmd([str(VENV_PYTHON), "-m", "pip", "install", "--upgrade", "pip"])
    return VENV_PYTHON


def _resolve_torch_index_url() -> tuple[str, str]:
    hw = detect_hardware_profile()
    driver_major = 0
    try:
        driver_major = int(hw.driver_version.split(".")[0]) if hw.driver_version else 0
    except ValueError:
        driver_major = 0
    if driver_major >= 531:
        return "https://download.pytorch.org/whl/cu121", f"CUDA 12.1 ({hw.gpu_name})"
    if driver_major >= 522:
        return "https://download.pytorch.org/whl/cu118", f"CUDA 11.8 ({hw.gpu_name})"
    return "https://download.pytorch.org/whl/cpu", f"CPU an toàn ({hw.gpu_name})"


def _resolve_req_base_file() -> Path:
    for name in ("requirements-base.txt", "requirements.txt"):
        p = BASE_DIR / name
        if p.exists():
            return p
    raise FileNotFoundError("Không tìm thấy requirements-base.txt trong thư mục máy chủ.")


def _has_import(py: Path, stmt: str) -> bool:
    return (
        subprocess.call(
            [str(py), "-c", stmt],
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )
        == 0
    )


def install_base(py: Path, prewarm_vieneu: bool = False) -> None:
    req_file = _resolve_req_base_file()
    print("⚙️ [1/4] Đang cài đặt / kiểm tra gói lõi máy chủ (FastAPI, Uvicorn, SciPy, Pedalboard, Edge-TTS, gTTS)...", flush=True)
    rc = run_cmd([str(py), "-m", "pip", "install", "-r", str(req_file)])
    if rc != 0:
        raise RuntimeError("Cài đặt gói lõi requirements-base.txt thất bại.")

    # 2. PyTorch + OpenVoice v2 (từ URL ZIP trực tiếp — 0 cần Git!)
    if not _has_import(py, "import torch, torchaudio"):
        torch_idx, label = _resolve_torch_index_url()
        print(f"🔥 [2/4] Đang cài PyTorch & TorchAudio ({label})...", flush=True)
        rc_t = run_cmd([str(py), "-m", "pip", "install", "torch", "torchaudio", "--index-url", torch_idx])
        if rc_t != 0:
            raise RuntimeError("Cài đặt PyTorch/TorchAudio thất bại.")
    else:
        print("✅ [2/4] PyTorch & TorchAudio đã có sẵn — giữ nguyên không tải lại!", flush=True)

    if not _has_import(py, "from openvoice.api import ToneColorConverter"):
        print("🧬 [2b/4] Đang cài MyShell OpenVoice v2 (từ gói ZIP chính thức, không cần Git)...", flush=True)
        rc_ov = run_cmd([str(py), "-m", "pip", "install", "--no-deps", OPENVOICE_ZIP_URL])
        if rc_ov != 0:
            raise RuntimeError("Cài đặt OpenVoice v2 thất bại.")
    else:
        print("✅ [2b/4] MyShell OpenVoice v2 đã có sẵn!", flush=True)

    # 3. VieNeu-TTS v3 Turbo (tiếng Việt 48 kHz ngoại tuyến)
    if not _has_import(py, "import vieneu"):
        print("🎙️ [3/4] Đang cài VieNeu-TTS v3 Turbo (48 kHz tiếng Việt ngoại tuyến)...", flush=True)
        rc_vn = run_cmd([str(py), "-m", "pip", "install", "vieneu"])
        if rc_vn != 0:
            print("⚠️ Cảnh báo: Chưa cài được VieNeu-TTS (OpenVoice v2 Turbo 6 ngôn ngữ vẫn hoạt động bình thường).", flush=True)
    else:
        print("✅ [3/4] VieNeu-TTS v3 Turbo đã có sẵn!", flush=True)

    # 4. Tải sẵn trọng số OpenVoice v2 (125 MB) & tùy chọn nạp trước VieNeu-TTS (~1.1 GB)
    print("📥 [4/4] Đang tải / kiểm tra bộ trọng số OpenVoice v2 (~125 MB, bỏ qua nếu đã có)...", flush=True)
    rc_w = run_cmd(
        [
            str(py),
            "-c",
            "import sys; sys.path.insert(0, r'" + str(BASE_DIR) + "'); "
            "from openvoice_cloner import ensure_openvoice_v2_weights; "
            "cfg, ckpt = ensure_openvoice_v2_weights(); "
            "print(f'OpenVoice v2 Weights OK: {ckpt} ({ckpt.stat().st_size // (1024*1024)} MB)')",
        ]
    )
    if rc_w != 0:
        raise RuntimeError("Tải bộ trọng số OpenVoice v2 thất bại — vui lòng kiểm tra kết nối mạng.")

    if prewarm_vieneu and _has_import(py, "import vieneu"):
        print("📥 [4b/4] Đang kiểm tra / tải sẵn bộ trọng số VieNeu-TTS v3 Turbo (~1,1 GB, tự bỏ qua nếu đã có)...", flush=True)
        run_cmd(
            [
                str(py),
                "-c",
                "from vieneu import Vieneu\n"
                "try:\n"
                "    _m = Vieneu(mode='v3turbo', device='cpu')\n"
                "    print('VieNeu-TTS v3 Turbo Weights OK!')\n"
                "except Exception as _e:\n"
                "    print(f'VieNeu prewarm note (se tu tai khi doc offline): {_e}')\n",
            ]
        )

    verify_installation(py)


def verify_installation(py: Path) -> None:
    print("🧪 Đang tự kiểm chứng toàn bộ mô-đun & trọng số sau cài đặt...", flush=True)
    check_code = (
        f"import importlib.util, sys; sys.path.insert(0, r'{BASE_DIR}'); "
        "import fastapi, uvicorn, numpy, scipy, soundfile, pedalboard, pyloudnorm, edge_tts, aiohttp, librosa, huggingface_hub, torch, torchaudio; "
        "from openvoice.api import ToneColorConverter; "
        "from openvoice_cloner import OV2_CKPT_PATH, OV2_CONFIG_PATH; "
        "assert OV2_CONFIG_PATH.exists() and OV2_CKPT_PATH.exists() and OV2_CKPT_PATH.stat().st_size > 50_000_000, f'Thieu trong so OpenVoice v2: {OV2_CKPT_PATH}'; "
        "has_vn = importlib.util.find_spec('vieneu') is not None; "
        "has_gtts = importlib.util.find_spec('gtts') is not None; "
        "print(f'VOICE_ENGINE_27GB_VERIFIED_OK | ckpt_mb={OV2_CKPT_PATH.stat().st_size // (1024*1024)} | vieneu={has_vn} | gtts={has_gtts}')"
    )
    rc = run_cmd([str(py), "-c", check_code])
    if rc != 0:
        raise RuntimeError("Kiểm chứng sau cài đặt thất bại — thiếu thư viện lõi hoặc tệp trọng số OpenVoice v2.")


def install_gpu_cloning(py: Path) -> None:
    hw = detect_hardware_profile()
    torch_idx, label = _resolve_torch_index_url()

    print("\n" + "=" * 72, flush=True)
    print(f"🖥️  Phát hiện GPU: {hw.gpu_name} | VRAM: {hw.vram_total_mb} MB | Driver: {hw.driver_version or 'N/A'}", flush=True)
    print(f"⚡ Cấu hình PyTorch: {label}", flush=True)
    print("=" * 72, flush=True)

    rc1 = run_cmd([str(py), "-m", "pip", "install", "torch", "torchaudio", "--index-url", torch_idx])
    if rc1 != 0:
        raise RuntimeError("Cài đặt PyTorch thất bại.")

    req_gpu = BASE_DIR / "requirements-gpu-cloning.txt"
    if req_gpu.exists():
        rc2 = run_cmd([str(py), "-m", "pip", "install", "-r", str(req_gpu)])
        if rc2 != 0:
            raise RuntimeError("Cài đặt gói giọng thật GPU thất bại.")
    print("✅ Đã hoàn tất cấu hình GPU!", flush=True)


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--install-base", action="store_true")
    parser.add_argument("--install-full-27gb", action="store_true")
    parser.add_argument("--install-gpu", action="store_true")
    parser.add_argument("--verify-only", action="store_true")
    parser.add_argument("--run", action="store_true")
    args = parser.parse_args()

    py = ensure_venv()
    if args.verify_only:
        verify_installation(py)
        return
    if args.install_full_27gb:
        install_base(py, prewarm_vieneu=True)
    elif args.install_base:
        install_base(py, prewarm_vieneu=False)
    if args.install_gpu:
        install_base(py, prewarm_vieneu=True)
        install_gpu_cloning(py)
    if args.run:
        if not _has_import(py, "import fastapi, uvicorn, numpy, torch; from openvoice.api import ToneColorConverter"):
            install_base(py, prewarm_vieneu=False)
        os.execv(str(py), [str(py), str(BASE_DIR / "server.py")])


if __name__ == "__main__":
    main()
