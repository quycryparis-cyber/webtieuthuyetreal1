"""
===============================================================================
🎬 GIỌNG ĐĂNG — BỘ PHÂN TÍCH ĐẠO DIỄN & PHÒNG THỦ CHỐNG HEN SUYỄN (v233)
(scripts/giong-dang-server/director_runtime.py)
===============================================================================
SPEC-BNS-MOD55-BG-v230 · Mục 2.1, 3.1, 3.4, 4.2, 7.1 (Gates G5, G6, G7, G9):
  - Nạp Single Source of Truth `giongdang_prosody_spec.json` v2.0 và
    `foreign_phonetic_lexicon_6lang.json` (6 ngôn ngữ: vi, zh-CN, zh-TW, en, ja, ko).
  - Phân tích thẻ phong cách `[MÃ]`, `[MÃ|nu]`, `[MÃ|nam]` (tự kế thừa phong cách
    câu trước hoặc `[KE]` nếu AI quên nhãn).
  - Bóc `^từ nhấn^` thành `emphasis_spans` và xóa sạch dấu `^` khỏi chữ đọc
    (TUYỆT ĐỐI KHÔNG cắt câu ở `^...^` hay dấu phẩy).
  - Chỉ tách sub-segment tại `[nghi]` (480 ms), `[nghi_dai]` (850 ms), `[ngap_ngung]`
    (290 ms room-tone -58 dBFS).
  - Bộ lọc chống hen suyễn (Anti-Asthma Hard Cap):
      + Tối đa 1 nhãn sinh học / câu (ưu tiên `[tho_dai]/[cuoi_nhe] > [hit_sau] > [hit] > [moi_nhe] > [ngap_ngung]`).
      + Tuân thủ `min_gap_sentences` từng loại VÀ khoảng cách toàn cục >= 2 câu giữa 2 âm sinh học.
      + Tự động tước bỏ nhãn đặt giữa cụm từ không có dấu câu liền trước.
      + Xóa mọi thẻ `[...]` lạ để không bao giờ bị AI đọc thành tiếng!
  - Cung cấp bộ Auto-QA Server (Gate G9) phát hiện câu bị nuốt chữ, kéo lê, im lặng > 0.75s hoặc bị câm.
===============================================================================
"""
from __future__ import annotations

import json
import re
from dataclasses import dataclass, field
from pathlib import Path
from typing import Dict, List, Optional, Tuple

import numpy as np

BASE_DIR = Path(__file__).resolve().parent
SHARED_DIR = BASE_DIR.parent.parent / "shared"

SUPPORTED_LANGS = ("vi", "zh-CN", "zh-TW", "en", "ja", "ko")

_SPEC_CACHE: Optional[Dict] = None
_LEXICON_CACHE: Optional[Dict] = None
_LEXICON_COMPILED: Dict[Tuple[str, str], Dict] = {}


def _resolve_json_file(filename: str) -> Path:
    for candidate in (SHARED_DIR / filename, BASE_DIR / filename):
        if candidate.exists():
            return candidate
    raise FileNotFoundError(f"Không tìm thấy tệp cấu hình bắt buộc: {filename}")


def load_prosody_spec() -> Dict:
    global _SPEC_CACHE
    if _SPEC_CACHE is None:
        path = _resolve_json_file("giongdang_prosody_spec.json")
        _SPEC_CACHE = json.loads(path.read_text(encoding="utf-8"))
    return _SPEC_CACHE


def load_phonetic_lexicon_6lang() -> Dict:
    global _LEXICON_CACHE
    if _LEXICON_CACHE is None:
        path = _resolve_json_file("foreign_phonetic_lexicon_6lang.json")
        _LEXICON_CACHE = json.loads(path.read_text(encoding="utf-8"))
    return _LEXICON_CACHE


def normalize_lang_code(lang: Optional[str]) -> str:
    raw = str(lang or "vi").strip()
    low = raw.lower()
    if low in ("vi", "vi-vn", "vn", "vietnamese"):
        return "vi"
    if low in ("zh-tw", "zh_tw", "zh-hant", "tw", "zh-hk"):
        return "zh-TW"
    if low in ("zh", "zh-cn", "zh_cn", "zh-hans", "cn"):
        return "zh-CN"
    if low.startswith("en"):
        return "en"
    if low.startswith("ja") or low == "jp":
        return "ja"
    if low.startswith("ko") or low == "kr":
        return "ko"
    return "vi"


