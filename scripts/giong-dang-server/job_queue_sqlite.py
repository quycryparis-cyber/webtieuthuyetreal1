"""
===============================================================================
🗄️ GIỌNG ĐĂNG — HÀNG ĐỢI CHẠY NỀN TỰ TRỊ SQLITE WAL (LỚP 1 · v236 · Gate G11)
(scripts/giong-dang-server/job_queue_sqlite.py)
===============================================================================
SPEC-BNS-MOD55-BG-v230 · Mục 3.2, 3.3 & Gate G11:
  - Lưu trạng thái bền vững tại `jobs_state/state.sqlite` (WAL mode) + WAV tạm
    `jobs_state/{server_job_id}/chunk_NNNNN.wav`.
  - `SingleActiveJobScheduler`:
      + Chạy ĐÚNG 1 Job tại 1 thời điểm (bảo vệ trần RAM <= 1.300 MB).
      + ĐỘC LẬP TUYỆT ĐỐI khỏi kết nối HTTP/SSE của tab trình duyệt: ngắt kết nối
        stream / đóng tab chỉ đóng socket, TUYỆT ĐỐI không hủy tác vụ Python đang chạy!
      + Hỗ trợ `submit`, `pause`, `resume`, `cancel`, `prioritize` (tạm dừng mượt
        Job hiện tại ngay sau câu đang làm rồi chạy ngay Job ưu tiên).
      + Phục hồi tự động khi khởi động lại server (`running -> queued`) + tự dọn rác > 7 ngày.
      + Cung cấp `sync_chunks(server_job_id, from_chunk=N)` kéo bù 100% câu hoàn thành < 3s.
===============================================================================
"""
from __future__ import annotations

import asyncio
import base64
from contextlib import contextmanager
import json
import shutil
import sqlite3
import time
import uuid
from pathlib import Path
from typing import Any, AsyncIterator, Callable, Dict, List, Optional, Set

from audio_pipeline import load_profile_reference_bank
from config import LOCAL_AI_HOME
from memory_telemetry import get_process_memory_mb


