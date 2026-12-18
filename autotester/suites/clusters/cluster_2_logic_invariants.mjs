import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const CLUSTER_2_FILES = [
  'mod20_bidirectional_pomodoro_sync_engine.js',
  'mod21_mp3_ab_loop_and_webaudio_soundscape.js',
  'mod22_typography_and_60fps_ambient_canvas.js',
  'mod23_dialogue_normalizer_and_vn_editor_tools.js',
  'mod24_cliche_scanner_and_pacing_heatmap.js',
  'mod25_webnovel_secret_features_and_lore_whisper.js',
  'mod26_pdf_docx_epub_custom_book_exporter.js',
  'mod27_mascot_bi_so_8_and_dual_chat_assistant.js',
  'mod28_animated_video_tutorial_with_subtitles.js',
  'mod29_responsive_mobile_pwa_and_six_screens_nav.js',
  'mod31_full_feature_directory_and_inspector.js',
  'mod32_ambient_backdrop_engine_and_argon_bridge.js',
  'mod33_unified_connection_guard_and_live_voice_studio.js',
  'mod34_bug_report_and_doc_relay.js',
  'mod35_author_credits_and_social_hub.js',
  'mod37_workspace_export_and_gdrive_sync.js',
  'mod38_local_compute_and_tab5_attendance.js',
  'mod39_youtube_adfree_player_and_background.js',
  'mod40_youtube_motion_background_engine.js',
  'mod41_guest_demo_sandbox_mode.js',
  'mod42_world_clock_weather_and_alarm.js',
  'mod43_realtime_weather_sky_engine.js',
  'mod44_site_traffic_analytics_box.js',
];

