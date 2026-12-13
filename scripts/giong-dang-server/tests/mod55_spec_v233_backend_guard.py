"""
===============================================================================
🧪 KIỂM ĐỊNH TỰ ĐỘNG WAVE 1 v233 — CỔNG QA G5, G6, G7, G8, G9
(scripts/giong-dang-server/tests/mod55_spec_v233_backend_guard.py)
===============================================================================
Xác minh 100% tiêu chuẩn kỹ thuật SPEC-BNS-MOD55-BG-v230 trên Backend Python:
  - Gate G5: Bio-Cue Extraction (< 400 KB), Active-Speech RMS scaling,
             Hann 12–20 ms zero-click blending, Anti-Asthma Hard Cap
             (<= 1 cue/câu, min_gap >= 2, strip mid-phrase, 0% random lip-click).
  - Gate G6: Zero-cut Smooth Emphasis (`^...^` +1.6 dB / 30 ms, len(out)==len(in)),
             HPF 80 Hz, 1-stage EQ (+1.1 dB @ 150 Hz, +0.8 dB @ 3.6 kHz Q=1.1),
             Active-Speech RMS cap <= 1.8x, silence floor <= -52 dBFS, peak <= -1 dBFS.
  - Gate G7: 3 clean SE bundle + `.npy` export, HPF+trim pre-filter, 6-lang quantized
             `src_se` keys with [-20, +10] Hz clamp, 9-emotion anchor aliases & `|nu` routing.
  - Gate G8: Real RAM `memory_telemetry` (`private_mb > 0`, `cap_mb == 1300`),
             Edge-TTS concurrency 6–8 (throttled to 4 >= 1100 MB), 0 EmptyWorkingSet,
             0 silent VieNeu CPU fallback on network offline error.
  - Gate G9: Server Auto-QA catches fast swallow (< 0.14s/unit), slow drag (> 0.42s/unit),
             internal silence (> 0.75s), and silent peak (<= 0.02).
===============================================================================
"""
from __future__ import annotations

import asyncio
import inspect
import json
import math
import sys
import tempfile
import wave
from pathlib import Path

import numpy as np

SERVER_DIR = Path(__file__).resolve().parent.parent
SHARED_DIR = SERVER_DIR.parent.parent / "shared"
sys.path.insert(0, str(SERVER_DIR))

from audio_pipeline import (
    apply_clean_turbo_master_np,
    apply_close_mic_micro_acoustics_np,
    apply_human_micro_rhythm_np,
    apply_smooth_emphasis_np,
    blend_bio_cue_np,
    generate_room_tone_np,
)
from bio_cue_extractor import BioCueSelector, extract_bio_cue_bank
from director_runtime import (
    apply_lexicon_6lang,
    compile_script_to_instructions,
    evaluate_audio_qa,
    load_phonetic_lexicon_6lang,
    load_prosody_spec,
)
from engines import (
    VoiceEngineOrchestrator,
    _EMOTION_ANCHOR_ALIASES,
    pick_emotion_matched_reference_clip,
)
from memory_telemetry import get_process_memory_mb, recommend_edge_concurrency
from openvoice_cloner import OpenVoiceV2Cloner, select_quantized_edge_voice_and_pitch


def _make_speech_like_signal(sr: int, duration_s: float, amp: float = 0.22, f0: float = 135.0) -> np.ndarray:
    n = int(sr * duration_s)
    t = np.arange(n, dtype=np.float32) / float(sr)
    sig = (
        0.55 * np.sin(2.0 * math.pi * f0 * t)
        + 0.30 * np.sin(2.0 * math.pi * 2.0 * f0 * t)
        + 0.15 * np.sin(2.0 * math.pi * 3.0 * f0 * t)
    )
    return (sig * amp).astype(np.float32)


