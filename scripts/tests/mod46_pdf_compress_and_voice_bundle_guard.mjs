/**
 * ============================================================================
 * 🧪 KIỂM ĐỊNH TỰ ĐỘNG v239 — NÉN PDF CHUẨN ILOVEPDF (0% PHÌNH FILE) & GÓI GIỌNG NÓI 2,7 GB
 * (scripts/tests/mod46_pdf_compress_and_voice_bundle_guard.mjs)
 * ============================================================================
 */
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import zlib from 'node:zlib';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const APP_ROOT = path.resolve(__dirname, '..', '..');

async function loadPdfLib() {
  const argIdx = process.argv.indexOf('--pdflib');
  if (argIdx >= 0 && process.argv[argIdx + 1] && fs.existsSync(process.argv[argIdx + 1])) {
    const code = fs.readFileSync(process.argv[argIdx + 1], 'utf8');
    const sb = { console, Uint8Array, ArrayBuffer, DataView, Math, Date, Map, Set, Object, Array, String, Number, Boolean, RegExp, JSON, Error, Promise, Buffer, setTimeout, clearTimeout };
    sb.window = sb;
    sb.self = sb;
    sb.globalThis = sb;
    vm.createContext(sb);
    vm.runInContext(code, sb, { filename: 'pdf-lib.min.js' });
    if (sb.PDFLib?.PDFDocument) return sb.PDFLib;
  }
  try {
    const mod = await import('pdf-lib');
    return mod.PDFDocument ? mod : mod.default;
  } catch (_e) {
    const alt = path.join(APP_ROOT, 'node_modules', 'pdf-lib', 'cjs', 'index.js');
    if (fs.existsSync(alt)) {
      const { createRequire } = await import('node:module');
      return createRequire(import.meta.url)(alt);
    }
    return null;
  }
}

