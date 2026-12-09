#!/usr/bin/env node
/**
 * ============================================================================
 * 🔄 LANGUAGEGRAPHICBI -> MOD 51 (HỌC NGOẠI NGỮ) AUTO-SYNC SCRIPT (v211+)
 * ============================================================================
 * Quét trực tiếp cả 5 gói ngôn ngữ thật (`i18n_lang_{en,zh_cn,zh_tw,ko,ja}.js`),
 * tổng hợp toàn bộ từ vựng mới dịch trong giao diện thành 6 ngôn ngữ đầy đủ
 * (`vi`, `en`, `zh_cn`, `zh_tw`, `ko`, `ja`), phân loại chủ đề & sinh sẵn các
 * Bộ Flashcard Tự Động Đồng Bộ cho Mod 51 (`modules/lang-learning/data/syncedUiVocabManifest.js`).
 * ============================================================================
 */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const CODE_ROOT = path.resolve(__dirname, '..');

const PACK_FILES = [
  { key: 'en', file: 'i18n_lang_en.js' },
  { key: 'zh_cn', file: 'i18n_lang_zh_cn.js' },
  { key: 'zh_tw', file: 'i18n_lang_zh_tw.js' },
  { key: 'ko', file: 'i18n_lang_ko.js' },
  { key: 'ja', file: 'i18n_lang_ja.js' },
];

const OUT_FILE = path.join(CODE_ROOT, 'modules', 'lang-learning', 'data', 'syncedUiVocabManifest.js');

function readCurrentVersion() {
  const argIdx = process.argv.indexOf('--version');
  if (argIdx >= 0 && process.argv[argIdx + 1]) {
    return String(process.argv[argIdx + 1]).trim();
  }
  try {
    const idxHtml = fs.readFileSync(path.join(CODE_ROOT, 'index.html'), 'utf8');
    const m = idxHtml.match(/\bv(\d{3,})\b/);
    if (m) return `v${m[1]}`;
  } catch (_e) {}
  try {
    const pkg = JSON.parse(fs.readFileSync(path.join(CODE_ROOT, 'package.json'), 'utf8'));
    if (pkg?.version) return `v${String(pkg.version).split('.')[0]}`;
  } catch (_e) {}
  return 'v211';
}

function loadPackExactMap(filePath) {
  const src = fs.readFileSync(filePath, 'utf8');
  const sandbox = {
    window: { NoirStudio: { i18nPacks: {} } },
    globalThis: null,
  };
  sandbox.globalThis = sandbox.window;
  vm.runInNewContext(src, sandbox, { filename: path.basename(filePath) });
  const packs = sandbox.window.NoirStudio.i18nPacks || {};
  const firstPack = Object.values(packs)[0] || {};
  return firstPack.exact || {};
}

function stripEmojiPrefix(t) {
  return (
    String(t || '')
      .replace(/^[\u{1F300}-\u{1FAFF}\u2600-\u27BF\s•▸▾▶➔←→✅⚠️❌🔄📋📍✨🎙️🧮📥📄📈🤖🎵⚙️📚☆⭐]+/gu, '')
      .trim() || String(t || '').trim()
  );
}

