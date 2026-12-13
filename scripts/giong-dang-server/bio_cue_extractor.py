"""
===============================================================================
🫁 GIỌNG ĐĂNG — BỘ TRÍCH XUẤT & CHỌN ÂM THANH SINH HỌC TỰ NHIÊN (v233 · Gate G5)
(scripts/giong-dang-server/bio_cue_extractor.py)
===============================================================================
SPEC-BNS-MOD55-BG-v230 · Mục 3.2 & 3.3:
  1. Quét file ghi âm `natural_breath` (và các khoảng lặng/cạnh câu trong 8 file còn lại)
     để trích xuất đoạn vô thanh dải cao (1.8–7.0 kHz, không có F0 hữu thanh 75–320 Hz,
     ZCR cao) thành 5 nhóm âm sinh học PCM16 WAV (< 400 KB tổng cộng):
       - `hit`      (160–320 ms): hít nhẹ tự nhiên
       - `hit_sau`  (300–520 ms): hít sâu chuẩn bị cao trào
       - `tho_dai`  (450–820 ms): thở dài mệt mỏi / cảm xúc
       - `cuoi_nhe` (240–480 ms): cười khẽ bằng hơi mũi
       - `moi_nhe`  (45–95 ms)  : tách môi nhẹ trước khi vào thoại
  2. Nếu file người dùng thu quá sạch (không tìm đủ biến thể thực tế), tự sinh biến thể
     hơi thở sạch khớp độ nghiêng phổ (spectral tilt) giọng người dùng — tuyệt đối
     không sột soạt, không click ngẫu nhiên!
  3. `BioCueSelector`: chọn Round-Robin không lặp liền kề + biến thiên vi mô
     (±1.2 dB biên độ, ±3% trường độ) + biến thể giọng nữ (`|nu` high-pass sáng hơn).
===============================================================================
"""
from __future__ import annotations

import json
import math
import random
import wave
from pathlib import Path
from typing import Dict, List, Optional, Sequence, Tuple

import numpy as np
from scipy.signal import butter, sosfilt, sosfiltfilt, resample_poly

BIO_CUE_SPECS: Dict[str, Tuple[int, int]] = {
    "hit": (160, 320),
    "hit_sau": (300, 520),
    "tho_dai": (450, 820),
    "cuoi_nhe": (240, 480),
    "moi_nhe": (45, 95),
}

VARIANTS_PER_CUE = 2


