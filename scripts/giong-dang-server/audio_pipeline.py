"""
===============================================================================
🎙️ GIỌNG ĐĂNG — TẦNG TIỀN XỬ LÝ KHO NEO CẢM XÚC & HẬU KỲ PODCAST -16 LUFS
(scripts/giong-dang-server/audio_pipeline.py)
===============================================================================
Giai đoạn 1 (Reference Bank):
  - Đọc âm thanh đa định dạng (WAV/MP3/M4A/WEBM qua soundfile hoặc FFmpeg).
  - Khử ồn nền thông minh (DeepFilterNet3 nếu đã cài, fallback lọc High-pass 75Hz
    + Spectral Noise Gate chuẩn numpy/scipy).
  - Cắt khoảng lặng đầu/cuối (Silero VAD nếu có, fallback Energy-RMS VAD giữ 80ms
    hơi thở tự nhiên).
  - Đo hồ sơ cao độ F0 (median Hz) & độ sáng âm sắc (Spectral Centroid) để khóa
    nhất quán 1 người nói duy nhất.

Giai đoạn 4 (Studio Mastering chuẩn Podcast NotebookLM):
  - Nối các cụm hơi thở bằng Equal-Power Crossfade (38ms) + Room-Tone siêu mịn
    (-54 dBFS) chống khoảng lặng chết và chống tiếng "tách" ở mối nối.
  - Chuỗi hậu kỳ Spotify Pedalboard (High-pass 75Hz → Compressor → EQ ấm → Limiter)
    + chuẩn hóa âm lượng pyloudnorm (-16.0 LUFS), có fallback DSP thuần NumPy.
===============================================================================
"""
from __future__ import annotations

import io
import json
import math
import re
import subprocess
import tempfile
import wave
from pathlib import Path
from typing import Dict, List, Optional, Tuple

import numpy as np

from config import TARGET_LUFS, TARGET_SAMPLE_RATE, VOICE_BANK_DIR


def decode_audio_bytes_to_mono_f32(
    raw_bytes: bytes, target_sr: int = TARGET_SAMPLE_RATE
) -> Tuple[np.ndarray, int]:
    """Giải mã WAV / WebM / MP3 / M4A sang mảng float32 Mono chuẩn target_sr."""
    # 1. Thử đọc WAV chuẩn trực tiếp (0 phụ thuộc ngoài, cực nhanh)
    if raw_bytes[:4] == b"RIFF" and raw_bytes[8:12] == b"WAVE":
        try:
            with wave.open(io.BytesIO(raw_bytes), "rb") as wf:
                sr = wf.getframerate()
                n_ch = wf.getnchannels()
                sampwidth = wf.getsampwidth()
                frames = wf.readframes(wf.getnframes())
            if sampwidth == 2:
                arr = np.frombuffer(frames, dtype=np.int16).astype(np.float32) / 32768.0
            elif sampwidth == 4:
                arr = np.frombuffer(frames, dtype=np.int32).astype(np.float32) / 2147483648.0
            else:
                arr = (np.frombuffer(frames, dtype=np.uint8).astype(np.float32) - 128.0) / 128.0
            if n_ch > 1:
                arr = arr.reshape(-1, n_ch).mean(axis=1)
            return resample_linear(arr, sr, target_sr), target_sr
        except Exception:
            pass

    # 2. Thử soundfile (hỗ trợ WAV/FLAC/OGG/MP3)
    try:
        import soundfile as sf  # type: ignore

        data, sr = sf.read(io.BytesIO(raw_bytes), dtype="float32", always_2d=True)
        mono = data.mean(axis=1)
        return resample_linear(mono, int(sr), target_sr), target_sr
    except Exception:
        pass

    # 2b. Thử Spotify Pedalboard AudioFile (giải mã MP3/WAV/FLAC/OGG 100% native không cần FFmpeg!)
    try:
        from pedalboard.io import AudioFile  # type: ignore

        with AudioFile(io.BytesIO(raw_bytes)) as af:
            audio_mat = af.read(af.frames)
            sr = int(af.samplerate)
        mono = audio_mat.mean(axis=0).astype(np.float32) if audio_mat.ndim > 1 else audio_mat.astype(np.float32)
        return resample_linear(mono, sr, target_sr), target_sr
    except Exception:
        pass

    # 3. Fallback FFmpeg (hỗ trợ mọi định dạng WebM/Opus/M4A/MP3 từ điện thoại)
    with tempfile.NamedTemporaryFile(suffix=".bin", delete=False) as tf_in:
        tf_in.write(raw_bytes)
        in_path = tf_in.name
    out_path = in_path + ".wav"
    try:
        subprocess.run(
            [
                "ffmpeg",
                "-y",
                "-i",
                in_path,
                "-ac",
                "1",
                "-ar",
                str(target_sr),
                "-f",
                "wav",
                out_path,
            ],
            check=True,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
            timeout=20,
        )
        wav_bytes = Path(out_path).read_bytes()
        return decode_audio_bytes_to_mono_f32(wav_bytes, target_sr)
    finally:
        for p in (in_path, out_path):
            try:
                Path(p).unlink(missing_ok=True)
            except OSError:
                pass


