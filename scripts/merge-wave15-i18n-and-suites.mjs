#!/usr/bin/env node
/**
 * ============================================================================
 * WAVE 1.5 DETERMINISTIC AGGREGATOR — HỢP NHẤT I18N 5 NGÔN NGỮ & KHÓA CHUỖI ĐÃ GỠ EMOJI
 * (scripts/merge-wave15-i18n-and-suites.mjs)
 * ============================================================================
 * 1. Hợp nhất toàn bộ `scripts/swarm-fragments/i18n_worker_*.json` + chuỗi di cư Wave 0
 *    vào 5 gói ngôn ngữ `i18n_lang_{en,zh_cn,zh_tw,ko,ja}.js`.
 * 2. Tự động sinh bản sao khóa đã gỡ ký tự `\p{Extended_Pictographic}` cho mọi mục dịch
 *    hiện có trong `i18n_lang_*.js` (để khi các Worker gỡ emoji ở mã nguồn UI, bảng dịch
 *    tĩnh `audit-i18n-5lang-parity.mjs` vẫn khớp 100% với 0 khóa thiếu!).
 * ============================================================================
 */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

const PICTO_RE = /(?:\p{Extended_Pictographic}(?:\uFE0F|\uFE0E)?(?:\u200D\p{Extended_Pictographic}(?:\uFE0F|\uFE0E)?)*)|[\u{1F1E6}-\u{1F1FF}]{2}/gu;

function stripPicto(s) {
  if (!s || typeof s !== 'string') return s;
  PICTO_RE.lastIndex = 0;
  if (!PICTO_RE.test(s)) return s;
  PICTO_RE.lastIndex = 0;
  return s
    .replace(PICTO_RE, '')
    .replace(/[\uFE0F\uFE0E\u200D]/g, '')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}