def _read_wav_mono_float(path: Path, target_sr: int = 24000) -> Optional[np.ndarray]:
    if not path.exists():
        return None
    try:
        try:
            import soundfile as sf  # type: ignore

            data, sr = sf.read(str(path), dtype="float32", always_2d=False)
            if data.ndim > 1:
                data = np.mean(data, axis=1, dtype=np.float32)
            samples = np.asarray(data, dtype=np.float32)
        except Exception:
            with wave.open(str(path), "rb") as wf:
                sr = wf.getframerate()
                n_ch = wf.getnchannels()
                sw = wf.getsampwidth()
                raw = wf.readframes(wf.getnframes())
            if sw == 2:
                arr = np.frombuffer(raw, dtype=np.int16).astype(np.float32) / 32768.0
            else:
                return None
            if n_ch > 1:
                arr = arr.reshape(-1, n_ch).mean(axis=1)
            samples = arr
        if samples.size < 256:
            return None
        if sr != target_sr:
            g = math.gcd(int(target_sr), int(sr))
            samples = resample_poly(samples, int(target_sr) // g, int(sr) // g).astype(np.float32)
        return samples
    except Exception:
        return None


def _write_wav_pcm16(path: Path, samples: np.ndarray, sr: int = 24000) -> int:
    path.parent.mkdir(parents=True, exist_ok=True)
    clean_arr = np.nan_to_num(np.asarray(samples, dtype=np.float32), nan=0.0, posinf=0.0, neginf=0.0)
    clipped = np.clip(clean_arr, -0.98, 0.98)
    pcm = (clipped * 32767.0).astype(np.int16)
    with wave.open(str(path), "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(int(sr))
        wf.writeframes(pcm.tobytes())
    return int(path.stat().st_size)


def _clean_cue_clip(samples: np.ndarray, sr: int, target_rms_db: float = -24.0) -> np.ndarray:
    """Lọc HPF 110 Hz (triệt ù nền), áp fade Hann 12 ms 2 đầu và chuẩn hóa về -24 dBFS."""
    x = np.asarray(samples, dtype=np.float32).copy()
    if x.size < 64:
        return np.zeros(int(sr * 0.06), dtype=np.float32)
    x -= float(np.mean(x))
    nyq = 0.5 * sr
    sos_hp = butter(4, min(0.95, 110.0 / nyq), btype="highpass", output="sos")
    sos_lp = butter(2, min(0.95, 7600.0 / nyq), btype="lowpass", output="sos")
    try:
        x = sosfiltfilt(sos_hp, x).astype(np.float32)
        x = sosfiltfilt(sos_lp, x).astype(np.float32)
    except Exception:
        x = sosfilt(sos_hp, x).astype(np.float32)
        x = sosfilt(sos_lp, x).astype(np.float32)

    fade_n = min(x.size // 3, max(16, int(sr * 0.012)))
    if fade_n > 2:
        t = np.linspace(0.0, math.pi, fade_n, dtype=np.float32)
        ramp = 0.5 * (1.0 - np.cos(t))
        x[:fade_n] *= ramp
        x[-fade_n:] *= ramp[::-1]

    rms = float(np.sqrt(np.mean(x * x)) + 1e-9)
    target_rms = float(10.0 ** (target_rms_db / 20.0))
    gain = min(8.0, target_rms / rms)
    x = np.tanh(x * gain * 1.2) / 1.2
    peak = float(np.max(np.abs(x)) + 1e-9)
    if peak > 0.65:
        x *= 0.65 / peak
    return x.astype(np.float32)


def _estimate_voice_spectral_tilt(samples: np.ndarray, sr: int) -> float:
    """Đo độ nghiêng phổ dải cao (4–7 kHz so với 1.8–4 kHz) để âm hơi thở hòa cùng màu giọng."""
    if samples.size < 1024:
        return 0.45
    nyq = 0.5 * sr
    try:
        s_lo = sosfilt(butter(2, [1800.0 / nyq, 4000.0 / nyq], btype="bandpass", output="sos"), samples)
        s_hi = sosfilt(butter(2, [4000.0 / nyq, min(0.95, 7000.0 / nyq)], btype="bandpass", output="sos"), samples)
        e_lo = float(np.mean(s_lo * s_lo) + 1e-12)
        e_hi = float(np.mean(s_hi * s_hi) + 1e-12)
        ratio = math.sqrt(e_hi / e_lo)
        return float(max(0.22, min(0.82, ratio)))
    except Exception:
        return 0.45


def _has_voiced_f0(frame: np.ndarray, sr: int) -> bool:
    """Kiểm tra nhanh bằng tự tương quan xem khung có tuần hoàn dây thanh (75–320 Hz) không."""
    n = frame.size
    if n < 256:
        return False
    f = frame - float(np.mean(frame))
    energy = float(np.dot(f, f))
    if energy < 1e-8:
        return False
    fft_n = 1 << int(math.ceil(math.log2(2 * n)))
    spec = np.fft.rfft(f, n=fft_n)
    ac = np.fft.irfft(spec * np.conj(spec), n=fft_n)[:n]
    lag_min = max(1, int(sr / 320.0))
    lag_max = min(n - 1, int(sr / 75.0))
    if lag_max <= lag_min:
        return False
    peak_ac = float(np.max(ac[lag_min:lag_max])) / (float(ac[0]) + 1e-9)
    return peak_ac > 0.42


def _extract_unvoiced_candidates(samples: np.ndarray, sr: int) -> List[Tuple[float, np.ndarray]]:
    """Quét file WAV tìm các đoạn hơi thở vô thanh tự nhiên (dải cao 1.8–7 kHz, không F0, ZCR cao)."""
    if samples.size < int(sr * 0.25):
        return []
    nyq = 0.5 * sr
    sos_hi = butter(3, [1800.0 / nyq, min(0.95, 7000.0 / nyq)], btype="bandpass", output="sos")
    sos_vo = butter(3, [75.0 / nyq, 320.0 / nyq], btype="bandpass", output="sos")
    hi = sosfilt(sos_hi, samples).astype(np.float32)
    vo = sosfilt(sos_vo, samples).astype(np.float32)

    hop = max(128, int(sr * 0.020))  # 20 ms
    win = max(256, int(sr * 0.040))  # 40 ms
    n_frames = max(0, (samples.size - win) // hop)
    if n_frames < 4:
        return []

    global_rms = float(np.sqrt(np.mean(samples * samples)) + 1e-9)
    hi_min_rms = max(1e-4, global_rms * 0.012)
    mask = np.zeros(n_frames, dtype=bool)
    scores = np.zeros(n_frames, dtype=np.float32)

    for i in range(n_frames):
        s0 = i * hop
        s1 = s0 + win
        seg = samples[s0:s1]
        hi_rms = float(np.sqrt(np.mean(hi[s0:s1] ** 2)) + 1e-9)
        vo_rms = float(np.sqrt(np.mean(vo[s0:s1] ** 2)) + 1e-9)
        seg_rms = float(np.sqrt(np.mean(seg * seg)) + 1e-9)
        if hi_rms < hi_min_rms or seg_rms > global_rms * 0.65:
            continue
        zcr = float(np.mean((seg[:-1] * seg[1:]) < 0.0))
        ratio = hi_rms / (vo_rms + 1e-6)
        if ratio >= 0.85 and zcr >= 0.09 and not _has_voiced_f0(seg, sr):
            mask[i] = True
            scores[i] = min(5.0, ratio) * (0.5 + zcr)

    candidates: List[Tuple[float, np.ndarray]] = []
    idx = 0
    while idx < n_frames:
        if not mask[idx]:
            idx += 1
            continue
        j = idx
        while j < n_frames and mask[j]:
            j += 1
        start_s = idx * hop
        end_s = min(samples.size, (j - 1) * hop + win)
        dur_ms = (end_s - start_s) * 1000.0 / sr
        if 40.0 <= dur_ms <= 950.0:
            clip = samples[start_s:end_s]
            score = float(np.mean(scores[idx:j]))
            candidates.append((score, clip))
        idx = j

    candidates.sort(key=lambda item: item[0], reverse=True)
    return candidates


def _synthesize_clean_bio_fallback(cue_type: str, variant_idx: int, sr: int, spectral_tilt: float) -> np.ndarray:
    """
    Tạo âm hơi thở/tách môi/cười khẽ mềm mại khớp spectral tilt giọng người dùng
    khi file ghi âm gốc quá sạch (hoặc chưa đủ 2 biến thể thực tế).
    """
    rng = np.random.default_rng(seed=abs(hash((cue_type, variant_idx, round(spectral_tilt, 2)))) % (2**31 - 1))
    min_ms, max_ms = BIO_CUE_SPECS[cue_type]
    dur_ms = min_ms + (max_ms - min_ms) * (0.35 + 0.35 * (variant_idx % 2))
    n = max(64, int(sr * dur_ms / 1000.0))
    t = np.linspace(0.0, 1.0, n, dtype=np.float32)
    white = rng.standard_normal(n).astype(np.float32)
    nyq = 0.5 * sr

    if cue_type == "moi_nhe":
        # Tách môi rất nhẹ: xung áp suất mềm ngắn ~65 ms quanh 1.4–2.6 kHz, không gắt
        sos = butter(2, [900.0 / nyq, 2800.0 / nyq], btype="bandpass", output="sos")
        x = sosfilt(sos, white).astype(np.float32)
        env = np.maximum(0.0, np.sin(math.pi * t)) ** 2.2 * np.exp(-2.8 * t)
        return _clean_cue_clip(x * env, sr, target_rms_db=-26.0)

    if cue_type == "cuoi_nhe":
        # Cười khẽ bằng hơi mũi: 2 xung hơi nhẹ liên tiếp (hừm-hừm rất nhỏ)
        sos1 = butter(2, [350.0 / nyq, 1400.0 / nyq], btype="bandpass", output="sos")
        sos2 = butter(2, [1400.0 / nyq, min(0.95, 3800.0 / nyq)], btype="bandpass", output="sos")
        x = 0.65 * sosfilt(sos1, white) + 0.35 * spectral_tilt * sosfilt(sos2, white)
        p1 = np.exp(-((t - 0.28) / 0.14) ** 2)
        p2 = 0.72 * np.exp(-((t - 0.68) / 0.16) ** 2)
        env = (p1 + p2) * np.maximum(0.0, np.sin(math.pi * t))
        return _clean_cue_clip(x.astype(np.float32) * env.astype(np.float32), sr, target_rms_db=-25.0)

    # hit, hit_sau, tho_dai: cộng hưởng khí quản ấm 450-1500 Hz + luồng hơi dải cao mềm
    f_lo_end = 1550.0 if cue_type != "tho_dai" else 1250.0
    f_hi_end = min(0.94 * nyq, 4200.0 + 1800.0 * spectral_tilt)
    sos_chest = butter(2, [320.0 / nyq, f_lo_end / nyq], btype="bandpass", output="sos")
    sos_air = butter(2, [1600.0 / nyq, f_hi_end / nyq], btype="bandpass", output="sos")
    x = 0.58 * sosfilt(sos_chest, white) + (0.30 + 0.25 * spectral_tilt) * sosfilt(sos_air, white)

    if cue_type == "tho_dai":
        # Thở dài: lên nhẹ ở 20% đầu rồi tan dài mượt về cuối
        env = (np.maximum(0.0, t) ** 0.7) * (np.maximum(0.0, 1.0 - t) ** 1.9)
    elif cue_type == "hit_sau":
        # Hít sâu: phồng dần lên tới 65% rồi khép mềm
        env = (np.maximum(0.0, t) ** 1.35) * (np.maximum(0.0, 1.0 - t) ** 0.9)
    else:
        # Hít nhẹ: hình chuông mượt
        env = np.maximum(0.0, np.sin(math.pi * t)) ** 1.4

    return _clean_cue_clip(x.astype(np.float32) * env.astype(np.float32), sr, target_rms_db=-24.0)


def extract_bio_cue_bank(
    profile_id: str,
    bank_wav_paths: Dict[str, Path],
    profile_dir: Path,
    sr: int = 24000,
) -> Dict[str, object]:
    """
    Trích xuất ngân hàng âm thanh sinh học cho hồ sơ giọng nói vào `{profile_dir}/bio_cues/`.
    Đảm bảo tổng dung lượng < 400 KB và mỗi nhãn có đủ 2 biến thể sẵn sàng chạy 0ms độ trễ.
    """
    out_dir = profile_dir / "bio_cues"
    out_dir.mkdir(parents=True, exist_ok=True)

    ordered_keys = ["natural_breath"] + [k for k in bank_wav_paths.keys() if k != "natural_breath"]
    all_candidates: List[Tuple[float, np.ndarray]] = []
    tilts: List[float] = []

    for key in ordered_keys:
        wav_path = bank_wav_paths.get(key)
        if not wav_path:
            continue
        samples = _read_wav_mono_float(Path(wav_path), target_sr=sr)
        if samples is None:
            continue
        tilts.append(_estimate_voice_spectral_tilt(samples, sr))
        cands = _extract_unvoiced_candidates(samples, sr)
        if key == "natural_breath":
            # Ưu tiên cao ứng viên trích trực tiếp từ file natural_breath
            all_candidates.extend([(sc * 1.45, clip) for sc, clip in cands])
        else:
            all_candidates.extend(cands)

    all_candidates.sort(key=lambda item: item[0], reverse=True)
    mean_tilt = float(np.mean(tilts)) if tilts else 0.45
    used_indices = set()

    manifest_cues: Dict[str, List[Dict[str, object]]] = {}
    total_bytes = 0

    for cue_type, (min_ms, max_ms) in BIO_CUE_SPECS.items():
        manifest_cues[cue_type] = []
        picked: List[Tuple[str, np.ndarray]] = []

        for idx, (_score, clip) in enumerate(all_candidates):
            if idx in used_indices:
                continue
            dur_ms = clip.size * 1000.0 / sr
            if min_ms <= dur_ms <= max_ms:
                used_indices.add(idx)
                picked.append(("extracted", _clean_cue_clip(clip, sr)))
                if len(picked) >= VARIANTS_PER_CUE:
                    break

        while len(picked) < VARIANTS_PER_CUE:
            fb_clip = _synthesize_clean_bio_fallback(cue_type, len(picked), sr, mean_tilt)
            picked.append(("spectral_fallback", fb_clip))

        for v_idx, (source, clip) in enumerate(picked, start=1):
            fname = f"{cue_type}_{v_idx}.wav"
            fpath = out_dir / fname
            nbytes = _write_wav_pcm16(fpath, clip, sr=sr)
            total_bytes += nbytes
            manifest_cues[cue_type].append({
                "file": fname,
                "source": source,
                "duration_ms": round(clip.size * 1000.0 / sr, 1),
                "bytes": nbytes,
            })

    manifest = {
        "profile_id": profile_id,
        "sample_rate": sr,
        "spectral_tilt": round(mean_tilt, 3),
        "total_bytes": total_bytes,
        "cues": manifest_cues,
    }
    (out_dir / "bio_cues_manifest.json").write_text(
        json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8"
    )
    return manifest


class BioCueSelector:
    """Chọn âm sinh học Round-Robin không lặp liền kề + biến thiên vi mô ±1.2 dB & ±3% độ dài."""

    def __init__(self, profile_dir: Path, sr: int = 24000, seed: Optional[int] = None) -> None:
        self.profile_dir = Path(profile_dir)
        self.bio_dir = self.profile_dir / "bio_cues"
        self.sr = int(sr)
        self._rng = random.Random(seed)
        self._cache: Dict[str, List[np.ndarray]] = {}
        self._rr_cursor: Dict[str, int] = {}

    def _ensure_loaded(self, bank_key: str) -> List[np.ndarray]:
        if bank_key in self._cache:
            return self._cache[bank_key]
        variants: List[np.ndarray] = []
        if self.bio_dir.exists():
            for p in sorted(self.bio_dir.glob(f"{bank_key}_*.wav")):
                arr = _read_wav_mono_float(p, target_sr=self.sr)
                if arr is not None and arr.size > 32:
                    variants.append(arr)
        if not variants and bank_key in BIO_CUE_SPECS:
            for i in range(VARIANTS_PER_CUE):
                variants.append(_synthesize_clean_bio_fallback(bank_key, i, self.sr, 0.45))
        self._cache[bank_key] = variants
        return variants

    def select(self, bank_key: str, gender_variant: str = "nam") -> Optional[np.ndarray]:
        """Trả về mảng float32 đã áp Round-Robin + biến thiên vi mô ±1.2 dB và ±3% độ dài."""
        if bank_key == "ngap_ngung":
            return None
        variants = self._ensure_loaded(bank_key)
        if not variants:
            return None
        cur = self._rr_cursor.get(bank_key, 0)
        clip = variants[cur % len(variants)].copy()
        self._rr_cursor[bank_key] = (cur + 1) % max(1, len(variants))

        # Biến thiên vi mô trường độ ±3% (tránh cảm giác máy lặp mẫu)
        rate = self._rng.uniform(0.97, 1.03)
        if abs(rate - 1.0) > 0.005 and clip.size > 64:
            up = int(round(100 * rate))
            clip = resample_poly(clip, up, 100).astype(np.float32)

        # Biến thiên biên độ ±1.2 dB
        gain_db = self._rng.uniform(-1.2, 1.2)
        clip = (clip * float(10.0 ** (gain_db / 20.0))).astype(np.float32)

        # Nếu là lời thoại nhân vật nữ (`|nu`), lọc sáng nhẹ dải hơi để tự nhiên hơn
        if str(gender_variant or "").lower() == "nu" and clip.size > 64:
            nyq = 0.5 * self.sr
            sos = butter(2, min(0.95, 220.0 / nyq), btype="highpass", output="sos")
            clip = sosfilt(sos, clip).astype(np.float32)

        return clip