function classifyTopic(viText) {
  const s = String(viText || '').toLowerCase();
  if (/casio|phân số|lũy thừa|căn bậc|công thức|toán|vật lý|hóa học|bảng tuần hoàn|nguyên tố|đồ thị|hàm số|đạo hàm|tích phân|sin|cos|log/.test(s)) {
    return '🧮 Toán · Lý · Hóa & Bảng Tuần Hoàn';
  }
  if (/giọng đăng|nhân bản giọng|giọng thật|lười chép tay|viết tay|ô ly|kẻ ngang|camscanner|giả lập scan|bản scan|nét bút|màu mực|đọc liền mạch/.test(s)) {
    return '🎙️ Giọng Đọc & Chữ Viết Tay';
  }
  if (/tải ứng dụng|ứng dụng|android|ios|windows|macos|linux|ngoại tuyến|offline|trực tuyến|cài đặt ứng dụng|web app|máy tính pc/.test(s)) {
    return '📥 Ứng Dụng & Ngoại Tuyến';
  }
  if (/pdf|docx|word|trang|cắt|gộp|tách|ký tên|font|phông|nén|ocr/.test(s)) {
    return '📄 Công cụ PDF & Tài liệu';
  }
  if (/đầu tư|vàng|chứng khoán|nhà đất|kinh tế|thông thái|vị trí|biểu đồ|sơ đồ/.test(s)) {
    return '📈 Tài chính & Tri thức';
  }
  if (/ai|gemini|prompt|mô hình|tư duy|api|story bible|nhân vật|tham mưu|duyệt bản thảo/.test(s)) {
    return '🤖 AI & Sáng tác';
  }
  if (/nhạc|mp3|youtube|video|nền|thời tiết|báo thức|múi giờ|pomodoro/.test(s)) {
    return '🎵 Giải trí, Thời tiết & Giờ';
  }
  if (/lưu|tải|xuất|đóng|mở|xóa|tìm|cài đặt|ngôn ngữ|hệ thống|chương|quay lại|tiếp tục/.test(s)) {
    return '⚙️ Điều khiển & Giao diện';
  }
  return '📚 Từ vựng & Cụm từ Chung';
}

