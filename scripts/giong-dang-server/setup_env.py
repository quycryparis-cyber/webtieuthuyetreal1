"""
===============================================================================
🛠️ TRÌNH CÀI ĐẶT & KHỞI CHẠY 1 CHẠM CHO GIỌNG ĐĂNG LOCAL GPU SIDECAR (v182-W2)
(scripts/giong-dang-server/setup_env.py)
===============================================================================
Tự động:
  1. Tạo môi trường ảo `.venv` hoàn toàn cô lập (không đụng Python hệ thống).
  2. Cài đặt gói lõi FastAPI + Pedalboard + pyloudnorm + edge-tts.
  3. Hỗ trợ tùy chọn `--install-gpu` để tự nhận diện Driver NVIDIA trên RTX 3060,
     chọn đúng PyTorch CUDA wheel (`cu121` / `cu118`) + cài `F5-TTS-Vietnamese`!
===============================================================================
"""
from __future__ import annotations

import argparse
import os
import subprocess
import sys
from pathlib import Path

from config import BASE_DIR, LOCAL_AI_HOME, detect_hardware_profile

VENV_DIR = LOCAL_AI_HOME / ".venv"
VENV_PYTHON = VENV_DIR / ("Scripts/python.exe" if os.name == "nt" else "bin/python")


def run_cmd(cmd: list[str], cwd: Path = BASE_DIR) -> int:
    print(f"\n▶ Đang chạy: {' '.join(cmd)}")
    return subprocess.call(cmd, cwd=str(cwd))


def ensure_venv() -> Path:
    if not VENV_PYTHON.exists():
        print(f"📦 Đang tạo môi trường ảo Python tại: {VENV_DIR}")
        rc = run_cmd([sys.executable, "-m", "venv", str(VENV_DIR)])
        if rc != 0 or not VENV_PYTHON.exists():
            raise RuntimeError("Không thể tạo môi trường ảo .venv.")
        run_cmd([str(VENV_PYTHON), "-m", "pip", "install", "--upgrade", "pip"])
    return VENV_PYTHON


def install_base(py: Path) -> None:
    print("⚙️ Đang cài đặt gói lõi Giọng Đăng (FastAPI, Pedalboard, pyloudnorm, edge-tts, OpenVoice v2 6 ngôn ngữ)...")
    rc = run_cmd([str(py), "-m", "pip", "install", "-r", str(BASE_DIR / "requirements-base.txt")])
    if rc != 0:
        raise RuntimeError("Cài đặt gói lõi thất bại.")
    # Đảm bảo PyTorch + OpenVoice v2 (MIT) luôn sẵn sàng để chuyển giọng thật đủ 6 ngôn ngữ ngay cả trên CPU
    has_ov2 = subprocess.call(
        [str(py), "-c", "import torch, librosa; from openvoice.api import ToneColorConverter"],
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    if has_ov2 != 0:
        hw = detect_hardware_profile()
        driver_major = 0
        try:
            driver_major = int(hw.driver_version.split(".")[0]) if hw.driver_version else 0
        except ValueError:
            driver_major = 0
        torch_idx = (
            "https://download.pytorch.org/whl/cu121"
            if driver_major >= 531
            else "https://download.pytorch.org/whl/cu118"
            if driver_major >= 522
            else "https://download.pytorch.org/whl/cpu"
        )
        run_cmd([str(py), "-m", "pip", "install", "torch", "torchaudio", "--index-url", torch_idx])
        run_cmd([str(py), "-m", "pip", "install", "--no-deps", "git+https://github.com/myshell-ai/OpenVoice.git"])
        run_cmd([str(py), "-m", "pip", "install", "librosa", "huggingface_hub", "unidecode", "pydub", "pypinyin", "jieba", "cn2an", "inflect", "eng_to_ipa"])
    # Tải sẵn bộ trọng số OpenVoice v2 (125MB) 1 lần duy nhất vào models_cache/openvoice_v2/
    run_cmd([str(py), "-c", "from openvoice_cloner import ensure_openvoice_v2_weights; ensure_openvoice_v2_weights(); print('OpenVoice v2 Ready!')"])
    # v208: Đảm bảo cài sẵn VieNeu-TTS v3 Turbo cho tiếng Việt 48kHz song song với OpenVoice v2 (6 ngôn ngữ)
    has_vn = subprocess.call(
        [str(py), "-c", "import vieneu"],
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    if has_vn != 0:
        run_cmd([str(py), "-m", "pip", "install", "vieneu"])


def install_gpu_cloning(py: Path) -> None:
    hw = detect_hardware_profile()
    driver_major = 0
    try:
        driver_major = int(hw.driver_version.split(".")[0]) if hw.driver_version else 0
    except ValueError:
        driver_major = 0

    print("\n" + "=" * 72)
    print(f"🖥️  Phát hiện GPU: {hw.gpu_name} | VRAM: {hw.vram_total_mb} MB | Driver: {hw.driver_version or 'N/A'}")
    if driver_major >= 531:
        torch_idx = "https://download.pytorch.org/whl/cu121"
        print("⚡ Driver hỗ trợ CUDA 12.1+ → Cài PyTorch CUDA 12.1 (FP16 tối ưu cho RTX 3060 6GB)!")
    elif driver_major >= 522:
        torch_idx = "https://download.pytorch.org/whl/cu118"
        print("⚡ Driver hỗ trợ CUDA 11.8 → Cài PyTorch CUDA 11.8 (FP16 tối ưu cho RTX 3060 6GB)!")
    else:
        torch_idx = "https://download.pytorch.org/whl/cpu"
        print(
            "⚠️  Driver NVIDIA hiện tại (< 522) hỗ trợ tối đa CUDA 11.5.\n"
            "💡 Mẹo: Cập nhật NVIDIA Driver mới nhất tại https://www.nvidia.com/drivers (2 phút)\n"
            "   rồi chạy lại tùy chọn [2] để mở khóa tốc độ GPU RTX 3060 gấp 10 lần!\n"
            "   Hiện tại trình cài đặt sẽ cài bản tương thích an toàn."
        )
    print("=" * 72)

    rc1 = run_cmd([str(py), "-m", "pip", "install", "torch", "torchaudio", "--index-url", torch_idx])
    if rc1 != 0:
        raise RuntimeError("Cài đặt PyTorch thất bại.")

    rc2 = run_cmd([str(py), "-m", "pip", "install", "-r", str(BASE_DIR / "requirements-gpu-cloning.txt")])
    if rc2 != 0:
        raise RuntimeError("Cài đặt F5-TTS-Vietnamese & gói giọng thật thất bại.")
    print("✅ Đã cài xong bộ lõi Nhân Bản Giọng Thật 95%+ (F5-TTS-Vietnamese)!")


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--install-base", action="store_true")
    parser.add_argument("--install-gpu", action="store_true")
    parser.add_argument("--run", action="store_true")
    args = parser.parse_args()

    py = ensure_venv()
    if args.install_base:
        install_base(py)
    if args.install_gpu:
        install_base(py)
        install_gpu_cloning(py)
    if args.run:
        # Đảm bảo fastapi đã có trước khi khởi chạy
        check = subprocess.call(
            [str(py), "-c", "import fastapi, uvicorn, numpy"],
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )
        if check != 0:
            install_base(py)
        os.execv(str(py), [str(py), str(BASE_DIR / "server.py")])


if __name__ == "__main__":
    main()