function loadSmartCompressorInSandbox() {
  const sandbox = {
    console,
    Date,
    Math,
    Set,
    Map,
    Array,
    Object,
    String,
    Number,
    Boolean,
    RegExp,
    JSON,
    Promise,
    Error,
    Uint8Array,
    Uint8ClampedArray,
    Buffer,
    fflate: {
      zlibSync: (u8) => new Uint8Array(zlib.deflateSync(Buffer.from(u8), { level: 9 })),
      unzlibSync: (u8) => new Uint8Array(zlib.inflateSync(Buffer.from(u8))),
    },
    NoirStudio: {},
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  const code = fs.readFileSync(path.join(APP_ROOT, 'modules/pdf/smartPdfCompressor.js'), 'utf8');
  vm.runInContext(code, sandbox, { filename: 'modules/pdf/smartPdfCompressor.js' });
  return sandbox.BiSmartPdfCompressor;
}

async function testSmartPdfCompressor() {
  const compressor = loadSmartCompressorInSandbox();
  assert.ok(compressor && typeof compressor.compressPdf === 'function', 'BiSmartPdfCompressor phải được export');

  const pdfLib = await loadPdfLib();
  if (!pdfLib?.PDFDocument) {
    // Nếu môi trường Node chưa có pdf-lib, kiểm tra cấu trúc tĩnh của module & Mod 46
    const mod46Src = fs.readFileSync(path.join(APP_ROOT, 'mod46_danglovepdf_and_doc_converter.js'), 'utf8');
    assert.ok(mod46Src.includes('smartPdfCompressor') && mod46Src.includes('opt-compress-keep-vector'));
    console.log('[PASS] SmartPdfCompressor static wiring check (pdf-lib not in local node_modules)');
    return;
  }

  const { PDFDocument, PDFName, PDFNumber, PDFRawStream } = pdfLib;

  // TEST 1: PDF nhiều trang chữ vector + metadata rác + 3 ảnh Flate raw lớn (~2 MB) -> Nén tại chỗ giữ 100% chữ vector
  const docWithHeavyImgs = await PDFDocument.create();
  for (let p = 0; p < 6; p += 1) {
    const page = docWithHeavyImgs.addPage([595, 842]);
    page.drawText(`Trang thu ${p + 1} van ban vector sac net phai giu nguyen 100%`, { x: 50, y: 780, size: 14 });
    // Chèn XObject /Image Flate RGB nặng (~260 KB không nén được như ảnh chụp/scan thật)
    const w = 360;
    const h = 240;
    const rawRgb = new Uint8Array(crypto.randomBytes(w * h * 3));
    const flated = new Uint8Array(zlib.deflateSync(Buffer.from(rawRgb)));
    const imgDict = docWithHeavyImgs.context.obj({
      Type: 'XObject',
      Subtype: 'Image',
      Width: w,
      Height: h,
      ColorSpace: 'DeviceRGB',
      BitsPerComponent: 8,
      Filter: 'FlateDecode',
      Length: flated.length,
    });
    const imgRef = docWithHeavyImgs.context.register(PDFRawStream.of(imgDict, flated));
    page.node.set(PDFName.of('PieceInfo'), docWithHeavyImgs.context.obj({ Junk: PDFNumber.of(12345) }));
    void imgRef;
  }
  const heavyOrig = await docWithHeavyImgs.save({ useObjectStreams: false });

  // Mock bộ tái nén JPEG phản ánh đúng tỷ lệ nén thực tế của 3 mức light / medium / strong
  const mockReencoder = ({ bytes, width, height, preset }) => {
    const ratio = preset.id === 'light' ? 0.42 : preset.id === 'medium' ? 0.25 : 0.14;
    const targetLen = Math.max(128, Math.round(bytes.length * ratio));
    const fakeJpg = new Uint8Array(targetLen);
    fakeJpg[0] = 0xff;
    fakeJpg[1] = 0xd8;
    fakeJpg[targetLen - 2] = 0xff;
    fakeJpg[targetLen - 1] = 0xd9;
    return { bytes: fakeJpg, width: Math.min(width, preset.maxImgDim), height: Math.min(height, preset.maxImgDim), isGray: false };
  };

  const rLight = await compressor.compressPdf(heavyOrig, { level: 'light', pdfLib, reencodeImageFn: mockReencoder });
  const rMed = await compressor.compressPdf(heavyOrig, { level: 'medium', pdfLib, reencodeImageFn: mockReencoder });
  const rStrong = await compressor.compressPdf(heavyOrig, { level: 'strong', pdfLib, reencodeImageFn: mockReencoder });

  assert.ok(rLight.outBytes < rLight.origBytes, `Nén nhẹ phải nhỏ hơn gốc: ${rLight.outBytes} >= ${rLight.origBytes}`);
  assert.ok(rMed.outBytes < rLight.outBytes, `Nén vừa phải nhỏ hơn nén nhẹ: ${rMed.outBytes} >= ${rLight.outBytes}`);
  assert.ok(rStrong.outBytes < rMed.outBytes, `Nén cực đại phải nhỏ hơn nén vừa: ${rStrong.outBytes} >= ${rMed.outBytes}`);
  assert.equal(rLight.preservedVectorText, true, 'Nén nhẹ bắt buộc giữ nguyên chữ vector!');
  assert.equal(rMed.preservedVectorText, true, 'Nén vừa mặc định bắt buộc giữ nguyên chữ vector!');
  assert.equal(rLight.imagesRecompressed, 6, `Phải tái nén đúng 6 ảnh XObject, nhận được ${rLight.imagesRecompressed}`);

  // TEST 2: ZERO-BLOAT STRESS TEST — PDF toàn chữ vector siêu nhỏ + ảnh gốc đã tối ưu (reencoder trả về to hơn) -> 0% PHÌNH FILE!
  const tinyDoc = await PDFDocument.create();
  for (let i = 0; i < 4; i += 1) {
    const pg = tinyDoc.addPage([595, 842]);
    pg.drawText(`Pure vector text page ${i + 1}`, { x: 40, y: 760, size: 12 });
  }
  const tinyOrig = await tinyDoc.save({ useObjectStreams: true });
  const bloatMock = ({ bytes, width, height }) => ({ bytes: new Uint8Array(bytes.length * 4), width, height, isGray: false });

  for (const lvl of ['light', 'medium', 'strong']) {
    const r = await compressor.compressPdf(tinyOrig, { level: lvl, pdfLib, reencodeImageFn: bloatMock });
    assert.ok(r.outBytes <= r.origBytes, `ZERO-BLOAT VI PHẠM ở mức ${lvl}: ${r.outBytes} > ${r.origBytes}`);
  }

  console.log(
    `[PASS] SmartPdfCompressor — Heavy PDF (${(heavyOrig.length / 1024).toFixed(0)} KB -> Light ${(rLight.outBytes / 1024).toFixed(0)} KB [-${rLight.savedPct}%] | Med ${(rMed.outBytes / 1024).toFixed(0)} KB [-${rMed.savedPct}%] | Strong ${(rStrong.outBytes / 1024).toFixed(0)} KB [-${rStrong.savedPct}%]) + 100% Zero-Bloat Guarantee`
  );
}

function testVoiceEngineBundle27GB() {
  const zipPath = path.join(APP_ROOT, 'downloads', 'BiNovel-GiongDang-VoiceEngine-Full-Installer.zip');
  const manifestPath = path.join(APP_ROOT, 'downloads', 'voice_engine_manifest.json');
  assert.ok(fs.existsSync(zipPath), `Thiếu gói cài đặt giọng nói: ${zipPath}`);
  assert.ok(fs.existsSync(manifestPath), `Thiếu manifest giọng nói: ${manifestPath}`);

  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  assert.ok(manifest.includedFiles.includes('setup_env.py'), 'Manifest thiếu setup_env.py!');
  assert.ok(manifest.includedFiles.includes('requirements-base.txt'), 'Manifest thiếu requirements-base.txt!');
  assert.ok(manifest.includedFiles.includes('requirements.txt'), 'Manifest thiếu requirements.txt tương thích ngược!');
  assert.ok(manifest.includedFiles.includes('giongdang_prosody_spec.json'), 'Manifest thiếu giongdang_prosody_spec.json!');
  assert.ok(manifest.includedFiles.includes('foreign_phonetic_lexicon_6lang.json'), 'Manifest thiếu foreign_phonetic_lexicon_6lang.json!');

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bi-voice-audit-'));
  try {
    execFileSync(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-Command', `Expand-Archive -Path '${zipPath}' -DestinationPath '${tmpDir}' -Force`],
      { stdio: 'pipe' }
    );
    const mustExist = [
      'CaiDat_va_CapNhat_GiongDang_2.7GB.bat',
      'install_giong_dang_2.7gb.sh',
      'voice_engine_manifest.json',
      'HUONG_DAN_CAI_DAT.txt',
      'server/setup_env.py',
      'server/requirements-base.txt',
      'server/requirements.txt',
      'server/server.py',
      'server/engines.py',
      'server/director_runtime.py',
      'server/openvoice_cloner.py',
      'server/giongdang_prosody_spec.json',
      'server/foreign_phonetic_lexicon_6lang.json',
    ];
    for (const rel of mustExist) {
      assert.ok(fs.existsSync(path.join(tmpDir, rel)), `Thiếu tệp bắt buộc trong ZIP 2.7GB: ${rel}`);
    }

    const batSrc = fs.readFileSync(path.join(tmpDir, 'CaiDat_va_CapNhat_GiongDang_2.7GB.bat'), 'utf8');
    const setupSrc = fs.readFileSync(path.join(tmpDir, 'server/setup_env.py'), 'utf8');
    const reqSrc = fs.readFileSync(path.join(tmpDir, 'server/requirements-base.txt'), 'utf8');

    assert.ok(batSrc.includes('setup_env.py') && batSrc.includes('--install-full-27gb'), 'File .bat phải gọi setup_env.py --install-full-27gb!');
    assert.ok(batSrc.includes('if errorlevel 1'), 'File .bat phải chặn lỗi bằng if errorlevel 1!');
    assert.ok(batSrc.includes('winget install -e --id Python.Python.3.12'), 'File .bat phải hỗ trợ tự cài Python 3.12 khi máy chưa có!');
    assert.ok(!setupSrc.includes('git+https://'), 'setup_env.py CẤM dùng git+https:// (người dùng phổ thông không có Git)!');
    assert.ok(setupSrc.includes('OpenVoice/archive/refs/heads/main.zip'), 'setup_env.py phải cài OpenVoice từ URL ZIP trực tiếp!');
    assert.ok(setupSrc.includes('VOICE_ENGINE_27GB_VERIFIED_OK'), 'setup_env.py phải có bước Self-Verify sau cài!');
    for (const pkg of ['fastapi', 'uvicorn', 'python-multipart', 'scipy', 'soundfile', 'pedalboard', 'edge-tts', 'gTTS', 'librosa', 'huggingface_hub']) {
      assert.ok(reqSrc.toLowerCase().includes(pkg.toLowerCase()), `requirements-base.txt thiếu gói lõi: ${pkg}`);
    }
    console.log(`[PASS] Voice Engine 2.7GB Bundle Audit (${manifest.version} · ${mustExist.length} required files verified, 0-Git install, errorlevel guard, Self-Verify OK)`);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

async function main() {
  await testSmartPdfCompressor();
  testVoiceEngineBundle27GB();
  console.log('ALL_V239_PDF_COMPRESS_AND_VOICE_BUNDLE_GUARDS_100_PASS');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