class AutonomousJobQueue:
    """Kho SQLite WAL + Bộ lập lịch đơn tác vụ chạy nền độc lập khỏi tab trình duyệt."""

    def __init__(
        self,
        orchestrator_getter: Callable[[], Any],
        base_dir: Optional[Path] = None,
        synth_stream_fn: Optional[Callable[..., AsyncIterator[Dict[str, Any]]]] = None,
    ) -> None:
        self._get_orchestrator = orchestrator_getter
        self._custom_synth_stream_fn = synth_stream_fn
        self.base_dir = Path(base_dir) if base_dir else (LOCAL_AI_HOME / "jobs_state")
        self.base_dir.mkdir(parents=True, exist_ok=True)
        self.db_path = self.base_dir / "state.sqlite"

        self._init_db()
        self._runner_task: Optional[asyncio.Task] = None
        self._wakeup_event: Optional[asyncio.Event] = None
        self._active_job_id: Optional[str] = None
        self._control_signals: Dict[str, str] = {}  # job_id -> "pause" | "cancel" | "preempt"
        self._subscribers: Dict[str, Set[asyncio.Queue]] = {}

    @contextmanager
    def _connect(self):
        conn = sqlite3.connect(str(self.db_path), timeout=10.0, check_same_thread=False)
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA journal_mode=WAL;")
        conn.execute("PRAGMA synchronous=NORMAL;")
        conn.execute("PRAGMA busy_timeout=5000;")
        try:
            with conn:
                yield conn
        finally:
            conn.close()

    def _init_db(self) -> None:
        with self._connect() as conn:
            conn.executescript(
                """
                CREATE TABLE IF NOT EXISTS voice_jobs (
                  server_job_id TEXT PRIMARY KEY,
                  client_job_id TEXT NOT NULL,
                  profile_id TEXT NOT NULL,
                  lang TEXT NOT NULL,
                  speed_mode TEXT NOT NULL,
                  has_ai_script INTEGER DEFAULT 0,
                  status TEXT NOT NULL,
                  priority INTEGER DEFAULT 0,
                  total_chunks INTEGER NOT NULL,
                  done_chunks INTEGER DEFAULT 0,
                  engine_actual TEXT DEFAULT '',
                  error_message TEXT DEFAULT '',
                  instructions_json TEXT NOT NULL,
                  options_json TEXT NOT NULL,
                  created_at REAL NOT NULL,
                  updated_at REAL NOT NULL
                );
                CREATE TABLE IF NOT EXISTS voice_job_chunks (
                  server_job_id TEXT NOT NULL,
                  chunk_idx INTEGER NOT NULL,
                  status TEXT NOT NULL,
                  wav_rel_path TEXT NOT NULL,
                  sample_rate INTEGER NOT NULL,
                  duration_ms INTEGER NOT NULL,
                  style_code TEXT DEFAULT 'KE',
                  speaker TEXT DEFAULT 'nam',
                  engine_actual TEXT DEFAULT '',
                  qa_flag TEXT DEFAULT 'OK',
                  is_cloned INTEGER DEFAULT 1,
                  created_at REAL NOT NULL,
                  PRIMARY KEY (server_job_id, chunk_idx)
                );
                CREATE INDEX IF NOT EXISTS idx_vj_status_prio ON voice_jobs(status, priority DESC, created_at ASC);
                CREATE INDEX IF NOT EXISTS idx_vjc_job ON voice_job_chunks(server_job_id, chunk_idx ASC);
                """
            )

    def recover_on_startup(self, max_age_days: float = 7.0) -> Dict[str, int]:
        """Khôi phục các Job đang `running` khi server tắt đột ngột về `queued` & dọn tệp tạm > 7 ngày."""
        now = time.time()
        recovered = 0
        cleaned_dirs = 0
        with self._connect() as conn:
            cur = conn.execute(
                "UPDATE voice_jobs SET status = 'queued', updated_at = ? WHERE status = 'running'",
                (now,),
            )
            recovered = int(cur.rowcount or 0)
            cutoff = now - (float(max_age_days) * 86400.0)
            old_rows = conn.execute(
                "SELECT server_job_id FROM voice_jobs WHERE updated_at < ? AND status IN ('completed', 'cancelled', 'error')",
                (cutoff,),
            ).fetchall()
            for r in old_rows:
                jid = str(r["server_job_id"])
                d = self.base_dir / jid
                if d.exists() and d.is_dir():
                    shutil.rmtree(d, ignore_errors=True)
                    cleaned_dirs += 1
        return {"recovered_jobs": recovered, "cleaned_artifact_dirs": cleaned_dirs}

    def _row_to_job_dict(self, row: sqlite3.Row, include_instructions: bool = False) -> Dict[str, Any]:
        opts = {}
        try:
            opts = json.loads(row["options_json"] or "{}")
        except Exception:
            opts = {}
        out: Dict[str, Any] = {
            "serverJobId": row["server_job_id"],
            "clientJobId": row["client_job_id"],
            "profileId": row["profile_id"],
            "lang": row["lang"],
            "speedMode": row["speed_mode"],
            "hasAiScript": bool(row["has_ai_script"]),
            "status": row["status"],
            "priority": int(row["priority"] or 0),
            "totalChunks": int(row["total_chunks"] or 0),
            "doneChunks": int(row["done_chunks"] or 0),
            "engineActual": row["engine_actual"] or "",
            "errorMessage": row["error_message"] or "",
            "title": str(opts.get("title") or row["client_job_id"]),
            "sourceModule": str(opts.get("sourceModule") or "voice_studio"),
            "createdAt": float(row["created_at"]),
            "updatedAt": float(row["updated_at"]),
        }
        if include_instructions:
            try:
                out["instructions"] = json.loads(row["instructions_json"] or "[]")
            except Exception:
                out["instructions"] = []
            out["options"] = opts
        return out

    def list_jobs(self, limit: int = 50) -> List[Dict[str, Any]]:
        with self._connect() as conn:
            rows = conn.execute(
                "SELECT * FROM voice_jobs ORDER BY updated_at DESC LIMIT ?",
                (max(1, min(200, int(limit))),),
            ).fetchall()
        return [self._row_to_job_dict(r) for r in rows]

    def get_job(self, server_job_id: str, include_instructions: bool = False) -> Optional[Dict[str, Any]]:
        with self._connect() as conn:
            row = conn.execute(
                "SELECT * FROM voice_jobs WHERE server_job_id = ?",
                (str(server_job_id),),
            ).fetchone()
        return self._row_to_job_dict(row, include_instructions=include_instructions) if row else None

    def get_active_job_count(self) -> int:
        with self._connect() as conn:
            row = conn.execute(
                "SELECT COUNT(*) AS cnt FROM voice_jobs WHERE status IN ('queued', 'running')"
            ).fetchone()
        return int(row["cnt"] or 0) if row else 0

    def _emit_to_subscribers(self, server_job_id: str, payload: Dict[str, Any]) -> None:
        subs = list(self._subscribers.get(server_job_id) or ())
        for q in subs:
            try:
                q.put_nowait(payload)
            except asyncio.QueueFull:
                pass

    def subscribe(self, server_job_id: str) -> asyncio.Queue:
        q: asyncio.Queue = asyncio.Queue(maxsize=128)
        self._subscribers.setdefault(server_job_id, set()).add(q)
        return q

    def unsubscribe(self, server_job_id: str, q: asyncio.Queue) -> None:
        s = self._subscribers.get(server_job_id)
        if s and q in s:
            s.discard(q)
            if not s:
                self._subscribers.pop(server_job_id, None)

    def _ensure_runner_started(self) -> None:
        try:
            loop = asyncio.get_running_loop()
        except RuntimeError:
            return
        if self._wakeup_event is None:
            self._wakeup_event = asyncio.Event()
        self._wakeup_event.set()
        if self._runner_task is None or self._runner_task.done():
            self._runner_task = loop.create_task(self._scheduler_loop())

    def submit_job(
        self,
        client_job_id: str,
        profile_id: str,
        lang: str,
        speed_mode: str,
        has_ai_script: bool,
        instructions: List[Dict[str, Any]],
        options: Optional[Dict[str, Any]] = None,
        priority: int = 0,
    ) -> Dict[str, Any]:
        norm_items: List[Dict[str, Any]] = []
        for idx, it in enumerate(instructions or []):
            if isinstance(it, str):
                txt = it.strip()
                if txt:
                    norm_items.append({"chunk_index": idx, "text": txt})
            elif isinstance(it, dict):
                txt = str(it.get("text") or "").strip()
                if txt:
                    cp = dict(it)
                    cp["chunk_index"] = int(cp.get("chunk_index", idx))
                    norm_items.append(cp)

        if not norm_items:
            raise ValueError("Danh sách câu (instructions) rỗng.")

        server_job_id = f"gdj_{uuid.uuid4().hex[:12]}"
        now = time.time()
        opts_dict = dict(options or {})

        with self._connect() as conn:
            conn.execute(
                """
                INSERT INTO voice_jobs (
                  server_job_id, client_job_id, profile_id, lang, speed_mode,
                  has_ai_script, status, priority, total_chunks, done_chunks,
                  engine_actual, error_message, instructions_json, options_json,
                  created_at, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, 'queued', ?, ?, 0, '', '', ?, ?, ?, ?)
                """,
                (
                    server_job_id,
                    str(client_job_id or server_job_id),
                    str(profile_id or "default"),
                    str(lang or "vi"),
                    str(speed_mode or "turbo"),
                    1 if has_ai_script else 0,
                    int(priority or 0),
                    len(norm_items),
                    json.dumps(norm_items, ensure_ascii=False),
                    json.dumps(opts_dict, ensure_ascii=False),
                    now,
                    now,
                ),
            )

        self._ensure_runner_started()
        return {
            "ok": True,
            "serverJobId": server_job_id,
            "clientJobId": str(client_job_id or server_job_id),
            "status": "queued",
            "totalChunks": len(norm_items),
        }

    def control_job(self, server_job_id: str, action: str) -> Dict[str, Any]:
        act = str(action or "").strip().lower()
        if act not in ("pause", "resume", "cancel", "prioritize"):
            raise ValueError(f"Hành động không hợp lệ: {act}")
        job = self.get_job(server_job_id)
        if not job:
            raise KeyError(f"Không tìm thấy tác vụ: {server_job_id}")

        now = time.time()
        with self._connect() as conn:
            if act == "pause":
                if self._active_job_id == server_job_id:
                    self._control_signals[server_job_id] = "pause"
                if job["status"] in ("queued", "running"):
                    conn.execute(
                        "UPDATE voice_jobs SET status = 'paused', updated_at = ? WHERE server_job_id = ?",
                        (now, server_job_id),
                    )
            elif act == "resume":
                self._control_signals.pop(server_job_id, None)
                if job["status"] in ("paused", "error"):
                    conn.execute(
                        "UPDATE voice_jobs SET status = 'queued', error_message = '', updated_at = ? WHERE server_job_id = ?",
                        (now, server_job_id),
                    )
                self._ensure_runner_started()
            elif act == "cancel":
                if self._active_job_id == server_job_id:
                    self._control_signals[server_job_id] = "cancel"
                conn.execute(
                    "UPDATE voice_jobs SET status = 'cancelled', updated_at = ? WHERE server_job_id = ?",
                    (now, server_job_id),
                )
            elif act == "prioritize":
                max_row = conn.execute("SELECT COALESCE(MAX(priority), 0) AS mp FROM voice_jobs").fetchone()
                next_prio = int(max_row["mp"] or 0) + 1
                self._control_signals.pop(server_job_id, None)
                if job["status"] in ("queued", "paused", "error"):
                    conn.execute(
                        "UPDATE voice_jobs SET status = 'queued', priority = ?, error_message = '', updated_at = ? WHERE server_job_id = ?",
                        (next_prio, now, server_job_id),
                    )
                else:
                    conn.execute(
                        "UPDATE voice_jobs SET priority = ?, updated_at = ? WHERE server_job_id = ?",
                        (next_prio, now, server_job_id),
                    )
                # Yêu cầu job đang chạy (nếu khác job này) tạm nhường chỗ ngay sau câu hiện tại!
                if self._active_job_id and self._active_job_id != server_job_id:
                    self._control_signals[self._active_job_id] = "preempt"
                self._ensure_runner_started()

        updated = self.get_job(server_job_id)
        self._emit_to_subscribers(server_job_id, {"type": "status", "ok": True, "job": updated})
        return {"ok": True, "action": act, "job": updated}

    def sync_chunks(self, server_job_id: str, from_chunk: int = 0) -> Dict[str, Any]:
        """Trả về toàn bộ các chunk >= from_chunk đã hoàn thành ở nền để trình duyệt kéo bù < 3s."""
        job = self.get_job(server_job_id)
        if not job:
            raise KeyError(f"Không tìm thấy tác vụ: {server_job_id}")

        with self._connect() as conn:
            rows = conn.execute(
                "SELECT * FROM voice_job_chunks WHERE server_job_id = ? AND chunk_idx >= ? ORDER BY chunk_idx ASC",
                (server_job_id, max(0, int(from_chunk))),
            ).fetchall()

        chunks_out: List[Dict[str, Any]] = []
        for r in rows:
            wav_path = self.base_dir / str(r["wav_rel_path"])
            wav_b64 = ""
            if wav_path.exists():
                wav_b64 = base64.b64encode(wav_path.read_bytes()).decode("ascii")
            chunks_out.append(
                {
                    "chunkIdx": int(r["chunk_idx"]),
                    "status": r["status"],
                    "wav_b64": wav_b64,
                    "sampleRate": int(r["sample_rate"]),
                    "durationMs": int(r["duration_ms"]),
                    "styleCode": r["style_code"] or "KE",
                    "speaker": r["speaker"] or "nam",
                    "engineActual": r["engine_actual"] or "",
                    "qaFlag": r["qa_flag"] or "OK",
                    "isCloned": bool(r["is_cloned"]),
                }
            )
        mem = get_process_memory_mb()
        return {
            "ok": True,
            "job": job,
            "chunks": chunks_out,
            "sidecar_rss_mb": mem["rss_mb"],
            "sidecar_private_mb": mem["private_mb"],
        }

    def delete_artifacts(self, server_job_id: str) -> Dict[str, Any]:
        """Dọn sạch thư mục WAV tạm sau khi trình duyệt xác nhận đã lưu đủ 100% vào IndexedDB."""
        job_dir = self.base_dir / str(server_job_id)
        removed = 0
        if job_dir.exists() and job_dir.is_dir():
            for f in job_dir.glob("*"):
                if f.is_file():
                    removed += 1
            shutil.rmtree(job_dir, ignore_errors=True)
        return {"ok": True, "serverJobId": server_job_id, "removedFiles": removed}

    def _pick_next_queued_job_id(self) -> Optional[str]:
        with self._connect() as conn:
            row = conn.execute(
                "SELECT server_job_id FROM voice_jobs WHERE status = 'queued' ORDER BY priority DESC, created_at ASC LIMIT 1"
            ).fetchone()
        return str(row["server_job_id"]) if row else None

    def _get_done_chunk_indices(self, server_job_id: str) -> Set[int]:
        with self._connect() as conn:
            rows = conn.execute(
                "SELECT chunk_idx FROM voice_job_chunks WHERE server_job_id = ? AND status = 'done'",
                (server_job_id,),
            ).fetchall()
        return {int(r["chunk_idx"]) for r in rows}

    async def _scheduler_loop(self) -> None:
        while True:
            next_id = self._pick_next_queued_job_id()
            if not next_id:
                if self._wakeup_event is None:
                    self._wakeup_event = asyncio.Event()
                self._wakeup_event.clear()
                try:
                    await asyncio.wait_for(self._wakeup_event.wait(), timeout=2.0)
                except asyncio.TimeoutError:
                    if not self._pick_next_queued_job_id():
                        return
                continue

            await self._execute_single_job(next_id)

    async def _execute_single_job(self, server_job_id: str) -> None:
        job = self.get_job(server_job_id, include_instructions=True)
        if not job or job["status"] != "queued":
            return

        self._active_job_id = server_job_id
        self._control_signals.pop(server_job_id, None)
        now = time.time()
        with self._connect() as conn:
            conn.execute(
                "UPDATE voice_jobs SET status = 'running', updated_at = ? WHERE server_job_id = ?",
                (now, server_job_id),
            )
        self._emit_to_subscribers(server_job_id, {"type": "status", "ok": True, "job": self.get_job(server_job_id)})

        try:
            done_set = self._get_done_chunk_indices(server_job_id)
            all_items = list(job.get("instructions") or [])
            remaining = [it for it in all_items if int(it.get("chunk_index", 0)) not in done_set]
            if not remaining:
                with self._connect() as conn:
                    conn.execute(
                        "UPDATE voice_jobs SET status = 'completed', done_chunks = ?, updated_at = ? WHERE server_job_id = ?",
                        (len(all_items), time.time(), server_job_id),
                    )
                self._emit_to_subscribers(server_job_id, {"type": "done", "ok": True, "job": self.get_job(server_job_id)})
                return

            opts = job.get("options") or {}
            job_dir = self.base_dir / server_job_id
            job_dir.mkdir(parents=True, exist_ok=True)

            if self._custom_synth_stream_fn is not None:
                stream_iter = self._custom_synth_stream_fn(job, remaining)
            else:
                orch = self._get_orchestrator()
                if orch is None:
                    raise RuntimeError("Orchestrator chưa sẵn sàng.")
                ref_bank = load_profile_reference_bank(job["profileId"], job["lang"])
                stream_iter = orch.stream_turbo_chunks(
                    items=remaining,
                    lang=job["lang"],
                    ref_bank=ref_bank,
                    profile_id=job["profileId"],
                    voice_seed=int(opts.get("voiceSeed") or 0),
                    require_real_clone=bool(opts.get("requireRealClone", True)),
                    preferred_anchor=str(opts.get("preferredAnchor") or ""),
                    acoustic_passport=opts.get("acousticPassport") if isinstance(opts.get("acousticPassport"), dict) else None,
                    speed_mode=job["speedMode"],
                    emphasis_intensity=float(opts.get("emphasisIntensity", 0.72)),
                    use_emotion_anchors=bool(opts.get("useEmotionAnchors", True)),
                    enable_speaker_role_routing=bool(opts.get("enableSpeakerRoleRouting", True)),
                    has_ai_script=bool(job["hasAiScript"]),
                    phonetic_mode=str(opts.get("phoneticMode") or "A"),
                    enable_bio_cues=bool(opts.get("enableBioCues", True)),
                    speed=float(opts.get("speed", 1.0)),
                )

            interrupted_reason = ""
            async for rec in stream_iter:
                if not isinstance(rec, dict):
                    continue
                if not rec.get("ok"):
                    err_msg = str(rec.get("message") or rec.get("detail") or "LỖI_TẠO_GIỌNG")
                    new_st = "paused" if rec.get("paused_network") else "error"
                    with self._connect() as conn:
                        conn.execute(
                            "UPDATE voice_jobs SET status = ?, error_message = ?, engine_actual = ?, updated_at = ? WHERE server_job_id = ?",
                            (new_st, err_msg, str(rec.get("engine_actual") or ""), time.time(), server_job_id),
                        )
                    self._emit_to_subscribers(
                        server_job_id,
                        {"type": "paused_network" if rec.get("paused_network") else "error", **rec, "job": self.get_job(server_job_id)},
                    )
                    interrupted_reason = new_st
                    break

                c_idx = int(rec.get("index", 0))
                wav_b64 = str(rec.get("wav_b64") or "")
                wav_bytes = base64.b64decode(wav_b64) if wav_b64 else b""
                rel_wav = f"{server_job_id}/chunk_{c_idx:05d}.wav"
                (self.base_dir / rel_wav).write_bytes(wav_bytes)

                dur_ms = int(round(float(rec.get("duration_s") or 0.0) * 1000.0))
                sr_val = int(rec.get("sample_rate") or 22050)
                eng_act = str(rec.get("engine_actual") or rec.get("engine") or "")
                style_c = str(rec.get("style_code") or "KE")
                spk = str(rec.get("gender_variant") or rec.get("speaker_gender") or "nam")
                qa_flag = "OK" if str(rec.get("qa_status") or "pass") == "pass" else str(rec.get("qa_status"))
                is_cl = 1 if rec.get("is_cloned", True) else 0

                done_set.add(c_idx)
                with self._connect() as conn:
                    conn.execute(
                        """
                        INSERT OR REPLACE INTO voice_job_chunks (
                          server_job_id, chunk_idx, status, wav_rel_path, sample_rate,
                          duration_ms, style_code, speaker, engine_actual, qa_flag, is_cloned, created_at
                        ) VALUES (?, ?, 'done', ?, ?, ?, ?, ?, ?, ?, ?, ?)
                        """,
                        (server_job_id, c_idx, rel_wav, sr_val, dur_ms, style_c, spk, eng_act, qa_flag, is_cl, time.time()),
                    )
                    conn.execute(
                        "UPDATE voice_jobs SET done_chunks = ?, engine_actual = ?, updated_at = ? WHERE server_job_id = ?",
                        (len(done_set), eng_act, time.time(), server_job_id),
                    )

                self._emit_to_subscribers(
                    server_job_id,
                    {
                        "type": "chunk",
                        "ok": True,
                        "serverJobId": server_job_id,
                        "chunkIdx": c_idx,
                        "doneChunks": len(done_set),
                        "totalChunks": len(all_items),
                        "sampleRate": sr_val,
                        "durationMs": dur_ms,
                        "styleCode": style_c,
                        "speaker": spk,
                        "engineActual": eng_act,
                        "qaFlag": qa_flag,
                        "isCloned": bool(is_cl),
                        "sidecar_rss_mb": rec.get("sidecar_rss_mb", 0.0),
                        "sidecar_private_mb": rec.get("sidecar_private_mb", 0.0),
                        "wav_b64": wav_b64,
                    },
                )

                sig = self._control_signals.pop(server_job_id, "")
                if sig == "pause":
                    with self._connect() as conn:
                        conn.execute(
                            "UPDATE voice_jobs SET status = 'paused', updated_at = ? WHERE server_job_id = ?",
                            (time.time(), server_job_id),
                        )
                    self._emit_to_subscribers(server_job_id, {"type": "status", "ok": True, "job": self.get_job(server_job_id)})
                    interrupted_reason = "paused"
                    break
                if sig == "cancel":
                    with self._connect() as conn:
                        conn.execute(
                            "UPDATE voice_jobs SET status = 'cancelled', updated_at = ? WHERE server_job_id = ?",
                            (time.time(), server_job_id),
                        )
                    self._emit_to_subscribers(server_job_id, {"type": "status", "ok": True, "job": self.get_job(server_job_id)})
                    interrupted_reason = "cancelled"
                    break
                if sig == "preempt":
                    with self._connect() as conn:
                        conn.execute(
                            "UPDATE voice_jobs SET status = 'queued', updated_at = ? WHERE server_job_id = ?",
                            (time.time(), server_job_id),
                        )
                    self._emit_to_subscribers(server_job_id, {"type": "status", "ok": True, "job": self.get_job(server_job_id)})
                    interrupted_reason = "preempted"
                    break

            if not interrupted_reason:
                final_st = "completed" if len(done_set) >= len(all_items) else "paused"
                with self._connect() as conn:
                    conn.execute(
                        "UPDATE voice_jobs SET status = ?, done_chunks = ?, updated_at = ? WHERE server_job_id = ?",
                        (final_st, len(done_set), time.time(), server_job_id),
                    )
                self._emit_to_subscribers(server_job_id, {"type": "done", "ok": True, "job": self.get_job(server_job_id)})
        except Exception as exc:
            with self._connect() as conn:
                conn.execute(
                    "UPDATE voice_jobs SET status = 'error', error_message = ?, updated_at = ? WHERE server_job_id = ?",
                    (str(exc), time.time(), server_job_id),
                )
            self._emit_to_subscribers(
                server_job_id,
                {"type": "error", "ok": False, "error": str(exc), "job": self.get_job(server_job_id)},
            )
        finally:
            if self._active_job_id == server_job_id:
                self._active_job_id = None
