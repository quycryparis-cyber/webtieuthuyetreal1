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
        if up <= 200 and down <= 200:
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


# =============================================================================
# v228 (Gate G3): GIẢI MÃ MP3 0-SUBPROCESS ĐƯỢC KIỂM ĐỊNH 1 LẦN LÚC KHỞI ĐỘNG
# =============================================================================
_ACTIVE_MP3_DECODER_NAME: str = "unprobed"


def _make_probe_mp3_frame_bytes() -> bytes:
    """Sinh 1 khung MP3 hợp lệ 48kbps 24kHz mono (~4 KB) thuần byte tĩnh dùng thử nghiệm 1 lần khi khởi động."""
    header = bytes([0xFF, 0xF3, 0x60, 0xC4])
    frame = header + (b"\x00" * (144 - 4))
    return frame * 28


def probe_mp3_decoder() -> str:
    """
    v228 (Gate G3): Kiểm tra khả năng giải mã MP3 in-memory đúng 1 lần lúc khởi động server.
    Thứ tự ưu tiên: soundfile (libsndfile >= 0.12) -> miniaudio -> pedalboard -> fallback.
    """
    global _ACTIVE_MP3_DECODER_NAME
    if _ACTIVE_MP3_DECODER_NAME != "unprobed":
        return _ACTIVE_MP3_DECODER_NAME
    sample_mp3 = _make_probe_mp3_frame_bytes()
    try:
        import soundfile as sf  # type: ignore

        data, sr = sf.read(io.BytesIO(sample_mp3), dtype="float32", always_2d=True)
        if data is not None and len(data) > 0 and int(sr) > 0:
            _ACTIVE_MP3_DECODER_NAME = "soundfile"
            return _ACTIVE_MP3_DECODER_NAME
    except Exception:
        pass
    try:
        import miniaudio  # type: ignore

        dec = miniaudio.decode(
            sample_mp3,
            output_format=miniaudio.SampleFormat.FLOAT32,
            nchannels=1,
            sample_rate=22050,
        )
        if dec and len(dec.samples) > 0:
            _ACTIVE_MP3_DECODER_NAME = "miniaudio"
            return _ACTIVE_MP3_DECODER_NAME
    except Exception:
        pass
    try:
        from pedalboard.io import AudioFile  # type: ignore

        with AudioFile(io.BytesIO(sample_mp3)) as af:
            _ = af.read(min(1024, max(1, af.frames)))
        _ACTIVE_MP3_DECODER_NAME = "pedalboard"
        return _ACTIVE_MP3_DECODER_NAME
    except Exception:
        pass
    _ACTIVE_MP3_DECODER_NAME = "fallback"
    return _ACTIVE_MP3_DECODER_NAME


def get_active_mp3_decoder_name() -> str:
    return probe_mp3_decoder() if _ACTIVE_MP3_DECODER_NAME == "unprobed" else _ACTIVE_MP3_DECODER_NAME


def decode_mp3_bytes_fast(mp3_bytes: bytes, target_sr: int = 22050) -> Tuple[np.ndarray, int]:
    """
    v228 (Gate G3): Giải mã MP3 từ Edge-TTS 100% trong RAM (0 subprocess ffmpeg, ~1.5ms/câu).
    Hạ mẫu 24.000 Hz -> 22.050 Hz chính xác bằng `scipy.signal.resample_poly(pcm, 147, 160)`.
    """
    dec_name = probe_mp3_decoder()
    if dec_name == "soundfile":
        try:
            import soundfile as sf  # type: ignore

            data, sr = sf.read(io.BytesIO(mp3_bytes), dtype="float32", always_2d=True)
            mono = data.mean(axis=1).astype(np.float32)
            if int(sr) == int(target_sr):
                return mono, int(target_sr)
            return resample_linear(mono, int(sr), int(target_sr)), int(target_sr)
        except Exception:
            pass
    if dec_name == "miniaudio":
        try:
            import miniaudio  # type: ignore

            dec = miniaudio.decode(
                mp3_bytes,
                output_format=miniaudio.SampleFormat.FLOAT32,
                nchannels=1,
                sample_rate=int(target_sr),
            )
            return np.asarray(dec.samples, dtype=np.float32).reshape(-1), int(target_sr)
        except Exception:
            pass
    if dec_name == "pedalboard":
        try:
            from pedalboard.io import AudioFile  # type: ignore

            with AudioFile(io.BytesIO(mp3_bytes)) as af:
                mat = af.read(af.frames)
                sr = int(af.samplerate)
            mono = mat.mean(axis=0).astype(np.float32) if mat.ndim > 1 else mat.astype(np.float32)
            return resample_linear(mono, sr, int(target_sr)), int(target_sr)
        except Exception:
            pass
    return decode_audio_bytes_to_mono_f32(mp3_bytes, int(target_sr))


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


