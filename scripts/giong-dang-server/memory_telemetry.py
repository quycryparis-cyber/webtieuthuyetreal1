"""
===============================================================================
📊 GIỌNG ĐĂNG — ĐO BỘ NHỚ TIẾN TRÌNH THỰC TẾ (SPEC-BNS-MOD55-BG-v230 · Gate G8)
(scripts/giong-dang-server/memory_telemetry.py)
===============================================================================
- Đo trung thực RSS (WorkingSetSize) và PrivateUsage (Commit riêng tiến trình)
  trên Windows 64-bit (`ctypes` với `c_void_p` + `c_size_t`), Linux (`/proc/self/status`)
  và macOS (`resource.getrusage`).
- Khóa trần bộ nhớ `cap_mb = 1300.0 MB` và ngưỡng giảm nhịp `throttle_mb = 1100.0 MB`.
- TUYỆT ĐỐI KHÔNG gọi `EmptyWorkingSet` (tránh page-fault giật khựng audio).
===============================================================================
"""
from __future__ import annotations

import gc
import os
import re
import sys
from pathlib import Path
from typing import Dict

RAM_CAP_MB = 1300.0
RAM_THROTTLE_MB = 1100.0


def get_process_memory_mb(
    cap_mb: float = RAM_CAP_MB,
    throttle_mb: float = RAM_THROTTLE_MB,
) -> Dict[str, object]:
    """Đo trung thực WorkingSet (rss_mb) và PrivateUsage (private_mb) của tiến trình Python."""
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
    return {
        "rss_mb": rss_mb,
        "private_mb": eff_priv,
        "cap_mb": float(cap_mb),
        "throttle_mb": float(throttle_mb),
        "throttle_recommended": bool(eff_priv >= throttle_mb),
        "over_cap": bool(eff_priv > cap_mb),
    }


def recommend_edge_concurrency(
    normal_concurrency: int = 6,
    max_concurrency: int = 8,
    throttled_concurrency: int = 4,
    requested: int = 6,
) -> Dict[str, object]:
    """Tự động giảm số luồng song song về 4 khi PrivateUsage >= 1100 MB (khóa trần <= 1300 MB)."""
    mem = get_process_memory_mb()
    target = max(1, min(int(max_concurrency), int(requested or normal_concurrency)))
    if mem["throttle_recommended"]:
        target = min(target, int(throttled_concurrency))
    return {
        "concurrency": target,
        "memory": mem,
    }


def periodic_gc_cleanup(chunk_index: int, every_n_chunks: int = 6) -> bool:
    """
    Thu gom rác nhẹ mỗi 6 chunk.
    CẤM gọi Win32 EmptyWorkingSet (tránh page-fault gây giật/chậm audio).
    """
    step = max(1, int(every_n_chunks or 6))
    if chunk_index > 0 and (chunk_index % step == 0):
        gc.collect()
        return True
    return False