def _compile_lexicon_for_lang(lang: str, phonetic_mode: str = "A") -> Dict:
    key = (lang, phonetic_mode.upper())
    if key in _LEXICON_COMPILED:
        return _LEXICON_COMPILED[key]

    lex = load_phonetic_lexicon_6lang()
    entry = lex.get(lang) or {}
    mode_b = phonetic_mode.upper() == "B"

    def _build_rules(mapping: Dict[str, str], is_unit: bool = False) -> List[Tuple[re.Pattern, str]]:
        rules: List[Tuple[re.Pattern, str]] = []
        if not isinstance(mapping, dict):
            return rules
        for k in sorted(mapping.keys(), key=lambda x: len(str(x)), reverse=True):
            v = str(mapping[k] or "").strip()
            ks = str(k).strip()
            if not ks or not v:
                continue
            if is_unit:
                # Khớp đơn vị đi sau chữ số (VD: 60km/h, 37°C, 500 ml)
                pat = re.compile(r"(?<=\d)\s*" + re.escape(ks) + r"(?![A-Za-zÀ-ỹđĐ])", re.IGNORECASE)
                rules.append((pat, " " + v))
            else:
                pat = re.compile(r"(?<![A-Za-zÀ-ỹđĐ])" + re.escape(ks) + r"(?![A-Za-zÀ-ỹđĐ])", re.IGNORECASE)
                rules.append((pat, v))
        return rules

    compiled = {
        "phrases": [] if mode_b else _build_rules(entry.get("phrases") or {}),
        "units": _build_rules(entry.get("units") or {}, is_unit=True),
        "abbreviations": _build_rules(entry.get("abbreviations") or {}),
        "words": [] if mode_b else _build_rules(entry.get("words") or {}),
    }
    _LEXICON_COMPILED[key] = compiled
    return compiled


_VI_TIME_RE = re.compile(r"(?<!\d)(\d{1,2})\s*[hH]\s*(\d{2})(?!\d)")
_VI_HOUR_ONLY_RE = re.compile(r"(?<!\d)(\d{1,2})\s*[hH](?![A-Za-zÀ-ỹđĐ\d])")


def apply_lexicon_6lang(text: str, lang: str = "vi", phonetic_mode: str = "A") -> str:
    """Áp dụng bảng phiên âm 6 ngôn ngữ (Mode A: Việt hóa/Bản địa hóa, Mode B: Giữ nguyên từ ngoại, chỉ chuẩn hóa đơn vị/viết tắt)."""
    s = str(text or "")
    if not s.strip():
        return s
    norm_lang = normalize_lang_code(lang)
    compiled = _compile_lexicon_for_lang(norm_lang, phonetic_mode)

    out = s
    if norm_lang == "vi":
        out = _VI_TIME_RE.sub(r"\1 giờ \2", out)
        out = _VI_HOUR_ONLY_RE.sub(r"\1 giờ", out)

    for bucket in ("phrases", "units", "abbreviations", "words"):
        for pat, repl in compiled[bucket]:
            out = pat.sub(repl, out)
    return re.sub(r"\s{2,}", " ", out).strip()


@dataclass
class BioCuePlacement:
    tag: str
    bank_key: str
    position: str  # "start" | "end" | "comma" | "mid_punct"
    rel_db: float
    gap_ms: float
    xfade_ms: float
    duration_ms: float = 0.0


@dataclass
class SubSegmentSpec:
    text: str
    pause_after_ms: float = 0.0
    room_tone_ms: float = 0.0  # Dùng cho [ngap_ngung] / [nghi_nhe] (-58 dBFS)
    emphasis_spans: List[Tuple[int, int, str]] = field(default_factory=list)
    rate_delta_pct: int = 0
    pitch_delta_hz: int = 0
    bio_cue_after: Optional[BioCuePlacement] = None


@dataclass
class VoiceInstruction:
    index: int
    raw_text: str
    clean_text: str
    lang: str
    style_code: str
    gender_variant: str  # "nam" | "nu"
    ref_clip: str
    se_group: str
    edge_rate: str
    pitch_delta_hz: int
    pause_after_ms: int
    emphasis_spans: List[Tuple[int, int, str]] = field(default_factory=list)
    bio_cues: List[BioCuePlacement] = field(default_factory=list)
    sub_segments: List[SubSegmentSpec] = field(default_factory=list)
    stripped_cues_count: int = 0


