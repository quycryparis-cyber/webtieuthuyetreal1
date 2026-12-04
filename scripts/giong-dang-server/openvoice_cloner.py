"""
===============================================================================
🎙️ GIỌNG ĐĂNG — LÕI CHUYỂN ĐỔI GIỌNG THẬT OPENVOICE v2 (MIT · ĐỦ 6 NGÔN NGỮ)
(scripts/giong-dang-server/openvoice_cloner.py)
===============================================================================
Nhiệm vụ cốt lõi:
  1. Tự động tải trọng số chính thức OpenVoice v2 ToneColorConverter (~125 MB,
     MIT License từ HuggingFace `myshell-ai/OpenVoiceV2`) vào `models_cache/openvoice_v2/`.
  2. Bước "✨ Lưu và Tạo Giọng" (`train_speaker_embedding`):
     - Đưa toàn bộ 9 mẫu ghi âm sạch của người dùng qua bộ trích xuất đặc trưng
       âm sắc thần kinh (`ToneColorConverter.extract_se`), tổng hợp thành vector
       định danh giọng thật (`speaker_embedding.pth`) lưu bền vững & xuất Base64
       để đóng gói vào `.giongdang.zip`.
  3. Bước Chuyển Giọng Thật (`convert_wav_to_user_voice`):
     - Nhận âm thanh hướng dẫn giàu ngữ khí kiểu NotebookLM ở BẤT KỲ ngôn ngữ nào
       trong 6 ngôn ngữ (`vi`, `en`, `zh-CN`, `zh-TW`, `ko`, `ja`), giữ 100% nhịp
       nhấn nhá/ngắt nghỉ/cảm xúc nhưng **CHUYỂN ĐỔI TOÀN BỘ MÀU GIỌNG SANG GIỌNG THẬT
       CỦA NGƯỜI DÙNG**!
===============================================================================
"""
from __future__ import annotations

import base64
import io
import os
import tempfile
from pathlib import Path
from typing import Dict, List, Optional, Tuple

import numpy as np

from audio_pipeline import (
    decode_audio_bytes_to_mono_f32,
    encode_mono_f32_to_wav_bytes,
)
from config import MODELS_CACHE_DIR, TARGET_SAMPLE_RATE, VOICE_BANK_DIR

OV2_DIR = MODELS_CACHE_DIR / "openvoice_v2"
OV2_CONFIG_PATH = OV2_DIR / "config.json"
OV2_CKPT_PATH = OV2_DIR / "checkpoint.pth"
HF_REPO_ID = "myshell-ai/OpenVoiceV2"


def ensure_openvoice_v2_weights() -> Tuple[Path, Path]:
    """Tải bộ trọng số OpenVoice v2 ToneColorConverter (~125MB) 1 lần duy nhất vào models_cache."""
    OV2_DIR.mkdir(parents=True, exist_ok=True)
    if OV2_CONFIG_PATH.exists() and OV2_CKPT_PATH.exists() and OV2_CKPT_PATH.stat().st_size > 50_000_000:
        return OV2_CONFIG_PATH, OV2_CKPT_PATH

    from huggingface_hub import hf_hub_download  # type: ignore
    import shutil

    tmp_dir = OV2_DIR.parent / "_hf_ov2_tmp"
    try:
        cfg_local = hf_hub_download(
            repo_id=HF_REPO_ID,
            filename="converter/config.json",
            local_dir=str(tmp_dir),
        )
        ckpt_local = hf_hub_download(
            repo_id=HF_REPO_ID,
            filename="converter/checkpoint.pth",
            local_dir=str(tmp_dir),
        )
        if not OV2_CONFIG_PATH.exists():
            shutil.move(str(cfg_local), str(OV2_CONFIG_PATH))
        if not OV2_CKPT_PATH.exists():
            shutil.move(str(ckpt_local), str(OV2_CKPT_PATH))
    finally:
        # Tự động dọn sạch bản tạm _hf_ov2_tmp để không bao giờ nhân đôi 125 MB rác!
        shutil.rmtree(tmp_dir, ignore_errors=True)
    return OV2_CONFIG_PATH, OV2_CKPT_PATH


