/**
 * ============================================================================
 * 🎙️ MODULE 55: GIỌNG ĐĂNG — PHÒNG THU NHÂN BẢN GIỌNG ĐỌC ĐA NGỮ KHÍ 6 NGÔN NGỮ
 * (mod55_giongdang_voice_studio.js)
 * ============================================================================
 * - Nằm ngay bên dưới "Đăng Lười Chép Tay" ở mọi cửa sổ chọn công cụ & danh mục.
 * - Ghi âm hướng dẫn đủ 9 trục ngữ khí × 6 ngôn ngữ (VI, EN, ZH-CN, ZH-TW, KO, JA)
 *   + tự thêm câu tùy chỉnh + tải file âm thanh sẵn có + biểu đồ cao độ F0 trực tiếp.
 * - Đọc văn bản, đọc tệp (.txt, .md, .docx, .pdf), đọc tiểu thuyết Tab 1,
 *   báo cáo Đầu Tư (Mod 49), Tin Tức Hôm Nay (Mod 50), AI Chat, Tutorial &
 *   chế độ "🔊 Đọc to chức năng lên" trên toàn ứng dụng!
 * - Tương thích 100% Mobile (320–414px) & Desktop (768–1920px), nút ✕ Đóng
 *   luôn ghim cố định, font Be Vietnam Pro + Noto Sans CJK, font-weight <= 700.
 * ============================================================================
 */