function createHeadlessSandbox(extra = {}) {
  const lsMap = new Map();
  const noop = () => {};
  const makeDummyEl = (id = '') => ({
    id,
    value: '',
    textContent: '',
    innerHTML: '',
    style: {},
    dataset: {},
    children: [],
    classList: { add: noop, remove: noop, toggle: noop, contains: () => false },
    setAttribute: noop,
    getAttribute: () => null,
    hasAttribute: () => false,
    addEventListener: noop,
    removeEventListener: noop,
    appendChild: noop,
    insertBefore: noop,
    remove: noop,
    querySelector: () => null,
    querySelectorAll: () => [],
    closest: () => null,
    click: noop,
    focus: noop,
    scrollIntoView: noop,
  });

  const sandbox = {
    NoirStudio: {
      constants: {
        EVENTS: {
          POMODORO_STARTED: 'pomodoro:started',
          POMODORO_PAUSED: 'pomodoro:paused',
          POMODORO_RESET: 'pomodoro:reset',
          POMODORO_PHASE_CHANGED: 'pomodoro:phase_changed',
          POMODORO_TICK: 'pomodoro:tick',
        },
        DEFAULT_ANTI_CLICHE: ['đôi mắt sáng như sao', 'tim đập thình thịch', 'bỗng nhiên'],
        ANTI_CLICHE_TAXONOMY: { emotion: ['lòng nặng trĩu'] },
      },
      bus: { on: noop, emit: noop, off: noop },
      uiUtils: {
        escapeHtml: (s) =>
          String(s ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;'),
        showToast: noop,
        countVietnameseWords: (t) => String(t || '').trim().split(/\s+/).filter(Boolean).length,
      },
      registerModule: noop,
    },
    localStorage: {
      getItem: (k) => (lsMap.has(k) ? lsMap.get(k) : null),
      setItem: (k, v) => lsMap.set(k, String(v)),
      removeItem: (k) => lsMap.delete(k),
      key: (i) => Array.from(lsMap.keys())[i] || null,
      get length() {
        return lsMap.size;
      },
    },
    sessionStorage: {
      getItem: () => null,
      setItem: noop,
      removeItem: noop,
    },
    document: {
      readyState: 'complete',
      title: 'Bi Novel Studio',
      body: makeDummyEl('body'),
      head: makeDummyEl('head'),
      documentElement: makeDummyEl('html'),
      getElementById: () => null,
      querySelector: () => null,
      querySelectorAll: () => [],
      createElement: () => makeDummyEl(),
      addEventListener: noop,
      removeEventListener: noop,
    },
    navigator: { userAgent: 'node-vm-test', language: 'vi-VN' },
    location: {
      protocol: 'https:',
      hostname: 'webtieuthuyetdang.id.vn',
      origin: 'https://webtieuthuyetdang.id.vn',
      pathname: '/',
      href: 'https://webtieuthuyetdang.id.vn/',
    },
    TextEncoder: globalThis.TextEncoder,
    TextDecoder: globalThis.TextDecoder,
    Uint8Array: globalThis.Uint8Array,
    DataView: globalThis.DataView,
    ArrayBuffer: globalThis.ArrayBuffer,
    Blob: globalThis.Blob,
    URL: globalThis.URL,
    URLSearchParams: globalThis.URLSearchParams,
    Event: class Event {
      constructor(type) {
        this.type = type;
      }
    },
    setTimeout,
    clearTimeout,
    setInterval: () => 1,
    clearInterval: noop,
    console,
    Date,
    Math,
    ...extra,
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  sandbox.self = sandbox;
  vm.createContext(sandbox);
  return sandbox;
}

export async function runClusterInvariants({ rootDir }) {
  const details = [];
  let passed = 0;
  let failed = 0;

  function check(id, fn) {
    try {
      fn();
      passed += 1;
      details.push({ id, ok: true });
    } catch (err) {
      failed += 1;
      details.push({ id, ok: false, error: err?.message || String(err) });
    }
  }

  async function checkAsync(id, fn) {
    try {
      await fn();
      passed += 1;
      details.push({ id, ok: true });
    } catch (err) {
      failed += 1;
      details.push({ id, ok: false, error: err?.message || String(err) });
    }
  }

  // 1. Kiểm tra đủ 23 tệp Cụm 2 tồn tại và biên dịch vm.Script sạch 100%
  check('cluster2_all_23_files_vm_compile', () => {
    if (CLUSTER_2_FILES.length !== 23) {
      throw new Error(`Expected 23 files, got ${CLUSTER_2_FILES.length}`);
    }
    for (const rel of CLUSTER_2_FILES) {
      const full = path.join(rootDir, rel);
      if (!fs.existsSync(full)) {
        throw new Error(`Missing Cluster 2 file: ${rel}`);
      }
      const code = fs.readFileSync(full, 'utf8');
      new vm.Script(code, { filename: rel });
    }
  });

  // 2. Mod 20: Bộ đếm Pomodoro tính đúng giây & chuyển pha WORK <-> BREAK
  check('mod20_pomodoro_timer_seconds_and_phase_switch', () => {
    const sb = createHeadlessSandbox();
    const code = fs.readFileSync(path.join(rootDir, 'mod20_bidirectional_pomodoro_sync_engine.js'), 'utf8');
    vm.runInContext(code, sb, { filename: 'mod20_bidirectional_pomodoro_sync_engine.js' });
    const pomo = sb.NoirStudio.pomodoro;
    if (!pomo) throw new Error('NS.pomodoro missing');

    pomo.applyCadencePreset(25, 5);
    pomo.switchPhase('WORK');
    if (pomo.state.phase !== 'WORK' || pomo.state.remainingSeconds !== 1500) {
      throw new Error(`Unexpected WORK state: ${pomo.state.phase}/${pomo.state.remainingSeconds}`);
    }
    pomo.startTimer('TEST');
    // Giả lập đã trôi 3 giây bằng targetEndEpochMs
    pomo.state.targetEndEpochMs = Date.now() + 1497 * 1000;
    pomo.onTick();
    if (pomo.state.remainingSeconds > 1497 || pomo.state.remainingSeconds < 1496) {
      throw new Error(`Tick countdown mismatch: ${pomo.state.remainingSeconds}`);
    }
    const nextPhase = pomo.switchPhase();
    if (nextPhase !== 'BREAK' || pomo.state.phase !== 'BREAK' || pomo.state.remainingSeconds !== 300) {
      throw new Error(`Phase switch to BREAK failed: ${nextPhase}/${pomo.state.remainingSeconds}`);
    }
    pomo.pauseTimer('TEST');
  });

  // 3. Mod 23 & Mod 24: Chuẩn hóa thoại tiếng Việt giữ nguyên trần thuật & quét sáo rỗng hợp lệ
  check('mod23_dialogue_normalizer_and_mod24_cliche_scanner', () => {
    const sb = createHeadlessSandbox();
    vm.runInContext(
      fs.readFileSync(path.join(rootDir, 'mod23_dialogue_normalizer_and_vn_editor_tools.js'), 'utf8'),
      sb,
      { filename: 'mod23_dialogue_normalizer_and_vn_editor_tools.js' }
    );
    vm.runInContext(
      fs.readFileSync(path.join(rootDir, 'mod24_cliche_scanner_and_pacing_heatmap.js'), 'utf8'),
      sb,
      { filename: 'mod24_cliche_scanner_and_pacing_heatmap.js' }
    );

    const sampleText = [
      'Minh bước ra ngoài hành lang và nhìn cơn mưa đêm rơi lặng lẽ.',
      '“Hôm nay cậu có mang ô không?”',
      '— Mình quên mất rồi , nhưng không sao đâu !',
      'Linh ngước lên nhìn, đôi mắt sáng như sao khiến tim đập thình thịch.',
    ].join('\n');

    const normRes = sb.NoirStudio.editorTools.normalizer.normalizeManuscriptText(sampleText);
    if (!normRes || typeof normRes.cleanedText !== 'string') {
      throw new Error('mod23 normalizeManuscriptText returned invalid result');
    }
    if (!normRes.cleanedText.includes('Minh bước ra ngoài hành lang và nhìn cơn mưa đêm rơi lặng lẽ.')) {
      throw new Error('mod23 dropped narrative sentence');
    }
    if (!normRes.cleanedText.includes('- Hôm nay cậu có mang ô không?')) {
      throw new Error(`mod23 did not normalize quoted dialogue: ${normRes.cleanedText}`);
    }
    if (!normRes.cleanedText.includes('- Mình quên mất rồi, nhưng không sao đâu!')) {
      throw new Error(`mod23 did not normalize dash/spacing: ${normRes.cleanedText}`);
    }

    const scanner = sb.NoirStudio.clicheScanner?.blacklistScanner;
    if (!scanner) throw new Error('mod24 blacklistScanner missing');
    const scanRes = scanner.scanTextForCliches(normRes.cleanedText);
    if (!scanRes || Number.isNaN(scanRes.totalHits) || Number.isNaN(scanRes.uniquePhrases) || scanRes.totalHits < 2) {
      throw new Error(`mod24 scanTextForCliches unexpected: ${JSON.stringify(scanRes)}`);
    }
    const balance = new sb.NoirStudio.DialogueToNarrationBalanceGauge().evaluateBalance(normRes.cleanedText);
    if (
      !balance ||
      !Number.isFinite(balance.dialogueRatioPct) ||
      !Number.isFinite(balance.actionNarrationRatioPct) ||
      !Number.isFinite(balance.reflectiveNarrationRatioPct)
    ) {
      throw new Error(`mod24 evaluateBalance returned invalid numbers: ${JSON.stringify(balance)}`);
    }
  });

  // 4. Mod 26 & Mod 37: Đóng gói xuất sách (.docx) tạo byte PKZIP hợp lệ không rỗng & đọc lại được
  await checkAsync('mod26_docx_book_packaging_bytes_valid', async () => {
    const sb = createHeadlessSandbox();
    vm.runInContext(
      fs.readFileSync(path.join(rootDir, 'mod26_pdf_docx_epub_custom_book_exporter.js'), 'utf8'),
      sb,
      { filename: 'mod26_pdf_docx_epub_custom_book_exporter.js' }
    );
    vm.runInContext(
      fs.readFileSync(path.join(rootDir, 'mod37_workspace_export_and_gdrive_sync.js'), 'utf8'),
      sb,
      { filename: 'mod37_workspace_export_and_gdrive_sync.js' }
    );

    const exporter = sb.NoirStudio.exporter;
    if (!exporter || typeof exporter.buildValidOoxmlDocxBytes !== 'function') {
      throw new Error('mod26 exporter.buildValidOoxmlDocxBytes missing');
    }
    const chapters = [
      {
        id: 'ch_1',
        title: 'Chương 1: Đêm Mưa Phố Cổ',
        displayTitle: 'Chương 1: Đêm Mưa Phố Cổ',
        content: 'Ánh đèn đường hắt xuống mặt đường ướt.\n- Cậu đến muộn đấy.',
        status: 'APPROVED',
      },
    ];
    const docxBytes = exporter.buildValidOoxmlDocxBytes(chapters, { totalWords: 16 });
    if (!(docxBytes instanceof Uint8Array) || docxBytes.length < 200) {
      throw new Error(`mod26 DOCX byte output invalid length: ${docxBytes?.length}`);
    }
    // PKZIP Local File Header signature 0x50 0x4B 0x03 0x04
    if (docxBytes[0] !== 0x50 || docxBytes[1] !== 0x4b || docxBytes[2] !== 0x03 || docxBytes[3] !== 0x04) {
      throw new Error('mod26 DOCX bytes missing PKZIP magic header');
    }
    const reader = new sb.NoirStudio.Mod37PureJsZipReader();
    const entries = await reader.parseZipArchive(docxBytes);
    const docXml = entries.find((e) => e.path === 'word/document.xml');
    if (!docXml || !docXml.text.includes('Chương 1: Đêm Mưa Phố Cổ')) {
      throw new Error('mod26 DOCX word/document.xml missing chapter content');
    }
  });

  // 5. Mod 37: PureJsWorkspaceZipWriter & PureJsWorkspaceZipReader round-trip UTF-8 Việt + CJK & NS.gdriveSync alias
  await checkAsync('mod37_zip_utf8_roundtrip_and_gdriveSync_contract', async () => {
    const mod37Path = path.join(rootDir, 'mod37_workspace_export_and_gdrive_sync.js');
    const mod37Code = fs.readFileSync(mod37Path, 'utf8');
    let openedModal = false;
    const sb = createHeadlessSandbox({
      document: {
        readyState: 'complete',
        body: { appendChild: () => {} },
        head: { appendChild: () => {} },
        getElementById: (id) => {
          if (id === 'modal-mod37-workspace-sync') {
            return {
              classList: {
                remove: (cls) => {
                  if (cls === 'hidden') openedModal = true;
                },
                add: () => {},
              },
            };
          }
          return null;
        },
        querySelector: () => null,
        querySelectorAll: () => [],
        createElement: () => ({ style: {}, classList: { add: () => {}, remove: () => {} } }),
        addEventListener: () => {},
      },
    });
    vm.runInContext(mod37Code, sb, { filename: 'mod37_workspace_export_and_gdrive_sync.js' });

    const writer = new sb.NoirStudio.Mod37PureJsZipWriter();
    const reader = new sb.NoirStudio.Mod37PureJsZipReader();
    const testEntries = [
      {
        path: '01_Ban_Thao_Chuong/Chuong_01_Tieng_Viet.txt',
        content: 'Chương 1: Gió lùa qua kẽ lá — Những ký ức không phai (độ dài chuẩn UTF-8).',
      },
      {
        path: '02_Story_Bible/CJK_Multilang.json',
        content: JSON.stringify({
          ja: '夜の雨が降る東京の街角で、物語が始まる。',
          zhCN: '夜雨落在古老的屋檐上，故事由此展开。',
          zhTW: '夜雨落在古老的屋簷上，故事由此展開。',
          ko: '밤비가 내리는 골목길에서 새로운 이야기가 시작된다.',
        }),
      },
    ];
    const pkg = writer.buildZipArchive(testEntries);
    if (!pkg || pkg.totalFiles !== 2 || pkg.totalBytes <= 0) {
      throw new Error(`mod37 buildZipArchive failed: ${JSON.stringify(pkg)}`);
    }
    const buf = await pkg.blob.arrayBuffer();
    const parsed = await reader.parseZipArchive(buf);
    if (parsed.length !== 2) {
      throw new Error(`mod37 parseZipArchive expected 2 entries, got ${parsed.length}`);
    }
    for (const orig of testEntries) {
      const hit = parsed.find((p) => p.path === orig.path);
      if (!hit || !hit.crcValid || hit.text !== orig.content) {
        throw new Error(`mod37 ZIP UTF-8 round-trip mismatch for ${orig.path}`);
      }
    }

    if (!sb.NoirStudio.gdriveSync || typeof sb.NoirStudio.gdriveSync.openSyncModal !== 'function') {
      throw new Error('NS.gdriveSync.openSyncModal alias missing in mod37');
    }
    sb.NoirStudio.gdriveSync.openSyncModal();
    if (!openedModal) {
      throw new Error('NS.gdriveSync.openSyncModal did not unhide #modal-mod37-workspace-sync');
    }
    if (!mod37Code.includes('NS.crossOriginMigrator?.openMigrationAssistantModal?.()')) {
      throw new Error('mod37 missing NS.crossOriginMigrator?.openMigrationAssistantModal?.() call');
    }
    if (!mod37Code.includes('Chuyển dữ liệu từ địa chỉ github.io cũ')) {
      throw new Error('mod37 missing Migration Assistant button label');
    }
  });

  // 6. Mod 29 & Mod 41 & Predicates: không còn URL cứng github.io trong mod29, banner Mod 41 sạch 🧪, bảo toàn predicate mod27/mod39
  check('mod29_dynamic_origin_and_mod41_clean_banner_and_predicates', () => {
    const mod29Code = fs.readFileSync(
      path.join(rootDir, 'mod29_responsive_mobile_pwa_and_six_screens_nav.js'),
      'utf8'
    );
    if (mod29Code.includes('quycryparis-cyber.github.io/webtieuthuyetreal1')) {
      throw new Error('mod29 still contains hardcoded quycryparis-cyber.github.io/webtieuthuyetreal1 URL');
    }
    if (!mod29Code.includes('NS.runtimeOriginConfig?.getShareableWebUrl?.()')) {
      throw new Error('mod29 missing NS.runtimeOriginConfig?.getShareableWebUrl?.()');
    }

    const mod41Code = fs.readFileSync(path.join(rootDir, 'mod41_guest_demo_sandbox_mode.js'), 'utf8');
    if (mod41Code.includes('🧪 CHẾ ĐỘ KHÁCH')) {
      throw new Error('mod41 still contains 🧪 in CHẾ ĐỘ KHÁCH banner');
    }

    const mod27Code = fs.readFileSync(
      path.join(rootDir, 'mod27_mascot_bi_so_8_and_dual_chat_assistant.js'),
      'utf8'
    );
    if (!mod27Code.includes("startsWith('🔒 Chế độ 1 chỉ giải đáp')")) {
      throw new Error('mod27 lost predicate startsWith(🔒 Chế độ 1 chỉ giải đáp)');
    }

    const mod39Code = fs.readFileSync(
      path.join(rootDir, 'mod39_youtube_adfree_player_and_background.js'),
      'utf8'
    );
    if (!mod39Code.includes("v.duration === '🔴 LIVE'")) {
      throw new Error('mod39 lost live stream predicate 🔴 LIVE');
    }
  });

  return {
    clusterId: 'cluster_2',
    total: passed + failed,
    passed,
    failed,
    details,
  };
}

export default runClusterInvariants;