function isGoodVocabPhrase(viKey) {
  const cleanVi = String(viKey || '').replace(/[\u{1F300}-\u{1FAFF}\u2600-\u27BF]/gu, '').trim();
  if (!cleanVi || cleanVi.length < 2 || cleanVi.length > 68) return false;
  if (/^https?:|^\d+$|^[a-z0-9_.-]+$/i.test(cleanVi)) return false;
  // Loại bỏ template có quá nhiều dấu ngoặc biến số kỹ thuật & dòng splash phiên bản (vNNN)
  if (/\{\{|\}\}|\$\{|\(v\d{2,}\)|Đang tải toàn bộ tài nguyên/i.test(cleanVi)) return false;
  return true;
}

function main() {
  const version = readCurrentVersion();
  const exactByLang = {};
  for (const p of PACK_FILES) {
    exactByLang[p.key] = loadPackExactMap(path.join(CODE_ROOT, p.file));
  }

  const allKeys = Object.keys(exactByLang.en);
  const allItems = [];
  const seenClean = new Set();

  for (let i = 0; i < allKeys.length; i++) {
    const viKey = allKeys[i];
    if (!isGoodVocabPhrase(viKey)) continue;

    const enVal = exactByLang.en[viKey];
    const zhCnVal = exactByLang.zh_cn[viKey];
    const zhTwVal = exactByLang.zh_tw[viKey];
    const koVal = exactByLang.ko[viKey];
    const jaVal = exactByLang.ja[viKey];

    const validCount = [enVal, zhCnVal, zhTwVal, koVal, jaVal].filter((x) => x && String(x).trim()).length;
    if (validCount < 5) continue;

    const viClean = stripEmojiPrefix(viKey);
    const normKey = viClean.toLowerCase();
    if (!viClean || seenClean.has(normKey)) continue;
    seenClean.add(normKey);

    allItems.push({
      orderIdx: i,
      id: `sync_v_${allItems.length + 1}`,
      topic: classifyTopic(viClean),
      vi: viClean,
      en: stripEmojiPrefix(enVal),
      zh_cn: stripEmojiPrefix(zhCnVal),
      zh_tw: stripEmojiPrefix(zhTwVal),
      ko: stripEmojiPrefix(koVal),
      ja: stripEmojiPrefix(jaVal),
    });
  }

  // Nhóm từ vựng mới nhất: ưu tiên ~140 cụm từ thêm gần đây nhất (cuối file i18n)
  // vì mọi đợt cập nhật LanguageGraphicBi đều bổ sung từ mới vào phần cuối 5 gói i18n!
  const latestSlice = allItems.slice(Math.max(0, allItems.length - 140)).reverse();
  const newVocabItems = latestSlice.map((item, idx) => ({
    id: `sync_new_${idx + 1}`,
    topic: item.topic,
    isNewRelease: true,
    vi: item.vi,
    en: item.en,
    zh_cn: item.zh_cn,
    zh_tw: item.zh_tw,
    ko: item.ko,
    ja: item.ja,
  }));

  const pickByTopic = (topicName, maxItems = 90) =>
    allItems
      .filter((it) => it.topic === topicName)
      .slice(-maxItems)
      .reverse()
      .map((it, idx) => ({
        id: `sync_t_${idx + 1}_${it.id}`,
        topic: it.topic,
        vi: it.vi,
        en: it.en,
        zh_cn: it.zh_cn,
        zh_tw: it.zh_tw,
        ko: it.ko,
        ja: it.ja,
      }));

  const stemItems = pickByTopic('🧮 Toán · Lý · Hóa & Bảng Tuần Hoàn', 90);
  const voiceHwItems = pickByTopic('🎙️ Giọng Đọc & Chữ Viết Tay', 90);
  const appOfflineItems = pickByTopic('📥 Ứng Dụng & Ngoại Tuyến', 90);

  const presetDecks = [
    {
      id: `preset_latest_ui_${version}`,
      icon: '✨',
      badge: `${version}`,
      title: 'Từ Vựng Giao Diện Mới Nhất',
      desc: 'Tổng hợp tự động các từ và cụm từ vừa dịch đồng bộ 6 ngôn ngữ bởi LanguageGraphicBi.',
      items: newVocabItems,
    },
    ...(stemItems.length
      ? [
          {
            id: 'preset_stem_casio',
            icon: '🧮',
            badge: 'STEM',
            title: 'Toán · Lý · Hóa & Bảng Tuần Hoàn',
            desc: 'Từ vựng khoa học tự nhiên từ Máy tính Casio CalES & Bảng tuần hoàn 118 nguyên tố.',
            items: stemItems,
          },
        ]
      : []),
    ...(voiceHwItems.length
      ? [
          {
            id: 'preset_voice_handwriting',
            icon: '🎙️',
            badge: 'STUDIO',
            title: 'Giọng Đọc & Chữ Viết Tay',
            desc: 'Từ vựng thực tế từ Giọng Đăng & ĐăngLườiChépTay (giấy ô ly, giả bản scan, nhân bản giọng).',
            items: voiceHwItems,
          },
        ]
      : []),
    ...(appOfflineItems.length
      ? [
          {
            id: 'preset_app_offline',
            icon: '📥',
            badge: 'APP',
            title: 'Ứng Dụng & Chế Độ Ngoại Tuyến',
            desc: 'Từ vựng cài đặt ứng dụng đa nền tảng Android, iOS, Windows, macOS, Linux & Offline.',
            items: appOfflineItems,
          },
        ]
      : []),
  ];

  const manifest = {
    version,
    syncedAt: new Date().toISOString(),
    syncedBy: 'LanguageGraphicBi',
    totalVocabCount: allItems.length,
    newVocabCount: newVocabItems.length,
    newVocabItems,
    presetDecks,
  };

  fs.mkdirSync(path.dirname(OUT_FILE), { recursive: true });
  const jsOut = `/**
 * AUTO-GENERATED BY scripts/sync-lang-learning-vocab.mjs (LanguageGraphicBi Sync)
 * Version: ${version} | Total 6-lang UI vocab: ${allItems.length} | New synced: ${newVocabItems.length}
 * Do not edit manually — re-run: node "Code/Code true/scripts/sync-lang-learning-vocab.mjs"
 */
(function initSyncedUiVocabManifest(globalScope) {
  'use strict';
  globalScope.NoirLangLearningSyncedManifest = ${JSON.stringify(manifest, null, 2)};
})(typeof window !== 'undefined' ? window : globalThis);
`;
  fs.writeFileSync(OUT_FILE, jsOut, 'utf8');
  console.log(
    `[sync-lang-learning-vocab] ✅ Synced ${version}: total=${allItems.length}, new=${newVocabItems.length}, presetDecks=${presetDecks.length} (${presetDecks.map((d) => `${d.id}:${d.items.length}`).join(', ')}) -> ${path.relative(CODE_ROOT, OUT_FILE)}`
  );
}

main();
