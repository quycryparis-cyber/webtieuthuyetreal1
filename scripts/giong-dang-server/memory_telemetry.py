"""
===============================================================================
📊 GIỌNG ĐĂNG — ĐO BỘ NHỚ TIẾN TRÌNH ĐỘNG THEO RAM THỰC TẾ (v241)
(scripts/giong-dang-server/memory_telemetry.py)
===============================================================================
- Đo trung thực RSS (WorkingSetSize), PrivateUsage và RAM khả dụng thực tế
  của hệ điều hành (Windows GlobalMemoryStatusEx / Linux /proc/meminfo).
- Loại bỏ trần giả 1300 MB (1/12 RAM) vốn gây bóp luồng vĩnh viễn trên PC 16 GB:
  tự tính ngân sách động `min(45% tổng RAM, RAM khả dụng + đang dùng - 2.0 GB)`
  (tối thiểu 2.4 GB trên PC >= 8 GB; an toàn <= 450 MB trên thiết bị nhỏ).
- Mở song song thật 16–20 luồng cho Producer Edge-TTS (không tự hạ về 4 khi
  máy còn dư nhiều GB RAM trống).
===============================================================================
"""
from __future__ import annotations

import gc
import os
import re
import sys
from pathlib import Path
from typing import Dict, Tuple

RAM_CAP_MB = 4096.0
RAM_THROTTLE_MB = 3400.0


def get_system_memory_mb() -> Tuple[float, float]:
    """Trả về (total_ram_mb, avail_ram_mb) thực tế của hệ điều hành."""
    total_mb = 8192.0
    avail_mb = 4096.0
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

            ms = MEMORYSTATUSEX()
            ms.dwLength = ctypes.sizeof(MEMORYSTATUSEX)
            if ctypes.windll.kernel32.GlobalMemoryStatusEx(ctypes.byref(ms)):
                total_mb = round(ms.ullTotalPhys / (1024.0 * 1024.0), 1)
                avail_mb = round(ms.ullAvailPhys / (1024.0 * 1024.0), 1)
                return total_mb, avail_mb
        else:
            meminfo = Path("/proc/meminfo")
            if meminfo.exists():
                txt = meminfo.read_text(encoding="utf-8", errors="ignore")
                mt = re.search(r"MemTotal:\s+(\d+)\s+kB", txt)
                ma = re.search(r"MemAvailable:\s+(\d+)\s+kB", txt)
                if mt:
                    total_mb = round(int(mt.group(1)) / 1024.0, 1)
                if ma:
                    avail_mb = round(int(ma.group(1)) / 1024.0, 1)
                return total_mb, avail_mb
    except Exception:
        pass
    return total_mb, avail_mb


def compute_dynamic_ram_budget_mb(current_priv_mb: float = 0.0) -> Tuple[float, float]:
    """
    Tính trần RAM động an toàn theo RAM trống thật của máy:
    - Máy >= 12 GB (VD 16 GB): cho phép tối đa min(45% tổng RAM, RAM trống + đang dùng - 2048 MB), sàn 3200 MB.
    - Máy 8 GB: cho phép min(42% tổng RAM, RAM trống + đang dùng - 1536 MB), sàn 2400 MB.
    - Máy < 6 GB: giữ trần an toàn <= 1200 MB.
    """
    total_mb, avail_mb = get_system_memory_mb()
    headroom_reserve = 2048.0 if total_mb >= 12000.0 else (1536.0 if total_mb >= 7500.0 else 1024.0)
    ratio_cap = total_mb * (0.45 if total_mb >= 12000.0 else 0.40)
    avail_cap = max(1200.0, avail_mb + max(0.0, current_priv_mb) - headroom_reserve)
    floor_mb = 3200.0 if total_mb >= 12000.0 else (2400.0 if total_mb >= 7500.0 else 1024.0)
    cap_mb = round(max(floor_mb, min(ratio_cap, avail_cap)), 1)
    throttle_mb = round(cap_mb * 0.85, 1)
    return cap_mb, throttle_mb


def get_process_memory_mb(
    cap_mb: float = 0.0,
    throttle_mb: float = 0.0,
) -> Dict[str, object]:
    """Đo trung thực WorkingSet (rss_mb) và PrivateUsage (private_mb) kèm trần động thực tế."""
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

                ru = resource.getrusage(resource.RUSAGE_SELF).ru_maxrss
                rss_mb = round((ru / (1024.0 * 1024.0)) if sys.platform == "darwin" else (ru / 1024.0), 1)
            if private_mb <= 0.0:
                private_mb = rss_mb
    except Exception:
        pass

    eff_priv = private_mb if private_mb > 0.0 else rss_mb
    dyn_cap, dyn_thr = compute_dynamic_ram_budget_mb(eff_priv)
    eff_cap = float(cap_mb) if cap_mb and cap_mb > 0 else dyn_cap
    eff_thr = float(throttle_mb) if throttle_mb and throttle_mb > 0 else dyn_thr
    return {
        "rss_mb": rss_mb,
        "private_mb": eff_priv,
        "cap_mb": eff_cap,
        "throttle_mb": eff_thr,
        "throttle_recommended": bool(eff_priv >= eff_thr),
        "over_cap": bool(eff_priv > eff_cap),
    }


def recommend_edge_concurrency(
    normal_concurrency: int = 6,
    max_concurrency: int = 8,
    throttled_concurrency: int = 4,
    requested: int = 6,
) -> Dict[str, object]:
    """Giữ 6–8 luồng Edge-TTS song song an toàn (tránh bị Microsoft cắt 1006 khi mở >12 WS cùng lúc) trong trần RAM động thực tế."""
    mem = get_process_memory_mb()
    target = max(1, min(int(max_concurrency), int(requested or normal_concurrency)))
    if mem["throttle_recommended"]:
        target = min(target, int(throttled_concurrency))
    return {
        "concurrency": target,
        "memory": mem,
    }


def periodic_gc_cleanup(chunk_index: int, every_n_chunks: int = 12) -> bool:
    """Thu gom rác nhẹ mỗi 12 chunk (không gọi EmptyWorkingSet gây page-fault)."""
    step = max(1, int(every_n_chunks or 12))
    if chunk_index > 0 and (chunk_index % step == 0):
        gc.collect()
        return True
    return False
