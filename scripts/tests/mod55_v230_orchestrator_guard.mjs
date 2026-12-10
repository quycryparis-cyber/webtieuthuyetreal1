import fs from 'node:fs';
import vm from 'node:vm';

function assert(cond, msg) {
  if (!cond) throw new Error('ASSERT_FAIL: ' + msg);
  console.log('PASS:', msg);
}

const code = fs.readFileSync(
  'd:/1. VƯỢT KHÓ LIGHT NOVEL/Code/Code true/modules/giongdang/giongDangJobOrchestrator.js',
  'utf8'
);

const sandbox = {
  window: {},
  globalThis: {},
  console,
  Math,
  Date,
  Int16Array,
  Uint8Array,
  Float32Array,
  ArrayBuffer,
  Map,
  Set,
  Promise,
  RegExp,
  URLSearchParams,
  setTimeout,
  clearTimeout,
  navigator: { hardwareConcurrency: 8, deviceMemory: 16, userAgent: 'Mozilla/5.0 (Windows NT 10.0)' },
  localStorage: {
    getItem: () => JSON.stringify({ enableRoleAndEmotionAnchors: true, enableChunkAutoQa: true }),
    setItem: () => {},
  },
};
sandbox.window = sandbox;
sandbox.globalThis = sandbox;
vm.runInNewContext(code, sandbox);

const orch = sandbox.NoirStudio.giongDangOrchestrator;
assert(Boolean(orch), 'Orchestrator loaded in VM');

// 1. Speaker Attribution Regex (strips bare trailing tags from speakText without mutating rawText)
const m1 = orch.extractDialogueSpeakerMeta('"Đưa tôi xem tờ hóa đơn này một chút." — chị Hoa.', 'neutral_warm');
assert(m1.strippedTag === true && m1.speakerGender === 'female' && !m1.cleanText.includes('chị Hoa'), `T1.1 Strip bare female tag -> ${JSON.stringify(m1)}`);

const m2 = orch.extractDialogueSpeakerMeta('"Anh gửi bản vẽ chưa?" (cô kế toán)', 'question_open');
assert(m2.strippedTag === true && m2.speakerGender === 'female' && !m2.cleanText.includes('kế toán'), `T1.2 Strip bracket female tag -> ${JSON.stringify(m2)}`);

const m3 = orch.extractDialogueSpeakerMeta('"Lên xe đi nhanh lên!" — anh Minh.', 'dramatic_urgent');
assert(m3.strippedTag === true && m3.speakerGender === 'male' && m3.seStyle === 'intense' && !m3.cleanText.includes('anh Minh'), `T1.3 Strip bare male tag + intense -> ${JSON.stringify(m3)}`);

const m4 = orch.extractDialogueSpeakerMeta('"Anh đi đâu thế?" — chị Hoa hỏi nhẹ.', 'whisper_intimate');
assert(m4.strippedTag === false && m4.speakerGender === 'female' && m4.seStyle === 'soft' && m4.cleanText.includes('hỏi nhẹ'), `T1.4 Keep narration verb + female gender + soft -> ${JSON.stringify(m4)}`);

// 2. Client Loanword Phonetics
const lw = orch.applyViLoanwordPhoneticsClient('Chiếc Wave Alpha dán decal đỏ đỗ cạnh ghế sofa trước quán cafe.');
assert(lw.includes('Uây An pha') && lw.includes('đề can') && lw.includes('sô pha') && lw.includes('cà phê'), `T2 Loanword conversion -> ${lw}`);

// 3. Auto-QA Guard (duration/syllable [0.16, 0.38] & internal silence <= 0.75s)
const sr = 22050;
function makeTonePcm(sec, amp = 8000) {
  const n = Math.floor(sr * sec);
  const arr = new Int16Array(n);
  for (let i = 0; i < n; i++) arr[i] = Math.round(amp * Math.sin((2 * Math.PI * 220 * i) / sr));
  return arr;
}

const chunk10 = { speakText: 'Hôm nay trời rất đẹp nên tôi mặc chiếc áo sơ mi trắng đi làm.', syllableCount: 14 };

// Good chunk: 14 syl * 0.24s = 3.36s, continuous active audio
const qaGood = orch.auditSynthesizedChunkPcm16(makeTonePcm(3.36), sr, chunk10);
assert(qaGood.ok === true && qaGood.secPerSyl >= 0.16 && qaGood.secPerSyl <= 0.38, `T3.1 Good chunk passes Auto-QA (${JSON.stringify(qaGood)})`);

// Swallowed-word fast chunk: 14 syl in 1.2s => 0.086 s/syl < 0.16
const qaFast = orch.auditSynthesizedChunkPcm16(makeTonePcm(1.2), sr, chunk10);
assert(qaFast.ok === false && qaFast.reason.includes('FAST_SWALLOW'), `T3.2 Swallowed-word chunk caught (${JSON.stringify(qaFast)})`);

// Dead-air internal silence > 0.75s: 1.0s tone + 1.0s silence + 1.2s tone
const gapBuf = makeTonePcm(3.2);
for (let i = Math.floor(sr * 1.0); i < Math.floor(sr * 2.0); i++) gapBuf[i] = 0;
const qaGap = orch.auditSynthesizedChunkPcm16(gapBuf, sr, chunk10);
assert(qaGap.ok === false && qaGap.reason.includes('LONG_INTERNAL_SILENCE'), `T3.3 Long internal silence >0.75s caught (${JSON.stringify(qaGap)})`);

// Intentional ellipsis pause should NOT false-positive on silence
const chunkEllipsis = { speakText: 'Tôi dừng lại một chút... rồi bước tiếp sang đường lớn.', syllableCount: 12 };
const qaEllip = orch.auditSynthesizedChunkPcm16(gapBuf, sr, chunkEllipsis);
assert(!qaEllip.reason.includes('LONG_INTERNAL_SILENCE'), `T3.4 Intentional ellipsis allowed (${JSON.stringify(qaEllip)})`);

console.log('MOD55_V230_ORCHESTRATOR_GUARD_100_PASS');
