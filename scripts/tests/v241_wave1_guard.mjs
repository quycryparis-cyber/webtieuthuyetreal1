/**
 * ============================================================================
 * 🧪 KIỂM ĐỊNH ĐỢT 1 (v241) — RAM ĐỘNG, SONG SONG THẬT, GIỌNG SẠCH,
 *    0-.BAT EXE, THƯ MỤC THẬT & TẢI APP iOS (.mobileconfig)
 * (scripts/tests/v241_wave1_guard.mjs)
 * ============================================================================
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..', '..');

const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

// 1. RAM động & song song thật (không còn khóa cứng 1300/1100 MB hay 1 luồng OpenVoice!)
const memPy = read('scripts/giong-dang-server/memory_telemetry.py');
assert.ok(memPy.includes('compute_dynamic_ram_budget_mb'), 'memory_telemetry.py phải tính ngân sách RAM động thực tế');
assert.ok(memPy.includes('normal_concurrency: int = 6') && memPy.includes('max_concurrency: int = 8'), 'Edge-TTS concurrency phải nằm trong ngưỡng tối ưu 6–8 luồng tránh 1006 Microsoft');

const engPy = read('scripts/giong-dang-server/engines.py');
assert.ok(!engPy.includes('ThreadPoolExecutor(max_workers=1'), 'Cấm khóa OpenVoice ở 1 worker duy nhất');
assert.ok(engPy.includes('ov2_workers = min(4, max(2'), 'OpenVoice v2 phải chạy pool đa luồng');
assert.ok(engPy.includes('asyncio.gather(*[_fetch_one_sub'), 'Các mảnh sub_segments phải tải song song bằng asyncio.gather');
assert.ok(!engPy.includes('force_gtts=(attempt == qa_max_retries - 1)'), 'Cấm ép force_gtts giọng nữ khi retry giọng nam');

const orchJs = read('modules/giongdang/giongDangJobOrchestrator.js');
assert.ok(!orchJs.includes('for (let retryN = 1; retryN <= 2 && !job.cancelled'), 'Cấm vòng lặp retry lồng nhau khóa reader NDJSON phía Client');
assert.ok(orchJs.includes('ram_cap_dynamic_mb'), 'Orchestrator phải đọc trần RAM động thực tế từ Server');

// 2. Khôi phục chất giọng thật trong trẻo (0 bass boom, 0 hạ pitch -18Hz, 0 trích src_se từ mảnh 1.8s)
const ov2Py = read('scripts/giong-dang-server/openvoice_cloner.py');
assert.ok(ov2Py.includes('src_se_v241_'), 'openvoice_cloner.py phải dùng khóa cache src_se_v241 mới sạch');
assert.ok(!ov2Py.includes('seg_dur >= 1.8'), 'Cấm lưu đĩa src_se từ mảnh câu siêu ngắn 1.8s');
assert.ok(ov2Py.includes('bi_ov2_styles_v241'), 'Tự nâng cấp speaker_embedding_ov2.pth cũ sang 3 vector sạch v241');

const pipePy = read('scripts/giong-dang-server/audio_pipeline.py');
assert.ok(pipePy.includes('low_shelf_db: float = 0.0') && pipePy.includes('apply_bass_shelf: bool = False'), 'EQ Master phải tắt bass shelf mặc định để hết ồm tiếng');

// 3. Trình khởi chạy nền Windows 0-.bat (BiNovelVoiceEngine.exe thật có header PE 'MZ')
const exePath = path.join(ROOT, 'scripts/giong-dang-server/BiNovelVoiceEngine.exe');
assert.ok(fs.existsSync(exePath), 'BiNovelVoiceEngine.exe phải được biên dịch sẵn');
const exeBytes = fs.readFileSync(exePath);
assert.equal(exeBytes[0], 0x4d, 'BiNovelVoiceEngine.exe phải có PE header MZ');
assert.equal(exeBytes[1], 0x5a, 'BiNovelVoiceEngine.exe phải có PE header MZ');
assert.ok(exeBytes.length >= 8192, 'BiNovelVoiceEngine.exe phải có dung lượng hợp lệ');

// 4. Thư mục hệ thống thật (0 OPFS ảo 00_App_Dang/piper + có BiRealFolderPlugin.java Android SAF)
const mod05 = read('mod05_local_filesystem_and_folder_sync.js');
assert.ok(!mod05.includes('opfsRoot.entries()'), 'mod05 cấm quét thư mục ảo OPFS hiển thị như thư mục thật');
assert.ok(mod05.includes("startIn: 'documents'"), 'Desktop showDirectoryPicker phải mở thẳng hệ thống');
assert.ok(mod05.includes('BiRealFolder'), 'mod05 phải nối Android SAF BiRealFolderPlugin');
const javaSaf = read('scripts/android-native/BiRealFolderPlugin.java');
assert.ok(javaSaf.includes('ACTION_OPEN_DOCUMENT_TREE') && javaSaf.includes('takePersistableUriPermission'), 'BiRealFolderPlugin.java phải dùng Android SAF chuẩn');

// 5. Vá tải Web App iOS (.mobileconfig MIME application/x-apple-aspen-config)
const dlHub = read('modules/ui/appDownloadHubModal.js');
assert.ok(dlHub.includes('application/x-apple-aspen-config'), 'Nút tải iOS phải đóng gói đúng MIME Apple application/x-apple-aspen-config');
assert.ok(dlHub.includes('btn-v241-ios-download-mobileconfig'), 'Modal tải iOS phải có nút tải thật .mobileconfig');

console.log('ALL_V241_WAVE1_GUARDS_100_PASS');
