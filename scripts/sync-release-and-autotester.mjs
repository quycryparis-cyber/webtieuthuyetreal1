#!/usr/bin/env node
/**
 * ============================================================================
 * 🚀 ĐỒNG BỘ PHIÊN BẢN, SỐ MODULE & CẬP NHẬT AUTOTESTER SURFACE CATALOG
 * (Code/Code true/scripts/sync-release-and-autotester.mjs)
 * ============================================================================
 * Tự động hóa trọn chuỗi cập nhật mỗi lượt phát hành / bảo trì định kỳ:
 *  1. Tự nhận diện phiên bản cao nhất (vNNN) trong dự án (hoặc theo --version / --bump).
 *  2. Tự đếm chính xác số lượng module hiện có (mod01..modNN -> 55, 56, ...).
 *  3. Cập nhật đồng nhất vNNN & số lượng module trên:
 *     - Màn hình Loading Splash (#app-boot-splash-version, #app-boot-splash-status)
 *     - Tiêu đề <title>, TARGET_SW_CACHE, #gate-app-version-badge, #header-app-version-badge
 *     - sw.js (CACHE_NAME + tự bổ sung file mới vào CORE_ASSETS)
 *     - package.json (version & description)
 *     - modules/ui/noirCardHubShell.js (nhãn hiển thị số lượng module)
 *     - Cả 5 gói ngôn ngữ i18n_lang_{en,zh_cn,zh_tw,ko,ja}.js (kèm node --check)
 *  4. Tự quét toàn bộ mã nguồn để sinh danh mục bề mặt mới nhất cho AutoTester:
 *     `autotester/generated/surfaceCatalog.js` (toàn bộ Tab, 4 Ô Lớn & Cụm Ô,
 *     Thanh trạng thái, Pop-up tĩnh & động, Nested Card Modals, danh sách Module).
 *
 * Cách dùng:
 *   node "Code/Code true/scripts/sync-release-and-autotester.mjs"
 *   node "Code/Code true/scripts/sync-release-and-autotester.mjs" --bump
 *   node "Code/Code true/scripts/sync-release-and-autotester.mjs" --version v194
 *   node "Code/Code true/scripts/sync-release-and-autotester.mjs" --dry-run
 *   node "Code/Code true/scripts/sync-release-and-autotester.mjs" --catalog-only
 * ============================================================================
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const CODE_ROOT = path.resolve(__dirname, '..');

const args = process.argv.slice(2);
const isDryRun = args.includes('--dry-run');
const isBump = args.includes('--bump');
const isCatalogOnly = args.includes('--catalog-only');
const versionArgIdx = args.indexOf('--version');
const explicitVersionArg = versionArgIdx >= 0 ? args[versionArgIdx + 1] : null;

function readUtf8(relPath) {
  const full = path.join(CODE_ROOT, relPath);
  return fs.existsSync(full) ? fs.readFileSync(full, 'utf8') : '';
}

function writeUtf8Safe(relPath, nextContent, changedFiles) {
  const full = path.join(CODE_ROOT, relPath);
  const prev = fs.existsSync(full) ? fs.readFileSync(full, 'utf8') : null;
  if (prev === nextContent) return false;
  changedFiles.push(relPath);
  if (!isDryRun) {
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, nextContent, 'utf8');
  }
  return true;
}

function runNodeCheck(fullPath) {
  try {
    execFileSync(process.execPath, ['--check', fullPath], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    return { ok: true };
  } catch (err) {
    return { ok: false, error: String(err.stderr || err.message || err).trim() };
  }
}

// ---------------------------------------------------------------------------
// 1. NHẬN DIỆN PHIÊN BẢN CAO NHẤT & ĐẾM CHÍNH XÁC SỐ MODULE HIỆN CÓ
// ---------------------------------------------------------------------------
function detectLatestVersionNumber(indexHtml, swJs) {
  if (explicitVersionArg) {
    const m = String(explicitVersionArg).match(/(\d+)/);
    if (!m) throw new Error(`Tham số --version không hợp lệ: ${explicitVersionArg}`);
    return Number.parseInt(m[1], 10);
  }

  const candidates = [];
  const collect = (text, re) => {
    let m;
    while ((m = re.exec(text)) !== null) {
      const n = Number.parseInt(m[1], 10);
      if (Number.isFinite(n) && n >= 100 && n <= 9999) candidates.push(n);
    }
  };

  collect(swJs, /bi-novel-studio-pwa-v(\d+)/g);
  collect(indexHtml, /Studio Sáng Tác Đa Nền Tảng \(v(\d+)\)/g);
  collect(indexHtml, /bi-novel-studio-pwa-v(\d+)/g);
  collect(indexHtml, /id="app-boot-splash-version"[^>]*>v(\d+)</g);
  collect(indexHtml, /id="gate-app-version-badge"[^>]*>v(\d+)</g);
  collect(indexHtml, /id="header-app-version-badge"[^>]*>v(\d+)</g);
  collect(indexHtml, /\?v=v(\d+)/g);

  const maxDetected = candidates.length > 0 ? Math.max(...candidates) : 193;
  return isBump ? maxDetected + 1 : maxDetected;
}

function scanModulesInventory() {
  const entries = fs.readdirSync(CODE_ROOT, { withFileTypes: true });
  const modFiles = entries
    .filter((e) => e.isFile() && /^mod\d+[a-z]?_.+\.js$/i.test(e.name))
    .map((e) => e.name)
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));

  const distinctModNumbers = new Set();
  for (const f of modFiles) {
    const m = f.match(/^mod(\d+)/i);
    if (m) distinctModNumbers.add(Number.parseInt(m[1], 10));
  }

  return {
    moduleCount: distinctModNumbers.size,
    moduleNumbers: Array.from(distinctModNumbers).sort((a, b) => a - b),
    moduleFiles: modFiles,
  };
}

// ---------------------------------------------------------------------------
// 2. ĐỒNG BỘ VERSION & MODULE COUNT TRÊN TOÀN ỨNG DỤNG + 5 GÓI NGÔN NGỮ
// ---------------------------------------------------------------------------
function syncIndexHtml(indexHtml, vTag, moduleCount) {
  let out = indexHtml;

  // <title>
  out = out.replace(
    /(<title>[^<]*Studio Sáng Tác Đa Nền Tảng \(v)\d+(\)<\/title>)/,
    `$1${vTag.slice(1)}$2`
  );

  // TARGET_SW_CACHE & __BI_APP_VERSION__
  out = out.replace(
    /(var\s+TARGET_SW_CACHE\s*=\s*['"]bi-novel-studio-pwa-v)\d+(['"];)/,
    `$1${vTag.slice(1)}$2`
  );
  out = out.replace(
    /(window\.__BI_APP_VERSION__\s*=\s*)\d+(;)/,
    `$1${vTag.slice(1)}$2`
  );
  out = out.replace(
    /(window\.__BI_APP_VERSION_TAG__\s*=\s*['"])v\d+(['"];)/,
    `$1${vTag}$2`
  );

  // Splash loading screen version badge
  out = out.replace(
    /(<span\s+id="app-boot-splash-version"[^>]*>)v\d+(<\/span>)/,
    `$1${vTag}$2`
  );

  // Splash loading screen status text (module count + version)
  out = out.replace(
    /(<div\s+id="app-boot-splash-status"[^>]*>⏳ Đang tải toàn bộ tài nguyên &amp; )\d+( module Studio \()v\d+(\)\.\.\.<\/div>)/,
    `$1${moduleCount}$2${vTag}$3`
  );

  // Gate badge
  out = out.replace(
    /(<span\s+id="gate-app-version-badge"[^>]*>)v\d+(<\/span>)/,
    `$1${vTag}$2`
  );

  // Header badge
  out = out.replace(
    /(<span\s+id="header-app-version-badge"[^>]*>)v\d+(<\/span>)/,
    `$1${vTag}$2`
  );

  return out;
}

function syncSwJs(swJs, vTag, indexHtml) {
  let out = swJs.replace(
    /(const\s+CACHE_NAME\s*=\s*['"]bi-novel-studio-pwa-v)\d+(['"];)/,
    `$1${vTag.slice(1)}$2`
  );

  // Đảm bảo mọi script nội bộ đang nạp trong index.html + autotester/generated/surfaceCatalog.js + modules/paint/*.js đều nằm trong CORE_ASSETS (100% offline!)
  const neededAssets = new Set([
    './autotester/generated/surfaceCatalog.js',
    './modules/paint/paintI18n.js',
    './modules/paint/paintState.js',
    './modules/paint/paintSymmetry.js',
    './modules/paint/paintBrushes.js',
    './modules/paint/paintFilters.js',
    './modules/paint/paintHistory.js',
    './modules/paint/paintLayers.js',
    './modules/paint/paintTools.js',
    './modules/paint/paintEngine.js',
    './modules/paint/paintInput.js',
    './modules/paint/paintClipboard.js',
    './modules/paint/paintVault.js',
    './modules/paint/paintTimelapse.js',
    './modules/paint/paintUI.js',
    './modules/giongdang/giongDangCodeSwitchSplitter.js',
    './modules/giongdang/biVoicePrefsWidget.js',
    './modules/ui/globalTooltipEngine.js',
    './modules/i18n/tooltips/tips_vi.json',
    './modules/i18n/tooltips/tips_en.json',
    './modules/i18n/tooltips/tips_zh_cn.json',
    './modules/i18n/tooltips/tips_zh_tw.json',
    './modules/i18n/tooltips/tips_ko.json',
    './modules/i18n/tooltips/tips_ja.json',
  ]);
  const scriptRe = /<script[^>]+src="([^"]+)"/g;
  let m;
  while ((m = scriptRe.exec(indexHtml)) !== null) {
    const cleanSrc = m[1].split('?')[0].trim();
    if (!cleanSrc || /^https?:\/\//i.test(cleanSrc)) continue;
    neededAssets.add(cleanSrc.startsWith('./') ? cleanSrc : `./${cleanSrc}`);
  }

  const missingAssets = [];
  for (const asset of neededAssets) {
    if (!out.includes(`'${asset}'`) && !out.includes(`"${asset}"`)) {
      missingAssets.push(asset);
    }
  }

  if (missingAssets.length > 0) {
    const anchor = "'./autotester/modules/bridgeAndCoEvolution.js',";
    if (out.includes(anchor)) {
      const insertBlock = missingAssets.map((a) => `  '${a}',`).join('\n');
      out = out.replace(anchor, `${anchor}\n${insertBlock}`);
    }
  }

  return { content: out, addedAssets: missingAssets };
}

function syncPackageJson(pkgText, vNum, moduleCount) {
  if (!pkgText.trim()) return pkgText;
  let out = pkgText;
  out = out.replace(/("version"\s*:\s*")\d+\.\d+\.\d+(")/, `$1${vNum}.0.0$2`);
  out = out.replace(/(\()\d+(\s+Module,)/, `$1${moduleCount}$2`);
  return out;
}

function syncCardHubModuleCount(hubText, moduleCount) {
  if (!hubText) return hubText;
  let out = hubText;
  out = out.replace(/(title:\s*['"]Hướng Dẫn A–Z & )\d+( Module(?:\s*\(\d+\s*Mục\))?['"])/g, `$1${moduleCount}$2`);
  out = out.replace(/(title:\s*['"]Bách Khoa Toàn Thư )\d+( Module['"])/g, `$1${moduleCount}$2`);
  return out;
}

function buildVersionI18nRows(vTag, moduleCount) {
  return [
    {
      key: `✍️ Web Viết Tiểu Thuyết Của Bi — Studio Sáng Tác Đa Nền Tảng (${vTag})`,
      translations: {
        en: `✍️ Bi Novel Studio — Multi-Platform Creative Suite (${vTag})`,
        'zh-CN': `✍️ Bi小说创作工作室 — 跨平台全能写作套件 (${vTag})`,
        'zh-TW': `✍️ Bi小說創作工作室 — 跨平台全能寫作套件 (${vTag})`,
        ko: `✍️ Bi 소설 창작 스튜디오 — 크로스 플랫폼 올인원 창작 도구 (${vTag})`,
        ja: `✍️ Bi小説創作スタジオ — マルチプラットフォーム執筆スイート (${vTag})`,
      },
    },
    {
      key: `⏳ Đang tải toàn bộ tài nguyên & ${moduleCount} module Studio (${vTag})...`,
      translations: {
        en: `⏳ Loading all assets & ${moduleCount} Studio modules (${vTag})...`,
        'zh-CN': `⏳ 正在加载全部资源与 ${moduleCount} 个工作室模块 (${vTag})...`,
        'zh-TW': `⏳ 正在載入全部資源與 ${moduleCount} 個工作室模組 (${vTag})...`,
        ko: `⏳ 모든 리소스 및 ${moduleCount}개 스튜디오 모듈 불러오는 중 (${vTag})...`,
        ja: `⏳ 全リソースと${moduleCount}個のスタジオモジュールを読み込み中 (${vTag})...`,
      },
    },
    {
      key: `Đang tải toàn bộ tài nguyên & ${moduleCount} module Studio (${vTag})...`,
      translations: {
        en: `Loading all resources & ${moduleCount} Studio modules (${vTag})...`,
        'zh-CN': `正在加载全部资源与 ${moduleCount} 个工作室模块 (${vTag})...`,
        'zh-TW': `正在載入全部資源與 ${moduleCount} 個工作室模組 (${vTag})...`,
        ko: `모든 리소스 및 ${moduleCount}개 스튜디오 모듈 불러오는 중 (${vTag})...`,
        ja: `全リソースと${moduleCount}個のスタジオモジュールを読み込み中 (${vTag})...`,
      },
    },
    {
      key: `Hướng Dẫn A–Z & ${moduleCount} Module`,
      translations: {
        en: `A–Z Guides & ${moduleCount} Modules`,
        'zh-CN': `从零开始指南与 ${moduleCount} 个模块`,
        'zh-TW': `從零開始指南與 ${moduleCount} 個模組`,
        ko: `A–Z 가이드 및 ${moduleCount}개 모듈`,
        ja: `A–Zガイド＆${moduleCount}モジュール`,
      },
    },
    {
      key: `Hướng Dẫn A–Z & ${moduleCount} Module (5 Mục)`,
      translations: {
        en: `A–Z Guide & ${moduleCount} Modules (5 Items)`,
        'zh-CN': `从零开始指南与 ${moduleCount} 个模块（5 项）`,
        'zh-TW': `從零開始指南與 ${moduleCount} 個模組（5 項）`,
        ko: `A–Z 가이드 및 ${moduleCount}개 모듈 (5개 항목)`,
        ja: `A–Zガイド＆${moduleCount}モジュール（5項目）`,
      },
    },
    {
      key: `Bách Khoa Toàn Thư ${moduleCount} Module`,
      translations: {
        en: `${moduleCount}-Module Encyclopedia`,
        'zh-CN': `${moduleCount} 模块全功能百科`,
        'zh-TW': `${moduleCount} 模組全功能百科`,
        ko: `${moduleCount}개 모듈 백과사전`,
        ja: `${moduleCount}モジュール百科事典`,
      },
    },
  ];
}

function patchI18nExactBlock(sourceText, entriesMap, fileName) {
  const openMarker = 'const exact = Object.freeze({';
  const promptMarker = 'const promptExact = Object.freeze({';
  const openIdx = sourceText.indexOf(openMarker);
  const promptIdx = sourceText.indexOf(promptMarker, openIdx);
  if (openIdx < 0 || promptIdx < 0) {
    throw new Error(`Không tìm thấy khối exact/promptExact trong ${fileName}`);
  }
  const between = sourceText.slice(openIdx, promptIdx);
  const closeRel = between.lastIndexOf('\n  });');
  if (closeRel < 0) {
    throw new Error(`Không tìm thấy đóng khối exact trong ${fileName}`);
  }

  const openBodyStart = openIdx + openMarker.length;
  const closeLineStart = openIdx + closeRel + 1;
  const eol = sourceText.includes('\r\n') ? '\r\n' : '\n';
  const head = sourceText.slice(0, openBodyStart);
  const bodyLines = sourceText.slice(openBodyStart, closeLineStart).split(/\r?\n/);
  const tail = sourceText.slice(closeLineStart);

  const existingKeys = new Map();
  for (let i = 0; i < bodyLines.length; i++) {
    const m = bodyLines[i].match(/^\s*("(?:\\.|[^"\\])*")\s*:\s*("(?:\\.|[^"\\])*")\s*,?\s*$/);
    if (m) {
      try {
        existingKeys.set(JSON.parse(m[1]), i);
      } catch (_e) {}
    }
  }

  let inserted = 0;
  let updated = 0;
  const toAppend = [];

  for (const [k, v] of Object.entries(entriesMap)) {
    const line = `    ${JSON.stringify(k)}: ${JSON.stringify(v)},`;
    if (existingKeys.has(k)) {
      const idx = existingKeys.get(k);
      if (bodyLines[idx].trim() !== line.trim()) {
        bodyLines[idx] = line;
        updated++;
      }
    } else {
      toAppend.push(line);
      inserted++;
    }
  }

  if (inserted === 0 && updated === 0) {
    return { content: sourceText, inserted: 0, updated: 0 };
  }

  if (toAppend.length > 0) {
    for (let i = bodyLines.length - 1; i >= 0; i--) {
      const t = bodyLines[i].trim();
      if (!t || t.startsWith('//')) continue;
      if (!t.endsWith(',') && !t.endsWith('{')) {
        bodyLines[i] = `${bodyLines[i]},`;
      }
      break;
    }
    while (bodyLines.length > 0 && bodyLines[bodyLines.length - 1].trim() === '') {
      bodyLines.pop();
    }
    bodyLines.push(...toAppend);
    bodyLines.push('');
  }

  return { content: head + bodyLines.join(eol) + tail, inserted, updated };
}

function syncAllI18nPacks(vTag, moduleCount, changedFiles) {
  const packFiles = [
    { lang: 'en', file: 'i18n_lang_en.js' },
    { lang: 'zh-CN', file: 'i18n_lang_zh_cn.js' },
    { lang: 'zh-TW', file: 'i18n_lang_zh_tw.js' },
    { lang: 'ko', file: 'i18n_lang_ko.js' },
    { lang: 'ja', file: 'i18n_lang_ja.js' },
  ];
  const rows = buildVersionI18nRows(vTag, moduleCount);
  const stats = {};

  for (const { lang, file } of packFiles) {
    const full = path.join(CODE_ROOT, file);
    if (!fs.existsSync(full)) continue;
    const orig = fs.readFileSync(full, 'utf8');
    const map = {};
    for (const r of rows) {
      map[r.key] = r.translations[lang];
    }
    const patched = patchI18nExactBlock(orig, map, file);
    stats[lang] = { inserted: patched.inserted, updated: patched.updated };
    if (patched.inserted > 0 || patched.updated > 0) {
      changedFiles.push(file);
      if (!isDryRun) {
        fs.writeFileSync(full, patched.content, 'utf8');
        const chk = runNodeCheck(full);
        if (!chk.ok) {
          fs.writeFileSync(full, orig, 'utf8');
          throw new Error(`node --check thất bại sau khi ghi ${file}, đã rollback: ${chk.error}`);
        }
      }
    }
  }
  return stats;
}

// ---------------------------------------------------------------------------
// 3. QUÉT TỰ ĐỘNG TOÀN BỘ Ô (CARD TILES), THANH TRẠNG THÁI, TAB & POP-UP
// ---------------------------------------------------------------------------
function walkJsFiles(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (['node_modules', '.git', 'dist-app', 'autotester', 'scripts', 'release', 'android', 'ios', 'electron'].includes(entry.name)) {
        continue;
      }
      walkJsFiles(full, out);
    } else if (entry.isFile() && entry.name.endsWith('.js')) {
      if (entry.name.startsWith('i18n_lang_') || entry.name === 'noir_studio_unified.js' || entry.name === 'sw.js') continue;
      out.push(full);
    }
  }
  return out;
}

function discoverSurfaces(indexHtml, hubText, modInfo) {
  // A. Tabs
  const tabs = new Set();
  for (const m of indexHtml.matchAll(/data-s14-tab="([^"]+)"/g)) {
    tabs.add(m[1]);
  }

  // B. Card Hub Hubs, Tiles & Nested Card Modals
  const hubIds = [];
  const subhubBlockMatch = hubText.match(/const\s+SUBHUB_DEFINITIONS\s*=\s*\{([\s\S]*?)\n  \};/);
  if (subhubBlockMatch) {
    for (const m of subhubBlockMatch[1].matchAll(/^\s{4}([A-Z0-9_]+):\s*\{/gm)) {
      hubIds.push(m[1]);
    }
  }

  const cardTiles = [];
  if (subhubBlockMatch) {
    const cardRe = /id:\s*'([^']+)'[\s\S]{0,180}?title:\s*'([^']+)'[\s\S]{0,360}?action:\s*'([^']+)'/g;
    for (const m of subhubBlockMatch[1].matchAll(cardRe)) {
      cardTiles.push({ id: m[1], title: m[2], action: m[3] });
    }
  }

  const nestedCardModals = [];
  for (const m of hubText.matchAll(/^\s{4}(open[A-Z]\w*(?:Cards|Groups)Modal)\s*\(\s*\)/gm)) {
    nestedCardModals.push(m[1]);
  }

  // C. Status Bars & Header/Compact Docks
  const statusBarIds = new Set([
    's14-master-top-nav',
    'brand-autosave-pill',
    'mod42-header-clock-dock',
    'header-app-version-badge',
    'gate-app-version-badge',
    'fs-status-text',
    'tab1-v186-compact-bar',
    'noir-v186-detail-top-bar',
    'app-boot-splash-version',
    'app-boot-splash-status',
  ]);
  for (const m of indexHtml.matchAll(/id="([^"]*(?:status-bar|status-pill|topbar|compact-bar|clock-dock|autosave-pill|version-badge)[^"]*)"/gi)) {
    statusBarIds.add(m[1]);
  }

  // D. Static Modals in index.html
  const staticModals = new Set();
  for (const m of indexHtml.matchAll(/id="(modal-[^"]+|app-entry-connection-gate)"/g)) {
    staticModals.add(m[1]);
  }

  // E. Dynamic Modals across all mod*.js & modules/**/*.js
  const dynamicModals = new Set();
  const allJsFiles = walkJsFiles(CODE_ROOT);
  for (const jsPath of allJsFiles) {
    const src = fs.readFileSync(jsPath, 'utf8');
    for (const m of src.matchAll(/(?:id\s*=\s*|MODAL_ID\s*=\s*|id=")['"]?(modal-[a-z0-9_-]+|mod\d+-[a-z0-9_-]*modal[a-z0-9_-]*)/gi)) {
      if (m[1]) dynamicModals.add(m[1]);
    }
  }

  // F. Studio Pop-up Registry (ánh xạ tự động theo các module hiện có)
  const hasMod = (n) => modInfo.moduleNumbers.includes(n);
  const studioModals = [
    { id: 'chooser_4tools', name: '4-Công-Cụ', modalId: 'modal-mod46-pdf-chooser', mod: 46 },
    { id: 'mod26_exporter', name: 'Mod26-XuấtSách', modalId: 'modal-s6-custom-exporter', mod: 26 },
    { id: 'mod28_tutorial', name: 'Mod28-HướngDẫn', modalId: 'modal-tutorial-changelog-az', mod: 28 },
    { id: 'mod34_bugreport', name: 'Mod34-BáoLỗi', modalId: 'modal-mod34-bug-report', mod: 34 },
    { id: 'mod35_credits', name: 'Mod35-TácGiả', modalId: 'modal-mod35-credits-hub', mod: 35 },
    { id: 'mod37_sync', name: 'Mod37-ĐồngBộ', modalId: 'modal-mod37-workspace-sync', mod: 37 },
    { id: 'mod42_timezone', name: 'Mod42-GiờQuốcTế', modalId: 'mod42-clock-weather-modal', mod: 42, tab: 'timezone' },
    { id: 'mod42_weather', name: 'Mod42-ThờiTiết', modalId: 'mod42-clock-weather-modal', mod: 42, tab: 'weather' },
    { id: 'mod42_alarm', name: 'Mod42-BáoThức', modalId: 'mod42-clock-weather-modal', mod: 42, tab: 'alarm' },
    { id: 'mod42_market', name: 'Mod42-ĐầuTư', modalId: 'mod42-clock-weather-modal', mod: 42, tab: 'market' },
    { id: 'mod42_wisdom', name: 'Mod50-ThôngThái', modalId: 'mod42-clock-weather-modal', mod: 50, tab: 'wisdom' },
    { id: 'mod46_pdf', name: 'Mod46-ĐăngLovePDF', modalId: 'modal-mod46-danglovepdf-studio', mod: 46 },
    { id: 'mod47_ram', name: 'Mod47-HiệuNăngRAM', modalId: 'tab6-acc-perf-ram-manager', mod: 47 },
    { id: 'mod51_lang', name: 'Mod51-HọcNgoạiNgữ', modalId: 'modal-mod51-lang-studio', mod: 51 },
    { id: 'mod52_scammer', name: 'Mod52-ĐăngScammer', modalId: 'modal-mod52-dangscammer-studio', mod: 52 },
    { id: 'mod53_translator', name: 'Mod53-DịchThôngMinh', modalId: 'modal-mod53-smart-translator', mod: 53 },
    { id: 'mod54_handwriting', name: 'Mod54-ĐăngLườiChépTay', modalId: 'modal-mod54-dangluoicheptay', mod: 54 },
    { id: 'mod55_giongdang', name: 'Mod55-GiọngĐăng', modalId: 'modal-mod55-giongdang', mod: 55 },
    { id: 'mod56_paint', name: 'Mod56-XưởngVẽPaint', modalId: 'modal-mod56-paint', mod: 56 },
    { id: 'oss_4btn_corner', name: 'OSS-4Nút+Góc', modalId: 'modal-noir-oss-prompt', mod: 1 },
  ].filter((entry) => hasMod(entry.mod));

  return {
    tabs: Array.from(tabs),
    cardHubs: hubIds,
    cardTiles,
    nestedCardModals,
    statusBars: Array.from(statusBarIds),
    staticModals: Array.from(staticModals).sort(),
    dynamicModals: Array.from(dynamicModals).sort(),
    studioModals,
  };
}

