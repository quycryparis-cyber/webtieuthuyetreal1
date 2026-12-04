/**
 * ============================================================================
 * ♻️ UNIFIED SESSION PERSISTENCE & ATOMIC CLOSE-SAVE ENGINE (v182)
 * (modules/session/unifiedSessionPersistence.js)
 * ============================================================================
 * Giải quyết triệt để 4 nguyên nhân khiến đóng web không cập nhật file JSON mới
 * hoặc mở lại không vào đúng giao diện/video gần nhất:
 *   1. Ghi tức thời (0 ms synchronous) vào localStorage + IndexedDB + ghi đè
 *      nguyên tử `_studio_workspace_state.json` ở thư mục gốc ổ cứng mỗi khi
 *      đổi Tab, mở/đóng Studio (ĐăngLovePDF, ĐăngScammer, ĐăngLườiChépTay,
 *      Giọng Đăng...), đổi video / giây YouTube, hoặc đóng/ẩn trình duyệt.
 *   2. Không phụ thuộc `NS.state.isDirty` (vẫn lưu ngay cả khi người dùng chỉ
 *      xem YouTube hoặc dùng ĐăngLovePDF mà không gõ tiểu thuyết).
 *   3. Phục hồi chính xác 100% trạng thái cuối khi mở lại web:
 *      - Tự mở lại đúng Studio Modal cuối cùng (ví dụ: ĐăngLovePDF + đúng công cụ
 *        đang làm dở, ĐăngScammer, ĐăngLườiChépTay, Giọng Đăng).
 *      - Tự khôi phục đúng Tab 1–6, vị trí cuộn, chương đang mở & video YouTube
 *        cùng mốc giây đang xem dở.
 * ============================================================================
 */