_STYLE_PREFIX_RE = re.compile(
    r"^\s*\[([A-Za-z_]{2,8})(?:\|(nu|nam|female|male))?\]\s*",
    re.IGNORECASE,
)
_ANY_BRACKET_TAG_RE = re.compile(r"\[([a-zA-Z0-9_|]+)\]")
_EMPHASIS_RE = re.compile(r"\^([^^\n]{1,64})\^")
_PAUSE_SPLIT_RE = re.compile(r"(\[nghi_dai\]|\[nghi_nhe\]|\[nghi\]|\[ngap_ngung\]|\[hit_mid\])", re.IGNORECASE)
_STANDALONE_SLASH_RE = re.compile(r"(?<=\S)\s+/\s+(?=\S)")
_INFLECTION_TAG_RE = re.compile(r"<(len|ha|cham|nhanh|ngan)>(.*?)</\1>", re.IGNORECASE | re.DOTALL)
_STRAY_ANGLE_TAG_RE = re.compile(r"</?(?:len|ha|cham|nhanh|ngan|break|prosody|emphasis|voice|speak)[^>]*>", re.IGNORECASE)
_PUNCT_BEFORE_RE = re.compile(r"[,.;:!?…—–\-)\"”’。，！？、；：]\s*$")


def _strip_all_stray_tags(text: str) -> str:
    """v238: Đảm bảo 0% thẻ `<len>`, `[...]`, `^` bị lọt sang bộ đọc TTS."""
    s = _STRAY_ANGLE_TAG_RE.sub(" ", str(text or ""))
    s = _ANY_BRACKET_TAG_RE.sub(" ", s)
    s = s.replace("^", "")
    return re.sub(r"\s{2,}", " ", s).strip()


def _auto_phrase_long_raw_line(line: str, lang: str = "vi") -> str:
    """
    v238 Auto Intra-Sentence Phrasing:
    Khi văn bản gốc (hoặc các phần chưa biên tập AI trong chế độ partial-AI) có câu dài >= 26 đơn vị
    chứa dấu phẩy/chấm phẩy, tự động chèn `[nghi_nhe]` (185 ms) tại vế giữa cân đối và `<ha>` nhẹ ở vế chốt cuối
    để câu dài nghe có nhịp thở & ngữ điệu tự nhiên thay vì đọc đều 1 mạch!
    """
    s = str(line or "").strip()
    if not s:
        return s
    if _INFLECTION_TAG_RE.search(s) or "[nghi_nhe]" in s.lower() or "[nghi]" in s.lower():
        return s
    total_u = count_speech_units(s, lang)
    if total_u < 26:
        return s

    # Tìm tất cả vị trí dấu `,` hoặc `;` (hoặc `，` / `；` cho CJK) để chọn điểm tách vế gần giữa câu nhất
    comma_positions = [m.end() for m in re.finditer(r"[,;，；](?=\s+\S|[\u4e00-\u9fff\u3040-\u30ff])", s)]
    if not comma_positions:
        return s

    mid_char = len(s) * 0.5
    best_pos = min(comma_positions, key=lambda p: abs(p - mid_char))
    left = s[:best_pos].strip()
    right = s[best_pos:].strip()
    if count_speech_units(left, lang) < 6 or count_speech_units(right, lang) < 6:
        return s

    # Nếu vế phải dài >= 12 đơn vị và có thêm dấu phẩy, hạ giọng nhẹ vế chốt cuối (4..12 đơn vị)
    r_commas = [m.end() for m in re.finditer(r"[,;，；](?=\s+\S|[\u4e00-\u9fff\u3040-\u30ff])", right)]
    if r_commas:
        last_c = r_commas[-1]
        r_head = right[:last_c].strip()
        r_tail = right[last_c:].strip()
        tail_u = count_speech_units(r_tail, lang)
        if 4 <= tail_u <= 14:
            right = f"{r_head} <ha>{r_tail}</ha>"
    return f"{left} [nghi_nhe] {right}"