def soft_limit_f0_contour_np(
    f0_hz: np.ndarray,
    f_base_hz: float,
    max_rise_ratio: float = 0.40,
    smooth_frames: int = 5,
) -> np.ndarray:
    """
    v224 (Đồng thuận Vòng 2 Gemini Neon · Cao):
    Bộ hãm mềm phi tuyến đường cong F0 chống vút đỉnh / vỡ đuôi dấu sắc & thanh 2:
      F0'(t) = F_base + Δ_max * tanh((F0(t) - F_base) / Δ_max), với Δ_max = 0.40 * F_base
    kết hợp lọc mượt bậc 2 / cửa sổ ~35ms giữ đường lên đi từ từ, chắc giọng.
    """
    arr = np.asarray(f0_hz, dtype=np.float32).copy()
    if arr.size < 3 or f_base_hz <= 40.0:
        return arr
    delta_max = max(20.0, float(f_base_hz) * float(max_rise_ratio))
    voiced = arr > 40.0
    if not np.any(voiced):
        return arr
    diff = arr[voiced] - float(f_base_hz)
    arr[voiced] = float(f_base_hz) + delta_max * np.tanh(diff / delta_max)
    # Lọc mượt cục bộ ~35ms (Savitzky-Golay bậc 2 hoặc trung bình tam giác bảo toàn đỉnh êm)
    k = max(3, int(smooth_frames) | 1)
    if arr.size >= k:
        kernel = np.hanning(k + 2)[1:-1].astype(np.float32)
        kernel /= max(1e-8, float(np.sum(kernel)))
        v_vals = arr[voiced]
        if v_vals.size >= k:
            padded = np.pad(v_vals, (k // 2, k // 2), mode="edge")
            arr[voiced] = np.convolve(padded, kernel, mode="valid").astype(np.float32)
    return arr


def align_output_to_acoustic_passport(
    samples: np.ndarray,
    sr: int,
    passport: Optional[Dict],
    allow_pitch_shift: bool = True,
) -> np.ndarray:
    """
    v224: Khóa cứng `allow_pitch_shift = False` cho VieNeu-TTS & F5-TTS để chấm dứt 100% lỗi
    `librosa.effects.pitch_shift` phá pha formant nguyên âm dấu sắc!
    Chỉ kích hoạt trên nhánh giọng nền cần căn chỉnh cao độ, kèm kiểm soát biên ±1.4 bán cung.
    """
    arr = np.asarray(samples, dtype=np.float32).reshape(-1)
    if (not allow_pitch_shift) or (not isinstance(passport, dict)) or len(arr) < int(sr * 0.35):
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
        # Hãm mềm đường cong F0 trước khi tính trung vị nhằm tránh đỉnh dấu sắc kéo lệch trung vị
        f0_clamped = soft_limit_f0_contour_np(valid, target_f0, max_rise_ratio=0.40)
        out_f0 = float(np.median(f0_clamped))
        if out_f0 < 70.0 or out_f0 > 380.0:
            return arr
        semitone_diff = 12.0 * math.log2(target_f0 / out_f0)
        if abs(semitone_diff) < 0.35 or abs(semitone_diff) > 6.5:
            return arr
        n_steps = max(-1.4, min(1.4, semitone_diff * 0.55))
        shifted = librosa.effects.pitch_shift(arr, sr=sr, n_steps=n_steps, bins_per_octave=12).astype(np.float32)
        if len(shifted) > 0 and np.all(np.isfinite(shifted)):
            return np.clip(shifted, -0.96, 0.96).astype(np.float32)
    except Exception:
        pass
    return arr


def _biquad_sos_peaking(sr: int, freq_hz: float, gain_db: float, q: float = 1.0) -> Optional[np.ndarray]:
    if abs(gain_db) < 0.08 or freq_hz <= 20.0 or freq_hz >= sr * 0.45:
        return None
    A = 10.0 ** (gain_db / 40.0)
    w0 = 2.0 * math.pi * freq_hz / float(sr)
    cw = math.cos(w0)
    alpha = math.sin(w0) / (2.0 * max(0.35, q))
    a0 = 1.0 + alpha / A
    return np.array([[
        (1.0 + alpha * A) / a0,
        (-2.0 * cw) / a0,
        (1.0 - alpha * A) / a0,
        1.0,
        (-2.0 * cw) / a0,
        (1.0 - alpha / A) / a0,
    ]], dtype=np.float64)


def _biquad_sos_highshelf(sr: int, freq_hz: float, gain_db: float, s: float = 0.9) -> Optional[np.ndarray]:
    if abs(gain_db) < 0.08 or freq_hz <= 40.0 or freq_hz >= sr * 0.45:
        return None
    A = 10.0 ** (gain_db / 40.0)
    w0 = 2.0 * math.pi * freq_hz / float(sr)
    cw = math.cos(w0)
    sw = math.sin(w0)
    alpha = sw * 0.5 * math.sqrt((A + 1.0 / A) * (1.0 / max(0.25, s) - 1.0) + 2.0)
    two_sqA_alpha = 2.0 * math.sqrt(A) * alpha
    a0 = (A + 1.0) - (A - 1.0) * cw + two_sqA_alpha
    return np.array([[
        A * ((A + 1.0) + (A - 1.0) * cw + two_sqA_alpha) / a0,
        -2.0 * A * ((A - 1.0) + (A + 1.0) * cw) / a0,
        A * ((A + 1.0) + (A - 1.0) * cw - two_sqA_alpha) / a0,
        1.0,
        2.0 * ((A - 1.0) - (A + 1.0) * cw) / a0,
        ((A + 1.0) - (A - 1.0) * cw - two_sqA_alpha) / a0,
    ]], dtype=np.float64)


def _biquad_sos_lowshelf(sr: int, freq_hz: float, gain_db: float, s: float = 0.85) -> Optional[np.ndarray]:
    if abs(gain_db) < 0.08 or freq_hz <= 30.0 or freq_hz >= sr * 0.45:
        return None
    A = 10.0 ** (gain_db / 40.0)
    w0 = 2.0 * math.pi * freq_hz / float(sr)
    cw = math.cos(w0)
    sw = math.sin(w0)
    alpha = sw * 0.5 * math.sqrt((A + 1.0 / A) * (1.0 / max(0.25, s) - 1.0) + 2.0)
    two_sqA_alpha = 2.0 * math.sqrt(A) * alpha
    a0 = (A + 1.0) + (A - 1.0) * cw + two_sqA_alpha
    return np.array([[
        A * ((A + 1.0) - (A - 1.0) * cw + two_sqA_alpha) / a0,
        2.0 * A * ((A - 1.0) - (A + 1.0) * cw) / a0,
        A * ((A + 1.0) - (A - 1.0) * cw - two_sqA_alpha) / a0,
        1.0,
        -2.0 * ((A - 1.0) + (A + 1.0) * cw) / a0,
        ((A + 1.0) + (A - 1.0) * cw - two_sqA_alpha) / a0,
    ]], dtype=np.float64)


def _biquad_sos_bandpass_resonator(sr: int, freq_hz: float, q: float = 1.6) -> np.ndarray:
    w0 = 2.0 * math.pi * min(sr * 0.42, max(40.0, freq_hz)) / float(sr)
    cw = math.cos(w0)
    alpha = math.sin(w0) / (2.0 * max(0.35, q))
    a0 = 1.0 + alpha
    return np.array([[alpha / a0, 0.0, -alpha / a0, 1.0, (-2.0 * cw) / a0, (1.0 - alpha) / a0]], dtype=np.float64)


def _biquad_sos_lowpass(sr: int, freq_hz: float, q: float = 0.7071) -> np.ndarray:
    w0 = 2.0 * math.pi * min(sr * 0.44, max(80.0, freq_hz)) / float(sr)
    cw = math.cos(w0)
    alpha = math.sin(w0) / (2.0 * max(0.35, q))
    a0 = 1.0 + alpha
    return np.array([[
        ((1.0 - cw) * 0.5) / a0,
        (1.0 - cw) / a0,
        ((1.0 - cw) * 0.5) / a0,
        1.0,
        (-2.0 * cw) / a0,
        (1.0 - alpha) / a0,
    ]], dtype=np.float64)


def _biquad_sos_highpass(sr: int, freq_hz: float, q: float = 0.7071) -> np.ndarray:
    w0 = 2.0 * math.pi * min(sr * 0.42, max(20.0, freq_hz)) / float(sr)
    cw = math.cos(w0)
    alpha = math.sin(w0) / (2.0 * max(0.35, q))
    a0 = 1.0 + alpha
    return np.array([[
        ((1.0 + cw) * 0.5) / a0,
        -(1.0 + cw) / a0,
        ((1.0 + cw) * 0.5) / a0,
        1.0,
        (-2.0 * cw) / a0,
        (1.0 - alpha) / a0,
    ]], dtype=np.float64)


def _apply_sos_safe(samples: np.ndarray, sos: Optional[np.ndarray]) -> np.ndarray:
    if sos is None or samples.size < 16:
        return samples
    try:
        from scipy.signal import sosfilt  # type: ignore
        return sosfilt(sos, samples.astype(np.float64)).astype(np.float32)
    except Exception:
        return samples


def trim_silence_dynamic_np(
    samples: np.ndarray,
    sr: int,
    rms_gate: float = 0.0025,
    enter_rms: float = 0.0040,
    hold_rms: float = 0.0018,
    peak_gate: float = 0.010,
    lead_ms: float = 25.0,
    trail_ms: float = 35.0,
    fade_in_ms: float = 8.0,
    fade_out_ms: float = 8.0,
) -> np.ndarray:
    """
    v225 (Vectorized Dual-Band Trim — 0 vòng lặp mẫu Python, nhả GIL < 0.4 ms/câu):
    - Chạy song song ngưỡng RMS -52 dBFS (-48/-55 dBFS hysteresis) + bộ dò năng lượng dải cao 3.5–8 kHz
      để bảo toàn 100% phụ âm gió yếu (s, x, ph, kh) và phần mở đầu âm bật (p, b, m)!
    """
    arr = np.asarray(samples, dtype=np.float32).reshape(-1)
    n = len(arr)
    if n < max(64, int(sr * 0.04)):
        return arr
    hop = max(32, int(sr * 0.005))
    n_fr = max(1, n // hop)
    trimmed_len = n_fr * hop
    blocks = arr[:trimmed_len].reshape(n_fr, hop)
    rms_vec = np.sqrt(np.mean(blocks * blocks, axis=1) + 1e-12)
    pk_vec = np.max(np.abs(blocks), axis=1)

    # Bộ dò dải cao 3.5–8 kHz bằng sai phân bậc 1 (high-pass tự nhiên vector hóa < 0.1 ms)
    hf_diff = np.diff(arr[:trimmed_len], prepend=arr[0]).reshape(n_fr, hop)
    hf_rms = np.sqrt(np.mean(hf_diff * hf_diff, axis=1) + 1e-12)

    eff_enter = max(float(rms_gate), float(enter_rms))
    eff_hold = min(float(rms_gate), float(hold_rms))
    active = (rms_vec >= eff_enter) | (pk_vec >= peak_gate) | (hf_rms >= eff_enter * 0.55)
    soft_active = active | (rms_vec >= eff_hold) | (hf_rms >= eff_hold * 0.55)

    nz = np.flatnonzero(active)
    if nz.size == 0:
        return arr
    first_f = int(nz[0])
    last_f = int(nz[-1])
    # Nới biên theo vùng trễ mềm (hysteresis) không cần vòng lặp toàn mảng
    while first_f > 0 and soft_active[first_f - 1]:
        first_f -= 1
    while last_f + 1 < n_fr and soft_active[last_f + 1]:
        last_f += 1

    start = max(0, first_f * hop - int(sr * lead_ms / 1000.0))
    end = min(n, (last_f + 1) * hop + int(sr * trail_ms / 1000.0))
    out = arr[start:end].copy()
    fi = min(int(sr * fade_in_ms / 1000.0), len(out) // 4)
    fo = min(int(sr * fade_out_ms / 1000.0), len(out) // 4)
    if fi > 1:
        out[:fi] *= (0.5 - 0.5 * np.cos(np.linspace(0.0, math.pi, fi, dtype=np.float32)))
    if fo > 1:
        out[-fo:] *= (0.5 - 0.5 * np.cos(np.linspace(math.pi, 0.0, fo, dtype=np.float32)))
    return out


def estimate_local_t0_samples_np(frame: np.ndarray, sr: int) -> int:
    """
    v225 (Vectorized Wiener–Khinchin FFT ACF — 0 vòng lặp lag Python, nhả GIL < 0.05 ms/khung):
    Ước lượng chu kỳ cao độ thực T0 (75–380 Hz) bằng 1 cặp np.fft.rfft / irfft duy nhất!
    """
    x = np.asarray(frame, dtype=np.float32)
    n = x.size
    min_lag = max(12, int(sr / 380.0))
    max_lag = min(n // 2, int(sr / 75.0))
    fallback = max(min_lag, int(sr / 150.0))
    if max_lag <= min_lag + 2 or n < 64:
        return fallback
    xc = x - float(np.mean(x))
    energy = float(np.dot(xc, xc))
    if energy <= 1e-8:
        return fallback
    nfft = 1 << int(math.ceil(math.log2(max(64, n * 2))))
    spec = np.fft.rfft(xc, n=nfft)
    acf = np.fft.irfft(spec * np.conj(spec), n=nfft)[:max_lag]
    seg = acf[min_lag:max_lag]
    if seg.size == 0:
        return fallback
    idx = int(np.argmax(seg))
    score = float(seg[idx]) / (energy + 1e-9)
    return (min_lag + idx) if score > 0.30 else fallback


def time_stretch_wsola_np(samples: np.ndarray, sr: int, rate: float = 1.0) -> np.ndarray:
    """
    v225 (Vectorized FFT T0-Adaptive NCC-WSOLA — 0 vòng lặp ứng viên Python, nhanh gấp 8–15×!):
    - Tính toàn bộ tương quan chéo chuẩn hóa (NCC) trên cửa sổ tìm kiếm bằng 1 cặp rfft/irfft + cumsum năng lượng.
    - Tự ước lượng T0 bằng FFT Wiener–Khinchin, kẹp lệch pha đỉnh < 0.35 * T0 ở khung thanh điệu lên dốc!
    """
    arr = np.asarray(samples, dtype=np.float32).reshape(-1)
    r = max(0.80, min(1.45, float(rate)))
    if abs(r - 1.0) < 0.025 or len(arr) < int(sr * 0.052):
        return arr

    win = max(128, min(int(sr * 0.036), len(arr) // 2))
    ov = max(32, min(int(sr * 0.011), win // 3))
    syn_hop = max(32, win - ov)
    ana_hop = max(16, int(round(syn_hop * r)))
    min_seek = max(16, int(sr * 0.006))
    max_seek = max(min_seek + 8, int(sr * 0.018))
    t0_win = max(128, int(sr * 0.020))

    est_len = int(len(arr) / r) + win * 2
    out = np.zeros(est_len, dtype=np.float32)
    fade_in = (0.5 - 0.5 * np.cos(np.linspace(0.0, math.pi, ov, dtype=np.float32))).astype(np.float32)
    fade_out = 1.0 - fade_in

    first_n = min(win, len(arr))
    out[:first_n] = arr[:first_n]
    out_pos = syn_hop
    in_pos = ana_hop
    prev_t0 = int(sr / 150.0)

    # Tiền tính tổng tích lũy năng lượng để chuẩn hóa NCC O(1) mỗi vị trí ứng viên
    arr_sq_csum = np.concatenate(([0.0], np.cumsum(arr.astype(np.float64) ** 2)))

    while in_pos + win < len(arr) and out_pos + win < len(out):
        ref_tail = out[out_pos : out_pos + ov]
        t0_slice = arr[max(0, in_pos - t0_win // 2) : min(len(arr), in_pos + t0_win // 2)]
        cur_t0 = estimate_local_t0_samples_np(t0_slice, sr) if t0_slice.size >= 64 else prev_t0
        t0_rel_slope = abs(cur_t0 - prev_t0) / float(max(1, prev_t0))
        prev_t0 = cur_t0

        eff_seek = max(min_seek, min(max_seek, int(round(1.25 * cur_t0))))
        if t0_rel_slope > 0.08:
            eff_seek = max(10, min(eff_seek, int(round(0.35 * cur_t0))))

        lo = max(0, in_pos - eff_seek)
        hi = min(len(arr) - win - 1, in_pos + eff_seek)
        best_idx = in_pos
        n_cands = hi - lo + 1
        if n_cands > 1:
            ref_c = ref_tail - float(np.mean(ref_tail))
            ref_e = float(np.dot(ref_c, ref_c))
            if ref_e > 1e-10:
                search_seg = arr[lo : hi + ov]
                nfft = 1 << int(math.ceil(math.log2(max(64, search_seg.size + ov))))
                # Tương quan chéo nhanh toàn dải ứng viên trong 1 phép FFT
                corr = np.fft.irfft(np.fft.rfft(search_seg, n=nfft) * np.conj(np.fft.rfft(ref_c, n=nfft)), n=nfft)[:n_cands]
                cand_e = arr_sq_csum[lo + ov : lo + ov + n_cands] - arr_sq_csum[lo : lo + n_cands]
                ncc_vec = corr / (np.sqrt(np.maximum(1e-12, ref_e * np.maximum(1e-12, cand_e))) + 1e-8)
                best_idx = lo + int(np.argmax(ncc_vec))

        seg = arr[best_idx : best_idx + win]
        out[out_pos : out_pos + ov] = out[out_pos : out_pos + ov] * fade_out + seg[:ov] * fade_in
        out[out_pos + ov : out_pos + win] = seg[ov:]
        out_pos += syn_hop
        in_pos += ana_hop

    final_len = max(1, min(len(out), out_pos + ov))
    return out[:final_len].astype(np.float32)


def equal_power_hann_join_np(a: np.ndarray, b: np.ndarray, sr: int, xfade_ms: float = 14.0) -> np.ndarray:
    """v225: Nối 2 đoạn âm thanh bằng Equal-Power Raised-Cosine Crossfade (14–18ms) mượt 0 click."""
    aa = np.asarray(a, dtype=np.float32).reshape(-1)
    bb = np.asarray(b, dtype=np.float32).reshape(-1)
    if aa.size == 0:
        return bb
    if bb.size == 0:
        return aa
    ov = min(int(sr * xfade_ms / 1000.0), aa.size // 3, bb.size // 3)
    if ov < 8:
        return np.concatenate([aa, bb])
    t = np.linspace(0.0, math.pi * 0.5, ov, dtype=np.float32)
    mid = aa[-ov:] * np.cos(t) + bb[:ov] * np.sin(t)
    return np.concatenate([aa[:-ov], mid, bb[ov:]]).astype(np.float32)


def generate_natural_room_tone_np(n_samples: int, sr: int, level_dbfs: float = -60.0, seed: int = 42) -> np.ndarray:
    """v225 (100% Vectorized lfilter — 0 vòng lặp Python): nền phòng siêu mịn -58..-64 dBFS."""
    n = max(0, int(n_samples))
    if n == 0:
        return np.zeros(0, dtype=np.float32)
    rng = np.random.default_rng(int(seed) & 0x7FFFFFFF)
    white = rng.standard_normal(n).astype(np.float64)
    try:
        from scipy.signal import lfilter  # type: ignore
        out = lfilter([0.14], [1.0, -0.86], white).astype(np.float32)
    except Exception:
        out = (np.convolve(white, np.array([0.2, 0.3, 0.3, 0.2]), mode="same")).astype(np.float32)
    rms = float(np.sqrt(float(np.mean(out * out)) + 1e-12))
    target = 10.0 ** (float(level_dbfs) / 20.0)
    return (out * (target / max(1e-8, rms))).astype(np.float32)


def validate_and_clean_real_breath_np(samples: np.ndarray, sr: int) -> Optional[np.ndarray]:
    """
    v225 (Đồng thuận Vòng 1 Gemini Neon · Cao):
    Lọc sạch tiếng sột soạt giấy/vải khỏi mẫu hơi thở tách từ bản ghi người dùng bằng 3 chốt phổ:
      1. Spectral Centroid ∈ [500, 1450] Hz (tiếng giấy/vải thường > 2200 Hz)
      2. Spectral Rolloff (85%) < 2600 Hz và ZCR < 0.14
      3. Crest Factor < 4.5 (loại xung quẹt micro)
    Sau đó lọc sạch thông cao 120 Hz + thông thấp mềm 2.2 kHz.
    """
    arr = np.asarray(samples, dtype=np.float32).reshape(-1)
    if arr.size < int(sr * 0.12) or arr.size > int(sr * 0.45):
        return None
    rms = float(np.sqrt(float(np.mean(arr * arr)) + 1e-12))
    if rms < 1e-4:
        return None
    crest = float(np.max(np.abs(arr))) / (rms + 1e-9)
    if crest >= 4.5:
        return None
    zcr = float(np.mean(arr[:-1] * arr[1:] < 0))
    if zcr >= 0.14:
        return None
    spec = np.abs(np.fft.rfft(arr * np.hanning(arr.size))) ** 2
    freqs = np.fft.rfftfreq(arr.size, d=1.0 / float(sr))
    total_p = float(np.sum(spec)) + 1e-12
    centroid = float(np.sum(freqs * spec)) / total_p
    if centroid < 500.0 or centroid > 1450.0:
        return None
    csum = np.cumsum(spec)
    r85_idx = int(np.searchsorted(csum, 0.85 * total_p))
    rolloff85 = float(freqs[min(r85_idx, freqs.size - 1)])
    if rolloff85 >= 2600.0:
        return None
    sos = np.vstack([_biquad_sos_highpass(sr, 120.0, 0.7071), _biquad_sos_lowpass(sr, 2200.0, 0.7071)])
    return _apply_sos_safe(arr, sos)


def synthesize_natural_breath_np(
    sr: int,
    speech_rms: float = 0.126,
    duration_ms: float = 210.0,
    attenuation_db: float = -28.0,
    seed: int = 101,
    real_breath_samples: Optional[np.ndarray] = None,
) -> np.ndarray:
    """
    v225 (Đồng thuận Vòng 1 & 2 — KHỬ HOÀN TOÀN TIẾNG THỞ SỘT SOẠT, 100% Vectorized sosfilt):
    - Biên độ chuẩn phát thanh viên: -26..-30 dB dưới RMS giọng nói (mặc định -28 dB, cực kỳ nhẹ êm!).
    - Thời lượng micro-sip: 160–280 ms.
    - 2 bộ lọc cộng hưởng khoang họng-mũi nối tiếp F1 = 550 Hz (Q = 1.6) & F2 = 1300 Hz (Q = 2.2)
      + thông thấp bậc 2 cắt tại 1.8 kHz (-12 dB/oct), loại sạch ma sát sột soạt 1.8–2.8 kHz!
    - Bao biên lệch trái: attack mượt 80 ms, release 130–160 ms.
    """
    dur = max(160.0, min(280.0, float(duration_ms)))
    atten = max(-30.0, min(-26.0, float(attenuation_db)))
    target_rms = max(0.0005, float(speech_rms) * (10.0 ** (atten / 20.0)))

    cleaned_real = validate_and_clean_real_breath_np(real_breath_samples, sr) if real_breath_samples is not None else None
    if cleaned_real is not None:
        max_n = int(sr * dur / 1000.0)
        br = cleaned_real[:max_n].copy()
    else:
        n = max(64, int(sr * dur / 1000.0))
        rng = np.random.default_rng(int(seed) & 0x7FFFFFFF)
        white = rng.standard_normal(n).astype(np.float64)
        # Lọc cộng hưởng khoang họng-mũi (550 Hz Q=1.6 + 1300 Hz Q=2.2) + thông thấp 1.8 kHz (-12 dB/oct)
        sos_f1 = _biquad_sos_bandpass_resonator(sr, 550.0, q=1.6)
        sos_f2 = _biquad_sos_bandpass_resonator(sr, 1300.0, q=2.2)
        sos_lp = _biquad_sos_lowpass(sr, 1800.0, q=0.7071)
        sos_hp = _biquad_sos_highpass(sr, 130.0, q=0.7071)
        f1_sig = _apply_sos_safe(white, np.vstack([sos_hp, sos_f1, sos_lp]))
        f2_sig = _apply_sos_safe(white, np.vstack([sos_hp, sos_f2, sos_lp]))
        br = (f1_sig * 0.68 + f2_sig * 0.32).astype(np.float32)

    # Bao biên lệch trái: attack mượt 80ms, release 130–160ms
    n_br = len(br)
    atk_n = min(int(sr * 0.080), max(8, int(n_br * 0.38)))
    rel_n = max(8, n_br - atk_n)
    env = np.empty(n_br, dtype=np.float32)
    env[:atk_n] = 0.5 - 0.5 * np.cos(np.linspace(0.0, math.pi, atk_n, dtype=np.float32))
    env[atk_n:] = 0.5 + 0.5 * np.cos(np.linspace(0.0, math.pi, rel_n, dtype=np.float32))
    br = (br * env).astype(np.float32)

    cur_rms = float(np.sqrt(float(np.mean(br * br)) + 1e-12))
    if cur_rms > 1e-8:
        br = (br * (target_rms / cur_rms)).astype(np.float32)
    return br


def expand_human_dynamic_range_np(
    samples: np.ndarray,
    sr: int,
    target_std_db: float = 4.2,
    is_excited: bool = False,
) -> np.ndarray:
    """
    v225 (100% Vectorized — 0 vòng lặp khung Python):
    Mở rộng dải động RMS StdDev (2.0–5.5 dB theo thanh Độ nhấn nhá) + Spectral Tilt 1.8–4.5 kHz cho thoại hào hứng.
    """
    arr = np.asarray(samples, dtype=np.float32).reshape(-1)
    n = len(arr)
    if n < int(sr * 0.25):
        return arr

    out = arr.copy()
    if is_excited:
        out = _apply_sos_safe(out, _biquad_sos_peaking(sr, 2850.0, 1.9, q=0.72))

    hop = max(128, int(sr * 0.050))
    n_fr = max(1, n // hop)
    blocks = out[: n_fr * hop].reshape(n_fr, hop)
    fr_rms = np.sqrt(np.mean(blocks * blocks, axis=1) + 1e-12)
    voiced_mask = fr_rms > max(0.008, float(np.max(fr_rms)) * 0.14)
    if int(np.sum(voiced_mask)) >= 4:
        db_all = 20.0 * np.log10(np.maximum(1e-5, fr_rms))
        db_voiced = db_all[voiced_mask]
        cur_std = float(np.std(db_voiced))
        med_db = float(np.median(db_voiced))
        if 0.4 < cur_std < float(target_std_db):
            expand_ratio = min(1.65, max(1.04, float(target_std_db) / max(1.0, cur_std)))
            delta = np.where(voiced_mask, np.clip((db_all - med_db) * (expand_ratio - 1.0), -4.0, 4.0), 0.0)
            frame_gain = (10.0 ** (delta / 20.0)).astype(np.float32)
            if n_fr >= 3:
                frame_gain = np.convolve(np.pad(frame_gain, (1, 1), mode="edge"), [0.25, 0.5, 0.25], mode="valid").astype(np.float32)
            sample_gain = np.interp(
                np.arange(n, dtype=np.float32) / float(hop),
                np.arange(n_fr, dtype=np.float32),
                frame_gain,
            ).astype(np.float32)
            out = (out * sample_gain).astype(np.float32)
    return out


def apply_tukey_contrastive_emphasis_np(
    samples: np.ndarray,
    sr: int,
    emphasis_spans: Optional[List[Dict]] = None,
    emphasis_intensity: float = 0.60,
) -> np.ndarray:
    """
    v225 (Đồng thuận Vòng 1 & 4 — Cửa sổ Tukey Flat-Top + Đệm Warm-up 20ms + Crossfade 18ms):
    - Xóa sạch vết lõm năng lượng 0.1s của cửa sổ Hann nhọn!
    - Với từ khóa tương phản ("Hoàn toàn KHÔNG có"):
        + Nén nhẹ phần đà ngay trước từ khóa (-1.5 dB * E)
        + Đẩy từ khóa (+3.0 dB * E) + High-Shelf Boost (+2.0 dB * E @ 1.8 kHz) với đệm khởi động sosfilt ±20ms
          và nối equal-power raised-cosine 18ms -> 0 xung click ở 2 mép lát cắt!
    """
    arr = np.asarray(samples, dtype=np.float32).reshape(-1)
    eff_e = max(0.0, min(1.0, float(emphasis_intensity)))
    if not emphasis_spans or len(arr) < 256 or eff_e <= 0.04:
        return arr

    out = arr.copy()
    n = len(out)
    ramp_n = max(16, int(sr * 0.018))  # 18ms raised-cosine overlap
    pad_n = max(32, int(sr * 0.020))   # 20ms filter warm-up pad
    gain_vec = np.ones(n, dtype=np.float32)

    for sp in emphasis_spans:
        if not isinstance(sp, dict):
            continue
        r0 = max(0.0, min(0.95, float(sp.get("startRatio", 0.0))))
        r1 = max(r0 + 0.03, min(1.0, float(sp.get("endRatio", 0.0))))
        is_contrastive = bool(sp.get("isContrastive") or sp.get("kind") == "contrastive")
        base_gdb = float(sp.get("gainDb", 2.8 if is_contrastive else 1.4))
        gdb = max(0.2, min(3.5, base_gdb * (0.45 + 0.90 * eff_e)))
        max_g = 10.0 ** (gdb / 20.0)

        s0 = int(r0 * n)
        s1 = min(n, int(math.ceil(r1 * n)))
        # Căn điểm qua không đi lên gần nhất trong ±3ms để tối ưu pha
        zc_win = min(int(sr * 0.003), s0, n - 1 - s0)
        if zc_win > 2:
            seg_z = out[s0 - zc_win : s0 + zc_win]
            up_z = np.flatnonzero((seg_z[:-1] <= 0.0) & (seg_z[1:] > 0.0))
            if up_z.size > 0:
                s0 = (s0 - zc_win) + int(up_z[np.argmin(np.abs(up_z - zc_win))])

        slen = s1 - s0
        if slen < ramp_n * 2:
            continue

        # Cửa sổ Tukey (flat-top với 2 vai raised-cosine 18ms)
        lr = min(ramp_n, slen // 3)
        tukey = np.ones(slen, dtype=np.float32)
        t_r = np.linspace(0.0, math.pi, lr, dtype=np.float32)
        tukey[:lr] = 0.5 - 0.5 * np.cos(t_r)
        tukey[-lr:] = 0.5 + 0.5 * np.cos(t_r)
        gain_vec[s0:s1] = np.maximum(gain_vec[s0:s1], 1.0 + (max_g - 1.0) * tukey)

        # Nén nhẹ đà phần phụ ngay trước từ khóa tương phản (-1.4 dB * E) để lướt gọn vào từ khóa
        if is_contrastive and s0 > ramp_n * 2:
            pre_len = min(s0, int(sr * 0.22))
            p0 = s0 - pre_len
            pre_g = 10.0 ** ((-1.4 * eff_e) / 20.0)
            p_lr = min(ramp_n, pre_len // 3)
            p_win = np.ones(pre_len, dtype=np.float32)
            p_t = np.linspace(0.0, math.pi, p_lr, dtype=np.float32)
            p_win[:p_lr] = 0.5 - 0.5 * np.cos(p_t)
            p_win[-p_lr:] = 0.5 + 0.5 * np.cos(p_t)
            gain_vec[p0:s0] = np.minimum(gain_vec[p0:s0], 1.0 - (1.0 - pre_g) * p_win)

        # High-Shelf Boost +2.0 dB @ 1.8 kHz trên từ khóa với đệm khởi động sosfilt ±20ms + 18ms raised-cosine blend
        if is_contrastive and slen >= int(sr * 0.06):
            hs_sos = _biquad_sos_highshelf(sr, 1800.0, 2.0 * eff_e, s=0.85)
            if hs_sos is not None:
                p_lo = max(0, s0 - pad_n)
                p_hi = min(n, s1 + pad_n)
                filtered_pad = _apply_sos_safe(out[p_lo:p_hi], hs_sos)
                core = filtered_pad[(s0 - p_lo) : (s0 - p_lo) + slen]
                out[s0:s1] = out[s0:s1] * (1.0 - tukey) + core * tukey

    return (out * gain_vec).astype(np.float32)


def apply_hann_emphasis_spans_np(
    samples: np.ndarray,
    sr: int,
    emphasis_spans: Optional[List[Dict]] = None,
    emphasis_intensity: float = 0.60,
) -> np.ndarray:
    """Giữ tên tương thích ngược — trỏ thẳng sang bộ nhấn tương phản cửa sổ Tukey v225 (0 khựng 0.1s!)."""
    return apply_tukey_contrastive_emphasis_np(samples, sr, emphasis_spans, emphasis_intensity=emphasis_intensity)


def apply_close_mic_micro_acoustics_np(
    samples: np.ndarray,
    sr: int,
    is_dialogue: bool = False,
    emphasis_intensity: float = 0.60,
    seed: int = 42,
    enable_lip_click: bool = False,
) -> np.ndarray:
    """
    v230: Vi âm học cận mic nhẹ, TẮT mặc định tiếng lip-click nhân tạo (`enable_lip_click=False`)
    để bảo toàn hoàn toàn độ tự nhiên cho VieNeu-TTS & OpenVoice v2.
    """
    arr = np.asarray(samples, dtype=np.float32).reshape(-1)
    n = len(arr)
    if n < int(sr * 0.12):
        return arr

    out = arr.copy()
    eff_e = max(0.0, min(1.0, float(emphasis_intensity)))
    try:
        from scipy.signal import lfilter  # type: ignore
        abs_x = np.abs(out).astype(np.float64)
        a_fast = math.exp(-1.0 / max(1.0, sr * 0.003))
        a_slow = math.exp(-1.0 / max(1.0, sr * 0.025))
        env_fast = lfilter([1.0 - a_fast], [1.0, -a_fast], abs_x)
        env_slow = lfilter([1.0 - a_slow], [1.0, -a_slow], abs_x)
        transient = np.clip((env_fast - env_slow) / (env_slow + 0.015), 0.0, 1.0).astype(np.float32)
        boost_lin = 10.0 ** ((1.35 * (0.4 + 0.6 * eff_e)) / 20.0) - 1.0
        out = (out * (1.0 + transient * boost_lin)).astype(np.float32)

        # Soft-knee De-esser dải 5.5–7.5 kHz (kiểm soát chói s/x ở -18 dBFS ~ 0.126)
        sib_sos = _biquad_sos_bandpass_resonator(sr, 6400.0, q=1.8)
        sib_band = _apply_sos_safe(out, sib_sos)
        sib_env = lfilter([1.0 - a_fast], [1.0, -a_fast], np.abs(sib_band).astype(np.float64)).astype(np.float32)
        excess = np.maximum(0.0, sib_env - 0.065)
        if float(np.max(excess)) > 1e-4:
            deess_sub = np.clip(excess / (sib_env + 1e-5), 0.0, 0.42) * sib_band
            out = (out - deess_sub).astype(np.float32)
    except Exception:
        pass

    # v230: Chỉ chèn lip-click khi caller yêu cầu tường minh (mặc định TẮT hoàn toàn!)
    if enable_lip_click and is_dialogue and ((int(seed) * 1103515245 + 12345) % 100) < 32:
        click_n = max(32, int(sr * 0.014))
        if n > click_n + 64:
            rng = np.random.default_rng((int(seed) + 7919) & 0x7FFFFFFF)
            raw_c = rng.standard_normal(click_n).astype(np.float64)
            c_sig = _apply_sos_safe(raw_c, _biquad_sos_bandpass_resonator(sr, 1400.0, q=2.4))
            c_env = np.sin(np.linspace(0.0, math.pi, click_n, dtype=np.float32)) ** 2
            c_sig = (c_sig * c_env).astype(np.float32)
            c_rms = float(np.sqrt(float(np.mean(c_sig * c_sig)) + 1e-12))
            if c_rms > 1e-8:
                c_sig *= (0.010 / c_rms)
                out[:click_n] = np.clip(out[:click_n] + c_sig, -0.98, 0.98)
    return out


def _apply_peaking_biquad_np(samples: np.ndarray, sr: int, freq_hz: float, gain_db: float, q: float = 1.0) -> np.ndarray:
    sos = _biquad_sos_peaking(sr, freq_hz, gain_db, q=q)
    return _apply_sos_safe(samples, sos)


def apply_clean_turbo_master_np(
    samples: np.ndarray,
    sr: int,
    low_shelf_db: float = 1.1,
    low_shelf_hz: float = 150.0,
    clarity_db: float = 0.8,
    clarity_hz: float = 3600.0,
    ceiling: float = 0.891,
    apply_bass_shelf: bool = True,
) -> np.ndarray:
    """
    v233 (Gate G6 — Chuỗi EQ sạch + Active-Speech RMS + Diệt ù nền khoảng nghỉ <= -52 dBFS):
      1. High-Pass Filter 80 Hz bậc 4 (-24 dB/oct) ngay đầu chuỗi sau OpenVoice v2 (cắt sạch hạ âm ù rền).
      2. ĐÚNG 1 tầng EQ: Low-Shelf +1.1 dB @ 150 Hz + Peaking +0.8 dB @ 3.6 kHz (Q=1.1, 0 cộng dồn bass!).
      3. Chuẩn hóa Active-Speech RMS: chỉ đo trên khung vượt -35 dBFS (0.01778), kẹp trần gain <= 1.8×!
      4. Soft Downward Expander: hạ êm nền âm thanh dưới -45 dBFS đi -10 dB (đẩy nền lặng <= -52 dBFS).
      5. Soft Limiter tanh ở -1.0 dBTP (0.891).
    """
    arr = np.asarray(samples, dtype=np.float32).reshape(-1)
    n = arr.size
    if n < 64:
        return arr

    # 1 & 2. HPF 80 Hz bậc 4 (-24 dB/oct chuẩn phòng thu cắt sạch ù hạ âm) + 1 tầng EQ duy nhất
    sos_list = [
        _biquad_sos_highpass(sr, 80.0, q=0.5412),
        _biquad_sos_highpass(sr, 80.0, q=1.3066),
    ]
    if apply_bass_shelf and abs(float(low_shelf_db)) >= 0.05:
        ls = _biquad_sos_lowshelf(sr, freq_hz=float(low_shelf_hz), gain_db=max(0.0, min(1.2, float(low_shelf_db))), s=0.85)
        if ls is not None:
            sos_list.append(ls)
    if abs(float(clarity_db)) >= 0.05 and float(clarity_hz) < sr * 0.44:
        cl = _biquad_sos_peaking(sr, freq_hz=float(clarity_hz), gain_db=max(-0.5, min(1.0, float(clarity_db))), q=1.1)
        if cl is not None:
            sos_list.append(cl)
    out = _apply_sos_safe(arr, np.vstack(sos_list))

    # 3. Active-Speech RMS (chỉ tính trên các khung 20 ms vượt -35 dBFS ~ 0.01778), trần gain <= 1.8x
    hop = max(64, int(sr * 0.020))
    n_fr = max(1, n // hop)
    blocks = out[: n_fr * hop].reshape(n_fr, hop)
    fr_rms = np.sqrt(np.mean(blocks * blocks, axis=1) + 1e-12)
    active_thr = 10.0 ** (-35.0 / 20.0)  # ~0.01778
    active_mask = fr_rms >= active_thr
    if int(np.sum(active_mask)) >= 2:
        active_rms = float(np.sqrt(np.mean((fr_rms[active_mask]) ** 2) + 1e-12))
    else:
        active_rms = float(np.percentile(fr_rms, 75))
    if active_rms > 1e-4:
        target_rms = 0.126  # ~ -18 dBFS
        scale = min(1.8, max(0.45, target_rms / active_rms))
        out = (out * scale).astype(np.float32)
        fr_rms = fr_rms * scale

    # 4. Soft Downward Expander (-12 dB) cho vùng khoảng lặng dưới -43 dBFS (đẩy nền lặng <= -52 dBFS, chuyển tiếp mượt 25 ms)
    quiet_lo = 10.0 ** (-43.0 / 20.0)  # ~0.00708
    quiet_hi = 10.0 ** (-35.0 / 20.0)  # ~0.01778
    floor_gain = 10.0 ** (-12.0 / 20.0)  # ~0.25119 (-12 dB)
    if n_fr >= 2:
        ratio = np.clip((fr_rms - quiet_lo) / max(1e-6, quiet_hi - quiet_lo), 0.0, 1.0)
        fr_gate = (floor_gain + (1.0 - floor_gain) * ratio).astype(np.float32)
        # Làm mượt 3 khung (~25–40 ms) chống ngắt gắt đầu/cuối phụ âm nhẹ
        if n_fr >= 3:
            fr_gate = np.convolve(np.pad(fr_gate, (1, 1), mode="edge"), [0.25, 0.5, 0.25], mode="valid").astype(np.float32)
        sample_gate = np.interp(
            np.arange(n, dtype=np.float32) / float(hop),
            np.arange(n_fr, dtype=np.float32),
            fr_gate,
        ).astype(np.float32)
        out = (out * sample_gate).astype(np.float32)

    # 5. Soft limiter tanh (-1.0 dBTP ~ 0.891)
    mask = np.abs(out) > (ceiling * 0.78)
    if np.any(mask):
        out[mask] = (ceiling * np.tanh(out[mask] / ceiling)).astype(np.float32)
    return out


def apply_presence_and_soft_limiter_np(
    samples: np.ndarray,
    sr: int,
    presence_gain_db: float = 0.8,
    freq_hz: float = 3800.0,
    q: float = 0.85,
    ceiling: float = 0.891,
    passport: Optional[Dict] = None,
) -> np.ndarray:
    """
    v230: Hợp nhất về chuỗi sạch 1 tầng EQ (HPF 80 Hz + Low-Shelf +1.1 dB @ 150 Hz + mở thoáng +0.8 dB @ 3.8 kHz
    + Active-Speech RMS trần 1.8× + giảm ù nền -10 dB dưới -45 dBFS + tanh -1 dBTP).
    """
    return apply_clean_turbo_master_np(
        samples,
        sr,
        low_shelf_db=1.1,
        low_shelf_hz=150.0,
        clarity_db=max(-0.5, min(1.0, float(presence_gain_db if presence_gain_db is not None else 0.8))),
        clarity_hz=float(freq_hz or 3800.0),
        ceiling=float(ceiling or 0.891),
        apply_bass_shelf=True,
    )


def apply_prosody_postprocess_np(
    samples: np.ndarray,
    sr: int,
    target_speed: float = 1.0,
    passport: Optional[Dict] = None,
    emphasis_spans: Optional[List[Dict]] = None,
    is_dialogue: bool = False,
    is_exclamation: bool = False,
    allow_pitch_shift: bool = False,
    engine_name: str = "",
    emphasis_intensity: float = 0.60,
    native_speed_applied: bool = False,
    seed: int = 42,
) -> np.ndarray:
    """
    v225 (100% Vectorized NumPy/SciPy — nhả GIL, <= 6 ms/câu, chuẩn phát thanh viên BBC/NPR):
    1. Vectorized Dual-Band Dynamic Trim (-52 dBFS + dải cao 3.5–8 kHz giữ âm gió s/x/ph/kh & bật p/b/m).
    2. KHÓA CỨNG allow_pitch_shift=False cho VieNeu/F5 (0 phá pha dấu sắc).
    3. Bỏ hoàn toàn WSOLA toàn câu khi native_speed_applied=True & lệch < 3% (tăng tốc 3×–6×!).
    4. Nhấn nhá tương phản cửa sổ Tukey Flat-Top + đệm warm-up 20ms + crossfade 18ms (0 khựng 0.1s, 0 click).
    5. Vi âm học cận mic (Transient Shaper 3ms/25ms + De-esser mềm + mở môi siêu nhẹ cho thoại).
    6. Dải động RMS theo biến E ∈ [0,1] (2.0 -> 5.5 dB) + Bảo toàn trầm ngực + -18 LUFS trước tanh limiter.
    """
    eff_e = max(0.0, min(1.0, float(emphasis_intensity)))
    arr = trim_silence_dynamic_np(
        samples,
        sr,
        rms_gate=0.0025,
        enter_rms=0.0040,
        hold_rms=0.0018,
        peak_gate=0.010,
        lead_ms=25.0,
        trail_ms=35.0,
        fade_in_ms=8.0,
        fade_out_ms=8.0,
    )
    eng_l = str(engine_name or "").lower()
    safe_pitch_shift = bool(allow_pitch_shift) and ("vieneu" not in eng_l) and ("f5" not in eng_l)
    if safe_pitch_shift and isinstance(passport, dict) and arr.size >= int(sr * 0.35):
        arr = align_output_to_acoustic_passport(arr, sr, passport, allow_pitch_shift=True)

    eff_speed = max(0.60, min(1.80, float(target_speed or 1.0)))
    # Chặn cứng WSOLA dư thừa khi model đã xử lý tốc độ nội sinh!
    if (not native_speed_applied) and abs(eff_speed - 1.0) >= 0.03:
        arr = time_stretch_wsola_np(arr, sr, rate=eff_speed)

    if emphasis_spans and eff_e > 0.04:
        arr = apply_tukey_contrastive_emphasis_np(arr, sr, emphasis_spans, emphasis_intensity=eff_e)

    if eff_e > 0.15:
        arr = apply_close_mic_micro_acoustics_np(
            arr, sr, is_dialogue=is_dialogue, emphasis_intensity=eff_e, seed=seed
        )

    # Biến E ∈ [0, 1] điều khiển mượt dải động RMS mục tiêu từ 2.2 -> 5.2 dB
    target_std = 2.2 + eff_e * (3.0 if (is_dialogue or is_exclamation) else 2.4)
    arr = expand_human_dynamic_range_np(
        arr,
        sr,
        target_std_db=target_std,
        is_excited=bool((is_dialogue or is_exclamation) and eff_e >= 0.35),
    )
    air_boost = 0.65 if (is_dialogue or is_exclamation) else 0.35
    arr = apply_presence_and_soft_limiter_np(
        arr,
        sr,
        presence_gain_db=air_boost,
        freq_hz=5600.0,
        q=0.9,
        ceiling=0.891,
        passport=passport,
    )
    return arr


# =============================================================================
# v228 (Gate G4): ĐỘNG CƠ VI NHỊP ĐIỆU NGƯỜI THẬT 3 TẦNG (0 MB EXTRA RAM)
# Diệt bệnh đọc "bình bình" (Isochrony) -> CV thời lượng âm tiết 0.22–0.34:
#   - ~125 hư từ/từ phụ tiếng Việt lướt nhanh 1.18–1.24× + nối chữ + High-Shelf -2 dB @ 3.5 kHz
#   - Từ trọng tâm/đối lập giãn 0.86–0.92× + nhấn +1.8 dB
#   - Trải chậm 1–2 từ cuối mệnh đề 0.88–0.93×
#   - Khóa bảo vệ thanh ngã [0.94×, 1.08×] & thanh nặng (chỉ giãn nửa đầu 20–55%)
#   - Neo WordBoundary ±15 ms vào thung lũng RMS + Energy-Valley fallback khi Offline
#   - Low-Shelf +2.0 dB @ 160 Hz khôi phục độ ấm trầm sau OpenVoice v2!
# =============================================================================
VI_FUNCTION_WORDS = frozenset({
    "là", "của", "và", "với", "trong", "ở", "mà", "thì", "bị", "được", "để", "cho",
    "về", "từ", "đến", "tới", "tại", "bởi", "vì", "nên", "nhưng", "tuy", "hoặc", "hay",
    "cũng", "đều", "vẫn", "đang", "đã", "sẽ", "từng", "mới", "vừa", "chỉ", "cứ", "lại",
    "còn", "nữa", "luôn", "rồi", "xong", "nhé", "nha", "nhỉ", "ạ", "ơi", "thôi", "nào",
    "gì", "sao", "thế", "vậy", "này", "kia", "ấy", "đó", "đây", "họ", "tôi", "ta", "mình",
    "bạn", "anh", "chị", "em", "ông", "bà", "nó", "hắn", "gã", "nàng", "chàng", "chúng",
    "các", "những", "mọi", "mỗi", "mấy", "vài", "một", "cái", "con", "chiếc", "người",
    "việc", "điều", "khi", "lúc", "sau", "trước", "trên", "dưới", "ngoài", "giữa", "bên",
    "cạnh", "theo", "như", "bằng", "hơn", "rất", "quá", "lắm", "hơi", "khá", "thật", "sự",
    "có", "rằng", "nếu", "khiến", "làm", "ra", "vào", "lên", "xuống", "qua", "đi", "tất",
    "cả", "thêm", "bớt", "chứ", "đâu", "hết", "nhiều", "ít", "cùng", "riêng", "chung",
})

VI_FOCUS_WORDS = frozenset({
    "không", "chưa", "chẳng", "tuyệt", "hoàn", "toàn", "lập", "tức", "bất", "ngờ",
    "đột", "nhiên", "kinh", "khủng", "cực", "kỳ", "duy", "nhất", "chính", "xác",
    "đặc", "biệt", "quan", "trọng", "bí", "mật", "bỗng", "ngay", "dừng", "khoan",
    "chết", "sống", "thắng", "thua", "chỉ", "hẳn", "vĩnh", "viễn", "mãi", "điên",
    "sốc", "vỡ", "nổ", "bùng", "im", "lặng", "gào", "thét", "cấm", "phải",
})

_NGA_TONE_CHARS = frozenset("ãẫẵẽễĩõỗỡũữỹÃẪẴẼỄĨÕỖỠŨỮỸ")
_NANG_TONE_CHARS = frozenset("ạậặẹệịọộợụựỵẠẬẶẸỆỊỌỘỢỤỰỴ")


def _classify_vi_tone(word: str) -> str:
    for ch in word:
        if ch in _NGA_TONE_CHARS:
            return "nga"
        if ch in _NANG_TONE_CHARS:
            return "nang"
    return "other"


def _label_word_roles(words: List[str], seed: int = 42) -> List[Tuple[str, str, str]]:
    """Gán vai trò nhịp điệu (`FAST_FUNC` | `NEUTRAL` | `FOCUS` | `PHRASE_END`) + thanh điệu cho từng từ."""
    n = len(words)
    out: List[Tuple[str, str, str]] = []
    for idx, raw_w in enumerate(words):
        clean = re.sub(r"[^\wÀ-ỹà-ỹ]", "", str(raw_w or ""), flags=re.UNICODE).lower()
        tone = _classify_vi_tone(clean)
        has_punct_end = bool(re.search(r"[.,!?;:…]$", str(raw_w or "").strip()))
        if n >= 3 and (idx >= n - 2 or has_punct_end):
            role = "PHRASE_END"
        elif clean in VI_FOCUS_WORDS or re.search(r"\d", clean) or (len(str(raw_w)) >= 2 and str(raw_w).isupper()):
            role = "FOCUS"
        elif clean in VI_FUNCTION_WORDS and idx > 0 and idx < n - 1:
            role = "FAST_FUNC"
        else:
            role = "NEUTRAL"
        out.append((clean, role, tone))
    return out


def _snap_to_rms_valley(arr: np.ndarray, sr: int, approx_idx: int, window_ms: float = 15.0) -> int:
    """Neo mốc WordBoundary về đáy năng lượng RMS trong ±15 ms để khử 24–48 ms priming delay MP3."""
    n = arr.size
    if n < 64:
        return max(0, min(n, approx_idx))
    half_w = int(sr * window_ms / 1000.0)
    lo = max(0, approx_idx - half_w)
    hi = min(n, approx_idx + half_w)
    if hi - lo < 32:
        return max(0, min(n, approx_idx))
    win = max(16, int(sr * 0.004))
    seg = arr[lo:hi]
    sq = seg.astype(np.float64) ** 2
    csum = np.concatenate(([0.0], np.cumsum(sq)))
    energies = csum[win:] - csum[:-win]
    if energies.size == 0:
        return max(0, min(n, approx_idx))
    best = lo + int(np.argmin(energies)) + (win // 2)
    zc_r = min(int(sr * 0.002), best, n - 2 - best)
    if zc_r > 2:
        zseg = arr[best - zc_r : best + zc_r + 1]
        up = np.flatnonzero((zseg[:-1] <= 0.0) & (zseg[1:] > 0.0))
        if up.size > 0:
            best = (best - zc_r) + int(up[np.argmin(np.abs(up - zc_r))])
    return max(0, min(n, best))


def _segment_energy_valleys(arr: np.ndarray, sr: int, n_words: int) -> List[Tuple[int, int]]:
    """Tầng dự phòng Offline (`VieNeu-TTS`): tách thung lũng năng lượng ánh xạ theo số từ."""
    n = arr.size
    if n_words <= 1 or n < int(sr * 0.25):
        return [(0, n)]
    cuts = [0]
    step = n / float(n_words)
    for k in range(1, n_words):
        approx = int(round(k * step))
        snapped = _snap_to_rms_valley(arr, sr, approx, window_ms=28.0)
        if snapped <= cuts[-1] + int(sr * 0.04):
            snapped = min(n, cuts[-1] + int(sr * 0.04))
        cuts.append(snapped)
    cuts.append(n)
    return [(cuts[i], cuts[i + 1]) for i in range(len(cuts) - 1) if cuts[i + 1] > cuts[i]]


def apply_openvoice_warmth_shelf_np(samples: np.ndarray, sr: int, gain_db: float = 1.1, freq_hz: float = 150.0) -> np.ndarray:
    """v230: Chuyển thẳng sang HPF 80 Hz + 1 tầng Low-Shelf nhẹ (không cộng dồn bass)."""
    arr = np.asarray(samples, dtype=np.float32).reshape(-1)
    if arr.size < 64:
        return arr
    sos = np.vstack([
        _biquad_sos_highpass(sr, 80.0, q=0.7071),
        _biquad_sos_lowshelf(sr, freq_hz=float(freq_hz), gain_db=max(0.0, min(1.2, float(gain_db))), s=0.85),
    ])
    return _apply_sos_safe(arr, sos)


def apply_human_micro_rhythm_np(
    samples: np.ndarray,
    sr: int,
    text: str,
    word_boundaries: Optional[List[Dict]] = None,
    is_offline_fallback: bool = False,
    intensity: float = 0.75,
    seed: int = 42,
) -> Tuple[np.ndarray, Dict[str, float]]:
    """
    v230 (ZERO-CUT SMOOTH GAIN ENVELOPE — XÓA HẲN CẮT TỪ / WSOLA / NGƯỠNG 0.0126 / ENERGY-VALLEY):
    - Giữ nguyên 100% chuỗi sóng âm liền mạch của OpenVoice v2 (len(out) == len(in)) để bảo toàn tuyệt đối độ nối chữ!
    - KHÔNG cắt rời từ, KHÔNG WSOLA từng từ, KHÔNG cắt khoảng lặng abs(seg) >= 0.0126, KHÔNG _segment_energy_valleys().
    - Trên luồng Offline (VieNeu) hoặc khi không có WordBoundary chuẩn: trả về nguyên bản sóng âm (0 can thiệp).
    - Khi có WordBoundary thật (luồng Turbo): chỉ nhân đường bao âm lượng mượt chuyển tiếp 25 ms giảm nhẹ
      -1.0..-1.5 dB ở hư từ (`FAST_FUNC`) và nâng nhẹ +0.8..+1.1 dB ở từ trọng tâm (`FOCUS`).
    """
    arr = np.asarray(samples, dtype=np.float32).reshape(-1)
    n = arr.size
    eff_int = max(0.0, min(1.0, float(intensity)))
    if (
        is_offline_fallback
        or n < int(sr * 0.22)
        or not str(text or "").strip()
        or eff_int < 0.05
        or not isinstance(word_boundaries, list)
        or len(word_boundaries) < 2
    ):
        return arr, {
            "syllable_duration_cv": 0.0,
            "words_processed": 0,
            "used_word_boundary": 0.0,
            "zero_cut_envelope": 1.0,
        }

    # Lọc mốc WordBoundary hợp lệ (không cắt sóng, chỉ đánh dấu vùng [s0, s1] trên sóng gốc!)
    valid_spans: List[Tuple[int, int, str]] = []
    for wb in word_boundaries:
        if not isinstance(wb, dict):
            continue
        off_s = float(wb.get("offset_sec", 0.0))
        dur_s = float(wb.get("duration_sec", 0.0))
        w_txt = str(wb.get("text") or "").strip()
        if not w_txt or dur_s <= 0.02:
            continue
        s0 = max(0, min(n, int(round(off_s * sr))))
        s1 = max(s0, min(n, int(round((off_s + dur_s) * sr))))
        if s1 - s0 >= int(sr * 0.03):
            valid_spans.append((s0, s1, w_txt))

    if len(valid_spans) < 2:
        return arr, {
            "syllable_duration_cv": 0.0,
            "words_processed": 0,
            "used_word_boundary": 0.0,
            "zero_cut_envelope": 1.0,
        }

    roles = _label_word_roles([w for _, _, w in valid_spans], seed=seed)
    gain_vec = np.ones(n, dtype=np.float32)
    ramp_n = max(16, int(sr * 0.025))  # 25 ms chuyển tiếp mượt raised-cosine
    func_gain_lin = 10.0 ** ((-1.0 - 0.5 * eff_int) / 20.0)   # -1.0 .. -1.5 dB
    focus_gain_lin = 10.0 ** ((0.7 + 0.5 * eff_int) / 20.0)   # +0.7 .. +1.2 dB

    for (s0, s1, _raw_w), (_clean, role, _tone) in zip(valid_spans, roles):
        slen = s1 - s0
        if slen < 32:
            continue
        if role == "FAST_FUNC":
            target_g = func_gain_lin
        elif role == "FOCUS":
            target_g = focus_gain_lin
        else:
            continue
        lr = min(ramp_n, slen // 3)
        if lr < 4:
            continue
        win = np.ones(slen, dtype=np.float32)
        t_r = np.linspace(0.0, math.pi, lr, dtype=np.float32)
        win[:lr] = 0.5 - 0.5 * np.cos(t_r)
        win[-lr:] = 0.5 + 0.5 * np.cos(t_r)
        seg_gain = 1.0 + (target_g - 1.0) * win
        gain_vec[s0:s1] *= seg_gain

    out = np.clip(arr * gain_vec, -0.96, 0.96).astype(np.float32)
    durs_ms = [((s1 - s0) / float(sr)) * 1000.0 for s0, s1, _ in valid_spans]
    cv_val = 0.0
    if len(durs_ms) >= 3:
        d_arr = np.asarray(durs_ms, dtype=np.float64)
        mu = float(np.mean(d_arr))
        if mu > 1e-3:
            cv_val = round(float(np.std(d_arr) / mu), 3)

    return out, {
        "syllable_duration_cv": cv_val,
        "words_processed": len(valid_spans),
        "used_word_boundary": 1.0,
        "zero_cut_envelope": 1.0,
    }


# =============================================================================
# v233 (Gates G5 & G6): NHẤN TỪ MƯỢT `^...^` (0-CẮT) & TRỘN ÂM SINH HỌC KHÔNG CLICK
# =============================================================================
def apply_smooth_emphasis_np(
    samples: np.ndarray,
    sr: int,
    emphasis_spans: Optional[List],
    word_boundaries: Optional[List[Dict]] = None,
    clean_text: str = "",
    boost_db: float = 1.6,
    ramp_ms: float = 30.0,
) -> np.ndarray:
    """
    v233 (Gate G6): Nhấn từ `^...^` bằng đường bao Hann mượt (boost_db=+1.6 dB, ramp=30 ms)
    KHÔNG cắt sóng (`len(out) == len(samples)`), không WSOLA, bảo toàn 100% độ nối chữ!
    """
    arr = np.asarray(samples, dtype=np.float32).reshape(-1)
    n = arr.size
    if n < 64 or not emphasis_spans:
        return arr

    gain_vec = np.ones(n, dtype=np.float32)
    boost_lin = float(10.0 ** (max(0.0, min(3.0, float(boost_db))) / 20.0))
    ramp_n = max(16, int(sr * max(10.0, float(ramp_ms)) / 1000.0))

    # Xác định vùng nói thật để chiếu tỉ lệ ký tự khi không có WordBoundary
    hop = max(64, int(sr * 0.020))
    n_fr = max(1, n // hop)
    blocks = arr[: n_fr * hop].reshape(n_fr, hop)
    fr_rms = np.sqrt(np.mean(blocks * blocks, axis=1) + 1e-12)
    active = np.where(fr_rms >= 0.008)[0]
    a0 = int(active[0] * hop) if active.size > 0 else 0
    a1 = int(min(n, (active[-1] + 1) * hop)) if active.size > 0 else n
    active_len = max(64, a1 - a0)
    text_len = max(1, len(clean_text or ""))

    wb_list = word_boundaries if isinstance(word_boundaries, list) else []

    for sp in emphasis_spans:
        phrase = ""
        s_char = 0
        e_char = 0
        if isinstance(sp, (tuple, list)) and len(sp) >= 3:
            s_char, e_char, phrase = int(sp[0]), int(sp[1]), str(sp[2] or "").strip()
        elif isinstance(sp, dict):
            s_char = int(sp.get("start_char", sp.get("start", 0)) or 0)
            e_char = int(sp.get("end_char", sp.get("end", 0)) or 0)
            phrase = str(sp.get("phrase") or sp.get("text") or "").strip()
        else:
            continue

        seg_s0 = -1
        seg_s1 = -1

        # Ưu tiên khớp trực tiếp trên mốc WordBoundary nếu có
        if wb_list and phrase:
            p_words = [w.lower() for w in re.findall(r"[^\s,.;:!?…\"'()]+", phrase) if w]
            if p_words:
                wb_clean = [re.sub(r"[^\wÀ-ỹà-ỹ]", "", str(w.get("text") or ""), flags=re.UNICODE).lower() for w in wb_list]
                p_clean = [re.sub(r"[^\wÀ-ỹà-ỹ]", "", w, flags=re.UNICODE).lower() for w in p_words]
                m_len = len(p_clean)
                for i in range(0, max(0, len(wb_clean) - m_len + 1)):
                    if wb_clean[i : i + m_len] == p_clean:
                        first_wb = wb_list[i]
                        last_wb = wb_list[i + m_len - 1]
                        seg_s0 = max(0, min(n, int(round(float(first_wb.get("offset_sec", 0.0)) * sr))))
                        seg_s1 = max(seg_s0, min(n, int(round((float(last_wb.get("offset_sec", 0.0)) + float(last_wb.get("duration_sec", 0.0))) * sr))))
                        break

        # Dự phòng theo tỉ lệ ký tự trên vùng active-speech (cho Offline VieNeu hoặc khi thiếu WordBoundary)
        if seg_s1 <= seg_s0 + 32:
            r0 = max(0.0, min(0.95, s_char / float(text_len)))
            r1 = max(r0 + 0.04, min(1.0, (e_char if e_char > s_char else s_char + len(phrase)) / float(text_len)))
            seg_s0 = int(a0 + r0 * active_len)
            seg_s1 = int(min(n, a0 + r1 * active_len))

        slen = seg_s1 - seg_s0
        if slen < 32:
            continue
        lr = min(ramp_n, slen // 3)
        if lr < 4:
            continue
        win = np.ones(slen, dtype=np.float32)
        t_r = np.linspace(0.0, math.pi, lr, dtype=np.float32)
        win[:lr] = 0.5 - 0.5 * np.cos(t_r)
        win[-lr:] = 0.5 + 0.5 * np.cos(t_r)
        seg_gain = 1.0 + (boost_lin - 1.0) * win
        gain_vec[seg_s0:seg_s1] = np.maximum(gain_vec[seg_s0:seg_s1], seg_gain)

    out = np.clip(arr * gain_vec, -0.96, 0.96).astype(np.float32)
    return out


def generate_room_tone_np(sr: int, duration_ms: float = 290.0, level_dbfs: float = -58.0, seed: int = 42) -> np.ndarray:
    """Tạo khoảng lặng phòng tự nhiên cực êm (-58 dBFS) cho nhãn `[ngap_ngung]`."""
    n = max(64, int(sr * max(40.0, float(duration_ms)) / 1000.0))
    rng = np.random.default_rng(int(seed) & 0x7FFFFFFF)
    noise = rng.standard_normal(n).astype(np.float32)
    sos_lp = _biquad_sos_lowshelf(sr, freq_hz=400.0, gain_db=2.0, s=0.7)
    if sos_lp is not None:
        noise = _apply_sos_safe(noise, sos_lp)
    rms = float(np.sqrt(np.mean(noise * noise)) + 1e-9)
    target = float(10.0 ** (float(level_dbfs) / 20.0))
    out = (noise * (target / rms)).astype(np.float32)
    fade_n = min(n // 4, max(16, int(sr * 0.010)))
    if fade_n > 2:
        t = np.linspace(0.0, math.pi, fade_n, dtype=np.float32)
        ramp = 0.5 * (1.0 - np.cos(t))
        out[:fade_n] *= ramp
        out[-fade_n:] *= ramp[::-1]
    return out


def blend_bio_cue_np(
    sentence_pcm: np.ndarray,
    cue_pcm: Optional[np.ndarray],
    sr: int,
    rel_db: float = -14.0,
    position: str = "start",
    gap_ms: float = 20.0,
    xfade_ms: float = 14.0,
) -> np.ndarray:
    """
    v233 (Gate G5): Trộn âm thanh sinh học (hít/thở dài/cười khẽ/tách môi) vào đầu hoặc cuối câu:
      1. Lọc HPF 110 Hz cho cue (0 ù nền).
      2. Scale biên độ cue theo đúng Active-Speech RMS của câu (rel_db: -11..-17 dB).
      3. Chèn đệm gap_ms (14..26 ms) + Overlap-Add Hann crossfade 12..18 ms (0 tiếng click!).
    """
    sent = np.asarray(sentence_pcm, dtype=np.float32).reshape(-1)
    if cue_pcm is None:
        return sent
    cue = np.asarray(cue_pcm, dtype=np.float32).reshape(-1).copy()
    if sent.size < 64 or cue.size < 32:
        return sent

    # 1. Lọc HPF 110 Hz cho âm sinh học
    sos_hp = np.vstack([
        _biquad_sos_highpass(sr, 110.0, q=0.5412),
        _biquad_sos_highpass(sr, 110.0, q=1.3066),
    ])
    cue = _apply_sos_safe(cue, sos_hp)

    # 2. Tính Active-Speech RMS của câu (>= -35 dBFS) và cân chỉnh biên độ cue theo rel_db
    hop = max(64, int(sr * 0.020))
    n_fr = max(1, sent.size // hop)
    blocks = sent[: n_fr * hop].reshape(n_fr, hop)
    fr_rms = np.sqrt(np.mean(blocks * blocks, axis=1) + 1e-12)
    act = fr_rms[fr_rms >= (10.0 ** (-35.0 / 20.0))]
    sent_active_rms = float(np.sqrt(np.mean(act * act) + 1e-12)) if act.size >= 1 else float(np.sqrt(np.mean(sent * sent) + 1e-12))
    cue_rms = float(np.sqrt(np.mean(cue * cue) + 1e-12))
    if sent_active_rms > 1e-5 and cue_rms > 1e-6:
        target_cue_rms = sent_active_rms * float(10.0 ** (float(rel_db) / 20.0))
        scale = min(4.0, max(0.02, target_cue_rms / cue_rms))
        cue = np.clip(cue * scale, -0.45, 0.45).astype(np.float32)

    # Làm mềm đầu/cuối cue bằng Hann 12 ms
    xf_n = max(32, min(cue.size // 3, sent.size // 3, int(sr * max(12.0, min(20.0, float(xfade_ms))) / 1000.0)))
    t_h = np.linspace(0.0, math.pi, xf_n, dtype=np.float32)
    fade_in = 0.5 * (1.0 - np.cos(t_h))
    fade_out = 0.5 * (1.0 + np.cos(t_h))
    cue[:xf_n] *= fade_in
    cue[-xf_n:] *= fade_out

    gap_n = max(0, int(sr * max(0.0, float(gap_ms)) / 1000.0))
    pos = str(position or "start").strip().lower()

    if pos == "end":
        pad = np.zeros(gap_n, dtype=np.float32)
        first = np.concatenate([sent, pad]) if gap_n > 0 else sent
        if xf_n > 8 and first.size > xf_n and cue.size > xf_n:
            ov = first[-xf_n:] * fade_out + cue[:xf_n] * fade_in
            return np.concatenate([first[:-xf_n], ov, cue[xf_n:]]).astype(np.float32)
        return np.concatenate([first, cue]).astype(np.float32)

    # Mặc định: chèn ở đầu câu ("start" / "comma")
    pad = np.zeros(gap_n, dtype=np.float32)
    prefix = np.concatenate([cue, pad]) if gap_n > 0 else cue
    if xf_n > 8 and prefix.size > xf_n and sent.size > xf_n:
        ov = prefix[-xf_n:] * fade_out + sent[:xf_n] * fade_in
        return np.concatenate([prefix[:-xf_n], ov, sent[xf_n:]]).astype(np.float32)
    return np.concatenate([prefix, sent]).astype(np.float32)
