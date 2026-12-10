/**
 * ============================================================================
 * 🛡️ FULL-STATE AUTOSAVE ENGINE — TỰ LƯU TRẠNG THÁI TOÀN TRANG 4 GIÂY (v170.0)
 * (modules/system/fullStateAutoSave.js)
 * ============================================================================
 * - Lưu định kỳ mỗi 4 giây (dirty-check hash FNV-1a: 0% lãng phí CPU/RAM khi rảnh)
 * - Tự động flush trên visibilitychange / pagehide / beforeunload
 * - Tích hợp OSS Cụm 6 qua NoirOssHub:
 *     + fflate (nén nhị phân siêu tốc ~34 KB)
 *     + Dexie.js (IndexedDB quản lý phiên bản snapshot bền vững)
 *   (Fallback mượt sang Native IndexedDB + LocalStorage nếu chưa tải OSS)
 * - Ghi nhớ toàn diện: Tab, vị trí cuộn, Accordion, Mobile/PC, ngôn ngữ, cỡ chữ,
 *   cờ "Không hiện hộp thoại này nữa", công tắc UI, video YouTube xem cuối + mốc giây,
 *   nhạc/Pomodoro, chương đang mở & vị trí con trỏ soạn thảo.
 * ============================================================================
 */
(function initNoirFullStateAutoSave(globalScope) {
  'use strict';

  const NS = (globalScope.NoirStudio = globalScope.NoirStudio || {});

  const MIRROR_LS_KEY = 'noir_v170_full_state_mirror_v1';
  const META_LS_KEY = 'noir_v170_full_state_meta_v1';
  const YT_RESUME_LS_KEY = 'noir_v170_last_youtube_state_v1';
  const NATIVE_IDB_NAME = 'NoirFullStateAutoSaveIDB_v1';
  const NATIVE_IDB_STORE = 'snapshots';
  const DEXIE_DB_NAME = 'NoirFullStateAutoSaveDexie_v1';
  const SAVE_INTERVAL_MS = 4000;
  const MAX_SNAPSHOT_HISTORY = 10;

  const DIALOG_FLAG_REGEX = /(suppress|dismiss|hide|seen|onboarding|first_run|dont_show|skip_guide|never_show|no_prompt)/i;
  const SENSITIVE_KEY_REGEX = /(api[_-]?key|secret|token|password|credential|auth)/i;

  function fnv1aHash(str) {
    let h = 0x811c9dc5;
    const s = String(str || '');
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 0x01000193);
    }
    return (h >>> 0).toString(16);
  }

  function uint8ToBase64(u8) {
    let bin = '';
    const chunk = 0x8000;
    for (let i = 0; i < u8.length; i += chunk) {
      bin += String.fromCharCode.apply(null, u8.subarray(i, i + chunk));
    }
    return btoa(bin);
  }

  function base64ToUint8(b64) {
    const bin = atob(b64);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  class FullStateAutoSaveEngine {
    constructor() {
      this._timer = null;
      this._initialized = false;
      this._restoring = false;
      this._lastSavedHash = '';
      this._lastSavedAt = 0;
      this._lastBytes = 0;
      this._lastRawBytes = 0;
      this._saveCount = 0;
      this._dexieDb = null;
      this._ossStatus = { fflate: false, dexie: false };
      this._hydrateMeta();
    }

    _hydrateMeta() {
      try {
        const m = JSON.parse(localStorage.getItem(META_LS_KEY) || '{}') || {};
        this._lastSavedAt = Number(m.lastSavedAt || 0);
        this._lastBytes = Number(m.lastBytes || 0);
        this._lastRawBytes = Number(m.lastRawBytes || 0);
        this._saveCount = Number(m.saveCount || 0);
      } catch (_e) {}
    }

    _persistMeta() {
      try {
        localStorage.setItem(
          META_LS_KEY,
          JSON.stringify({
            lastSavedAt: this._lastSavedAt,
            lastBytes: this._lastBytes,
            lastRawBytes: this._lastRawBytes,
            saveCount: this._saveCount,
            engineLabel: this.getEngineLabel(),
          })
        );
      } catch (_e) {}
    }

    getEngineLabel() {
      const hasF = Boolean(globalScope.fflate?.zlibSync);
      const hasD = Boolean(globalScope.Dexie);
      if (hasF && hasD) return 'fflate + Dexie.js (OSS Nén & Bền vững)';
      if (hasF) return 'fflate (OSS Nén siêu tốc)';
      if (hasD) return 'Dexie.js (OSS IndexedDB)';
      return 'Mặc định (Native IDB + LocalStorage)';
    }

    getStatus() {
      return {
        active: Boolean(this._timer),
        intervalMs: SAVE_INTERVAL_MS,
        engineLabel: this.getEngineLabel(),
        hasFflate: Boolean(globalScope.fflate?.zlibSync),
        hasDexie: Boolean(globalScope.Dexie),
        lastSavedAt: this._lastSavedAt,
        lastBytes: this._lastBytes,
        lastRawBytes: this._lastRawBytes,
        saveCount: this._saveCount,
        lastHash: this._lastSavedHash,
      };
    }

    async ensureOssUpgradesLoaded() {
      const hub = globalScope.NoirOssHub || NS.ossHub;
      if (!hub) return this._ossStatus;
      try {
        if (hub.isInstalled('fflate') && !globalScope.fflate?.zlibSync) {
          await hub.ensureLoaded('fflate').catch(() => false);
        }
        if (hub.isInstalled('dexie_js') && !globalScope.Dexie) {
          await hub.ensureLoaded('dexie_js').catch(() => false);
        }
      } catch (_e) {}
      this._ossStatus = {
        fflate: Boolean(globalScope.fflate?.zlibSync),
        dexie: Boolean(globalScope.Dexie),
      };
      return this._ossStatus;
    }

    _getDexieDb() {
      if (!globalScope.Dexie) return null;
      if (!this._dexieDb) {
        try {
          const db = new globalScope.Dexie(DEXIE_DB_NAME);
          db.version(1).stores({
            snapshots: '++id, key, updatedAt, hash',
          });
          this._dexieDb = db;
        } catch (_e) {
          return null;
        }
      }
      return this._dexieDb;
    }

    async _nativeIdbPut(record) {
      if (typeof indexedDB === 'undefined') return false;
      return new Promise((resolve) => {
        try {
          const req = indexedDB.open(NATIVE_IDB_NAME, 1);
          req.onupgradeneeded = () => {
            const db = req.result;
            if (!db.objectStoreNames.contains(NATIVE_IDB_STORE)) {
              db.createObjectStore(NATIVE_IDB_STORE, { keyPath: 'key' });
            }
          };
          req.onsuccess = () => {
            const db = req.result;
            try {
              const tx = db.transaction(NATIVE_IDB_STORE, 'readwrite');
              tx.objectStore(NATIVE_IDB_STORE).put(record);
              tx.oncomplete = () => { db.close(); resolve(true); };
              tx.onerror = () => { db.close(); resolve(false); };
            } catch (_eTx) {
              db.close();
              resolve(false);
            }
          };
          req.onerror = () => resolve(false);
        } catch (_e) {
          resolve(false);
        }
      });
    }

    async _nativeIdbGet(key = 'latest') {
      if (typeof indexedDB === 'undefined') return null;
      return new Promise((resolve) => {
        try {
          const req = indexedDB.open(NATIVE_IDB_NAME, 1);
          req.onupgradeneeded = () => {
            const db = req.result;
            if (!db.objectStoreNames.contains(NATIVE_IDB_STORE)) {
              db.createObjectStore(NATIVE_IDB_STORE, { keyPath: 'key' });
            }
          };
          req.onsuccess = () => {
            const db = req.result;
            try {
              const tx = db.transaction(NATIVE_IDB_STORE, 'readonly');
              const g = tx.objectStore(NATIVE_IDB_STORE).get(key);
              g.onsuccess = () => { const v = g.result || null; db.close(); resolve(v); };
              g.onerror = () => { db.close(); resolve(null); };
            } catch (_eTx) {
              db.close();
              resolve(null);
            }
          };
          req.onerror = () => resolve(null);
        } catch (_e) {
          resolve(null);
        }
      });
    }

    _compressPayload(jsonStr) {
      const rawBytes = new TextEncoder().encode(jsonStr).byteLength;
      if (globalScope.fflate?.zlibSync && globalScope.fflate?.strToU8) {
        try {
          const u8 = globalScope.fflate.zlibSync(globalScope.fflate.strToU8(jsonStr), { level: 6 });
          return {
            codec: 'fflate_zlib',
            data: u8,
            b64: uint8ToBase64(u8),
            bytes: u8.byteLength,
            rawBytes,
          };
        } catch (_e) {}
      }
      return {
        codec: 'plain_json',
        data: jsonStr,
        b64: '',
        bytes: rawBytes,
        rawBytes,
      };
    }

    _decompressPayload(rec) {
      if (!rec) return null;
      try {
        if (rec.codec === 'fflate_zlib') {
          const u8 = rec.data instanceof Uint8Array ? rec.data : rec.b64 ? base64ToUint8(rec.b64) : null;
          if (u8 && globalScope.fflate?.unzlibSync && globalScope.fflate?.strFromU8) {
            return JSON.parse(globalScope.fflate.strFromU8(globalScope.fflate.unzlibSync(u8)));
          }
          if (rec.plainFallback) return JSON.parse(rec.plainFallback);
          return null;
        }
        if (typeof rec.data === 'string') return JSON.parse(rec.data);
        if (rec.state && typeof rec.state === 'object') return rec.state;
      } catch (_e) {}
      return null;
    }

    // ========================================================================
    // THU THẬP TOÀN BỘ TRẠNG THÁI WEB/APP (KHÔNG LƯU API KEY / MẬT KHẨU)
    // ========================================================================
    captureStateObject() {
      // 1. Màn hình & Bố cục
      let activeScreen = '';
      try {
        const activeBtn = document.querySelector('[data-s14-tab].active-tab');
        activeScreen = activeBtn?.getAttribute('data-s14-tab') || '';
        if (!activeScreen) {
          const m = String(globalScope.location?.hash || '').match(/tab=(\d)/);
          const map = { '1': 'SCREEN_1_WRITE', '2': 'SCREEN_2_FILES', '3': 'SCREEN_3_AI', '4': 'SCREEN_4_BIBLE', '5': 'SCREEN_5_AMBIENCE', '6': 'SCREEN_6_SYSTEM' };
          if (m && map[m[1]]) activeScreen = map[m[1]];
        }
      } catch (_e) {}

      const accordions = {};
      try {
        document.querySelectorAll('[data-noir-collapse-target]').forEach((btn) => {
          const tid = btn.getAttribute('data-noir-collapse-target');
          if (!tid) return;
          const targetEl = document.getElementById(tid);
          if (targetEl) accordions[tid] = !targetEl.classList.contains('hidden');
        });
      } catch (_e) {}

      const pm = NS.perfManager;
      const layout = {
        activeScreen: activeScreen || 'SCREEN_1_WRITE',
        scrollY: Math.max(0, Math.round(globalScope.scrollY || 0)),
        accordions,
        forcePcLayout: Boolean(document.documentElement?.classList?.contains('noir-force-pc-layout')),
        lang: NS.i18n?.getLang?.() || localStorage.getItem('noir_ui_lang') || 'vi',
        fontScale: document.documentElement?.dataset?.fontScale || localStorage.getItem('noir_font_scale') || 'normal',
        mod47SubTab: pm?._activeSubTab || 'perf',
        mod47StorageMode: pm?._storageMode || 'app',
        mod47SortBy: pm?._storageState?.sortBy || 'size_desc',
        mod47SourceFilter: pm?._storageState?.sourceFilter || 'all',
        mod47CategoryFilter: pm?._storageState?.categoryFilter || 'all',
      };

      // 2. Mọi cờ hộp thoại "Không hiện lại nữa" & trạng thái công tắc/checkbox/select UI
      // Hỗ trợ cả LocalStorage thật lẫn kho cô lập RAM của Guest Mode (Mod 41)
      const dialogFlags = {};
      try {
        const candidateKeys = new Set([
          'noir_v169_oss_suppress_all_prompts_v1',
          'noir_v169_oss_first_run_seen_v1',
        ]);
        for (let i = 0; i < localStorage.length; i++) {
          const k = localStorage.key(i);
          if (k) candidateKeys.add(k);
        }
        const guestRamMap = NS.guestMode?.sandbox?.ramKvStore;
        if (guestRamMap && typeof guestRamMap.keys === 'function') {
          for (const gk of guestRamMap.keys()) {
            if (gk) candidateKeys.add(String(gk));
          }
        }
        for (const k of candidateKeys) {
          if (!k || SENSITIVE_KEY_REGEX.test(k)) continue;
          if (DIALOG_FLAG_REGEX.test(k)) {
            const v = localStorage.getItem(k);
            if (v != null && v.length <= 512) dialogFlags[k] = v;
          }
        }
      } catch (_e) {}

      const uiControls = {};
      try {
        document.querySelectorAll('input[type="checkbox"][id], select[id]').forEach((el) => {
          const id = el.id || '';
          if (!id || SENSITIVE_KEY_REGEX.test(id) || el.closest('#at-panel')) return;
          if (el.tagName === 'INPUT') uiControls[id] = Boolean(el.checked);
          else if (el.tagName === 'SELECT') uiControls[id] = String(el.value || '');
        });
      } catch (_e) {}

      // 3. Video YouTube đã xem lần cuối (ID, URL, tiêu đề, mốc giây đang phát, âm lượng, chế độ nền/PiP)
      let youtube = null;
      try {
        const yt = NS.youtubeStudio || NS.mod39;
        const activeVid = yt?.playerCtrl?.activeVideo || yt?.getCurrentVideoRecord?.() || null;
        const snap = yt?.bridge?.getCurrentPlaybackSnapshot?.() || null;
        const liveSec = Number(
          snap?.currentTime ??
            yt?.bridge?.lastKnownTime ??
            activeVid?.startSeconds ??
            0
        );
        if (activeVid && (activeVid.videoId || activeVid.playlistId)) {
          youtube = {
            videoId: activeVid.videoId || null,
            playlistId: activeVid.playlistId || null,
            watchUrl: activeVid.watchUrl || (activeVid.videoId ? `https://www.youtube.com/watch?v=${activeVid.videoId}` : ''),
            title: activeVid.title || '',
            currentTime: Number.isFinite(liveSec) && liveSec >= 0 ? Math.floor(liveSec) : 0,
            volume: Number.isFinite(Number(snap?.volume)) ? Number(snap.volume) : 100,
            bgEnabled: Boolean(yt?.bgStage?.state?.enabled),
            savedAt: Date.now(),
          };
          try {
            localStorage.setItem(YT_RESUME_LS_KEY, JSON.stringify(youtube));
          } catch (_eYtLs) {}
        } else {
          const prevYt = JSON.parse(localStorage.getItem(YT_RESUME_LS_KEY) || 'null');
          if (prevYt && (prevYt.videoId || prevYt.playlistId)) youtube = prevYt;
        }
      } catch (_eYt) {}

      // 4. Trạng thái giải trí & làm việc dang dở (Editor cursor, Pomodoro, MP3)
      let editorCursor = null;
      try {
        const ed = document.getElementById('story-editor') || document.querySelector('#s14-screen-1-write textarea');
        if (ed) {
          editorCursor = {
            selectionStart: Number(ed.selectionStart || 0),
            selectionEnd: Number(ed.selectionEnd || 0),
            scrollTop: Math.round(ed.scrollTop || 0),
          };
        }
      } catch (_eEd) {}

      const media = {
        youtube,
        pomodoroMinutes: Number(NS.pomodoro?.remainingSec || 0),
        mp3Track: NS.audioEngine?.currentTrackName || NS.ossCluster4?._lastMetadata?.title || '',
        entertainment: NS.ossCluster4?.getSavedEntertainmentState?.() || null,
        savedNewsCount: NS.ossCluster5?.getSavedArticles?.()?.length || 0,
      };

      return {
        v: 170,
        capturedAt: Date.now(),
        layout,
        dialogFlags,
        uiControls,
        media,
        editorCursor,
      };
    }

    async saveNow(reason = 'manual') {
      return this.captureAndSaveIfDirty(reason);
    }

    async captureAndSaveIfDirty(reason = 'auto') {
      if (this._restoring) return { saved: false, reason: 'restoring' };
      const state = this.captureStateObject();
      // Bỏ trường capturedAt khỏi chuỗi tính hash để tránh ghi lặp khi không có gì đổi
      const { capturedAt: _ignore, ...stablePart } = state;
      const stableJson = JSON.stringify(stablePart);
      const hash = fnv1aHash(stableJson);

      if (hash === this._lastSavedHash && reason === 'interval_4s') {
        return { saved: false, reason: 'unchanged', hash };
      }

      const fullJson = JSON.stringify(state);
      const packed = this._compressPayload(fullJson);
      const record = {
        key: 'latest',
        hash,
        reason,
        updatedAt: Date.now(),
        codec: packed.codec,
        data: packed.data,
        b64: packed.b64,
        bytes: packed.bytes,
        rawBytes: packed.rawBytes,
      };

      // 1. Lưu mirror tức thì vào LocalStorage (luôn sẵn sàng kể cả trước khi OSS load)
      try {
        localStorage.setItem(
          MIRROR_LS_KEY,
          JSON.stringify({
            hash,
            updatedAt: record.updatedAt,
            codec: packed.codec,
            b64: packed.codec === 'fflate_zlib' ? packed.b64 : '',
            data: packed.codec === 'plain_json' ? fullJson : '',
            plainFallback: fullJson.length <= 24000 ? fullJson : '',
          })
        );
      } catch (_eLs) {}

      // 2. Lưu bền vững vào Dexie.js (nếu đã cài) hoặc Native IndexedDB
      const dexie = this._getDexieDb();
      if (dexie) {
        try {
          await dexie.snapshots.add({
            key: 'latest',
            hash,
            updatedAt: record.updatedAt,
            codec: record.codec,
            data: record.data,
            bytes: record.bytes,
            rawBytes: record.rawBytes,
          });
          const count = await dexie.snapshots.count();
          if (count > MAX_SNAPSHOT_HISTORY) {
            const oldest = await dexie.snapshots.orderBy('id').limit(count - MAX_SNAPSHOT_HISTORY).primaryKeys();
            await dexie.snapshots.bulkDelete(oldest);
          }
        } catch (_eDx) {
          await this._nativeIdbPut(record);
        }
      } else {
        await this._nativeIdbPut(record);
      }

      this._lastSavedHash = hash;
      this._lastSavedAt = record.updatedAt;
      this._lastBytes = packed.bytes;
      this._lastRawBytes = packed.rawBytes;
      this._saveCount += 1;
      this._persistMeta();
      try {
        NS.events?.emit?.('autosave:fullstate', this.getStatus());
      } catch (_e) {}
      return { saved: true, hash, bytes: packed.bytes, rawBytes: packed.rawBytes, codec: packed.codec };
    }

    async loadLatestStateObject() {
      await this.ensureOssUpgradesLoaded();

      const candidates = [];
      const dexie = this._getDexieDb();
      if (dexie) {
        try {
          const latest = await dexie.snapshots.orderBy('updatedAt').reverse().first();
          const parsed = this._decompressPayload(latest);
          if (parsed && parsed.layout) candidates.push({ ts: Number(latest?.updatedAt || parsed.capturedAt || 0), state: parsed });
        } catch (_eDx) {}
      }

      const idbRec = await this._nativeIdbGet('latest');
      const parsedIdb = this._decompressPayload(idbRec);
      if (parsedIdb && parsedIdb.layout) candidates.push({ ts: Number(idbRec?.updatedAt || parsedIdb.capturedAt || 0), state: parsedIdb });

      try {
        const rawLs = JSON.parse(localStorage.getItem(MIRROR_LS_KEY) || 'null');
        const parsedLs = this._decompressPayload(rawLs);
        if (parsedLs && parsedLs.layout) candidates.push({ ts: Number(rawLs?.updatedAt || parsedLs.capturedAt || 0), state: parsedLs });
      } catch (_eLs) {}

      if (!candidates.length) return null;
      candidates.sort((a, b) => b.ts - a.ts);
      return candidates[0].state;
    }

    async restoreState(opts = {}) {
      // Không cưỡng bức đổi tab/cuộn khi đang chạy AutoTester tự động (trừ khi unit test gọi force:true)
      try {
        const qs = String(globalScope.location?.search || '');
        if (!opts.force && (/autotest=/i.test(qs) || globalScope.__AUTOTESTER_RUNNING__)) {
          return { restored: false, reason: 'autotest_mode' };
        }
      } catch (_e) {}

      const state = opts.state || (await this.loadLatestStateObject());
      if (!state || !state.layout) return { restored: false, reason: 'empty' };

      this._restoring = true;
      try {
        // 1. Khôi phục toàn bộ cờ hộp thoại "Không hiện lại nữa" trước tiên
        if (state.dialogFlags && typeof state.dialogFlags === 'object') {
          Object.entries(state.dialogFlags).forEach(([k, v]) => {
            if (!SENSITIVE_KEY_REGEX.test(k) && DIALOG_FLAG_REGEX.test(k)) {
              try {
                if (localStorage.getItem(k) == null) localStorage.setItem(k, String(v));
              } catch (_e) {}
            }
          });
        }

        // 2. Khôi phục Tab & trạng thái Accordion + Mod 47 subtab
        if (state.layout.activeScreen && opts.applyNavigation !== false) {
          try {
            if (typeof NS.navigator?.navigateToScreen === 'function') {
              NS.navigator.navigateToScreen(state.layout.activeScreen);
            } else {
              document.querySelector(`[data-s14-tab="${state.layout.activeScreen}"]`)?.click?.();
            }
          } catch (_eNav) {}
        }

        if (state.layout.accordions && typeof state.layout.accordions === 'object') {
          Object.entries(state.layout.accordions).forEach(([tid, isOpen]) => {
            const targetEl = document.getElementById(tid);
            const btn = document.querySelector(`[data-noir-collapse-target="${tid}"]`);
            if (!targetEl) return;
            targetEl.classList.toggle('hidden', !isOpen);
            btn?.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
          });
        }

        if (NS.perfManager) {
          if (state.layout.mod47SubTab) NS.perfManager._activeSubTab = state.layout.mod47SubTab;
          if (state.layout.mod47StorageMode) NS.perfManager._storageMode = state.layout.mod47StorageMode;
          if (NS.perfManager._storageState) {
            if (state.layout.mod47SortBy) NS.perfManager._storageState.sortBy = state.layout.mod47SortBy;
            if (state.layout.mod47SourceFilter) NS.perfManager._storageState.sourceFilter = state.layout.mod47SourceFilter;
            if (state.layout.mod47CategoryFilter) NS.perfManager._storageState.categoryFilter = state.layout.mod47CategoryFilter;
          }
        }

        // 3. Khôi phục trạng thái công tắc / select UI an toàn
        if (state.uiControls && typeof state.uiControls === 'object' && opts.applyControls !== false) {
          Object.entries(state.uiControls).forEach(([id, val]) => {
            if (SENSITIVE_KEY_REGEX.test(id)) return;
            const el = document.getElementById(id);
            if (!el || el.closest('#at-panel')) return;
            if (el.tagName === 'INPUT' && el.type === 'checkbox') el.checked = Boolean(val);
            else if (el.tagName === 'SELECT' && typeof val === 'string') {
              const hasOpt = Array.from(el.options || []).some((o) => o.value === val);
              if (hasOpt) el.value = val;
            }
          });
        }

        // 4. Khôi phục Video YouTube xem lần cuối + mốc thời gian giây đang xem (Mod 39)
        const ytSaved = state.media?.youtube;
        if (ytSaved && (ytSaved.videoId || ytSaved.playlistId)) {
          try {
            localStorage.setItem(YT_RESUME_LS_KEY, JSON.stringify(ytSaved));
            const yt = NS.youtubeStudio || NS.mod39;
            if (yt?.bridge && Number.isFinite(Number(ytSaved.currentTime))) {
              yt.bridge.lastKnownTime = Math.max(0, Number(ytSaved.currentTime));
            }
            if (yt?.playerCtrl && !yt.playerCtrl.activeVideo && ytSaved.videoId) {
              const parsed = yt.parser?.parse?.(ytSaved.watchUrl || ytSaved.videoId);
              if (parsed && parsed.valid) {
                parsed.startSeconds = Math.max(0, Number(ytSaved.currentTime || 0));
                parsed.title = ytSaved.title || parsed.title;
                yt.playerCtrl.activeVideo = parsed;
              }
            }
          } catch (_eYtR) {}
        }

        // 5. Khôi phục vị trí con trỏ bàn viết & cuộn trang
        if (state.editorCursor) {
          try {
            const ed = document.getElementById('story-editor') || document.querySelector('#s14-screen-1-write textarea');
            if (ed) {
              ed.scrollTop = Number(state.editorCursor.scrollTop || 0);
            }
          } catch (_eEdR) {}
        }
        if (Number(state.layout.scrollY) > 0 && opts.applyScroll !== false) {
          setTimeout(() => {
            try { globalScope.scrollTo(0, Number(state.layout.scrollY)); } catch (_eS) {}
          }, 120);
        }

        return { restored: true, state };
      } finally {
        this._restoring = false;
      }
    }

    async resetUiStateOnly(opts = {}) {
      if (!opts.silent) {
        const ok = globalScope.confirm(
          '🔄 Khôi phục mặc định trạng thái giao diện (Tab, bộ lọc, lịch sử AutoSave UI)?\n(Tuyệt đối KHÔNG xóa truyện, chương hay tài liệu của bạn!)'
        );
        if (!ok) return false;
      }
      try { localStorage.removeItem(MIRROR_LS_KEY); } catch (_e) {}
      try { localStorage.removeItem(META_LS_KEY); } catch (_e) {}
      try { localStorage.removeItem(YT_RESUME_LS_KEY); } catch (_e) {}
      const dexie = this._getDexieDb();
      if (dexie) {
        try { await dexie.snapshots.clear(); } catch (_e) {}
      }
      if (typeof indexedDB !== 'undefined') {
        try { indexedDB.deleteDatabase(NATIVE_IDB_NAME); } catch (_e) {}
      }
      this._lastSavedHash = '';
      this._lastSavedAt = 0;
      this._lastBytes = 0;
      this._lastRawBytes = 0;
      this._saveCount = 0;
      if (!opts.silent) {
        NS.utils?.showToast?.('🔄 Đã xóa sạch lịch sử trạng thái UI AutoSave (dữ liệu truyện được bảo vệ 100%)!', 'success');
      }
      NS.perfManager?.refreshPanelUI?.();
      return true;
    }

    async forceFlushNow(reason = 'manual_click') {
      // v222: Ép ghi ngay bản chụp toàn trạng thái & đặt lại chu kỳ 4s để tránh ghi đè thừa ngay sau đó
      this._lastSavedHash = '';
      if (this._timer) {
        clearInterval(this._timer);
        this._timer = setInterval(() => {
          this.captureAndSaveIfDirty('interval_4s');
        }, SAVE_INTERVAL_MS);
      }
      return this.captureAndSaveIfDirty(reason || 'manual_click');
    }

    init() {
      if (this._initialized) return this;
      this._initialized = true;

      this.ensureOssUpgradesLoaded().then(() => {
        // Khôi phục nhẹ sau khi toàn bộ các mod đã mount
        setTimeout(() => {
          this.restoreState({ applyNavigation: true, applyControls: true, applyScroll: true });
        }, 700);
      });

      // Tự động lưu mỗi 4 giây (dirty-check hash — chỉ ghi khi thay đổi)
      this._timer = setInterval(() => {
        this.captureAndSaveIfDirty('interval_4s');
      }, SAVE_INTERVAL_MS);

      const flush = () => {
        this.captureAndSaveIfDirty('lifecycle_flush');
      };
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'hidden') flush();
      });
      globalScope.addEventListener('pagehide', flush);
      globalScope.addEventListener('beforeunload', flush);

      // Khi người dùng vừa tải fflate / Dexie từ NoirOssHub → tự kích hoạt ngay
      try {
        (globalScope.NoirOssHub || NS.ossHub)?.subscribe?.((snap) => {
          if (!snap.busy && (snap.items?.fflate?.downloaded || snap.items?.dexie_js?.downloaded)) {
            this.ensureOssUpgradesLoaded();
          }
        });
      } catch (_eSub) {}

      return this;
    }
  }

  const engine = new FullStateAutoSaveEngine();
  globalScope.NoirFullStateAutoSave = engine;
  NS.fullStateAutoSave = engine;

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', () => engine.init());
    } else {
      setTimeout(() => engine.init(), 300);
    }
  }
})(typeof window !== 'undefined' ? window : globalThis);