def _parse_inflection_subsegments(
    clause_text: str,
    inflection_specs: Dict,
    norm_lang: str,
    apply_lexicon: bool,
    phonetic_mode: str,
) -> List[SubSegmentSpec]:
    """Tách 1 vế câu thành chuỗi SubSegmentSpec theo các thẻ nội câu `<len>/<ha>/<cham>/<nhanh>/<ngan>`."""
    raw = str(clause_text or "").strip()
    if not raw:
        return []

    pieces: List[Tuple[str, int, int]] = []
    cursor = 0
    for m in _INFLECTION_TAG_RE.finditer(raw):
        before = raw[cursor:m.start()].strip()
        if before:
            pieces.append((before, 0, 0))
        tag_name = m.group(1).lower()
        inner = m.group(2).strip()
        cfg = inflection_specs.get(tag_name) or {}
        if inner:
            pieces.append((inner, int(cfg.get("rate_delta_pct", 0)), int(cfg.get("pitch_delta_hz", 0))))
        cursor = m.end()
    tail = raw[cursor:].strip()
    if tail:
        pieces.append((tail, 0, 0))

    if not pieces:
        pieces.append((raw, 0, 0))

    out: List[SubSegmentSpec] = []
    for txt, r_delta, p_delta in pieces:
        seg_clean, seg_spans = _extract_emphasis_spans(_STRAY_ANGLE_TAG_RE.sub(" ", txt))
        seg_clean = _strip_all_stray_tags(seg_clean)
        if apply_lexicon and seg_clean:
            seg_clean = apply_lexicon_6lang(seg_clean, norm_lang, phonetic_mode)
        if not seg_clean:
            continue
        # Chống băm nhỏ từ ghép: nếu mảnh < 2 đơn vị nằm liền kề mảnh trước (không có ngắt nghỉ) -> gộp gọn
        if out and count_speech_units(seg_clean, norm_lang) < 2:
            prev = out[-1]
            shift = len(prev.text) + 1
            for s0, s1, ph in seg_spans:
                prev.emphasis_spans.append((shift + s0, shift + s1, ph))
            prev.text = f"{prev.text} {seg_clean}".strip()
            if r_delta != 0 and prev.rate_delta_pct == 0:
                prev.rate_delta_pct = r_delta
            if p_delta != 0 and prev.pitch_delta_hz == 0:
                prev.pitch_delta_hz = p_delta
            continue
        out.append(SubSegmentSpec(
            text=seg_clean,
            pause_after_ms=0.0,
            room_tone_ms=0.0,
            emphasis_spans=seg_spans,
            rate_delta_pct=r_delta,
            pitch_delta_hz=p_delta,
        ))
    return out


def _extract_emphasis_spans(text: str) -> Tuple[str, List[Tuple[int, int, str]]]:
    """Bóc các cụm `^...^` thành danh sách `(start_char, end_char, phrase)` và xóa sạch dấu `^`."""
    spans: List[Tuple[int, int, str]] = []
    out_parts: List[str] = []
    cursor = 0
    clean_len = 0

    for m in _EMPHASIS_RE.finditer(text):
        prefix = text[cursor:m.start()]
        out_parts.append(prefix)
        clean_len += len(prefix)
        phrase = m.group(1).strip()
        if phrase:
            spans.append((clean_len, clean_len + len(phrase), phrase))
            out_parts.append(phrase)
            clean_len += len(phrase)
        cursor = m.end()

    out_parts.append(text[cursor:])
    cleaned = "".join(out_parts).replace("^", "")
    cleaned = re.sub(r"\s{2,}", " ", cleaned).strip()
    return cleaned, spans


def _split_input_units(raw_text: str, has_ai_script: bool) -> List[str]:
    """Tách văn bản đầu vào thành từng đơn vị câu/dòng giữ nguyên mạch văn."""
    text = str(raw_text or "").replace("\r\n", "\n").replace("\r", "\n").strip()
    if not text:
        return []
    lines = [ln.strip() for ln in text.split("\n") if ln.strip()]
    if has_ai_script:
        return lines

    # Nếu văn bản thô không có kịch bản AI, tách nhẹ theo ranh giới câu kết thúc
    sentences: List[str] = []
    sent_re = re.compile(r"(?<=[.!?…。！？])\s+(?=\S)")
    for ln in lines:
        parts = [p.strip() for p in sent_re.split(ln) if p.strip()]
        sentences.extend(parts)
    return sentences