(function initUnifiedSessionPersistence(global) {
  'use strict';

  const NS = (global.NoirStudio = global.NoirStudio || {});
  const LS_KEY = 'noir_v182_live_session_state_v1';
  const IDB_KEY = '__noir_v182_live_session_state_v1';
  const WORKSPACE_JSON_FILENAME = '_studio_workspace_state.json';

  const RESTORABLE_MODAL_IDS = new Set([
    'danglovepdf',
    'dangscammer',
    'dangluoicheptay',
    'giongdang',
    'mod49_invest',
    'mod50_wisdom',
    'mod51_lang',
    'mod53_translate',
  ]);

  function safeParse(raw, fallback = null) {
    if (!raw || typeof raw !== 'string') return fallback;
    try {
      return JSON.parse(raw);
    } catch (_e) {
      return fallback;
    }
  }

  function isAutoTestUrl() {
    try {
      const qs = String(global.location?.search || '');
      return /[?&]autotest=/i.test(qs);
    } catch (_e) {
      return false;
    }
  }

  class UnifiedSessionPersistenceManager {
    constructor() {
      this.state = this.loadFromLocalStorage();
      this._diskWriteTimer = null;
      this._isWritingDisk = false;
      this._pendingDiskWrite = false;
      this._restoredThisBoot = false;
      this._hooksBound = false;
      this._lastDiskHash = '';
      this._heartbeatTimer = null;
    }

    createDefaultState() {
      return {
        schemaVersion: 'v182',
        savedAt: new Date().toISOString(),
        savedAtMs: Date.now(),
        entryMode: 'STUDIO', // 'STUDIO' | 'GUEST_QUICK'
        activeScreen: 'SCREEN_1_WRITE',
        activeChapterId: null,
        activeModalStudio: null, // { id, toolId, openedAt }
        youtubeState: null, // { videoId, playlistId, key, title, watchUrl, thumbnailUrl, isLive, currentTimeSec, wasPlaying, updatedAt }
        scrollPositions: {},
      };
    }

    loadFromLocalStorage() {
      const def = this.createDefaultState();
      try {
        const raw = global.localStorage?.getItem(LS_KEY);
        const parsed = safeParse(raw, null);
        if (parsed && typeof parsed === 'object') {
          return {
            ...def,
            ...parsed,
            activeModalStudio:
              parsed.activeModalStudio && RESTORABLE_MODAL_IDS.has(parsed.activeModalStudio.id)
                ? {
                    id: String(parsed.activeModalStudio.id),
                    toolId: parsed.activeModalStudio.toolId ? String(parsed.activeModalStudio.toolId) : null,
                    openedAt: Number(parsed.activeModalStudio.openedAt) || Date.now(),
                  }
                : null,
          };
        }
      } catch (_e) {}
      return def;
    }

    getSnapshot() {
      return {
        ...this.state,
        activeModalStudio: this.state.activeModalStudio ? { ...this.state.activeModalStudio } : null,
        youtubeState: this.state.youtubeState ? { ...this.state.youtubeState } : null,
      };
    }

    /**
     * Đồng bộ ngay mọi trạng thái đang chạy từ DOM & các module vào RAM + localStorage (0 ms).
     */
    captureLiveStateSync(partialOverrides = null) {
      const prev = this.state || this.createDefaultState();
      const next = { ...prev };

      // 1. Entry mode
      if (NS.guestMode?.isActive?.()) {
        next.entryMode = 'GUEST_QUICK';
      } else if (NS.state?.entryGateUnlocked) {
        next.entryMode = 'STUDIO';
      }

      // 2. Active screen, chapter & v186 Card Hub state
      const activeScreen =
        NS.navigator?.currentScreenId ||
        (typeof document !== 'undefined' ? document.body?.dataset?.activeScreen : '') ||
        next.activeScreen ||
        'SCREEN_1_WRITE';
      next.activeScreen = activeScreen;

      if (NS.cardHub && (!partialOverrides || !('cardHubState' in partialOverrides))) {
        next.cardHubState = {
          viewMode: NS.cardHub.viewMode || 'HOME',
          activeHubId: NS.cardHub.activeHubId || null,
        };
      }

      const activeChapId = NS.state?.activeChapterId || NS.chapterManager?.activeChapterId || next.activeChapterId;
      if (activeChapId) next.activeChapterId = String(activeChapId);

      // 3. Detect live open modal studio in DOM if not explicitly overridden
      if (!partialOverrides || !('activeModalStudio' in partialOverrides)) {
        const detected = this._detectActiveModalFromDom();
        if (detected !== undefined) {
          next.activeModalStudio = detected;
        }
      }

      // 4. YouTube playback snapshot
      const ytSnap = this._captureYouTubeStateNow();
      if (ytSnap) {
        next.youtubeState = ytSnap;
      }

      // 5. Merge explicit overrides
      if (partialOverrides && typeof partialOverrides === 'object') {
        Object.assign(next, partialOverrides);
      }

      next.schemaVersion = 'v182';
      next.savedAt = new Date().toISOString();
      next.savedAtMs = Date.now();
      this.state = next;

      // Ghi đồng bộ ngay vào localStorage (chống mất khi tab tắt đột ngột)
      try {
        global.localStorage?.setItem(LS_KEY, JSON.stringify(next));
      } catch (_eLs) {}

      // Mirror vào IndexedDB (nếu đã sẵn sàng)
      try {
        if (NS.idb?.setLocalMirror) {
          NS.idb.setLocalMirror(IDB_KEY, next).catch?.(() => {});
        } else if (NS.idb?.put) {
          NS.idb.put('settings', { key: IDB_KEY, value: next, updatedAt: Date.now() }).catch?.(() => {});
        }
      } catch (_eIdb) {}

      return next;
    }

    _detectActiveModalFromDom() {
      if (typeof document === 'undefined') return undefined;
      const isVisible = (id) => {
        const el = document.getElementById(id);
        if (!el) return false;
        if (el.classList.contains('hidden')) return false;
        if (el.style?.display === 'none') return false;
        return true;
      };
      if (isVisible('modal-mod55-giongdang')) {
        return { id: 'giongdang', toolId: NS.giongDang?.activeTab || null, openedAt: Date.now() };
      }
      if (isVisible('modal-mod46-danglovepdf-studio')) {
        return {
          id: 'danglovepdf',
          toolId: NS.dangLovePdf?.activeTool?.id || null,
          openedAt: Date.now(),
        };
      }
      if (isVisible('modal-mod52-dangscammer-studio')) {
        return { id: 'dangscammer', toolId: NS.dangScammer?.activeTool?.id || null, openedAt: Date.now() };
      }
      if (isVisible('modal-mod54-dangluoicheptay')) {
        return { id: 'dangluoicheptay', toolId: null, openedAt: Date.now() };
      }
      return undefined;
    }

    _captureYouTubeStateNow() {
      try {
        const yt = NS.youtubeStudio;
        const ctrl = yt?.playerCtrl;
        if (!ctrl) {
          // Fallback đọc trực tiếp từ khóa localStorage của mod39
          const curRaw = global.localStorage?.getItem('noir_v39_yt_current_video_v1');
          const cur = safeParse(curRaw, null);
          const sesRaw = global.localStorage?.getItem('noir_v40_mod39_playback_session_v1');
          const ses = safeParse(sesRaw, null);
          if (!cur || (!cur.videoId && !cur.playlistId)) return null;
          return {
            videoId: cur.videoId || null,
            playlistId: cur.playlistId || null,
            key: cur.key || cur.videoId || cur.playlistId || '',
            title: cur.title || '',
            watchUrl: cur.watchUrl || '',
            thumbnailUrl: cur.thumbnailUrl || '',
            isLive: Boolean(cur.isLive),
            currentTimeSec: Math.max(0, Math.floor(Number(ses?.currentTime ?? cur.startSeconds) || 0)),
            wasPlaying: ses ? !ses.paused : false,
            updatedAt: Date.now(),
          };
        }
        try {
          ctrl.persistCurrentPlaybackSnapshotNow?.(false);
        } catch (_eP) {}
        const active = ctrl.activeVideo || ctrl.vault?.loadCurrentVideo?.();
        if (!active || (!active.videoId && !active.playlistId)) return null;
        const snap = ctrl.bridge?.getCurrentPlaybackSnapshot?.() || {};
        const sec = Math.max(
          0,
          Math.floor(
            Number.isFinite(Number(snap.currentTime))
              ? Number(snap.currentTime)
              : Number(ctrl.bridge?.lastKnownTime ?? active.startSeconds) || 0
          )
        );
        return {
          videoId: active.videoId || null,
          playlistId: active.playlistId || null,
          key: active.key || active.videoId || active.playlistId || '',
          title: active.title || '',
          watchUrl: active.watchUrl || '',
          thumbnailUrl: active.thumbnailUrl || '',
          isLive: Boolean(active.isLive),
          currentTimeSec: sec,
          wasPlaying: snap.state === 1,
          updatedAt: Date.now(),
        };
      } catch (_e) {
        return null;
      }
    }

    /**
     * Ghi nhận khi người dùng mở một Studio Modal (ĐăngLovePDF, ĐăngScammer, ĐăngLườiChépTay, Giọng Đăng...)
     */
    setActiveModal(studioId, toolId = null) {
      if (!studioId) {
        return this.clearActiveModal();
      }
      if (!RESTORABLE_MODAL_IDS.has(String(studioId))) return;
      this.captureLiveStateSync({
        activeModalStudio: {
          id: String(studioId),
          toolId: toolId ? String(toolId) : null,
          openedAt: Date.now(),
        },
      });
      this.scheduleWorkspaceJsonOverwrite(900);
    }

    clearActiveModal(expectedStudioId = null) {
      if (
        expectedStudioId &&
        this.state?.activeModalStudio?.id &&
        this.state.activeModalStudio.id !== String(expectedStudioId)
      ) {
        return;
      }
      this.captureLiveStateSync({ activeModalStudio: null });
      this.scheduleWorkspaceJsonOverwrite(900);
    }

    recordScreenChange(screenId) {
      if (!screenId) return;
      this.captureLiveStateSync({ activeScreen: String(screenId) });
      this.scheduleWorkspaceJsonOverwrite(1400);
    }

    recordYouTubeUpdate(forceDisk = false) {
      this.captureLiveStateSync();
      this.scheduleWorkspaceJsonOverwrite(forceDisk ? 500 : 2500);
    }

    scheduleWorkspaceJsonOverwrite(delayMs = 1500) {
      if (this._diskWriteTimer) clearTimeout(this._diskWriteTimer);
      this._diskWriteTimer = setTimeout(() => {
        this._diskWriteTimer = null;
        this.overwriteWorkspaceStateJson(false);
      }, Math.max(250, delayMs));
    }

    /**
     * Thu thập TOÀN BỘ trạng thái người dùng trên localStorage (mọi cấu hình giao diện,
     * ngôn ngữ, phông chữ, YouTube, Pomodoro, Âm thanh, Thời tiết, Báo thức, OSS đã cài,
     * Giọng Đăng đã tạo, Đầu tư, Tin tức, PDF, Scammer, Chép tay...) trừ khóa nhạy cảm API Key/Token.
     */
    collectAllNonSensitiveLocalState() {
      const bag = {};
      const sensitiveRx = /(gemini.*key|api_?key|oauth|token|secret|password|credential)/i;
      const keepPrefixRx = /^(noir_|mod\d+_|wis20_|inv_|bi_|dang|giongdang)/i;
      try {
        const ls = global.localStorage;
        if (!ls) return bag;
        for (let i = 0; i < ls.length; i += 1) {
          const k = ls.key(i);
          if (!k || sensitiveRx.test(k) || !keepPrefixRx.test(k)) continue;
          const v = ls.getItem(k);
          // Bỏ qua key quá lớn (> 220 KB) đã được lưu riêng ở chapters/IDB
          if (typeof v === 'string' && v.length <= 220000) {
            bag[k] = v;
          }
        }
      } catch (_eBag) {}
      return bag;
    }

    applyRestoredLocalStateBag(bag, overwriteExisting = false) {
      if (!bag || typeof bag !== 'object' || typeof global.localStorage === 'undefined') return 0;
      const sensitiveRx = /(gemini.*key|api_?key|oauth|token|secret|password|credential)/i;
      let count = 0;
      Object.entries(bag).forEach(([k, v]) => {
        if (!k || sensitiveRx.test(k) || typeof v !== 'string') return;
        try {
          if (overwriteExisting || global.localStorage.getItem(k) === null) {
            global.localStorage.setItem(k, v);
            count += 1;
          }
        } catch (_eSet) {}
      });
      return count;
    }

    /**
     * Xây dựng gói JSON hợp nhất và GHI ĐÈ NGUYÊN TỬ tệp `_studio_workspace_state.json`
     * ở thư mục gốc ổ cứng (thay thế hoàn toàn file JSON cũ, giữ trọn MỌI trạng thái đã từng có!).
     */
    async buildFullWorkspaceStatePayload() {
      const liveSession = this.captureLiveStateSync();
      let basePayload = {};
      try {
        if (NS.emergencyVault?.assembleFullWorkspaceSnapshotPayload) {
          basePayload = (await NS.emergencyVault.assembleFullWorkspaceSnapshotPayload()) || {};
        }
      } catch (_eBase) {}

      const chapters = Array.isArray(NS.chapterManager?.chapters)
        ? NS.chapterManager.chapters
        : Array.isArray(basePayload.chapters)
          ? basePayload.chapters
          : [];

      const allAppStates = this.collectAllNonSensitiveLocalState();
      const trainedVoiceSummary = (() => {
        try {
          const profs = NS.giongDang?.profiles || [];
          return profs.map((p) => ({
            id: p.id,
            name: p.name,
            lang: p.lang,
            trained: Boolean(p.trained),
            trainedAt: p.trainedAt || 0,
            trainedEngine: p.trainedEngine || '',
            voicePackFileName: p.voicePackFileName || '',
          }));
        } catch (_eV) {
          return [];
        }
      })();

      return {
        ...basePayload,
        version: 'v184_FULL_ALL_STATE_SESSION',
        savedAt: new Date().toISOString(),
        activeScreen: liveSession.activeScreen,
        activeChapterId: liveSession.activeChapterId,
        entryMode: liveSession.entryMode,
        activeModalStudio: liveSession.activeModalStudio,
        youtubeState: liveSession.youtubeState,
        trainedVoices: trainedVoiceSummary,
        allAppStates,
        chaptersCount: chapters.length,
        chapters,
        liveSession,
      };
    }

    async overwriteWorkspaceStateJson(force = false) {
      if (this._isWritingDisk) {
        this._pendingDiskWrite = true;
        return false;
      }
      if (!NS.fsEngine?.isConnected?.() || typeof NS.fsEngine?.writeTextFileToRoot !== 'function') {
        return false;
      }
      this._isWritingDisk = true;
      try {
        const payload = await this.buildFullWorkspaceStatePayload();
        // Tránh ghi đĩa thừa nếu không có bất kỳ thay đổi nào (trừ khi force=true lúc đóng web)
        const digest = `${payload.activeScreen}|${payload.activeChapterId}|${JSON.stringify(payload.activeModalStudio)}|${JSON.stringify(payload.youtubeState)}|${payload.chaptersCount}|${NS.state?.isDirty ? '1' : '0'}`;
        if (!force && digest === this._lastDiskHash) {
          return true;
        }
        const jsonText = JSON.stringify(payload, null, 2);
        const ok = await NS.fsEngine.writeTextFileToRoot(WORKSPACE_JSON_FILENAME, jsonText);
        if (ok) {
          this._lastDiskHash = digest;
        }
        return Boolean(ok);
      } catch (_eWrite) {
        return false;
      } finally {
        this._isWritingDisk = false;
        if (this._pendingDiskWrite) {
          this._pendingDiskWrite = false;
          setTimeout(() => this.overwriteWorkspaceStateJson(false), 300);
        }
      }
    }

    /**
     * Đọc lại tệp `_studio_workspace_state.json` từ thư mục ổ cứng nếu localStorage trống
     * hoặc file trên ổ cứng mới hơn bản trong trình duyệt.
     */
    async hydrateFromWorkspaceJsonIfNewer() {
      try {
        const rootHandle = NS.fsEngine?.getActiveRootHandle?.();
        if (!rootHandle || typeof NS.fsEngine?.permissionGuardian?.readUtf8TextFileHandle !== 'function') {
          return false;
        }
        const raw = await NS.fsEngine.permissionGuardian.readUtf8TextFileHandle(
          rootHandle,
          WORKSPACE_JSON_FILENAME
        );
        const parsed = safeParse(raw, null);
        if (!parsed || typeof parsed !== 'object') return false;
        const diskSavedMs = Date.parse(parsed.savedAt || '') || Number(parsed.liveSession?.savedAtMs) || 0;
        const localSavedMs = Number(this.state?.savedAtMs) || 0;
        if (diskSavedMs > localSavedMs + 1500) {
          if (parsed.allAppStates && typeof parsed.allAppStates === 'object') {
            this.applyRestoredLocalStateBag(parsed.allAppStates, true);
          }
          if (parsed.liveSession) {
            this.state = {
              ...this.createDefaultState(),
              ...parsed.liveSession,
            };
            try {
              global.localStorage?.setItem(LS_KEY, JSON.stringify(this.state));
            } catch (_e) {}
          }
          return true;
        }
        // Dù local không cũ hơn, vẫn điền bù các khóa trạng thái bị thiếu trên trình duyệt mới
        if (parsed.allAppStates && typeof parsed.allAppStates === 'object') {
          this.applyRestoredLocalStateBag(parsed.allAppStates, false);
        }
      } catch (_eHyd) {}
      return false;
    }

    /**
     * Xả toàn bộ trạng thái trước khi đóng web / thoát app (gọi ở pagehide, visibilitychange, beforeunload & ExitGuard).
     */
    flushAllBeforeExit(waitForDiskPromise = false) {
      try {
        NS.chapterManager?.syncEditorToActiveChapter?.();
      } catch (_eC) {}
      try {
        NS.youtubeStudio?.persistCurrentPlaybackSnapshotNow?.(true);
      } catch (_eYt) {}
      try {
        NS.navigator?.scrollAndCaret?.captureAndSaveAllNow?.();
      } catch (_eNav) {}
      this.captureLiveStateSync();

      const diskTask = this.overwriteWorkspaceStateJson(true).catch(() => false);
      if (waitForDiskPromise) {
        return Promise.race([
          diskTask,
          new Promise((resolve) => setTimeout(() => resolve(false), 750)),
        ]);
      }
      return diskTask;
    }

    /**
     * Phục hồi CHÍNH XÁC trạng thái cuối khi mở lại web:
     * - Mở đúng Studio cuối (ĐăngLovePDF + đúng công cụ, ĐăngScammer, ĐăngLườiChépTay, Giọng Đăng...)
     * - Khôi phục đúng video YouTube & mốc thời gian đang xem dở
     * - Khôi phục đúng Tab 1–6
     */
    async restoreExactLastSessionOnBoot(options = {}) {
      if (this._restoredThisBoot && !options.force) return false;
      if (isAutoTestUrl() && !options.allowDuringAutotest) return false;
      if (global.NOIR_DANGLOVEPDF_STANDALONE) return false;

      // Đồng bộ nếu file JSON trên ổ cứng mới hơn
      await this.hydrateFromWorkspaceJsonIfNewer().catch(() => false);
      const snap = this.loadFromLocalStorage();
      if (!snap) return false;

      // Chỉ khôi phục trạng thái phiên trong vòng 30 ngày gần nhất
      const ageMs = Date.now() - (Number(snap.savedAtMs) || 0);
      if (ageMs > 30 * 24 * 3600 * 1000) return false;

      const modalInfo = snap.activeModalStudio;
      const ytInfo = snap.youtubeState;
      const wasGuestQuick = snap.entryMode === 'GUEST_QUICK';
      const gateOpen =
        typeof document !== 'undefined' && document.body?.dataset?.appGateLocked === 'true';

      // Nếu người dùng lần trước đang ở trong ĐăngLovePDF / ĐăngScammer / ĐăngLườiChépTay / Giọng Đăng
      // ở chế độ mở nhanh (Guest Quick) hoặc đã mở khóa Studio -> phục hồi thẳng vào đúng nơi đó!
      if (modalInfo && RESTORABLE_MODAL_IDS.has(modalInfo.id)) {
        if (!gateOpen || wasGuestQuick || options.fromGateUnlock) {
          this._restoredThisBoot = true;
          if (gateOpen && wasGuestQuick && !NS.guestMode?.isActive?.()) {
            try {
              NS.guestMode?.enterGuestMode?.({
                targetScreen: snap.activeScreen || 'SCREEN_6_SYSTEM',
                skipDefaultTab5: true,
                customToast: '',
              });
            } catch (_eGm) {}
          }
          setTimeout(() => {
            this._reopenSavedModal(modalInfo);
          }, 180);
          if (ytInfo?.videoId || ytInfo?.playlistId) {
            this._restoreYouTubeStateQuietly(ytInfo);
          }
          return true;
        }
      }

      // Khôi phục Card Hub / Tab & YouTube khi Studio đã mở khóa (hoặc người dùng vừa bấm Mở Khóa)
      if (!gateOpen || options.fromGateUnlock) {
        this._restoredThisBoot = true;
        if (NS.cardHub && typeof NS.cardHub.restoreSavedViewState === 'function') {
          try {
            NS.cardHub.restoreSavedViewState(
              snap.cardHubState ? { ...snap.cardHubState, activeScreen: snap.activeScreen } : null
            );
          } catch (_eHub) {}
        } else if (snap.activeScreen && NS.navigator?.switchScreen) {
          try {
            NS.navigator.switchScreen(snap.activeScreen, { skipSave: true });
          } catch (_eSw) {}
        }
        if (ytInfo?.videoId || ytInfo?.playlistId) {
          this._restoreYouTubeStateQuietly(ytInfo);
        }
        return true;
      }

      return false;
    }

    _reopenSavedModal(modalInfo) {
      if (!modalInfo?.id) return false;
      const id = modalInfo.id;
      const toolId = modalInfo.toolId || null;
      let label = '';
      try {
        if (id === 'danglovepdf' && NS.dangLovePdf?.openStudio) {
          if (toolId) NS.dangLovePdf.openStudio(toolId);
          else if (NS.cardHub?.openDangLovePdf7GroupsModal) NS.cardHub.openDangLovePdf7GroupsModal();
          else NS.dangLovePdf.openStudio();
          label = toolId ? `ĐăngLovePDF (${toolId})` : 'ĐăngLovePDF';
        } else if (id === 'dangscammer' && NS.dangScammer?.openStudio) {
          if (toolId) NS.dangScammer.openStudio(toolId);
          else if (NS.cardHub?.openDangScammer5GroupsModal) NS.cardHub.openDangScammer5GroupsModal();
          else NS.dangScammer.openStudio();
          label = 'ĐăngScammer';
        } else if (id === 'dangluoicheptay' && NS.dangLuoiChepTay?.openStudio) {
          NS.dangLuoiChepTay.openStudio();
          label = 'ĐăngLườiChépTay';
        } else if (id === 'giongdang' && NS.giongDang?.openStudio) {
          NS.giongDang.openStudio(toolId || undefined);
          label = 'Giọng Đăng';
        }
        if (label) {
          const tr = (s) => (NS.i18n?.translateText ? NS.i18n.translateText(s) : s);
          NS.uiUtils?.showToast?.(
            tr(`♻️ Đã tự động mở lại đúng trạng thái trước khi đóng: ${label}`),
            'info',
            3600
          );
          return true;
        }
      } catch (_eOpen) {}
      return false;
    }

    _restoreYouTubeStateQuietly(ytInfo) {
      if (!ytInfo || (!ytInfo.videoId && !ytInfo.playlistId)) return;
      try {
        const ctrl = NS.youtubeStudio?.playerCtrl;
        if (!ctrl) return;
        const cur = ctrl.activeVideo;
        const sec = Math.max(0, Math.floor(Number(ytInfo.currentTimeSec) || 0));
        if (!cur || cur.videoId !== ytInfo.videoId || Math.abs((cur.startSeconds || 0) - sec) >= 2) {
          const restoredRec = {
            ...(cur || {}),
            key: ytInfo.key || (ytInfo.videoId ? `vid:${ytInfo.videoId}` : `pl:${ytInfo.playlistId}`),
            videoId: ytInfo.videoId || null,
            playlistId: ytInfo.playlistId || null,
            title: ytInfo.title || cur?.title || '',
            watchUrl: ytInfo.watchUrl || cur?.watchUrl || (ytInfo.videoId ? `https://www.youtube.com/watch?v=${ytInfo.videoId}` : ''),
            thumbnailUrl: ytInfo.thumbnailUrl || cur?.thumbnailUrl || '',
            isLive: Boolean(ytInfo.isLive),
            startSeconds: sec,
          };
          ctrl.activeVideo = restoredRec;
          ctrl.vault?.saveCurrentVideo?.(restoredRec);
          if (ctrl.bridge) {
            ctrl.bridge.lastKnownTime = sec;
          }
          ctrl.emitUiSync?.();
        }
      } catch (_eYt) {}
    }

    bindGlobalLifecycleHooks() {
      if (this._hooksBound || typeof window === 'undefined') return;
      this._hooksBound = true;

      const onSuspendOrClose = () => {
        this.flushAllBeforeExit(false);
      };

      window.addEventListener('pagehide', onSuspendOrClose);
      window.addEventListener('beforeunload', onSuspendOrClose);
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'hidden') {
          onSuspendOrClose();
        }
      });
      document.addEventListener('freeze', onSuspendOrClose);

      // Nghe sự kiện mở khóa Gate / đổi Tab từ EventBus
      if (NS.bus?.on) {
        NS.bus.on('gate:unlocked', () => {
          this.restoreExactLastSessionOnBoot({ fromGateUnlock: true });
        });
        NS.bus.on(NS.constants?.EVENTS?.SCREEN_CHANGED || 'nav:screen_changed', (payload) => {
          if (payload?.screenId) this.recordScreenChange(payload.screenId);
        });
      }

      // Nhịp tim đồng bộ 8 giây để ghi mốc giây YouTube & file JSON luôn tươi mới
      this._heartbeatTimer = setInterval(() => {
        if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
        this.captureLiveStateSync();
        if (NS.fsEngine?.isConnected?.()) {
          this.overwriteWorkspaceStateJson(false);
        }
      }, 8000);
    }

    init() {
      this.bindGlobalLifecycleHooks();
      return this;
    }
  }

  const sessionVault = new UnifiedSessionPersistenceManager();
  NS.sessionVault = sessionVault;
  global.NoirSessionVault = sessionVault;

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', () => sessionVault.init(), { once: true });
    } else {
      sessionVault.init();
    }
  }
})(typeof window !== 'undefined' ? window : globalThis);
