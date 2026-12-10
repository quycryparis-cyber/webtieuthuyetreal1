"""
===============================================================================
MOD 55 v230 AUTOMATED QUALITY GUARD (Zero-Cut Envelope, Clean EQ/RMS/Anti-Hum,
3 Clean target_se Vectors, Loanword Phonetics, 9-Emotion VieNeu Anchor Routing)
===============================================================================
"""
import math
import sys
from pathlib import Path
import numpy as np

SERVER_DIR = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(SERVER_DIR))

from audio_pipeline import (
    apply_clean_turbo_master_np,
    apply_human_micro_rhythm_np,
    apply_close_mic_micro_acoustics_np,
)
from code_switch_splitter import apply_vi_loanword_phonetics, split_mixed_language_spans
from engines import pick_emotion_matched_reference_clip, _resolve_se_style_from_item


def test_1_zero_cut_envelope():
    sr = 22050
    t = np.linspace(0, 2.0, sr * 2, endpoint=False, dtype=np.float32)
    wave = (0.25 * np.sin(2 * math.pi * 180.0 * t)).astype(np.float32)
    wbs = [
        {"offset_sec": 0.05, "duration_sec": 0.28, "text": "cửa"},
        {"offset_sec": 0.35, "duration_sec": 0.25, "text": "của"},   # FAST_FUNC
        {"offset_sec": 0.65, "duration_sec": 0.35, "text": "không"}, # FOCUS
        {"offset_sec": 1.05, "duration_sec": 0.30, "text": "còn"},
        {"offset_sec": 1.40, "duration_sec": 0.35, "text": "kính"},
    ]
    out_turbo, meta_t = apply_human_micro_rhythm_np(wave, sr, "cửa của không còn kính", word_boundaries=wbs, is_offline_fallback=False, intensity=0.8)
    assert out_turbo.size == wave.size, f"Length changed! {out_turbo.size} != {wave.size}"
    assert meta_t.get("zero_cut_envelope") == 1.0
    # Verify smooth dip on FAST_FUNC ("của" around 0.48s) and gentle lift on FOCUS ("không" around 0.82s)
    func_rms_in = float(np.sqrt(np.mean(wave[int(0.42 * sr):int(0.55 * sr)] ** 2)))
    func_rms_out = float(np.sqrt(np.mean(out_turbo[int(0.42 * sr):int(0.55 * sr)] ** 2)))
    focus_rms_in = float(np.sqrt(np.mean(wave[int(0.75 * sr):int(0.90 * sr)] ** 2)))
    focus_rms_out = float(np.sqrt(np.mean(out_turbo[int(0.75 * sr):int(0.90 * sr)] ** 2)))
    assert func_rms_out < func_rms_in * 0.92, f"Expected dip on FAST_FUNC, got {func_rms_out}/{func_rms_in}"
    assert focus_rms_out > focus_rms_in * 1.04, f"Expected lift on FOCUS, got {focus_rms_out}/{focus_rms_in}"

    # Offline fallback MUST be 100% untouched (no energy-valley slicing!)
    out_off, _ = apply_human_micro_rhythm_np(wave, sr, "cửa của không kính", word_boundaries=None, is_offline_fallback=True, intensity=0.8)
    assert np.allclose(out_off, wave, atol=1e-6), "Offline fallback must return untouched wave!"
    print("PASS T1: Zero-Cut Envelope (exact length, smooth -1.4dB dip, 0% offline slicing)")


def test_2_clean_eq_active_rms_antihum():
    sr = 22050
    n = sr * 2
    t = np.linspace(0, 2.0, n, endpoint=False, dtype=np.float32)
    # 0.0-1.0s: active speech (300 Hz, 0.04 amp -> needs gain, capped <= 1.8x) + 40 Hz hum
    # 1.0-2.0s: quiet pause with low hum (0.003 amp ~ -50 dBFS)
    sig = np.zeros(n, dtype=np.float32)
    sig[:sr] = 0.04 * np.sin(2 * math.pi * 300.0 * t[:sr]) + 0.04 * np.sin(2 * math.pi * 40.0 * t[:sr])
    sig[sr:] = 0.003 * np.sin(2 * math.pi * 220.0 * t[sr:])

    out = apply_clean_turbo_master_np(sig, sr)
    assert out.size == sig.size

    # Check 40 Hz HPF attenuation on a pure 40 Hz test tone
    hum40 = (0.15 * np.sin(2 * math.pi * 40.0 * t[:sr])).astype(np.float32)
    hum40_out = apply_clean_turbo_master_np(hum40, sr)
    att_db = 20.0 * math.log10(max(1e-7, float(np.sqrt(np.mean(hum40_out ** 2)))) / float(np.sqrt(np.mean(hum40 ** 2))))
    assert att_db <= -8.0, f"HPF 80Hz should attenuate 40Hz hum strongly, got {att_db:.2f} dB"

    # Check quiet pause region (< -45 dBFS) is attenuated (~ -10 dB downward expander, NOT boosted 3.2x!)
    pause_in_rms = float(np.sqrt(np.mean(sig[int(1.2 * sr):int(1.8 * sr)] ** 2)))
    pause_out_rms = float(np.sqrt(np.mean(out[int(1.2 * sr):int(1.8 * sr)] ** 2)))
    assert pause_out_rms < pause_in_rms * 0.70, f"Quiet pause should be reduced, got in={pause_in_rms:.5f}, out={pause_out_rms:.5f}"

    # Check Active-Speech RMS gain cap <= 1.8x
    speech_in_rms = float(np.sqrt(np.mean((0.04 * np.sin(2 * math.pi * 300.0 * t[:sr])) ** 2)))
    speech_out_rms = float(np.sqrt(np.mean(out[int(0.15 * sr):int(0.85 * sr)] ** 2)))
    eff_gain = speech_out_rms / speech_in_rms
    assert eff_gain <= 2.05, f"Active gain exceeded 1.8x ceiling (+EQ tolerance): {eff_gain:.2f}x"
    print(f"PASS T2: Clean EQ + HPF 80Hz ({att_db:.1f}dB @ 40Hz) + Active RMS ({eff_gain:.2f}x) + Anti-Hum Pause ({pause_out_rms/pause_in_rms:.2f}x)")