function buildSurfaceCatalogJs(vTag, vNum, modInfo, surfaces) {
  const catalogObj = {
    schemaVersion: '1.0.0',
    generatedAt: new Date().toISOString(),
    appVersion: vTag,
    appVersionNumber: vNum,
    moduleCount: modInfo.moduleCount,
    moduleNumbers: modInfo.moduleNumbers,
    moduleFiles: modInfo.moduleFiles,
    tabs: surfaces.tabs,
    cardHubs: surfaces.cardHubs,
    cardTiles: surfaces.cardTiles,
    nestedCardModals: surfaces.nestedCardModals,
    statusBars: surfaces.statusBars,
    staticModals: surfaces.staticModals,
    dynamicModals: surfaces.dynamicModals,
    studioModals: surfaces.studioModals,
  };

  return `/**
 * ============================================================================
 * 🗺️ AUTOTESTER GENERATED SURFACE CATALOG (${vTag} · ${modInfo.moduleCount} Modules)
 * ============================================================================
 * Tệp được sinh tự động bởi \`scripts/sync-release-and-autotester.mjs\`.
 * KHÔNG chỉnh sửa tay — hãy chạy lại script mỗi khi thêm ô, thanh trạng thái,
 * pop-up hoặc module mới để AutoTester tự động phủ kiểm thử 100%!
 * ============================================================================
 */
(function initAutoTesterSurfaceCatalog(globalScope) {
  'use strict';
  const AT = (globalScope.__NoirAutoTesterNS = globalScope.__NoirAutoTesterNS || {});
  AT.SURFACE_CATALOG = Object.freeze(${JSON.stringify(catalogObj, null, 2)});
})(typeof window !== 'undefined' ? window : globalThis);
`;
}

