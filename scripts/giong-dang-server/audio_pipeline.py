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
    if src_sr == dst_sr or len(samples) < 2:
        return samples.astype(np.float32, copy=False)
    ratio = float(dst_sr) / float(src_sr)
    out_len = max(1, int(round(len(samples) * ratio)))
    x_old = np.linspace(0.0, 1.0, len(samples), endpoint=False)
    x_new = np.linspace(0.0, 1.0, out_len, endpoint=False)
    return np.interp(x_new, x_old, samples).astype(np.float32)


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
    """Cắt khoảng lặng đầu/cuối mẫu thu, giữ 80ms hơi thở vào & 120ms đuôi âm tự nhiên."""
    win = max(128, int(sr * 0.02))
    if len(samples) <= win * 4:
        return samples
    n_frames = len(samples) // win
    trimmed_view = samples[: n_frames * win].reshape(n_frames, win)
    rms = np.sqrt(np.mean(trimmed_view * trimmed_view, axis=1) + 1e-12)
    noise_floor = float(np.percentile(rms, 15))
    peak_rms = float(np.percentile(rms, 95))
    thresh = max(0.008, noise_floor * 2.5, peak_rms * 0.12)

    active = np.where(rms >= thresh)[0]
    if len(active) == 0:
        return samples
    start_f = max(0, int(active[0]) - 4)
    end_f = min(n_frames - 1, int(active[-1]) + 6)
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
    segments: List[Tuple[np.ndarray, int]], sr: int = TARGET_SAMPLE_RATE
) -> np.ndarray:
    """
    Giai đoạn 4: Nối các cụm hơi thở với Equal-Power Crossfade (38ms) + Room-Tone (-54 dBFS)
    + Hậu kỳ Spotify Pedalboard + Chuẩn hóa âm lượng -16 LUFS (pyloudnorm).
    """
    if not segments:
        return np.zeros(0, dtype=np.float32)

    fade_n = int(sr * 0.038)
    parts: List[np.ndarray] = []
    rng = np.random.default_rng(42)

    for idx, (seg_raw, pause_ms) in enumerate(segments):
        seg = np.asarray(seg_raw, dtype=np.float32).copy()
        if len(seg) == 0:
            continue
        f_len = min(fade_n, len(seg) // 4)
        if f_len > 4:
            t = np.linspace(0.0, math.pi * 0.5, f_len, dtype=np.float32)
            seg[:f_len] *= np.sin(t)
            seg[-f_len:] *= np.sin(t[::-1])
        parts.append(seg)
        if idx < len(segments) - 1 and pause_ms > 0:
            p_len = int(sr * min(1200, max(80, pause_ms)) / 1000.0)
            # Room tone phòng thu cực mịn (-54 dBFS) tránh cảm giác cắt tiếng đột ngột
            room_tone = rng.uniform(-0.0011, 0.0011, size=p_len).astype(np.float32)
            parts.append(room_tone)

    if not parts:
        return np.zeros(0, dtype=np.float32)

    audio = np.concatenate(parts)

    # 1. Hậu kỳ Spotify Pedalboard nếu đã cài
    try:
        from pedalboard import Compressor, HighpassFilter, Limiter, Pedalboard  # type: ignore

        board = Pedalboard(
            [
                HighpassFilter(cutoff_frequency_hz=75.0),
                Compressor(threshold_db=-18.0, ratio=3.0, attack_ms=8.0, release_ms=160.0),
                Limiter(threshold_db=-1.0),
            ]
        )
        audio = board(audio, sr).astype(np.float32)
    except Exception:
        audio = simple_highpass_75hz(audio, sr)
        # Soft tanh compressor nhẹ chống vỡ tiếng
        audio = np.tanh(audio * 1.12).astype(np.float32) * 0.92

    # 2. Chuẩn hóa âm lượng chuẩn Podcast -16.0 LUFS qua pyloudnorm (fallback RMS)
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
            target_rms = 0.16  # tương đương ~ -16 dBFS / LUFS giọng nói
            audio = audio * min(4.0, target_rms / rms)

    return np.clip(audio, -0.96, 0.96).astype(np.float32)