const WAVE0_I18N = {
  'Trạm Chuyển Dữ Liệu Sang Tên Miền Chính Thức': {
    en: 'Data Migration Hub to Official Domain',
    'zh-CN': '数据迁移至正式域名中心',
    'zh-TW': '資料遷移至正式網域中心',
    ko: '공식 도메인 데이터 이전 허브',
    ja: '公式ドメインへのデータ移行ハブ',
  },
  'Tải tệp chuyển miền (.bns-migrate.json)': {
    en: 'Download domain migration file (.bns-migrate.json)',
    'zh-CN': '下载域名迁移文件 (.bns-migrate.json)',
    'zh-TW': '下載網域遷移檔案 (.bns-migrate.json)',
    ko: '도메인 이전 파일 다운로드 (.bns-migrate.json)',
    ja: 'ドメイン移行ファイル (.bns-migrate.json) を保存',
  },
  'Chuyển Truyện & Cài Đặt Từ Địa Chỉ Cũ': {
    en: 'Transfer Novels & Settings from Legacy Address',
    'zh-CN': '从旧地址迁移小说与设置',
    'zh-TW': '從舊位址遷移小說與設定',
    ko: '이전 주소에서 소설 및 설정 가져오기',
    ja: '旧アドレスから小説と設定を移行',
  },
  'Chuyển nguyên vẹn toàn bộ chương truyện, Story Bible, Kho Phiên Bản và cài đặt mà không ghi đè mất chương mới.': {
    en: 'Transfers all chapters, Story Bible, Time-Machine history, and settings intact without overwriting newer chapters.',
    'zh-CN': '完整迁移所有章节、设定集、版本历史与设置，绝不覆盖新章节。',
    'zh-TW': '完整遷移所有章節、設定集、版本歷史與設定，絕不覆蓋新章節。',
    ko: '새 챕터를 덮어쓰지 않고 모든 챕터, 스토리 바이블, 버전 기록 및 설정을 안전하게 가져옵니다.',
    ja: '新しい章を上書きせず、全章・設定集・履歴・設定をそのまま安全に移行します。',
  },
  'Chuyển tự động 1 chạm từ địa chỉ github.io cũ': {
    en: '1-Tap Auto Transfer from legacy github.io',
    'zh-CN': '从旧 github.io 一键自动迁移',
    'zh-TW': '從舊 github.io 一鍵自動遷移',
    ko: '이전 github.io에서 원탭 자동 이전',
    ja: '旧 github.io からワンタップ自動移行',
  },
  'Nhập từ tệp dự phòng (.bns-migrate.json)': {
    en: 'Import from backup file (.bns-migrate.json)',
    'zh-CN': '从备份文件导入 (.bns-migrate.json)',
    'zh-TW': '從備份檔案匯入 (.bns-migrate.json)',
    ko: '백업 파일에서 가져오기 (.bns-migrate.json)',
    ja: 'バックアップファイル (.bns-migrate.json) から読み込む',
  },
  'Xuất bản sao lưu hiện tại (.bns-migrate.json)': {
    en: 'Export current backup (.bns-migrate.json)',
    'zh-CN': '导出当前备份 (.bns-migrate.json)',
    'zh-TW': '匯出目前備份 (.bns-migrate.json)',
    ko: '현재 백업 내보내기 (.bns-migrate.json)',
    ja: '現在のバックアップ (.bns-migrate.json) を書き出す',
  },
  'Tên miền chính thức WebTieuThuyetDang.id.vn — Sao lưu hoặc chuyển toàn bộ truyện 1 chạm': {
    en: 'Official domain WebTieuThuyetDang.id.vn — Back up or migrate all novels in 1 tap',
    'zh-CN': '正式域名 WebTieuThuyetDang.id.vn — 一键备份或迁移全部小说',
    'zh-TW': '正式網域 WebTieuThuyetDang.id.vn — 一鍵備份或遷移全部小說',
    ko: '공식 도메인 WebTieuThuyetDang.id.vn — 원탭으로 모든 소설 백업 및 이전',
    ja: '公式ドメイン WebTieuThuyetDang.id.vn — ワンタップで全小説をバックアップ・移行',
  },
  'Mở Tên Miền Mới / Sao Lưu Chuyển Miền': {
    en: 'Open Official Domain / Export Migration Backup',
    'zh-CN': '打开正式域名 / 导出迁移备份',
    'zh-TW': '開啟正式網域 / 匯出遷移備份',
    ko: '새 도메인 열기 / 이전 백업 저장',
    ja: '新ドメインを開く / 移行バックアップ作成',
  },
  'Bạn từng viết truyện trên địa chỉ github.io cũ?': {
    en: 'Did you previously write novels on the old github.io address?',
    'zh-CN': '您之前在旧 github.io 地址写过小说吗？',
    'zh-TW': '您之前在舊 github.io 位址寫過小說嗎？',
    ko: '이전 github.io 주소에서 소설을 작성하셨나요?',
    ja: '旧 github.io アドレスで執筆していましたか？',
  },
  'Chuyển Truyện Từ Địa Chỉ Cũ (1 Chạm)': {
    en: 'Transfer Novels from Old Address (1-Tap)',
    'zh-CN': '从旧地址一键迁移小说',
    'zh-TW': '從舊位址一鍵遷移小說',
    ko: '이전 주소에서 소설 가져오기 (원탭)',
    ja: '旧アドレスから小説を移行（ワンタップ）',
  },
  'Đã kết nối AI': {
    en: 'AI Connected',
    'zh-CN': '已连接 AI',
    'zh-TW': '已連接 AI',
    ko: 'AI 연결됨',
    ja: 'AI 接続済み',
  },
  'Chế độ Khách': {
    en: 'Guest Mode',
    'zh-CN': '访客模式',
    'zh-TW': '訪客模式',
    ko: '게스트 모드',
    ja: 'ゲストモード',
  },
  'Tốt nhất khi dùng laptop, PC': {
    en: 'Best on Laptop & PC',
    'zh-CN': '推荐使用电脑 / 笔记本',
    'zh-TW': '推薦使用電腦 / 筆電',
    ko: '노트북 · PC 사용 권장',
    ja: 'ノートPC・デスクトップ推奨',
  },
};

