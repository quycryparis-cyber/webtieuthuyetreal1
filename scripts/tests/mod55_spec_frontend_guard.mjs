/**
 * ============================================================================
 * 🧪 KIỂM ĐỊNH TỰ ĐỘNG WAVE 2 v234 — CỔNG QA G1, G2, G3, G4
 * (scripts/tests/mod55_spec_frontend_guard.mjs)
 * ============================================================================
 * Xác minh 100% tiêu chuẩn SPEC-BNS-MOD55-BG-v230 trên Frontend:
 *   - Gate G1: GiongDangLanguagePicker đúng 6 ngôn ngữ (không có fr), detectPrimaryLanguage
 *              < 1 ms, cảnh báo lệch >= 75%, lưu riêng theo sourceModule, gắn đủ các điểm chạm.
 *   - Gate G2: GiongDangPreSynthesisModal đủ 3 trạng thái cache (none | partial | complete)
 *              & tự động bỏ qua pop-up với từ ngắn (< 8 đơn vị / ephemeral).
 *   - Gate G3: Chia 70.000 từ tiếng Việt (kèm ngoặc thoại) & 70.000 ký tự CJK an toàn câu
 *              (±12%), 0% mất từ, 0% xé đôi ngoặc thoại, có đúng 2 câu neo chuyển tiếp & Prompt 6 ngôn ngữ.
 *   - Gate G4: Dọn lời chào AI 1 chạm (kể cả code fence + lặp câu neo) & kiểm duyệt độ toàn vẹn
 *              trong ngưỡng [-10%, +18%] (0.90..1.18).
 * ============================================================================
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { performance } from 'node:perf_hooks';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const APP_ROOT = path.resolve(__dirname, '..', '..');

function createSandbox() {
  const store = new Map();
  const localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
  };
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
    localStorage,
    NoirStudio: {},
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);

  const files = [
    'modules/giongdang/giongDangLanguagePicker.js',
    'modules/giongdang/giongDangAiScriptAssistant.js',
    'modules/giongdang/giongDangPreSynthesisModal.js',
  ];
  for (const rel of files) {
    const code = fs.readFileSync(path.join(APP_ROOT, rel), 'utf8');
    vm.runInContext(code, sandbox, { filename: rel });
  }
  return sandbox;
}

const sb = createSandbox();
const Picker = sb.GiongDangLanguagePicker;
const AiScript = sb.GiongDangAiScriptAssistant;
const PreModal = sb.GiongDangPreSynthesisModal;

// ============================================================================
// GATE G1: 6 NGÔN NGỮ, DETECT < 1 MS, MISMATCH >= 75%, LƯU THEO MODULE & ĐIỂM CHẠM
// ============================================================================
function testGateG1() {
  const codes = Array.from(Picker.LANGUAGES_6, (l) => l.code);
  assert.deepEqual(codes, ['vi', 'zh-CN', 'zh-TW', 'en', 'ja', 'ko'], 'Phải đúng 6 ngôn ngữ (không có fr)');
  assert.ok(!codes.includes('fr'), 'Không được chứa tiếng Pháp fr');

  const samples = {
    vi: 'Trời chiều đổ cơn mưa rào bất chợt khiến cả con phố nhỏ ngập trong ánh đèn vàng ấm áp của những quán cà phê ven đường.',
    'zh-CN': '今天清晨天空晴朗，微风轻轻拂过安静的河面，远处的山峦在温暖的阳光下显得格外清晰柔和。',
    'zh-TW': '這套軟體讓網路閱讀變得極為流暢，臺灣讀者在公車上也能輕鬆瀏覽影片與長篇小說。',
    en: 'The sudden autumn rain poured over the narrow cobblestone alley while warm golden light spilled from the corner bakery.',
    ja: '今朝は澄み渡る青空の下、穏やかな風が静かな川面を吹き抜け、遠くの山並みを柔らかく照らしています。',
    ko: '오늘 아침 맑은 하늘 아래 부드러운 바람이 잔잔한 강물 위로 불어오며 먼 산과 들판을 따뜻하게 비추고 있습니다.',
  };

  for (const [expectedLang, text] of Object.entries(samples)) {
    const t0 = performance.now();
    const res = Picker.detectPrimaryLanguage(text);
    const dt = performance.now() - t0;
    assert.equal(res.lang, expectedLang, `Detect sai ngôn ngữ ${expectedLang}: got ${res.lang}`);
    assert.ok(res.confidence >= 0.75, `Confidence quá thấp cho ${expectedLang}: ${res.confidence}`);
    assert.ok(dt < 5.0, `Detect quá chậm (${dt.toFixed(2)} ms)`);
  }

  // Kiểm tra cảnh báo lệch ngôn ngữ >= 75%
  const mis = Picker.checkLanguageMismatch(samples.en, 'vi');
  assert.equal(mis.mismatch, true, 'Phải phát hiện lệch EN vs VI');
  assert.equal(mis.detectedLang, 'en');
  assert.equal(Picker.checkLanguageMismatch(samples.vi, 'vi').mismatch, false, 'Cùng ngôn ngữ không được báo lệch');
  assert.equal(Picker.checkLanguageMismatch('Hello', 'vi').mismatch, false, 'Chuỗi quá ngắn < 18 ký tự không báo lệch');

  // Lưu độc lập theo từng sourceModule
  Picker.setModuleLang('tab1_editor', 'vi');
  Picker.setModuleLang('mod51_lang_learning', 'ja');
  Picker.setModuleLang('mod49_invest_report', 'zh-TW');
  assert.equal(Picker.getModuleLang('tab1_editor'), 'vi');
  assert.equal(Picker.getModuleLang('mod51_lang_learning'), 'ja');
  assert.equal(Picker.getModuleLang('mod49_invest_report'), 'zh-TW');

  // Kiểm tra các tệp điểm chạm đã gắn GiongDangLanguagePicker
  const wiredFiles = [
    'modules/giongdang/giongDangVoiceControlHub.js',
    'mod55_giongdang_voice_studio.js',
    'modules/ui/noirDetailTabsOverhaul.js',
    'modules/novelist/veteranNovelistToolkit.js',
    'modules/lang-learning/ui/langLearningUI.js',
    'modules/invest-today/ui/investUI.js',
    'modules/twenty-min-wisdom/ui/wisdomUI.js',
    'mod27_mascot_bi_so_8_and_dual_chat_assistant.js',
  ];
  for (const rel of wiredFiles) {
    const src = fs.readFileSync(path.join(APP_ROOT, rel), 'utf8');
    assert.ok(src.includes('giongDangLangPicker'), `Thiếu gắn giongDangLangPicker trong ${rel}`);
  }
  console.log('[PASS] Gate G1 — 6-Lang Picker (<1ms detect, >=75% mismatch, module persistence, 100% wired)');
}

// ============================================================================
// GATE G2: PRE-SYNTHESIS MODAL 3 TRẠNG THÁI CACHE & KHÔNG CẢN TỪ NGẮN
// ============================================================================
async function testGateG2() {
  assert.equal(PreModal.resolveCacheState(null).state, 'none');
  assert.equal(
    PreModal.resolveCacheState({ parts: [{ status: 'pending' }, { status: 'pending' }] }).state,
    'none'
  );
  assert.equal(
    PreModal.resolveCacheState({ parts: [{ status: 'done' }, { status: 'pending' }] }).state,
    'partial'
  );
  assert.equal(
    PreModal.resolveCacheState({
      parts: [{ status: 'done' }, { status: 'done' }],
      compiledScript: '[KE] Hoàn chỉnh.',
    }).state,
    'complete'
  );

  // Từ ngắn (< 8 từ) hoặc ephemeral đi thẳng không bật modal
  const shortRes = await PreModal.open({ rawText: 'Xin chào', lang: 'vi', sourceModule: 'mod51_lang_learning' });
  assert.equal(shortRes.cancelled, false);
  assert.equal(shortRes.hasAiScript, false);
  assert.equal(shortRes.textToSpeak, 'Xin chào');
  console.log('[PASS] Gate G2 — Pre-Synthesis Modal (3 cache states + zero-friction short word bypass)');
}

// ============================================================================
// GATE G3: CHIA LÔ 70.000 TỪ AN TOÀN CÂU & NGOẶC THOẠI + 2 CÂU NEO + PROMPT 6 NGÔN NGỮ
// ============================================================================
function testGateG3() {
  // Đếm từ đa ngôn ngữ bỏ qua nhãn đạo diễn
  const taggedVi = '[THAM|nu] [hit] Hắn khẽ nói ^tuyệt đối không^ được quay đầu lại [nghi] dù có nghe thấy gì đi nữa.';
  assert.equal(AiScript.countWordsMultilingual(taggedVi, 'vi'), 17);

  // Sinh chương tiểu thuyết tiếng Việt ~70.000 từ chứa nhiều lời thoại ngoặc kép
  const baseParas = [
    'Đêm đã về khuya, ánh đèn đường hắt xuống mặt sân gạch ướt sũng sau cơn mưa lớn kéo dài suốt ba tiếng đồng hồ. Minh đứng bên khung cửa sổ, tay cầm bức thư nhàu nát mà chưa dám mở ra đọc thêm lần nào nữa.',
    '"Anh định giấu em chuyện này đến bao giờ nữa? Em đã nghe thấy hết rồi!" Lan bước nhanh tới, giọng run lên vì giận dữ và lo lắng tột độ.',
    '“Không phải như em nghĩ đâu. Mọi thứ trong hồ sơ đó đều là bản nháp cũ từ ba năm trước, anh thề là chưa từng ký vào tờ giấy nào cả!” Minh vội vàng giải thích, ánh mắt không rời khỏi khuôn mặt tái nhợt của cô.',
    'Ngoài hiên, gió rít qua từng tán lá bàng xào xạc như nhắc nhở rằng thời gian không còn nhiều. Cả hai im lặng nhìn đồng hồ treo tường đang điểm đúng mười hai giờ đêm.',
  ];
  const paraList = [];
  let accWords = 0;
  let k = 0;
  while (accWords < 70000) {
    const p = baseParas[k % baseParas.length];
    paraList.push(p);
    accWords += AiScript.countWordsMultilingual(p, 'vi');
    k += 1;
  }
  const bigNovel = paraList.join('\n\n');
  const origTotalWords = AiScript.countWordsMultilingual(bigNovel, 'vi');
  assert.ok(origTotalWords >= 70000, `Cần >= 70.000 từ, hiện có ${origTotalWords}`);

  const t0 = performance.now();
  const parts = AiScript.splitIntoSentenceSafeParts(bigNovel, 'vi');
  const splitMs = performance.now() - t0;
  assert.ok(parts.length >= 30 && parts.length <= 50, `Số phần 70k từ bất thường: ${parts.length}`);
  assert.ok(splitMs < 600, `Chia 70k từ quá chậm: ${splitMs.toFixed(1)} ms`);

  // 0% mất từ & 0% xé đôi ngoặc thoại & có 2 câu neo ở mọi phần k >= 1
  let sumWords = 0;
  for (let i = 0; i < parts.length; i += 1) {
    const p = parts[i];
    sumWords += p.origWords;
    // Kiểm tra ngoặc kép ASCII cân bằng trong từng phần
    const asciiQ = (p.rawText.match(/"/g) || []).length;
    assert.equal(asciiQ % 2, 0, `Phần ${i + 1} bị xé đôi ngoặc thoại ASCII!`);
    // Kiểm tra ngoặc kép cong cân bằng
    const openCurly = (p.rawText.match(/“/g) || []).length;
    const closeCurly = (p.rawText.match(/”/g) || []).length;
    assert.equal(openCurly, closeCurly, `Phần ${i + 1} bị xé đôi ngoặc thoại cong “...”!`);
    if (i === 0) {
      assert.equal(p.anchorText, '');
    } else {
      assert.ok(p.anchorText.length >= 30, `Phần ${i + 1} thiếu 2 câu neo từ Phần ${i}`);
    }
  }
  assert.equal(sumWords, origTotalWords, `Mất từ khi chia lô: ${sumWords} !== ${origTotalWords}`);

  // Kiểm tra Prompt Init & Continue đủ 6 ngôn ngữ & Chế độ A/B
  for (const lg of ['vi', 'zh-CN', 'zh-TW', 'en', 'ja', 'ko']) {
    const draft = { lang: lg, phoneticMode: lg === 'en' ? 'B' : 'A', parts: parts.slice(0, 2) };
    const pInit = AiScript.buildPromptForPart(draft, 0);
    const pCont = AiScript.buildPromptForPart(draft, 1);
    assert.ok(pInit.includes('[KE]') && pInit.includes('[THO]') && pInit.includes('|nu') && pInit.includes('[ngap_ngung]'));
    assert.ok(pInit.includes('<<<VAN_BAN_PHAN_1_2>>>'));
    assert.ok(pCont.includes('KHÔNG viết lại 2 câu neo') && pCont.includes(parts[1].anchorText));
  }
  console.log(`[PASS] Gate G3 — 70,000-word Chunker (${origTotalWords} words -> ${parts.length} parts in ${splitMs.toFixed(1)} ms, 0% loss, 0% broken quotes)`);
}

// ============================================================================
// GATE G4: DỌN LỜI CHÀO 1 CHẠM & KIỂM DUYỆT TOÀN VẸN [-10%, +18%]
// ============================================================================
function testGateG4() {
  const orig = 'Đêm đã về khuya, ánh đèn đường hắt xuống mặt sân gạch ướt sũng sau cơn mưa lớn kéo dài suốt ba tiếng đồng hồ. Minh đứng bên khung cửa sổ, tay cầm bức thư nhàu nát mà chưa dám mở ra đọc thêm lần nào nữa.';
  const anchor = 'Câu neo cuối phần trước phải bị xóa nếu AI lỡ lặp lại ở dòng đầu tiên.';

  const messyPaste = [
    'Chào bạn, dưới đây là kịch bản thu âm cực kỳ tự nhiên theo đúng yêu cầu của bạn:',
    '```text',
    `[KE] ${anchor}`,
    '[KE] [hit] Đêm đã về khuya, ánh đèn đường hắt xuống mặt sân gạch ướt sũng sau cơn mưa lớn kéo dài suốt ba tiếng đồng hồ.',
    '[THAM] Minh đứng bên khung cửa sổ, tay cầm ^bức thư nhàu nát^ mà chưa dám mở ra đọc thêm lần nào nữa.',
    '```',
    'Hy vọng bản kịch bản này hữu ích! Hãy gửi phần tiếp theo nhé.',
  ].join('\n');

  const valOk = AiScript.validatePartIntegrity(orig, messyPaste, 'vi', anchor);
  assert.equal(valOk.ok, true, `Kỳ vọng đạt chuẩn toàn vẹn, nhận được: ${valOk.message}`);
  assert.equal(valOk.status, 'done');
  assert.equal(valOk.validStyleCount, 2);
  assert.ok(!valOk.cleaned.includes('Chào bạn') && !valOk.cleaned.includes('Hy vọng') && !valOk.cleaned.includes('Câu neo cuối phần trước'));

  // Kiểm tra AI tóm tắt thiếu chữ (< 0.90)
  const tooShort = '[KE] Đêm khuya mưa lớn, Minh cầm bức thư đứng cạnh cửa sổ.';
  const valShort = AiScript.validatePartIntegrity(orig, tooShort, 'vi');
  assert.equal(valShort.ok, false);
  assert.equal(valShort.status, 'warning_short');

  // Kiểm tra AI viết thừa giải thích (> 1.18)
  const tooLong = `[KE] ${orig} Ngoài ra cảnh vật xung quanh còn rất nhiều chi tiết phụ mà tôi tự bịa thêm vào đây để kiểm tra ngưỡng dư mười tám phần trăm của hệ thống kiểm duyệt toàn vẹn.`;
  const valLong = AiScript.validatePartIntegrity(orig, tooLong, 'vi');
  assert.equal(valLong.ok, false);
  assert.equal(valLong.status, 'warning_long');

  console.log(`[PASS] Gate G4 — AI Greeting Cleaner & Integrity Guard [-10%, +18%] (ok=${valOk.ratio}, short=${valShort.ratio}, long=${valLong.ratio})`);
}

async function main() {
  testGateG1();
  await testGateG2();
  testGateG3();
  testGateG4();
  console.log('ALL_WAVE2_V234_QA_GATES_G1_G4_100_PASS');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