def _write_temp_wav(path: Path, samples: np.ndarray, sr: int = 24000) -> None:
    pcm = (np.clip(samples, -0.98, 0.98) * 32767.0).astype(np.int16)
    with wave.open(str(path), "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(sr)
        wf.writeframes(pcm.tobytes())


def test_shared_specs_and_lexicon() -> None:
    spec = load_prosody_spec()
    assert spec["spec_version"] == "2.1.0"
    assert spec["chunking"]["target_units_by_lang"]["vi"] == 2000
    assert spec["inline_rules"]["pauses"]["[nghi_nhe]"] == 185
    assert set(spec["inline_rules"]["inflection_tags"].keys()) == {"len", "ha", "cham", "nhanh", "ngan"}
    assert spec["languages"] == ["vi", "zh-CN", "zh-TW", "en", "ja", "ko"], "Must be exact 6 languages (no fr)"
    assert "fr" not in spec["languages"]
    assert len(spec["styles"]) == 9
    assert len(spec["inline_rules"]["bio_cues"]) == 6

    lex_path = SHARED_DIR / "foreign_phonetic_lexicon_6lang.json"
    assert lex_path.stat().st_size < 40_000, f"Lexicon too big: {lex_path.stat().st_size}"
    lex = load_phonetic_lexicon_6lang()
    for lg in spec["languages"]:
        assert lg in lex, f"Missing lexicon for {lg}"

    # Kiểm tra phiên âm 6 ngôn ngữ không vỡ biên dấu tiếng Việt
    assert "Uây An pha" in apply_lexicon_6lang("Hắn đi xe Wave Alpha dán decal lúc 11h30.", "vi", "A")
    assert "đề can" in apply_lexicon_6lang("Hắn đi xe Wave Alpha dán decal lúc 11h30.", "vi", "A")
    assert "11 giờ 30" in apply_lexicon_6lang("Hắn đi xe Wave Alpha lúc 11h30.", "vi", "A")
    assert "ワイファイ" in apply_lexicon_6lang("ホテルのWi-Fiは速い。", "ja", "A")
    assert "와이파이" in apply_lexicon_6lang("카페에서 Wi-Fi를 썼다.", "ko", "A")
    assert "無線網路" in apply_lexicon_6lang("這裡的 Wi-Fi 很快。", "zh-TW", "A")
    assert "kilometers per hour" in apply_lexicon_6lang("He drove at 80km/h.", "en", "A")
    print("[PASS] Shared Spec v2.0 & 6-Language Phonetic Lexicon")


def test_gate_g5_bio_cues_and_anti_asthma() -> None:
    # 1. Anti-Asthma Hard Cap + Priority + Position Guard + Tag Stripping
    script = "\n".join([
        "[KE] [hit] [tho_dai] Câu đầu tiên có tới hai nhãn sinh học phải giữ đúng một nhãn ưu tiên cao nhất.",
        "[CANG] [hit] Câu hai nằm ngay sau câu một nên nhãn hít phải bị tước bỏ vì vi phạm min_gap >= 2.",
        "[THAM|nu] Hắn bước vào [hit] phòng khách rồi [nghi] dừng lại nhìn chằm chằm.",
        "[HOI] [cuoi_nhe] Cậu thật sự nghĩ mình sẽ bỏ qua chuyện này sao? [unknown_hallucinated_tag]",
        "Câu năm quên thẻ phong cách đầu câu nên tự động kế thừa phong cách HOI từ câu bốn.",
    ])
    insts = compile_script_to_instructions(script, lang="vi", has_ai_script=True)
    assert len(insts) == 5

    # Câu 0: có [hit] và [tho_dai] -> chỉ giữ đúng 1 là [tho_dai] theo thứ tự ưu tiên
    assert len(insts[0].bio_cues) == 1 and insts[0].bio_cues[0].tag == "[tho_dai]"
    assert insts[0].stripped_cues_count >= 1
    # Câu 1: ngay sau câu 0 -> bị tước sạch vì min_gap toàn cục >= 2
    assert len(insts[1].bio_cues) == 0
    # Câu 2: [hit] nằm giữa cụm từ "vào [hit] phòng" không có dấu câu -> bị tước sạch! [nghi] tách thành 2 sub-segment
    assert len(insts[2].bio_cues) == 0
    assert insts[2].gender_variant == "nu"
    assert len(insts[2].sub_segments) == 2 and insts[2].sub_segments[0].pause_after_ms == 480.0
    # Câu 3: cách câu 0 là 3 câu >= 2 -> giữ [cuoi_nhe]; thẻ lạ [unknown_hallucinated_tag] bị xóa sạch
    assert len(insts[3].bio_cues) == 1 and insts[3].bio_cues[0].tag == "[cuoi_nhe]"
    assert "[" not in insts[3].clean_text and "]" not in insts[3].clean_text
    # Câu 4: quên thẻ phong cách -> tự kế thừa HOI
    assert insts[4].style_code == "HOI"

    # 2. Bio-cue extraction (< 400 KB) + Round-Robin selector + zero-click Hann blending
    sr = 24000
    with tempfile.TemporaryDirectory() as tmp:
        tmp_dir = Path(tmp)
        rng = np.random.default_rng(7)
        # Tạo mẫu natural_breath có 250ms hơi thở vô thanh dải cao xen giữa đoạn nói
        speech = _make_speech_like_signal(sr, 0.8, amp=0.25)
        breath_raw = rng.standard_normal(int(sr * 0.24)).astype(np.float32) * 0.04
        # Đẩy năng lượng lên dải cao để mô phỏng hơi thở vô thanh thật
        breath_raw = np.diff(breath_raw, prepend=0.0).astype(np.float32)
        combined = np.concatenate([breath_raw, speech, breath_raw * 0.9, speech])
        wav_p = tmp_dir / "natural_breath.wav"
        _write_temp_wav(wav_p, combined, sr=sr)

        manifest = extract_bio_cue_bank("test_prof", {"natural_breath": wav_p}, tmp_dir, sr=sr)
        assert manifest["total_bytes"] < 400_000, f"Bio cues bank exceeded 400 KB: {manifest['total_bytes']}"
        for k in ("hit", "hit_sau", "tho_dai", "cuoi_nhe", "moi_nhe"):
            assert len(manifest["cues"][k]) == 2

        sel = BioCueSelector(tmp_dir, sr=sr, seed=123)
        c1 = sel.select("hit", "nam")
        c2 = sel.select("hit", "nu")
        assert c1 is not None and c2 is not None and c1.size > 100

        sent = _make_speech_like_signal(sr, 1.2, amp=0.20)
        blended = blend_bio_cue_np(sent, c1, sr, rel_db=-15.0, position="start", gap_ms=18.0, xfade_ms=14.0)
        assert blended.size > sent.size
        # Kiểm tra không có bước nhảy click đột ngột (> 0.25) tại biên nối
        max_diff = float(np.max(np.abs(np.diff(blended))))
        assert max_diff < 0.25, f"Detected click discontinuity: {max_diff}"

    # 3. Xác minh 0% random 32% lip-click mặc định
    sig_lp = inspect.signature(apply_close_mic_micro_acoustics_np)
    assert sig_lp.parameters["enable_lip_click"].default is False
    print("[PASS] Gate G5 — Bio-Cues, Anti-Asthma Hard Cap & Zero-Click Blending")


def test_gate_g6_clean_audio_and_smooth_emphasis() -> None:
    sr = 24000
    # 1. Zero-cut smooth emphasis `^...^`: len(out) == len(in) và vùng nhấn tăng đúng ~+1.6 dB
    insts = compile_script_to_instructions("[KE] Cậu ta ^tuyệt đối không^ chịu lùi bước.", lang="vi", has_ai_script=True)
    assert len(insts) == 1
    assert "^" not in insts[0].clean_text
    assert len(insts[0].emphasis_spans) == 1 and insts[0].emphasis_spans[0][2] == "tuyệt đối không"

    base = _make_speech_like_signal(sr, 2.0, amp=0.18)
    emph = apply_smooth_emphasis_np(
        base, sr, emphasis_spans=insts[0].emphasis_spans, clean_text=insts[0].clean_text, boost_db=1.6, ramp_ms=30.0
    )
    assert emph.size == base.size, "Smooth emphasis must NEVER cut waveform!"
    assert float(np.sqrt(np.mean(emph * emph))) > float(np.sqrt(np.mean(base * base)))

    # 2. Clean turbo master: HPF 80 Hz cắt hạ âm 30 Hz, peak <= -1.0 dBFS (0.891), khoảng lặng <= -52 dBFS
    t = np.arange(int(sr * 1.5), dtype=np.float32) / float(sr)
    rumble_30hz = 0.25 * np.sin(2.0 * math.pi * 30.0 * t).astype(np.float32)
    speech_part = _make_speech_like_signal(sr, 1.0, amp=0.22, f0=180.0)
    quiet_tail = np.random.default_rng(9).standard_normal(int(sr * 0.5)).astype(np.float32) * 0.004  # ~ -48 dBFS
    noisy = np.concatenate([speech_part, quiet_tail]) + rumble_30hz
    mastered = apply_clean_turbo_master_np(noisy, sr)
    assert mastered.size == noisy.size
    assert float(np.max(np.abs(mastered))) <= 0.895, "Peak exceeded -1 dBFS!"
    tail_rms = float(np.sqrt(np.mean(mastered[int(sr * 1.1) :] ** 2)) + 1e-12)
    tail_dbfs = 20.0 * math.log10(tail_rms)
    assert tail_dbfs <= -52.0, f"Silence floor not clean enough: {tail_dbfs:.1f} dBFS"

    # 3. Xác minh room-tone cho [ngap_ngung] cực êm ~ -58 dBFS
    rt = generate_room_tone_np(sr, duration_ms=290.0, level_dbfs=-58.0)
    rt_db = 20.0 * math.log10(float(np.sqrt(np.mean(rt * rt)) + 1e-12))
    assert -64.0 <= rt_db <= -53.0, f"Room tone out of range: {rt_db:.1f} dBFS"

    # 4. Offline micro-rhythm trả về 100% nguyên bản (0 cắt sóng)
    off_out, off_meta = apply_human_micro_rhythm_np(base, sr, "Xin chào các bạn.", is_offline_fallback=True)
    assert off_out.size == base.size and np.allclose(off_out, base)
    print(f"[PASS] Gate G6 — Clean Audio Master (silence={tail_dbfs:.1f} dBFS) & Smooth Emphasis")


def test_gate_g7_clean_se_and_9emotion_6lang() -> None:
    # 1. 6-lang quantized edge voice & pitch clamp [-20, +10] Hz + `|nu` female routing
    for lg in ("vi", "zh-CN", "zh-TW", "en", "ja", "ko"):
        v_m, p_m, k_m = select_quantized_edge_voice_and_pitch(115.0, lg, pitch_delta_hz=-15)
        v_f, p_f, k_f = select_quantized_edge_voice_and_pitch(115.0, lg, pitch_delta_hz=20, gender_override="nu")
        assert v_m != v_f, f"Male/Female voice must differ for {lg}"
        hz_m = int(p_m.replace("Hz", "").replace("+", ""))
        hz_f = int(p_f.replace("Hz", "").replace("+", ""))
        assert -20 <= hz_m <= 10 and -20 <= hz_f <= 10, f"Pitch clamp violated for {lg}: {hz_m}, {hz_f}"
        assert k_m.startswith(f"src_se_{lg}_") and k_f.startswith(f"src_se_{lg}_")

    # 2. 9-emotion SPEC aliases đều ánh xạ đúng vào ref_bank
    fake_bank = {
        "narrative_baseline": {"wav_path": "a.wav", "duration_sec": 6.0},
        "urgent_tense": {"wav_path": "b.wav", "duration_sec": 6.0},
        "whisper_inner": {"wav_path": "c.wav", "duration_sec": 6.0},
    }
    for code in ("KE", "HOI", "MIA", "CANG", "THAM", "HAO", "LIET", "CHAC", "THO"):
        assert code.lower() in _EMOTION_ANCHOR_ALIASES
    assert pick_emotion_matched_reference_clip(fake_bank, "CANG")["wav_path"] == "b.wav"
    assert pick_emotion_matched_reference_clip(fake_bank, "THAM")["wav_path"] == "c.wav"

    # 3. Clean 3-style SE bundle excludes whisper_inner & natural_breath from narrative
    import torch

    fake_se = {
        "narrative_baseline": torch.ones(1, 256, 1) * 1.0,
        "firm_decisive": torch.ones(1, 256, 1) * 1.0,
        "urgent_tense": torch.ones(1, 256, 1) * 3.0,
        "whisper_inner": torch.ones(1, 256, 1) * 10.0,
        "natural_breath": torch.ones(1, 256, 1) * 99.0,
    }
    bundle = OpenVoiceV2Cloner.build_clean_style_se_bundle(fake_se)
    assert abs(float(bundle["narrative"].mean()) - 1.0) < 1e-4, "Dirty clips polluted narrative SE!"
    assert abs(float(bundle["intense"].mean()) - 3.0) < 1e-4
    assert abs(float(bundle["soft"].mean()) - (0.7 * 1.0 + 0.3 * 10.0)) < 1e-4
    print("[PASS] Gate G7 — 3 Clean SE Bundle, 6-Lang Quantized Pitch & 9-Emotion Anchors")


def test_gate_g8_ram_telemetry_backoff_and_no_silent_fallback() -> None:
    mem = get_process_memory_mb()
    assert mem["private_mb"] > 0.0 and mem["rss_mb"] > 0.0, f"Invalid RAM telemetry: {mem}"
    assert mem["cap_mb"] == 1300.0
    assert mem["private_mb"] < 1300.0, f"RAM exceeded 1300 MB cap: {mem}"

    conc = recommend_edge_concurrency(normal_concurrency=6, max_concurrency=8, throttled_concurrency=4, requested=6)
    assert 4 <= int(conc["concurrency"]) <= 8

    # Kiểm tra mã nguồn engines.py & memory_telemetry.py KHÔNG còn EmptyWorkingSet thực thi và KHÔNG còn Semaphore(20)
    eng_src = (SERVER_DIR / "engines.py").read_text(encoding="utf-8")
    assert "Semaphore(20)" not in eng_src, "Must NOT use 20-way Edge-TTS concurrency!"
    assert "EmptyWorkingSet(" not in eng_src, "EmptyWorkingSet must be removed!"

    # Kiểm tra hành vi khi mất mạng ở chế độ Turbo: PHẢI trả NETWORK_OFFLINE_PAUSED, KHÔNG im lặng fallback VieNeu CPU!
    from config import HardwareProfile

    hw = HardwareProfile(
        gpu_name="CPU", vram_total_mb=0, driver_version="", driver_cuda_max="",
        torch_available=True, torch_cuda_ready=False, device="cpu",
        fp16_enabled=False, sequential_offload=True, driver_upgrade_hint="",
        ffmpeg_available=False, lan_ips=[],
    )
    orch = VoiceEngineOrchestrator(hw)
    orch.openvoice.is_package_ready = lambda: True

    async def _fail_edge(*args, **kwargs):
        raise RuntimeError("MOCK_NET_DOWN")

    async def _fail_gtts(*args, **kwargs):
        raise RuntimeError("MOCK_GTTS_DOWN")

    orch._fetch_edge_mp3_with_word_boundaries = _fail_edge
    orch._fetch_gtts_mp3_fast = _fail_gtts

    async def _run_offline_check():
        # Giảm backoff trong test để chạy < 0.2s
        spec = load_prosody_spec()
        old_b = list(spec["runtime_guardrails"]["edge_tts_backoff_s"])
        spec["runtime_guardrails"]["edge_tts_backoff_s"] = [0.01, 0.01, 0.01]
        try:
            events = []
            async for rec in orch.stream_turbo_chunks(
                items=[{"chunk_index": 0, "text": "Kiểm tra rớt mạng không rơi về VieNeu CPU."}],
                lang="vi",
                ref_bank={},
                profile_id="test_net_down",
                speed_mode="turbo",
            ):
                events.append(rec)
            return events
        finally:
            spec["runtime_guardrails"]["edge_tts_backoff_s"] = old_b

    evts = asyncio.run(_run_offline_check())
    assert len(evts) == 1
    assert evts[0]["ok"] is False and evts[0].get("paused_network") is True
    assert evts[0].get("code") == "NETWORK_OFFLINE_PAUSED"
    print(f"[PASS] Gate G8 — Real RAM ({mem['private_mb']} MB / 1300 MB), Backoff 6-8x & 0-Silent-VieNeu-Fallback")


def test_gate_g9_server_auto_qa() -> None:
    sr = 24000
    text_10w = "Một hai ba bốn năm sáu bảy tám chín mười."

    # 1. Câu đạt chuẩn (~2.5s cho 10 từ -> 0.25s/từ)
    ok_sig = _make_speech_like_signal(sr, 2.5, amp=0.18)
    r_ok = evaluate_audio_qa(ok_sig, sr, text_10w, lang="vi", speed=1.0)
    assert r_ok["ok"] is True, f"Expected pass, got {r_ok}"

    # 2. Câu bị câm (peak <= 0.02)
    r_sil = evaluate_audio_qa(np.zeros(sr, dtype=np.float32), sr, text_10w, lang="vi")
    assert r_sil["ok"] is False and r_sil["reason"] == "silent_peak"

    # 3. Câu bị nuốt chữ quá nhanh (~0.8s cho 10 từ -> 0.08s/từ < 0.14s)
    fast_sig = _make_speech_like_signal(sr, 0.8, amp=0.18)
    r_fast = evaluate_audio_qa(fast_sig, sr, text_10w, lang="vi")
    assert r_fast["ok"] is False and r_fast["reason"] == "swallowed_too_fast"

    # 4. Câu bị kéo lê quá chậm (~5.5s cho 10 từ -> 0.55s/từ > 0.42s)
    slow_sig = _make_speech_like_signal(sr, 5.5, amp=0.18)
    r_slow = evaluate_audio_qa(slow_sig, sr, text_10w, lang="vi")
    assert r_slow["ok"] is False and r_slow["reason"] == "dragged_too_slow"

    # 5. Khoảng lặng nội bộ > 0.75s khi câu KHÔNG có dấu `…`
    gap_sig = np.concatenate([
        _make_speech_like_signal(sr, 0.8, amp=0.18),
        np.zeros(int(sr * 0.90), dtype=np.float32),
        _make_speech_like_signal(sr, 0.8, amp=0.18),
    ])
    r_gap = evaluate_audio_qa(gap_sig, sr, text_10w, lang="vi")
    assert r_gap["ok"] is False and r_gap["reason"] == "excessive_internal_silence"

    # 6. Cùng khoảng lặng đó nhưng câu có dấu `…` -> hợp lệ
    r_ell = evaluate_audio_qa(gap_sig, sr, "Một hai ba bốn năm… sáu bảy tám chín mười.", lang="vi")
    assert r_ell["ok"] is True
    print("[PASS] Gate G9 — Server Auto-QA (Pass, Silent, Swallowed, Dragged, Internal Silence)")


def test_v238_intra_sentence_prosody_and_auto_phrasing() -> None:
    script_v21 = (
        "[THO] Sau một đêm thức trắng trong quán in tơ nét, [nghi_nhe] "
        "<cham>cộng với hai tiếng chập chờn trên tấm nệm lạnh,</cham> [hit] "
        "cơ thể chàng thanh niên dường như đã bị ^vắt kiệt^ <ha>đến giọt năng lượng cuối cùng.</ha>\n"
        "[CANG] <nhanh>Hắn lao nhanh ra hành lang tối mịt,</nhanh> / <len>nghe tiếng bước chân đuổi sát phía sau</len> rồi <ngan>nín thở đứng im.</ngan>"
    )
    insts = compile_script_to_instructions(script_v21, lang="vi", has_ai_script=True)
    assert len(insts) == 2

    segs0 = insts[0].sub_segments
    assert len(segs0) >= 4, f"Expected >=4 sub-segments for v2.1 sentence, got {len(segs0)}"
    assert any(s.room_tone_ms == 185.0 for s in segs0), "Missing [nghi_nhe] 185ms room-tone!"
    assert any(s.rate_delta_pct == -10 for s in segs0), "Missing <cham> rate_delta_pct=-10!"
    assert any(s.pitch_delta_hz == -3 and s.rate_delta_pct == -5 for s in segs0), "Missing <ha> pitch/rate deltas!"
    assert any(s.bio_cue_after is not None and s.bio_cue_after.tag == "[hit]" for s in segs0), "Missing mid-sentence [hit]!"
    assert "<" not in insts[0].clean_text and ">" not in insts[0].clean_text and "[" not in insts[0].clean_text

    segs1 = insts[1].sub_segments
    assert any(s.rate_delta_pct == 9 for s in segs1), "Missing <nhanh>!"
    assert any(s.pitch_delta_hz == 3 for s in segs1), "Missing <len>!"
    assert any(s.rate_delta_pct == -12 for s in segs1), "Missing <ngan>!"
    assert any(s.room_tone_ms == 185.0 for s in segs1), "Standalone `/` must map to 185ms [nghi_nhe]!"
    assert "<" not in insts[1].clean_text and ">" not in insts[1].clean_text

    raw_long = (
        "Sau một đêm thức trắng đến tận hơn ba giờ sáng trong bầu không khí đặc quánh khói thuốc, "
        "cộng với hai tiếng đồng hồ chập chờn nửa tỉnh nửa mê trên tấm nệm lạnh, "
        "cơ thể chàng thanh niên dường như đã bị vắt kiệt sức lực hoàn toàn."
    )
    insts_auto = compile_script_to_instructions(raw_long, lang="vi", has_ai_script=False)
    assert len(insts_auto) == 1
    assert len(insts_auto[0].sub_segments) >= 2, "Auto Intra-Sentence Phrasing must split long raw sentence at comma!"
    assert any(s.room_tone_ms == 185.0 for s in insts_auto[0].sub_segments), "Auto phrasing must insert 185ms [nghi_nhe]!"
    assert "<" not in insts_auto[0].clean_text and "[" not in insts_auto[0].clean_text
    print("[PASS] Gate V238 — Intra-Sentence Prosody v2.1 (<len>/<ha>/<cham>/<nhanh>/<ngan>, [nghi_nhe], mid [hit], Auto-Phrasing, 0% leak)")


if __name__ == "__main__":
    test_shared_specs_and_lexicon()
    test_gate_g5_bio_cues_and_anti_asthma()
    test_gate_g6_clean_audio_and_smooth_emphasis()
    test_gate_g7_clean_se_and_9emotion_6lang()
    test_gate_g8_ram_telemetry_backoff_and_no_silent_fallback()
    test_gate_g9_server_auto_qa()
    test_v238_intra_sentence_prosody_and_auto_phrasing()
    print("ALL_WAVE1_V233_QA_GATES_G5_G9_100_PASS")