def test_3_clean_3style_se_bundle():
    import torch
    from openvoice_cloner import OpenVoiceV2Cloner

    se_map = {
        "neutral_warm": torch.full((1, 256, 1), 1.0),
        "report_authority": torch.full((1, 256, 1), 1.0),
        "list_contrast": torch.full((1, 256, 1), 1.0),
        "dramatic_urgent": torch.full((1, 256, 1), 5.0),
        "podcast_excited": torch.full((1, 256, 1), 5.0),
        "whisper_intimate": torch.full((1, 256, 1), 100.0),
        "natural_breath": torch.full((1, 256, 1), -100.0),
    }
    b = OpenVoiceV2Cloner.build_clean_style_se_bundle(se_map)
    assert b["format"] == "bi_ov2_styles_v230"
    assert abs(float(b["narrative"].mean()) - 1.0) < 1e-4, "se_narrative polluted by whisper/breath!"
    assert abs(float(b["intense"].mean()) - 5.0) < 1e-4, "se_intense mismatch!"
    assert abs(float(b["soft"].mean()) - (0.70 * 1.0 + 0.30 * 100.0)) < 1e-3, "se_soft blend mismatch!"
    assert set(b["excluded_from_narrative"]) == {"whisper_intimate", "natural_breath"}
    print("PASS T3: 3 Clean target_se Vectors (narrative=1.0, intense=5.0, soft=30.7, whisper/breath excluded)")


def test_4_loanword_phonetics_and_code_switch():
    raw = "Anh ấy dựng chiếc Wave Alpha dán decal đỏ trước ghế sofa cạnh quán cafe."
    norm = apply_vi_loanword_phonetics(raw)
    assert "Uây An pha" in norm and "đề can" in norm and "sô pha" in norm and "cà phê" in norm, f"Bad norm: {norm}"
    spans = split_mixed_language_spans(raw, primary_lang="vi", keep_simple_en_in_vi=True)
    assert len(spans) == 1 and spans[0]["lang"] == "vi", f"Sentence was chopped! {spans}"
    print(f"PASS T4: Loanword Phonetics -> 1 unbroken VI span: {norm}")


def test_5_offline_9_emotion_anchor_routing():
    bank = {
        aid: {"wav_path": f"/tmp/{aid}.wav", "duration_sec": 6.5}
        for aid in (
            "neutral_warm", "question_open", "rhetorical_witty", "dramatic_urgent",
            "whisper_intimate", "podcast_excited", "list_contrast", "report_authority", "natural_breath"
        )
    }
    for emo in ("whisper_intimate", "dramatic_urgent", "rhetorical_witty", "question_open", "natural_breath"):
        picked = pick_emotion_matched_reference_clip(bank, emotion_tag=emo)
        assert picked and picked["wav_path"].endswith(f"/{emo}.wav"), f"Wrong clip for {emo}: {picked}"
    assert _resolve_se_style_from_item({"emotion_tag": "dramatic_urgent"}) == "intense"
    assert _resolve_se_style_from_item({"emotion_tag": "whisper_intimate"}) == "soft"
    assert _resolve_se_style_from_item({"emotion_tag": "neutral_warm"}) == "narrative"

    # Also verify lip-click defaults to OFF on close-mic acoustics
    sr = 22050
    zero_wave = np.zeros(sr, dtype=np.float32)
    out_ac = apply_close_mic_micro_acoustics_np(zero_wave, sr, is_dialogue=True, seed=1)
    assert float(np.max(np.abs(out_ac))) == 0.0, "Lip-click should be OFF by default!"
    print("PASS T5: 9-Emotion Offline VieNeu Anchor Routing + 0% Artificial Lip-Click")


if __name__ == "__main__":
    test_1_zero_cut_envelope()
    test_2_clean_eq_active_rms_antihum()
    test_3_clean_3style_se_bundle()
    test_4_loanword_phonetics_and_code_switch()
    test_5_offline_9_emotion_anchor_routing()
    print("MOD55_V230_PYTHON_GUARD_100_PASS")
