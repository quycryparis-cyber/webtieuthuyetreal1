"""
===============================================================================
🎙️ GIỌNG ĐĂNG LOCAL GPU SIDECAR — CẤU HÌNH HỆ THỐNG & DÒ PHẦN CỨNG (v182-W2)
===============================================================================
- Tự dò card NVIDIA GPU, VRAM (tối ưu riêng cho RTX 3060 6GB VRAM với cơ chế
  Sequential Offload + FP16), phiên bản Driver & CUDA khả dụng.
- Tự lấy địa chỉ IP mạng Wi-Fi LAN để điện thoại kết nối cùng mạng trong 1 chạm.
===============================================================================
"""
from __future__ import annotations

import os
import re
import socket
import subprocess
from dataclasses import dataclass, asdict
from pathlib import Path
from typing import Dict, List, Optional

BASE_DIR = Path(__file__).resolve().parent
# v185-CLEAN: Lưu môi trường Python (.venv) & trọng số AI nặng ra ngoài thư mục dự án (%LOCALAPPDATA%\GiongDangLocalAI)
# để thư mục mã nguồn web tĩnh luôn siêu nhẹ (~100 MB thay vì 2 GB)!
LOCAL_AI_HOME = Path(os.environ.get("GIONGDANG_AI_HOME") or (Path(os.environ.get("LOCALAPPDATA") or Path.home()) / "GiongDangLocalAI"))
VOICE_BANK_DIR = LOCAL_AI_HOME / "voice_bank_cache"
MODELS_CACHE_DIR = LOCAL_AI_HOME / "models_cache"
VOICE_BANK_DIR.mkdir(parents=True, exist_ok=True)
MODELS_CACHE_DIR.mkdir(parents=True, exist_ok=True)

DEFAULT_HOST = os.environ.get("GIONGDANG_HOST", "0.0.0.0")
DEFAULT_PORT = int(os.environ.get("GIONGDANG_PORT", "7865"))
SERVER_VERSION = "2.1.0-v190-market-proxy"
TARGET_SAMPLE_RATE = 24000
TARGET_LUFS = -16.0


@dataclass
class HardwareProfile:
    gpu_name: str
    vram_total_mb: int
    driver_version: str
    driver_cuda_max: str
    torch_available: bool
    torch_cuda_ready: bool
    device: str  # "cuda" | "cpu"
    fp16_enabled: bool
    sequential_offload: bool
    driver_upgrade_hint: str
    ffmpeg_available: bool
    lan_ips: List[str]

    def to_dict(self) -> Dict:
        return asdict(self)


def discover_lan_ipv4_addresses() -> List[str]:
    """Lấy toàn bộ địa chỉ IPv4 mạng Wi-Fi / LAN cục bộ để điện thoại kết nối."""
    found: List[str] = []
    try:
        # Kết nối UDP giả (không gửi gói tin) để tìm IP giao diện mạng chính đang ra Internet/Wi-Fi
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        try:
            s.connect(("8.8.8.8", 80))
            primary_ip = s.getsockname()[0]
            if primary_ip and not primary_ip.startswith("127."):
                found.append(primary_ip)
        finally:
            s.close()
    except OSError:
        pass

    try:
        hostname = socket.gethostname()
        for info in socket.getaddrinfo(hostname, None, socket.AF_INET):
            ip = info[4][0]
            if ip and not ip.startswith("127.") and not ip.startswith("169.254.") and ip not in found:
                found.append(ip)
    except OSError:
        pass

    return found


def probe_nvidia_smi() -> Dict[str, str]:
    info = {"gpu_name": "", "vram_mb": "0", "driver": "", "cuda_max": ""}
    try:
        out = subprocess.check_output(
            ["nvidia-smi", "--query-gpu=name,memory.total,driver_version", "--format=csv,noheader,nounits"],
            stderr=subprocess.DEVNULL,
            timeout=4,
            text=True,
        ).strip()
        if out:
            parts = [p.strip() for p in out.splitlines()[0].split(",")]
            if len(parts) >= 3:
                info["gpu_name"] = parts[0]
                info["vram_mb"] = re.sub(r"[^\d]", "", parts[1]) or "0"
                info["driver"] = parts[2]
        banner = subprocess.check_output(
            ["nvidia-smi"], stderr=subprocess.DEVNULL, timeout=4, text=True
        )
        m = re.search(r"CUDA Version:\s*([0-9.]+)", banner)
        if m:
            info["cuda_max"] = m.group(1)
    except Exception:
        pass
    return info


def check_ffmpeg_available() -> bool:
    try:
        subprocess.check_output(["ffmpeg", "-version"], stderr=subprocess.DEVNULL, timeout=3)
        return True
    except Exception:
        return False


def detect_hardware_profile() -> HardwareProfile:
    import importlib.util

    smi = probe_nvidia_smi()
    vram_mb = int(smi["vram_mb"] or 0)
    driver = smi["driver"]
    cuda_max = smi["cuda_max"]

    driver_major = 0
    try:
        driver_major = int(driver.split(".")[0]) if driver else 0
    except ValueError:
        driver_major = 0

    # Kiểm tra torch bằng find_spec (< 1ms) để server khởi động trong ~1 giây;
    # chỉ import torch kiểm tra CUDA khi driver >= 522 (tránh treo 15-25s vô ích trên bản torch+cpu!)
    torch_ok = importlib.util.find_spec("torch") is not None
    cuda_ok = False
    if torch_ok and driver_major >= 522:
        try:
            import torch  # type: ignore

            cuda_ok = bool(torch.cuda.is_available())
        except Exception:
            cuda_ok = False

    hint = ""
    if smi["gpu_name"] and not cuda_ok:
        if 0 < driver_major < 522:
            hint = (
                f"Card {smi['gpu_name']} đang dùng Driver {driver} (CUDA {cuda_max or '11.5'}). "
                "Cập nhật NVIDIA Game Ready Driver (>= 531) tại nvidia.com/drivers để mở khóa tăng tốc CUDA FP16 gấp 10 lần! "
                "Hiện server vẫn chạy ổn định ở chế độ CPU."
            )
        elif not torch_ok:
            hint = "Chưa cài PyTorch CUDA trong môi trường ảo .venv — chạy Mo_Giong_Dang_Local_GPU.bat để cài tự động."
        else:
            hint = "PyTorch hiện đang là bản CPU. Chạy tùy chọn cài gói GPU CUDA để tăng tốc."

    # Tối ưu riêng cho 6GB VRAM (RTX 3060 Laptop): bật FP16 + Sequential Offload nếu VRAM <= 8192 MB
    sequential_offload = True if vram_mb <= 8192 else False

    return HardwareProfile(
        gpu_name=smi["gpu_name"] or "CPU Mode (Không phát hiện NVIDIA GPU)",
        vram_total_mb=vram_mb,
        driver_version=driver,
        driver_cuda_max=cuda_max,
        torch_available=torch_ok,
        torch_cuda_ready=cuda_ok,
        device="cuda" if cuda_ok else "cpu",
        fp16_enabled=cuda_ok,
        sequential_offload=sequential_offload,
        driver_upgrade_hint=hint,
        ffmpeg_available=check_ffmpeg_available(),
        lan_ips=discover_lan_ipv4_addresses(),
    )


def release_gpu_vram() -> None:
    """Giải phóng VRAM giữa các chặng xử lý (chống OOM trên card 6GB VRAM)."""
    try:
        import gc
        gc.collect()
        import torch  # type: ignore

        if torch.cuda.is_available():
            torch.cuda.empty_cache()
            torch.cuda.ipc_collect()
    except Exception:
        pass