def compile_script_to_instructions(
    raw_text: str,
    lang: str = "vi",
    has_ai_script: bool = False,
    phonetic_mode: str = "A",
    default_style: str = "KE",
) -> List[VoiceInstruction]:
    """
    Biên dịch kịch bản đạo diễn (hoặc văn bản gốc) thành chuỗi `VoiceInstruction`
    đã áp Anti-Asthma Hard Cap và chuẩn hóa 6 ngôn ngữ.
    """
    spec = load_prosody_spec()
    norm_lang = normalize_lang_code(lang)
    styles_map: Dict = spec["styles"]
    inline_rules: Dict = spec["inline_rules"]
    bio_specs: Dict = inline_rules["bio_cues"]
    pause_specs: Dict = inline_rules["pauses"]
    inflection_specs: Dict = inline_rules.get("inflection_tags") or {}
    bio_priority: List[str] = list(inline_rules.get("bio_cue_priority") or bio_specs.keys())
    max_bio_per_sent = int(inline_rules.get("max_bio_cues_per_sentence", 1))
    priority_rank = {tag.lower(): idx for idx, tag in enumerate(bio_priority)}

    # Nếu là kịch bản lai (partial-AI: một số phần có [MÃ], phần còn lại là văn bản thô) -> tách thông minh từng dòng
    lines: List[str] = []
    if has_ai_script:
        raw_lines = [ln.strip() for ln in str(raw_text or "").replace("\r\n", "\n").replace("\r", "\n").split("\n") if ln.strip()]
        sent_re = re.compile(r"(?<=[.!?…。！？])\s+(?=\S)")
        for ln in raw_lines:
            if _STYLE_PREFIX_RE.match(ln):
                lines.append(ln)
            else:
                parts = [p.strip() for p in sent_re.split(ln) if p.strip()]
                lines.extend(parts or [ln])
    else:
        lines = _split_input_units(raw_text, has_ai_script=False)

    instructions: List[VoiceInstruction] = []

    current_style = default_style if default_style in styles_map else "KE"
    current_gender = "nam"
    last_bio_any_idx = -999
    last_bio_by_tag: Dict[str, int] = {}

    for sent_idx, raw_line in enumerate(lines):
        work = raw_line.strip()
        if not work:
            continue

        # 1. Đọc nhãn [MÃ] hoặc [MÃ|nu]/[MÃ|nam] ở đầu câu; nhận biết dòng AI vs dòng thô (partial-AI)
        line_has_ai_tag = False
        m_style = _STYLE_PREFIX_RE.match(work)
        if m_style:
            code = m_style.group(1).upper()
            g_raw = (m_style.group(2) or "").lower()
            if code in styles_map:
                line_has_ai_tag = True
                current_style = code
                if g_raw in ("nu", "female"):
                    current_gender = "nu"
                elif g_raw in ("nam", "male"):
                    current_gender = "nam"
                else:
                    current_gender = "nam"
                work = work[m_style.end():].strip()

        # Cho phép dùng ký hiệu gạch chéo độc lập ` / ` tương đương `[nghi_nhe]`
        work = _STANDALONE_SLASH_RE.sub(" [nghi_nhe] ", work)

        # Nếu dòng chưa có nhãn đạo diễn AI -> áp Auto Intra-Sentence Phrasing cho câu dài >= 26 từ!
        line_is_raw_auto = (not has_ai_script) or (not line_has_ai_tag and not _INFLECTION_TAG_RE.search(work))
        if line_is_raw_auto:
            work = _auto_phrase_long_raw_line(work, norm_lang)

        style_cfg = styles_map.get(current_style, styles_map["KE"])

        # 2. Quét mọi nhãn sinh học (không bao gồm [nghi], [nghi_nhe], [nghi_dai]) và kiểm tra vị trí hợp lệ
        candidate_cues: List[Tuple[int, BioCuePlacement, Tuple[int, int]]] = []
        stripped_count = 0

        for m in _ANY_BRACKET_TAG_RE.finditer(work):
            full_tag = f"[{m.group(1).lower()}]"
            if full_tag in pause_specs:
                continue
            if full_tag not in bio_specs:
                continue

            cue_cfg = bio_specs[full_tag]
            before_raw = work[:m.start()]
            after_raw = work[m.end():]
            before = _STRAY_ANGLE_TAG_RE.sub("", _ANY_BRACKET_TAG_RE.sub("", before_raw)).strip()
            after = _STRAY_ANGLE_TAG_RE.sub("", _ANY_BRACKET_TAG_RE.sub("", after_raw)).strip()
            allow_pos = list(cue_cfg.get("allow_positions") or [])

            detected_pos: Optional[str] = None
            if not before:
                detected_pos = "start"
            elif not after:
                detected_pos = "end"
            elif _PUNCT_BEFORE_RE.search(before):
                detected_pos = "mid_punct" if full_tag == "[ngap_ngung]" else "comma"
            else:
                stripped_count += 1
                continue

            if detected_pos not in allow_pos:
                stripped_count += 1
                continue

            min_gap = int(cue_cfg.get("min_gap_sentences", 2))
            prev_same = last_bio_by_tag.get(full_tag, -999)
            global_min_gap = 2
            if (sent_idx - prev_same) < min_gap or (sent_idx - last_bio_any_idx) < global_min_gap:
                stripped_count += 1
                continue

            rank = priority_rank.get(full_tag, 99)
            placement = BioCuePlacement(
                tag=full_tag,
                bank_key=str(cue_cfg.get("bank_key", full_tag.strip("[]"))),
                position=detected_pos,
                rel_db=float(cue_cfg.get("rel_db", -14.0)),
                gap_ms=float(cue_cfg.get("gap_ms", 20.0)),
                xfade_ms=float(cue_cfg.get("xfade_ms", 14.0)),
                duration_ms=float(cue_cfg.get("duration_ms", 0.0)),
            )
            candidate_cues.append((rank, placement, (m.start(), m.end())))

        # Áp trần cứng max_bio_cues_per_sentence = 1 theo bảng ưu tiên
        chosen_cues: List[BioCuePlacement] = []
        keep_ngap_ngung = False
        mid_hit_span: Optional[Tuple[int, int]] = None
        mid_hit_cue: Optional[BioCuePlacement] = None
        if candidate_cues:
            candidate_cues.sort(key=lambda item: item[0])
            best_rank, best, best_span = candidate_cues[0]
            chosen_cues.append(best)
            stripped_count += max(0, len(candidate_cues) - max_bio_per_sent)
            last_bio_any_idx = sent_idx
            last_bio_by_tag[best.tag] = sent_idx
            if best.tag == "[ngap_ngung]":
                keep_ngap_ngung = True
            elif best.tag == "[hit]" and best.position in ("comma", "mid_punct"):
                mid_hit_span = best_span
                mid_hit_cue = best

        # 3. Đánh dấu [hit] giữa câu (nếu có) thành [hit_mid] trước khi xóa thẻ thừa
        work_marked = work
        if mid_hit_span is not None:
            s0, s1 = mid_hit_span
            work_marked = work[:s0] + " [hit_mid] " + work[s1:]

        def _clean_non_pause_tags(s: str) -> str:
            def _repl(match: re.Match) -> str:
                ft = f"[{match.group(1).lower()}]"
                if ft in pause_specs or ft == "[hit_mid]":
                    return ft
                if ft == "[ngap_ngung]" and keep_ngap_ngung:
                    return ft
                return " "

            return re.sub(r"\s{2,}", " ", _ANY_BRACKET_TAG_RE.sub(_repl, s)).strip()

        work_with_pauses = _clean_non_pause_tags(work_marked)
        tokens = _PAUSE_SPLIT_RE.split(work_with_pauses)

        sub_segments: List[SubSegmentSpec] = []
        pending_text = ""

        def _flush_pending(pause_ms: float = 0.0, room_ms: float = 0.0, bio_after: Optional[BioCuePlacement] = None) -> None:
            nonlocal pending_text
            if pending_text.strip():
                segs = _parse_inflection_subsegments(
                    pending_text.strip(),
                    inflection_specs=inflection_specs,
                    norm_lang=norm_lang,
                    apply_lexicon=line_is_raw_auto,
                    phonetic_mode=phonetic_mode,
                )
                if segs:
                    if pause_ms > 0:
                        segs[-1].pause_after_ms = max(segs[-1].pause_after_ms, pause_ms)
                    if room_ms > 0:
                        segs[-1].room_tone_ms = max(segs[-1].room_tone_ms, room_ms)
                    if bio_after is not None:
                        segs[-1].bio_cue_after = bio_after
                    sub_segments.extend(segs)
                pending_text = ""
            elif sub_segments:
                if pause_ms > 0:
                    sub_segments[-1].pause_after_ms = max(sub_segments[-1].pause_after_ms, pause_ms)
                if room_ms > 0:
                    sub_segments[-1].room_tone_ms = max(sub_segments[-1].room_tone_ms, room_ms)
                if bio_after is not None and sub_segments[-1].bio_cue_after is None:
                    sub_segments[-1].bio_cue_after = bio_after

        for tok in tokens:
            t_low = tok.strip().lower()
            if not t_low:
                continue
            if t_low == "[nghi_nhe]":
                _flush_pending(room_ms=float(pause_specs.get("[nghi_nhe]", 185.0)))
            elif t_low in pause_specs:
                _flush_pending(pause_ms=float(pause_specs[t_low]))
            elif t_low == "[ngap_ngung]":
                room_ms = float(bio_specs["[ngap_ngung]"].get("duration_ms", 290.0))
                _flush_pending(room_ms=room_ms)
            elif t_low == "[hit_mid]" and mid_hit_cue is not None:
                _flush_pending(bio_after=mid_hit_cue)
            else:
                pending_text += (" " + tok.strip()) if pending_text else tok.strip()

        _flush_pending()

        if not sub_segments:
            continue

        # Tổng hợp clean_text + emphasis_spans toàn câu
        full_clean_parts: List[str] = []
        all_spans: List[Tuple[int, int, str]] = []
        offset = 0
        for seg in sub_segments:
            if full_clean_parts:
                offset += 1
            for s0, s1, ph in seg.emphasis_spans:
                all_spans.append((offset + s0, offset + s1, ph))
            full_clean_parts.append(seg.text)
            offset += len(seg.text)

        full_clean = " ".join(full_clean_parts).strip()
        if not full_clean:
            continue

        instructions.append(VoiceInstruction(
            index=len(instructions),
            raw_text=raw_line,
            clean_text=full_clean,
            lang=norm_lang,
            style_code=current_style,
            gender_variant=current_gender,
            ref_clip=str(style_cfg["ref_clip"]),
            se_group=str(style_cfg["se_group"]),
            edge_rate=str(style_cfg["edge_rate"]),
            pitch_delta_hz=int(style_cfg["pitch_delta_hz"]),
            pause_after_ms=int(style_cfg["pause_after_ms"]),
            emphasis_spans=all_spans,
            bio_cues=chosen_cues,
            sub_segments=sub_segments,
            stripped_cues_count=stripped_count,
        ))

    return instructions


