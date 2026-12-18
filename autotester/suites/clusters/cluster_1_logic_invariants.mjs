/**
 * ============================================================================
 * CLUSTER 1 LOGIC INVARIANTS SUITE — BI NOVEL STUDIO v246
 * (autotester/suites/clusters/cluster_1_logic_invariants.mjs)
 * ============================================================================
 * Kiểm định bất biến logic thực chất bằng `node:vm` cho toàn bộ 21 module Cụm 1:
 *   - `mod01_core_kernel_and_event_bus.js` .. `mod19_smart_approval_and_bible_extractor.js`
 *   - `mod30_master_bootloader_and_integrity_guard.js`
 *   - `mod36_zero_reload_save_shield_and_integrity_guard.js`
 * ============================================================================
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const CLUSTER_1_MODULES = [
  'mod01_core_kernel_and_event_bus.js',
  'mod02_gemini_models_catalog_and_router_config.js',
  'mod03_humanized_ui_toast_and_vn_nlp_utils.js',
  'mod04_indexeddb_storage_and_emergency_vault.js',
  'mod05_local_filesystem_and_folder_sync.js',
  'mod06_document_importer_docx_pdf_txt.js',
  'mod07_bm25_local_rag_memory_engine.js',
  'mod08_chapter_tree_and_bidirectional_approval.js',
  'mod09_three_tier_autosave_and_undo_stack.js',
  'mod10_version_time_machine_and_live_preview.js',
  'mod11_google_docs_ai_diff_review_engine.js',
  'mod12_story_bible_and_lore_matrix_engine.js',
  'mod13_scene_transition_and_pov_builder.js',
  'mod14_five_modes_system_prompts_studio.js',
  'mod15_api_key_vault_and_zero_congestion_client.js',
  'mod16_master_prompt_synthesizer_two_step.js',
  'mod17_tab3_five_modes_output_controller.js',
  'mod18_mode5_plot_diagram_and_timeline_studio.js',
  'mod19_smart_approval_and_bible_extractor.js',
  'mod30_master_bootloader_and_integrity_guard.js',
  'mod36_zero_reload_save_shield_and_integrity_guard.js',
];

function createMinimalDomAndBrowserSandbox(urlOrigin = 'https://webtieuthuyetdang.id.vn') {
  const idMap = new Map();
  const timers = new Set();

  class MockClassList {
    constructor(el) {
      this._el = el;
      this._set = new Set();
    }
    _syncFromAttr(cls) {
      this._set = new Set(String(cls || '').split(/\s+/).filter(Boolean));
    }
    _writeAttr() {
      this._el._className = Array.from(this._set).join(' ');
    }
    add(...names) {
      names.forEach((n) => { if (n) this._set.add(n); });
      this._writeAttr();
    }
    remove(...names) {
      names.forEach((n) => this._set.delete(n));
      this._writeAttr();
    }
    toggle(name, force) {
      const shouldHave = force !== undefined ? Boolean(force) : !this._set.has(name);
      if (shouldHave) this._set.add(name);
      else this._set.delete(name);
      this._writeAttr();
      return shouldHave;
    }
    contains(name) {
      return this._set.has(name);
    }
  }

  class MockElement {
    constructor(tagName = 'DIV', ownerDoc = null) {
      this.nodeType = 1;
      this.tagName = String(tagName || 'DIV').toUpperCase();
      this.ownerDocument = ownerDoc;
      this._id = '';
      this._className = '';
      this.classList = new MockClassList(this);
      this.attributes = new Map();
      this.dataset = {};
      this.style = {
        setProperty(k, v) { this[k] = String(v ?? ''); },
        getPropertyValue(k) { return this[k] || ''; },
        removeProperty(k) { delete this[k]; },
      };
      this.children = [];
      this.parentElement = null;
      this.parentNode = null;
      this._innerHTML = '';
      this._textContent = '';
      this.value = '';
      this.checked = false;
      this.disabled = false;
      this.readOnly = false;
      this.selectionStart = 0;
      this.selectionEnd = 0;
      this.scrollTop = 0;
      this._listeners = new Map();
      this.isConnected = false;
    }
    get id() {
      return this._id;
    }
    set id(val) {
      if (this._id && idMap.get(this._id) === this) idMap.delete(this._id);
      this._id = String(val || '');
      if (this._id) idMap.set(this._id, this);
    }
    get className() {
      return this._className;
    }
    set className(val) {
      this._className = String(val || '');
      this.classList._syncFromAttr(this._className);
    }
    get innerHTML() {
      return this._innerHTML;
    }
    set innerHTML(html) {
      this._innerHTML = String(html ?? '');
      this.children = [];
      // Parse all opening HTML tags (including nested buttons/inputs inside divs) so modal querySelector works accurately!
      const tagRegex = /<(button|input|textarea|div|span|h3|form|a|select|option)\b([^>]*?)\/?>/gi;
      let m;
      while ((m = tagRegex.exec(this._innerHTML)) !== null) {
        const tag = m[1] || 'div';
        const attrStr = m[2] || '';
        const child = new MockElement(tag, this.ownerDocument);
        const attrRx = /([a-zA-Z0-9_:-]+)(?:="([^"]*)")?/g;
        let am;
        while ((am = attrRx.exec(attrStr)) !== null) {
          const k = am[1];
          const v = am[2] !== undefined ? am[2] : '';
          if (k === 'id') child.id = v;
          else if (k === 'class') child.className = v;
          else if (k === 'value') child.value = v;
          else child.setAttribute(k, v);
        }
        const afterIdx = m.index + m[0].length;
        const closeIdx = this._innerHTML.indexOf(`</${tag.toLowerCase()}>`, afterIdx);
        const innerTxt = closeIdx > afterIdx ? this._innerHTML.slice(afterIdx, closeIdx) : '';
        child._innerHTML = innerTxt;
        child._textContent = innerTxt.replace(/<[^>]+>/g, '');
        child.parentElement = this;
        child.parentNode = this;
        child.isConnected = this.isConnected;
        this.children.push(child);
      }
    }
    get textContent() {
      return this._textContent || this._innerHTML.replace(/<[^>]+>/g, '');
    }
    set textContent(v) {
      this._textContent = String(v ?? '');
      this._innerHTML = this._textContent;
    }
    get innerText() {
      return this.textContent;
    }
    set innerText(v) {
      this.textContent = v;
    }
    setAttribute(name, val) {
      const sVal = String(val ?? '');
      if (name === 'id') {
        this.id = sVal;
        return;
      }
      if (name === 'class') {
        this.className = sVal;
        return;
      }
      this.attributes.set(name, sVal);
      if (name.startsWith('data-')) {
        const camel = name
          .slice(5)
          .replace(/-([a-z])/g, (_, c) => c.toUpperCase());
        this.dataset[camel] = sVal;
      }
    }
    getAttribute(name) {
      if (name === 'id') return this._id || null;
      if (name === 'class') return this._className || null;
      return this.attributes.has(name) ? this.attributes.get(name) : null;
    }
    hasAttribute(name) {
      if (name === 'id') return Boolean(this._id);
      if (name === 'class') return Boolean(this._className);
      return this.attributes.has(name);
    }
    removeAttribute(name) {
      this.attributes.delete(name);
    }
    appendChild(child) {
      if (!child) return child;
      child.parentElement = this;
      child.parentNode = this;
      child.isConnected = true;
      if (child._id) idMap.set(child._id, child);
      if (Array.isArray(child.children)) {
        child.children.forEach((c) => {
          c.isConnected = true;
          if (c._id) idMap.set(c._id, c);
        });
      }
      this.children.push(child);
      return child;
    }
    insertBefore(newNode, _refNode) {
      return this.appendChild(newNode);
    }
    remove() {
      this.isConnected = false;
      if (this._id && idMap.get(this._id) === this) idMap.delete(this._id);
      if (Array.isArray(this.children)) {
        this.children.forEach((c) => {
          if (c._id && idMap.get(c._id) === c) idMap.delete(c._id);
        });
      }
      if (this.parentElement) {
        this.parentElement.children = this.parentElement.children.filter((c) => c !== this);
      }
    }
    focus() {}
    select() {}
    setSelectionRange(s, e) {
      this.selectionStart = s;
      this.selectionEnd = e;
    }
    addEventListener(type, fn) {
      if (typeof fn !== 'function') return;
      if (!this._listeners.has(type)) this._listeners.set(type, []);
      this._listeners.get(type).push(fn);
    }
    removeEventListener(type, fn) {
      const list = this._listeners.get(type);
      if (!list) return;
      this._listeners.set(type, list.filter((f) => f !== fn));
    }
    dispatchEvent(evt) {
      const type = typeof evt === 'string' ? evt : evt?.type;
      const list = this._listeners.get(type) || [];
      for (const fn of [...list]) {
        fn.call(this, evt || { type, target: this, preventDefault() {}, stopPropagation() {} });
      }
      return true;
    }
    click() {
      return this.dispatchEvent({
        type: 'click',
        target: this,
        preventDefault() {},
        stopPropagation() {},
      });
    }
    closest(sel) {
      if (this._matchesSimple(sel)) return this;
      return this.parentElement ? this.parentElement.closest(sel) : null;
    }
    _matchesSimple(sel) {
      const s = String(sel || '').trim();
      if (!s) return false;
      if (s.startsWith('#')) return this._id === s.slice(1);
      if (s.startsWith('.')) return this.classList.contains(s.slice(1));
      const attrMatch = s.match(/^\[([a-zA-Z0-9_:-]+)(?:="([^"]*)")?\]$/);
      if (attrMatch) {
        const [, attrName, attrVal] = attrMatch;
        if (!this.hasAttribute(attrName)) return false;
        return attrVal === undefined ? true : this.getAttribute(attrName) === attrVal;
      }
      return this.tagName === s.toUpperCase();
    }
    querySelector(sel) {
      return this.querySelectorAll(sel)[0] || null;
    }
    querySelectorAll(sel) {
      const parts = String(sel || '').split(',').map((x) => x.trim()).filter(Boolean);
      const out = [];
      const visit = (node) => {
        for (const child of node.children || []) {
          if (parts.some((p) => child._matchesSimple(p))) out.push(child);
          visit(child);
        }
      };
      visit(this);
      return out;
    }
  }

  const mockDocument = {
    readyState: 'complete',
    cookie: '',
    documentElement: new MockElement('HTML', null),
    head: new MockElement('HEAD', null),
    body: new MockElement('BODY', null),
    activeElement: null,
    _listeners: new Map(),
    createElement(tag) {
      return new MockElement(tag, mockDocument);
    },
    createTextNode(text) {
      return { nodeType: 3, nodeValue: String(text ?? ''), parentElement: null };
    },
    getElementById(id) {
      return idMap.get(String(id || '')) || null;
    },
    querySelector(sel) {
      if (String(sel || '').startsWith('#') && !String(sel).includes(' ') && !String(sel).includes(',')) {
        return this.getElementById(String(sel).slice(1));
      }
      return this.body.querySelector(sel);
    },
    querySelectorAll(sel) {
      return this.body.querySelectorAll(sel);
    },
    addEventListener(type, fn) {
      if (typeof fn !== 'function') return;
      if (!this._listeners.has(type)) this._listeners.set(type, []);
      this._listeners.get(type).push(fn);
    },
    removeEventListener(type, fn) {
      const list = this._listeners.get(type);
      if (!list) return;
      this._listeners.set(type, list.filter((f) => f !== fn));
    },
    dispatchEvent(evt) {
      const type = evt?.type || String(evt);
      for (const fn of this._listeners.get(type) || []) {
        fn(evt);
      }
      return true;
    },
  };
  mockDocument.head.isConnected = true;
  mockDocument.body.isConnected = true;

  // Seed essential editor & chapter DOM elements used by Cluster 1 modules
  [
    ['textarea-chapter-content', 'TEXTAREA'],
    ['textarea-chapter-beats', 'TEXTAREA'],
    ['input-chapter-title', 'INPUT'],
    ['chapter-tree-container', 'DIV'],
    ['quick-chapter-switcher', 'SELECT'],
    ['ai-diff-review-toolbar', 'DIV'],
    ['ai-diff-review-surface', 'DIV'],
    ['ai-diff-pending-count', 'SPAN'],
    ['btn-ai-diff-toggle-edit-view', 'BUTTON'],
    ['fs-status-dot', 'SPAN'],
    ['fs-status-text', 'SPAN'],
  ].forEach(([id, tag]) => {
    const el = mockDocument.createElement(tag);
    el.id = id;
    mockDocument.body.appendChild(el);
  });

  const parsedUrl = new URL(urlOrigin);
  const localStorageMock = {
    _m: new Map(),
    getItem(k) { return this._m.has(k) ? this._m.get(k) : null; },
    setItem(k, v) { this._m.set(k, String(v)); },
    removeItem(k) { this._m.delete(k); },
    clear() { this._m.clear(); },
    key(i) { return Array.from(this._m.keys())[i] || null; },
    get length() { return this._m.size; },
  };

  const safeSetTimeout = (fn, ms = 0) => {
    const id = setTimeout(fn, Math.min(Number(ms) || 0, 50));
    timers.add(id);
    id.unref?.();
    return id;
  };
  const safeSetInterval = (fn, ms = 1000) => {
    const id = setInterval(fn, Math.max(Number(ms) || 1000, 250));
    timers.add(id);
    id.unref?.();
    return id;
  };

  const sandbox = {
    window: null,
    globalThis: null,
    self: null,
    document: mockDocument,
    localStorage: localStorageMock,
    sessionStorage: localStorageMock,
    navigator: {
      userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36',
      onLine: true,
      language: 'vi-VN',
      clipboard: { writeText: async () => {} },
      storage: {
        getDirectory: async () => ({
          name: 'opfs_root',
          getDirectoryHandle: async (n) => ({ name: n, getDirectoryHandle: async (s) => ({ name: s }) }),
        }),
      },
    },
    location: {
      href: parsedUrl.href,
      origin: parsedUrl.origin,
      protocol: parsedUrl.protocol,
      hostname: parsedUrl.hostname,
      pathname: parsedUrl.pathname,
      search: '',
      hash: '',
    },
    history: {
      state: {},
      replaceState(st) { this.state = st; },
      pushState(st) { this.state = st; },
    },
    performance: globalThis.performance,
    crypto: globalThis.crypto,
    TextEncoder: globalThis.TextEncoder,
    TextDecoder: globalThis.TextDecoder,
    Blob: globalThis.Blob,
    URL: globalThis.URL,
    URLSearchParams: globalThis.URLSearchParams,
    CustomEvent: class CustomEvent {
      constructor(type, opts = {}) {
        this.type = type;
        this.detail = opts.detail;
      }
    },
    Event: class Event {
      constructor(type, opts = {}) {
        this.type = type;
        this.bubbles = Boolean(opts.bubbles);
      }
    },
    MutationObserver: class MutationObserver {
      observe() {}
      disconnect() {}
    },
    ResizeObserver: class ResizeObserver {
      observe() {}
      disconnect() {}
    },
    IntersectionObserver: class IntersectionObserver {
      observe() {}
      disconnect() {}
    },
    requestAnimationFrame: (fn) => safeSetTimeout(() => fn(Date.now()), 16),
    cancelAnimationFrame: (id) => clearTimeout(id),
    setTimeout: safeSetTimeout,
    clearTimeout: (id) => { timers.delete(id); clearTimeout(id); },
    setInterval: safeSetInterval,
    clearInterval: (id) => { timers.delete(id); clearInterval(id); },
    addEventListener(type, fn) { mockDocument.addEventListener(`win:${type}`, fn); },
    removeEventListener(type, fn) { mockDocument.removeEventListener(`win:${type}`, fn); },
    dispatchEvent(evt) { return mockDocument.dispatchEvent(evt); },
    matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }),
    scrollTo() {},
    scrollY: 0,
    innerWidth: 1280,
    innerHeight: 800,
    console,
    __cleanupTimers() {
      for (const t of timers) {
        clearTimeout(t);
        clearInterval(t);
      }
      timers.clear();
    },
  };

  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  sandbox.self = sandbox;
  vm.createContext(sandbox);
  return sandbox;
}

export async function runClusterInvariants({ rootDir = process.cwd() } = {}) {
  const details = [];
  let passed = 0;
  let failed = 0;

  async function check(name, fn) {
    try {
      const msg = await fn();
      passed += 1;
      details.push({ check: name, ok: true, detail: msg || 'OK' });
    } catch (err) {
      failed += 1;
      details.push({
        check: name,
        ok: false,
        detail: String(err?.stack || err?.message || err),
      });
    }
  }

  // 1. Kiểm tra biên dịch cú pháp `vm.Script` cho toàn bộ 21 tệp Cụm 1
  for (const modFile of CLUSTER_1_MODULES) {
    await check(`vm_compile_${modFile}`, () => {
      const fullPath = path.join(rootDir, modFile);
      assert.equal(fs.existsSync(fullPath), true, `Thiếu tệp ${modFile}`);
      const src = fs.readFileSync(fullPath, 'utf8');
      new vm.Script(src, { filename: modFile });
      return `Compiled (${src.length} chars)`;
    });
  }

  // 2. Nạp hạ tầng Wave 0 + toàn bộ 21 module Cụm 1 vào VM Sandbox thật
  const sandbox = createMinimalDomAndBrowserSandbox('https://webtieuthuyetdang.id.vn/');
  try {
    await check('boot_all_21_cluster1_modules_in_vm', () => {
      for (const wave0Rel of [
        'modules/system/runtimeOriginConfig.js',
        'modules/ui/biCleanUiGuard.js',
        'i18n_lang_en.js',
      ]) {
        const p = path.join(rootDir, wave0Rel);
        if (fs.existsSync(p)) {
          vm.runInContext(fs.readFileSync(p, 'utf8'), sandbox, { filename: wave0Rel });
        }
      }
      // Pre-seed legacy OPFS `00_App_Dang` into localStorage BEFORE loading mod05 to verify Web boot blocks it!
      sandbox.localStorage.setItem(
        'noir_mobile_workspace_folder_v1',
        JSON.stringify({
          folderName: '00_App_Dang',
          confirmedByUser: true,
          mode: 'opfs',
          opfsBacked: true,
        })
      );
      sandbox.localStorage.setItem(
        'noir_workspace_remembered_folder_v1',
        JSON.stringify({
          folderName: '00_App_Dang',
          mode: 'opfs',
          isFallbackWorkspace: true,
        })
      );

      for (const modFile of CLUSTER_1_MODULES) {
        const code = fs.readFileSync(path.join(rootDir, modFile), 'utf8');
        vm.runInContext(code, sandbox, { filename: modFile });
      }
      assert.ok(sandbox.NoirStudio, 'NoirStudio namespace phải được khởi tạo');
      return 'Loaded 21 Cluster 1 modules cleanly';
    });

    const NS = sandbox.NoirStudio;

    // 3. Kiểm định mod01, mod02, mod03 (EventBus, Models Catalog, Vietnamese NLP)
    await check('mod01_mod02_mod03_kernel_models_and_vn_nlp', () => {
      let receivedPayload = null;
      const handler = (p) => { receivedPayload = p; };
      NS.bus.on('test:cluster1_ping', handler);
      NS.bus.emit('test:cluster1_ping', { ok: true, seq: 246 });
      NS.bus.off?.('test:cluster1_ping', handler);
      assert.deepEqual(receivedPayload, { ok: true, seq: 246 });

      assert.ok(Array.isArray(NS.models) && NS.models.length >= 7, 'mod02 phải có >= 7 mô hình Gemini');
      const recModel = NS.modelAdvisor.getDefaultRecommendedModel();
      assert.ok(recModel && typeof recModel.id === 'string' && recModel.id.length > 0);

      const wc = NS.utils.countVietnameseWords('Đêm mưa xuống phố cổ Hà Nội, tiếng chuông ngân dài.');
      assert.equal(wc, 11, 'Đếm từ tiếng Việt phải chuẩn xác 11 từ');
      const stripped = NS.utils.stripVietnameseDiacritics('Đặng Tiểu Thuyết Ánh Trăng');
      assert.equal(stripped.toLowerCase(), 'dang tieu thuyet anh trang');
      return `models=${NS.models.length}, default=${recModel.id}, words=${wc}`;
    });

    // 4. Kiểm định mod04: FNV-1a / CRC32 + Nén chuỗi UTF-8 Tiếng Việt + CJK round-trip 100% + migrationUpsertChapter
    await check('mod04_fnv1a_utf8_cjk_roundtrip_and_migration_upsert', async () => {
      const codec = NS.idb.codec;
      const h1 = codec.computeFnv1aHash('Bản thảo Tiếng Việt 漢字 かな 한글');
      const h2 = codec.computeFnv1aHash('Bản thảo Tiếng Việt 漢字 かな 한글');
      const hTampered = codec.computeFnv1aHash('Bản thảo Tiếng Việt Đã Sửa 漢字 かな 한글');
      assert.equal(h1, h2);
      assert.notEqual(h1, hTampered);

      const sealed = codec.sealSignedRecord('chap_test', { text: 'Mưa đêm rơi trên mái ngói cổ.' });
      assert.equal(codec.unwrapSignedRecord(sealed).intact, true);
      const corrupted = { ...sealed, payload: { text: 'Mưa đêm bị sửa chữ.' } };
      assert.equal(codec.unwrapSignedRecord(corrupted).intact, false, 'Phải phát hiện hỏng mã băm FNV-1a');

      // Tạo payload > 600 ký tự lặp token + chữ Việt có dấu + Hán tự + Kana + Hangul để kích hoạt nén Z1:
      const richChapters = Array.from({ length: 5 }, (_, idx) => ({
        id: `c_${idx + 1}`,
        displayTitle: `Chương ${idx + 1}: Bóng tối trong phòng nhân vật không thể bỗng nhiên biến mất`,
        status: idx % 2 === 0 ? 'APPROVED' : 'DRAFT',
        wordCount: 1280 + idx,
        updatedAt: 1700000000000 + idx,
        createdAt: 1700000000000,
        order: idx,
        beats: 'nhân vật trong phòng bỗng nhiên phát hiện mật thư',
        content: `Chương ${idx + 1} — Ánh trăng chiếu qua khung cửa: 夜明けの霧、龍の記憶、달빛 아래의 비밀 (${idx}).`,
      }));
      const rawJson = JSON.stringify(richChapters);
      const compressed = codec.compressJsonSafely(rawJson);
      assert.equal(compressed.startsWith('Z1:'), true, 'Payload lặp phải được nén bằng dictionary Z1:');
      assert.ok(compressed.length < rawJson.length, 'Chuỗi nén phải ngắn hơn bản gốc');
      const decompressed = codec.decompressJsonSafely(compressed);
      assert.equal(decompressed, rawJson, 'Giải nén UTF-8 Việt + CJK round-trip phải khớp 100% từng ký tự');

      // Kiểm chứng NS.migrationUpsertChapter giữ bản mới hơn & cất bản cũ vào noir_v36_version_history_vault
      assert.equal(typeof NS.migrationUpsertChapter, 'function');
      await NS.migrationUpsertChapter({
        id: 'chap_mig_01',
        title: 'Chương Di Cư 1',
        content: 'Bản mới viết lúc 18h trên tên miền mới',
        updatedAt: 200000,
      });
      const conflictRes = await NS.migrationUpsertChapter({
        id: 'chap_mig_01',
        title: 'Chương Di Cư 1 (Cũ)',
        content: 'Bản cũ lúc 09h từ github.io',
        updatedAt: 100000,
      });
      assert.equal(conflictRes.ok, true);
      assert.equal(conflictRes.action, 'conflict_merged');
      assert.equal(conflictRes.winner.content, 'Bản mới viết lúc 18h trên tên miền mới');
      const vaultArr = JSON.parse(sandbox.localStorage.getItem('noir_v36_version_history_vault') || '[]');
      assert.ok(
        vaultArr.some((v) => String(v.content || '').includes('Bản cũ lúc 09h từ github.io')),
        'Bản cũ xung đột phải được cất vào noir_v36_version_history_vault'
      );
      return `FNV1a=${h1}, Z1=${compressed.length}/${rawJson.length}B, upsert=${conflictRes.action}`;
    });

    // 5. Kiểm định mod05: tắt tự nạp OPFS `00_App_Dang` trên Web & nối đúng `openWorkspaceSyncModal` + `appDownloadHub.openHubModal`
    await check('mod05_disables_web_opfs_00_app_dang_and_wires_modals', async () => {
      const fsEngine = NS.fsEngine;
      assert.ok(fsEngine, 'NS.fsEngine phải tồn tại');
      assert.equal(fsEngine.isConnected(), false, 'Khởi động trên Web không được tự gắn 00_App_Dang');
      assert.equal(fsEngine.opfsRootHandle, null, 'opfsRootHandle phải bằng null trên Web boot');
      const restored = await fsEngine.tryRestoreSavedFolderHandle();
      assert.equal(restored, false, 'tryRestoreSavedFolderHandle trên Web phải chặn OPFS 00_App_Dang');
      assert.equal(fsEngine.getConnectedFolderName(), '', 'Tên thư mục đang nối phải rỗng');
      assert.equal(fsEngine.opfsRootHandle, null);

      // Mở hộp thoại Chọn Nơi Lưu Dữ Liệu Thật trên Web (allowDesktopNativeBtn: false) và bấm thật 2 nút
      let gdriveModalOpened = 0;
      let downloadHubArg = null;
      NS.workspaceSync = {
        openWorkspaceSyncModal() { gdriveModalOpened += 1; },
      };
      NS.appDownloadHub = {
        openHubModal(view) { downloadHubArg = view; },
      };

      const p1 = fsEngine.openDeviceWorkspaceFolderPickerModal({ allowDesktopNativeBtn: false });
      const modal1 = sandbox.document.getElementById('modal-device-workspace-folder-picker');
      assert.ok(modal1, 'Phải mở #modal-device-workspace-folder-picker');
      assert.equal(
        modal1.innerHTML.includes('bns-modal-header-bar'),
        true,
        'Thanh tiêu đề hộp thoại chọn nơi lưu phải căn giữa bằng .bns-modal-header-bar'
      );
      const btnGdrive = modal1.querySelector('#btn-real-folder-open-gdrive');
      assert.ok(btnGdrive, 'Phải có nút #btn-real-folder-open-gdrive');
      assert.equal(btnGdrive.className.includes('min-h-[48px]'), true);
      btnGdrive.click();
      await p1;
      assert.equal(gdriveModalOpened, 1, 'Bấm nút Google Drive phải gọi NS.workspaceSync.openWorkspaceSyncModal()');

      const p2 = fsEngine.openDeviceWorkspaceFolderPickerModal({ allowDesktopNativeBtn: false });
      const modal2 = sandbox.document.getElementById('modal-device-workspace-folder-picker');
      const btnDl = modal2.querySelector('#btn-real-folder-download-app');
      assert.ok(btnDl, 'Phải có nút #btn-real-folder-download-app');
      assert.equal(btnDl.className.includes('min-h-[48px]'), true);
      btnDl.click();
      await p2;
      assert.equal(downloadHubArg, 'root', 'Bấm nút tải ứng dụng phải gọi appDownloadHub.openHubModal("root")');

      return 'OPFS 00_App_Dang blocked on Web; gdrive + downloadHub buttons verified';
    });

    // 6. Kiểm định mod07: BM25+ RAG xếp hạng đúng đoạn văn khớp từ khóa tiếng Việt cao nhất lên đầu
    await check('mod07_bm25_vietnamese_ranking_accuracy', () => {
      const rag = NS.rag;
      assert.ok(rag, 'NS.rag phải tồn tại');
      const sampleChapters = [
        {
          id: 'rag_c1',
          displayTitle: 'Chương 1: Buổi Sáng Quán Cà Phê',
          status: 'APPROVED',
          content:
            'Minh ngồi bên hiên quán nhỏ uống tách cà phê đen nóng hổi, lắng nghe tiếng xe điện leng keng đầu phố.',
        },
        {
          id: 'rag_c2',
          displayTitle: 'Chương 2: Bí Mật Đáy Giếng Cổ',
          status: 'APPROVED',
          content:
            'Dưới đáy giếng đá phủ rêu xanh, Lâm tìm thấy chiếc đồng hồ quả quýt bằng bạc khắc ký hiệu hoa bách hợp cổ.',
        },
        {
          id: 'rag_c3',
          displayTitle: 'Chương 3: Chuyến Tàu Đêm Sương Mù',
          status: 'DRAFT',
          content:
            'Con tàu lao nhanh qua thung lũng sương trắng, để lại vệt khói xám dài trên sườn đồi thông.',
        },
      ];

      rag.chunks = rag.chunker.buildChunksFromChapters(sampleChapters);
      rag.scorer.compileInvertedIndex(rag.chunks);
      const hits = rag.scorer.rankChunksForQuery(rag.chunks, 'chiếc đồng hồ quả quýt bằng bạc dưới đáy giếng', {
        topK: 3,
      });
      assert.ok(Array.isArray(hits) && hits.length >= 1, 'BM25 phải trả về kết quả khớp');
      assert.equal(hits[0].chapterId, 'rag_c2', 'Đoạn chứa đồng hồ quả quýt dưới đáy giếng phải đứng hạng #1');
      if (hits.length > 1) {
        assert.ok(hits[0].score > hits[1].score, 'Điểm BM25 hạng #1 phải lớn hơn hạng #2 rõ rệt');
      }
      return `topHit=${hits[0].chapterId} (score=${hits[0].score})`;
    });

    // 7. Kiểm định mod09 & mod36: khóa bảo vệ di cư `NoirStudio.migrationState = { active: true }` + Undo/Redo chuẩn xác
    await check('mod09_mod36_migration_lock_and_undo_redo_integrity', async () => {
      const autoSaver = NS.autoSaver;
      const shield = NS.zeroReloadShield;
      assert.ok(autoSaver && shield, 'autoSaver & zeroReloadShield phải tồn tại');

      const cm = NS.chapterManager;
      const created = cm.createNewChapter('Chương Kiểm Định Undo');
      NS.state = NS.state || {};
      NS.state.activeChapterId = created.id;
      const editor = sandbox.document.getElementById('textarea-chapter-content');
      editor.value = 'Câu mở đầu bản thảo gốc trước khi sửa.';
      cm.syncEditorToActiveChapter();

      // Khi migrationState.active = true -> mọi hàm tự lưu của mod09 và mod36 phải nhường quyền an toàn!
      const savesBefore = autoSaver.statusUI.saveTelemetry.totalSavesCount;
      NS.migrationState = { active: true, phase: 'phase_b_chapters_upsert', progress: 70 };
      editor.value = ''; // Giả lập trạng thái DOM rỗng giữa pha chuyển giao
      const saveDuringMig = await autoSaver.triggerSave(false);
      const manualDuringMig = await NS.saveFullAppStateNow('heartbeat_test');
      const snapDuringMig = shield.dirtyProtector
        ? shield.dirtyProtector.captureEmergencySnapshotNow('test_during_migration')
        : (await shield.init(), shield.dirtyProtector.captureEmergencySnapshotNow('test_during_migration'));

      assert.equal(saveDuringMig, false, 'mod09 triggerSave phải trả về false khi migrationState.active === true');
      assert.equal(manualDuringMig.deferredByMigration, true, 'saveFullAppStateNow phải hoãn khi đang di cư');
      assert.equal(snapDuringMig, false, 'mod36 captureEmergencySnapshotNow phải nhường quyền khi đang di cư');
      assert.equal(
        autoSaver.statusUI.saveTelemetry.totalSavesCount,
        savesBefore,
        'Không được tăng bộ đếm ghi đè khi đang di cư'
      );
      assert.equal(
        cm.getActiveChapter().content,
        'Câu mở đầu bản thảo gốc trước khi sửa.',
        'Nội dung chương trong RAM không được bị ghi đè thành rỗng khi đang di cư!'
      );

      // Mở khóa di cư -> Lưu bình thường & kiểm chứng Undo / Redo khôi phục đúng văn bản trước/sau
      NS.migrationState = { active: false, phase: 'idle', progress: 100 };
      autoSaver.undoStack.clearHistoryForChapter(created.id);
      autoSaver.undoStack.getOrCreateChapterHistory(created.id, 'Đoạn văn thứ nhất của chương.');
      editor.value = 'Đoạn văn thứ nhất của chương.\n\nĐoạn văn thứ hai vừa viết thêm bằng tiếng Việt.';
      autoSaver.forcePushUndoSnapshot(editor.value, 'Viết thêm đoạn 2');

      assert.equal(autoSaver.undoStack.canUndo(created.id), true);
      const undoneOk = autoSaver.undo();
      assert.equal(undoneOk, true);
      assert.equal(editor.value, 'Đoạn văn thứ nhất của chương.', 'Undo phải khôi phục chính xác văn bản trước');

      assert.equal(autoSaver.undoStack.canRedo(created.id), true);
      const redoneOk = autoSaver.redo();
      assert.equal(redoneOk, true);
      assert.equal(
        editor.value,
        'Đoạn văn thứ nhất của chương.\n\nĐoạn văn thứ hai vừa viết thêm bằng tiếng Việt.',
        'Redo phải khôi phục chính xác văn bản sau'
      );

      const normalSaveOk = await autoSaver.triggerSave(false);
      assert.equal(normalSaveOk, true, 'Sau khi tắt migrationState.active, tự lưu 3 tầng phải hoạt động bình thường');
      assert.equal(shield.helper.isLiveReloadMessage('reload'), true);
      return 'Migration barrier blocked empty overwrite; Undo/Redo restored exact Vietnamese text';
    });

    // 8. Kiểm định mod08, mod10 & mod11: Time-Machine snapshot, LCS Diff tiếng Việt & cờ data-preserve-glyphs
    await check('mod08_mod10_mod11_timemachine_diff_and_glyph_exemptions', async () => {
      const cm = NS.chapterManager;
      cm.renderChapterTreeAndQuickSwitcher();
      const treeEl = sandbox.document.getElementById('chapter-tree-container');
      assert.equal(
        treeEl.getAttribute('data-preserve-glyphs'),
        'true',
        'mod08 phải gắn data-preserve-glyphs="true" lên #chapter-tree-container'
      );

      // mod10: Chụp 2 mốc Time-Machine trước & sau khi sửa chương và đối chiếu khác biệt
      const vault = NS.versionVault;
      const chap = cm.getActiveChapter();
      const editor = sandbox.document.getElementById('textarea-chapter-content');
      editor.value = 'Ánh đèn vàng chiếu xuống mặt bàn gỗ sồi.';
      cm.syncEditorToActiveChapter();
      const snap1 = await vault.createSnapshot('Mốc thử nghiệm 1', 'MANUAL_BOOKMARK', { bypassThrottle: true });
      assert.ok(snap1 && snap1.id, 'Phải tạo được snapshot 1');

      editor.value = 'Ánh đèn vàng chiếu xuống mặt bàn gỗ sồi.\nMột bức thư niêm phong sáp đỏ nằm ở góc bàn.';
      cm.syncEditorToActiveChapter();
      const snap2 = await vault.createSnapshot('Mốc thử nghiệm 2', 'MANUAL_BOOKMARK', { bypassThrottle: true });
      assert.ok(snap2 && snap2.id, 'Phải tạo được snapshot 2');

      const summary = vault.pairComparator.compareTwoSnapshotsSummary(snap1, snap2);
      assert.ok(summary.netWordChange > 0, 'Time-Machine phải ghi nhận số từ tăng dương');
      assert.ok(
        summary.modifiedChapters.some((m) => m.id === chap.id),
        'Time-Machine phải nhận diện đúng chương vừa chỉnh sửa'
      );

      // mod11: LCS Word Diff nhận diện chính xác từ/câu thêm và xóa tiếng Việt + gắn data-preserve-glyphs="true"
      const DiffEngine = sandbox.MyersAndLCSWordDiffEngine;
      assert.ok(DiffEngine, 'MyersAndLCSWordDiffEngine phải tồn tại');
      const oldVi = 'Hắn bước qua cây cầu đá cũ trong đêm mưa lạnh.';
      const newVi = 'Hắn âm thầm bước qua cây cầu sắt mới trong đêm mưa lạnh.';
      const ops = DiffEngine.computeWordDiff(oldVi, newVi);
      const insertedText = ops.filter((o) => o.type === 'INSERT').map((o) => o.value).join(' ');
      const deletedText = ops.filter((o) => o.type === 'DELETE').map((o) => o.value).join(' ');
      assert.equal(insertedText.includes('âm thầm'), true, 'LCS Diff phải bắt đúng cụm từ thêm "âm thầm"');
      assert.equal(insertedText.includes('sắt mới'), true, 'LCS Diff phải bắt đúng cụm từ thêm "sắt mới"');
      assert.equal(deletedText.includes('đá cũ'), true, 'LCS Diff phải bắt đúng cụm từ xóa "đá cũ"');

      NS.aiDiff.chapterDiffMap[chap.id] = {
        originalText: oldVi,
        mode: 'APPEND',
        createdAt: Date.now(),
        segments: [{ id: 'seg_1', type: 'AI', text: newVi, originalAiText: newVi }],
      };
      NS.aiDiff.refreshReviewSurfaceForActiveChapter();
      const diffSurface = sandbox.document.getElementById('ai-diff-review-surface');
      assert.equal(
        diffSurface.getAttribute('data-preserve-glyphs'),
        'true',
        'mod11 phải gắn data-preserve-glyphs="true" lên #ai-diff-review-surface'
      );

      return `netWordDelta=+${summary.netWordChange}, diffOps=${ops.length}`;
    });

    // 9. Kiểm định mod06, mod12..mod19, mod30 (Doc Importer, Story Bible, POV, Dynamic OAuth2 Hint, I18n 0-Emoji Fallback)
    await check('mod06_mod12_to_mod19_mod30_bible_pov_oauth_and_i18n', () => {
      // mod06: Chuẩn hóa NFC tiếng Việt
      const nfdSample = 'Ch\u01B0\u01A1ng 1: B\u00ED M\u1EADt'.normalize('NFD');
      const normalizedVi = NS.docParser.normalizeVietnameseText(nfdSample);
      assert.equal(normalizedVi, normalizedVi.normalize('NFC'));

      // mod12: Kiểm toán nhất quán đại từ xưng hô nhân vật
      const pronounWarnings = NS.storyBible.relationshipEngine.auditPronounConsistencyInText(
        '- Bổn tọa không chấp nhận lời giải thích này! (Thám tử Minh)',
        [{ name: 'Thám tử Minh', speechStyle: 'Hiện đại lạnh lùng: xưng tôi - gọi anh' }]
      );
      assert.equal(pronounWarnings.length, 1, 'Story Bible phải phát hiện lỗi lệch đại từ cổ trang "bổn tọa"');

      // mod13: Kiểm toán lỗi nhảy điểm nhìn POV (Head-Hopping)
      NS.sceneBuilder.ensureSubSystems();
      const povAuditWarn = NS.sceneBuilder.auditor.auditSceneContentAgainstPOV(
        'Tôi lặng lẽ khóa cửa phòng lại. Ở bên kia bàn, hắn tự nhủ phải giấu kỹ chiếc chìa khóa.',
        'Ngôi thứ nhất (Xưng Tôi)'
      );
      assert.equal(povAuditWarn.status, 'WARNING', 'mod13 phải cảnh báo lỗi nhảy điểm nhìn Ngôi 1 + "hắn tự nhủ"');
      const povAuditClean = NS.sceneBuilder.auditor.auditSceneContentAgainstPOV(
        'Tôi lặng lẽ khóa cửa phòng lại và lắng nghe tiếng bước chân ngoài hành lang.',
        'Ngôi thứ nhất (Xưng Tôi)'
      );
      assert.equal(povAuditClean.status, 'CLEAN');

      // mod14 & mod15: System Prompts Studio & API Key Sanitizer
      const readiness = NS.sysPrompts.getReadinessMatrix();
      assert.ok(readiness, 'mod14 readiness matrix phải hoạt động');
      const cleanKey = NS.geminiRouter.vaultMgr.sanitizeKeyString('  "AIzaSyTestKey_1234567890" \n');
      assert.equal(cleanKey, 'AIzaSyTestKey_1234567890');

      // mod16: OAuth2 Origin Hint động (0 còn chuỗi cứng quycryparis-cyber.github.io)
      const mod16Src = fs.readFileSync(path.join(rootDir, 'mod16_master_prompt_synthesizer_two_step.js'), 'utf8');
      assert.equal(
        mod16Src.includes('quycryparis-cyber.github.io'),
        false,
        'mod16 không được còn chứa chuỗi cứng quycryparis-cyber.github.io'
      );
      const oauthHtmlCanonical = NS.aiGuides.buildGoogleDriveOAuthGuideStepsHtml();
      assert.equal(
        oauthHtmlCanonical.includes('https://webtieuthuyetdang.id.vn'),
        true,
        'Hướng dẫn OAuth2 trên tên miền chính phải gợi ý đúng https://webtieuthuyetdang.id.vn'
      );

      // Giả lập chạy trên file:// -> phải fallback về PRIMARY_CANONICAL_ORIGIN qua runtimeOriginConfig
      const expectedPrimaryOrigin = NS.runtimeOriginConfig.PRIMARY_CANONICAL_ORIGIN;
      assert.ok(
        expectedPrimaryOrigin === 'https://webtieuthuyetdang.pages.dev' || expectedPrimaryOrigin === 'https://webtieuthuyetdang.id.vn',
        `PRIMARY_CANONICAL_ORIGIN phải hợp lệ (${expectedPrimaryOrigin})`
      );
      sandbox.location.protocol = 'file:';
      sandbox.location.origin = 'null';
      sandbox.location.hostname = '';
      const oauthHtmlFileFallback = NS.aiGuides.buildGoogleDriveOAuthGuideStepsHtml();
      assert.equal(
        oauthHtmlFileFallback.includes(expectedPrimaryOrigin),
        true,
        `Khi chạy từ file://, OAuth2 hint phải trả về ${expectedPrimaryOrigin}`
      );
      sandbox.location.protocol = 'https:';
      sandbox.location.origin = 'https://webtieuthuyetdang.id.vn';
      sandbox.location.hostname = 'webtieuthuyetdang.id.vn';

      // mod17, mod18, mod19: Output controller, Mode 5 Studio & Smart Approval Readiness
      assert.ok(NS.tab3Output || NS.wordRichPro, 'mod17 phải khởi tạo thành công');
      assert.ok(NS.mode5Studio, 'mod18 mode5Studio phải khởi tạo thành công');
      const wordReadiness = NS.approvalExtractor.buildChapterWordTargetReadiness(50);
      assert.ok(Array.isArray(wordReadiness) && wordReadiness.length >= 1, 'mod19 phải tính đúng tiến độ từ');

      // mod30: Bootloader contract & dịch đa ngữ tương thích chuỗi đã gỡ emoji
      assert.ok(Array.isArray(NS.THIRTY_MODULES_CONTRACT) && NS.THIRTY_MODULES_CONTRACT.length >= 30);
      const trStripped = NS.i18n.translateText('Tải nốt 3 gói còn thiếu', 'en');
      assert.equal(trStripped, 'Download Remaining 3 Packs');

      return 'All mod06, mod12..19, mod30 contracts & dynamic OAuth2 origin verified';
    });
  } finally {
    sandbox.__cleanupTimers();
  }

  return {
    clusterId: 'cluster_1',
    total: passed + failed,
    passed,
    failed,
    details,
  };
}

export default runClusterInvariants;
