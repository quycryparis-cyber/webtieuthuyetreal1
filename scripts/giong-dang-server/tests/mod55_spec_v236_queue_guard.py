"""
===============================================================================
🧪 KIỂM ĐỊNH TỰ ĐỘNG WAVE 3 v236 — CỔNG QA G11 (HÀNG ĐỢI TỰ TRỊ SQLITE WAL)
(scripts/giong-dang-server/tests/mod55_spec_v236_queue_guard.py)
===============================================================================
Xác minh 100% tiêu chuẩn SPEC Gate G11:
  1. Gửi 3 tác vụ độc lập -> SingleActiveJobScheduler chạy tuần tự 1 tác vụ/lần.
  2. Test Priority Preemption (`prioritize`): tạm nhường Job 1 ngay sau câu hiện tại
     và đẩy Job 3 lên chạy trước, sau đó tự động quay lại hoàn tất Job 1 & Job 2.
  3. Giả lập đóng tab trình duyệt (`unsubscribe` giữa chừng sau câu #0) -> Python vẫn
     chạy nền hoàn tất 100% câu xuống SQLite + WAV trên đĩa!
  4. Gọi `sync_chunks(job_id, from_chunk=0)` kéo đủ 100% câu trong < 3s & xác minh WAV.
  5. Test `delete_artifacts` dọn sạch đĩa & `recover_on_startup` phục hồi Job `running -> queued`.
===============================================================================
"""
from __future__ import annotations

import asyncio
import base64
import sys
import tempfile
import time
from pathlib import Path

import numpy as np

SERVER_DIR = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(SERVER_DIR))

from audio_pipeline import encode_mono_f32_to_wav_bytes
from job_queue_sqlite import AutonomousJobQueue


def _fake_wav_b64(seed_val: int) -> str:
    arr = np.full(2400, 0.1 * ((seed_val % 5) + 1), dtype=np.float32)
    return base64.b64encode(encode_mono_f32_to_wav_bytes(arr, 22050)).decode("ascii")


async def _run_gate_g11_tests() -> None:
    with tempfile.TemporaryDirectory() as tmp:
        tmp_dir = Path(tmp)
        execution_order = []

        async def _mock_synth_stream(job, remaining_items):
            for it in remaining_items:
                await asyncio.sleep(0.03)
                idx = int(it["chunk_index"])
                execution_order.append((job["clientJobId"], idx))
                yield {
                    "ok": True,
                    "index": idx,
                    "sample_rate": 22050,
                    "duration_s": 0.4,
                    "engine": "openvoice_v2_turbo_inmemory",
                    "engine_actual": "edge_openvoice",
                    "style_code": "KE",
                    "gender_variant": "nam",
                    "qa_status": "pass",
                    "is_cloned": True,
                    "sidecar_rss_mb": 420.0,
                    "sidecar_private_mb": 510.0,
                    "wav_b64": _fake_wav_b64(idx),
                }

        jq = AutonomousJobQueue(
            orchestrator_getter=lambda: None,
            base_dir=tmp_dir,
            synth_stream_fn=_mock_synth_stream,
        )

        # 1. Nộp 3 tác vụ độc lập
        j1 = jq.submit_job("client_j1", "prof1", "vi", "turbo", False, [{"chunk_index": i, "text": f"J1 câu {i}"} for i in range(4)], {"title": "Chương 1"})
        j2 = jq.submit_job("client_j2", "prof1", "en", "turbo", False, [{"chunk_index": i, "text": f"J2 sent {i}"} for i in range(3)], {"title": "Chapter 2"})
        j3 = jq.submit_job("client_j3", "prof1", "ja", "turbo", True, [{"chunk_index": i, "text": f"J3 문 {i}"} for i in range(3)], {"title": "第3章"})

        # Đăng ký stream theo dõi j1, nhận đúng 1 chunk rồi GIẢ LẬP ĐÓNG TAB (unsubscribe)!
        sub_q = jq.subscribe(j1["serverJobId"])
        first_chunk_seen = False
        for _ in range(20):
            evt = await asyncio.wait_for(sub_q.get(), timeout=1.5)
            if evt.get("type") == "chunk":
                first_chunk_seen = True
                break
        assert first_chunk_seen, "Phải nhận được chunk đầu tiên của j1"
        jq.unsubscribe(j1["serverJobId"], sub_q)  # Đóng tab / ngắt kết nối stream!

        # 2. Ưu tiên tức thì j3 -> j1 phải nhường sau câu đang làm, j3 chạy xong trước!
        jq.control_job(j3["serverJobId"], "prioritize")

        # Chờ toàn bộ 3 job hoàn tất tự trị ở nền (dù đã đóng tab!)
        t_wait = time.perf_counter()
        while time.perf_counter() - t_wait < 8.0:
            jobs_now = {j["serverJobId"]: j for j in jq.list_jobs()}
            if all(jobs_now[x["serverJobId"]]["status"] == "completed" for x in (j1, j2, j3)):
                break
            await asyncio.sleep(0.04)

        jobs_final = {j["serverJobId"]: j for j in jq.list_jobs()}
        for x, exp_n in ((j1, 4), (j2, 3), (j3, 3)):
            st = jobs_final[x["serverJobId"]]
            assert st["status"] == "completed", f"Job {x['clientJobId']} chưa hoàn thành: {st}"
            assert st["doneChunks"] == exp_n

        # Kiểm tra j3 thực sự đã xen ngang hoàn tất TRƯỚC khi j1 chạy câu cuối cùng!
        j3_last_pos = max(i for i, (cid, _) in enumerate(execution_order) if cid == "client_j3")
        j1_last_pos = max(i for i, (cid, _) in enumerate(execution_order) if cid == "client_j1")
        assert j3_last_pos < j1_last_pos, f"Prioritize preemption không xen ngang j1: {execution_order}"

        # 3. Gọi /sync?from_chunk=0 kéo bù 100% chunk trong < 3s
        t_sync = time.perf_counter()
        sync_res = jq.sync_chunks(j1["serverJobId"], from_chunk=0)
        sync_dt = time.perf_counter() - t_sync
        assert sync_res["ok"] is True and len(sync_res["chunks"]) == 4
        assert all(len(base64.b64decode(c["wav_b64"])) > 100 for c in sync_res["chunks"])
        assert sync_dt < 3.0, f"Sync quá chậm: {sync_dt:.2f}s"

        # 4. Xóa artifacts trên đĩa
        del_res = jq.delete_artifacts(j1["serverJobId"])
        assert del_res["removedFiles"] == 4
        assert not (tmp_dir / j1["serverJobId"]).exists()

        # 5. Kiểm tra Startup Recovery (tác vụ đang running khi tắt máy -> chuyển về queued)
        if jq._runner_task and not jq._runner_task.done():
            jq._runner_task.cancel()
            try:
                await jq._runner_task
            except BaseException:
                pass
        with jq._connect() as conn:
            conn.execute("UPDATE voice_jobs SET status = 'running' WHERE server_job_id = ?", (j2["serverJobId"],))
        rec_info = jq.recover_on_startup(max_age_days=7.0)
        assert rec_info["recovered_jobs"] == 1
        assert jq.get_job(j2["serverJobId"])["status"] == "queued"

        print(f"[PASS] Gate G11 — Autonomous SQLite Queue (3 jobs, disconnect survival, prioritize preemption, sync={sync_dt*1000:.1f} ms, recovery)")
        print("ALL_WAVE3_V236_BACKEND_GATE_G11_100_PASS")


if __name__ == "__main__":
    asyncio.run(_run_gate_g11_tests())
