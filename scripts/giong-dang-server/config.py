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
SERVER_VERSION = "2.5.0-v228-turbo-inmemory-microrhythm-colab"
TARGET_SAMPLE_RATE = 24000
TARGET_LUFS = -18.0


def probe_system_memory_and_cpu() -> Dict[str, object]:
    """Đo chính xác tổng RAM, RAM khả dụng & số nhân CPU để tự chia luồng song song mượt 0% lag app."""
    logical_cpus = max(1, int(os.cpu_count() or 4))
    physical_cores = max(1, logical_cpus // 2 if logical_cpus >= 4 else logical_cpus)
    total_ram_gb = 8.0
    avail_ram_gb = 4.0

    try:
        if os.name == "nt":
            import ctypes

            class MEMORYSTATUSEX(ctypes.Structure):
                _fields_ = [
                    ("dwLength", ctypes.c_ulong),
                    ("dwMemoryLoad", ctypes.c_ulong),
                    ("ullTotalPhys", ctypes.c_ulonglong),
                    ("ullAvailPhys", ctypes.c_ulonglong),
                    ("ullTotalPageFile", ctypes.c_ulonglong),
                    ("ullAvailPageFile", ctypes.c_ulonglong),
                    ("ullTotalVirtual", ctypes.c_ulonglong),
                    ("ullAvailVirtual", ctypes.c_ulonglong),
                    ("ullAvailExtendedVirtual", ctypes.c_ulonglong),
                ]

            stat = MEMORYSTATUSEX()
            stat.dwLength = ctypes.sizeof(MEMORYSTATUSEX)
            if ctypes.windll.kernel32.GlobalMemoryStatusEx(ctypes.byref(stat)):
                total_ram_gb = round(stat.ullTotalPhys / (1024.0 ** 3), 1)
                avail_ram_gb = round(stat.ullAvailPhys / (1024.0 ** 3), 1)
        elif hasattr(os, "sysconf"):
            pages = os.sysconf("SC_PHYS_PAGES")
            page_size = os.sysconf("SC_PAGE_SIZE")
            total_ram_gb = round((pages * page_size) / (1024.0 ** 3), 1)
            avail_ram_gb = round(total_ram_gb * 0.55, 1)
    except Exception:
        pass

    # Chừa tối thiểu 2 luồng CPU & 2.5GB RAM cho Windows + trình duyệt để app luôn mượt 60fps không lag!
    usable_threads = max(2, logical_cpus - 2)
    max_auto_by_cpu = max(1, min(6, int(round(physical_cores * 0.55))))
    max_turbo_by_cpu = max(max_auto_by_cpu, min(8, usable_threads // 2))
    # Mỗi thực thể VieNeu ONNX CPU tốn ~0.95 GB RAM:
    # - Mức Tự động cân bằng (auto): dùng tối đa ~35% tổng RAM (chừa >=2.5GB trống) -> máy mượt 60fps không lag
    # - Mức Tăng tốc tối đa (turbo): dùng tối đa ~62% tổng RAM (chừa >=1.5GB trống) -> chạy nhiều câu nhất có thể
    auto_ram_budget = max(0.95, min(total_ram_gb * 0.35, max(1.0, avail_ram_gb - 2.5)))
    turbo_ram_budget = max(0.95, min(total_ram_gb * 0.62, max(1.0, avail_ram_gb - 1.5)))
    recommended_cpu_slots = max(1, min(max_auto_by_cpu, int(auto_ram_budget / 0.95)))
    max_turbo_slots = max(recommended_cpu_slots, min(max_turbo_by_cpu, int(turbo_ram_budget / 0.90)))

    return {
        "total_ram_gb": total_ram_gb,
        "available_ram_gb": avail_ram_gb,
        "cpu_physical_cores": physical_cores,
        "cpu_logical_threads": logical_cpus,
        "recommended_cpu_slots": recommended_cpu_slots,
        "max_turbo_slots": max_turbo_slots,
    }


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
    total_ram_gb: float = 8.0
    available_ram_gb: float = 4.0
    cpu_physical_cores: int = 4
    cpu_logical_threads: int = 8
    recommended_cpu_slots: int = 2
    max_turbo_slots: int = 3
    gpu_batch_size: int = 12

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
    sys_mem = probe_system_memory_and_cpu()
    gpu_batch = 12 if vram_mb <= 6500 else (20 if vram_mb <= 12500 else 32)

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
        total_ram_gb=float(sys_mem["total_ram_gb"]),
        available_ram_gb=float(sys_mem["available_ram_gb"]),
        cpu_physical_cores=int(sys_mem["cpu_physical_cores"]),
        cpu_logical_threads=int(sys_mem["cpu_logical_threads"]),
        recommended_cpu_slots=int(sys_mem["recommended_cpu_slots"]),
        max_turbo_slots=int(sys_mem["max_turbo_slots"]),
        gpu_batch_size=gpu_batch,
    )


def get_process_memory_mb() -> Dict[str, float]:
    """
    v228 (Gate G2): Đo trung thực bộ nhớ tiến trình Sidecar Python trên cả Windows 64-bit & Linux (Google Colab).
    - Windows: ctypes `PROCESS_MEMORY_COUNTERS_EX` với `ctypes.c_size_t` trả cả `rss_mb` (WorkingSetSize)
      và `private_mb` (PrivateUsage / Commit thực tế của tiến trình).
    - Linux: đọc `/proc/self/status` (`VmRSS` & `RssAnon`), dự phòng `resource.getrusage`.
    """
    rss_mb = 0.0
    private_mb = 0.0
    try:
        if os.name == "nt":
            import ctypes

            class PROCESS_MEMORY_COUNTERS_EX(ctypes.Structure):
                _fields_ = [
                    ("cb", ctypes.c_ulong),
                    ("PageFaultCount", ctypes.c_ulong),
                    ("PeakWorkingSetSize", ctypes.c_size_t),
                    ("WorkingSetSize", ctypes.c_size_t),
                    ("QuotaPeakPagedPoolUsage", ctypes.c_size_t),
                    ("QuotaPagedPoolUsage", ctypes.c_size_t),
                    ("QuotaPeakNonPagedPoolUsage", ctypes.c_size_t),
                    ("QuotaNonPagedPoolUsage", ctypes.c_size_t),
                    ("PagefileUsage", ctypes.c_size_t),
                    ("PeakPagefileUsage", ctypes.c_size_t),
                    ("PrivateUsage", ctypes.c_size_t),
                ]

            pmc = PROCESS_MEMORY_COUNTERS_EX()
            pmc.cb = ctypes.sizeof(PROCESS_MEMORY_COUNTERS_EX)
            kernel32 = ctypes.WinDLL("kernel32", use_last_error=True)
            psapi = ctypes.WinDLL("psapi", use_last_error=True)
            kernel32.GetCurrentProcess.restype = ctypes.c_void_p
            psapi.GetProcessMemoryInfo.argtypes = [ctypes.c_void_p, ctypes.c_void_p, ctypes.c_ulong]
            psapi.GetProcessMemoryInfo.restype = ctypes.c_bool
            handle = kernel32.GetCurrentProcess()
            if psapi.GetProcessMemoryInfo(handle, ctypes.byref(pmc), pmc.cb):
                rss_mb = round(pmc.WorkingSetSize / (1024.0 * 1024.0), 1)
                priv_bytes = pmc.PrivateUsage or pmc.PagefileUsage or pmc.WorkingSetSize
                private_mb = round(priv_bytes / (1024.0 * 1024.0), 1)
        else:
            status_path = Path("/proc/self/status")
            if status_path.exists():
                txt = status_path.read_text(encoding="utf-8", errors="ignore")
                m_rss = re.search(r"VmRSS:\s+(\d+)\s+kB", txt)
                m_anon = re.search(r"RssAnon:\s+(\d+)\s+kB", txt)
                if m_rss:
                    rss_mb = round(int(m_rss.group(1)) / 1024.0, 1)
                if m_anon:
                    private_mb = round(int(m_anon.group(1)) / 1024.0, 1)
            if rss_mb <= 0.0:
                import resource
                import sys

                ru = resource.getrusage(resource.RUSAGE_SELF).ru_maxrss
                rss_mb = round((ru / (1024.0 * 1024.0)) if sys.platform == "darwin" else (ru / 1024.0), 1)
            if private_mb <= 0.0:
                private_mb = rss_mb
    except Exception:
        pass
    return {"rss_mb": rss_mb, "private_mb": private_mb or rss_mb}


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