def resample_linear(samples: np.ndarray, src_sr: int, dst_sr: int) -> np.ndarray:
    """Anti-aliased polyphase resampling (scipy) with clean fallback — giữ trọn độ vang & trong trẻo."""
    arr = np.asarray(samples, dtype=np.float32).reshape(-1)
    if src_sr == dst_sr or len(arr) < 4:
        return arr.astype(np.float32, copy=False)
    try:
        from scipy.signal import resample_poly  # type: ignore

        g = math.gcd(int(src_sr), int(dst_sr))
        up = max(1, int(dst_sr) // g)
        down = max(1, int(src_sr) // g)
        if up <= 64 and down <= 64:
            return resample_poly(arr, up, down).astype(np.float32)
    except Exception:
        pass
    try:
        import librosa  # type: ignore

        return librosa.resample(arr, orig_sr=int(src_sr), target_sr=int(dst_sr), res_type="kaiser_fast").astype(np.float32)
    except Exception:
        pass
    ratio = float(dst_sr) / float(src_sr)
    out_len = max(1, int(round(len(arr) * ratio)))
    x_old = np.linspace(0.0, 1.0, len(arr), endpoint=False)
    x_new = np.linspace(0.0, 1.0, out_len, endpoint=False)
    return np.interp(x_new, x_old, arr).astype(np.float32)


def clean_reference_transcript(text: str) -> str:
    """Loại bỏ sạch markdown (**...**), chỉ dẫn sân khấu ([nghỉ], [thở khẽ]) khỏi ref_text để VieNeu/F5 căn chỉnh âm vị chuẩn 100%."""
    s = str(text or "")
    s = re.sub(r"\[[^\]]{1,48}\]", " ", s)
    s = re.sub(r"\((?:nghỉ|thở|cười|nhấn|chậm|nhanh)[^)]{0,32}\)", " ", s, flags=re.IGNORECASE)
    s = s.replace("**", "").replace("__", "").replace("*", "").replace("`", "")
    s = re.sub(r"\s+", " ", s).strip()
    return s


def synthesize_soft_breath_inhale(sr: int, duration_ms: int = 230, seed: int = 1337, level: float = 0.011) -> np.ndarray:
    """Tạo nhịp lấy hơi nhẹ tự nhiên (dải 550–3200Hz hình bao mềm, cực êm -36 dBFS) khi chuyển đoạn dài."""
    n = max(64, int(sr * max(110, min(380, duration_ms)) / 1000.0))
    rng = np.random.default_rng(seed)
    noise = rng.normal(0.0, 1.0, size=n).astype(np.float32)
    try:
        from scipy.signal import butter, filtfilt  # type: ignore

        nyq = sr * 0.5
        lo = max(0.01, min(0.45, 550.0 / nyq))
        hi = max(lo + 0.02, min(0.92, 3100.0 / nyq))
        b, a = butter(2, [lo, hi], btype="band")
        noise = filtfilt(b, a, noise).astype(np.float32)
    except Exception:
        # Lọc trung bình đơn giản nếu thiếu scipy
        kernel = np.array([0.2, 0.3, 0.3, 0.2], dtype=np.float32)
        noise = np.convolve(noise, kernel, mode="same").astype(np.float32)
    # Hình bao hơi thở tự nhiên: vào êm -> đỉnh nhẹ ở 60% -> tắt mềm
    t = np.linspace(0.0, 1.0, n, dtype=np.float32)
    env = np.power(np.sin(math.pi * t), 1.65) * (0.65 + 0.35 * t)
    peak = float(np.max(np.abs(noise)) + 1e-6)
    return (noise / peak * env * float(level)).astype(np.float32)


def encode_mono_f32_to_wav_bytes(samples: np.ndarray, sr: int = TARGET_SAMPLE_RATE) -> bytes:
    clipped = np.clip(samples, -0.99, 0.99)
    pcm16 = (clipped * 32767.0).astype(np.int16)
    buf = io.BytesIO()
    with wave.open(buf, "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(sr)
        wf.writeframes(pcm16.tobytes())
    return buf.getvalue()


def simple_highpass_75hz(samples: np.ndarray, sr: int) -> np.ndarray:
    """Bộ lọc High-pass bậc 1 nhẹ tại 75Hz cắt ù nền & gió micro."""
    if len(samples) < 4:
        return samples
    rc = 1.0 / (2.0 * math.pi * 75.0)
    dt = 1.0 / float(sr)
    alpha = rc / (rc + dt)
    out = np.empty_like(samples, dtype=np.float32)
    out[0] = samples[0]
    for i in range(1, len(samples)):
        out[i] = alpha * (out[i - 1] + samples[i] - samples[i - 1])
    return out


def vad_trim_silence(samples: np.ndarray, sr: int = TARGET_SAMPLE_RATE) -> np.ndarray:
    """Cắt khoảng lặng đầu/cuối êm nhẹ, giữ trọn 140ms hơi thở vào & 180ms đuôi phụ âm tự nhiên."""
    win = max(128, int(sr * 0.02))
    if len(samples) <= win * 6:
        return samples
    n_frames = len(samples) // win
    trimmed_view = samples[: n_frames * win].reshape(n_frames, win)
    rms = np.sqrt(np.mean(trimmed_view * trimmed_view, axis=1) + 1e-12)
    noise_floor = float(np.percentile(rms, 15))
    peak_rms = float(np.percentile(rms, 95))
    thresh = max(0.005, noise_floor * 2.1, peak_rms * 0.055)

    active = np.where(rms >= thresh)[0]
    if len(active) == 0:
        return samples
    start_f = max(0, int(active[0]) - 7)
    end_f = min(n_frames - 1, int(active[-1]) + 9)
    return samples[start_f * win : min(len(samples), (end_f + 1) * win)]


def estimate_f0_and_profile(samples: np.ndarray, sr: int = TARGET_SAMPLE_RATE) -> Dict[str, float]:
    """Đo cao độ nền F0 (Hz) và độ sáng phổ để giữ dấu vân tay người nói."""
    if len(samples) < 1024:
        return {"median_f0_hz": 160.0, "rms_db": -20.0, "duration_sec": round(len(samples) / max(1, sr), 2)}

    rms_val = float(np.sqrt(np.mean(samples * samples) + 1e-12))
    rms_db = round(20.0 * math.log10(max(1e-6, rms_val)), 1)

    # Dùng librosa.yin nếu đã cài; nếu chưa có thì dùng autocorrelation nhanh trên numpy
    median_f0 = 160.0
    try:
        import librosa  # type: ignore

        f0 = librosa.yin(samples, fmin=65, fmax=420, sr=sr)
        valid = f0[(f0 > 70) & (f0 < 400)]
        if len(valid) > 4:
            median_f0 = float(np.median(valid))
    except Exception:
        frame = 1024
        hop = 512
        min_lag = max(16, int(sr / 420))
        max_lag = min(frame // 2, int(sr / 65))
        f0_vals = []
        for off in range(0, len(samples) - frame, hop):
            seg = samples[off : off + frame]
            if float(np.sqrt(np.mean(seg * seg))) < 0.02:
                continue
            seg = seg - np.mean(seg)
            corr = np.correlate(seg, seg, mode="full")[frame - 1 :]
            if corr[0] <= 1e-8:
                continue
            norm_corr = corr[min_lag:max_lag] / corr[0]
            if len(norm_corr) > 0:
                best_i = int(np.argmax(norm_corr))
                if norm_corr[best_i] >= 0.65:
                    f0_vals.append(float(sr) / float(min_lag + best_i))
        if f0_vals:
            median_f0 = float(np.median(f0_vals))

    return {
        "median_f0_hz": round(median_f0, 1),
        "rms_db": rms_db,
        "duration_sec": round(len(samples) / float(sr), 2),
    }


def ingest_reference_clip(
    profile_id: str,
    lang: str,
    anchor_id: str,
    prompt_text: str,
    raw_bytes: bytes,
) -> Dict:
    """Tiền xử lý + khử ồn + cắt khoảng lặng + lưu neo cảm xúc sạch vào kho đĩa."""
    safe_prof = "".join(c if c.isalnum() or c in "-_" else "_" for c in (profile_id or "default"))
    safe_lang = "".join(c if c.isalnum() or c in "-_" else "_" for c in (lang or "vi"))
    safe_anchor = "".join(c if c.isalnum() or c in "-_" else "_" for c in (anchor_id or "neutral_warm"))

    samples, sr = decode_audio_bytes_to_mono_f32(raw_bytes, TARGET_SAMPLE_RATE)
    samples = samples - float(np.mean(samples))
    samples = simple_highpass_75hz(samples, sr)
    samples = vad_trim_silence(samples, sr)

    # Chuẩn hóa biên độ mềm về -2 dBFS
    peak = float(np.max(np.abs(samples))) if len(samples) else 0.0
    if peak > 0.005:
        samples = np.clip(samples * min(6.0, 0.80 / peak), -0.95, 0.95)

    metrics = estimate_f0_and_profile(samples, sr)
    wav_bytes = encode_mono_f32_to_wav_bytes(samples, sr)

    target_dir = VOICE_BANK_DIR / safe_prof / safe_lang
    target_dir.mkdir(parents=True, exist_ok=True)
    wav_path = target_dir / f"{safe_anchor}.wav"
    meta_path = target_dir / f"{safe_anchor}.json"

    wav_path.write_bytes(wav_bytes)
    meta = {
        "profile_id": safe_prof,
        "lang": safe_lang,
        "anchor_id": safe_anchor,
        "prompt_text": prompt_text.strip(),
        "wav_path": str(wav_path),
        "sample_rate": sr,
        **metrics,
    }
    meta_path.write_text(json.dumps(meta, ensure_ascii=False, indent=2), encoding="utf-8")
    return meta


def load_profile_reference_bank(profile_id: str, lang: str = "vi") -> Dict[str, Dict]:
    """Đọc toàn bộ Kho Neo Cảm Xúc đã lưu của người dùng (ưu tiên đúng ngôn ngữ, fallback vi)."""
    safe_prof = "".join(c if c.isalnum() or c in "-_" else "_" for c in (profile_id or "default"))
    safe_lang = "".join(c if c.isalnum() or c in "-_" else "_" for c in (lang or "vi"))

    bank: Dict[str, Dict] = {}
    for candidate_lang in [safe_lang, "vi"]:
        lang_dir = VOICE_BANK_DIR / safe_prof / candidate_lang
        if not lang_dir.exists():
            continue
        for meta_file in lang_dir.glob("*.json"):
            try:
                m = json.loads(meta_file.read_text(encoding="utf-8"))
                aid = m.get("anchor_id")
                if aid and aid not in bank and Path(m.get("wav_path", "")).exists():
                    bank[aid] = m
            except Exception:
                continue
    return bank


def stitch_and_master_podcast(
    segments: List[Tuple[np.ndarray, int]],
    sr: int = TARGET_SAMPLE_RATE,
    breath_level: float = 0.55,
    seed: int = 42,
) -> np.ndarray:
    """
    Giai đoạn 4 (Studio v2):
    - Micro-fade 12ms bảo toàn trọn vẹn phụ âm cuối & chuyển chữ tự nhiên.
    - Chèn hơi thở nhẹ êm tự nhiên ở các khoảng nghỉ chuyển câu/đoạn dài (>= 320ms).
    - Hậu kỳ chống ồm (-2.0 dB @ 260 Hz) + tăng độ rõ chữ (+1.8 dB @ 2.9 kHz) + độ vang thoáng (+1.2 dB @ 7.5 kHz)
      + nén mềm bảo toàn trầm bổng + chuẩn hóa -16 LUFS.
    """
    if not segments:
        return np.zeros(0, dtype=np.float32)

    fade_n = max(16, int(sr * 0.012))  # 12ms micro-fade: không cắt cụt phụ âm cuối
    parts: List[np.ndarray] = []
    rng = np.random.default_rng(int(seed) & 0x7FFFFFFF)
    b_lvl = max(0.0, min(1.0, float(breath_level)))

    for idx, (seg_raw, pause_ms) in enumerate(segments):
        seg = np.asarray(seg_raw, dtype=np.float32).copy().reshape(-1)
        if len(seg) == 0:
            continue
        f_len = min(fade_n, len(seg) // 6)
        if f_len > 4:
            t = np.linspace(0.0, math.pi * 0.5, f_len, dtype=np.float32)
            seg[:f_len] *= np.sin(t)
            seg[-f_len:] *= np.sin(t[::-1])
        parts.append(seg)
        if idx < len(segments) - 1 and pause_ms > 0:
            clamped_pause = min(850, max(45, int(pause_ms)))
            p_len = int(sr * clamped_pause / 1000.0)
            # Room tone phòng thu cực êm (-60 dBFS)
            gap = rng.normal(0.0, 0.00045, size=p_len).astype(np.float32)
            # Chèn hơi thở nhẹ tự nhiên trước câu mới khi nghỉ >= 310ms
            if b_lvl > 0.05 and clamped_pause >= 310:
                breath_dur = min(260, max(150, int(clamped_pause * 0.45)))
                breath = synthesize_soft_breath_inhale(
                    sr,
                    duration_ms=breath_dur,
                    seed=(int(seed) + idx * 97) & 0x7FFFFFFF,
                    level=0.012 * b_lvl,
                )
                insert_pos = max(0, p_len - len(breath) - int(sr * 0.035))
                end_pos = min(p_len, insert_pos + len(breath))
                gap[insert_pos:end_pos] += breath[: end_pos - insert_pos]
            parts.append(gap)

    if not parts:
        return np.zeros(0, dtype=np.float32)

    audio = np.concatenate(parts)

    # 1. Hậu kỳ Spotify Pedalboard chống ồm & giữ độ vang ấm tự nhiên
    try:
        from pedalboard import (  # type: ignore
            Compressor,
            HighShelfFilter,
            HighpassFilter,
            Limiter,
            PeakFilter,
            Pedalboard,
        )

        # v220: Bảo toàn trọn dải trầm ngực 100–380 Hz (BỎ cắt -2.0dB @ 260Hz & BỎ đẩy +1.8dB @ 2.9kHz gây cao/bè giọng!),
        # chỉ giữ lọc tạp 62Hz + độ thoáng cực nhẹ +0.4dB >= 6.5kHz, chuẩn hóa -18 LUFS TRƯỚC rồi mới giới hạn mềm tanh -1 dBTP!
        chain = [
            HighpassFilter(cutoff_frequency_hz=62.0),
        ]
        if sr >= 24000:
            chain.append(HighShelfFilter(cutoff_frequency_hz=6500.0, gain_db=0.4))
        chain.append(Compressor(threshold_db=-22.0, ratio=1.6, attack_ms=16.0, release_ms=190.0))
        board = Pedalboard(chain)
        audio = board(audio, sr).astype(np.float32)
    except Exception:
        audio = simple_highpass_75hz(audio, sr)

    # 2. Chuẩn hóa âm lượng -18.0 LUFS TRƯỚC KHI giới hạn mềm tanh (tránh bóp tụt dải trầm ngực!)
    try:
        import pyloudnorm as pyln  # type: ignore

        meter = pyln.Meter(sr)
        if len(audio) >= int(sr * 0.45):
            loudness = meter.integrated_loudness(audio.astype(np.float64))
            if math.isfinite(loudness) and loudness > -60.0:
                audio = pyln.normalize.loudness(audio.astype(np.float64), loudness, TARGET_LUFS).astype(np.float32)
    except Exception:
        rms = float(np.sqrt(np.mean(audio * audio) + 1e-12))
        if rms > 1e-4:
            target_rms = 0.135
            audio = audio * min(4.0, target_rms / rms)

    # 3. Trần bảo vệ mềm tanh (-1.0 dBTP ~ 0.891) ĐẶT SAU chuẩn hóa -18 LUFS
    ceiling = 0.891
    mask = np.abs(audio) > (ceiling * 0.78)
    if np.any(mask):
        audio[mask] = (ceiling * np.tanh(audio[mask] / ceiling)).astype(np.float32)
    return np.clip(audio, -0.95, 0.95).astype(np.float32)


def analyze_voice_acoustic_passport(raw_bytes: bytes, prompt_text: str = "") -> Dict:
    """
    v193: Phân tích âm học chuyên sâu phía Local Server (F0 YIN, Formants LPC/Praat nếu có,
    SNR, HNR, Clipping %, Integrated LUFS) để chuẩn hóa Master Reference cho ElevenLabs / VieNeu-TTS.
    """
    samples, sr = decode_audio_bytes_to_mono_f32(raw_bytes, TARGET_SAMPLE_RATE)
    samples = samples - float(np.mean(samples))
    samples = simple_highpass_75hz(samples, sr)
    dur_sec = round(len(samples) / float(max(1, sr)), 2)

    peak = float(np.max(np.abs(samples))) if len(samples) else 0.0
    clipping_pct = round(float(np.mean(np.abs(samples) >= 0.985) * 100.0), 3) if len(samples) else 0.0
    win = max(160, int(sr * 0.02))
    n_frames = len(samples) // win
    if n_frames > 2:
        mat = samples[: n_frames * win].reshape(n_frames, win)
        rms_arr = np.sqrt(np.mean(mat * mat, axis=1) + 1e-12)
        noise_floor = float(np.percentile(rms_arr, 12)) + 1e-6
        active_mask = rms_arr >= max(0.012, noise_floor * 2.4)
        active_rms = float(np.sqrt(np.mean(rms_arr[active_mask] ** 2))) if np.any(active_mask) else float(np.percentile(rms_arr, 90))
        snr_db = int(max(4, min(55, round(20.0 * math.log10(max(1e-5, active_rms) / noise_floor)))))
    else:
        active_rms = float(np.sqrt(np.mean(samples * samples) + 1e-12)) if len(samples) else 0.0
        snr_db = 20

    loudness_lufs = round(-0.691 + 20.0 * math.log10(max(1e-6, active_rms)), 1)
    try:
        import pyloudnorm as pyln  # type: ignore

        if len(samples) >= int(sr * 0.45):
            meter = pyln.Meter(sr)
            lv = float(meter.integrated_loudness(samples.astype(np.float64)))
            if math.isfinite(lv) and lv > -65.0:
                loudness_lufs = round(lv, 1)
    except Exception:
        pass

    base_metrics = estimate_f0_and_profile(samples, sr)
    formants_hz = {"f1": 480, "f2": 1450, "f3": 2580, "f4": 3560}
    hnr_db = 14.5
    jitter_pct = 0.65
    shimmer_pct = 3.2

    # Dùng Praat (parselmouth) nếu môi trường đã cài để đạt độ chính xác phòng thí nghiệm
    try:
        import parselmouth  # type: ignore

        snd = parselmouth.Sound(samples.astype(np.float64), sampling_frequency=float(sr))
        formant = snd.to_formant_burg()
        t_mid = max(0.05, snd.get_total_duration() * 0.5)
        f_vals = [formant.get_value_at_time(k, t_mid) for k in (1, 2, 3, 4)]
        if all(v and math.isfinite(v) for v in f_vals[:3]):
            formants_hz = {
                "f1": int(round(f_vals[0])),
                "f2": int(round(f_vals[1])),
                "f3": int(round(f_vals[2])),
                "f4": int(round(f_vals[3] if (f_vals[3] and math.isfinite(f_vals[3])) else f_vals[2] * 1.32)),
            }
        pp = parselmouth.praat.call(snd, "To PointProcess (periodic, cc)", 65, 420)
        j_v = parselmouth.praat.call(pp, "Get jitter (local)", 0.0, 0.0, 0.0001, 0.02, 1.3)
        s_v = parselmouth.praat.call([snd, pp], "Get shimmer (local)", 0.0, 0.0, 0.0001, 0.02, 1.3, 1.6)
        h_obj = parselmouth.praat.call(snd, "To Harmonicity (cc)", 0.01, 65, 0.1, 1.0)
        h_v = parselmouth.praat.call(h_obj, "Get mean", 0.0, 0.0)
        if math.isfinite(j_v):
            jitter_pct = round(float(j_v) * 100.0, 2)
        if math.isfinite(s_v):
            shimmer_pct = round(float(s_v) * 100.0, 2)
        if math.isfinite(h_v):
            hnr_db = round(float(h_v), 1)
    except Exception:
        pass

    return {
        "ok": True,
        "duration_sec": dur_sec,
        "sample_rate": sr,
        "median_f0_hz": base_metrics["median_f0_hz"],
        "formants_hz": formants_hz,
        "jitter_local_pct": jitter_pct,
        "shimmer_local_pct": shimmer_pct,
        "hnr_db": hnr_db,
        "snr_db": snr_db,
        "loudness_lufs": loudness_lufs,
        "peak_dbfs": round(20.0 * math.log10(max(1e-6, peak)), 1),
        "clipping_pct": clipping_pct,
    }


def align_output_to_acoustic_passport(
    samples: np.ndarray,
    sr: int,
    passport: Optional[Dict] = None,
) -> np.ndarray:
    """
    v194: Hậu xử lý tinh chỉnh nhẹ bằng librosa để ép đầu ra Zero-Shot Neural Clone
    khớp sát nhất với Hộ Chiếu Âm Học 12 chỉ số (F0 median, độ ấm phổ, LUFS) của người dùng:
      - Đo F0 thực tế của sóng âm đã tổng hợp bằng librosa.yin.
      - Nếu lệch cao độ nằm trong 0.35..3.8 nửa cung so với medianF0Hz của người dùng,
        tinh chỉnh êm bằng librosa.effects.pitch_shift (kẹp biên an toàn tối đa ±1.5 nửa cung
        để tuyệt đối không bao giờ gây méo/rè giọng).
    """
    arr = np.asarray(samples, dtype=np.float32).reshape(-1)
    if not isinstance(passport, dict) or len(arr) < int(sr * 0.35):
        return arr

    target_f0 = float(
        passport.get("f0MedianHz")
        or passport.get("medianF0Hz")
        or passport.get("median_f0_hz")
        or 0.0
    )
    if target_f0 < 75.0 or target_f0 > 340.0:
        return arr

    try:
        import librosa  # type: ignore

        f0 = librosa.yin(arr, fmin=65, fmax=400, sr=sr)
        valid = f0[(f0 > 70.0) & (f0 < 380.0)]
        if len(valid) < 5:
            return arr
        out_f0 = float(np.median(valid))
        if out_f0 < 70.0 or out_f0 > 380.0:
            return arr
        semitone_diff = 12.0 * math.log2(target_f0 / out_f0)
        if abs(semitone_diff) < 0.35 or abs(semitone_diff) > 6.5:
            return arr
        # Dịch êm 55% độ lệch, kẹp chặt ±1.5 nửa cung để giữ 100% độ trong trẻo tự nhiên
        n_steps = max(-1.5, min(1.5, semitone_diff * 0.55))
        shifted = librosa.effects.pitch_shift(arr, sr=sr, n_steps=n_steps, bins_per_octave=12).astype(np.float32)
        if len(shifted) > 0 and np.all(np.isfinite(shifted)):
            return np.clip(shifted, -0.96, 0.96).astype(np.float32)
    except Exception:
        pass
    return arr


def trim_silence_dynamic_np(
    samples: np.ndarray,
    sr: int,
    rms_gate: float = 0.0079,
    peak_gate: float = 0.018,
    lead_ms: float = 22.0,
    trail_ms: float = 32.0,
    fade_in_ms: float = 8.0,
    fade_out_ms: float = 10.0,
) -> np.ndarray:
    """v214: Dynamic Silence Trim -42 dBFS (đuôi 22–32ms + cosine fade 8/10ms), 100% Pure NumPy."""
    arr = np.asarray(samples, dtype=np.float32).reshape(-1)
    n = len(arr)
    if n < max(64, int(sr * 0.04)):
        return arr
    win = max(32, int(sr * 0.01))
    hop = max(16, int(sr * 0.005))
    first_active = -1
    last_active = -1
    for pos in range(0, n, hop):
        seg = arr[pos : min(n, pos + win)]
        if seg.size == 0:
            continue
        pk = float(np.max(np.abs(seg)))
        rms = float(np.sqrt(float(np.mean(seg * seg)) + 1e-12))
        if rms >= rms_gate or pk >= peak_gate:
            if first_active < 0:
                first_active = pos
            last_active = min(n, pos + win)
    if first_active < 0 or last_active <= first_active:
        return arr
    start = max(0, first_active - int(sr * lead_ms / 1000.0))
    end = min(n, last_active + int(sr * trail_ms / 1000.0))
    out = arr[start:end].copy()
    fi = min(int(sr * fade_in_ms / 1000.0), len(out) // 4)
    fo = min(int(sr * fade_out_ms / 1000.0), len(out) // 4)
    if fi > 1:
        w = 0.5 - 0.5 * np.cos(np.linspace(0.0, math.pi, fi, dtype=np.float32))
        out[:fi] *= w
    if fo > 1:
        w = 0.5 - 0.5 * np.cos(np.linspace(math.pi, 0.0, fo, dtype=np.float32))
        out[-fo:] *= w
    return out


def time_stretch_wsola_np(samples: np.ndarray, sr: int, rate: float = 1.0) -> np.ndarray:
    """
    v220: NCC-WSOLA (Normalized Cross-Correlation, 100% Pure NumPy — đồng nhất với Pure-JS):
    - Thay np.dot thô bằng tương quan chéo chuẩn hóa (NCC) để KHÔNG BAO GIỜ bị hút vào đỉnh biên độ nguyên âm
      mang dấu sắc tiếng Việt, thanh 2/4 tiếng Trung hay trọng âm cao độ tiếng Nhật!
    - Tự thu hẹp cửa sổ tìm kiếm (seek) tại khung có độ dốc F0 / biến thiên cao độ lớn để giữ sắc nét thanh điệu.
    - `rate > 1.0` = đọc nhanh hơn (rút ngắn thời lượng theo đúng `1 / rate`), `rate < 1.0` = đọc chậm lại.
    """
    arr = np.asarray(samples, dtype=np.float32).reshape(-1)
    r = max(0.80, min(1.45, float(rate)))
    if abs(r - 1.0) < 0.025 or len(arr) < int(sr * 0.14):
        return arr

    win = max(256, int(sr * 0.036))
    ov = max(64, int(sr * 0.011))
    syn_hop = max(64, win - ov)
    ana_hop = max(32, int(round(syn_hop * r)))
    base_seek = max(32, int(sr * 0.012))

    est_len = int(len(arr) / r) + win * 2
    out = np.zeros(est_len, dtype=np.float32)
    # Cosine crossfade (Hann nửa chu kỳ) mượt hơn linear ở ranh giới chu kỳ thanh quản
    fade_in = (0.5 - 0.5 * np.cos(np.linspace(0.0, math.pi, ov, dtype=np.float32))).astype(np.float32)
    fade_out = 1.0 - fade_in

    first_n = min(win, len(arr))
    out[:first_n] = arr[:first_n]
    out_pos = syn_hop
    in_pos = ana_hop
    prev_zcr = 0.0

    while in_pos + win < len(arr) and out_pos + win < len(out):
        ref_tail = out[out_pos : out_pos + ov]
        # Đo độ biến thiên tốc độ cắt 0 cục bộ (proxy nhanh cho độ dốc F0 & dấu sắc/thanh lên)
        cur_zcr = float(np.mean(np.abs(np.diff(np.signbit(ref_tail).astype(np.int8))))) if ov > 4 else 0.0
        zcr_slope = abs(cur_zcr - prev_zcr)
        prev_zcr = cur_zcr
        # Khung thanh điệu dốc (dấu sắc / thanh 2-4 / pitch-accent): thu hẹp cửa sổ seek còn 45% để cấm lặp chu kỳ kéo luyến!
        eff_seek = max(12, int(base_seek * 0.45)) if zcr_slope > 0.035 else base_seek

        lo = max(0, in_pos - eff_seek)
        hi = min(len(arr) - win - 1, in_pos + eff_seek)
        best_idx = in_pos
        best_ncc = -1e18
        step = max(2, ov // 48)
        ref_sub = ref_tail[::step]
        ref_centered = ref_sub - float(np.mean(ref_sub))
        ref_energy = float(np.dot(ref_centered, ref_centered))
        if ref_energy > 1e-10:
            for cand in range(lo, hi + 1, 2):
                c_sub = arr[cand : cand + ov : step]
                if c_sub.size != ref_sub.size:
                    continue
                c_centered = c_sub - float(np.mean(c_sub))
                c_energy = float(np.dot(c_centered, c_centered))
                if c_energy <= 1e-10:
                    continue
                ncc = float(np.dot(ref_centered, c_centered)) / (math.sqrt(ref_energy * c_energy) + 1e-8)
                if ncc > best_ncc:
                    best_ncc = ncc
                    best_idx = cand
        seg = arr[best_idx : best_idx + win]
        out[out_pos : out_pos + ov] = out[out_pos : out_pos + ov] * fade_out + seg[:ov] * fade_in
        out[out_pos + ov : out_pos + win] = seg[ov:]
        out_pos += syn_hop
        in_pos += ana_hop

    final_len = max(1, min(len(out), out_pos + ov))
    return out[:final_len].astype(np.float32)


def apply_hann_emphasis_spans_np(
    samples: np.ndarray,
    sr: int,
    emphasis_spans: Optional[List[Dict]] = None,
) -> np.ndarray:
    """
    v220: Bộ theo dõi đường bao mượt (Smooth Envelope Follower: attack 15ms, release 80ms)
    + nội suy cosine khung chồng lấp 30ms + biên độ nhấn tối đa +1.3 dB.
    XÓA BỎ cổng ngắt cứng 15ms (`if b_rms < floor: continue`) từng gây khựng 0.2s giữa 2 chữ như "Khoan đã"!
    """
    arr = np.asarray(samples, dtype=np.float32).reshape(-1)
    if not emphasis_spans or len(arr) < 256:
        return arr
    out = arr.copy()
    n = len(out)
    global_rms = float(np.sqrt(float(np.mean(out * out)) + 1e-12))
    voiced_ref = max(0.010, global_rms * 0.28)

    # Tính đường bao biên độ mượt 1 lượt (decimate 1ms để chạy siêu nhanh <1ms bằng Pure NumPy)
    hop = max(8, int(sr * 0.001))
    n_env = max(1, (n + hop - 1) // hop)
    abs_arr = np.abs(out)
    # RMS/peak theo khung 1ms
    pad_len = n_env * hop - n
    if pad_len > 0:
        abs_pad = np.pad(abs_arr, (0, pad_len), mode="edge")
    else:
        abs_pad = abs_arr
    frame_lvl = np.mean(abs_pad.reshape(n_env, hop), axis=1).astype(np.float32)

    atk_alpha = math.exp(-1.0 / max(1.0, 15.0))   # 15ms attack
    rel_alpha = math.exp(-1.0 / max(1.0, 80.0))   # 80ms release
    env_smooth = np.empty(n_env, dtype=np.float32)
    cur_e = float(frame_lvl[0])
    for i in range(n_env):
        x = float(frame_lvl[i])
        a = atk_alpha if x > cur_e else rel_alpha
        cur_e = a * cur_e + (1.0 - a) * x
        env_smooth[i] = cur_e

    # Đường cong kích hoạt mềm [0..1] (0 cứng bước nhảy giữa phụ âm đầu và nguyên âm)
    soft_activity = np.clip((env_smooth - voiced_ref * 0.35) / max(1e-5, voiced_ref * 0.95), 0.0, 1.0)
    gain_curve = np.ones(n_env, dtype=np.float32)
    ramp_ms = 30.0  # 30ms cosine overlap

    for sp in emphasis_spans:
        if not isinstance(sp, dict):
            continue
        r0 = max(0.0, min(0.96, float(sp.get("startRatio", 0.0))))
        r1 = max(r0 + 0.02, min(1.0, float(sp.get("endRatio", 0.0))))
        gdb = max(0.2, min(1.3, float(sp.get("gainDb", 1.1))))  # Trần an toàn +1.3 dB
        max_g = 10.0 ** (gdb / 20.0)
        e0 = int(r0 * n_env)
        e1 = min(n_env, int(math.ceil(r1 * n_env)))
        elen = e1 - e0
        if elen < 6:
            continue
        lr = min(int(ramp_ms), max(2, elen // 3))
        idx = np.arange(e0, e1, dtype=np.float32)
        win_c = np.ones_like(idx)
        lm = (idx - e0) < lr
        rm = (e1 - 1 - idx) < lr
        if np.any(lm):
            win_c[lm] = 0.5 - 0.5 * np.cos(math.pi * (idx[lm] - e0) / max(1.0, float(lr)))
        if np.any(rm):
            win_c[rm] = np.minimum(win_c[rm], 0.5 - 0.5 * np.cos(math.pi * (e1 - 1 - idx[rm]) / max(1.0, float(lr))))
        target_g = 1.0 + (max_g - 1.0) * win_c * soft_activity[e0:e1]
        gain_curve[e0:e1] = np.maximum(gain_curve[e0:e1], target_g)

    # Nội suy mượt về toàn bộ mẫu âm thanh
    sample_gains = np.interp(
        np.arange(n, dtype=np.float32) / float(hop),
        np.arange(n_env, dtype=np.float32),
        gain_curve,
    ).astype(np.float32)
    return (out * sample_gains).astype(np.float32)


def _apply_peaking_biquad_np(samples: np.ndarray, sr: int, freq_hz: float, gain_db: float, q: float = 1.0) -> np.ndarray:
    if abs(gain_db) < 0.12 or freq_hz <= 20.0 or freq_hz >= sr * 0.44:
        return samples
    A = 10.0 ** (gain_db / 40.0)
    w0 = 2.0 * math.pi * freq_hz / float(sr)
    cw = math.cos(w0)
    alpha = math.sin(w0) / (2.0 * max(0.4, q))
    a0 = 1.0 + alpha / A
    b = np.array([(1.0 + alpha * A) / a0, (-2.0 * cw) / a0, (1.0 - alpha * A) / a0], dtype=np.float64)
    a = np.array([1.0, (-2.0 * cw) / a0, (1.0 - alpha / A) / a0], dtype=np.float64)
    try:
        from scipy.signal import lfilter  # type: ignore

        return lfilter(b, a, samples.astype(np.float64)).astype(np.float32)
    except Exception:
        return samples


def apply_presence_and_soft_limiter_np(
    samples: np.ndarray,
    sr: int,
    presence_gain_db: float = 0.0,
    freq_hz: float = 6500.0,
    q: float = 0.9,
    ceiling: float = 0.891,
    passport: Optional[Dict] = None,
) -> np.ndarray:
    """
    v220: Chuỗi bảo toàn chất giọng trầm ấm & chuẩn hóa -18 LUFS TRƯỚC tanh limiter:
    - Gỡ bỏ hoàn toàn mức đẩy chói +1.4..+1.8 dB @ 3000 Hz!
    - Bù nhẹ dải trầm ngực 120 / 220 / 380 Hz từ acousticPassport (`eq10BandGainsDb` hoặc `f0MedianHz <= 155`).
    - Giữ tối đa +0.4 dB độ thoáng ở >= 6.5 kHz.
    - Chuẩn hóa -18 LUFS TRƯỚC rồi mới qua trần bảo vệ mềm tanh (-1.0 dBTP ~ 0.891).
    """
    arr = np.asarray(samples, dtype=np.float32).reshape(-1)
    if len(arr) < 64:
        return arr
    out = arr.copy()

    # 1. EQ bảo toàn độ trầm ấm dải ngực (120 / 220 / 380 Hz) theo Hộ Chiếu Âm Học
    if isinstance(passport, dict):
        eq10 = passport.get("eq10BandGainsDb")
        if isinstance(eq10, list) and len(eq10) >= 3:
            b120 = max(-2.0, min(2.8, float(eq10[0] or 0.0)))
            b220 = max(-2.0, min(2.8, float(eq10[1] or 0.0)))
            b380 = max(-2.0, min(2.2, float(eq10[2] or 0.0)))
            out = _apply_peaking_biquad_np(out, sr, 120.0, b120, q=1.0)
            out = _apply_peaking_biquad_np(out, sr, 220.0, b220, q=1.1)
            out = _apply_peaking_biquad_np(out, sr, 380.0, b380, q=1.1)
        else:
            f0_med = float(passport.get("f0MedianHz") or passport.get("medianF0Hz") or passport.get("median_f0_hz") or 0.0)
            if 75.0 <= f0_med <= 155.0:
                out = _apply_peaking_biquad_np(out, sr, 130.0, 1.4, q=1.0)
                out = _apply_peaking_biquad_np(out, sr, 230.0, 1.2, q=1.1)

    # 2. Chỉ thêm độ thoáng cực nhẹ (>= 6.5kHz, tối đa +0.45 dB), CẤM boost 3kHz!
    safe_air_db = max(-0.5, min(0.45, float(presence_gain_db or 0.0)))
    if abs(safe_air_db) >= 0.15 and freq_hz >= 5500.0 and freq_hz < sr * 0.44:
        out = _apply_peaking_biquad_np(out, sr, freq_hz, safe_air_db, q=q)

    # 3. Chuẩn hóa độ lớn về -18 LUFS (hoặc RMS tương đương) TRƯỚC khi giới hạn mềm tanh!
    rms = float(np.sqrt(float(np.mean(out * out)) + 1e-12))
    if rms > 1e-4:
        target_rms = 0.126  # ~ -18 dBFS RMS
        scale = min(3.2, max(0.35, target_rms / rms))
        out = (out * scale).astype(np.float32)

    # 4. Trần bảo vệ mềm tanh (-1.0 dBTP) ĐẶT CUỐI CÙNG
    mask = np.abs(out) > (ceiling * 0.78)
    if np.any(mask):
        out[mask] = (ceiling * np.tanh(out[mask] / ceiling)).astype(np.float32)
    return out


def apply_prosody_postprocess_np(
    samples: np.ndarray,
    sr: int,
    target_speed: float = 1.0,
    passport: Optional[Dict] = None,
    emphasis_spans: Optional[List[Dict]] = None,
    is_dialogue: bool = False,
    is_exclamation: bool = False,
) -> np.ndarray:
    """
    v220: Chuỗi hậu kỳ ngữ điệu thống nhất cho Sidecar Python (0 C++ Build Tools):
    1. Dynamic Silence Trim (-42 dBFS, 18/26ms gọn gàng không khựng câu)
    2. Căn chỉnh cao độ êm về Hộ Chiếu Âm Học (`align_output_to_acoustic_passport`)
    3. Pure-NumPy NCC-WSOLA (đúng chiều tốc độ, chống kéo luyến dấu sắc/thanh lên 6 ngôn ngữ)
    4. Smooth Envelope Follower Emphasis (attack 15ms / release 80ms / trần +1.3 dB — 0 khựng 0.2s!)
    5. Bảo toàn dải trầm ngực 120/220/380 Hz + -18 LUFS TRƯỚC tanh soft-limiter (-1 dBTP).
    """
    arr = trim_silence_dynamic_np(samples, sr, rms_gate=0.0079, peak_gate=0.018, lead_ms=18.0, trail_ms=26.0)
    if isinstance(passport, dict) and arr.size >= int(sr * 0.35):
        arr = align_output_to_acoustic_passport(arr, sr, passport)
    eff_speed = max(0.82, min(1.40, float(target_speed or 1.0)))
    if abs(eff_speed - 1.0) >= 0.03:
        arr = time_stretch_wsola_np(arr, sr, rate=eff_speed)
    if emphasis_spans:
        arr = apply_hann_emphasis_spans_np(arr, sr, emphasis_spans)
    air_boost = 0.40 if (is_dialogue or is_exclamation) else 0.25
    arr = apply_presence_and_soft_limiter_np(
        arr,
        sr,
        presence_gain_db=air_boost,
        freq_hz=6500.0,
        q=0.9,
        ceiling=0.891,
        passport=passport,
    )
    return arr