// ---------------------------------------------------------------------------
// 4. THỰC THI TOÀN BỘ CHUỖI
// ---------------------------------------------------------------------------
function main() {
  const indexHtml = readUtf8('index.html');
  const swJs = readUtf8('sw.js');
  const pkgJson = readUtf8('package.json');
  const hubJs = readUtf8('modules/ui/noirCardHubShell.js');

  const vNum = detectLatestVersionNumber(indexHtml, swJs);
  const vTag = `v${vNum}`;
  const modInfo = scanModulesInventory();
  const changedFiles = [];

  let i18nStats = {};
  let addedSwAssets = [];

  if (!isCatalogOnly) {
    const nextIndex = syncIndexHtml(indexHtml, vTag, modInfo.moduleCount);
    writeUtf8Safe('index.html', nextIndex, changedFiles);

    const swRes = syncSwJs(swJs, vTag, nextIndex);
    addedSwAssets = swRes.addedAssets;
    writeUtf8Safe('sw.js', swRes.content, changedFiles);

    const nextPkg = syncPackageJson(pkgJson, vNum, modInfo.moduleCount);
    writeUtf8Safe('package.json', nextPkg, changedFiles);

    const nextHub = syncCardHubModuleCount(hubJs, modInfo.moduleCount);
    writeUtf8Safe('modules/ui/noirCardHubShell.js', nextHub, changedFiles);

    i18nStats = syncAllI18nPacks(vTag, modInfo.moduleCount, changedFiles);
  }

  const freshIndex = isCatalogOnly || isDryRun ? indexHtml : readUtf8('index.html');
  const freshHub = isCatalogOnly || isDryRun ? hubJs : readUtf8('modules/ui/noirCardHubShell.js');
  const surfaces = discoverSurfaces(freshIndex, freshHub, modInfo);
  const catalogJs = buildSurfaceCatalogJs(vTag, vNum, modInfo, surfaces);
  writeUtf8Safe('autotester/generated/surfaceCatalog.js', catalogJs, changedFiles);

  if (!isDryRun) {
    const catFull = path.join(CODE_ROOT, 'autotester/generated/surfaceCatalog.js');
    const chk = runNodeCheck(catFull);
    if (!chk.ok) {
      throw new Error(`Lỗi cú pháp autotester/generated/surfaceCatalog.js: ${chk.error}`);
    }
  }

  const summary = {
    mode: isDryRun ? 'DRY_RUN' : isCatalogOnly ? 'CATALOG_ONLY' : 'FULL_SYNC',
    appVersion: vTag,
    moduleCount: modInfo.moduleCount,
    totalModJsFiles: modInfo.moduleFiles.length,
    discovered: {
      tabs: surfaces.tabs.length,
      cardHubs: surfaces.cardHubs.length,
      cardTiles: surfaces.cardTiles.length,
      nestedCardModals: surfaces.nestedCardModals.length,
      statusBars: surfaces.statusBars.length,
      staticModals: surfaces.staticModals.length,
      dynamicModals: surfaces.dynamicModals.length,
      studioModals: surfaces.studioModals.length,
    },
    addedSwAssets,
    i18nStats,
    changedFiles,
  };

  console.log('====================================================================');
  console.log(`🚀 [sync-release-and-autotester] ${summary.mode}`);
  console.log(`   • Phiên bản đồng bộ : ${vTag}`);
  console.log(`   • Số lượng module   : ${modInfo.moduleCount} module (${modInfo.moduleFiles.length} tệp mod*.js)`);
  console.log(`   • AutoTester Catalog: ${surfaces.tabs.length} Tab | ${surfaces.cardHubs.length} Cụm Hub (${surfaces.cardTiles.length} Ô + ${surfaces.nestedCardModals.length} Pop-up lưới thẻ) | ${surfaces.statusBars.length} Thanh trạng thái | ${surfaces.studioModals.length} Pop-up Studio | ${surfaces.staticModals.length + surfaces.dynamicModals.length} Modal IDs`);
  if (addedSwAssets.length > 0) {
    console.log(`   • sw.js bổ sung     : ${addedSwAssets.join(', ')}`);
  }
  if (Object.keys(i18nStats).length > 0) {
    const i18nSummary = Object.entries(i18nStats)
      .map(([l, s]) => `${l}(+${s.inserted}/~${s.updated})`)
      .join(', ');
    console.log(`   • 5 gói i18n        : ${i18nSummary}`);
  }
  console.log(`   • Tệp thay đổi (${changedFiles.length}): ${changedFiles.length ? changedFiles.join(', ') : '(đã đồng bộ sẵn)'}`);
  console.log('====================================================================');
}

main();