// Gộp toàn bộ fragment của các Worker
const combinedEntries = { ...WAVE0_I18N };
const fragDir = path.join(ROOT, 'scripts', 'swarm-fragments');
if (fs.existsSync(fragDir)) {
  for (const f of fs.readdirSync(fragDir).filter((x) => x.endsWith('.json')).sort()) {
    const data = JSON.parse(fs.readFileSync(path.join(fragDir, f), 'utf8'));
    const entries = data.entries || data;
    for (const [viKey, langObj] of Object.entries(entries)) {
      if (!langObj || typeof langObj !== 'object') continue;
      combinedEntries[viKey] = { ...(combinedEntries[viKey] || {}), ...langObj };
    }
  }
}

const LANG_PACKS = [
  { code: 'en', file: 'i18n_lang_en.js' },
  { code: 'zh-CN', file: 'i18n_lang_zh_cn.js' },
  { code: 'zh-TW', file: 'i18n_lang_zh_tw.js' },
  { code: 'ko', file: 'i18n_lang_ko.js' },
  { code: 'ja', file: 'i18n_lang_ja.js' },
];

const addedPerLang = {};

for (const lp of LANG_PACKS) {
  const fullPath = path.join(ROOT, lp.file);
  let src = fs.readFileSync(fullPath, 'utf8');

  // Nạp pack hiện tại trong VM để biết chính xác những khóa đã tồn tại
  const sb = { NoirStudio: {} };
  sb.window = sb;
  sb.globalThis = sb;
  vm.createContext(sb);
  vm.runInContext(src, sb);
  const pack = sb.NoirStudio.i18nPacks?.[lp.code];
  const exactMap = pack?.exact || {};

  const toInject = new Map();

  // 1) Bơm các khóa mới từ Wave 0 + Worker Fragments
  for (const [viKey, transObj] of Object.entries(combinedEntries)) {
    const val = transObj[lp.code];
    if (!val) continue;
    const cleanVal = stripPicto(val) || val;
    if (!Object.prototype.hasOwnProperty.call(exactMap, viKey)) {
      toInject.set(viKey, cleanVal);
    }
    const cleanVi = stripPicto(viKey);
    if (cleanVi && cleanVi !== viKey && !Object.prototype.hasOwnProperty.call(exactMap, cleanVi)) {
      toInject.set(cleanVi, cleanVal);
    }
  }

  // 2) Tự sinh bản sao sạch pictograph cho mọi mục dịch cũ đang có emoji ở khóa tiếng Việt
  for (const [oldVi, oldTrans] of Object.entries(exactMap)) {
    const cleanVi = stripPicto(oldVi);
    if (cleanVi && cleanVi.length >= 2 && cleanVi !== oldVi && !Object.prototype.hasOwnProperty.call(exactMap, cleanVi) && !toInject.has(cleanVi)) {
      const cleanTrans = stripPicto(String(oldTrans || '')) || String(oldTrans || '');
      toInject.set(cleanVi, cleanTrans);
    }
  }

  if (src.includes('Vở ô ly 4×4 Hoa Binh') || src.includes('Hòa Bình School Grid')) {
    src = src
      .replace(/Vở ô ly 4×4 Hoa Binh/g, 'Vở ô ly 4×4 Hòa Bình')
      .replace(/Hòa Bình School Grid/g, 'Hoa Binh School Grid');
    fs.writeFileSync(fullPath, src, 'utf8');
  }
  if (toInject.size > 0) {
    const marker = 'const exact = Object.freeze({';
    const pos = src.indexOf(marker);
    if (pos < 0) throw new Error(`Không tìm thấy '${marker}' trong ${lp.file}`);
    const insertAt = pos + marker.length;
    const lines = ['\n    // === v246 Wave 1.5 Aggregated Clean-UI & Dual-Host Keys ==='];
    for (const [k, v] of toInject.entries()) {
      lines.push(`    ${JSON.stringify(k)}: ${JSON.stringify(v)},`);
    }
    src = src.slice(0, insertAt) + lines.join('\n') + src.slice(insertAt);
    fs.writeFileSync(fullPath, src, 'utf8');
    execFileSync(process.execPath, ['--check', fullPath], { stdio: 'inherit' });
  }
  addedPerLang[lp.code] = toInject.size;
}

console.log(JSON.stringify({ ok: true, addedPerLang }, null, 2));