(function initMod55GiongDangVoiceStudio(global) {
  'use strict';

  const NS = (global.NoirStudio = global.NoirStudio || {});
  const PREFS_LS_KEY = 'noir_mod55_giongdang_prefs_v1';
  const MODAL_ID = 'modal-mod55-giongdang';

  function escHtml(s) {
    return String(s ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatPromptRichHtml(rawPrompt) {
    return escHtml(rawPrompt)
      .replace(/\*\*([^*]+)\*\*/g, '<strong class="text-amber-300 underline decoration-amber-400/60 underline-offset-2">$1</strong>')
      .replace(/\[(nghỉ|thở khẽ|cười nhẹ|pause|soft breath|light chuckle|停顿|轻叹|轻笑|停頓|輕嘆|輕笑|쉼|작은 숨|가벼운 웃음|間|小さな息|軽く笑う)\]/gi, '<span class="inline-block px-1.5 py-0.5 mx-0.5 rounded bg-sky-500/20 border border-sky-400/40 text-sky-200 text-[10.5px] font-bold">[$1]</span>');
  }

  class GiongDangVoiceStudioController {
    constructor() {
      this._initialized = false;
      this.viewStage = 'GATE'; // 'GATE' (2 ô Nhập/Tạo) | 'CREATE' (Chỉ thu 9 mẫu) | 'APP' (Đọc & Podcast)
      this.activeTab = 'reader'; // 'record' | 'reader' | 'podcast' | 'integrate' | 'gpu'
      this.lastImportedFileName = '';
      this._redirectTimerId = null;
      this.prefs = this.loadPrefs();
      this.profiles = [];
      this.activeProfileId = '';
      this.clips = [];
      this.recordingAnchorId = null;
      this.activeRecordLang = this.prefs.defaultLang || 'vi';
      this.readerLang = this.prefs.defaultLang || 'vi';
      this.readerText =
        'Buổi chiều hôm ấy mưa rơi rất khẽ, nhưng không khí trong căn phòng nhỏ lại ấm áp lạ thường. Bạn có tin rằng chỉ một thay đổi nhỏ hôm nay có thể mở ra cả một hành trình mới không? Khoan đã, nghe đoạn tiếp theo mới thú vị nè — từ giờ bạn có thể dùng chính Giọng Đăng để đọc tiểu thuyết, đọc báo cáo đầu tư và tin tức mỗi sáng!';
      this.readerModePreset = 'auto';
      this.lastPlan = [];
      this.activeSentenceIdx = -1;
      this.podcastSourceText = '';
      this.podcastStyleId = 'notebooklm_deep_dive';
      this.podcastLang = this.prefs.defaultLang || 'vi';
      this.podcastTurns = [];
      this.activePodcastTurnIdx = -1;
      this.podcastStatusMsg = '';
      this.statusMsg = '';
      this.lastUsedEngineLabel = '';
      this.cloudVoicesList = [];
      this.cloudCloneBusy = false;
      this.sidecarStatus = null;
      this._previewAudio = null;
      this._previewUrl = '';
      this._featureReadListenerBound = false;
    }

    loadPrefs() {
      const def = {
        defaultLang: 'vi',
        useAsAppDefaultVoice: false,
        readFeatureAloudEnabled: false,
        useAiProsodyDirector: false,
        strictRealVoiceOnly: true,
        voiceEngineMode: 'auto',
        cloudProvider: 'elevenlabs',
        cleanRoomMicMode: true,
        speed: 1.0,
        lockedAccent: 'north_hanoi',
        breathLevel: 0.55,
        sidecarUrl: 'http://127.0.0.1:7865',
        activeProfileId: '',
      };
      try {
        const raw = global.localStorage?.getItem(PREFS_LS_KEY);
        if (raw) return { ...def, ...JSON.parse(raw) };
      } catch (_e) {}
      return def;
    }

    savePrefs(partial = null) {
      if (partial && typeof partial === 'object') {
        this.prefs = { ...this.prefs, ...partial };
      }
      try {
        global.localStorage?.setItem(PREFS_LS_KEY, JSON.stringify(this.prefs));
      } catch (_e) {}
      this.syncReadFeatureAloudBadge();
    }

    toast(msg, type = 'info', ms = 3200) {
      const tr = (s) => (NS.i18n?.translateText ? NS.i18n.translateText(String(s || '')) : String(s || ''));
      NS.uiUtils?.showToast?.(tr(msg), type, ms);
    }

    getActiveProfile() {
      return this.profiles.find((p) => p.id === this.activeProfileId) || this.profiles[0] || null;
    }

    async ensureProfilesLoaded() {
      const vault = NS.giongDangAudio?.vault;
      if (!vault) return;
      this.profiles = await vault.listProfiles();

      // Tự động phục hồi gói giọng đã huấn luyện từ thư mục ổ cứng 08_Ho_So_Giong_Dang/ nếu IndexedDB đang trống
      const hasTrainedLocal = this.profiles.some((p) => p && (p.trained || p.speakerEmbeddingB64));
      if (!hasTrainedLocal && NS.fsEngine?.isConnected?.() && NS.giongDangVoicePack?.parseVoicePackZipFile) {
        try {
          const manifestTxt = await NS.fsEngine.readTextFile?.(
            NS.giongDangVoicePack.VOICE_DISK_SUBFOLDER,
            'latest_voice_pack_manifest.json'
          );
          if (manifestTxt) {
            const mf = JSON.parse(manifestTxt);
            if (mf?.fileName && typeof NS.fsEngine.readBinaryFile === 'function') {
              const zipBlob = await NS.fsEngine.readBinaryFile(
                NS.giongDangVoicePack.VOICE_DISK_SUBFOLDER,
                mf.fileName
              );
              if (zipBlob && zipBlob.size > 128) {
                const parsed = await NS.giongDangVoicePack.parseVoicePackZipFile(zipBlob);
                if (parsed?.profile) {
                  await vault.saveProfile(parsed.profile);
                  for (const clip of parsed.clips || []) {
                    await vault.saveEmotionClip({
                      profileId: parsed.profile.id,
                      lang: clip.lang || 'vi',
                      anchorId: clip.anchorId,
                      promptText: clip.promptText || '',
                      wavBlob: clip.wavBlob,
                      durationSec: clip.durationSec || 0,
                      snrDb: clip.snrDb || 25,
                      metrics: clip.metrics || {},
                    });
                  }
                  await vault.recomputeProfileFingerprint(parsed.profile.id);
                  this.profiles = await vault.listProfiles();
                }
              }
            }
          }
        } catch (_eRestoreDisk) {}
      }

      if (!this.profiles.length) {
        const created = await vault.saveProfile({
          id: 'voice_giongdang_primary',
          name: 'Giọng Đăng Chính',
          lang: this.prefs.defaultLang || 'vi',
          customPrompts: [],
        });
        this.profiles = [created];
      }
      const preferred = this.profiles.find((p) => p.id === this.prefs.activeProfileId);
      this.activeProfileId = preferred ? preferred.id : this.profiles[0].id;
      this.prefs.activeProfileId = this.activeProfileId;
      this.clips = await vault.listClipsForProfile(this.activeProfileId);
    }

    // ------------------------------------------------------------------------
    // MỞ / ĐÓNG CỬA SỔ PHÒNG THU GIỌNG ĐĂNG
    // ------------------------------------------------------------------------
    openQuickInGuestMode(initialTab = 'record') {
      try {
        if (NS.guestMode?.enterGuestMode) {
          NS.guestMode.enterGuestMode({
            targetScreen: 'SCREEN_6_SYSTEM',
            skipDefaultTab5: true,
            customToast: '🎙️ Đã mở nhanh phòng thu Giọng Đăng!',
          });
        } else {
          document.getElementById('btn-gate-enter-guest-mode')?.click();
        }
      } catch (_e) {}
      setTimeout(() => this.openStudio(initialTab), 120);
    }

    async openEntryGate() {
      this.viewStage = 'GATE';
      return this.openStudio(null, null, null, { forceGate: true });
    }

    async openStudio(initialTab = null, prefillText = null, prefillLang = null, opts = {}) {
      if (opts?.forceGate) {
        this.viewStage = 'GATE';
      } else if (initialTab === 'record') {
        this.viewStage = 'CREATE';
        this.activeTab = 'record';
      } else if (initialTab && ['reader', 'podcast', 'integrate', 'gpu'].includes(initialTab)) {
        this.viewStage = 'APP';
        this.activeTab = initialTab;
      }
      if (typeof prefillText === 'string' && prefillText.trim()) {
        this.viewStage = 'APP';
        if (this.activeTab === 'podcast') {
          this.podcastSourceText = prefillText.trim();
        } else {
          this.readerText = prefillText.trim();
          this.activeTab = 'reader';
        }
      }
      if (prefillLang) {
        this.readerLang = prefillLang;
        this.podcastLang = prefillLang;
      }

      await this.ensureProfilesLoaded();

      // Nạp lười nhẹ các OSS phân tích & xử lý âm thanh sạch 0% rè (SoundTouchJS, Pitchy, Meyda)
      try {
        if (NS.ossHub?.ensureLoaded) {
          NS.ossHub.ensureLoaded('soundtouch_js').catch(() => {});
          NS.ossHub.ensureLoaded('pitchy').catch(() => {});
          NS.ossHub.ensureLoaded('meyda').catch(() => {});
        }
      } catch (_eOss) {}

      let modal = document.getElementById(MODAL_ID);
      if (!modal) {
        modal = document.createElement('div');
        modal.id = MODAL_ID;
        modal.className = 'fixed inset-0 z-[2147483592] bg-zinc-950/92 backdrop-blur-lg flex items-center justify-center p-1 sm:p-4 overflow-hidden text-zinc-100';
        modal.style.cssText = 'position:fixed;inset:0;width:100%;max-width:100vw;height:100dvh;font-family:"Be Vietnam Pro","Noto Sans SC","Noto Sans TC","Noto Sans JP","Noto Sans KR",system-ui,sans-serif;';
        modal.setAttribute('role', 'dialog');
        modal.setAttribute('aria-modal', 'true');
        modal.setAttribute('data-at-id', 'mod55-giongdang-studio');
        modal.innerHTML = `
          <div class="w-full max-w-[1280px] h-[97dvh] sm:h-[94dvh] rounded-2xl border border-violet-500/45 bg-zinc-950 shadow-2xl flex flex-col overflow-hidden">
            <!-- Header cố định, luôn ghim nút Quay lại Nhập/Tạo + Dừng + Đóng ✕ trên mọi màn hình 320-1920px -->
            <div class="relative z-20 px-3 sm:px-5 py-2.5 border-b border-zinc-800 bg-gradient-to-r from-violet-950/80 via-zinc-900 to-fuchsia-950/60 flex items-center justify-between gap-2 shrink-0">
              <div class="flex items-center gap-2.5 min-w-0 flex-1">
                <span class="w-9 h-9 rounded-xl bg-gradient-to-br from-violet-500 to-fuchsia-600 border border-violet-300/70 shadow-lg flex items-center justify-center text-xl shrink-0">🎙️</span>
                <div class="min-w-0">
                  <div class="flex items-center gap-2 flex-wrap">
                    <h2 class="text-sm sm:text-base font-bold text-violet-200 truncate">Giọng Đăng</h2>
                    <span id="mod55-profile-readiness-pill" class="px-2 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/50 text-emerald-200 text-[10px] font-bold whitespace-nowrap">0/9 ngữ khí</span>
                  </div>
                  <p class="text-[10.5px] sm:text-[11px] text-zinc-300 truncate">Nhân bản giọng thật 0% rè · Tốc độ &amp; nhấn nhá tự nhiên · Chuẩn 6 ngôn ngữ</p>
                </div>
              </div>
              <div class="flex items-center gap-1.5 shrink-0 flex-wrap justify-end">
                <button type="button" id="btn-mod55-back-to-gate" data-at-id="mod55-back-to-gate" class="hidden px-2.5 py-1.5 min-h-[36px] rounded-xl border border-violet-400/60 bg-violet-600/25 hover:bg-violet-600/45 text-violet-100 text-xs font-bold cursor-pointer whitespace-nowrap">↩️ Quay lại Nhập / Tạo giọng</button>
                <label id="lbl-mod55-top-import-zip" class="hidden px-2.5 py-1.5 min-h-[36px] rounded-xl border border-sky-400/60 bg-sky-600/25 hover:bg-sky-600/45 text-sky-100 text-xs font-bold cursor-pointer whitespace-nowrap inline-flex items-center gap-1">
                  <span>📦 Nhập gói giọng (.zip)</span>
                  <input type="file" id="inp-mod55-top-import-zip" accept=".zip,.giongdang.zip" class="hidden" />
                </label>
                <button type="button" id="btn-mod55-stop-all-top" data-at-id="mod55-stop-all" class="px-2.5 py-1.5 min-h-[36px] rounded-xl border border-amber-400/50 bg-amber-500/15 hover:bg-amber-500/30 text-amber-200 text-xs font-bold cursor-pointer whitespace-nowrap">⏹️ Dừng</button>
                <button type="button" id="btn-mod55-close-studio" data-at-id="mod55-studio-close" data-at-expect="closes:#modal-mod55-giongdang" aria-label="Đóng Giọng Đăng" class="px-3 py-1.5 min-h-[36px] rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold cursor-pointer shadow shrink-0 whitespace-nowrap">✕ Đóng</button>
              </div>
            </div>

            <!-- Thanh Tab chức năng chính (chỉ hiện khi đã vào màn hình APP sau khi nhập/chọn giọng) -->
            <div id="mod55-main-tabbar" class="px-3 sm:px-5 py-2 border-b border-zinc-800/90 bg-zinc-900/90 flex items-center gap-1.5 overflow-x-auto flex-nowrap shrink-0">
              <button type="button" data-gd-tab="reader" data-at-id="mod55-tab-reader" class="gd-tab-btn shrink-0 whitespace-nowrap px-3 py-1.5 min-h-[36px] rounded-xl text-xs font-bold cursor-pointer transition">📖 1. Đọc Văn Bản &amp; Tệp</button>
              <button type="button" data-gd-tab="podcast" data-at-id="mod55-tab-podcast" class="gd-tab-btn shrink-0 whitespace-nowrap px-3 py-1.5 min-h-[36px] rounded-xl text-xs font-bold cursor-pointer transition">🎧 2. Podcast 2 Giọng</button>
              <button type="button" data-gd-tab="integrate" data-at-id="mod55-tab-integrate" class="gd-tab-btn shrink-0 whitespace-nowrap px-3 py-1.5 min-h-[36px] rounded-xl text-xs font-bold cursor-pointer transition">🔗 3. Dùng Toàn Ứng Dụng &amp; OSS Cục Bộ</button>
              <button type="button" data-gd-tab="record" data-at-id="mod55-tab-record" class="gd-tab-btn shrink-0 whitespace-nowrap px-3 py-1.5 min-h-[36px] rounded-xl text-xs font-bold cursor-pointer transition">🎙️ 4. Quản Lý / Thu Mẫu Giọng</button>
            </div>

            <!-- Thân nội dung cuộn mượt -->
            <div id="mod55-workspace-body" class="flex-1 min-h-0 overflow-y-auto overscroll-contain p-3 sm:p-5 space-y-4" style="-webkit-overflow-scrolling:touch;"></div>
          </div>
        `;
        document.body.appendChild(modal);

        modal.querySelector('#btn-mod55-close-studio')?.addEventListener('click', () => this.closeStudio());
        modal.querySelector('#btn-mod55-back-to-gate')?.addEventListener('click', () => {
          this.stopAllAudio();
          this.cancelImportRedirect();
          this.viewStage = 'GATE';
          this.renderActiveTab();
        });
        modal.querySelector('#inp-mod55-top-import-zip')?.addEventListener('change', async (ev) => {
          const file = ev.target.files?.[0];
          ev.target.value = '';
          if (file) await this.importVoicePackZipFromUser(file);
        });
        modal.querySelector('#btn-mod55-stop-all-top')?.addEventListener('click', () => {
          this.stopAllAudio();
          this.toast('⏹️ Đã dừng phát & ghi âm.', 'info', 1800);
        });
        modal.querySelectorAll('[data-gd-tab]').forEach((btn) => {
          btn.addEventListener('click', () => {
            const tab = btn.getAttribute('data-gd-tab') || 'reader';
            this.activeTab = tab;
            this.viewStage = tab === 'record' ? 'CREATE' : 'APP';
            try { NS.sessionVault?.setActiveModal?.('giongdang', this.activeTab); } catch (_e) {}
            this.renderActiveTab();
          });
        });
        document.addEventListener('keydown', (ev) => {
          if (ev.key === 'Escape' && !modal.classList.contains('hidden') && modal.style.display !== 'none') {
            if (NS.modalStack?.getTopModal?.() && NS.modalStack.getTopModal() !== modal) return;
            this.closeStudio();
          }
        });
      }

      modal.classList.remove('hidden');
      modal.style.display = 'flex';
      NS.modalStack?.bringToFront?.(modal);
      try { NS.sessionVault?.setActiveModal?.('giongdang', this.activeTab); } catch (_eSv) {}
      this.renderActiveTab();
      // v194: Tự động kiểm tra ngầm Trạm Local 48kHz ngay khi mở Giọng Đăng để tự nhận xanh tức thì khi .BAT đã chạy!
      if (!global.__AUTOTESTER_RUNNING__) {
        this.refreshSidecarStatusQuietly();
      }
    }

    async refreshSidecarStatusQuietly() {
      if (!NS.giongDangDirector?.synth?.probeLocalGpuSidecar) return;
      try {
        const probe = await NS.giongDangDirector.synth.probeLocalGpuSidecar(this.prefs.sidecarUrl || 'http://127.0.0.1:7865');
        const prevOk = Boolean(this.sidecarStatus?.ok);
        this.sidecarStatus = probe;
        if (probe.ok && probe.resolvedUrl && probe.resolvedUrl !== this.prefs.sidecarUrl) {
          this.savePrefs({ sidecarUrl: probe.resolvedUrl });
        }
        if (probe.ok !== prevOk && this.viewStage === 'APP' && (this.activeTab === 'reader' || this.activeTab === 'gpu')) {
          this.renderActiveTab();
        }
      } catch (_ePr) {}
    }

    async ensureCompleteVoiceAnalysisLocked(profile, clips) {
      if (!profile || !Array.isArray(clips) || !clips.length) return profile;
      if (NS.giongDangAudio?.vault?.recomputeProfileFingerprint) {
        await NS.giongDangAudio.vault.recomputeProfileFingerprint(profile.id).catch(() => {});
      }
      if (NS.giongDangBrowserTransfer?.extractTimbreProfileFromClips) {
        try {
          profile.timbreProfile = await NS.giongDangBrowserTransfer.extractTimbreProfileFromClips(clips);
        } catch (_eTp) {}
      }
      if (NS.giongDangVoiceAnalyzerPro?.buildAcousticPassportFromClips) {
        try {
          profile.acousticPassport = await NS.giongDangVoiceAnalyzerPro.buildAcousticPassportFromClips(clips, {
            lockedAccent: profile.lockedAccent || this.prefs.lockedAccent || 'north_hanoi',
          });
        } catch (_eAp) {}
      }
      if (NS.giongDangBrowserTransfer?.computeLockedCalibration) {
        try {
          profile.lockedCalibration = NS.giongDangBrowserTransfer.computeLockedCalibration(
            profile.acousticPassport,
            profile.timbreProfile,
            profile.id
          );
          profile.lockedGeminiVoice =
            profile.lockedCalibration?.lockedBaseVoice ||
            profile.timbreProfile?.recommendedGeminiVoice ||
            profile.lockedGeminiVoice ||
            null;
        } catch (_eLc) {}
      }
      if (!profile.lockedVoiceSeed) {
        profile.lockedVoiceSeed = NS.giongDangBrowserTransfer?.deriveVoiceSeed?.(profile.id, 0) || 104729;
      }
      NS.giongDangBrowserTransfer?.clearGuideCache?.();
      return profile;
    }

    showMissingVoicePackEntryModal() {
      document.getElementById('modal-mod55-missing-voice-entry')?.remove();
      const pop = document.createElement('div');
      pop.id = 'modal-mod55-missing-voice-entry';
      pop.setAttribute('role', 'dialog');
      pop.setAttribute('aria-modal', 'true');
      pop.setAttribute('data-at-id', 'mod55-missing-voice-entry-modal');
      pop.className = 'fixed inset-0 z-[2147483610] bg-black/80 backdrop-blur-md flex items-center justify-center p-3 sm:p-5';
      pop.innerHTML = `
        <div class="w-full max-w-lg rounded-2xl border-2 border-violet-400/75 bg-zinc-900 text-zinc-100 shadow-2xl overflow-hidden flex flex-col max-h-[90dvh]">
          <div class="px-4 py-3 border-b border-zinc-800 bg-gradient-to-r from-violet-950/85 to-fuchsia-950/65 flex items-center justify-between gap-2">
            <h3 class="text-sm sm:text-base font-bold text-violet-200">🎙️ Chưa Có Dữ Liệu Giọng Của Bạn</h3>
            <button type="button" id="btn-mod55-entry-x" class="px-2.5 py-1 min-h-[32px] rounded-lg bg-zinc-800 hover:bg-rose-600 text-white text-xs font-bold cursor-pointer">✕</button>
          </div>
          <div class="p-4 sm:p-5 space-y-3.5 overflow-y-auto text-xs">
            <p class="text-sm text-zinc-100 leading-relaxed font-semibold">
              Bạn chưa nhập dữ liệu đầu vào là gói giọng của bạn, bạn có muốn tải lên chứ?
            </p>
            <div class="space-y-2.5">
              <label class="w-full p-3.5 rounded-xl border-2 border-sky-400/70 bg-sky-950/45 hover:bg-sky-900/55 transition cursor-pointer flex items-start gap-3">
                <span class="text-xl shrink-0">📂</span>
                <div class="space-y-0.5 min-w-0">
                  <div class="text-xs sm:text-sm font-bold text-sky-200">1. Tải lên bằng file (.zip)</div>
                  <div class="text-[11px] text-zinc-300 leading-snug">Nhận file đuôi <strong>.zip</strong> — Được tạo và tải về trực tiếp khi bạn bấm nút "Lưu, tạo và tải gói giọng".</div>
                </div>
                <input type="file" id="inp-mod55-entry-import-zip" accept=".zip,.giongdang.zip" class="hidden" />
              </label>

              <button type="button" id="btn-mod55-entry-create-now" class="w-full text-left p-3.5 rounded-xl border-2 border-emerald-400/75 bg-emerald-950/50 hover:bg-emerald-900/55 transition cursor-pointer flex items-start gap-3">
                <span class="text-xl shrink-0">🎙️</span>
                <div class="space-y-0.5 min-w-0">
                  <div class="text-xs sm:text-sm font-bold text-emerald-200">2. Chưa có và tạo giọng thật, lưu giọng ngay bằng file .zip</div>
                  <div class="text-[11px] text-zinc-300 leading-snug">Mở hướng dẫn 10 bước (9 bước thu ngữ khí + 1 bước tự chọn) rồi tự động lưu &amp; tải sẵn file <strong>.zip</strong> về nơi bạn chọn.</div>
                </div>
              </button>

              <button type="button" id="btn-mod55-entry-close" class="w-full py-2.5 min-h-[38px] rounded-xl border border-zinc-700 bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-xs font-bold cursor-pointer">
                3. Đóng
              </button>
            </div>
          </div>
        </div>`;
      document.body.appendChild(pop);

      const dismiss = () => {
        this._entryPromptDismissed = true;
        pop.remove();
      };
      pop.querySelector('#btn-mod55-entry-x')?.addEventListener('click', dismiss);
      pop.querySelector('#btn-mod55-entry-close')?.addEventListener('click', dismiss);
      pop.querySelector('#btn-mod55-entry-create-now')?.addEventListener('click', () => {
        this._entryPromptDismissed = true;
        pop.remove();
        this.openTenStepVoiceWizard(0);
      });
      pop.querySelector('#inp-mod55-entry-import-zip')?.addEventListener('change', async (ev) => {
        const file = ev.target.files?.[0];
        if (!file) return;
        this._entryPromptDismissed = true;
        pop.remove();
        await this.importVoicePackZipFromUser(file);
      });
      try { NS.i18n?.translateElement?.(pop); } catch (_e) {}
    }

    openTenStepVoiceWizard(startStepIdx = 0) {
      this._wizardStep = Math.max(0, Math.min(9, Number(startStepIdx) || 0));
      document.getElementById('modal-mod55-wizard-10steps')?.remove();
      const wiz = document.createElement('div');
      wiz.id = 'modal-mod55-wizard-10steps';
      wiz.setAttribute('role', 'dialog');
      wiz.setAttribute('aria-modal', 'true');
      wiz.setAttribute('data-at-id', 'mod55-wizard-10steps');
      wiz.className = 'fixed inset-0 z-[2147483615] bg-black/85 backdrop-blur-md flex items-center justify-center p-2 sm:p-4 overflow-y-auto';
      document.body.appendChild(wiz);
      this.renderTenStepVoiceWizard();
    }

    renderTenStepVoiceWizard() {
      const wiz = document.getElementById('modal-mod55-wizard-10steps');
      if (!wiz) return;
      const scripts = NS.giongDangScripts?.getScriptsForLang?.(this.activeRecordLang) || [];
      const clipMap = new Map();
      this.clips.filter((c) => c.lang === this.activeRecordLang).forEach((c) => clipMap.set(c.anchorId, c));
      const stepIdx = Math.max(0, Math.min(9, Number(this._wizardStep) || 0));
      const isStep10 = stepIdx === 9;
      const curScript = !isStep10 ? scripts[stepIdx] : null;
      const existingClip = curScript ? clipMap.get(curScript.id) : null;
      const isRecordingThis = Boolean(curScript && this.recordingAnchorId === curScript.id);
      const doneCoreCount = scripts.filter((s) => clipMap.has(s.id)).length;
      const pct = Math.round(((stepIdx + 1) / 10) * 100);

      wiz.innerHTML = `
        <div class="my-auto w-full max-w-2xl rounded-2xl border-2 border-emerald-400/70 bg-zinc-900 text-zinc-100 shadow-2xl overflow-hidden flex flex-col max-h-[92dvh]">
          <div class="px-4 py-3 border-b border-zinc-800 bg-gradient-to-r from-violet-950/85 via-zinc-900 to-emerald-950/75 flex items-center justify-between gap-2 shrink-0">
            <div class="min-w-0">
              <div class="text-xs sm:text-sm font-bold text-emerald-300">🎙️ Trình Tạo Giọng Thật — Bước ${stepIdx + 1} / 10 (${isStep10 ? 'Tùy chọn' : 'Bắt buộc'})</div>
              <div class="w-full h-1.5 mt-1.5 rounded-full bg-zinc-800 overflow-hidden">
                <div class="h-full bg-gradient-to-r from-violet-500 to-emerald-400 transition-all" style="width:${pct}%"></div>
              </div>
            </div>
            <button type="button" id="btn-mod55-wiz-close" class="px-3 py-1.5 min-h-[34px] rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold cursor-pointer shrink-0">✕ Đóng</button>
          </div>

          <div class="p-4 sm:p-5 overflow-y-auto flex-1 space-y-3.5 text-xs">
            <!-- Nhắc nhở chất lượng thu âm chuẩn -->
            <div class="p-2.5 rounded-xl border border-amber-500/45 bg-amber-950/35 text-[11.5px] text-amber-100 leading-relaxed">
              💡 <strong>Lưu ý để giọng giống thật nhất:</strong> Thu ở nơi yên tĩnh (không quạt/tiếng ồn), giữ <strong>đúng chất giọng tự nhiên của bạn — không đổi giọng giữa các bước</strong>, và nhấn nhá lên xuống rõ theo hướng dẫn bên dưới!
            </div>

            ${!isStep10 && curScript ? `
              <div class="p-4 rounded-2xl border border-violet-500/45 bg-zinc-950/90 space-y-3">
                <div class="flex flex-wrap items-center justify-between gap-2">
                  <div class="text-sm font-bold text-violet-200">${curScript.icon} Bước ${stepIdx + 1}/9: ${escHtml(curScript.name)}</div>
                  <span class="px-2 py-0.5 rounded-full text-[10.5px] font-bold ${existingClip ? 'bg-emerald-500/20 border border-emerald-400/50 text-emerald-200' : 'bg-amber-500/20 border border-amber-400/45 text-amber-200'}">
                    ${existingClip ? `✅ Đã thu (${existingClip.durationSec}s)` : '🔴 Bắt buộc thu bước này'}
                  </span>
                </div>
                <div class="p-3.5 rounded-xl bg-zinc-900 border border-zinc-700 text-sm sm:text-base text-white leading-relaxed font-medium">
                  ${NS.giongDangScripts?.renderHighlightedScriptHtml ? NS.giongDangScripts.renderHighlightedScriptHtml(curScript.text) : escHtml(curScript.text)}
                </div>
                <div class="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-[11.5px] text-amber-200 leading-relaxed">
                  🎯 <strong>Hướng dẫn nhấn nhá:</strong> ${escHtml(curScript.coach)}
                </div>

                ${isRecordingThis ? `
                  <div class="p-2.5 rounded-xl border border-rose-500/60 bg-rose-950/40 flex items-center justify-between gap-2 text-rose-200 font-bold animate-pulse">
                    <span>🔴 Đang ghi âm bước ${stepIdx + 1}... Đọc hết câu rồi bấm Dừng!</span>
                    <span id="mod55-live-timer" class="font-mono text-amber-300">0.0s</span>
                  </div>
                ` : ''}

                <div class="flex flex-wrap items-center gap-2 pt-1">
                  <button type="button" id="btn-mod55-wiz-rec" class="px-4 py-2 min-h-[40px] rounded-xl ${isRecordingThis ? 'bg-rose-600 hover:bg-rose-500' : 'bg-violet-600 hover:bg-violet-500'} text-white text-xs sm:text-sm font-bold cursor-pointer shadow">
                    ${isRecordingThis ? '⏹️ Dừng & Lưu bước này' : existingClip ? '🎙️ Thu lại bước này' : '🎙️ Bắt đầu ghi âm'}
                  </button>
                  <label class="px-3 py-2 min-h-[40px] rounded-xl bg-zinc-800 hover:bg-zinc-700 border border-zinc-600 text-zinc-100 text-xs font-bold cursor-pointer inline-flex items-center gap-1">
                    <span>📁 Nạp file âm thanh</span>
                    <input type="file" id="inp-mod55-wiz-upload" accept="audio/*" class="hidden" />
                  </label>
                  ${existingClip ? `
                    <button type="button" id="btn-mod55-wiz-play" class="px-3 py-2 min-h-[40px] rounded-xl bg-emerald-600/25 hover:bg-emerald-600/45 border border-emerald-400/50 text-emerald-200 text-xs font-bold cursor-pointer">▶️ Nghe lại</button>
                  ` : ''}
                </div>
              </div>
            ` : `
              <div class="p-4 rounded-2xl border border-emerald-500/50 bg-zinc-950/90 space-y-3">
                <div class="flex flex-wrap items-center justify-between gap-2">
                  <div class="text-sm font-bold text-emerald-200">✨ Bước 10/10: Thêm Ngữ Khí Riêng (Tùy Chọn · Không Bắt Buộc)</div>
                  <span class="px-2 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/50 text-emerald-200 text-[10.5px] font-bold">Đã hoàn thành ${doneCoreCount}/9 bước cốt lõi</span>
                </div>
                <p class="text-xs text-zinc-300 leading-relaxed">Nếu muốn, bạn có thể nhập thêm 1 câu đặc trưng riêng (câu cửa miệng, giọng nhân vật yêu thích) rồi bấm <strong>+ Thêm</strong> — hoặc bấm thẳng nút xanh bên dưới để <strong>Lưu, tạo giọng thật &amp; tải file .zip ngay</strong>!</p>
                <input type="text" id="mod55-wiz-custom-title" placeholder="Tên ngữ khí riêng (VD: Giọng thì thầm kinh dị)..." class="w-full px-3 py-2 rounded-xl bg-zinc-900 border border-zinc-700 text-xs text-white" />
                <textarea id="mod55-wiz-custom-text" rows="2" placeholder="Nội dung câu đọc riêng (tùy chọn)..." class="w-full px-3 py-2 rounded-xl bg-zinc-900 border border-zinc-700 text-xs text-white"></textarea>
                <button type="button" id="btn-mod55-wiz-add-custom" class="px-3 py-1.5 min-h-[34px] rounded-xl bg-fuchsia-600 hover:bg-fuchsia-500 text-white text-xs font-bold cursor-pointer">+ Lưu câu ngữ khí riêng này</button>
              </div>
            `}
          </div>

          <div class="px-4 py-3 border-t border-zinc-800 bg-zinc-950/95 flex flex-wrap items-center justify-between gap-2 shrink-0">
            <button type="button" id="btn-mod55-wiz-prev" ${stepIdx === 0 ? 'disabled' : ''} class="px-3.5 py-2 min-h-[38px] rounded-xl bg-zinc-800 hover:bg-zinc-700 disabled:opacity-40 text-zinc-200 text-xs font-bold cursor-pointer">← Bước trước</button>
            <div class="flex items-center gap-2">
              ${!isStep10 ? `
                <button type="button" id="btn-mod55-wiz-next" ${!existingClip ? 'disabled' : ''} class="px-4 py-2 min-h-[38px] rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white text-xs font-bold cursor-pointer shadow">
                  ${stepIdx === 8 ? 'Sang Bước 10 (Tùy chọn) →' : 'Tiếp theo →'}
                </button>
              ` : `
                <button type="button" id="btn-mod55-wiz-finish-save-zip" class="px-4 py-2 min-h-[40px] rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-zinc-950 text-xs sm:text-sm font-bold cursor-pointer shadow-lg">
                  ✨ Lưu, tạo và tải gói giọng (Đuôi .zip)
                </button>
              `}
            </div>
          </div>
        </div>`;

      wiz.querySelector('#btn-mod55-wiz-close')?.addEventListener('click', () => {
        if (this.recordingAnchorId) {
          try { NS.giongDangAudio?.recorder?.cleanup?.(); } catch (_e) {}
          this.recordingAnchorId = null;
        }
        wiz.remove();
        this.renderActiveTab();
      });
      wiz.querySelector('#btn-mod55-wiz-prev')?.addEventListener('click', () => {
        if (this._wizardStep > 0) {
          this._wizardStep -= 1;
          this.renderTenStepVoiceWizard();
        }
      });
      wiz.querySelector('#btn-mod55-wiz-next')?.addEventListener('click', () => {
        if (this._wizardStep < 9) {
          this._wizardStep += 1;
          this.renderTenStepVoiceWizard();
        }
      });
      wiz.querySelector('#btn-mod55-wiz-rec')?.addEventListener('click', async () => {
        if (!curScript) return;
        await this.toggleRecordForAnchor(curScript.id, curScript.text);
        this.renderTenStepVoiceWizard();
      });
      wiz.querySelector('#inp-mod55-wiz-upload')?.addEventListener('change', async (ev) => {
        const f = ev.target.files?.[0];
        if (!f || !curScript) return;
        await this.ingestAudioFileForAnchor(f, curScript.id, curScript.text);
        this.renderTenStepVoiceWizard();
      });
      wiz.querySelector('#btn-mod55-wiz-play')?.addEventListener('click', () => {
        if (existingClip?.wavBlob) this.playPreviewBlob(existingClip.wavBlob);
      });
      wiz.querySelector('#btn-mod55-wiz-add-custom')?.addEventListener('click', async () => {
        const t = String(wiz.querySelector('#mod55-wiz-custom-title')?.value || '').trim();
        const txt = String(wiz.querySelector('#mod55-wiz-custom-text')?.value || '').trim();
        if (!txt) return this.toast('ℹ️ Nhập câu ngữ khí riêng trước hoặc bấm Lưu & Tải luôn bên dưới.', 'info');
        const prof = this.getActiveProfile();
        if (prof) {
          prof.customPrompts = Array.isArray(prof.customPrompts) ? prof.customPrompts : [];
          prof.customPrompts.push({ id: `custom_${Date.now()}`, lang: this.activeRecordLang, title: t || 'Ngữ khí riêng', text: txt, coach: 'Ngữ khí tùy chọn của bạn.' });
          await NS.giongDangAudio.vault.saveProfile(prof);
          this.profiles = await NS.giongDangAudio.vault.listProfiles();
          this.toast('✅ Đã thêm câu ngữ khí riêng!', 'success');
        }
      });
      wiz.querySelector('#btn-mod55-wiz-finish-save-zip')?.addEventListener('click', async () => {
        wiz.remove();
        await this.saveAndCreateRealVoiceNow(true);
      });
      try { NS.i18n?.translateElement?.(wiz); } catch (_e) {}
    }

    closeStudio() {
      this.cancelImportRedirect();
      this.stopAllAudio();
      const modal = document.getElementById(MODAL_ID);
      if (modal) {
        modal.classList.add('hidden');
        modal.style.display = 'none';
      }
      try { NS.sessionVault?.clearActiveModal?.('giongdang'); } catch (_eSv) {}
    }

    cancelImportRedirect() {
      if (this._redirectTimerId) {
        clearInterval(this._redirectTimerId);
        this._redirectTimerId = null;
      }
      document.getElementById('modal-mod55-import-redirect')?.remove();
    }

    showImportSuccessRedirectOverlay(fileName, savedProf, clipCount) {
      this.cancelImportRedirect();
      const dna = savedProf?.timbreProfile || null;
      const overlay = document.createElement('div');
      overlay.id = 'modal-mod55-import-redirect';
      overlay.setAttribute('role', 'dialog');
      overlay.setAttribute('aria-modal', 'true');
      overlay.setAttribute('data-at-id', 'mod55-import-redirect-overlay');
      overlay.className = 'fixed inset-0 z-[2147483625] bg-black/80 backdrop-blur-md flex items-center justify-center p-3 sm:p-5';
      let secLeft = 3;
      overlay.innerHTML = `
        <div class="w-full max-w-md rounded-2xl border-2 border-emerald-400/75 bg-zinc-900 text-zinc-100 shadow-2xl overflow-hidden flex flex-col">
          <div class="px-4 py-3 border-b border-zinc-800 bg-gradient-to-r from-emerald-950/85 to-teal-950/65 flex items-center justify-between gap-2">
            <h3 class="min-w-0 flex-1 break-words text-sm sm:text-base font-bold text-emerald-300">✅ Nhập Gói Giọng Thành Công!</h3>
            <button type="button" id="btn-mod55-redir-x" class="px-3 py-1.5 min-h-[36px] rounded-xl bg-rose-600/90 hover:bg-rose-500 text-white text-xs font-bold cursor-pointer shrink-0 whitespace-nowrap">✕ Đóng</button>
          </div>
          <div class="p-4 sm:p-5 space-y-3.5 text-xs">
            <div class="p-3 rounded-xl border border-emerald-500/45 bg-emerald-950/35 space-y-1">
              <div class="text-xs sm:text-sm font-bold text-emerald-200 break-all">📦 Đã nhập thành công: <span class="text-white">${escHtml(fileName || savedProf?.name || 'giong_dang.zip')}</span></div>
              <div class="text-[11px] text-zinc-300">
                Hồ sơ: <strong class="text-violet-200">${escHtml(savedProf?.name || 'Giọng Đăng')}</strong> · ${clipCount} mẫu ngữ khí${dna?.naturalSyllablesPerSec ? ` · Tốc độ tự nhiên ${dna.naturalSyllablesPerSec} âm tiết/s (${dna.recommendedSpeed}x)` : ''}${dna?.medianF0Hz ? ` · F0 ${dna.medianF0Hz} Hz` : ''}
              </div>
            </div>
            <div class="text-center py-2 space-y-1">
              <div class="text-xs text-zinc-300">Đang tự động điều hướng sang màn hình <strong>Đọc Giọng Đăng</strong> sau:</div>
              <div id="mod55-redir-countdown" class="text-3xl font-bold text-amber-300 font-mono">${secLeft}s</div>
            </div>
            <div class="flex items-center justify-end gap-2 pt-1">
              <button type="button" id="btn-mod55-redir-cancel" data-at-id="mod55-redir-cancel" class="px-4 py-2 min-h-[38px] rounded-xl border border-zinc-700 bg-zinc-800 hover:bg-zinc-700 text-zinc-200 font-bold text-xs cursor-pointer">❌ Hủy</button>
              <button type="button" id="btn-mod55-redir-now" data-at-id="mod55-redir-now" class="px-4 py-2 min-h-[38px] rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs shadow-lg cursor-pointer">🚀 Chuyển ngay</button>
            </div>
          </div>
        </div>`;
      document.body.appendChild(overlay);
      NS.modalStack?.bringToFront?.(overlay);

      const goReaderNow = () => {
        this.cancelImportRedirect();
        this.viewStage = 'APP';
        this.activeTab = 'reader';
        this.renderActiveTab();
      };
      const cancelStay = () => {
        this.cancelImportRedirect();
        this.renderActiveTab();
      };

      overlay.querySelector('#btn-mod55-redir-now')?.addEventListener('click', goReaderNow);
      overlay.querySelector('#btn-mod55-redir-cancel')?.addEventListener('click', cancelStay);
      overlay.querySelector('#btn-mod55-redir-x')?.addEventListener('click', cancelStay);

      this._redirectTimerId = setInterval(() => {
        secLeft -= 1;
        const cd = document.getElementById('mod55-redir-countdown');
        if (secLeft <= 0) {
          goReaderNow();
        } else if (cd) {
          cd.textContent = `${secLeft}s`;
        }
      }, 1000);
      try { NS.i18n?.translateElement?.(overlay); } catch (_eTr) {}
    }

    renderEntryGateStage(body, profile) {
      const hasReadyVoice = Boolean(profile && (profile.trained || profile.timbreProfile || this.clips.length >= 1));
      const dna = profile?.timbreProfile || null;
      body.innerHTML = `
        <div class="max-w-3xl mx-auto py-2 sm:py-6 space-y-5" data-at-id="mod55-entry-gate-2cards">
          <div class="text-center space-y-1.5">
            <h3 class="text-base sm:text-xl font-bold text-violet-200">🎙️ Bắt Đầu Với Giọng Đăng (100% OSS · 0% Rè Robot)</h3>
            <p class="text-xs sm:text-sm text-zinc-300">Chọn nhập gói giọng <code class="text-sky-300">.zip</code> đã có sẵn hoặc tạo giọng mới từ 9 đoạn thu âm tự nhiên của bạn.</p>
          </div>

          ${this.lastImportedFileName ? `
            <div class="p-3 rounded-xl border border-emerald-500/50 bg-emerald-950/35 text-xs text-emerald-200 font-bold flex items-center justify-between gap-2 flex-wrap">
              <span>✅ Đã nhập thành công: <span class="text-white">${escHtml(this.lastImportedFileName)}</span></span>
              <button type="button" id="btn-mod55-gate-open-reader-banner" class="px-3 py-1.5 min-h-[34px] rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer">📖 Vào đọc ngay →</button>
            </div>
          ` : ''}

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label data-at-id="mod55-gate-import-zip-card" class="group p-5 sm:p-6 rounded-2xl border-2 border-sky-400/75 bg-gradient-to-br from-sky-950/65 via-zinc-900 to-indigo-950/45 hover:border-sky-300 shadow-xl cursor-pointer transition flex flex-col justify-between gap-4">
              <div class="space-y-2.5">
                <div class="flex items-center justify-between gap-2">
                  <span class="text-4xl">📦</span>
                  <span class="px-2.5 py-1 rounded-full bg-sky-500/20 border border-sky-400/50 text-sky-200 text-[11px] font-bold">Nhanh 1 chạm</span>
                </div>
                <div class="text-base sm:text-lg font-bold text-sky-200">Nhập gói giọng (.zip)</div>
                <p class="text-xs text-zinc-300 leading-relaxed">
                  Nạp tệp .zip / .giongdang.zip chứa đủ 9 mẫu ghi âm, dấu vân tay tốc độ &amp; cao độ F0 (tự động chuyển sang Đọc Giọng Đăng sau 3 giây!).
                </p>
              </div>
              <div class="px-4 py-2.5 rounded-xl bg-sky-600 group-hover:bg-sky-500 text-white text-xs sm:text-sm font-bold text-center shadow">
                📂 Chọn tệp gói giọng (.zip)
              </div>
              <input type="file" id="inp-mod55-gate-import-zip" accept=".zip,.giongdang.zip" class="hidden" />
            </label>

            <button type="button" id="btn-mod55-gate-create-new" data-at-id="mod55-gate-create-new-card" class="group text-left p-5 sm:p-6 rounded-2xl border-2 border-emerald-400/75 bg-gradient-to-br from-emerald-950/65 via-zinc-900 to-teal-950/45 hover:border-emerald-300 shadow-xl cursor-pointer transition flex flex-col justify-between gap-4">
              <div class="space-y-2.5">
                <div class="flex items-center justify-between gap-2">
                  <span class="text-4xl">🎙️</span>
                  <span class="px-2.5 py-1 rounded-full bg-emerald-500/20 border border-emerald-400/50 text-emerald-200 text-[11px] font-bold">9 mẫu ngữ khí</span>
                </div>
                <div class="text-base sm:text-lg font-bold text-emerald-200">Tạo giọng mới</div>
                <p class="text-xs text-zinc-300 leading-relaxed">
                  Mở phòng thu 9 đoạn mẫu (kể chuyện, câu hỏi, nhấn nhá, podcast...) để máy đo chính xác tốc độ nói, dải cao độ F0 &amp; xuất gói .zip V2 trọn bộ.
                </p>
              </div>
              <div class="px-4 py-2.5 rounded-xl bg-emerald-600 group-hover:bg-emerald-500 text-white text-xs sm:text-sm font-bold text-center shadow">
                🎙️ Mở màn hình tạo giọng →
              </div>
            </button>
          </div>

          ${hasReadyVoice ? `
            <div class="p-3.5 rounded-2xl border border-violet-500/45 bg-violet-950/25 flex flex-wrap items-center justify-between gap-3">
              <div class="min-w-0 flex-1 space-y-0.5">
                <div class="text-xs sm:text-sm font-bold text-violet-200">✨ Đã có sẵn giọng trong máy: ${escHtml(profile.name)}</div>
                <div class="text-[11px] text-zinc-300">
                  ${this.clips.length} mẫu thu${dna?.naturalSyllablesPerSec ? ` · Tốc độ tự nhiên ${dna.naturalSyllablesPerSec} âm tiết/s (${dna.recommendedSpeed}x)` : ''}${dna?.medianF0Hz ? ` · F0 ${dna.medianF0Hz} Hz` : ''}
                </div>
              </div>
              <button type="button" id="btn-mod55-gate-continue-existing" data-at-id="mod55-gate-continue-existing" class="px-4 py-2 min-h-[38px] rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-xs font-bold cursor-pointer shadow whitespace-nowrap">
                📖 Tiếp tục dùng giọng này →
              </button>
            </div>
          ` : ''}
        </div>
      `;

      body.querySelector('#inp-mod55-gate-import-zip')?.addEventListener('change', async (ev) => {
        const f = ev.target.files?.[0];
        ev.target.value = '';
        if (f) await this.importVoicePackZipFromUser(f);
      });
      body.querySelector('#btn-mod55-gate-create-new')?.addEventListener('click', () => {
        this.viewStage = 'CREATE';
        this.activeTab = 'record';
        this.renderActiveTab();
      });
      const enterReader = () => {
        this.viewStage = 'APP';
        this.activeTab = 'reader';
        this.renderActiveTab();
      };
      body.querySelector('#btn-mod55-gate-continue-existing')?.addEventListener('click', enterReader);
      body.querySelector('#btn-mod55-gate-open-reader-banner')?.addEventListener('click', enterReader);
    }

    stopAllAudio() {
      try { NS.giongDangAudio?.recorder?.cleanup?.(); } catch (_eR) {}
      this.recordingAnchorId = null;
      try { NS.giongDangDirector?.synth?.stop?.(); } catch (_eS) {}
      try { NS.giongDangPodcast?.synth?.stop?.(); } catch (_ePod) {}
      try {
        if (this._previewAudio) {
          this._previewAudio.pause();
          this._previewAudio.src = '';
        }
      } catch (_eP) {}
      if (this._previewUrl) {
        try { URL.revokeObjectURL(this._previewUrl); } catch (_eU) {}
        this._previewUrl = '';
      }
    }

    // ------------------------------------------------------------------------
    // RENDER THEO 3 GIAI ĐOẠN: GATE (2 Ô) · CREATE (CHỈ THU 9 MẪU) · APP (4 TAB)
    // ------------------------------------------------------------------------
    renderActiveTab() {
      const modal = document.getElementById(MODAL_ID);
      if (!modal) return;
      const profile = this.getActiveProfile();
      const langClips = this.clips.filter((c) => c.lang === this.activeRecordLang);
      const pill = modal.querySelector('#mod55-profile-readiness-pill');
      if (pill) {
        const doneCnt = new Set(langClips.map((c) => c.anchorId)).size;
        pill.textContent = `${doneCnt}/9 ngữ khí (${this.activeRecordLang.toUpperCase()})`;
      }

      const tabBar = modal.querySelector('#mod55-main-tabbar');
      const backBtn = modal.querySelector('#btn-mod55-back-to-gate');
      const topImportLbl = modal.querySelector('#lbl-mod55-top-import-zip');
      if (tabBar) tabBar.classList.toggle('hidden', this.viewStage !== 'APP');
      if (backBtn) backBtn.classList.toggle('hidden', this.viewStage === 'GATE');
      if (topImportLbl) topImportLbl.classList.toggle('hidden', this.viewStage !== 'CREATE');

      modal.querySelectorAll('.gd-tab-btn').forEach((btn) => {
        const isAct = btn.getAttribute('data-gd-tab') === this.activeTab;
        btn.className = isAct
          ? 'gd-tab-btn shrink-0 whitespace-nowrap px-3 py-1.5 min-h-[36px] rounded-xl text-xs font-bold cursor-pointer transition bg-violet-600 text-white shadow'
          : 'gd-tab-btn shrink-0 whitespace-nowrap px-3 py-1.5 min-h-[36px] rounded-xl text-xs font-bold cursor-pointer transition bg-zinc-800/90 hover:bg-zinc-700 text-zinc-200 border border-zinc-700';
      });

      const body = modal.querySelector('#mod55-workspace-body');
      if (!body) return;

      if (this.viewStage === 'GATE') {
        this.renderEntryGateStage(body, profile);
      } else if (this.viewStage === 'CREATE' || this.activeTab === 'record') {
        this.renderRecordTab(body, profile);
      } else if (this.activeTab === 'reader') {
        this.renderReaderTab(body, profile);
      } else if (this.activeTab === 'podcast') {
        this.renderPodcastTab(body, profile);
      } else if (this.activeTab === 'integrate') {
        this.renderIntegrateTab(body, profile);
      } else {
        this.renderGpuBridgeTab(body, profile);
      }

      try { NS.i18n?.translateElement?.(modal); } catch (_eTr) {}
    }

    renderRecordTab(body, profile) {
      const langs = NS.giongDangScripts?.VOICE_LANGUAGES || [];
      const scripts = NS.giongDangScripts?.getScriptsForLang?.(this.activeRecordLang) || [];
      const customPrompts = Array.isArray(profile?.customPrompts)
        ? profile.customPrompts.filter((cp) => (cp.lang || 'vi') === this.activeRecordLang)
        : [];
      const fp = profile?.fingerprint || null;

      const clipMap = new Map();
      this.clips
        .filter((c) => c.lang === this.activeRecordLang)
        .forEach((c) => clipMap.set(c.anchorId, c));

      const doneCoreCount = scripts.filter((s) => clipMap.has(s.id)).length;
      const pct = Math.round((doneCoreCount / Math.max(1, scripts.length)) * 100);

      const tr = (s) => (typeof NS.i18n?.translateText === 'function' ? NS.i18n.translateText(String(s || '')) : String(s || ''));
      const allCards = [
        ...scripts,
        ...customPrompts.map((cp) => ({
          id: cp.id,
          icon: '✨',
          name: cp.title || tr('Ngữ khí tự thêm'),
          badge: tr('Tự chọn'),
          accent: 'fuchsia',
          useCases: tr('Câu ngữ khí riêng bạn bổ sung thêm'),
          cadenceRule: tr('Đọc đúng sắc thái bạn mong muốn.'),
          text: cp.text,
          coach: cp.coach || tr('Đọc tự nhiên theo cảm xúc riêng của câu này.'),
          isCustom: true,
        })),
      ].map((c) => (c.isCustom ? c : { ...c, name: tr(c.name), badge: tr(c.badge), useCases: tr(c.useCases), coach: tr(c.coach) }));

      body.innerHTML = `
        <!-- Thanh Hồ sơ & Chọn Ngôn Ngữ Mẫu -->
        <div class="rounded-2xl border border-violet-500/35 bg-zinc-900/90 p-3.5 sm:p-4 space-y-3">
          <div class="flex flex-wrap items-center justify-between gap-2.5">
            <div class="flex flex-wrap items-center gap-2">
              <label class="text-xs font-bold text-zinc-300">Hồ sơ giọng:</label>
              <select id="mod55-profile-select" class="px-2.5 py-1.5 min-h-[36px] rounded-xl bg-zinc-950 border border-zinc-700 text-xs font-bold text-violet-200">
                ${this.profiles.map((p) => `<option value="${escHtml(p.id)}" ${p.id === this.activeProfileId ? 'selected' : ''}>${escHtml(p.name)}</option>`).join('')}
              </select>
              <button type="button" id="btn-mod55-new-profile" class="px-2.5 py-1.5 min-h-[36px] rounded-xl bg-zinc-800 hover:bg-zinc-700 border border-zinc-600 text-xs font-bold text-zinc-100 cursor-pointer">+ Tạo hồ sơ mới</button>
            </div>
            <div class="flex flex-wrap items-center gap-1.5">
              ${langs.map((l) => `
                <button type="button" data-gd-rec-lang="${escHtml(l.code)}" class="px-2.5 py-1 min-h-[34px] rounded-lg text-xs font-bold cursor-pointer transition ${l.code === this.activeRecordLang ? 'bg-violet-600 text-white shadow' : 'bg-zinc-800 text-zinc-300 hover:bg-zinc-700'}">
                  ${l.flag} ${escHtml(l.shortLabel)}
                </button>
              `).join('')}
            </div>
          </div>

          <!-- Thanh tiến độ & Hồ sơ âm sắc F0 -->
          <div class="grid grid-cols-1 md:grid-cols-3 gap-2.5">
            <div class="p-3 rounded-xl bg-zinc-950/80 border border-zinc-800 space-y-1.5">
              <div class="flex items-center justify-between text-xs font-bold">
                <span class="text-violet-200">Tiến độ 9 ngữ khí (${escHtml(this.activeRecordLang.toUpperCase())})</span>
                <span class="text-emerald-300">${doneCoreCount}/9 (${pct}%)</span>
              </div>
              <div class="w-full h-2 rounded-full bg-zinc-800 overflow-hidden">
                <div class="h-full bg-gradient-to-r from-violet-500 to-emerald-400 transition-all" style="width:${pct}%"></div>
              </div>
              <p class="text-[11px] text-zinc-400">Thu từ 3 mẫu trở lên đã dùng được; thu đủ 9 mẫu sẽ mượt và giàu cảm xúc như podcast.</p>
            </div>
            <div class="p-3 rounded-xl bg-zinc-950/80 border border-zinc-800 space-y-1">
              <div class="text-xs font-bold text-sky-200">📈 Dấu vân tay giọng mẫu</div>
              <div class="text-[11.5px] text-zinc-200">
                ${fp
                  ? `Cao độ nền: <strong class="text-emerald-300">${fp.medianF0Hz} Hz</strong> · Biên độ trầm bổng: <strong class="text-amber-300">${fp.avgPitchRangeSt} bán cung</strong> · Tổng thu: <strong>${fp.totalDurationSec}s</strong>`
                  : 'Chưa có mẫu ghi âm nào. Bấm "🎙️ Ghi âm" ở thẻ đầu tiên để hệ thống đo cao độ & âm sắc giọng bạn!'}
              </div>
              <div class="text-[10.5px] text-zinc-400">
                ${fp ? `Khóa âm sắc ổn định: <span class="text-violet-300 font-bold">${fp.voiceRegister === 'deep_male' ? 'Trầm ấm (Nam)' : fp.voiceRegister === 'bright_female' ? 'Sáng rõ (Nữ)' : 'Trung tính ấm'}</span> · Không đổi giọng giữa chừng` : 'Mẹo: Đặt micro cách miệng 15–20 cm, tránh quạt thổi thẳng.'}
              </div>
            </div>
            <div class="p-3 rounded-xl bg-zinc-950/80 border border-zinc-800 flex flex-col justify-between gap-2">
              <label class="flex items-center gap-2 text-xs text-zinc-200 cursor-pointer">
                <input type="checkbox" id="chk-mod55-clean-room" ${this.prefs.cleanRoomMicMode ? 'checked' : ''} class="rounded accent-violet-500" />
                <span>Giữ giọng gốc tự nhiên (phòng yên tĩnh)</span>
              </label>
              <div class="flex flex-wrap items-center gap-1.5">
                <label class="px-2.5 py-1.5 min-h-[34px] rounded-xl bg-sky-600/25 hover:bg-sky-600/45 border border-sky-400/50 text-sky-200 text-[11.5px] font-bold cursor-pointer inline-flex items-center gap-1">
                  <span>📂 Nhập gói giọng (.giongdang.zip)</span>
                  <input type="file" id="mod55-import-voice-pack" accept=".zip,.giongdang.zip" class="hidden" />
                </label>
                <button type="button" id="btn-mod55-goto-reader-fast" class="px-3 py-1.5 min-h-[34px] rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer">📖 Thử đọc →</button>
              </div>
            </div>
          </div>

          <!-- NÚT LỚN TẠO GIỌNG 10 BƯỚC (NGAY DƯỚI KHUNG HỒ SƠ GIỌNG) -->
          <div class="pt-1">
            <button type="button" id="btn-mod55-open-wizard-10steps" data-at-id="mod55-open-wizard-10steps" class="w-full py-3.5 px-4 min-h-[48px] rounded-2xl bg-gradient-to-r from-violet-600 via-fuchsia-600 to-emerald-600 hover:from-violet-500 hover:via-fuchsia-500 hover:to-emerald-500 text-white text-sm sm:text-base font-bold shadow-xl cursor-pointer transition flex items-center justify-center gap-2">
              <span>🎙️</span>
              <span>Bấm vào đây để tạo giọng (Hướng dẫn 10 bước chuẩn)</span>
            </button>
          </div>

          <!-- BANNER QUY TRÌNH: LƯU, TẠO VÀ TẢI GÓI GIỌNG (.ZIP) -->
          <div id="mod55-train-save-banner" class="p-3.5 rounded-2xl border-2 ${doneCoreCount >= 9 ? 'border-emerald-400 bg-gradient-to-r from-emerald-950/75 via-zinc-900 to-violet-950/70' : profile?.trained ? 'border-violet-400/70 bg-violet-950/40' : 'border-amber-500/45 bg-amber-950/25'} space-y-2.5">
            <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div class="space-y-0.5 min-w-0">
                <div class="text-xs sm:text-sm font-bold ${doneCoreCount >= 9 ? 'text-emerald-200' : 'text-amber-200'}">
                  ${doneCoreCount >= 9
                    ? '🎉 Bạn đã thu đủ 9/9 ngữ khí — Bấm "Lưu, tạo và tải gói giọng (Đuôi .zip)" ngay!'
                    : profile?.trained
                      ? `✅ Giọng của bạn ("${escHtml(profile.name)}") đã sẵn sàng phát ngay trên cả Điện thoại & Máy tính!`
                      : `🎙️ Đã thu ${doneCoreCount}/9 ngữ khí — Bấm nút lớn ở trên để thu đủ 10 bước rồi lưu thành gói .zip!`}
                </div>
                <p id="mod55-train-status-line" class="text-[11px] text-zinc-300">
                  ${profile?.trained
                    ? `Hồ sơ âm sắc đã kích hoạt (${profile.speakerEmbeddingB64 ? 'OpenVoice v2 Neural + Âm sắc Trình duyệt' : 'Lõi Chuyển Màu Giọng Trình Duyệt — không cần .bat!'}) · Đã tự lưu vào AutoSave & 08_Ho_So_Giong_Dang.`
                    : 'Chỉ cần thu đủ 9 bước ngữ khí, hệ thống tự xử lý hồ sơ âm sắc & tải file .zip về cho bạn mang sang mọi thiết bị.'}
                </p>
              </div>
              <div class="flex flex-wrap items-center gap-2 shrink-0">
                <button type="button" id="btn-mod55-save-and-train-voice" data-at-id="mod55-save-and-train-voice" ${this.clips.length === 0 ? 'disabled' : ''} class="px-4 py-2 min-h-[38px] rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 disabled:opacity-40 text-zinc-950 text-xs sm:text-sm font-bold cursor-pointer shadow-lg whitespace-nowrap">
                  ✨ Lưu, tạo và tải gói giọng (Đuôi .zip)
                </button>
                ${profile?.trained ? `
                  <button type="button" id="btn-mod55-test-trained-voice" data-at-id="mod55-test-trained-voice" class="px-3.5 py-2 min-h-[38px] rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-xs font-bold cursor-pointer shadow whitespace-nowrap">
                    🎧 Nghe thử giọng thật
                  </button>
                ` : ''}
              </div>
            </div>
          </div>

          <!-- Đồng hồ F0 & Sóng âm trực tiếp khi đang ghi âm -->
          <div id="mod55-live-meter-box" class="${this.recordingAnchorId ? '' : 'hidden'} p-3 rounded-xl border border-rose-500/60 bg-rose-950/35 space-y-2">
            <div class="flex items-center justify-between gap-2 text-xs font-bold">
              <span class="text-rose-200 animate-pulse">🔴 Đang ghi âm mẫu — Đọc tự nhiên, nhấn vào chữ vàng nổi bật...</span>
              <span id="mod55-live-timer" class="font-mono text-amber-300">0.0s · 0 Hz</span>
            </div>
            <div class="w-full h-2 rounded-full bg-zinc-900 overflow-hidden">
              <div id="mod55-live-vu-bar" class="h-full bg-gradient-to-r from-emerald-400 via-amber-400 to-rose-500 transition-all duration-75" style="width:0%"></div>
            </div>
            <canvas id="mod55-live-f0-canvas" width="520" height="58" class="w-full h-[58px] rounded-lg bg-zinc-950/90 border border-zinc-800"></canvas>
          </div>
        </div>

        <!-- Lưới 9 Thẻ Ngữ Khí + Ngữ Khí Tự Thêm -->
        <div class="grid grid-cols-1 lg:grid-cols-2 gap-3">
          ${allCards.map((card, idx) => {
            const saved = clipMap.get(card.id);
            const isRec = this.recordingAnchorId === card.id;
            const flatWarn = Boolean(saved?.metrics?.isFlatWarning);
            return `
              <div class="rounded-2xl border ${isRec ? 'border-rose-400 ring-2 ring-rose-500/40' : saved ? 'border-emerald-500/50' : 'border-zinc-800'} bg-zinc-900/85 p-3.5 space-y-2.5 flex flex-col justify-between">
                <div class="space-y-2">
                  <div class="flex items-start justify-between gap-2">
                    <div class="min-w-0">
                      <div class="flex items-center gap-1.5 flex-wrap">
                        <span class="text-base">${card.icon}</span>
                        <span class="text-xs sm:text-[13px] font-bold text-white">${idx + 1}. ${escHtml(card.name)}</span>
                        <span class="px-2 py-0.5 rounded-full bg-violet-500/20 border border-violet-400/40 text-violet-200 text-[10px] font-bold">${escHtml(card.badge)}</span>
                      </div>
                      <p class="text-[11px] text-zinc-400 mt-0.5">${escHtml(card.useCases)}</p>
                    </div>
                    <span class="shrink-0 px-2 py-0.5 rounded-full text-[10px] font-bold ${saved ? (flatWarn ? 'bg-amber-500/20 text-amber-200 border border-amber-400/50' : 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/50') : 'bg-zinc-800 text-zinc-400'}">
                      ${saved ? `✅ ${saved.durationSec}s` : 'Chưa thu'}
                    </span>
                  </div>

                  <!-- Đoạn văn mẫu cần đọc -->
                  <div data-i18n-ignore="true" class="p-3 rounded-xl bg-zinc-950/90 border border-zinc-800 text-[13px] sm:text-sm leading-relaxed text-zinc-100 select-text">
                    ${formatPromptRichHtml(card.text)}
                  </div>

                  <!-- Hướng dẫn cách nhấn nhá -->
                  <div class="p-2.5 rounded-xl bg-amber-950/25 border border-amber-500/30 text-[11.5px] text-amber-100/95 leading-relaxed">
                    <strong class="text-amber-300">💡 Hướng dẫn đọc:</strong> <span${!card.isCustom && this.activeRecordLang === 'vi' ? ' data-i18n-ignore="true"' : ''}>${escHtml(card.coach)}</span>
                  </div>

                  ${saved ? `
                    <div class="flex flex-wrap items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-zinc-950/75 border border-zinc-800 text-[11px]">
                      <span class="${flatWarn ? 'text-amber-300' : 'text-emerald-300'} font-semibold">
                        ${flatWarn ? '⚠️' : '✨'} ${escHtml(saved.metrics?.expressivenessVerdict || 'Đạt chuẩn')} · F0 ${saved.metrics?.medianF0Hz || 0}Hz · Biên độ ${saved.metrics?.pitchRangeSemitones || 0} st · Sạch ${saved.snrDb || 25}dB
                      </span>
                    </div>
                  ` : ''}
                </div>

                <!-- Nút hành động từng thẻ -->
                <div class="flex flex-wrap items-center gap-1.5 pt-1">
                  <button type="button" data-gd-rec-toggle="${escHtml(card.id)}" data-gd-prompt-text="${escHtml(card.text)}" class="px-3 py-1.5 min-h-[36px] rounded-xl text-xs font-bold cursor-pointer transition ${isRec ? 'bg-rose-600 hover:bg-rose-500 text-white animate-pulse' : 'bg-violet-600 hover:bg-violet-500 text-white'}">
                    ${isRec ? '⏹️ Dừng & Phân tích' : (saved ? '🎙️ Thu lại' : '🎙️ Bắt đầu ghi âm')}
                  </button>
                  <label class="px-2.5 py-1.5 min-h-[36px] rounded-xl bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 text-zinc-200 text-xs font-bold cursor-pointer inline-flex items-center gap-1">
                    <span>📁 Nạp file âm thanh</span>
                    <input type="file" accept="audio/*" data-gd-upload-anchor="${escHtml(card.id)}" data-gd-prompt-text="${escHtml(card.text)}" class="hidden" />
                  </label>
                  ${saved ? `
                    <button type="button" data-gd-play-clip="${escHtml(saved.key)}" class="px-2.5 py-1.5 min-h-[36px] rounded-xl bg-emerald-600/25 hover:bg-emerald-600/45 border border-emerald-400/50 text-emerald-200 text-xs font-bold cursor-pointer">▶️ Nghe lại</button>
                    <button type="button" data-gd-del-clip="${escHtml(saved.key)}" class="px-2.5 py-1.5 min-h-[36px] rounded-xl bg-zinc-800 hover:bg-rose-600/80 text-zinc-300 hover:text-white text-xs font-bold cursor-pointer">🗑️ Xóa</button>
                  ` : ''}
                </div>
              </div>
            `;
          }).join('')}
        </div>

        <!-- Thêm câu ngữ khí tùy chỉnh riêng -->
        <div class="rounded-2xl border border-fuchsia-500/35 bg-zinc-900/85 p-3.5 sm:p-4 space-y-2.5">
          <h3 class="text-xs sm:text-sm font-bold text-fuchsia-200">✨ Thêm câu ngữ khí riêng của bạn (bổ sung giọng nhân vật / tình huống đặc biệt)</h3>
          <div class="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <input type="text" id="mod55-custom-title" placeholder="Tên ngữ khí (VD: Giọng phản diện lạnh lùng)" class="px-3 py-2 min-h-[38px] rounded-xl bg-zinc-950 border border-zinc-700 text-xs text-zinc-100" />
            <input type="text" id="mod55-custom-text" placeholder="Nhập câu mẫu bạn muốn ghi âm..." class="sm:col-span-2 px-3 py-2 min-h-[38px] rounded-xl bg-zinc-950 border border-zinc-700 text-xs text-zinc-100" />
          </div>
          <div class="flex justify-end">
            <button type="button" id="btn-mod55-add-custom-prompt" class="px-3.5 py-1.5 min-h-[36px] rounded-xl bg-fuchsia-600 hover:bg-fuchsia-500 text-white text-xs font-bold cursor-pointer">+ Thêm câu mẫu vào danh sách</button>
          </div>
        </div>
      `;

      // Bind events Tab 1 (Record)
      body.querySelector('#mod55-profile-select')?.addEventListener('change', async (ev) => {
        this.activeProfileId = ev.target.value;
        this.savePrefs({ activeProfileId: this.activeProfileId });
        this.clips = await NS.giongDangAudio.vault.listClipsForProfile(this.activeProfileId);
        this.renderActiveTab();
      });
      body.querySelector('#btn-mod55-new-profile')?.addEventListener('click', async () => {
        const name = global.prompt?.('Nhập tên hồ sơ giọng mới (VD: Giọng Kể Chuyện Đêm):', 'Giọng Đăng Podcast');
        if (!name || !name.trim()) return;
        const created = await NS.giongDangAudio.vault.saveProfile({
          name: name.trim(),
          lang: this.activeRecordLang,
          customPrompts: [],
        });
        this.profiles.push(created);
        this.activeProfileId = created.id;
        this.savePrefs({ activeProfileId: created.id });
        this.clips = [];
        this.toast(`✅ Đã tạo hồ sơ giọng "${created.name}"!`, 'success');
        this.renderActiveTab();
      });
      body.querySelectorAll('[data-gd-rec-lang]').forEach((btn) => {
        btn.addEventListener('click', () => {
          this.activeRecordLang = btn.getAttribute('data-gd-rec-lang') || 'vi';
          this.renderActiveTab();
        });
      });
      body.querySelector('#chk-mod55-clean-room')?.addEventListener('change', (ev) => {
        this.savePrefs({ cleanRoomMicMode: Boolean(ev.target.checked) });
      });
      body.querySelector('#btn-mod55-goto-reader-fast')?.addEventListener('click', () => {
        this.viewStage = 'APP';
        this.activeTab = 'reader';
        this.readerLang = this.activeRecordLang;
        this.renderActiveTab();
      });
      body.querySelector('#btn-mod55-open-wizard-10steps')?.addEventListener('click', () => {
        this.openTenStepVoiceWizard(0);
      });
      body.querySelector('#btn-mod55-save-and-train-voice')?.addEventListener('click', () => {
        this.saveAndCreateRealVoiceNow(true);
      });
      body.querySelector('#btn-mod55-test-trained-voice')?.addEventListener('click', () => {
        this.viewStage = 'APP';
        this.activeTab = 'reader';
        this.readerLang = this.activeRecordLang;
        this.renderActiveTab();
        setTimeout(() => this.runReaderPlayback(false), 120);
      });
      body.querySelector('#mod55-import-voice-pack')?.addEventListener('change', async (ev) => {
        const file = ev.target.files?.[0];
        if (!file) return;
        await this.importVoicePackZipFromUser(file);
      });

      body.querySelectorAll('[data-gd-rec-toggle]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const anchorId = btn.getAttribute('data-gd-rec-toggle');
          const promptText = btn.getAttribute('data-gd-prompt-text') || '';
          this.toggleRecordForAnchor(anchorId, promptText);
        });
      });

      body.querySelectorAll('[data-gd-upload-anchor]').forEach((inp) => {
        inp.addEventListener('change', async (ev) => {
          const file = ev.target.files?.[0];
          if (!file) return;
          const anchorId = inp.getAttribute('data-gd-upload-anchor');
          const promptText = inp.getAttribute('data-gd-prompt-text') || '';
          await this.ingestAudioFileForAnchor(file, anchorId, promptText);
        });
      });

      body.querySelectorAll('[data-gd-play-clip]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const key = btn.getAttribute('data-gd-play-clip');
          const found = this.clips.find((c) => c.key === key);
          if (found?.wavBlob) this.playPreviewBlob(found.wavBlob);
        });
      });

      body.querySelectorAll('[data-gd-del-clip]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const key = btn.getAttribute('data-gd-del-clip');
          await NS.giongDangAudio.vault.deleteEmotionClip(key);
          this.clips = await NS.giongDangAudio.vault.listClipsForProfile(this.activeProfileId);
          await NS.giongDangAudio.vault.recomputeProfileFingerprint(this.activeProfileId);
          this.profiles = await NS.giongDangAudio.vault.listProfiles();
          this.renderActiveTab();
        });
      });

      body.querySelector('#btn-mod55-add-custom-prompt')?.addEventListener('click', async () => {
        const title = String(body.querySelector('#mod55-custom-title')?.value || '').trim();
        const text = String(body.querySelector('#mod55-custom-text')?.value || '').trim();
        if (!text) {
          this.toast('⚠️ Vui lòng nhập nội dung câu mẫu muốn thêm.', 'warning');
          return;
        }
        const prof = this.getActiveProfile();
        if (!prof) return;
        prof.customPrompts = Array.isArray(prof.customPrompts) ? prof.customPrompts : [];
        prof.customPrompts.push({
          id: `custom_${Date.now()}`,
          lang: this.activeRecordLang,
          title: title || 'Ngữ khí riêng',
          text,
          coach: 'Đọc đúng sắc thái đặc trưng bạn muốn Giọng Đăng ghi nhớ.',
        });
        await NS.giongDangAudio.vault.saveProfile(prof);
        this.profiles = await NS.giongDangAudio.vault.listProfiles();
        this.toast('✅ Đã thêm câu ngữ khí riêng!', 'success');
        this.renderActiveTab();
      });
    }

    async toggleRecordForAnchor(anchorId, promptText) {
      const rec = NS.giongDangAudio?.recorder;
      if (!rec) return;

      if (this.recordingAnchorId === anchorId) {
        try {
          const analyzed = await rec.stopAndAnalyze();
          this.recordingAnchorId = null;
          if (!analyzed || analyzed.durationSec < 0.6) {
            this.toast('⚠️ Đoạn thu quá ngắn (< 0.6s), hãy đọc rõ trọn câu rồi bấm dừng nhé!', 'warning');
            this.renderActiveTab();
            return;
          }
          await NS.giongDangAudio.vault.saveEmotionClip({
            profileId: this.activeProfileId,
            lang: this.activeRecordLang,
            anchorId,
            promptText,
            wavBlob: analyzed.wavBlob,
            durationSec: analyzed.durationSec,
            snrDb: analyzed.snrDb,
            metrics: analyzed.metrics,
          });
          await NS.giongDangAudio.vault.recomputeProfileFingerprint(this.activeProfileId);
          this.profiles = await NS.giongDangAudio.vault.listProfiles();
          this.clips = await NS.giongDangAudio.vault.listClipsForProfile(this.activeProfileId);
          const langDone = new Set(this.clips.filter((c) => c.lang === this.activeRecordLang).map((c) => c.anchorId)).size;
          if (langDone >= 9) {
            this.toast(
              '🎉 Đã thu âm đủ 9/9 đoạn văn mẫu! Hãy bấm nút "✨ Lưu và Tạo Giọng" ở phía trên để tạo giọng thật ngay!',
              'success',
              5200
            );
          } else {
            this.toast(
              analyzed.metrics.isFlatWarning
                ? `✅ Đã lưu mẫu (${analyzed.durationSec}s) — Mẹo: thử đọc nhấn nhá lên xuống thêm để tự nhiên hơn nữa!`
                : `✅ Đã lưu & phân tích mẫu giọng (${analyzed.durationSec}s · ${analyzed.metrics.expressivenessVerdict})!`,
              'success',
              3800
            );
          }
        } catch (err) {
          this.recordingAnchorId = null;
          this.toast(`❌ Lỗi phân tích âm thanh: ${err?.message || err}`, 'error');
        }
        this.renderActiveTab();
        return;
      }

      // Nếu đang ghi thẻ khác thì dừng trước
      if (this.recordingAnchorId) {
        rec.cleanup();
        this.recordingAnchorId = null;
      }

      try {
        this.recordingAnchorId = anchorId;
        this.renderActiveTab();
        await rec.startRecording({
          cleanRoomMode: this.prefs.cleanRoomMicMode,
          onTelemetry: (t) => {
            const timerEl = document.getElementById('mod55-live-timer');
            const vuEl = document.getElementById('mod55-live-vu-bar');
            const cv = document.getElementById('mod55-live-f0-canvas');
            if (timerEl) timerEl.textContent = `${t.elapsedSec}s · ${t.hz > 0 ? `${t.hz} Hz` : '...'}`;
            if (vuEl) vuEl.style.width = `${t.levelPct}%`;
            if (cv && t.pitchHistory?.length) {
              this.drawLivePitchContour(cv, t.pitchHistory);
            }
          },
        });
      } catch (err) {
        this.recordingAnchorId = null;
        this.toast(`❌ Không mở được micro: ${err?.message || 'Vui lòng cấp quyền Micro trên trình duyệt.'}`, 'error', 4200);
        this.renderActiveTab();
      }
    }

    drawLivePitchContour(canvas, pitchHistory) {
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);
      ctx.strokeStyle = 'rgba(139,92,246,0.22)';
      ctx.beginPath();
      ctx.moveTo(0, h * 0.5);
      ctx.lineTo(w, h * 0.5);
      ctx.stroke();

      ctx.strokeStyle = '#34d399';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      const len = pitchHistory.length;
      for (let i = 0; i < len; i += 1) {
        const hz = pitchHistory[i];
        const x = (i / Math.max(1, len - 1)) * w;
        const norm = Math.max(0, Math.min(1, (hz - 75) / 260));
        const y = h - 6 - norm * (h - 12);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }

    async ingestAudioFileForAnchor(file, anchorId, promptText) {
      try {
        this.toast('⏳ Đang lọc khoảng lặng & phân tích cao độ F0...', 'info', 2200);
        const analyzed = await NS.giongDangAudio.recorder.processAudioBlobToCleanWav(file);
        await NS.giongDangAudio.vault.saveEmotionClip({
          profileId: this.activeProfileId,
          lang: this.activeRecordLang,
          anchorId,
          promptText,
          wavBlob: analyzed.wavBlob,
          durationSec: analyzed.durationSec,
          snrDb: analyzed.snrDb,
          metrics: analyzed.metrics,
        });
        await NS.giongDangAudio.vault.recomputeProfileFingerprint(this.activeProfileId);
        this.profiles = await NS.giongDangAudio.vault.listProfiles();
        this.clips = await NS.giongDangAudio.vault.listClipsForProfile(this.activeProfileId);
        this.toast(`✅ Đã nạp mẫu "${file.name}" (${analyzed.durationSec}s · F0 ${analyzed.metrics.medianF0Hz}Hz)!`, 'success');
        this.renderActiveTab();
      } catch (err) {
        this.toast(`❌ Không đọc được tệp âm thanh: ${err?.message || err}`, 'error');
      }
    }

    playPreviewBlob(blob) {
      if (this._previewAudio) {
        try { this._previewAudio.pause(); } catch (_e) {}
      }
      if (this._previewUrl) {
        try { URL.revokeObjectURL(this._previewUrl); } catch (_e) {}
      }
      this._previewUrl = URL.createObjectURL(blob);
      this._previewAudio = new Audio(this._previewUrl);
      this._previewAudio.play().catch(() => {});
    }

    // ------------------------------------------------------------------------
    // TAB 2: PHÒNG ĐỌC VĂN BẢN, TỆP (.TXT/.MD/.DOCX/.PDF) & XUẤT .WAV/.MP3
    // ------------------------------------------------------------------------
    renderReaderTab(body, profile) {
      const langs = NS.giongDangScripts?.VOICE_LANGUAGES || [];
      const presets = Object.entries(NS.giongDangDirector?.EMOTION_STYLE_MAP || {});
      const hasWav = Boolean(NS.giongDangDirector?.synth?.lastRenderedWavBlob);

      body.innerHTML = `
        <div class="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <!-- Cột Trái: Nhập văn bản / Nạp tệp / Nguồn 1 chạm -->
          <div class="lg:col-span-7 space-y-3">
            <div class="rounded-2xl border border-zinc-800 bg-zinc-900/90 p-3.5 space-y-2.5">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <h3 class="text-xs sm:text-sm font-bold text-violet-200">📄 Nội dung cần đọc bằng Giọng Đăng</h3>
                <div class="flex flex-wrap items-center gap-1.5">
                  <label class="px-2.5 py-1.5 min-h-[34px] rounded-xl bg-sky-600/25 hover:bg-sky-600/45 border border-sky-400/50 text-sky-200 text-xs font-bold cursor-pointer inline-flex items-center gap-1">
                    <span>📂 Nạp file (.TXT/.MD/.DOCX/.PDF)</span>
                    <input type="file" id="mod55-doc-file-input" accept=".txt,.md,.docx,.pdf" class="hidden" />
                  </label>
                </div>
              </div>

              <!-- Nút kéo nhanh nội dung từ các chức năng trong App -->
              <div class="flex flex-wrap items-center gap-1.5">
                <button type="button" id="btn-mod55-pull-chapter" class="px-2.5 py-1 min-h-[32px] rounded-lg bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 text-[11px] font-bold text-emerald-200 cursor-pointer">✍️ Lấy chương Tab 1</button>
                <button type="button" id="btn-mod55-pull-invest" class="px-2.5 py-1 min-h-[32px] rounded-lg bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 text-[11px] font-bold text-amber-200 cursor-pointer">📈 Lấy Báo cáo Đầu tư</button>
                <button type="button" id="btn-mod55-pull-news" class="px-2.5 py-1 min-h-[32px] rounded-lg bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 text-[11px] font-bold text-sky-200 cursor-pointer">📰 Lấy Tin tức Hôm nay</button>
              </div>

              <textarea id="mod55-reader-textarea" rows="8" class="w-full p-3 rounded-xl bg-zinc-950 border border-zinc-700 text-sm text-zinc-100 leading-relaxed focus:outline-none focus:border-violet-400" placeholder="Dán văn bản, chương tiểu thuyết, báo cáo hoặc tải tệp ở trên...">${escHtml(this.readerText)}</textarea>

              <!-- Thanh phát & tải xuống đặt ngay dưới khung nhập văn bản để 1 chạm đọc liền -->
              <div id="mod55-reader-playback-bar" data-at-id="mod55-reader-playback-bar" class="rounded-xl border border-violet-500/35 bg-zinc-950/75 p-2.5 space-y-2">
                <div class="flex flex-wrap items-center justify-between gap-2">
                  <label class="flex items-center gap-2 text-xs text-emerald-200 font-semibold cursor-pointer">
                    <input type="checkbox" id="chk-mod55-strict-real-voice" ${this.prefs.strictRealVoiceOnly !== false ? 'checked' : ''} class="rounded accent-emerald-500" />
                    <span>🔒 Chỉ dùng Giọng Thật (Cấm tự nhảy sang giọng Google)</span>
                  </label>
                  <label class="flex items-center gap-2 text-xs text-zinc-300 cursor-pointer">
                    <input type="checkbox" id="chk-mod55-ai-director" ${this.prefs.useAiProsodyDirector ? 'checked' : ''} class="rounded accent-violet-500" />
                    <span>Phân tích ngữ khí AI bổ sung</span>
                  </label>
                </div>
                ${this.lastUsedEngineLabel ? `<div class="text-[11px] font-bold text-sky-300">🎛️ Động cơ vừa phát: ${escHtml(this.lastUsedEngineLabel)}</div>` : ''}

                <!-- Thanh nút phát & tải xuống (tách bạch Giọng Thật vs Đọc Tạm AI) -->
                <div class="flex flex-wrap items-center gap-2">
                  <button type="button" id="btn-mod55-preview-plan" data-at-id="mod55-analyze-prosody" class="px-3 py-2 min-h-[40px] rounded-xl bg-zinc-800 hover:bg-zinc-700 border border-zinc-600 text-zinc-100 text-xs font-bold cursor-pointer">🎬 Xem kịch bản ngữ khí</button>
                  <button type="button" id="btn-mod55-speak-now" data-at-id="mod55-speak-now" class="flex-1 sm:flex-initial px-4 py-2 min-h-[40px] rounded-xl bg-gradient-to-r from-violet-600 to-fuchsia-600 hover:from-violet-500 hover:to-fuchsia-500 text-white text-xs sm:text-sm font-bold cursor-pointer shadow-lg">🎙️ Đọc Bằng Giọng Của Bạn</button>
                  <button type="button" id="btn-mod55-speak-temp-ai" data-at-id="mod55-speak-temp-ai" class="px-3 py-2 min-h-[40px] rounded-xl bg-zinc-800 hover:bg-zinc-700 border border-amber-500/45 text-amber-200 text-xs font-bold cursor-pointer" title="Chỉ dùng khi muốn nghe tạm mà chưa bật Local/ElevenLabs">🔊 Đọc tạm AI</button>
                  <button type="button" id="btn-mod55-stop-reader" class="px-3 py-2 min-h-[40px] rounded-xl bg-rose-600/80 hover:bg-rose-500 text-white text-xs font-bold cursor-pointer">⏹️ Dừng</button>
                  ${hasWav ? `
                    <button type="button" id="btn-mod55-dl-wav" class="px-3 py-2 min-h-[40px] rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer">💾 Tải .WAV</button>
                    <button type="button" id="btn-mod55-dl-mp3" class="px-3 py-2 min-h-[40px] rounded-xl bg-teal-600 hover:bg-teal-500 text-white text-xs font-bold cursor-pointer">🎵 Tải .MP3</button>
                  ` : ''}
                </div>
                <div id="mod55-synth-status" class="text-xs font-semibold text-emerald-300 min-h-[18px]">${escHtml(this.statusMsg)}</div>
              </div>

              <!-- Tùy chọn ngôn ngữ, sắc thái, tốc độ, vùng miền khóa cứng & hơi thở -->
              <div class="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <div>
                  <label class="block text-[11px] font-bold text-zinc-400 mb-1">Ngôn ngữ phát âm (6 ngôn ngữ)</label>
                  <select id="mod55-reader-lang" class="w-full px-2.5 py-1.5 min-h-[36px] rounded-xl bg-zinc-950 border border-zinc-700 text-xs font-bold text-zinc-100">
                    ${langs.map((l) => `<option value="${escHtml(l.code)}" ${l.code === this.readerLang ? 'selected' : ''}>${l.flag} ${escHtml(l.label)}</option>`).join('')}
                  </select>
                </div>
                <div>
                  <label class="block text-[11px] font-bold text-zinc-400 mb-1">Sắc thái giọng đọc</label>
                  <select id="mod55-reader-preset" class="w-full px-2.5 py-1.5 min-h-[36px] rounded-xl bg-zinc-950 border border-zinc-700 text-xs font-bold text-zinc-100">
                    <option value="auto" ${this.readerModePreset === 'auto' ? 'selected' : ''}>✨ Tự động đạo diễn 9 ngữ khí (Khuyên dùng)</option>
                    ${presets.map(([k, v]) => `<option value="${escHtml(k)}" ${this.readerModePreset === k ? 'selected' : ''}>${escHtml(v.label)}</option>`).join('')}
                  </select>
                </div>
                <div>
                  <label class="block text-[11px] font-bold text-zinc-400 mb-1">Tốc độ đọc: <span id="mod55-speed-val" class="text-violet-300">${Number(this.prefs.speed).toFixed(2)}x</span></label>
                  <input type="range" id="mod55-speed-slider" min="0.8" max="1.35" step="0.05" value="${Number(this.prefs.speed)}" class="w-full accent-violet-500 mt-1.5" />
                </div>
              </div>

              <!-- Khóa cứng vùng miền + Hơi thở tự nhiên + Nút 1-chạm Tự tạo & Mở file .BAT Giọng Thật -->
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-2 p-2.5 rounded-xl bg-zinc-950/90 border border-violet-500/30">
                <div>
                  <label class="block text-[11px] font-bold text-violet-200 mb-1">🔒 Khóa vùng miền &amp; danh tính giọng</label>
                  <select id="mod55-locked-accent" data-at-id="mod55-locked-accent" class="w-full px-2.5 py-1.5 min-h-[34px] rounded-lg bg-zinc-900 border border-zinc-700 text-xs font-bold text-zinc-100">
                    <option value="north_hanoi" ${(this.prefs.lockedAccent || 'north_hanoi') === 'north_hanoi' ? 'selected' : ''}>🎙️ Miền Bắc (Hà Nội chuẩn · Khóa cố định)</option>
                    <option value="central_hue" ${this.prefs.lockedAccent === 'central_hue' ? 'selected' : ''}>🎙️ Miền Trung (Huế / Đà Nẵng)</option>
                    <option value="south_saigon" ${this.prefs.lockedAccent === 'south_saigon' ? 'selected' : ''}>🎙️ Miền Nam (Sài Gòn)</option>
                  </select>
                </div>
                <div>
                  <label class="block text-[11px] font-bold text-emerald-200 mb-1">🌬️ Hơi thở &amp; ngắt nghỉ tự nhiên: <span id="mod55-breath-val" class="text-emerald-300">${Math.round((Number(this.prefs.breathLevel) || 0.55) * 100)}%</span></label>
                  <input type="range" id="mod55-breath-slider" min="0" max="1" step="0.05" value="${Number.isFinite(Number(this.prefs.breathLevel)) ? Number(this.prefs.breathLevel) : 0.55}" class="w-full accent-emerald-500 mt-1.5" />
                </div>
              </div>

              <div class="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-xl border ${this.sidecarStatus?.ok ? 'border-emerald-500/45 bg-emerald-950/25' : this.batDetectedOnMachine ? 'border-sky-500/45 bg-sky-950/25' : 'border-amber-500/35 bg-amber-950/20'}">
                <div class="text-[11px] text-zinc-200 leading-snug flex-1 min-w-[200px]">
                  ${this.sidecarStatus?.ok
                    ? `<strong class="text-emerald-300">✅ Trạm Nhân Bản Giọng Thật 48kHz Đang Bật (0% Lỗi 429):</strong> ${escHtml((this.sidecarStatus.engines || ['VieNeu-TTS']).join(', '))}`
                    : this.batDetectedOnMachine
                      ? `<strong class="text-sky-200">⚡ Đã phát hiện file .BAT Trạm Giọng Thật trên máy!</strong> Bấm nút bên phải để mở thẳng Trạm 48kHz ngay trên giao diện (không cần lục thư mục).`
                      : `<strong class="text-amber-200">⚡ Muốn giống giọng thật 95%+ &amp; 0% lỗi 429 (VieNeu-TTS 48kHz)?</strong> Bấm nút bên phải để tự tạo &amp; mở Trạm Giọng Thật (.BAT).`}
                </div>
                <div class="flex flex-wrap items-center gap-1.5">
                  <button type="button" id="btn-mod55-oneclick-bat" data-at-id="mod55-oneclick-bat" class="px-3 py-1.5 min-h-[34px] rounded-lg ${this.sidecarStatus?.ok ? 'bg-emerald-500 hover:bg-emerald-400' : 'bg-amber-500 hover:bg-amber-400'} text-zinc-950 text-xs font-bold cursor-pointer whitespace-nowrap">
                    ${this.sidecarStatus?.ok ? '🔄 Kiểm tra lại Trạm Local' : this.batDetectedOnMachine ? '🚀 Mở Trạm Giọng Thật (1 Chạm)' : '🚀 Tự Tạo & Mở Trạm .BAT (1 Chạm)'}
                  </button>
                  ${!this.sidecarStatus?.ok && this.batDetectedOnMachine ? `<button type="button" id="btn-mod55-redownload-bat" class="px-2.5 py-1.5 min-h-[34px] rounded-lg bg-zinc-800 hover:bg-zinc-700 border border-zinc-600 text-zinc-200 text-[11px] font-bold cursor-pointer whitespace-nowrap" title="Tải lại bản .BAT v190 mới nhất">📥 Cập nhật .BAT</button>` : ''}
                </div>
              </div>

              <!-- v193: 🔬 TRÌNH PHÂN TÍCH GIỌNG NÓI KHOA HỌC 12 CHỈ SỐ & KHÓA GIỌNG CHUẨN TOÀN TRANG WEB -->
              ${(() => {
                const pass = profile?.acousticPassport || null;
                const fp = profile?.fingerprint || null;
                const tr = (s) => (typeof NS.i18n?.translateText === 'function' ? NS.i18n.translateText(String(s || '')) : String(s || ''));
                const cb = NS.giongDangCloudClone;
                const cCfg = profile?.cloudClone || null;
                const hasCloud = Boolean(cb?.isCloudCloneReady?.(cCfg));
                const hasLocal = Boolean(this.sidecarStatus?.ok);
                const canonicalLabel = hasCloud
                  ? `🏆 ${cb.PROVIDERS?.[cCfg.provider]?.shortLabel || cCfg.provider} (${String(cCfg.voiceId).slice(0, 10)}…)`
                  : hasLocal
                  ? tr(`🖥️ Trạm Local 48kHz (${(this.sidecarStatus.engines || ['VieNeu-TTS'])[0]})`)
                  : tr('⚠️ Chưa chốt nguồn Giọng Thật (hãy bật Local 48kHz hoặc chốt Cloud)');
                return `
                <div class="rounded-xl border border-cyan-500/45 bg-gradient-to-br from-cyan-950/30 via-zinc-950/90 to-violet-950/25 p-3 space-y-2.5" data-at-id="mod55-voice-analyzer-pro-card">
                  <div class="flex flex-wrap items-center justify-between gap-2">
                    <div class="space-y-0.5 min-w-0">
                      <div class="text-xs font-bold text-cyan-200">🔬 Trình Phân Tích Giọng Nói Khoa Học (12 Chỉ Số) &amp; Giọng Chuẩn Toàn Web</div>
                      <div class="text-[11px] text-zinc-300">Nguồn Giọng Chuẩn hiện tại: <strong class="${hasCloud || hasLocal ? 'text-emerald-300' : 'text-amber-300'}">${escHtml(canonicalLabel)}</strong></div>
                    </div>
                    <button type="button" id="btn-mod55-toggle-sitewide-canonical" data-at-id="mod55-toggle-sitewide-canonical" class="px-3 py-1.5 min-h-[34px] rounded-xl text-[11.5px] font-bold cursor-pointer whitespace-nowrap border ${this.prefs.useAsAppDefaultVoice ? 'bg-emerald-600 hover:bg-emerald-500 border-emerald-400 text-white shadow' : 'bg-zinc-800 hover:bg-zinc-700 border-zinc-600 text-zinc-200'}">
                      ${this.prefs.useAsAppDefaultVoice ? '🌐 Giọng Chuẩn Toàn Web: ĐANG BẬT' : '🌐 Bật làm Giọng Chuẩn Toàn Web'}
                    </button>
                  </div>

                  ${pass ? `
                    <div class="grid grid-cols-2 sm:grid-cols-4 gap-1.5 text-[10.5px]">
                      <div class="p-2 rounded-lg bg-zinc-900/90 border border-zinc-800"><div class="text-zinc-400">Cao độ F0 (YIN)</div><div class="font-bold text-emerald-300">${pass.medianF0Hz} Hz (${pass.f0MinHz}–${pass.f0MaxHz})</div></div>
                      <div class="p-2 rounded-lg bg-zinc-900/90 border border-zinc-800"><div class="text-zinc-400">Formants F1–F3</div><div class="font-bold text-sky-300">${pass.formantsHz?.f1 || 0} / ${pass.formantsHz?.f2 || 0} / ${pass.formantsHz?.f3 || 0} Hz</div></div>
                      <div class="p-2 rounded-lg bg-zinc-900/90 border border-zinc-800"><div class="text-zinc-400">Độ sạch HNR / SNR</div><div class="font-bold text-violet-300">${pass.hnrDb} dB · ${pass.avgSnrDb} dB</div></div>
                      <div class="p-2 rounded-lg bg-zinc-900/90 border border-zinc-800"><div class="text-zinc-400">Điểm Studio / LUFS</div><div class="font-bold ${pass.overallScore >= 75 ? 'text-emerald-300' : 'text-amber-300'}">${pass.overallScore}/100 · ${pass.avgLufs} LUFS</div></div>
                    </div>
                    <div class="text-[10.5px] text-zinc-300 leading-snug">
                      📌 <strong>${escHtml(tr('Chất giọng:'))}</strong> ${escHtml(tr(pass.registerLabelVi))} · Jitter <strong>${pass.jitterLocalPct}%</strong> · Shimmer <strong>${pass.shimmerLocalPct}%</strong> · ${escHtml(tr('Nhịp'))} <strong>${pass.speakingRateSps} ${escHtml(tr('âm tiết/s'))}</strong> · <span class="${pass.elevenLabsReady ? 'text-emerald-300' : 'text-amber-300'} font-bold">${escHtml(tr(pass.elevenLabsReadinessNote))}</span>
                    </div>
                  ` : `
                    <div class="text-[11px] text-zinc-300">
                      ${fp ? escHtml(tr(`Đã có ${fp.clipCount || this.clips.length} clip mẫu (F0 ~${fp.medianF0Hz} Hz). Bấm nút bên dưới để chạy Phân tích 12 chỉ số âm học & tạo Master WAV 44.1kHz -16 LUFS chuẩn ElevenLabs!`)) : 'Hãy nhập gói giọng .zip hoặc thu mẫu ở Tab 4 để chạy Trình Phân Tích Giọng Nói Khoa Học.'}
                    </div>
                  `}

                  <div class="flex flex-wrap items-center gap-1.5">
                    <button type="button" id="btn-mod55-run-deep-analysis" data-at-id="mod55-run-deep-analysis" class="px-3 py-1.5 min-h-[34px] rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-[11.5px] font-bold cursor-pointer">🔬 Phân tích 12 chỉ số âm học</button>
                    <button type="button" id="btn-mod55-export-master-elevenlabs" data-at-id="mod55-export-master-elevenlabs" class="px-3 py-1.5 min-h-[34px] rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-[11.5px] font-bold cursor-pointer">📥 Xuất Master WAV chuẩn ElevenLabs</button>
                    ${pass?.voiceDesignPrompt ? `<button type="button" id="btn-mod55-copy-voice-prompt" class="px-2.5 py-1.5 min-h-[34px] rounded-lg bg-zinc-800 hover:bg-zinc-700 border border-zinc-600 text-zinc-200 text-[11px] font-bold cursor-pointer">📋 Chép Voice Design Prompt</button>` : ''}
                    ${this.clips.length ? `<button type="button" id="btn-mod55-ab-play-orig" class="px-2.5 py-1.5 min-h-[34px] rounded-lg bg-emerald-600/25 hover:bg-emerald-600/40 border border-emerald-400/50 text-emerald-200 text-[11px] font-bold cursor-pointer">🎧 Nghe mẫu gốc (Đối chiếu A/B)</button>` : ''}
                  </div>
                </div>`;
              })()}

              <!-- v193: 🏆 Bảng Kết Nối Nhân Bản Giọng Thật Studio (ElevenLabs · Fish Audio · Cartesia · Gemini Voices) + Khóa Cấm nhảy giọng AI -->
              ${(() => {
                const tr = (s) => (typeof NS.i18n?.translateText === 'function' ? NS.i18n.translateText(String(s || '')) : String(s || ''));
                const cb = NS.giongDangCloudClone;
                const pId = this.prefs.cloudProvider || profile?.cloudClone?.provider || 'elevenlabs';
                const pMeta = cb?.PROVIDERS?.[pId] || { shortLabel: 'ElevenLabs', models: [], defaultModel: 'eleven_multilingual_v2', docsUrl: 'https://elevenlabs.io/app/settings/api-keys' };
                const curKey = cb?.getApiKey?.(pId) || '';
                const cCfg = profile?.cloudClone || { provider: pId, voiceId: '', modelId: pMeta.defaultModel, voiceSettings: cb?.DEFAULT_ELEVENLABS_SETTINGS || { stability: 0.48, similarity_boost: 0.85, style: 0.18, use_speaker_boost: true } };
                const activeVid = cCfg.provider === pId ? (cCfg.voiceId || '') : '';
                const activeModel = (cCfg.provider === pId && cCfg.modelId) ? cCfg.modelId : pMeta.defaultModel;
                const vs = cCfg.voiceSettings || { stability: 0.48, similarity_boost: 0.85, style: 0.18, use_speaker_boost: true };
                const cloudReady = Boolean(curKey && activeVid);
                return `
                <details class="rounded-xl border ${cloudReady ? 'border-emerald-500/50 bg-emerald-950/20' : 'border-fuchsia-500/40 bg-fuchsia-950/15'} p-2.5 space-y-2" ${cloudReady ? '' : 'open'}>
                  <summary class="cursor-pointer flex flex-wrap items-center justify-between gap-2 text-xs font-bold select-none">
                    <span class="${cloudReady ? 'text-emerald-300' : 'text-fuchsia-200'}">${escHtml(cloudReady ? tr(`🏆 Nhân Bản Giọng Thật Studio (ElevenLabs · Fish Audio · Cartesia · Gemini Voices) — Đã chốt ${pMeta.shortLabel} (${activeVid.slice(0, 10)}…)`) : tr('🏆 Nhân Bản Giọng Thật Studio (ElevenLabs · Fish Audio · Cartesia · Gemini Voices) — Không lo lỗi 429 & không nhảy giọng AI hệ thống'))}</span>
                    <span class="text-[10.5px] px-2 py-0.5 rounded-full bg-zinc-900 border border-zinc-700 text-zinc-300">${escHtml(cloudReady ? tr('✅ Sẵn sàng 95–98% giọng thật') : tr('⚙️ Thiết lập 1 lần'))}</span>
                  </summary>
                  <div class="pt-2 space-y-2 text-xs border-t border-zinc-800/80">
                    <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <div>
                        <label class="block text-[10.5px] font-bold text-zinc-400 mb-1">Động cơ phát ưu tiên</label>
                        <select id="mod55-engine-mode" data-at-id="mod55-engine-mode" class="w-full px-2.5 py-1.5 min-h-[34px] rounded-lg bg-zinc-950 border border-zinc-700 text-xs font-bold text-zinc-100">
                          <option value="auto" ${(this.prefs.voiceEngineMode || 'auto') === 'auto' ? 'selected' : ''}>✨ Tự động Giọng Thật (Cloud → Local 48kHz · Mobile tự mở 0-.BAT · Cấm Google)</option>
                          <option value="local_48khz" ${this.prefs.voiceEngineMode === 'local_48khz' ? 'selected' : ''}>🖥️ Chỉ dùng Trạm Local 48kHz (VieNeu-TTS + Hậu kỳ 12 chỉ số · Miễn phí 0đ)</option>
                          <option value="mobile_locked_acoustic" ${this.prefs.voiceEngineMode === 'mobile_locked_acoustic' ? 'selected' : ''}>📱 Chế độ Mobile / 0-.BAT (Khóa cứng 12 chỉ số + WSOLA · 0% rè · 0% Google)</option>
                          <option value="elevenlabs" ${this.prefs.voiceEngineMode === 'elevenlabs' ? 'selected' : ''}>🏆 Chỉ dùng ElevenLabs (Giọng thật Studio)</option>
                          <option value="fish_audio" ${this.prefs.voiceEngineMode === 'fish_audio' ? 'selected' : ''}>🐟 Chỉ dùng Fish Audio (Mạnh Tiếng Việt · Rẻ)</option>
                          <option value="cartesia" ${this.prefs.voiceEngineMode === 'cartesia' ? 'selected' : ''}>⚡ Chỉ dùng Cartesia Sonic (Siêu tốc &lt;90ms)</option>
                          <option value="gemini_voices" ${this.prefs.voiceEngineMode === 'gemini_voices' ? 'selected' : ''}>✨ Chỉ dùng Gemini Voices API (Voice Design / Replication)</option>
                          <option value="offline_wasm" ${this.prefs.voiceEngineMode === 'offline_wasm' ? 'selected' : ''}>⚠️ Chế độ tạm OSS Offline (Piper + Mô phỏng EQ · Không phải Clone thật)</option>
                        </select>
                      </div>
                      <div>
                        <label class="block text-[10.5px] font-bold text-zinc-400 mb-1">Nền tảng Cloud Clone đang cấu hình</label>
                        <select id="mod55-cloud-provider" class="w-full px-2.5 py-1.5 min-h-[34px] rounded-lg bg-zinc-950 border border-zinc-700 text-xs font-bold text-zinc-100">
                          <option value="elevenlabs" ${pId === 'elevenlabs' ? 'selected' : ''}>🏆 ElevenLabs (Multilingual v2 / v3 / Flash)</option>
                          <option value="fish_audio" ${pId === 'fish_audio' ? 'selected' : ''}>🐟 Fish Audio (OpenAudio s2.1-pro / s3-pro)</option>
                          <option value="cartesia" ${pId === 'cartesia' ? 'selected' : ''}>⚡ Cartesia Sonic (sonic-2 / sonic-3)</option>
                          <option value="gemini_voices" ${pId === 'gemini_voices' ? 'selected' : ''}>✨ Gemini Voices API (v1beta/voices · Design / Replication)</option>
                        </select>
                      </div>
                    </div>

                    <div class="grid grid-cols-1 sm:grid-cols-12 gap-2 items-end">
                      <div class="sm:col-span-5">
                        <label class="block text-[10.5px] font-bold text-zinc-400 mb-1">${escHtml(tr(`${pMeta.shortLabel} API Key (chỉ lưu máy bạn, không xuất vào .zip)`))} · <a href="${escHtml(pMeta.docsUrl)}" target="_blank" rel="noopener noreferrer" class="text-sky-400 underline">${escHtml(tr('Lấy Key'))}</a></label>
                        <input id="mod55-cloud-apikey" type="password" value="${escHtml(curKey)}" placeholder="${escHtml(tr(`Dán API Key ${pMeta.shortLabel}...`))}" class="w-full px-2.5 py-1.5 min-h-[34px] rounded-lg bg-zinc-950 border border-zinc-700 text-xs text-zinc-100" />
                      </div>
                      <div class="sm:col-span-4">
                        <label class="block text-[10.5px] font-bold text-zinc-400 mb-1">Voice ID / Reference ID đã chốt cố định</label>
                        <input id="mod55-cloud-voiceid" type="text" value="${escHtml(activeVid)}" placeholder="Tự điền khi phân tích hoặc dán ID..." class="w-full px-2.5 py-1.5 min-h-[34px] rounded-lg bg-zinc-950 border border-zinc-700 text-xs font-mono text-emerald-200" />
                      </div>
                      <div class="sm:col-span-3">
                        <label class="block text-[10.5px] font-bold text-zinc-400 mb-1">Model đọc</label>
                        <select id="mod55-cloud-model" class="w-full px-2 py-1.5 min-h-[34px] rounded-lg bg-zinc-950 border border-zinc-700 text-[11px] font-bold text-zinc-100">
                          ${(pMeta.models || []).map((m) => `<option value="${escHtml(m.id)}" ${m.id === activeModel ? 'selected' : ''}>${escHtml(m.label)}</option>`).join('')}
                        </select>
                      </div>
                    </div>

                    <div class="flex flex-wrap items-center gap-1.5">
                      <button type="button" id="btn-mod55-cloud-clone-now" data-at-id="mod55-cloud-clone-now" class="px-3 py-1.5 min-h-[34px] rounded-lg bg-fuchsia-600 hover:bg-fuchsia-500 text-white text-[11.5px] font-bold cursor-pointer">${this.cloudCloneBusy ? '⏳ Đang phân tích giọng...' : `✨ Gửi ${this.clips.length} clip phân tích & chốt Voice ID (1 chạm)`}</button>
                      <button type="button" id="btn-mod55-cloud-list-voices" class="px-3 py-1.5 min-h-[34px] rounded-lg bg-zinc-800 hover:bg-zinc-700 border border-zinc-600 text-zinc-100 text-[11.5px] font-bold cursor-pointer">📋 Lấy danh sách giọng có sẵn</button>
                      <button type="button" id="btn-mod55-cloud-save-cfg" class="px-3 py-1.5 min-h-[34px] rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11.5px] font-bold cursor-pointer">💾 Lưu chốt thông số</button>
                      <button type="button" id="btn-mod55-predownload-offline-wasm" data-at-id="mod55-predownload-offline-wasm" class="px-3 py-1.5 min-h-[34px] rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-[11.5px] font-bold cursor-pointer">📥 Tải mô hình OSS Tiếng Việt Offline (0 API Key)</button>
                    </div>

                    ${this.cloudVoicesList.length ? `
                      <div class="flex flex-wrap items-center gap-1.5 pt-1">
                        <span class="text-[10.5px] text-zinc-400 font-bold">Chọn nhanh giọng trên tài khoản (${this.cloudVoicesList.length}):</span>
                        <select id="mod55-cloud-voice-picker" class="flex-1 min-w-[200px] px-2.5 py-1.5 rounded-lg bg-zinc-950 border border-emerald-500/45 text-xs text-emerald-200 font-bold">
                          <option value="">-- Chọn 1 giọng để chốt vào hồ sơ --</option>
                          ${this.cloudVoicesList.map((v) => `<option value="${escHtml(v.voiceId)}" ${v.voiceId === activeVid ? 'selected' : ''}>${v.isCloned ? '⭐ [Clone] ' : ''}${escHtml(v.name)} (${escHtml(v.voiceId.slice(0, 8))}…)</option>`).join('')}
                        </select>
                      </div>
                    ` : ''}

                    ${pId === 'elevenlabs' ? `
                      <div class="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1 p-2 rounded-lg bg-zinc-950/75 border border-zinc-800">
                        <div>
                          <label class="block text-[10px] font-bold text-zinc-400">Stability (Độ ổn định): <span id="mod55-el-stab-v" class="text-violet-300">${Math.round((vs.stability ?? 0.48) * 100)}%</span></label>
                          <input type="range" id="mod55-el-stab" min="0.1" max="0.95" step="0.05" value="${vs.stability ?? 0.48}" class="w-full accent-violet-500" />
                        </div>
                        <div>
                          <label class="block text-[10px] font-bold text-zinc-400">Similarity Boost (Độ giống giọng thật): <span id="mod55-el-sim-v" class="text-emerald-300">${Math.round((vs.similarity_boost ?? 0.85) * 100)}%</span></label>
                          <input type="range" id="mod55-el-sim" min="0.3" max="1.0" step="0.05" value="${vs.similarity_boost ?? 0.85}" class="w-full accent-emerald-500" />
                        </div>
                        <div>
                          <label class="block text-[10px] font-bold text-zinc-400">Style (Độ trầm bổng ngữ khí): <span id="mod55-el-style-v" class="text-amber-300">${Math.round((vs.style ?? 0.18) * 100)}%</span></label>
                          <input type="range" id="mod55-el-style" min="0" max="0.85" step="0.05" value="${vs.style ?? 0.18}" class="w-full accent-amber-500" />
                        </div>
                      </div>
                    ` : ''}
                  </div>
                </details>`;
              })()}
            </div>
          </div>

          <!-- Cột Phải: Kịch bản Ngữ Khí & Theo Dõi Từng Câu Đang Đọc -->
          <div class="lg:col-span-5">
            <div class="rounded-2xl border border-zinc-800 bg-zinc-900/90 p-3.5 space-y-2.5 h-full">
              <div class="flex items-center justify-between gap-2">
                <h3 class="text-xs sm:text-sm font-bold text-amber-200">🎬 Kịch Bản Ngữ Khí &amp; Nhịp Thở</h3>
                <span id="mod55-plan-count" class="text-[11px] text-zinc-400">${this.lastPlan.length} cụm hơi thở</span>
              </div>
              <div id="mod55-plan-list" class="space-y-2 max-h-[430px] overflow-y-auto pr-1">
                ${this.lastPlan.length
                  ? this.lastPlan.map((it) => `
                    <div class="p-2.5 rounded-xl border ${it.index === this.activeSentenceIdx ? 'border-emerald-400 bg-emerald-950/40' : 'border-zinc-800 bg-zinc-950/75'} space-y-1">
                      <div class="flex flex-wrap items-center justify-between gap-1 text-[10.5px]">
                        <span class="px-2 py-0.5 rounded-full bg-violet-500/20 text-violet-200 font-bold">#${it.index + 1} · ${escHtml(it.emotionLabel)}</span>
                        <span class="text-zinc-400">Nhịp ${it.speedRatio}x · Nghỉ ${it.pauseAfterMs}ms</span>
                      </div>
                      <p class="text-xs text-zinc-100 leading-relaxed">${escHtml(it.text)}</p>
                    </div>
                  `).join('')
                  : '<div class="p-6 text-center rounded-xl border border-dashed border-zinc-800 text-xs text-zinc-400">Bấm "🎬 Xem kịch bản ngữ khí" hoặc "▶️ Đọc Ngay" để hệ thống phân tích cụm hơi thở, điểm nhấn và chống lặp điệu cuối câu!</div>'}
              </div>
            </div>
          </div>
        </div>
      `;

      // Bind events Tab 2 (Reader)
      body.querySelector('#mod55-reader-textarea')?.addEventListener('input', (ev) => {
        this.readerText = ev.target.value;
      });
      body.querySelector('#mod55-reader-lang')?.addEventListener('change', (ev) => {
        this.readerLang = ev.target.value;
      });
      body.querySelector('#mod55-reader-preset')?.addEventListener('change', (ev) => {
        this.readerModePreset = ev.target.value;
      });
      body.querySelector('#mod55-speed-slider')?.addEventListener('input', (ev) => {
        const v = Number(ev.target.value) || 1.0;
        this.savePrefs({ speed: v });
        const lbl = body.querySelector('#mod55-speed-val');
        if (lbl) lbl.textContent = `${v.toFixed(2)}x`;
      });
      body.querySelector('#mod55-locked-accent')?.addEventListener('change', (ev) => {
        const acc = String(ev.target.value || 'north_hanoi');
        this.savePrefs({ lockedAccent: acc });
        const prof = this.getActiveProfile();
        if (prof) {
          prof.lockedAccent = acc;
          NS.giongDangAudio?.vault?.saveProfile?.(prof).catch(() => {});
        }
        NS.giongDangBrowserTransfer?.clearGuideCache?.();
        this.toast('✅ Đã khóa cứng vùng miền giọng đọc!', 'success');
      });
      body.querySelector('#mod55-breath-slider')?.addEventListener('input', (ev) => {
        const b = Math.max(0, Math.min(1, Number(ev.target.value)));
        this.savePrefs({ breathLevel: b });
        const lbl = body.querySelector('#mod55-breath-val');
        if (lbl) lbl.textContent = `${Math.round(b * 100)}%`;
      });
      body.querySelector('#btn-mod55-oneclick-bat')?.addEventListener('click', () => {
        this.launchOrGenerateLocalBat(false);
      });
      body.querySelector('#btn-mod55-redownload-bat')?.addEventListener('click', () => {
        this.downloadFixedBatFileNow();
      });
      if (!this._batAutoScannedThisOpen) {
        this._batAutoScannedThisOpen = true;
        this.scanLocalBatAndSidecarStatus().catch(() => {});
      }
      body.querySelector('#chk-mod55-ai-director')?.addEventListener('change', (ev) => {
        this.savePrefs({ useAiProsodyDirector: Boolean(ev.target.checked) });
      });
      body.querySelector('#chk-mod55-strict-real-voice')?.addEventListener('change', (ev) => {
        this.savePrefs({ strictRealVoiceOnly: Boolean(ev.target.checked) });
      });

      // v193: Bind Trình Phân Tích Giọng Nói Khoa Học 12 Chỉ Số + Xuất Master WAV ElevenLabs + Khóa Toàn Web
      body.querySelector('#btn-mod55-toggle-sitewide-canonical')?.addEventListener('click', () => {
        const nextVal = !this.prefs.useAsAppDefaultVoice;
        this.savePrefs({ useAsAppDefaultVoice: nextVal });
        this.toast(
          nextVal
            ? '🌐 Đã khóa Giọng Đăng làm Giọng Chuẩn cho TOÀN BỘ trang web (Tab 1, Đầu Tư, Tin Tức, Trợ lý Bi, Ngoại Ngữ, Dịch)!'
            : 'ℹ️ Đã tắt chế độ Giọng Chuẩn toàn trang web.',
          nextVal ? 'success' : 'info',
          4600
        );
        this.renderActiveTab();
      });
      body.querySelector('#btn-mod55-run-deep-analysis')?.addEventListener('click', async () => {
        if (!this.clips.length) {
          this.toast('⚠️ Chưa có clip giọng mẫu nào để phân tích. Hãy nhập gói .zip hoặc thu mẫu trước!', 'warning', 4000);
          return;
        }
        if (!NS.giongDangVoiceAnalyzerPro?.buildAcousticPassportFromClips) {
          this.toast('⚠️ Chưa nạp lõi Phân Tích Giọng Nói Khoa Học.', 'error');
          return;
        }
        this.toast('🔬 Đang phân tích 12 chỉ số âm học (YIN F0, LPC Formants F1–F4, Jitter, Shimmer, HNR, LUFS)...', 'info', 2800);
        const prof = this.getActiveProfile();
        const passport = await NS.giongDangVoiceAnalyzerPro.buildAcousticPassportFromClips(this.clips, {
          lockedAccent: this.prefs.lockedAccent || prof?.lockedAccent || 'north_hanoi',
        });
        if (!passport) {
          this.toast('⚠️ Không phân tích được âm thanh từ các clip hiện có.', 'warning');
          return;
        }
        if (prof) {
          prof.acousticPassport = passport;
          prof.bestReferenceClipId = passport.bestReferenceClipId || prof.bestReferenceClipId || '';
          await NS.giongDangAudio?.vault?.saveProfile?.(prof).catch(() => {});
          this.profiles = await NS.giongDangAudio?.vault?.listProfiles?.().catch(() => this.profiles);
        }
        this.toast(`✅ Đã hoàn tất Hộ Chiếu Âm Học (${passport.overallScore}/100 · F0 ${passport.medianF0Hz} Hz · HNR ${passport.hnrDb} dB)!`, 'success', 4800);
        this.renderActiveTab();
      });
      body.querySelector('#btn-mod55-export-master-elevenlabs')?.addEventListener('click', async () => {
        if (!this.clips.length) {
          this.toast('⚠️ Chưa có clip mẫu nào để đóng gói Master WAV.', 'warning');
          return;
        }
        if (!NS.giongDangVoiceAnalyzerPro?.buildMasterReferencePack) return;
        this.toast('🎚️ Đang lọc Highpass 75Hz, chuẩn hóa -16 LUFS & ghép Master WAV 44.1kHz chuẩn ElevenLabs...', 'info', 3000);
        const prof = this.getActiveProfile();
        const pack = await NS.giongDangVoiceAnalyzerPro.buildMasterReferencePack(this.clips, {
          passport: prof?.acousticPassport || null,
          lockedAccent: this.prefs.lockedAccent || prof?.lockedAccent || 'north_hanoi',
        });
        if (!pack?.ok || !pack.masterElevenLabsWavBlob) {
          this.toast(`⚠️ ${pack?.reason || 'Không xuất được Master WAV.'}`, 'warning');
          return;
        }
        if (prof && pack.passport) {
          prof.acousticPassport = pack.passport;
          await NS.giongDangAudio?.vault?.saveProfile?.(prof).catch(() => {});
        }
        const url = URL.createObjectURL(pack.masterElevenLabsWavBlob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `Master_ElevenLabs_IVC_${pack.masterDurationSec}s_44k1.wav`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 3000);
        this.toast(`✅ Đã tải Master WAV (${pack.masterDurationSec}s · 44.1kHz · -16 LUFS · ${pack.includedAnchors.length} clip sạch nhất)! Bạn có thể tải thẳng lên elevenlabs.io rồi dán voice_id vào ô bên dưới.`, 'success', 7000);
        this.renderActiveTab();
      });
      body.querySelector('#btn-mod55-copy-voice-prompt')?.addEventListener('click', () => {
        const promptTxt = this.getActiveProfile()?.acousticPassport?.voiceDesignPrompt || '';
        if (!promptTxt) return;
        try {
          global.navigator?.clipboard?.writeText?.(promptTxt);
          this.toast('📋 Đã chép Voice Design Prompt (chuẩn ElevenLabs & Gemini Voice Design)!', 'success', 3800);
        } catch (_eCp) {}
      });
      body.querySelector('#btn-mod55-ab-play-orig')?.addEventListener('click', () => {
        const bestId = this.getActiveProfile()?.bestReferenceClipId || 'neutral_warm';
        const c = this.clips.find((x) => x.anchorId === bestId && x.wavBlob) || this.clips.find((x) => x.wavBlob);
        if (c?.wavBlob) {
          this.playPreviewBlob(c.wavBlob);
          this.toast(`🎧 Đang phát mẫu giọng gốc (${c.anchorId}) để bạn đối chiếu A/B!`, 'info', 2800);
        }
      });

      // v191: Bind sự kiện bảng Cloud True Voice Cloning (ElevenLabs / Fish Audio / Cartesia / Gemini Voices)
      body.querySelector('#mod55-engine-mode')?.addEventListener('change', (ev) => {
        this.savePrefs({ voiceEngineMode: String(ev.target.value || 'auto') });
        this.toast('✅ Đã cập nhật động cơ phát giọng ưu tiên!', 'success', 2200);
      });
      body.querySelector('#mod55-cloud-provider')?.addEventListener('change', (ev) => {
        this.savePrefs({ cloudProvider: String(ev.target.value || 'elevenlabs') });
        this.cloudVoicesList = [];
        this.renderActiveTab();
      });
      const persistCloudPanelSettings = async (showToastMsg = false) => {
        const cb = NS.giongDangCloudClone;
        if (!cb) return;
        const pId = body.querySelector('#mod55-cloud-provider')?.value || this.prefs.cloudProvider || 'elevenlabs';
        const apiKey = String(body.querySelector('#mod55-cloud-apikey')?.value || '').trim();
        const voiceId = String(body.querySelector('#mod55-cloud-voiceid')?.value || '').trim();
        const modelId = String(body.querySelector('#mod55-cloud-model')?.value || cb.PROVIDERS?.[pId]?.defaultModel || '');
        if (apiKey) cb.saveKey(pId, apiKey);
        const prof = this.getActiveProfile();
        if (prof) {
          const prevVs = prof.cloudClone?.voiceSettings || cb.DEFAULT_ELEVENLABS_SETTINGS;
          const stab = Number(body.querySelector('#mod55-el-stab')?.value ?? prevVs.stability ?? 0.48);
          const sim = Number(body.querySelector('#mod55-el-sim')?.value ?? prevVs.similarity_boost ?? 0.85);
          const style = Number(body.querySelector('#mod55-el-style')?.value ?? prevVs.style ?? 0.18);
          prof.cloudClone = cb.sanitizeConfigForExport({
            provider: pId,
            voiceId,
            voiceName: prof.name || 'Giọng của bạn',
            modelId,
            seed: prof.lockedVoiceSeed || 104729,
            voiceSettings: { stability: stab, similarity_boost: sim, style, use_speaker_boost: true },
          });
          await NS.giongDangAudio?.vault?.saveProfile?.(prof).catch(() => {});
        }
        if (showToastMsg) {
          this.toast('✅ Đã chốt cố định Voice ID & thông số giọng (API Key chỉ lưu bảo mật trên máy bạn)!', 'success', 3600);
          this.renderActiveTab();
        }
      };
      body.querySelector('#btn-mod55-cloud-save-cfg')?.addEventListener('click', () => persistCloudPanelSettings(true));
      body.querySelector('#btn-mod55-predownload-offline-wasm')?.addEventListener('click', async () => {
        const btn = body.querySelector('#btn-mod55-predownload-offline-wasm');
        if (!NS.giongDangOfflineWasm?.predownloadOfflineModel) return;
        if (btn) {
          btn.disabled = true;
          btn.textContent = '⏳ Đang tải mô hình OSS Tiếng Việt Offline...';
        }
        try {
          const res = await NS.giongDangOfflineWasm.predownloadOfflineModel(this.readerLang || 'vi', (p) => {
            if (btn) btn.textContent = `📥 Đang tải OSS Offline (${p.pct || 0}%)...`;
            const el = document.getElementById('mod55-synth-status');
            if (el) el.textContent = p.label || '';
          });
          if (res.ok) {
            this.savePrefs({ voiceEngineMode: 'offline_wasm' });
            this.toast(`✅ Đã tải xong mô hình OSS Tiếng Việt Offline (${res.voiceId})! Từ giờ đọc bài dài 0 API Key, 0 .BAT!`, 'success', 5500);
          } else {
            this.toast(`⚠️ ${res.reason}`, 'warning', 4800);
          }
        } finally {
          this.renderActiveTab();
        }
      });
      body.querySelector('#mod55-el-stab')?.addEventListener('input', (ev) => {
        const el = body.querySelector('#mod55-el-stab-v');
        if (el) el.textContent = `${Math.round(Number(ev.target.value) * 100)}%`;
      });
      body.querySelector('#mod55-el-sim')?.addEventListener('input', (ev) => {
        const el = body.querySelector('#mod55-el-sim-v');
        if (el) el.textContent = `${Math.round(Number(ev.target.value) * 100)}%`;
      });
      body.querySelector('#mod55-el-style')?.addEventListener('input', (ev) => {
        const el = body.querySelector('#mod55-el-style-v');
        if (el) el.textContent = `${Math.round(Number(ev.target.value) * 100)}%`;
      });
      body.querySelector('#btn-mod55-cloud-list-voices')?.addEventListener('click', async () => {
        await persistCloudPanelSettings(false);
        const cb = NS.giongDangCloudClone;
        const pId = body.querySelector('#mod55-cloud-provider')?.value || 'elevenlabs';
        const apiKey = String(body.querySelector('#mod55-cloud-apikey')?.value || '').trim();
        this.toast(`⏳ Đang tải danh sách giọng trên ${cb?.PROVIDERS?.[pId]?.shortLabel || pId}...`, 'info', 2400);
        const res = await cb.listVoices(pId, { apiKey, sidecarUrl: this.prefs.sidecarUrl });
        if (!res.ok) {
          this.toast(`⚠️ ${res.reason}`, 'warning', 5200);
          return;
        }
        this.cloudVoicesList = res.voices || [];
        this.toast(`✅ Đã nạp ${this.cloudVoicesList.length} giọng! Hãy chọn 1 giọng trong danh sách bên dưới.`, 'success', 3600);
        this.renderActiveTab();
      });
      body.querySelector('#mod55-cloud-voice-picker')?.addEventListener('change', async (ev) => {
        const vid = String(ev.target.value || '').trim();
        if (!vid) return;
        const inp = body.querySelector('#mod55-cloud-voiceid');
        if (inp) inp.value = vid;
        await persistCloudPanelSettings(true);
      });
      body.querySelector('#btn-mod55-cloud-clone-now')?.addEventListener('click', async () => {
        if (this.cloudCloneBusy) return;
        await persistCloudPanelSettings(false);
        const cb = NS.giongDangCloudClone;
        const pId = body.querySelector('#mod55-cloud-provider')?.value || 'elevenlabs';
        const apiKey = String(body.querySelector('#mod55-cloud-apikey')?.value || '').trim();
        const prof = this.getActiveProfile();
        if (!this.clips.length) {
          this.toast('⚠️ Chưa có clip mẫu nào. Hãy nhập gói .zip hoặc thu mẫu ở Tab 4 trước!', 'warning', 4200);
          return;
        }
        this.cloudCloneBusy = true;
        this.renderActiveTab();
        try {
          const res = await cb.cloneVoice(pId, {
            apiKey,
            name: prof?.name || 'Giong Dang',
            clips: this.clips,
            lang: this.readerLang,
            passport: prof?.acousticPassport || null,
            lockedAccent: this.prefs.lockedAccent || prof?.lockedAccent || 'north_hanoi',
            modelId: body.querySelector('#mod55-cloud-model')?.value || cb.PROVIDERS?.[pId]?.defaultModel,
            sidecarUrl: this.prefs.sidecarUrl,
          });
          if (!res.ok) {
            this.toast(`⚠️ ${res.reason}`, 'warning', 6200);
            return;
          }
          if (prof) {
            prof.cloudClone = cb.sanitizeConfigForExport({
              provider: pId,
              voiceId: res.voiceId,
              voiceName: res.name || prof.name,
              modelId: body.querySelector('#mod55-cloud-model')?.value || cb.PROVIDERS?.[pId]?.defaultModel,
              seed: prof.lockedVoiceSeed || 104729,
              voiceSettings: res.recommendedSettings || prof.cloudClone?.voiceSettings || cb.DEFAULT_ELEVENLABS_SETTINGS,
            });
            await NS.giongDangAudio?.vault?.saveProfile?.(prof).catch(() => {});
            this.profiles = await NS.giongDangAudio?.vault?.listProfiles?.().catch(() => this.profiles);
          }
          this.toast(`🎉 Đã phân tích & chốt cố định Voice ID (${res.voiceId}) trên ${cb.PROVIDERS?.[pId]?.shortLabel}! Bấm Đọc Bằng Giọng Của Bạn ngay!`, 'success', 5500);
        } finally {
          this.cloudCloneBusy = false;
          this.renderActiveTab();
        }
      });

      body.querySelector('#mod55-doc-file-input')?.addEventListener('change', async (ev) => {
        const file = ev.target.files?.[0];
        if (!file) return;
        await this.importDocumentFileIntoReader(file);
      });
      body.querySelector('#btn-mod55-pull-chapter')?.addEventListener('click', () => {
        const chap = NS.chapterManager?.getActiveChapter?.();
        const txt = String(document.getElementById('textarea-chapter-content')?.value || chap?.content || '').trim();
        if (!txt) {
          this.toast('⚠️ Chương hiện tại ở Tab 1 đang trống.', 'warning');
          return;
        }
        this.readerText = txt;
        this.toast(`✅ Đã nạp chương "${chap?.title || 'Tab 1'}" (${txt.length} ký tự)!`, 'success');
        this.renderActiveTab();
      });
      body.querySelector('#btn-mod55-pull-invest')?.addEventListener('click', () => {
        const txt = this.extractTextFromModule('invest');
        if (!txt) {
          this.toast('ℹ️ Hãy mở Đầu Tư Hôm Nay (Mod 49) tạo báo cáo trước, hoặc dán nội dung vào ô.', 'info');
          return;
        }
        this.readerText = txt;
        this.toast('✅ Đã nạp báo cáo Đầu Tư Hôm Nay vào Giọng Đăng!', 'success');
        this.renderActiveTab();
      });
      body.querySelector('#btn-mod55-pull-news')?.addEventListener('click', () => {
        const txt = this.extractTextFromModule('news');
        if (!txt) {
          this.toast('ℹ️ Hãy mở Tin Tức Hôm Nay (Mod 50) tải tin trước, hoặc dán nội dung vào ô.', 'info');
          return;
        }
        this.readerText = txt;
        this.toast('✅ Đã nạp bản tin Tin Tức Hôm Nay vào Giọng Đăng!', 'success');
        this.renderActiveTab();
      });

      body.querySelector('#btn-mod55-preview-plan')?.addEventListener('click', async () => {
        this.statusMsg = '🎬 Đang phân tích cụm hơi thở & phân bổ 9 ngữ khí...';
        this.renderActiveTab();
        this.lastPlan = await NS.giongDangDirector.buildProsodyPlan(this.readerText, {
          lang: this.readerLang,
          modePreset: this.readerModePreset,
          useAiDirector: this.prefs.useAiProsodyDirector,
        });
        this.statusMsg = `✅ Đã phân cảnh xong ${this.lastPlan.length} cụm hơi thở đa ngữ khí!`;
        this.renderActiveTab();
      });

      body.querySelector('#btn-mod55-speak-now')?.addEventListener('click', () => this.runReaderPlayback(false));
      body.querySelector('#btn-mod55-speak-temp-ai')?.addEventListener('click', () => this.runReaderPlayback(true));
      body.querySelector('#btn-mod55-stop-reader')?.addEventListener('click', () => {
        this.stopAllAudio();
        this.statusMsg = '⏹️ Đã dừng đọc.';
        const el = document.getElementById('mod55-synth-status');
        if (el) el.textContent = this.statusMsg;
      });
      body.querySelector('#btn-mod55-dl-wav')?.addEventListener('click', () => this.downloadRenderedAudio('wav'));
      body.querySelector('#btn-mod55-dl-mp3')?.addEventListener('click', () => this.downloadRenderedAudio('mp3'));
    }

    // ------------------------------------------------------------------------
    // QUY TRÌNH "✨ LƯU VÀ TẠO GIỌNG THẬT" + XUẤT / NHẬP GÓI .GIONGDANG.ZIP
    // ------------------------------------------------------------------------
    async saveAndCreateRealVoiceNow() {
      const profile = this.getActiveProfile();
      if (!profile) return;
      if (!this.clips.length) {
        return this.toast('⚠️ Bạn chưa thu mẫu âm thanh nào. Hãy thu ít nhất 3–9 ngữ khí trước!', 'warning');
      }

      const statusEl = document.getElementById('mod55-train-status-line');
      if (statusEl) {
        statusEl.textContent = '⏳ Bước 1/3: Đang phân tích trọn gói 9 clip + 12 chỉ số âm học & chốt cứng thông số giọng...';
      }
      this.toast('⏳ Đang phân tích trọn gói 9 clip + 12 chỉ số âm học & tạo hồ sơ giọng cố định...', 'info', 3400);

      // 1. LUÔN phân tích TRỌN GÓI 100% (Fingerprint + 10-Band EQ + 12 chỉ số YIN/LPC/LUFS + Chốt Calibration cố định)
      // TRƯỚC KHI lưu & xuất file .giongdang.zip — chạy mượt trên cả Mobile & PC!
      await this.ensureCompleteVoiceAnalysisLocked(profile, this.clips);
      await NS.giongDangAudio.vault.saveProfile(profile);
      this.profiles = await NS.giongDangAudio.vault.listProfiles();
      const freshProfile = this.getActiveProfile() || profile;
      freshProfile.timbreProfile = profile.timbreProfile;
      freshProfile.acousticPassport = profile.acousticPassport;
      freshProfile.lockedCalibration = profile.lockedCalibration;
      freshProfile.lockedGeminiVoice = profile.lockedGeminiVoice;
      freshProfile.lockedVoiceSeed = profile.lockedVoiceSeed;

      // 2. Nếu có bật thêm máy chủ Local 48kHz (.bat) → đồng bộ thêm OpenVoice v2 Neural Embedding 95%+
      const trainRes = await NS.giongDangDirector.synth.trainUserVoiceOnSidecar(
        this.prefs.sidecarUrl,
        freshProfile.id,
        this.activeRecordLang,
        this.clips,
        freshProfile.speakerEmbeddingB64 || ''
      );

      freshProfile.trained = true;
      freshProfile.trainedAt = Date.now();
      if (trainRes.ok) {
        freshProfile.trainedEngine = trainRes.engine || 'openvoice_v2_clone';
        freshProfile.speakerEmbeddingB64 = trainRes.embeddingB64 || freshProfile.speakerEmbeddingB64 || '';
      } else {
        freshProfile.trainedEngine = 'locked_12metric_voice_pack';
      }

      // 3. Tự động lưu bản sao vào thư mục ổ cứng `08_Ho_So_Giong_Dang/` & cập nhật AutoSave toàn cục
      let diskFileName = '';
      try {
        if (NS.giongDangVoicePack?.saveVoicePackToWorkspaceFolder) {
          const diskRes = await NS.giongDangVoicePack.saveVoicePackToWorkspaceFolder(freshProfile, this.clips);
          if (diskRes?.savedToDisk) diskFileName = diskRes.fileName;
        }
      } catch (_eDisk) {}
      freshProfile.voicePackFileName = diskFileName || freshProfile.voicePackFileName || '';

      await NS.giongDangAudio.vault.saveProfile(freshProfile);
      this.profiles = await NS.giongDangAudio.vault.listProfiles();
      try {
        NS.sessionVault?.captureLiveStateSync?.();
        NS.sessionVault?.overwriteWorkspaceStateJson?.(true);
      } catch (_eAuto) {}

      // 4. Tự động kích hoạt tải gói .zip về máy (cho người dùng chọn nơi lưu nếu trình duyệt hỗ trợ showSaveFilePicker!)
      await this.exportCurrentVoicePackZip();
      this.toast(
        `🎉 Đã tạo giọng của bạn ("${freshProfile.name}") & tải sẵn gói .zip! Bạn có thể qua Tab 2 hoặc Tab 3 nghe thử ngay mà không cần bật .bat.`,
        'success',
        5500
      );
      this.renderActiveTab();
    }

    async exportCurrentVoicePackZip() {
      const profile = this.getActiveProfile();
      if (!profile || !this.clips.length) {
        return this.toast('⚠️ Chưa có mẫu giọng nào để đóng gói tải về.', 'warning');
      }
      if (!NS.giongDangVoicePack?.buildVoicePackZipBlob) {
        return this.toast('⚠️ Thiếu bộ đóng gói .zip.', 'error');
      }
      try {
        // v194: Đảm bảo 100% file .zip xuất ra LUÔN đã phân tích đủ 9 clip + 12 chỉ số âm học + chốt thông số cố định!
        if (!profile.acousticPassport || !profile.lockedCalibration || !profile.timbreProfile) {
          this.toast('🔬 Đang hoàn tất phân tích 12 chỉ số âm học trước khi xuất gói giọng...', 'info', 2600);
          await this.ensureCompleteVoiceAnalysisLocked(profile, this.clips);
          await NS.giongDangAudio?.vault?.saveProfile?.(profile).catch(() => {});
        }
        const { blob, fileName } = await NS.giongDangVoicePack.buildVoicePackZipBlob(profile, this.clips);
        // Ưu tiên hộp thoại chọn thư mục lưu tệp nếu trình duyệt hỗ trợ File System Access API
        if (typeof global.showSaveFilePicker === 'function') {
          try {
            const handle = await global.showSaveFilePicker({
              suggestedName: fileName,
              types: [{ description: 'Gói Giọng Đăng (.zip)', accept: { 'application/zip': ['.zip'] } }],
            });
            const writable = await handle.createWritable();
            await writable.write(blob);
            await writable.close();
            this.toast(`📦 Đã lưu gói giọng "${fileName}" vào vị trí bạn chọn!`, 'success', 4200);
            return;
          } catch (pickerErr) {
            if (pickerErr?.name === 'AbortError') return;
          }
        }
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = fileName;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 2500);
        this.toast(`📦 Đã tải về gói giọng "${fileName}"!`, 'success', 4000);
      } catch (err) {
        this.toast(`❌ Lỗi xuất gói giọng: ${err?.message || err}`, 'error');
      }
    }

    async importVoicePackZipFromUser(file) {
      if (!NS.giongDangVoicePack?.parseVoicePackZipFile) return;
      try {
        this.toast('⏳ Đang giải nén & khôi phục gói giọng thật...', 'info', 2500);
        const parsed = await NS.giongDangVoicePack.parseVoicePackZipFile(file);
        const savedProf = await NS.giongDangAudio.vault.saveProfile(parsed.profile);
        for (const c of parsed.clips) {
          await NS.giongDangAudio.vault.saveEmotionClip({
            profileId: savedProf.id,
            lang: c.lang || 'vi',
            anchorId: c.anchorId,
            promptText: c.promptText,
            wavBlob: c.wavBlob,
            durationSec: c.durationSec,
            snrDb: c.snrDb,
            metrics: c.metrics,
          });
        }
        await NS.giongDangAudio.vault.recomputeProfileFingerprint(savedProf.id);
        this.profiles = await NS.giongDangAudio.vault.listProfiles();
        this.activeProfileId = savedProf.id;
        this.savePrefs({ activeProfileId: savedProf.id });
        this.clips = await NS.giongDangAudio.vault.listClipsForProfile(savedProf.id);

        // Tự động đồng bộ embedding & clips sang máy chủ Local GPU nếu đang bật
        if (this.prefs.sidecarUrl) {
          NS.giongDangDirector.synth
            .trainUserVoiceOnSidecar(
              this.prefs.sidecarUrl,
              savedProf.id,
              savedProf.lang || 'vi',
              this.clips,
              savedProf.speakerEmbeddingB64 || ''
            )
            .catch(() => {});
        }
        try {
          NS.sessionVault?.captureLiveStateSync?.();
          NS.sessionVault?.overwriteWorkspaceStateJson?.(true);
        } catch (_eSv) {}

        this.lastImportedFileName = String(file?.name || `${savedProf.name}.giongdang.zip`);
        this.toast(
          `✅ Đã nhập thành công: ${this.lastImportedFileName} (${parsed.clips.length} mẫu ngữ khí)!`,
          'success',
          4800
        );
        this.renderActiveTab();
        // Màn hình chờ 3 giây tự động điều hướng sang Đọc Giọng Đăng (có nút Hủy & Chuyển ngay)
        if (!global.__AUTOTESTER_RUNNING__) {
          this.showImportSuccessRedirectOverlay(this.lastImportedFileName, savedProf, parsed.clips.length);
        }
      } catch (err) {
        this.toast(`❌ Không nhập được gói giọng: ${err?.message || err}`, 'error', 4200);
      }
    }

    async importDocumentFileIntoReader(file) {
      const name = String(file.name || '').toLowerCase();
      try {
        let extracted = '';
        if (name.endsWith('.txt') || name.endsWith('.md')) {
          extracted = await file.text();
        } else if (name.endsWith('.docx')) {
          if (!global.mammoth && NS.ossHub?.ensureLoaded) {
            await NS.ossHub.ensureLoaded('mammoth').catch(() => {});
          }
          if (global.mammoth?.extractRawText) {
            const buf = await file.arrayBuffer();
            const res = await global.mammoth.extractRawText({ arrayBuffer: buf });
            extracted = res?.value || '';
          }
        } else if (name.endsWith('.pdf')) {
          if (!global.pdfjsLib && NS.ossHub?.ensureLoaded) {
            await NS.ossHub.ensureLoaded('pdf_js').catch(() => {});
          }
          if (global.pdfjsLib?.getDocument) {
            const buf = await file.arrayBuffer();
            const pdf = await global.pdfjsLib.getDocument({ data: new Uint8Array(buf) }).promise;
            const pages = [];
            for (let p = 1; p <= Math.min(pdf.numPages, 35); p += 1) {
              const page = await pdf.getPage(p);
              const tc = await page.getTextContent();
              pages.push(tc.items.map((it) => it.str).join(' '));
            }
            extracted = pages.join('\n\n');
          }
        }
        if (!extracted.trim()) {
          this.toast('⚠️ Không trích xuất được chữ từ tệp này (nếu là ảnh scan, hãy chạy OCR ở ĐăngLovePDF trước).', 'warning', 4200);
          return;
        }
        this.readerText = extracted.trim();
        this.toast(`✅ Đã nạp tệp "${file.name}" (${this.readerText.length} ký tự) vào Giọng Đăng!`, 'success');
        this.renderActiveTab();
      } catch (err) {
        this.toast(`❌ Lỗi đọc tệp: ${err?.message || err}`, 'error');
      }
    }

    extractTextFromModule(kind) {
      try {
        if (kind === 'invest') {
          const el =
            document.querySelector('#modal-mod49-market-advisor .prose, #mod49-ai-report-body, #mod49-market-summary') ||
            document.getElementById('modal-mod49-market-advisor');
          return String(el?.innerText || '').trim().slice(0, 4500);
        }
        if (kind === 'news') {
          const el =
            document.querySelector('#modal-mod50-wisdom-studio article, #mod50-summary-body, #mod50-feed-list') ||
            document.getElementById('modal-mod50-wisdom-studio');
          return String(el?.innerText || '').trim().slice(0, 4500);
        }
      } catch (_e) {}
      return '';
    }

    _updatePlanDomInPlace() {
      try {
        const countEl = document.getElementById('mod55-plan-count');
        if (countEl) countEl.textContent = `${this.lastPlan.length} cụm hơi thở`;
        const listEl = document.getElementById('mod55-plan-list');
        if (!listEl) return;
        if (!this.lastPlan.length) {
          listEl.innerHTML =
            '<div class="p-6 text-center rounded-xl border border-dashed border-zinc-800 text-xs text-zinc-400">Bấm "🎬 Xem kịch bản ngữ khí" hoặc "▶️ Đọc Ngay" để hệ thống phân tích cụm hơi thở, điểm nhấn và chống lặp điệu cuối câu!</div>';
          return;
        }
        listEl.innerHTML = this.lastPlan
          .map(
            (it) => `
            <div data-plan-idx="${it.index}" class="p-2.5 rounded-xl border ${it.index === this.activeSentenceIdx ? 'border-emerald-400 bg-emerald-950/40' : 'border-zinc-800 bg-zinc-950/75'} space-y-1">
              <div class="flex flex-wrap items-center justify-between gap-1 text-[10.5px]">
                <span class="px-2 py-0.5 rounded-full bg-violet-500/20 text-violet-200 font-bold">#${it.index + 1} · ${escHtml(it.emotionLabel)}</span>
                <span class="text-zinc-400">Nhịp ${it.speedRatio}x · Nghỉ ${it.pauseAfterMs}ms</span>
              </div>
              <p class="text-xs text-zinc-100 leading-relaxed">${escHtml(it.text)}</p>
            </div>`
          )
          .join('');
      } catch (_eDom) {}
    }

    async runReaderPlayback(forceTempAi = false) {
      const text = String(this.readerText || '').trim();
      if (!text) {
        this.toast('⚠️ Vui lòng nhập hoặc nạp văn bản trước khi đọc.', 'warning');
        return;
      }
      // Mở khóa WebAudio & Persistent Audio NGAY trong cử chỉ click trước mọi thao tác async!
      NS.giongDangDirector?.synth?._unlockPlaybackAudio?.();

      this.statusMsg = forceTempAi
        ? '🔊 Đang đọc tạm bằng giọng AI mẫu (theo yêu cầu)...'
        : '🎙️ Đang khởi phát trực tuyến & chuyển đổi sang GIỌNG THẬT của bạn...';
      const statusEl = document.getElementById('mod55-synth-status');
      if (statusEl) statusEl.textContent = this.statusMsg;

      const plan = await NS.giongDangDirector.buildProsodyPlan(text, {
        lang: this.readerLang,
        modePreset: this.readerModePreset,
        useAiDirector: this.prefs.useAiProsodyDirector,
      });
      this.lastPlan = plan;
      this.activeSentenceIdx = 0;
      this._updatePlanDomInPlace();

      const profile = this.getActiveProfile();
      const strictReal = !forceTempAi && this.prefs.strictRealVoiceOnly !== false;
      const lockedAccent = this.prefs.lockedAccent || profile?.lockedAccent || 'north_hanoi';
      const voiceSeed =
        profile?.lockedVoiceSeed ||
        NS.giongDangBrowserTransfer?.deriveVoiceSeed?.(profile?.id || 'default', 0) ||
        101;
      await NS.giongDangDirector.synth.synthesizeAndPlay(plan, {
        lang: this.readerLang,
        profile,
        clips: this.clips.filter((c) => c.lang === this.readerLang || c.lang === 'vi'),
        speed: this.prefs.speed,
        lockedAccent,
        voiceSeed,
        breathLevel: Number.isFinite(Number(this.prefs.breathLevel)) ? Number(this.prefs.breathLevel) : 0.55,
        sidecarUrl: this.prefs.sidecarUrl,
        engineMode: this.prefs.voiceEngineMode || 'auto',
        cloudClone: profile?.cloudClone || null,
        strictRealVoiceOnly: strictReal,
        allowSystemAiFallback: Boolean(forceTempAi || !strictReal),
        onProgress: (p) => {
          this.statusMsg = `${p.label} (${p.pct}%)`;
          const el = document.getElementById('mod55-synth-status');
          if (el) el.textContent = this.statusMsg;
        },
        onSentenceActive: (idx) => {
          this.activeSentenceIdx = idx;
          const el = document.getElementById('mod55-synth-status');
          if (el && this.lastPlan[idx]) {
            el.textContent = `🔊 Đang đọc câu #${idx + 1}/${this.lastPlan.length} (${this.lastPlan[idx].emotionLabel})`;
          }
        },
        onComplete: (info) => {
          if (info?.engineLabel) {
            this.lastUsedEngineLabel = info.engineLabel;
          } else if (info?.engine) {
            this.lastUsedEngineLabel = info.engine;
          }
          if (info?.blocked) {
            this.statusMsg = `⚠️ ${info.reason}`;
            this.toast(`⚠️ ${info.reason}`, 'warning', 5400);
          } else if (info?.fallbackNote) {
            this.statusMsg = `⚡ ${info.fallbackNote}`;
            this.toast(`⚡ ${info.fallbackNote}`, 'info', 5200);
          } else if (info?.isCloned) {
            this.statusMsg = `✅ Đã phát 100% GIỌNG THẬT của bạn (${this.lastUsedEngineLabel || 'Clone'})! Bấm Tải .WAV hoặc .MP3 để lưu lại.`;
          } else {
            this.statusMsg = '✅ Đã đọc xong văn bản!';
          }
          this.activeSentenceIdx = -1;
          this.renderActiveTab();
        },
      });
    }

    async scanLocalBatAndSidecarStatus() {
      const sidecarUrl = String(this.prefs.sidecarUrl || 'http://127.0.0.1:7865').trim();
      let foundBat = false;
      try {
        if (global.NoirDesktopLocalEngine?.launchGiongDangSidecar) foundBat = true;
        if (global.localStorage?.getItem('noir_giongdang_bat_installed_v1') === '1') foundBat = true;
        const rootH = NS.fsEngine?.getActiveRootHandle?.();
        if (rootH && typeof rootH.getFileHandle === 'function') {
          try {
            await rootH.getFileHandle('Mo_Giong_Dang_Local_AI.bat', { create: false });
            foundBat = true;
          } catch (_e1) {
            try {
              const sDir = await rootH.getDirectoryHandle('scripts', { create: false });
              const gDir = await sDir.getDirectoryHandle('giong-dang-server', { create: false });
              await gDir.getFileHandle('Mo_Giong_Dang_Local_GPU.bat', { create: false });
              foundBat = true;
            } catch (_e2) {}
          }
        }
      } catch (_eScan) {}

      const probe = await NS.giongDangDirector?.synth?.probeLocalGpuSidecar?.(sidecarUrl).catch(() => ({ ok: false }));
      if (probe?.ok) {
        this.sidecarStatus = probe;
        foundBat = true;
        try { global.localStorage?.setItem('noir_giongdang_bat_installed_v1', '1'); } catch (_eLs) {}
      }
      const changed = this.batDetectedOnMachine !== foundBat || Boolean(probe?.ok);
      this.batDetectedOnMachine = foundBat;
      if (changed && this.activeTab === 'reader') {
        this.renderActiveTab();
      }
      return { online: Boolean(probe?.ok), batDetected: foundBat };
    }

    getEmbeddedBatContent() {
      return this.buildFixedLocalBatContent();
    }

    buildFixedLocalBatContent() {
      // Bản v190 ĐÃ VÁ DỨT ĐIỂM: 0 ký tự '&' lỗi title, đường dẫn ASCII-safe %LOCALAPPDATA%, --install-base, PYTHONUTF8=1, python -u!
      return [
        '@echo off',
        'chcp 65001 >nul',
        'setlocal EnableDelayedExpansion',
        'title Giong Dang Local AI - VieNeu-TTS 48kHz + OpenVoice v2',
        'set "PYTHONUTF8=1"',
        'set "PYTHONIOENCODING=utf-8"',
        'set "GD_HOME=%LOCALAPPDATA%\\GiongDangLocalAI"',
        'set "VENV_PY=%GD_HOME%\\.venv\\Scripts\\python.exe"',
        'set "ASCII_BAT=%GD_HOME%\\start_giongdang.bat"',
        'if not exist "%GD_HOME%" mkdir "%GD_HOME%" >nul 2>&1',
        'set "SERVER_DIR=d:\\1. VƯỢT KHÓ LIGHT NOVEL\\Code\\Code true\\scripts\\giong-dang-server"',
        'if not exist "%SERVER_DIR%\\server.py" if exist "%~dp0scripts\\giong-dang-server\\server.py" set "SERVER_DIR=%~dp0scripts\\giong-dang-server"',
        'if not exist "%SERVER_DIR%\\server.py" if exist "%~dp0server.py" set "SERVER_DIR=%~dp0"',
        'powershell -NoProfile -Command "[System.IO.File]::WriteAllText(\'%GD_HOME%\\server_dir.txt\', \'%SERVER_DIR%\', [System.Text.UTF8Encoding]::new($false))" >nul 2>&1',
        '(',
        'echo @echo off',
        'echo chcp 65001 ^>nul',
        'echo set "PYTHONUTF8=1"',
        'echo set "PYTHONIOENCODING=utf-8"',
        'echo title Giong Dang Local AI - VieNeu-TTS 48kHz + OpenVoice v2',
        'echo set "GD_HOME=%%LOCALAPPDATA%%\\GiongDangLocalAI"',
        'echo set "VENV_PY=%%GD_HOME%%\\.venv\\Scripts\\python.exe"',
        'echo curl.exe -sf --max-time 1 http://127.0.0.1:7865/health ^>nul 2^>^&1',
        'echo if not errorlevel 1 exit /b 0',
        'echo "%%VENV_PY%%" -u -c "import os, pathlib, subprocess, sys; d=pathlib.Path(os.environ[\'GD_HOME\'])/\'server_dir.txt\'; sd=d.read_text(\'utf-8\').strip(); os.chdir(sd); sys.exit(subprocess.call([sys.executable, \'-u\', str(pathlib.Path(sd)/\'server.py\')]))"',
        'echo pause',
        ') > "%ASCII_BAT%"',
        'reg add "HKCU\\Software\\Classes\\giongdang" /ve /d "URL:Giong Dang Local AI Launcher" /f >nul 2>&1',
        'reg add "HKCU\\Software\\Classes\\giongdang" /v "URL Protocol" /d "" /f >nul 2>&1',
        'reg add "HKCU\\Software\\Classes\\giongdang\\shell\\open\\command" /ve /d "\\"%ASCII_BAT%\\" \\"%%1\\"" /f >nul 2>&1',
        'curl.exe -sf --max-time 1 http://127.0.0.1:7865/health >nul 2>&1',
        'if not errorlevel 1 (',
        '  echo [OK] Tram Giong That 48kHz dang chay san sang tai http://127.0.0.1:7865 !',
        '  timeout /t 2 >nul',
        '  exit /b 0',
        ')',
        'if not exist "%VENV_PY%" (',
        '  echo [1/2] Dang cai moi truong Python OSS lan dau...',
        '  python -u "%SERVER_DIR%\\setup_env.py" --install-base',
        ')',
        'echo [2/2] Dang bat Tram Giong That 48kHz tai http://127.0.0.1:7865 ...',
        'cd /d "%SERVER_DIR%"',
        '"%VENV_PY%" -u "%SERVER_DIR%\\server.py"',
        'pause',
      ].join('\r\n');
    }

    downloadFixedBatFileNow() {
      const batContent = this.buildFixedLocalBatContent();
      const blob = new Blob([batContent], { type: 'application/octet-stream' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'Mo_Giong_Dang_Local_GPU.bat';
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 3000);
      this.batDetectedOnMachine = true;
      try { global.localStorage?.setItem('noir_giongdang_bat_installed_v1', '1'); } catch (_eLs) {}
      this.toast(
        '📥 Đã tải bản Mo_Giong_Dang_Local_GPU.bat (v190 đã vá lỗi)! Chỉ cần bấm mở file vừa tải đúng 1 lần — từ lần sau bấm nút "Mở Trạm Giọng Thật (1 Chạm)" ngay trên web là tự bật!',
        'success',
        7500
      );
      this.renderActiveTab();
    }

    async launchOrGenerateLocalBat(forceDownload = false) {
      if (forceDownload) return this.downloadFixedBatFileNow();
      const sidecarUrl = String(this.prefs.sidecarUrl || 'http://127.0.0.1:7865').trim();
      // 1. Kiểm tra nếu máy chủ đã chạy sẵn
      const firstProbe = await NS.giongDangDirector.synth.probeLocalGpuSidecar(sidecarUrl).catch(() => ({ ok: false }));
      if (firstProbe?.ok) {
        this.sidecarStatus = firstProbe;
        this.batDetectedOnMachine = true;
        try { global.localStorage?.setItem('noir_giongdang_bat_installed_v1', '1'); } catch (_eLs) {}
        this.toast(`✅ Trạm Giọng Thật 48kHz đang chạy sẵn (${(firstProbe.engines || []).join(', ')})!`, 'success', 4200);
        this.renderActiveTab();
        return;
      }

      // 2. Nếu đang mở bằng App Desktop Electron -> tự động khởi chạy .bat ngay bằng 1 nút bấm!
      if (global.NoirDesktopLocalEngine?.launchGiongDangSidecar) {
        this.toast('🚀 Đang tự động mở Trạm Giọng Thật (VieNeu-TTS 48kHz)...', 'info', 3500);
        const launchRes = await global.NoirDesktopLocalEngine.launchGiongDangSidecar().catch((e) => ({ ok: false, error: e?.message }));
        if (launchRes?.ok) {
          for (let i = 0; i < 12; i += 1) {
            await new Promise((r) => setTimeout(r, 1000));
            const p = await NS.giongDangDirector.synth.probeLocalGpuSidecar(sidecarUrl).catch(() => ({ ok: false }));
            if (p?.ok) {
              this.sidecarStatus = p;
              this.batDetectedOnMachine = true;
              this.toast('✅ Đã khởi động & kết nối Trạm Giọng Thật 48kHz thành công!', 'success', 4800);
              this.renderActiveTab();
              return;
            }
          }
          this.toast('⏳ Trạm Giọng Thật đang khởi động trong cửa sổ mới — hãy đợi vài giây rồi bấm đọc!', 'info', 4800);
          return;
        }
      }

      // 3. Trên trình duyệt Web: kích hoạt chuẩn cử chỉ người dùng bằng thẻ <a href="giongdang://start"> (Chrome/Edge KHÔNG chặn như iframe ẩn!)
      const wasInstalled = this.batDetectedOnMachine || global.localStorage?.getItem('noir_giongdang_bat_installed_v1') === '1';
      try {
        const link = document.createElement('a');
        link.href = 'giongdang://start';
        link.style.display = 'none';
        document.body.appendChild(link);
        link.click();
        setTimeout(() => link.remove(), 500);
      } catch (_eProto) {}

      this.toast('🚀 Đang gọi mở Trạm Giọng Thật 48kHz (giongdang://start)...', 'info', 3000);
      const pollCount = wasInstalled ? 10 : 4;
      for (let i = 0; i < pollCount; i += 1) {
        await new Promise((r) => setTimeout(r, 1100));
        const p = await NS.giongDangDirector.synth.probeLocalGpuSidecar(sidecarUrl).catch(() => ({ ok: false }));
        if (p?.ok) {
          this.sidecarStatus = p;
          this.batDetectedOnMachine = true;
          try { global.localStorage?.setItem('noir_giongdang_bat_installed_v1', '1'); } catch (_eLs) {}
          this.toast('✅ Đã mở & kết nối Trạm Giọng Thật 48kHz chỉ với 1 chạm!', 'success', 4800);
          this.renderActiveTab();
          return;
        }
      }

      if (wasInstalled) {
        this.toast(
          'ℹ️ Nếu trình duyệt vừa hỏi quyền mở "Giong Dang Local AI Launcher", hãy chọn "Luôn cho phép" — hoặc bấm "📥 Cập nhật .BAT" để chạy lại bản v190 mới nhất (1 lần duy nhất)!',
          'warning',
          6800
        );
        return;
      }

      // 4. Lần đầu chưa có .bat -> tự tải bản v190 chuẩn xác
      this.downloadFixedBatFileNow();
    }

    async downloadRenderedAudio(fmt = 'wav') {
      const synth = NS.giongDangDirector?.synth;
      if (!synth?.lastRenderedWavBlob) {
        this.toast('ℹ️ Hãy bấm "Đọc Ngay" trước để tạo tệp âm thanh có thể tải về.', 'info');
        return;
      }
      let blob = synth.lastRenderedWavBlob;
      let ext = 'wav';
      if (fmt === 'mp3' && synth.lastRenderedSamples) {
        this.toast('⏳ Đang nén tệp MP3 bằng lamejs...', 'info', 2000);
        const mp3 = await NS.giongDangAudio.encodeFloat32ToMp3Blob(
          synth.lastRenderedSamples,
          synth.lastRenderedRate || 24000,
          128
        );
        if (mp3) {
          blob = mp3;
          ext = 'mp3';
        }
      }
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `GiongDang_${new Date().toISOString().slice(0, 10)}.${ext}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 2500);
      this.toast(`✅ Đã tải xuống bản đọc .${ext.toUpperCase()}!`, 'success');
    }

    // ------------------------------------------------------------------------
    // TAB 3: PODCAST 2 GIỌNG NGƯỜI THẬT (HOST A = NGƯỜI 1 · HOST B = NGƯỜI 2)
    // ------------------------------------------------------------------------
    getHostBProfile(profileA) {
      const others = (this.profiles || []).filter((p) => p && p.id !== profileA?.id);
      if (this.prefs.hostBProfileId) {
        const picked = others.find((p) => p.id === this.prefs.hostBProfileId);
        if (picked) return picked;
      }
      return others[0] || null;
    }

    async importHostBZipFromUser(file) {
      if (!NS.giongDangVoicePack?.parseVoicePackZipFile) return;
      try {
        this.toast('⏳ Đang nạp gói giọng Người Thứ 2 (.zip)...', 'info', 2500);
        const parsed = await NS.giongDangVoicePack.parseVoicePackZipFile(file);
        const profileA = this.getActiveProfile();
        const profObj = { ...parsed.profile };
        // Đảm bảo ID của Người 2 không bao giờ ghi đè lên Người 1
        if (!profObj.id || profObj.id === profileA?.id) {
          profObj.id = `voice_host_b_${Date.now()}`;
        }
        if (!profObj.name || profObj.name === profileA?.name) {
          profObj.name = `${profObj.name || 'Giọng Khách Mời'} (Người 2)`;
        }
        const savedProf = await NS.giongDangAudio.vault.saveProfile(profObj);
        for (const c of parsed.clips) {
          await NS.giongDangAudio.vault.saveEmotionClip({
            profileId: savedProf.id,
            lang: c.lang || 'vi',
            anchorId: c.anchorId,
            promptText: c.promptText,
            wavBlob: c.wavBlob,
            durationSec: c.durationSec,
            snrDb: c.snrDb,
            metrics: c.metrics,
          });
        }
        await NS.giongDangAudio.vault.recomputeProfileFingerprint(savedProf.id);
        this.profiles = await NS.giongDangAudio.vault.listProfiles();
        this.savePrefs({ hostBProfileId: savedProf.id });
        this.podcastStatusMsg = `✅ Đã nạp Giọng Người Thứ 2: "${savedProf.name}" (${parsed.clips.length} mẫu ngữ khí)!`;
        this.toast(`✅ Đã thêm Giọng Người 2 "${savedProf.name}" cho Podcast!`, 'success', 4200);
        this.renderActiveTab();
      } catch (err) {
        this.toast(`❌ Không nhập được file .zip Người 2: ${err?.message || err}`, 'error', 4200);
      }
    }

    async createHostBVoiceNow() {
      const existingCount = (this.profiles || []).length;
      const newProf = await NS.giongDangAudio.vault.saveProfile({
        id: `voice_host_b_${Date.now()}`,
        name: `Giọng Người ${existingCount + 1}`,
        lang: this.podcastLang || 'vi',
        createdAt: Date.now(),
      });
      this.profiles = await NS.giongDangAudio.vault.listProfiles();
      this.activeProfileId = newProf.id;
      this.savePrefs({ activeProfileId: newProf.id, hostBProfileId: newProf.id });
      this.clips = [];
      this.activeTab = 'studio';
      this.renderActiveTab();
      if (typeof this.openTenStepVoiceWizard === 'function') {
        this.openTenStepVoiceWizard();
      }
      this.toast(`🎙️ Đã tạo hồ sơ "${newProf.name}" — hãy thu 9 mẫu cho Người 2 rồi quay lại Tab 3!`, 'info', 4500);
    }

    renderPodcastTab(body, profile) {
      const langs = NS.giongDangScripts?.VOICE_LANGUAGES || [];
      const styles = NS.giongDangPodcast?.PODCAST_STYLES || [];
      const hasPodWav = Boolean(NS.giongDangPodcast?.synth?.lastPodcastWavBlob);
      const profileB = this.getHostBProfile(profile);
      const hostBCandidates = (this.profiles || []).filter((p) => p && p.id !== profile?.id);
      const tr = (s) => (typeof NS.i18n?.translateText === 'function' ? NS.i18n.translateText(String(s || '')) : String(s || ''));
      const hostAName = profile?.name || tr('Người 1');
      const hostBName = profileB?.name || tr('Chưa thêm Người 2');

      body.innerHTML = `
        <div class="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div class="lg:col-span-6 space-y-3">
            <div class="rounded-2xl border border-fuchsia-500/40 bg-zinc-900/90 p-3.5 space-y-3">
              <div>
                <h3 class="text-xs sm:text-sm font-bold text-fuchsia-200">🎧 Podcast 2 Giọng Người Thật</h3>
                <p class="text-[11px] text-zinc-400">Đối thoại tự nhiên giữa 2 giọng thật (tuyệt đối không lồng giọng AI hệ thống).</p>
              </div>

              <!-- Khung chọn / nạp Giọng Người 1 & Giọng Người 2 thật -->
              <div class="p-3 rounded-xl border ${profileB ? 'border-emerald-500/45 bg-emerald-950/20' : 'border-amber-500/50 bg-amber-950/20'} space-y-2.5">
                <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <div class="p-2 rounded-lg bg-zinc-950/80 border border-violet-500/35">
                    <div class="text-[10px] font-bold text-violet-300 uppercase">🎙️ Người 1 (Host A)</div>
                    <div class="text-xs font-bold text-zinc-100 truncate mt-0.5">${escHtml(hostAName)}</div>
                  </div>
                  <div class="p-2 rounded-lg bg-zinc-950/80 border ${profileB ? 'border-sky-500/40' : 'border-amber-500/50'}">
                    <div class="text-[10px] font-bold ${profileB ? 'text-sky-300' : 'text-amber-300'} uppercase">🗣️ Người 2 (Host B)</div>
                    ${hostBCandidates.length
                      ? `<select id="mod55-pod-hostb-select" class="w-full mt-0.5 bg-zinc-900 border border-zinc-700 rounded-lg px-2 py-1 text-xs font-bold text-sky-200">
                          ${hostBCandidates.map((p) => `<option value="${escHtml(p.id)}" ${p.id === profileB?.id ? 'selected' : ''}>${escHtml(p.name)}</option>`).join('')}
                        </select>`
                      : '<div class="text-[11px] font-bold text-amber-200 mt-0.5">Chưa có giọng Người 2</div>'}
                  </div>
                </div>
                <div class="flex flex-wrap items-center gap-1.5">
                  <label class="px-2.5 py-1.5 min-h-[32px] rounded-lg bg-sky-600/25 hover:bg-sky-600/40 border border-sky-400/55 text-sky-200 text-[11px] font-bold cursor-pointer inline-flex items-center gap-1">
                    <span>📦 Nhập .zip Người 2</span>
                    <input type="file" id="mod55-pod-import-hostb-zip" accept=".zip,.giongdang.zip" class="hidden" />
                  </label>
                  <button type="button" id="btn-mod55-pod-create-hostb" class="px-2.5 py-1.5 min-h-[32px] rounded-lg bg-emerald-600/25 hover:bg-emerald-600/40 border border-emerald-400/55 text-emerald-200 text-[11px] font-bold cursor-pointer">➕ Tạo Giọng Người 2</button>
                </div>
              </div>

              <div class="flex flex-wrap items-center gap-1.5">
                <button type="button" id="btn-mod55-pod-pull-chap" class="px-2.5 py-1 min-h-[32px] rounded-lg bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 text-[11px] font-bold text-emerald-200 cursor-pointer">✍️ Lấy chương Tab 1</button>
                <button type="button" id="btn-mod55-pod-pull-invest" class="px-2.5 py-1 min-h-[32px] rounded-lg bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 text-[11px] font-bold text-amber-200 cursor-pointer">📈 Lấy Báo cáo Đầu tư</button>
                <button type="button" id="btn-mod55-pod-pull-news" class="px-2.5 py-1 min-h-[32px] rounded-lg bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 text-[11px] font-bold text-sky-200 cursor-pointer">📰 Lấy Tin tức Hôm nay</button>
              </div>

              <textarea id="mod55-pod-source" rows="5" class="w-full p-3 rounded-xl bg-zinc-950 border border-zinc-700 text-xs sm:text-sm text-zinc-100 leading-relaxed" placeholder="Dán nội dung chương truyện, báo cáo đầu tư, tin tức hoặc bài viết bạn muốn 2 người thảo luận...">${escHtml(this.podcastSourceText || this.readerText)}</textarea>

              <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div>
                  <label class="block text-[11px] font-bold text-zinc-400 mb-1">Ngôn ngữ Podcast (6 ngôn ngữ)</label>
                  <select id="mod55-pod-lang" class="w-full px-2.5 py-1.5 min-h-[36px] rounded-xl bg-zinc-950 border border-zinc-700 text-xs font-bold text-zinc-100">
                    ${langs.map((l) => `<option value="${escHtml(l.code)}" ${l.code === this.podcastLang ? 'selected' : ''}>${l.flag} ${escHtml(l.label)}</option>`).join('')}
                  </select>
                </div>
                <div>
                  <label class="block text-[11px] font-bold text-zinc-400 mb-1">Phong cách trò chuyện</label>
                  <select id="mod55-pod-style" class="w-full px-2.5 py-1.5 min-h-[36px] rounded-xl bg-zinc-950 border border-zinc-700 text-xs font-bold text-zinc-100">
                    ${styles.map((s) => `<option value="${escHtml(s.id)}" ${s.id === this.podcastStyleId ? 'selected' : ''}>${s.icon} ${escHtml(tr(s.name))}</option>`).join('')}
                  </select>
                </div>
              </div>

              <div class="flex flex-wrap items-center gap-2 pt-1">
                <button type="button" id="btn-mod55-pod-gen-script" data-at-id="mod55-pod-gen-script" class="px-3.5 py-2 min-h-[40px] rounded-xl bg-zinc-800 hover:bg-zinc-700 border border-zinc-600 text-zinc-100 text-xs font-bold cursor-pointer">📝 Tạo kịch bản đối thoại</button>
                <button type="button" id="btn-mod55-pod-play" data-at-id="mod55-pod-play" class="flex-1 sm:flex-initial px-4 py-2 min-h-[40px] rounded-xl bg-gradient-to-r from-fuchsia-600 to-violet-600 hover:from-fuchsia-500 hover:to-violet-500 text-white text-xs sm:text-sm font-bold cursor-pointer shadow-lg">🎧 Phát Podcast 2 Giọng</button>
                <button type="button" id="btn-mod55-pod-stop" class="px-3 py-2 min-h-[40px] rounded-xl bg-rose-600/80 hover:bg-rose-500 text-white text-xs font-bold cursor-pointer">⏹️ Dừng</button>
                ${hasPodWav ? `
                  <button type="button" id="btn-mod55-pod-dl-wav" class="px-3 py-2 min-h-[40px] rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer">💾 Tải .WAV</button>
                  <button type="button" id="btn-mod55-pod-dl-mp3" class="px-3 py-2 min-h-[40px] rounded-xl bg-teal-600 hover:bg-teal-500 text-white text-xs font-bold cursor-pointer">🎵 Tải .MP3</button>
                ` : ''}
              </div>
              <div id="mod55-pod-status" class="text-xs font-semibold text-fuchsia-300 min-h-[18px]">${escHtml(this.podcastStatusMsg)}</div>
            </div>
          </div>

          <div class="lg:col-span-6">
            <div class="rounded-2xl border border-zinc-800 bg-zinc-900/90 p-3.5 space-y-2.5 h-full">
              <div class="flex items-center justify-between gap-2 flex-wrap">
                <h3 class="text-xs sm:text-sm font-bold text-amber-200">🗣️ Kịch Bản Tung Hứng (${this.podcastTurns.length} lượt thoại)</h3>
                <span class="text-[11px] text-zinc-400">🎙️ ${escHtml(hostAName)} · 🗣️ ${escHtml(hostBName)}</span>
              </div>
              <div class="space-y-2 max-h-[430px] overflow-y-auto pr-1">
                ${this.podcastTurns.length
                  ? this.podcastTurns.map((t) => {
                      const isB = t.speaker === 'host_b';
                      const isAct = t.index === this.activePodcastTurnIdx;
                      return `
                        <div class="p-2.5 rounded-xl border ${isAct ? 'border-emerald-400 bg-emerald-950/40' : isB ? 'border-sky-500/35 bg-sky-950/20' : 'border-violet-500/35 bg-violet-950/20'} space-y-1">
                          <div class="flex items-center justify-between gap-2 text-[10.5px]">
                            <span class="font-bold ${isB ? 'text-sky-300' : 'text-violet-300'}">${isB ? '🗣️' : '🎙️'} ${escHtml(isB ? hostBName : hostAName)}</span>
                            <span class="text-zinc-400">${escHtml(t.emotionLabel)} · nghỉ ${t.pauseAfterMs}ms</span>
                          </div>
                          <p class="text-xs text-zinc-100 leading-relaxed">${escHtml(t.text)}</p>
                        </div>
                      `;
                    }).join('')
                  : '<div class="p-6 text-center rounded-xl border border-dashed border-zinc-800 text-xs text-zinc-400">Thêm Giọng Người 2 rồi bấm "📝 Tạo kịch bản đối thoại" hoặc "🎧 Phát Podcast 2 Giọng" để 2 giọng thật trò chuyện!</div>'}
              </div>
            </div>
          </div>
        </div>
      `;

      body.querySelector('#mod55-pod-hostb-select')?.addEventListener('change', (ev) => {
        this.savePrefs({ hostBProfileId: ev.target.value });
        this.renderActiveTab();
      });
      body.querySelector('#mod55-pod-import-hostb-zip')?.addEventListener('change', async (ev) => {
        const f = ev.target.files?.[0];
        if (f) await this.importHostBZipFromUser(f);
      });
      body.querySelector('#btn-mod55-pod-create-hostb')?.addEventListener('click', () => this.createHostBVoiceNow());

      body.querySelector('#mod55-pod-source')?.addEventListener('input', (ev) => {
        this.podcastSourceText = ev.target.value;
      });
      body.querySelector('#mod55-pod-lang')?.addEventListener('change', (ev) => {
        this.podcastLang = ev.target.value;
      });
      body.querySelector('#mod55-pod-style')?.addEventListener('change', (ev) => {
        this.podcastStyleId = ev.target.value;
      });
      body.querySelector('#btn-mod55-pod-pull-chap')?.addEventListener('click', () => {
        const chap = NS.chapterManager?.getActiveChapter?.();
        const txt = String(document.getElementById('textarea-chapter-content')?.value || chap?.content || '').trim();
        if (!txt) return this.toast('⚠️ Chương hiện tại ở Tab 1 đang trống.', 'warning');
        this.podcastSourceText = txt;
        this.podcastStyleId = 'novel_review';
        this.renderActiveTab();
      });
      body.querySelector('#btn-mod55-pod-pull-invest')?.addEventListener('click', () => {
        const txt = this.extractTextFromModule('invest');
        if (!txt) return this.toast('ℹ️ Hãy mở Đầu Tư Hôm Nay (Mod 49) trước, hoặc dán báo cáo vào ô.', 'info');
        this.podcastSourceText = txt;
        this.podcastStyleId = 'morning_brief';
        this.renderActiveTab();
      });
      body.querySelector('#btn-mod55-pod-pull-news')?.addEventListener('click', () => {
        const txt = this.extractTextFromModule('news');
        if (!txt) return this.toast('ℹ️ Hãy mở Tin Tức Hôm Nay (Mod 50) trước, hoặc dán bản tin vào ô.', 'info');
        this.podcastSourceText = txt;
        this.podcastStyleId = 'morning_brief';
        this.renderActiveTab();
      });
      body.querySelector('#btn-mod55-pod-gen-script')?.addEventListener('click', async () => {
        await this.buildPodcastScriptNow();
      });
      body.querySelector('#btn-mod55-pod-play')?.addEventListener('click', async () => {
        await this.runTwoHostPodcastNow();
      });
      body.querySelector('#btn-mod55-pod-stop')?.addEventListener('click', () => {
        this.stopAllAudio();
        this.podcastStatusMsg = '⏹️ Đã dừng phát Podcast.';
        const el = document.getElementById('mod55-pod-status');
        if (el) el.textContent = this.podcastStatusMsg;
      });
      body.querySelector('#btn-mod55-pod-dl-wav')?.addEventListener('click', () => this.downloadPodcastAudio('wav'));
      body.querySelector('#btn-mod55-pod-dl-mp3')?.addEventListener('click', () => this.downloadPodcastAudio('mp3'));
    }

    async buildPodcastScriptNow() {
      const src = String(this.podcastSourceText || this.readerText || '').trim();
      if (!src) {
        this.toast('⚠️ Vui lòng nhập hoặc nạp nội dung trước khi tạo Podcast.', 'warning');
        return [];
      }
      const profileA = this.getActiveProfile();
      const profileB = this.getHostBProfile(profileA);
      this.podcastStatusMsg = '📝 Đang viết kịch bản đối thoại 2 giọng...';
      this.renderActiveTab();
      const turns = await NS.giongDangPodcast.generateTwoHostPodcastScript(src, {
        lang: this.podcastLang,
        styleId: this.podcastStyleId,
        useAi: this.prefs.useAiProsodyDirector,
        hostAName: profileA?.name || 'Người 1',
        hostBName: profileB?.name || 'Người 2',
      });
      this.podcastTurns = turns;
      this.podcastStatusMsg = `✅ Đã tạo kịch bản Podcast ${turns.length} lượt sẵn sàng phát!`;
      this.renderActiveTab();
      return turns;
    }

    async runTwoHostPodcastNow() {
      const profile = this.getActiveProfile();
      const profileB = this.getHostBProfile(profile);
      if (!profileB) {
        this.podcastStatusMsg = '⚠️ Podcast 2 giọng cần thêm Giọng Người Thứ 2! Hãy bấm "📦 Nhập .zip Người 2" hoặc "➕ Tạo Giọng Người 2" ở phía trên.';
        this.toast('⚠️ Hãy thêm Giọng Người Thứ 2 (.zip hoặc thu mới) để phát Podcast 2 giọng thật!', 'warning', 4500);
        this.renderActiveTab();
        return;
      }

      let turns = this.podcastTurns;
      if (!turns.length) {
        turns = await this.buildPodcastScriptNow();
      }
      if (!turns.length) return;

      const clipsB = await NS.giongDangAudio.vault.listClipsForProfile(profileB.id).catch(() => []);
      await NS.giongDangPodcast.synth.synthesizeAndPlayPodcast(turns, {
        lang: this.podcastLang,
        profile,
        profileB,
        clips: this.clips.filter((c) => c.lang === this.podcastLang || c.lang === 'vi'),
        clipsB: (clipsB || []).filter((c) => c.lang === this.podcastLang || c.lang === 'vi'),
        speed: this.prefs.speed,
        sidecarUrl: this.prefs.sidecarUrl,
        onProgress: (p) => {
          this.podcastStatusMsg = `${p.label} (${p.pct}%)`;
          const el = document.getElementById('mod55-pod-status');
          if (el) el.textContent = this.podcastStatusMsg;
        },
        onTurnActive: (idx) => {
          this.activePodcastTurnIdx = idx;
          const el = document.getElementById('mod55-pod-status');
          if (el && this.podcastTurns[idx]) {
            const spk = this.podcastTurns[idx].speaker === 'host_b' ? profileB.name : profile?.name || 'Người 1';
            el.textContent = `🎧 Đang phát lượt #${idx + 1}/${this.podcastTurns.length} (${spk})`;
          }
        },
        onComplete: (info) => {
          this.activePodcastTurnIdx = -1;
          if (info?.blocked) {
            this.podcastStatusMsg = `⚠️ ${info.reason}`;
            this.toast(`⚠️ ${info.reason}`, 'warning', 4800);
          } else if (info?.isCloned) {
            this.podcastStatusMsg = `✅ Đã phát Podcast 2 giọng thật (${profile?.name || 'Người 1'} & ${profileB.name})! Bấm Tải .WAV/.MP3 ở trên.`;
          } else {
            this.podcastStatusMsg = '✅ Đã phát xong tập Podcast 2 giọng!';
          }
          this.renderActiveTab();
        },
      });
    }

    async downloadPodcastAudio(fmt = 'wav') {
      const synth = NS.giongDangPodcast?.synth;
      if (!synth?.lastPodcastWavBlob) {
        return this.toast('ℹ️ Hãy bấm "🎧 Phát Podcast 2 Giọng" trước để xuất tệp âm thanh.', 'info');
      }
      let blob = synth.lastPodcastWavBlob;
      let ext = 'wav';
      if (fmt === 'mp3' && synth.lastPodcastSamples) {
        this.toast('⏳ Đang nén tập Podcast sang .MP3...', 'info', 2000);
        const mp3 = await NS.giongDangAudio.encodeFloat32ToMp3Blob(
          synth.lastPodcastSamples,
          synth.lastPodcastRate || 24000,
          128
        );
        if (mp3) {
          blob = mp3;
          ext = 'mp3';
        }
      }
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `Podcast_GiongDang_${new Date().toISOString().slice(0, 10)}.${ext}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 2500);
      this.toast(`✅ Đã tải xuống tập Podcast .${ext.toUpperCase()}!`, 'success');
    }

    /**
     * Mở thẳng Tab Podcast 2 Giọng từ Mod 49 (Đầu Tư), Mod 50 (Tin Tức) hoặc Tab 1 trong 1 chạm!
     */
    async openPodcastFromExternal(rawText, styleId = 'morning_brief', autoBuild = true) {
      this.podcastSourceText = String(rawText || '').trim();
      this.podcastStyleId = styleId || 'morning_brief';
      this.podcastLang = this.getCurrentUiLang6();
      this.podcastTurns = [];
      await this.openStudio('podcast');
      if (autoBuild && this.podcastSourceText) {
        await this.buildPodcastScriptNow();
      }
    }

    // ------------------------------------------------------------------------
    // TAB 4: TÍCH HỢP TOÀN HỆ THỐNG & CHẾ ĐỘ ĐỌC TO CHỨC NĂNG
    // ------------------------------------------------------------------------
    renderIntegrateTab(body, profile) {
      const tr = (s) => (typeof NS.i18n?.translateText === 'function' ? NS.i18n.translateText(String(s || '')) : String(s || ''));
      body.innerHTML = `
        <div class="rounded-2xl border border-emerald-500/40 bg-zinc-900/90 p-4 space-y-4">
          <div>
            <h3 class="text-sm font-bold text-emerald-200">🔗 Kết Nối Giọng Đăng Cho Toàn Bộ Ứng Dụng</h3>
            <p class="text-xs text-zinc-300 mt-0.5">${escHtml(tr(`Khi bật công tắc bên dưới, mọi tính năng phát giọng nói trong Studio đều tự động dùng hồ sơ ${profile?.name || 'Giọng Đăng'} với khóa âm sắc đồng nhất 6 ngôn ngữ.`))}</p>
          </div>

          <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
            <label class="p-3.5 rounded-xl border ${this.prefs.useAsAppDefaultVoice ? 'border-emerald-400 bg-emerald-950/30' : 'border-zinc-800 bg-zinc-950/75'} flex items-start gap-3 cursor-pointer">
              <input type="checkbox" id="chk-mod55-app-default" ${this.prefs.useAsAppDefaultVoice ? 'checked' : ''} class="mt-1 accent-emerald-500 w-4 h-4 shrink-0" />
              <div class="space-y-1">
                <div class="text-xs sm:text-sm font-bold text-white">🎙️ Dùng giọng bạn làm giọng đọc mặc định toàn App</div>
                <p class="text-[11.5px] text-zinc-300">Áp dụng ngay cho: Đọc chương tiểu thuyết Tab 1, Báo cáo Đầu Tư (Mod 49), Tin Tức Hôm Nay (Mod 50), Trợ lý AI &amp; Bi (Tab 3 / Mod 27), Video Hướng Dẫn (Mod 28), Học Ngoại Ngữ (Mod 51) &amp; Dịch Thuật (Mod 53).</p>
              </div>
            </label>

            <label class="p-3.5 rounded-xl border ${this.prefs.readFeatureAloudEnabled ? 'border-violet-400 bg-violet-950/35' : 'border-zinc-800 bg-zinc-950/75'} flex items-start gap-3 cursor-pointer">
              <input type="checkbox" id="chk-mod55-read-feature" ${this.prefs.readFeatureAloudEnabled ? 'checked' : ''} class="mt-1 accent-violet-500 w-4 h-4 shrink-0" />
              <div class="space-y-1">
                <div class="text-xs sm:text-sm font-bold text-white">🔊 Bật chế độ "Đọc to chức năng lên"</div>
                <p class="text-[11.5px] text-zinc-300">Khi bật, giữ nhấn (hoặc Alt+Click) vào bất kỳ nút tính năng / tiêu đề nào trên ứng dụng sẽ đọc to tên và công dụng bằng giọng bạn theo đúng ngôn ngữ đang hiển thị.</p>
              </div>
            </label>
          </div>

          <!-- Mục Nâng Cao (Tùy chọn không bắt buộc): Cầu nối Máy Chủ RTX GPU Local để nâng cấp OpenVoice v2 95%+ -->
          <details class="rounded-xl border border-amber-500/35 bg-zinc-950/80 p-3 text-xs space-y-2.5">
            <summary class="cursor-pointer font-bold text-amber-200 select-none">⚡ Tùy Chọn Nâng Cao (Không Bắt Buộc): Kết Nối Máy Chủ Local RTX GPU OpenVoice v2 (95%+)</summary>
            <p class="text-[11px] text-zinc-300 leading-relaxed pt-1">
              Mặc định Giọng Đăng đã tự chạy 100% ngay trên trình duyệt (cả Điện thoại &amp; PC, không cần cài thêm gì). Nếu bạn đang ngồi trên PC có card RTX và muốn chất lượng phòng thu 95%+ bằng OpenVoice v2, hãy chạy tệp Mo_Giong_Dang_Local_GPU.bat rồi bấm kiểm tra bên dưới:
              ${typeof location !== 'undefined' && location.protocol === 'https:' ? '<br/><span class="text-amber-300">⚠️ Lưu ý: Trang đang mở bằng HTTPS — trình duyệt có thể chặn gọi cổng HTTP nội bộ (Mixed Content) trừ địa chỉ http://127.0.0.1:7865 trên chính PC đó.</span>' : ''}
            </p>
            <div class="flex flex-col sm:flex-row gap-2">
              <input type="url" id="mod55-sidecar-url-inline" value="${escHtml(this.prefs.sidecarUrl)}" placeholder="http://127.0.0.1:7865" class="flex-1 px-3 py-1.5 min-h-[36px] rounded-xl bg-zinc-900 border border-zinc-700 text-xs text-zinc-100 font-mono" />
              <button type="button" id="btn-mod55-launch-bat-inline" class="px-3.5 py-1.5 min-h-[36px] rounded-xl bg-emerald-500 hover:bg-emerald-400 text-zinc-950 text-xs font-bold cursor-pointer whitespace-nowrap">🚀 Tự Tạo &amp; Mở .BAT</button>
              <button type="button" id="btn-mod55-test-sidecar-inline" class="px-3.5 py-1.5 min-h-[36px] rounded-xl bg-amber-500 hover:bg-amber-400 text-zinc-950 text-xs font-bold cursor-pointer whitespace-nowrap">🔍 Kiểm tra GPU Local</button>
            </div>
            <div id="mod55-inline-gpu-status" class="text-[11px] text-zinc-400">
              ${this.sidecarStatus?.ok ? `✅ Đã kết nối: ${escHtml(this.sidecarStatus.gpuName)} (${escHtml((this.sidecarStatus.engines || []).join(', '))})` : 'ℹ️ Đang dùng chế độ 100% Trình duyệt (chạy tức thì, không cần bật .bat).'}
            </div>
          </details>

          <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 pt-1">
            ${[
              ['✍️ Tiểu thuyết Tab 1', 'Đọc soát lỗi từng chương & đoạn bôi đen tự nhiên theo thoại nhân vật.'],
              ['📈 Đầu Tư Hôm Nay', 'Nghe bản tin giá vàng, chứng khoán & phân tích vĩ mô mỗi sáng.'],
              ['📰 Tin Tức Hôm Nay', 'Nghe tóm tắt tin nóng & tri thức 20 phút kiểu podcast không cần nhìn màn hình.'],
              ['🤖 Trợ lý AI & Bi', 'AI trả lời và trò chuyện bằng chính giọng đã chọn, không vỡ giọng giữa câu.'],
              ['🎬 Hướng dẫn Tutorial', 'Thuyết minh từng bước thao tác ứng dụng chuẩn phát âm 6 ngôn ngữ.'],
              ['🌍 Học Ngoại Ngữ & Dịch', 'Đọc chuẩn Việt, Anh, Trung Giản/Phồn, Hàn, Nhật.'],
            ].map(([title, desc]) => `
              <div class="p-3 rounded-xl bg-zinc-950/80 border border-zinc-800 space-y-1">
                <div class="text-xs font-bold text-violet-200">${title}</div>
                <p class="text-[11px] text-zinc-400 leading-relaxed">${desc}</p>
              </div>
            `).join('')}
          </div>
        </div>
      `;

      body.querySelector('#chk-mod55-app-default')?.addEventListener('change', (ev) => {
        this.savePrefs({ useAsAppDefaultVoice: Boolean(ev.target.checked) });
        this.toast(
          ev.target.checked
            ? '✅ Đã bật Giọng Đăng làm giọng đọc mặc định toàn ứng dụng!'
            : 'ℹ️ Đã tắt chế độ mặc định toàn ứng dụng.',
          'success'
        );
        this.renderActiveTab();
      });

      body.querySelector('#chk-mod55-read-feature')?.addEventListener('change', (ev) => {
        this.savePrefs({ readFeatureAloudEnabled: Boolean(ev.target.checked) });
        this.toast(
          ev.target.checked
            ? '🔊 Đã bật Đọc To Chức Năng! Alt+Click hoặc giữ chạm lên nút bất kỳ để nghe.'
            : 'ℹ️ Đã tắt chế độ Đọc To Chức Năng.',
          'info'
        );
        this.renderActiveTab();
      });
      body.querySelector('#btn-mod55-launch-bat-inline')?.addEventListener('click', () => {
        this.launchOrGenerateLocalBat();
      });
      body.querySelector('#btn-mod55-test-sidecar-inline')?.addEventListener('click', async () => {
        const urlVal = String(body.querySelector('#mod55-sidecar-url-inline')?.value || '').trim();
        this.savePrefs({ sidecarUrl: urlVal });
        const stEl = body.querySelector('#mod55-inline-gpu-status');
        if (stEl) stEl.textContent = '⏳ Đang kiểm tra kết nối máy chủ Local GPU...';
        const res = await NS.giongDangDirector.synth.probeLocalGpuSidecar(urlVal);
        this.sidecarStatus = res;
        if (stEl) {
          stEl.textContent = res.ok
            ? `✅ Đã kết nối: ${res.gpuName} (${(res.engines || []).join(', ')})`
            : `ℹ️ Chưa bật máy chủ Local GPU (${res.reason}). Đừng lo — Giọng Đăng vẫn chạy 100% trực tiếp trên trình duyệt!`;
        }
      });
    }

    // ------------------------------------------------------------------------
    // TAB 4: CẦU NỐI GIỌNG THẬT RTX GPU (LOCAL SIDECAR PC + WIFI LAN MOBILE)
    // ------------------------------------------------------------------------
    renderGpuBridgeTab(body) {
      const st = this.sidecarStatus;
      const mobileLanUrl = st?.lanUrls?.[0] || '';
      const clipCount = this.clips.length;
      body.innerHTML = `
        <div class="rounded-2xl border border-amber-500/40 bg-zinc-900/90 p-4 space-y-4">
          <div class="space-y-1">
            <h3 class="text-sm font-bold text-amber-200">⚡ Cầu Nối Giọng Thật Siêu Giống 95%+ (Card RTX GPU Trên Máy Tính)</h3>
            <p class="text-xs text-zinc-300 leading-relaxed">
              Chạy tệp <strong>Mo_Giong_Dang_Local_GPU.bat</strong> trong thư mục dự án trên máy tính để bật máy chủ giọng thật cổng <strong>7865</strong> (hỗ trợ cả điện thoại truy cập qua cùng mạng Wi-Fi!). Khi tắt máy chủ GPU, Giọng Đăng vẫn tự chạy mượt bằng chế độ Trình duyệt.
            </p>
          </div>

          <div class="flex flex-col sm:flex-row gap-2">
            <input type="url" id="mod55-sidecar-url" value="${escHtml(this.prefs.sidecarUrl)}" placeholder="http://127.0.0.1:7865 hoặc http://192.168.1.x:7865" class="flex-1 px-3 py-2 min-h-[40px] rounded-xl bg-zinc-950 border border-zinc-700 text-xs text-zinc-100 font-mono" />
            <button type="button" id="btn-mod55-test-sidecar" class="px-4 py-2 min-h-[40px] rounded-xl bg-amber-500 hover:bg-amber-400 text-zinc-950 text-xs font-bold cursor-pointer whitespace-nowrap">🔍 Kiểm tra kết nối</button>
            <button type="button" id="btn-mod55-sync-bank-gpu" class="px-4 py-2 min-h-[40px] rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-xs font-bold cursor-pointer whitespace-nowrap">⬆️ Đồng bộ ${clipCount} mẫu lên GPU</button>
          </div>

          <div class="p-3.5 rounded-xl border ${st?.ok ? 'border-emerald-500/50 bg-emerald-950/30 text-emerald-100' : 'border-zinc-800 bg-zinc-950/80 text-zinc-300'} text-xs space-y-2">
            ${st
              ? (st.ok
                ? `
                  <div class="font-bold text-emerald-300">✅ Đã kết nối máy chủ GPU: ${escHtml(st.gpuName)} (${st.vramTotalMb ? `${st.vramTotalMb} MB VRAM` : 'CPU'}) · Chế độ: ${escHtml(String(st.device || 'cpu').toUpperCase())}</div>
                  <div class="flex flex-wrap gap-1.5">
                    ${(st.engineDetails || []).map((eng) => `
                      <span class="px-2 py-0.5 rounded-full text-[10.5px] font-bold border ${eng.ready ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200' : 'bg-zinc-800 border-zinc-700 text-zinc-400'}">
                        ${eng.ready ? '✅' : '⏳'} ${escHtml(eng.name || eng.id)}
                      </span>
                    `).join('')}
                  </div>
                  ${st.driverUpgradeHint ? `<div class="p-2 rounded-lg bg-amber-950/40 border border-amber-500/40 text-amber-200 text-[11px]">💡 ${escHtml(st.driverUpgradeHint)}</div>` : ''}
                `
                : `ℹ️ Trạng thái: ${escHtml(st.reason)} — Mở tệp <strong>Mo_Giong_Dang_Local_GPU.bat</strong> trên máy tính rồi bấm kiểm tra lại.`)
              : 'ℹ️ Chưa kiểm tra kết nối. Chạy Mo_Giong_Dang_Local_GPU.bat trên PC rồi bấm "🔍 Kiểm tra kết nối".'}
          </div>

          ${mobileLanUrl ? `
            <div class="p-3.5 rounded-xl border border-sky-500/40 bg-sky-950/25 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
              <div class="space-y-1 text-xs">
                <div class="font-bold text-sky-200">📱 Dùng chung máy chủ GPU từ Điện thoại (cùng Wi-Fi)</div>
                <p class="text-[11px] text-zinc-300">Mở Giọng Đăng → Tab 4 trên điện thoại và dán địa chỉ LAN bên dưới:</p>
                <div class="flex flex-wrap items-center gap-2 pt-1">
                  <code class="px-2.5 py-1 rounded-lg bg-zinc-950 border border-sky-500/40 text-sky-300 font-mono text-xs select-all">${escHtml(mobileLanUrl)}</code>
                  <button type="button" id="btn-mod55-copy-lan-url" class="px-2.5 py-1 min-h-[32px] rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-[11px] font-bold cursor-pointer">📋 Sao chép IP Wi-Fi</button>
                </div>
              </div>
              <div id="mod55-lan-qr-box" class="p-2 rounded-xl bg-white shrink-0"></div>
            </div>
          ` : ''}
        </div>
      `;

      body.querySelector('#mod55-sidecar-url')?.addEventListener('change', (ev) => {
        this.savePrefs({ sidecarUrl: String(ev.target.value || '').trim() });
      });
      body.querySelector('#btn-mod55-test-sidecar')?.addEventListener('click', async () => {
        const url = String(body.querySelector('#mod55-sidecar-url')?.value || '').trim();
        this.savePrefs({ sidecarUrl: url });
        this.sidecarStatus = await NS.giongDangDirector.synth.probeLocalGpuSidecar(url);
        this.renderActiveTab();
      });
      body.querySelector('#btn-mod55-sync-bank-gpu')?.addEventListener('click', async () => {
        const url = String(body.querySelector('#mod55-sidecar-url')?.value || this.prefs.sidecarUrl || '').trim();
        this.savePrefs({ sidecarUrl: url });
        const res = await NS.giongDangDirector.synth.syncVoiceBankToSidecar(url, this.activeProfileId, this.clips);
        if (res.ok) {
          this.toast(`✅ Đã đồng bộ ${res.savedCount} mẫu ngữ khí sạch lên máy chủ GPU!`, 'success');
        } else {
          this.toast(`⚠️ ${res.reason}`, 'warning', 3800);
        }
      });
      body.querySelector('#btn-mod55-copy-lan-url')?.addEventListener('click', () => {
        try {
          global.navigator?.clipboard?.writeText?.(mobileLanUrl);
          this.toast(`✅ Đã sao chép địa chỉ Wi-Fi LAN: ${mobileLanUrl}`, 'success');
        } catch (_eCp) {}
      });

      // Vẽ mã QR cho địa chỉ LAN nếu qrcode-generator đã sẵn sàng trong NoirOssHub
      if (mobileLanUrl) {
        const qrHost = body.querySelector('#mod55-lan-qr-box');
        if (qrHost) {
          const drawQr = () => {
            try {
              if (typeof global.qrcode === 'function') {
                const qr = global.qrcode(0, 'M');
                qr.addData(mobileLanUrl);
                qr.make();
                qrHost.innerHTML = qr.createSvgTag({ cellSize: 3, margin: 1 });
              } else {
                qrHost.classList.add('hidden');
              }
            } catch (_eQr) {
              qrHost.classList.add('hidden');
            }
          };
          if (typeof global.qrcode === 'function') {
            drawQr();
          } else if (NS.ossHub?.ensureLoaded) {
            NS.ossHub.ensureLoaded('qrcode_generator').then(drawQr).catch(() => qrHost.classList.add('hidden'));
          } else {
            qrHost.classList.add('hidden');
          }
        }
      }
    }

    // ------------------------------------------------------------------------
    // API CÔNG KHAI CHO TOÀN ỨNG DỤNG (NS.neuralVoice, Tab 1, Mod 49, Mod 50...)
    // ------------------------------------------------------------------------
    isDefaultAppVoiceEnabled() {
      return Boolean(this.prefs?.useAsAppDefaultVoice);
    }

    async speakExternal(rawText, langCode = 'vi', options = {}) {
      const cleanLang = this._normalizeTo6LangCode(langCode);
      await this.ensureProfilesLoaded();
      const plan = await NS.giongDangDirector.buildProsodyPlan(rawText, {
        lang: cleanLang,
        modePreset: options.modePreset || 'auto',
        useAiDirector: Boolean(options.useAiDirector && this.prefs.useAiProsodyDirector),
      });
      if (!plan.length) return false;
      const profile = this.getActiveProfile();
      const strictReal = options.strictRealVoiceOnly !== undefined
        ? Boolean(options.strictRealVoiceOnly)
        : this.prefs.strictRealVoiceOnly !== false;
      const lockedAccent = this.prefs.lockedAccent || profile?.lockedAccent || 'north_hanoi';
      const voiceSeed =
        profile?.lockedVoiceSeed ||
        NS.giongDangBrowserTransfer?.deriveVoiceSeed?.(profile?.id || 'default', 0) ||
        104729;
      const res = await NS.giongDangDirector.synth.synthesizeAndPlay(plan, {
        lang: cleanLang,
        profile,
        clips: this.clips.filter((c) => c.lang === cleanLang || c.lang === 'vi'),
        speed: Number(options.rate || this.prefs.speed) || 1.0,
        lockedAccent,
        voiceSeed,
        breathLevel: Number.isFinite(Number(this.prefs.breathLevel)) ? Number(this.prefs.breathLevel) : 0.55,
        sidecarUrl: this.prefs.sidecarUrl,
        engineMode: options.engineMode || this.prefs.voiceEngineMode || 'auto',
        cloudClone: profile?.cloudClone || null,
        strictRealVoiceOnly: strictReal,
        onComplete: (info) => {
          if (info?.blocked && info?.reason) {
            this.toast(info.reason, 'warning', 5200);
          }
          if (typeof options.onComplete === 'function') options.onComplete(info);
        },
      });
      return Boolean(res?.ok);
    }

    _normalizeTo6LangCode(raw) {
      const s = String(raw || 'vi').toLowerCase();
      if (s.startsWith('en')) return 'en';
      if (s === 'zh-tw' || s === 'zh-hk' || s.includes('hant')) return 'zh-TW';
      if (s.startsWith('zh')) return 'zh-CN';
      if (s.startsWith('ko')) return 'ko';
      if (s.startsWith('ja')) return 'ja';
      return 'vi';
    }

    getCurrentUiLang6() {
      const uiLang = NS.i18n?.getCurrentLang?.() || global.NoirNovel?.i18n?.currentLang || 'vi';
      return this._normalizeTo6LangCode(uiLang);
    }

    // ------------------------------------------------------------------------
    // CHẾ ĐỘ TOÀN CỤC: "🔊 ĐỌC TO CHỨC NĂNG LÊN" (Alt+Click hoặc Long-Press)
    // ------------------------------------------------------------------------
    syncReadFeatureAloudBadge() {
      if (typeof document === 'undefined') return;
      document.body.dataset.giongDangReadAloud = this.prefs.readFeatureAloudEnabled ? '1' : '0';
    }

    bindGlobalFeatureReadAloud() {
      if (this._featureReadListenerBound || typeof document === 'undefined') return;
      this._featureReadListenerBound = true;
      this.syncReadFeatureAloudBadge();

      const speakControl = (el) => {
        if (!el || !this.prefs.readFeatureAloudEnabled) return;
        const label = String(
          el.getAttribute('aria-label') ||
            el.getAttribute('title') ||
            el.innerText ||
            ''
        )
          .replace(/\s+/g, ' ')
          .trim()
          .slice(0, 180);
        if (!label) return;
        this.speakExternal(label, this.getCurrentUiLang6(), { useAiDirector: false });
      };

      document.addEventListener('click', (ev) => {
        if (!this.prefs.readFeatureAloudEnabled || !ev.altKey) return;
        const target = ev.target?.closest?.('button, a, [role="button"], h1, h2, h3');
        if (!target) return;
        ev.preventDefault();
        ev.stopPropagation();
        speakControl(target);
      }, true);

      // Hỗ trợ chạm giữ 550ms trên điện thoại khi bật Đọc To Chức Năng
      let holdTimer = null;
      document.addEventListener('touchstart', (ev) => {
        if (!this.prefs.readFeatureAloudEnabled || ev.touches?.length !== 1) return;
        const target = ev.target?.closest?.('button, a, [role="button"]');
        if (!target) return;
        clearTimeout(holdTimer);
        holdTimer = setTimeout(() => speakControl(target), 550);
      }, { passive: true });
      document.addEventListener('touchend', () => clearTimeout(holdTimer), { passive: true });
      document.addEventListener('touchmove', () => clearTimeout(holdTimer), { passive: true });
    }

    init() {
      if (this._initialized) return this;
      this._initialized = true;
      this.bindGlobalFeatureReadAloud();
      return this;
    }
  }

  const giongDang = new GiongDangVoiceStudioController();
  NS.giongDang = giongDang;
  NS.mod55 = giongDang;
  global.NoirGiongDang = giongDang;

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', () => giongDang.init(), { once: true });
    } else {
      giongDang.init();
    }
  }
})(typeof window !== 'undefined' ? window : globalThis);