class OpenVoiceV2Cloner:
    """Bộ trích xuất Speaker Embedding & Chuyển đổi âm sắc giọng thật chuẩn OpenVoice v2."""

    def __init__(self, device: str = "cpu"):
        self.device = device
        self._converter = None
        self._src_se_cache: Dict[str, object] = {}

    def is_package_ready(self) -> bool:
        """Kiểm tra siêu nhẹ (< 1ms) bằng importlib.util.find_spec — KHÔNG import torch/librosa trong /health!"""
        try:
            import importlib.util

            return (
                importlib.util.find_spec("torch") is not None
                and importlib.util.find_spec("librosa") is not None
                and importlib.util.find_spec("openvoice") is not None
            )
        except Exception:
            return False

    def weights_downloaded(self) -> bool:
        return bool(
            OV2_CONFIG_PATH.exists()
            and OV2_CKPT_PATH.exists()
            and OV2_CKPT_PATH.stat().st_size > 50_000_000
        )

    def _ensure_loaded(self):
        if self._converter is not None:
            return self._converter
        cfg_path, ckpt_path = ensure_openvoice_v2_weights()
        import torch  # type: ignore
        from openvoice.api import OpenVoiceBaseClass, ToneColorConverter  # type: ignore

        class _NoWatermarkToneColorConverter(ToneColorConverter):
            def __init__(self, config_path, device="cpu"):
                OpenVoiceBaseClass.__init__(self, config_path, device=device)
                self.watermark_model = None
                self.version = getattr(self.hps, "_version_", "v2")

            def load_ckpt(self, path):
                try:
                    checkpoint_dict = torch.load(path, map_location=torch.device(self.device), weights_only=False)
                except TypeError:
                    checkpoint_dict = torch.load(path, map_location=torch.device(self.device))
                self.model.load_state_dict(checkpoint_dict["model"], strict=False)

        conv = _NoWatermarkToneColorConverter(str(cfg_path), device=self.device)
        conv.load_ckpt(str(ckpt_path))
        self._converter = conv
        return conv

    def _profile_se_path(self, profile_id: str) -> Path:
        safe_prof = "".join(c if c.isalnum() or c in "-_" else "_" for c in (profile_id or "default"))
        d = VOICE_BANK_DIR / safe_prof
        d.mkdir(parents=True, exist_ok=True)
        return d / "speaker_embedding_ov2.pth"

    def has_trained_embedding(self, profile_id: str) -> bool:
        return self._profile_se_path(profile_id).exists()

    def save_embedding_from_base64(self, profile_id: str, b64_str: str) -> bool:
        if not b64_str:
            return False
        raw = base64.b64decode(b64_str)
        if len(raw) < 64:
            return False
        self._profile_se_path(profile_id).write_bytes(raw)
        return True

    def load_embedding_base64(self, profile_id: str) -> str:
        p = self._profile_se_path(profile_id)
        if not p.exists():
            return ""
        return base64.b64encode(p.read_bytes()).decode("ascii")

    def _extract_se_from_wav_paths(self, wav_paths: List[str]):
        """Trích xuất vector Speaker Embedding trung bình từ danh sách tệp WAV sạch."""
        import torch  # type: ignore

        conv = self._ensure_loaded()
        se_list = []
        for wp in wav_paths:
            if not wp or not Path(wp).exists():
                continue
            try:
                se = conv.extract_se([wp], se_save_path=None)
                if se is not None:
                    se_list.append(se.detach().cpu())
            except Exception:
                continue
        if not se_list:
            raise RuntimeError("Không trích xuất được đặc trưng giọng nói từ các tệp mẫu.")
        avg_se = torch.stack(se_list, dim=0).mean(dim=0)
        return avg_se

    def train_speaker_embedding(self, profile_id: str, wav_paths: List[str]) -> Dict:
        """
        Bước '✨ Lưu và Tạo Giọng': Trích xuất & lưu vector âm sắc giọng thật của người dùng
        từ toàn bộ các đoạn thu ngữ khí (9 mẫu), trả về Base64 để đóng gói .giongdang.zip.
        """
        import torch  # type: ignore

        avg_se = self._extract_se_from_wav_paths(wav_paths)
        out_path = self._profile_se_path(profile_id)
        torch.save(avg_se, str(out_path))

        buf = io.BytesIO()
        torch.save(avg_se, buf)
        b64 = base64.b64encode(buf.getvalue()).decode("ascii")
        return {
            "ok": True,
            "engine": "openvoice_v2_clone",
            "profile_id": profile_id,
            "samples_used": len(wav_paths),
            "embedding_path": str(out_path),
            "embedding_bytes": len(buf.getvalue()),
            "embedding_b64": b64,
        }

    def convert_samples_to_user_voice(
        self,
        source_samples: np.ndarray,
        source_sr: int,
        profile_id: str,
        fallback_wav_paths: Optional[List[str]] = None,
        source_cache_key: str = "",
        tau: float = 0.22,
        seed: int = 42,
    ) -> Tuple[np.ndarray, int]:
        """
        Chuyển đổi đoạn âm thanh nguồn giàu ngữ khí (6 ngôn ngữ) sang GIỌNG THẬT của người dùng
        bằng OpenVoice v2 ToneColorConverter với seed cố định + tau ổn định (0.22) chống lệch giọng.
        """
        import torch  # type: ignore

        try:
            torch.manual_seed(int(seed) & 0x7FFFFFFF)
            if torch.cuda.is_available():
                torch.cuda.manual_seed_all(int(seed) & 0x7FFFFFFF)
        except Exception:
            pass

        conv = self._ensure_loaded()
        se_path = self._profile_se_path(profile_id)
        if not se_path.exists():
            if fallback_wav_paths:
                self.train_speaker_embedding(profile_id, fallback_wav_paths)
            else:
                raise RuntimeError("Chưa có hồ sơ giọng đã tạo (speaker_embedding_ov2.pth).")

        try:
            tgt_se = torch.load(str(se_path), map_location=self.device, weights_only=False)
        except TypeError:
            tgt_se = torch.load(str(se_path), map_location=self.device)

        with tempfile.TemporaryDirectory(prefix="gd_ov2_") as tmpdir:
            src_wav_path = str(Path(tmpdir) / "src.wav")
            out_wav_path = str(Path(tmpdir) / "out.wav")
            Path(src_wav_path).write_bytes(encode_mono_f32_to_wav_bytes(source_samples, source_sr))

            # Chỉ cache source_se từ đoạn nguồn đủ dài (>= 1.8s) để tránh câu ngắn làm méo âm sắc toàn phiên!
            seg_dur = len(source_samples) / float(max(1, source_sr))
            if source_cache_key and source_cache_key in self._src_se_cache:
                src_se = self._src_se_cache[source_cache_key]
            else:
                src_se = conv.extract_se([src_wav_path], se_save_path=None)
                if source_cache_key and seg_dur >= 1.8:
                    self._src_se_cache[source_cache_key] = src_se

            conv.convert(
                audio_src_path=src_wav_path,
                src_se=src_se.to(self.device),
                tgt_se=tgt_se.to(self.device),
                output_path=out_wav_path,
                tau=float(tau),
            )
            converted_bytes = Path(out_wav_path).read_bytes()
            out_samples, out_sr = decode_audio_bytes_to_mono_f32(converted_bytes, TARGET_SAMPLE_RATE)
            return out_samples, out_sr