def count_speech_units(text: str, lang: str = "vi") -> int:
    """Đếm số đơn vị nói chuẩn hóa theo từng ngôn ngữ (từ cho vi/en/ko, ký tự CJK cho zh-CN/zh-TW/ja)."""
    norm_lang = normalize_lang_code(lang)
    s = str(text or "").strip()
    if not s:
        return 0
    if norm_lang in ("zh-CN", "zh-TW", "ja"):
        cjk = re.findall(r"[\u4e00-\u9fff\u3040-\u30ff]", s)
        latin_words = re.findall(r"[A-Za-z0-9]+", s)
        return max(1, len(cjk) + len(latin_words))
    words = re.findall(r"[^\s,.;:!?…\"'()\[\]—–\-。，！？、；：]+", s)
    return max(1, len(words))


def evaluate_audio_qa(
    samples: np.ndarray,
    sr: int,
    clean_text: str,
    lang: str = "vi",
    speed: float = 1.0,
) -> Dict[str, object]:
    """
    SPEC Gate G9 — Tự kiểm âm thanh trên Server sau khi tổng hợp mỗi câu:
      1. Peak biên độ > 0.02 (chặn câu bị câm).
      2. Thời lượng / đơn vị trong [0.14s, 0.42s] (vi/zh-CN/zh-TW/ja/ko) hoặc [0.18s, 0.55s] (en),
         tự chia theo `speed` để người dùng chỉnh tốc độ không bị báo giả!
      3. Khoảng lặng nội bộ tối đa (< -45 dBFS) <= 0.75s (trừ khi văn bản có dấu `…` hoặc `...`).
    """
    spec = load_prosody_spec()
    norm_lang = normalize_lang_code(lang)
    l_prof = spec["language_profiles"].get(norm_lang, spec["language_profiles"]["vi"])
    min_spu, max_spu = l_prof["qa_sec_per_unit"]
    max_sil_s = float(l_prof.get("max_internal_silence_s", 0.75))

    x = np.asarray(samples, dtype=np.float32)
    if x.size == 0 or sr <= 0:
        return {"ok": False, "reason": "empty_audio", "peak": 0.0, "sec_per_unit": 0.0, "max_internal_silence_s": 0.0}

    peak = float(np.max(np.abs(x)))
    if peak <= 0.02:
        return {"ok": False, "reason": "silent_peak", "peak": round(peak, 4), "sec_per_unit": 0.0, "max_internal_silence_s": 0.0}

    # Cắt khoảng lặng đầu/cuối (-45 dBFS) để đo chính xác thời lượng nói thật & khoảng lặng nội bộ
    thresh = float(10.0 ** (-45.0 / 20.0))  # ~0.00562
    frame_n = max(64, int(sr * 0.020))  # 20 ms
    n_frames = x.size // frame_n
    if n_frames < 2:
        return {"ok": False, "reason": "too_short", "peak": round(peak, 4), "sec_per_unit": 0.0, "max_internal_silence_s": 0.0}

    frames = x[:n_frames * frame_n].reshape(n_frames, frame_n)
    rms_f = np.sqrt(np.mean(frames * frames, axis=1))
    active_idx = np.where(rms_f >= thresh)[0]
    if active_idx.size == 0:
        return {"ok": False, "reason": "all_below_threshold", "peak": round(peak, 4), "sec_per_unit": 0.0, "max_internal_silence_s": 0.0}

    first_a = int(active_idx[0])
    last_a = int(active_idx[-1])
    active_dur_s = ((last_a - first_a + 1) * frame_n) / float(sr)

    # Đo khoảng lặng nội bộ dài nhất giữa first_a..last_a
    max_sil_frames = 0
    cur_sil = 0
    for k in range(first_a, last_a + 1):
        if rms_f[k] < thresh:
            cur_sil += 1
            if cur_sil > max_sil_frames:
                max_sil_frames = cur_sil
        else:
            cur_sil = 0
    max_internal_sil = (max_sil_frames * frame_n) / float(sr)

    units = count_speech_units(clean_text, norm_lang)
    eff_speed = max(0.6, min(1.8, float(speed or 1.0)))
    # Chuẩn hóa về tốc độ 1.0x để đối chiếu ngưỡng
    norm_spu = (active_dur_s * eff_speed) / float(max(1, units))

    has_ellipsis = ("…" in clean_text) or ("..." in clean_text)
    if (not has_ellipsis) and max_internal_sil > max_sil_s:
        return {
            "ok": False,
            "reason": "excessive_internal_silence",
            "peak": round(peak, 4),
            "sec_per_unit": round(norm_spu, 3),
            "max_internal_silence_s": round(max_internal_sil, 3),
        }

    # Chỉ áp ngưỡng thời lượng/từ khi câu có >= 4 đơn vị (tránh báo giả với từ cảm thán ngắn 1-3 từ)
    if units >= 4:
        if norm_spu < float(min_spu):
            return {
                "ok": False,
                "reason": "swallowed_too_fast",
                "peak": round(peak, 4),
                "sec_per_unit": round(norm_spu, 3),
                "max_internal_silence_s": round(max_internal_sil, 3),
            }
        if norm_spu > float(max_spu):
            return {
                "ok": False,
                "reason": "dragged_too_slow",
                "peak": round(peak, 4),
                "sec_per_unit": round(norm_spu, 3),
                "max_internal_silence_s": round(max_internal_sil, 3),
            }

    return {
        "ok": True,
        "reason": "pass",
        "peak": round(peak, 4),
        "sec_per_unit": round(norm_spu, 3),
        "max_internal_silence_s": round(max_internal_sil, 3),
    }
