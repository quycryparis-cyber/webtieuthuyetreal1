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
        useAsAppDefaultVoice: true,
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
        sidecarPin: '',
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
        modal.className = 'fixed inset-0 z-[2147483100] bg-zinc-950/92 backdrop-blur-lg flex items-center justify-center p-1 sm:p-4 overflow-hidden text-zinc-100';
        modal.style.cssText = 'position:fixed;inset:0;width:100%;max-width:100vw;height:100dvh;font-family:"Be Vietnam Pro","Noto Sans SC","Noto Sans TC","Noto Sans JP","Noto Sans KR",system-ui,sans-serif;';
        modal.setAttribute('role', 'dialog');
        modal.setAttribute('aria-modal', 'true');
        modal.setAttribute('data-at-id', 'mod55-giongdang-studio');
        modal.innerHTML = `
          <div class="w-full max-w-[1280px] h-[97dvh] sm:h-[94dvh] rounded-2xl border border-violet-500/45 bg-zinc-950 shadow-2xl flex flex-col overflow-hidden">
            <!-- Header cố định, luôn ghim nút Quay lại + Dừng + Đóng ✕ gọn gàng trên mọi màn hình 320-1920px -->
            <div class="relative z-20 px-2.5 sm:px-5 py-2 border-b border-zinc-800 bg-gradient-to-r from-violet-950/80 via-zinc-900 to-fuchsia-950/60 flex flex-wrap items-center justify-between gap-2 shrink-0" style="flex-wrap:wrap!important;">
              <div class="flex items-center gap-2 min-w-0 flex-1">
                <span class="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-gradient-to-br from-violet-500 to-fuchsia-600 border border-violet-300/70 shadow-lg flex items-center justify-center text-lg sm:text-xl shrink-0">🎙️</span>
                <div class="min-w-0">
                  <div class="flex items-center gap-1.5 flex-wrap">
                    <h2 class="text-sm sm:text-base font-bold text-violet-200 truncate">Giọng Đăng</h2>
                    <span id="mod55-profile-readiness-pill" class="px-2 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/50 text-emerald-200 text-[10px] font-bold whitespace-nowrap">0/9 mẫu giọng</span>
                  </div>
                  <p class="hidden sm:block text-[11px] text-zinc-300 truncate">Đọc văn bản &amp; truyện bằng chính giọng của bạn · Tự nhiên, liền mạch · 6 ngôn ngữ</p>
                </div>
              </div>
              <div class="flex items-center gap-1.5 flex-wrap justify-end max-w-full" style="flex-wrap:wrap!important;">
                <button type="button" id="btn-mod55-back-to-gate" data-at-id="mod55-back-to-gate" class="hidden px-2.5 py-1.5 min-h-[36px] rounded-xl border border-violet-400/60 bg-violet-600/25 hover:bg-violet-600/45 text-violet-100 text-xs font-bold cursor-pointer whitespace-nowrap">↩️ Quay lại<span class="hidden sm:inline"> Nhập / Tạo giọng</span></button>
                <label id="lbl-mod55-top-import-zip" class="hidden px-2.5 py-1.5 min-h-[36px] rounded-xl border border-sky-400/60 bg-sky-600/25 hover:bg-sky-600/45 text-sky-100 text-xs font-bold cursor-pointer whitespace-nowrap inline-flex items-center gap-1">
                  <span>📦 <span class="hidden sm:inline">Nhập tệp giọng </span>(.zip)</span>
                  <input type="file" id="inp-mod55-top-import-zip" accept=".zip,.giongdang.zip" class="hidden" />
                </label>
                <button type="button" id="btn-mod55-stop-all-top" data-at-id="mod55-stop-all" class="px-2.5 py-1.5 min-h-[36px] rounded-xl border border-amber-400/50 bg-amber-500/15 hover:bg-amber-500/30 text-amber-200 text-xs font-bold cursor-pointer whitespace-nowrap">⏹️ Dừng</button>
                <button type="button" id="btn-mod55-close-studio" data-at-id="mod55-studio-close" data-at-expect="closes:#modal-mod55-giongdang" aria-label="Đóng Giọng Đăng" class="px-3 py-1.5 min-h-[36px] rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold cursor-pointer shadow shrink-0 whitespace-nowrap">✕ Đóng</button>
              </div>
            </div>

            <!-- Thanh Tab chức năng chính tự xuống dòng gọn trên cả Mobile & Desktop -->
            <div id="mod55-main-tabbar" class="px-3 sm:px-5 py-2 border-b border-zinc-800/90 bg-zinc-900/90 flex items-center gap-1.5 flex-wrap shrink-0">
              <button type="button" data-gd-tab="reader" data-at-id="mod55-tab-reader" class="gd-tab-btn shrink-0 whitespace-nowrap px-3 py-1.5 min-h-[36px] rounded-xl text-xs font-bold cursor-pointer transition">📖 1. Đọc Văn Bản &amp; Tệp</button>
              <button type="button" data-gd-tab="podcast" data-at-id="mod55-tab-podcast" class="gd-tab-btn shrink-0 whitespace-nowrap px-3 py-1.5 min-h-[36px] rounded-xl text-xs font-bold cursor-pointer transition">🎧 2. Podcast 2 Giọng</button>
              <button type="button" data-gd-tab="integrate" data-at-id="mod55-tab-integrate" class="gd-tab-btn shrink-0 whitespace-nowrap px-3 py-1.5 min-h-[36px] rounded-xl text-xs font-bold cursor-pointer transition">🔗 3. Dùng Cho Toàn Ứng Dụng</button>
              <button type="button" data-gd-tab="record" data-at-id="mod55-tab-record" class="gd-tab-btn shrink-0 whitespace-nowrap px-3 py-1.5 min-h-[36px] rounded-xl text-xs font-bold cursor-pointer transition">🎙️ 4. Quản Lý / Thu Mẫu Giọng</button>
              <button type="button" data-gd-tab="gpu" data-at-id="mod55-tab-mobile-bridge" class="gd-tab-btn shrink-0 whitespace-nowrap px-3 py-1.5 min-h-[36px] rounded-xl text-xs font-bold cursor-pointer transition">📱 5. Dùng Trên Điện Thoại</button>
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
      pop.className = 'fixed inset-0 z-[2147483140] bg-black/80 backdrop-blur-md flex items-center justify-center p-3 sm:p-5';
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
                  <div class="text-[11px] text-zinc-300 leading-snug">Mở hướng dẫn 10 bước (9 câu mẫu + 1 câu tự chọn) rồi tự động lưu &amp; tải sẵn file <strong>.zip</strong> về nơi bạn chọn.</div>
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
      wiz.className = 'fixed inset-0 z-[2147483145] bg-black/85 backdrop-blur-md flex items-center justify-center p-2 sm:p-4 overflow-y-auto';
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
                  <div class="text-sm font-bold text-emerald-200">✨ Bước 10/10: Thêm Câu Đọc Riêng (Tùy Chọn · Không Bắt Buộc)</div>
                  <span class="px-2 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/50 text-emerald-200 text-[10.5px] font-bold">Đã hoàn thành ${doneCoreCount}/9 câu mẫu</span>
                </div>
                <p class="text-xs text-zinc-300 leading-relaxed">Nếu muốn, bạn có thể nhập thêm 1 câu đặc trưng riêng (câu cửa miệng, giọng nhân vật yêu thích) rồi bấm <strong>+ Thêm</strong> — hoặc bấm thẳng nút xanh bên dưới để <strong>Lưu, tạo giọng thật &amp; tải file .zip ngay</strong>!</p>
                <input type="text" id="mod55-wiz-custom-title" placeholder="Tên kiểu giọng riêng (VD: Giọng thì thầm kinh dị)..." class="w-full px-3 py-2 rounded-xl bg-zinc-900 border border-zinc-700 text-xs text-white" />
                <textarea id="mod55-wiz-custom-text" rows="2" placeholder="Nội dung câu đọc riêng (tùy chọn)..." class="w-full px-3 py-2 rounded-xl bg-zinc-900 border border-zinc-700 text-xs text-white"></textarea>
                <button type="button" id="btn-mod55-wiz-add-custom" class="px-3 py-1.5 min-h-[34px] rounded-xl bg-fuchsia-600 hover:bg-fuchsia-500 text-white text-xs font-bold cursor-pointer">+ Lưu câu mẫu riêng này</button>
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
        if (!txt) return this.toast('ℹ️ Nhập câu đọc riêng trước hoặc bấm Lưu & Tải luôn bên dưới.', 'info');
        const prof = this.getActiveProfile();
        if (prof) {
          prof.customPrompts = Array.isArray(prof.customPrompts) ? prof.customPrompts : [];
          prof.customPrompts.push({ id: `custom_${Date.now()}`, lang: this.activeRecordLang, title: t || 'Kiểu giọng riêng', text: txt, coach: 'Câu đọc tùy chọn của bạn.' });
          await NS.giongDangAudio.vault.saveProfile(prof);
          this.profiles = await NS.giongDangAudio.vault.listProfiles();
          this.toast('✅ Đã thêm câu đọc riêng!', 'success');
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
      overlay.className = 'fixed inset-0 z-[2147483150] bg-black/80 backdrop-blur-md flex items-center justify-center p-3 sm:p-5';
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
                Hồ sơ: <strong class="text-violet-200">${escHtml(savedProf?.name || 'Giọng Đăng')}</strong> · ${clipCount} mẫu giọng${dna?.recommendedSpeed ? ` · Tốc độ tự nhiên ${dna.recommendedSpeed}x` : ''}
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
            <h3 class="text-base sm:text-xl font-bold text-violet-200">🎙️ Bắt Đầu Với Giọng Đăng (Đọc Bằng Chính Giọng Của Bạn)</h3>
            <p class="text-xs sm:text-sm text-zinc-300">Chọn tệp <code class="text-sky-300">.zip</code> giọng đọc bạn đã tạo từ trước, hoặc thu âm mới để tạo giọng của riêng bạn.</p>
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
                <div class="text-base sm:text-lg font-bold text-sky-200">Nhập tệp giọng (.zip)</div>
                <p class="text-xs text-zinc-300 leading-relaxed">
                  Chọn tệp .zip giọng đọc mà bạn đã tạo và tải về từ web vào đây để dùng lại ngay (tự chuyển sang màn hình đọc sau 3 giây).
                </p>
              </div>
              <div class="px-4 py-2.5 rounded-xl bg-sky-600 group-hover:bg-sky-500 text-white text-xs sm:text-sm font-bold text-center shadow">
                📂 Chọn tệp giọng (.zip)
              </div>
              <input type="file" id="inp-mod55-gate-import-zip" accept=".zip,.giongdang.zip" class="hidden" />
            </label>

            <button type="button" id="btn-mod55-gate-create-new" data-at-id="mod55-gate-create-new-card" class="group text-left p-5 sm:p-6 rounded-2xl border-2 border-emerald-400/75 bg-gradient-to-br from-emerald-950/65 via-zinc-900 to-teal-950/45 hover:border-emerald-300 shadow-xl cursor-pointer transition flex flex-col justify-between gap-4">
              <div class="space-y-2.5">
                <div class="flex items-center justify-between gap-2">
                  <span class="text-4xl">🎙️</span>
                  <span class="px-2.5 py-1 rounded-full bg-emerald-500/20 border border-emerald-400/50 text-emerald-200 text-[11px] font-bold">9 đoạn thu ngắn</span>
                </div>
                <div class="text-base sm:text-lg font-bold text-emerald-200">Tạo giọng mới</div>
                <p class="text-xs text-zinc-300 leading-relaxed">
                  Đọc theo 9 câu mẫu ngắn (kể chuyện, câu hỏi, nhấn nhá...) để máy học đúng giọng nói của bạn rồi tải về tệp .zip để dùng mãi mãi.
                </p>
              </div>
              <div class="px-4 py-2.5 rounded-xl bg-emerald-600 group-hover:bg-emerald-500 text-white text-xs sm:text-sm font-bold text-center shadow">
                🎙️ Mở màn hình tạo giọng →
              </div>
            </button>
          </div>

          ${hasReadyVoice ? `
            <div class="p-3.5 rounded-2xl border border-violet-500/45 bg-violet-950/25 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div class="min-w-0 flex-1 space-y-1">
                <div class="text-xs sm:text-sm font-bold text-violet-200 leading-snug break-words">✨ Đã có sẵn giọng trong máy: ${escHtml(profile.name)}</div>
                <div class="text-[11px] text-zinc-300 leading-relaxed">
                  Đã lưu ${this.clips.length} đoạn thu mẫu — Sẵn sàng đọc truyện &amp; văn bản ngay!
                </div>
              </div>
              <button type="button" id="btn-mod55-gate-continue-existing" data-at-id="mod55-gate-continue-existing" class="w-full sm:w-auto px-4 py-2.5 min-h-[40px] rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-xs font-bold cursor-pointer shadow whitespace-nowrap shrink-0 text-center">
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

    stopAllAudio(fromHub = false) {
      try { NS.giongDangAudio?.recorder?.cleanup?.(); } catch (_eR) {}
      this.recordingAnchorId = null;
      // v220: Dừng 1 chạm tắt sạch dưới 150ms toàn bộ 5 tầng âm thanh (không còn phải bấm 2 lần!)
      if (!fromHub && !this._stoppingHubGuard) {
        this._stoppingHubGuard = true;
        try { NS.voiceControlHub?.stop?.(true); } catch (_eHub) {}
        this._stoppingHubGuard = false;
      }
      try { NS.neuralVoice?.stop?.(); } catch (_eNv) {}
      try { NS.giongDangOrchestrator?.stop?.(); } catch (_eOrch) {}
      try { NS.giongDangDirector?.synth?.stop?.(); } catch (_eS) {}
      try { NS.giongDangPodcast?.synth?.stop?.(); } catch (_ePod) {}
      try { global.speechSynthesis?.pause?.(); global.speechSynthesis?.cancel?.(); } catch (_eSp) {}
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
        pill.textContent = `${doneCnt}/9 mẫu giọng (${this.activeRecordLang.toUpperCase()})`;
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
          name: cp.title || tr('Kiểu giọng tự thêm'),
          badge: tr('Tự chọn'),
          accent: 'fuchsia',
          useCases: tr('Câu mẫu riêng bạn bổ sung thêm'),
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
            <div class="flex flex-wrap items-center gap-1.5" style="flex-wrap:wrap!important;overflow-x:visible!important;">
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
                <span class="text-violet-200">Tiến độ 9 mẫu giọng (${escHtml(this.activeRecordLang.toUpperCase())})</span>
                <span class="text-emerald-300">${doneCoreCount}/9 (${pct}%)</span>
              </div>
              <div class="w-full h-2 rounded-full bg-zinc-800 overflow-hidden">
                <div class="h-full bg-gradient-to-r from-violet-500 to-emerald-400 transition-all" style="width:${pct}%"></div>
              </div>
              <p class="text-[11px] text-zinc-400">Thu từ 3 mẫu trở lên đã dùng được; thu đủ 9 mẫu sẽ mượt và giàu cảm xúc như podcast.</p>
            </div>
            <div class="p-3 rounded-xl bg-zinc-950/80 border border-zinc-800 space-y-1">
              <div class="text-xs font-bold text-sky-200">📈 Đặc điểm giọng của bạn</div>
              <div class="text-[11.5px] text-zinc-200">
                ${fp
                  ? `Tông giọng: <strong class="text-emerald-300">${fp.voiceRegister === 'deep_male' ? 'Trầm ấm' : fp.voiceRegister === 'bright_female' ? 'Sáng rõ' : 'Trung tính dễ nghe'}</strong> · Tổng thời lượng mẫu: <strong>${fp.totalDurationSec} giây</strong>`
                  : 'Chưa có đoạn thu âm nào. Hãy bấm nút ghi âm bên dưới để máy học giọng nói của bạn!'}
              </div>
              <div class="text-[10.5px] text-zinc-400">
                ${fp ? `Đã khóa ổn định 1 chất giọng duy nhất — không bị đổi giọng giữa chừng.` : 'Mẹo: Đặt micro cách miệng 15–20 cm, tránh quạt thổi thẳng.'}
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
                    ? '🎉 Bạn đã thu đủ 9/9 mẫu giọng — Bấm "Lưu, tạo và tải gói giọng (Đuôi .zip)" ngay!'
                    : profile?.trained
                      ? `✅ Giọng của bạn ("${escHtml(profile.name)}") đã sẵn sàng phát ngay trên cả Điện thoại & Máy tính!`
                      : `🎙️ Đã thu ${doneCoreCount}/9 mẫu giọng — Bấm nút lớn ở trên để thu đủ 10 bước rồi lưu thành gói .zip!`}
                </div>
                <p id="mod55-train-status-line" class="text-[11px] text-zinc-300">
                  ${profile?.trained
                    ? 'Hồ sơ giọng của bạn đã sẵn sàng sử dụng trên cả điện thoại và máy tính!'
                    : 'Chỉ cần thu đủ 9 câu mẫu, máy sẽ tự học giọng của bạn và tải tệp .zip về để dùng ở bất cứ đâu.'}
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
              <span id="mod55-live-timer" class="font-mono text-amber-300">0.0s</span>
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
                        ${flatWarn ? '⚠️ Giọng hơi đều, thử đọc nhấn nhá hơn' : '✨ Giọng đọc rất sống động · Nghe rõ & sạch tiếng'}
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
          <h3 class="text-xs sm:text-sm font-bold text-fuchsia-200">✨ Thêm câu mẫu riêng của bạn (bổ sung giọng nhân vật / tình huống đặc biệt)</h3>
          <div class="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <input type="text" id="mod55-custom-title" placeholder="Tên kiểu giọng (VD: Giọng phản diện lạnh lùng)" class="px-3 py-2 min-h-[38px] rounded-xl bg-zinc-950 border border-zinc-700 text-xs text-zinc-100" />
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
          title: title || 'Kiểu giọng riêng',
          text,
          coach: 'Đọc đúng sắc thái đặc trưng bạn muốn Giọng Đăng ghi nhớ.',
        });
        await NS.giongDangAudio.vault.saveProfile(prof);
        this.profiles = await NS.giongDangAudio.vault.listProfiles();
        this.toast('✅ Đã thêm câu mẫu riêng!', 'success');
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
            if (timerEl) timerEl.textContent = `${t.elapsedSec}s`;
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
        this.toast('⏳ Đang lọc tạp âm và kiểm tra độ rõ của đoạn thu...', 'info', 2200);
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
        this.toast(`✅ Đã nạp mẫu "${file.name}" (${analyzed.durationSec} giây)!`, 'success');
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

              <!-- v228: Khung trạng thái & nút Bật Máy Chủ GPU Miễn Phí (Colab · Mobile & PC) + Bộ Đọc Trên Máy -->
              <div id="mod55-sidecar-quick-bar" data-at-id="mod55-sidecar-quick-bar" class="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-xl border ${this.sidecarStatus?.ok ? 'border-emerald-500/45 bg-emerald-950/25' : this.batDetectedOnMachine ? 'border-sky-500/45 bg-sky-950/25' : 'border-amber-500/35 bg-amber-950/20'}">
                <div class="text-[11px] text-zinc-200 leading-snug flex-1 min-w-[200px]">
                  ${this.sidecarStatus?.ok
                    ? `<strong class="text-emerald-300">✅ ${this.sidecarStatus?.colab_gpu_mode || String(this.prefs?.sidecarUrl || '').includes('trycloudflare.com') ? 'Máy Chủ GPU Miễn Phí (Colab / Cầu nối) Đang Bật' : 'Bộ Đọc Giọng Thật Trên Máy Tính Đang Bật'} (${escHtml(this.sidecarStatus?.gpu || 'Siêu tốc')})</strong>${Number(this.sidecarStatus?.sidecar_private_mb || this.sidecarStatus?.sidecar_rss_mb || 0) > 0 ? `<div class="text-[10.5px] text-emerald-200/80 mt-0.5">💾 RAM Trạm Đọc: ${Number(this.sidecarStatus.sidecar_private_mb || this.sidecarStatus.sidecar_rss_mb).toFixed(0)} / ${Math.round(Number(this.sidecarStatus.ram_cap_1_12_mb || 1328))} MB · Giải mã: ${escHtml(this.sidecarStatus.mp3_decoder || 'in-memory')}</div>` : ''}`
                    : this.batDetectedOnMachine
                      ? `<strong class="text-sky-200">⚡ Muốn đọc giọng thật 95% trên cả Điện thoại lẫn Máy tính không cần cài nặng?</strong> Dùng Máy Chủ GPU Miễn Phí (Google Colab) hoặc bật Bộ Đọc Trên Máy.`
                      : `<strong class="text-amber-200">☁️ Không cần cài 2,7 GB! Bấm nút xanh để bật Máy Chủ GPU Miễn Phí (Google Colab)</strong> — chạy giọng thật siêu tốc cho cả Điện thoại &amp; PC!`}
                </div>
                <div class="flex flex-wrap items-center gap-1.5">
                  <button type="button" id="btn-mod55-open-colab-gpu" data-at-id="mod55-open-colab-gpu" class="px-3 py-1.5 min-h-[34px] rounded-lg bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-zinc-950 text-xs font-bold cursor-pointer whitespace-nowrap shadow">☁️ Máy Chủ GPU Miễn Phí (Colab · Mobile &amp; PC)</button>
                  <button type="button" id="btn-mod55-download-full-voice-27gb" data-at-id="mod55-download-full-voice-27gb" class="px-3 py-1.5 min-h-[34px] rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold cursor-pointer whitespace-nowrap shadow" title="Tùy chọn: Tải trọn bộ ~2,7 GB trình xử lý giọng nói chạy trực tiếp trên PC, luôn tự cập nhật bản mới nhất">📦 Tải Trình Giọng Nói (~2,7 GB · Mới nhất)</button>
                  <button type="button" id="btn-mod55-oneclick-bat" data-at-id="mod55-oneclick-bat" class="px-3 py-1.5 min-h-[34px] rounded-lg ${this.sidecarStatus?.ok ? 'bg-zinc-800 hover:bg-zinc-700 text-emerald-200 border border-emerald-500/45' : 'bg-amber-500 hover:bg-amber-400 text-zinc-950'} text-xs font-bold cursor-pointer whitespace-nowrap transition-transform">
                    ${this.sidecarStatus?.ok ? '🔄 Kiểm tra kết nối' : this.batDetectedOnMachine ? '🚀 Bật Bộ Đọc PC' : '📥 Tải Bộ Đọc PC'}
                  </button>
                  ${!this.sidecarStatus?.ok && this.batDetectedOnMachine ? `<button type="button" id="btn-mod55-redownload-bat" class="px-2.5 py-1.5 min-h-[34px] rounded-lg bg-zinc-800 hover:bg-zinc-700 border border-zinc-600 text-zinc-200 text-[11px] font-bold cursor-pointer whitespace-nowrap" title="Tải lại bản mới nhất">📥 Tải bản mới</button>` : ''}
                </div>
              </div>

              <!-- Thanh phát & tải xuống đặt ngay dưới khung nhập văn bản để 1 chạm đọc liền -->
              <div id="mod55-reader-playback-bar" data-at-id="mod55-reader-playback-bar" class="rounded-xl border border-violet-500/35 bg-zinc-950/75 p-2.5 space-y-2">
                <div class="flex flex-wrap items-center justify-between gap-2">
                  <label class="flex items-center gap-2 text-xs text-emerald-200 font-semibold cursor-pointer">
                    <input type="checkbox" id="chk-mod55-strict-real-voice" ${this.prefs.strictRealVoiceOnly !== false ? 'checked' : ''} class="rounded accent-emerald-500" />
                    <span>🔒 Luôn dùng giọng của bạn (không tự đổi giọng máy)</span>
                  </label>
                  <label class="flex items-center gap-2 text-xs text-zinc-300 cursor-pointer">
                    <input type="checkbox" id="chk-mod55-ai-director" ${this.prefs.useAiProsodyDirector ? 'checked' : ''} class="rounded accent-violet-500" />
                    <span>Tự điều chỉnh cảm xúc giọng đọc</span>
                  </label>
                </div>
                <div class="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-zinc-800/80">
                  <label id="lbl-mod55-role-emotion-9" data-at-id="chk-mod55-role-emotion-9" class="flex items-center gap-2 text-xs text-cyan-200 cursor-pointer">
                    <input type="checkbox" id="chk-mod55-role-emotion-9" ${this.prefs.enableRoleAndEmotionAnchors !== false ? 'checked' : ''} class="rounded accent-cyan-400" />
                    <span>🎭 Tự phân vai thoại &amp; chọn sắc thái từ 9 mẫu thu</span>
                  </label>
                  <label id="lbl-mod55-auto-qa" data-at-id="chk-mod55-auto-qa" class="flex items-center gap-2 text-xs text-amber-200 cursor-pointer">
                    <input type="checkbox" id="chk-mod55-auto-qa" ${this.prefs.enableChunkAutoQa !== false ? 'checked' : ''} class="rounded accent-amber-400" />
                    <span>🛡️ Tự kiểm lỗi nuốt chữ &amp; khoảng trống</span>
                  </label>
                </div>
                ${this.lastUsedEngineLabel ? `<div class="text-[11px] font-bold text-sky-300">🔊 Đang đọc bằng: ${escHtml(this.lastUsedEngineLabel)}</div>` : ''}

                <!-- v220: Gọn nút phát — chỉ hiện 2 nút chọn loại giọng; bấm vào mới mở khung chọn Nghe từ đầu / Chọn câu #n khóa cứng đúng giọng đã chọn -->
                <div class="flex flex-wrap items-center gap-2" style="flex-wrap:wrap!important;overflow-x:visible!important;">
                  <button type="button" id="btn-mod55-speak-now" data-at-id="mod55-speak-now" class="flex-1 sm:flex-initial px-4 py-2 min-h-[40px] rounded-xl bg-gradient-to-r from-violet-600 to-fuchsia-600 hover:from-violet-500 hover:to-fuchsia-500 text-white text-xs sm:text-sm font-bold cursor-pointer shadow-lg">🎙️ Đọc Bằng Giọng Của Bạn</button>
                  <button type="button" id="btn-mod55-ai-script-assistant" data-ai-prompt-cta="true" data-at-id="btn-mod55-ai-script-assistant" class="px-3 py-2 min-h-[40px] rounded-xl bg-gradient-to-r from-cyan-600 to-indigo-600 hover:from-cyan-500 hover:to-indigo-500 text-white text-xs font-extrabold cursor-pointer shadow">🎬 Biên tập kịch bản AI (6 ngôn ngữ)</button>
                  <button type="button" id="btn-mod55-open-jobs-drawer" data-at-id="btn-mod55-open-jobs-drawer" class="px-3 py-2 min-h-[40px] rounded-xl bg-zinc-800 hover:bg-zinc-700 border border-cyan-500/50 text-cyan-200 text-xs font-bold cursor-pointer">📋 Đa tác vụ &amp; Kho Audio</button>
                  <button type="button" id="btn-mod55-speak-system-ai" data-at-id="mod55-speak-system-ai" class="px-3 py-2 min-h-[40px] rounded-xl bg-amber-600/25 hover:bg-amber-600/40 border border-amber-400/60 text-amber-100 text-xs font-bold cursor-pointer" title="Đọc liền lập tức bằng giọng AI hệ thống không cần chờ xử lý">🤖 Giọng AI Hệ Thống (Đọc ngay)</button>
                  <button type="button" id="btn-mod55-preview-plan" data-at-id="mod55-analyze-prosody" class="px-3 py-2 min-h-[40px] rounded-xl bg-zinc-800 hover:bg-zinc-700 border border-zinc-600 text-zinc-100 text-xs font-bold cursor-pointer">🎬 Xem cách ngắt nghỉ từng câu</button>
                  <button type="button" id="btn-mod55-speak-temp-ai" data-at-id="mod55-speak-temp-ai" class="px-3 py-2 min-h-[40px] rounded-xl bg-zinc-800 hover:bg-zinc-700 border border-amber-500/45 text-amber-200 text-xs font-bold cursor-pointer" title="Nghe tạm bằng giọng có sẵn khi chưa kết nối bộ đọc trên máy">🔊 Nghe giọng mẫu</button>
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
                  <select id="mod55-reader-lang" data-gd-lang-picker="true" data-gd-source-module="mod55_reader" data-at-id="mod55-reader-lang" class="w-full px-2.5 py-1.5 min-h-[36px] rounded-xl bg-zinc-950 border border-zinc-700 text-xs font-bold text-zinc-100">
                    ${langs.map((l) => `<option value="${escHtml(l.code)}" ${l.code === this.readerLang ? 'selected' : ''}>${l.flag} ${escHtml(l.label)}</option>`).join('')}
                  </select>
                  <div id="mod55-reader-lang-mismatch" data-gd-lang-mismatch-banner="true" class="hidden mt-1 items-center justify-between gap-1.5 px-2 py-1 rounded-lg bg-amber-950/70 border border-amber-400/60 text-[10.5px] text-amber-100 font-semibold"></div>
                </div>
                <div>
                  <label class="block text-[11px] font-bold text-zinc-400 mb-1">Sắc thái giọng đọc</label>
                  <select id="mod55-reader-preset" class="w-full px-2.5 py-1.5 min-h-[36px] rounded-xl bg-zinc-950 border border-zinc-700 text-xs font-bold text-zinc-100">
                    <option value="auto" ${this.readerModePreset === 'auto' ? 'selected' : ''}>✨ Tự động điều chỉnh cảm xúc (Khuyên dùng)</option>
                    ${presets.map(([k, v]) => `<option value="${escHtml(k)}" ${this.readerModePreset === k ? 'selected' : ''}>${escHtml(v.label)}</option>`).join('')}
                  </select>
                </div>
                <div>
                  <label class="block text-[11px] font-bold text-zinc-400 mb-1">⚡ Tốc độ đọc: <span id="mod55-speed-val" data-bi-vp-speed-val class="text-cyan-300">${Number(window.BiVoicePrefs?.getSpeed?.() ?? this.prefs.speed ?? 1.05).toFixed(2)}x</span></label>
                  <input type="range" id="mod55-speed-slider" data-bi-vp-speed-range min="0.60" max="1.80" step="0.05" value="${Number(window.BiVoicePrefs?.getSpeed?.() ?? this.prefs.speed ?? 1.05).toFixed(2)}" class="w-full accent-cyan-400 mt-1.5" />
                </div>
                <div>
                  <label class="block text-[11px] font-bold text-amber-300 mb-1">🎭 Độ nhấn nhá: <span id="mod55-emphasis-val" data-bi-vp-emp-val class="text-amber-200">${Number(window.BiVoicePrefs?.getEmphasis?.() ?? 60)}%</span></label>
                  <input type="range" id="mod55-emphasis-slider" data-bi-vp-emp-range min="0" max="100" step="5" value="${Number(window.BiVoicePrefs?.getEmphasis?.() ?? 60)}" class="w-full accent-amber-400 mt-1.5" />
                </div>
              </div>

              <!-- Khóa cứng vùng miền + Hơi thở tự nhiên -->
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

              <!-- Kiểm tra chất lượng giọng & chọn làm giọng mặc định toàn web -->
              ${(() => {
                const pass = profile?.acousticPassport || null;
                const fp = profile?.fingerprint || null;
                const tr = (s) => (typeof NS.i18n?.translateText === 'function' ? NS.i18n.translateText(String(s || '')) : String(s || ''));
                const cb = NS.giongDangCloudClone;
                const cCfg = profile?.cloudClone || null;
                const hasCloud = Boolean(cb?.isCloudCloneReady?.(cCfg));
                const hasLocal = Boolean(this.sidecarStatus?.ok);
                const canonicalLabel = hasCloud
                  ? `🏆 ${cb.PROVIDERS?.[cCfg.provider]?.shortLabel || cCfg.provider} (Giọng đã lưu)`
                  : hasLocal
                  ? tr('🖥️ Bộ đọc trên máy tính (Sẵn sàng)')
                  : tr('📱 Đọc trực tiếp trên điện thoại / trình duyệt');
                return `
                <div class="rounded-xl border border-cyan-500/45 bg-gradient-to-br from-cyan-950/30 via-zinc-950/90 to-violet-950/25 p-3 space-y-2.5" data-at-id="mod55-voice-analyzer-pro-card">
                  <div class="flex flex-wrap items-center justify-between gap-2">
                    <div class="space-y-0.5 min-w-0">
                      <div class="text-xs font-bold text-cyan-200">🎙️ Chất Lượng Giọng Của Bạn &amp; Giọng Mặc Định Toàn Web</div>
                      <div class="text-[11px] text-zinc-300">Chế độ đọc đang dùng: <strong class="${hasCloud || hasLocal ? 'text-emerald-300' : 'text-amber-300'}">${escHtml(canonicalLabel)}</strong></div>
                    </div>
                    <button type="button" id="btn-mod55-toggle-sitewide-canonical" data-at-id="mod55-toggle-sitewide-canonical" class="px-3 py-1.5 min-h-[34px] rounded-xl text-[11.5px] font-bold cursor-pointer whitespace-nowrap border ${this.prefs.useAsAppDefaultVoice ? 'bg-emerald-600 hover:bg-emerald-500 border-emerald-400 text-white shadow' : 'bg-zinc-800 hover:bg-zinc-700 border-zinc-600 text-zinc-200'}">
                      ${this.prefs.useAsAppDefaultVoice ? '🌐 Dùng làm giọng chính toàn web: ĐANG BẬT' : '🌐 Đặt làm giọng chính toàn web'}
                    </button>
                  </div>

                  ${pass ? `
                    <div class="grid grid-cols-2 sm:grid-cols-3 gap-1.5 text-[10.5px]">
                      <div class="p-2 rounded-lg bg-zinc-900/90 border border-zinc-800"><div class="text-zinc-400">Chất giọng</div><div class="font-bold text-emerald-300">${escHtml(tr(pass.registerLabelVi || 'Tự nhiên'))}</div></div>
                      <div class="p-2 rounded-lg bg-zinc-900/90 border border-zinc-800"><div class="text-zinc-400">Tốc độ nói tự nhiên</div><div class="font-bold text-sky-300">${pass.speakingRateSps || 4.2} tiếng/giây</div></div>
                      <div class="p-2 rounded-lg bg-zinc-900/90 border border-zinc-800"><div class="text-zinc-400">Độ rõ &amp; sạch tiếng</div><div class="font-bold ${pass.overallScore >= 75 ? 'text-emerald-300' : 'text-amber-300'}">${pass.overallScore}/100 điểm</div></div>
                    </div>
                  ` : `
                    <div class="text-[11px] text-zinc-300">
                      ${fp ? escHtml(tr(`Đã có ${fp.clipCount || this.clips.length} đoạn thu mẫu. Bấm nút bên dưới để kiểm tra độ rõ của giọng và xuất file giọng chuẩn.`)) : 'Hãy nhập tệp giọng .zip hoặc thu mẫu để kiểm tra chất lượng giọng của bạn.'}
                    </div>
                  `}

                  <div class="flex flex-wrap items-center gap-1.5">
                    <button type="button" id="btn-mod55-run-deep-analysis" data-at-id="mod55-run-deep-analysis" class="px-3 py-1.5 min-h-[34px] rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-[11.5px] font-bold cursor-pointer">🔍 Kiểm tra chất lượng giọng</button>
                    <button type="button" id="btn-mod55-export-master-elevenlabs" data-at-id="mod55-export-master-elevenlabs" class="px-3 py-1.5 min-h-[34px] rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-[11.5px] font-bold cursor-pointer">📥 Tải file giọng chuẩn (.WAV)</button>
                    ${pass?.voiceDesignPrompt ? `<button type="button" id="btn-mod55-copy-voice-prompt" data-ai-prompt-cta="true" class="px-2.5 py-1.5 min-h-[34px] rounded-lg bg-zinc-800 hover:bg-zinc-700 border border-zinc-600 text-zinc-200 text-[11px] font-bold cursor-pointer">📋 Chép mô tả giọng</button>` : ''}
                    ${this.clips.length ? `<button type="button" id="btn-mod55-ab-play-orig" class="px-2.5 py-1.5 min-h-[34px] rounded-lg bg-emerald-600/25 hover:bg-emerald-600/40 border border-emerald-400/50 text-emerald-200 text-[11px] font-bold cursor-pointer">🎧 Nghe lại giọng gốc của bạn</button>` : ''}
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
                    <span class="${cloudReady ? 'text-emerald-300' : 'text-fuchsia-200'}">${escHtml(cloudReady ? tr(`🏆 Dịch Vụ Đọc Giọng Chất Lượng Cao — Đã kết nối ${pMeta.shortLabel}`) : tr('🏆 Dịch Vụ Đọc Giọng Chất Lượng Cao (Tùy chọn)'))}</span>
                    <span class="text-[10.5px] px-2 py-0.5 rounded-full bg-zinc-900 border border-zinc-700 text-zinc-300">${escHtml(cloudReady ? tr('✅ Đã sẵn sàng') : tr('⚙️ Cài đặt 1 lần'))}</span>
                  </summary>
                  <div class="pt-2 space-y-2 text-xs border-t border-zinc-800/80">
                    <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <div>
                        <label class="block text-[10.5px] font-bold text-zinc-400 mb-1">Cách đọc ưu tiên</label>
                        <select id="mod55-engine-mode" data-at-id="mod55-engine-mode" class="w-full px-2.5 py-1.5 min-h-[34px] rounded-lg bg-zinc-950 border border-zinc-700 text-xs font-bold text-zinc-100">
                          <option value="auto" ${(this.prefs.voiceEngineMode || 'auto') === 'auto' ? 'selected' : ''}>✨ Tự động chọn cách đọc tốt nhất (Khuyên dùng)</option>
                          <option value="local_48khz" ${this.prefs.voiceEngineMode === 'local_48khz' ? 'selected' : ''}>🖥️ Đọc bằng máy tính cá nhân (Chất lượng cao, miễn phí)</option>
                          <option value="mobile_locked_acoustic" ${this.prefs.voiceEngineMode === 'mobile_locked_acoustic' ? 'selected' : ''}>📱 Đọc trực tiếp trên điện thoại / trình duyệt</option>
                          <option value="elevenlabs" ${this.prefs.voiceEngineMode === 'elevenlabs' ? 'selected' : ''}>🏆 Dịch vụ giọng đọc ElevenLabs</option>
                          <option value="fish_audio" ${this.prefs.voiceEngineMode === 'fish_audio' ? 'selected' : ''}>🐟 Dịch vụ giọng đọc Fish Audio</option>
                          <option value="cartesia" ${this.prefs.voiceEngineMode === 'cartesia' ? 'selected' : ''}>⚡ Dịch vụ giọng đọc Cartesia</option>
                          <option value="gemini_voices" ${this.prefs.voiceEngineMode === 'gemini_voices' ? 'selected' : ''}>✨ Dịch vụ giọng đọc Google Gemini</option>
                          <option value="offline_wasm" ${this.prefs.voiceEngineMode === 'offline_wasm' ? 'selected' : ''}>📶 Đọc không cần mạng</option>
                        </select>
                      </div>
                      <div>
                        <label class="block text-[10.5px] font-bold text-zinc-400 mb-1">Dịch vụ giọng đọc trực tuyến</label>
                        <select id="mod55-cloud-provider" class="w-full px-2.5 py-1.5 min-h-[34px] rounded-lg bg-zinc-950 border border-zinc-700 text-xs font-bold text-zinc-100">
                          <option value="elevenlabs" ${pId === 'elevenlabs' ? 'selected' : ''}>🏆 ElevenLabs (Giọng tự nhiên nhất)</option>
                          <option value="fish_audio" ${pId === 'fish_audio' ? 'selected' : ''}>🐟 Fish Audio (Tốt cho tiếng Việt)</option>
                          <option value="cartesia" ${pId === 'cartesia' ? 'selected' : ''}>⚡ Cartesia (Phản hồi nhanh)</option>
                          <option value="gemini_voices" ${pId === 'gemini_voices' ? 'selected' : ''}>✨ Google Gemini Voices</option>
                        </select>
                      </div>
                    </div>

                    <div class="grid grid-cols-1 sm:grid-cols-12 gap-2 items-end">
                      <div class="sm:col-span-5">
                        <label class="block text-[10.5px] font-bold text-zinc-400 mb-1">${escHtml(tr(`Mã kết nối ${pMeta.shortLabel} (chỉ lưu trên máy bạn)`))} · <a href="${escHtml(pMeta.docsUrl)}" target="_blank" rel="noopener noreferrer" class="text-sky-400 underline">${escHtml(tr('Lấy mã'))}</a></label>
                        <input id="mod55-cloud-apikey" type="password" value="${escHtml(curKey)}" placeholder="${escHtml(tr(`Dán mã kết nối ${pMeta.shortLabel}...`))}" class="w-full px-2.5 py-1.5 min-h-[34px] rounded-lg bg-zinc-950 border border-zinc-700 text-xs text-zinc-100" />
                      </div>
                      <div class="sm:col-span-4">
                        <label class="block text-[10.5px] font-bold text-zinc-400 mb-1">Mã hồ sơ giọng đã tạo</label>
                        <input id="mod55-cloud-voiceid" type="text" value="${escHtml(activeVid)}" placeholder="Tự điền khi tạo xong hoặc dán mã..." class="w-full px-2.5 py-1.5 min-h-[34px] rounded-lg bg-zinc-950 border border-zinc-700 text-xs font-mono text-emerald-200" />
                      </div>
                      <div class="sm:col-span-3">
                        <label class="block text-[10.5px] font-bold text-zinc-400 mb-1">Phiên bản giọng đọc</label>
                        <select id="mod55-cloud-model" class="w-full px-2 py-1.5 min-h-[34px] rounded-lg bg-zinc-950 border border-zinc-700 text-[11px] font-bold text-zinc-100">
                          ${(pMeta.models || []).map((m) => `<option value="${escHtml(m.id)}" ${m.id === activeModel ? 'selected' : ''}>${escHtml(m.label)}</option>`).join('')}
                        </select>
                      </div>
                    </div>

                    <div class="flex flex-wrap items-center gap-1.5">
                      <button type="button" id="btn-mod55-cloud-clone-now" data-at-id="mod55-cloud-clone-now" class="px-3 py-1.5 min-h-[34px] rounded-lg bg-fuchsia-600 hover:bg-fuchsia-500 text-white text-[11.5px] font-bold cursor-pointer">${this.cloudCloneBusy ? '⏳ Đang tạo giọng...' : `✨ Gửi ${this.clips.length} đoạn mẫu để tạo giọng`}</button>
                      <button type="button" id="btn-mod55-cloud-list-voices" class="px-3 py-1.5 min-h-[34px] rounded-lg bg-zinc-800 hover:bg-zinc-700 border border-zinc-600 text-zinc-100 text-[11.5px] font-bold cursor-pointer">📋 Xem giọng đã có</button>
                      <button type="button" id="btn-mod55-cloud-save-cfg" class="px-3 py-1.5 min-h-[34px] rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11.5px] font-bold cursor-pointer">💾 Lưu cài đặt</button>
                      <button type="button" id="btn-mod55-predownload-offline-wasm" data-at-id="mod55-predownload-offline-wasm" class="px-3 py-1.5 min-h-[34px] rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-[11.5px] font-bold cursor-pointer">📥 Tải gói đọc tiếng Việt ngoại tuyến</button>
                    </div>

                    ${this.cloudVoicesList.length ? `
                      <div class="flex flex-wrap items-center gap-1.5 pt-1">
                        <span class="text-[10.5px] text-zinc-400 font-bold">Chọn nhanh giọng trên tài khoản (${this.cloudVoicesList.length}):</span>
                        <select id="mod55-cloud-voice-picker" class="flex-1 min-w-[200px] px-2.5 py-1.5 rounded-lg bg-zinc-950 border border-emerald-500/45 text-xs text-emerald-200 font-bold">
                          <option value="">-- Chọn 1 giọng để dùng --</option>
                          ${this.cloudVoicesList.map((v) => `<option value="${escHtml(v.voiceId)}" ${v.voiceId === activeVid ? 'selected' : ''}>${v.isCloned ? '⭐ ' : ''}${escHtml(v.name)}</option>`).join('')}
                        </select>
                      </div>
                    ` : ''}

                    ${pId === 'elevenlabs' ? `
                      <div class="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1 p-2 rounded-lg bg-zinc-950/75 border border-zinc-800">
                        <div>
                          <label class="block text-[10px] font-bold text-zinc-400">Độ ổn định giọng: <span id="mod55-el-stab-v" class="text-violet-300">${Math.round((vs.stability ?? 0.48) * 100)}%</span></label>
                          <input type="range" id="mod55-el-stab" min="0.1" max="0.95" step="0.05" value="${vs.stability ?? 0.48}" class="w-full accent-violet-500" />
                        </div>
                        <div>
                          <label class="block text-[10px] font-bold text-zinc-400">Độ giống giọng thật: <span id="mod55-el-sim-v" class="text-emerald-300">${Math.round((vs.similarity_boost ?? 0.85) * 100)}%</span></label>
                          <input type="range" id="mod55-el-sim" min="0.3" max="1.0" step="0.05" value="${vs.similarity_boost ?? 0.85}" class="w-full accent-emerald-500" />
                        </div>
                        <div>
                          <label class="block text-[10px] font-bold text-zinc-400">Độ biểu cảm: <span id="mod55-el-style-v" class="text-amber-300">${Math.round((vs.style ?? 0.18) * 100)}%</span></label>
                          <input type="range" id="mod55-el-style" min="0" max="0.85" step="0.05" value="${vs.style ?? 0.18}" class="w-full accent-amber-500" />
                        </div>
                      </div>
                    ` : ''}
                  </div>
                </details>`;
              })()}
            </div>
          </div>

          <!-- Cột Phải: Cách Ngắt Nghỉ & Theo Dõi Từng Câu Đang Đọc -->
          <div class="lg:col-span-5">
            <div class="rounded-2xl border border-zinc-800 bg-zinc-900/90 p-3.5 space-y-2.5 h-full">
              <div class="flex items-center justify-between gap-2">
                <h3 class="text-xs sm:text-sm font-bold text-amber-200">🎬 Cách Ngắt Nghỉ &amp; Nhịp Đọc Từng Câu</h3>
                <span id="mod55-plan-count" class="text-[11px] text-zinc-400">${this.lastPlan.length} đoạn đọc</span>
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
                  : '<div class="p-6 text-center rounded-xl border border-dashed border-zinc-800 text-xs text-zinc-400">Bấm "🎬 Xem cách ngắt nghỉ" hoặc "▶️ Đọc Ngay" để hệ thống chia đoạn nghỉ hơi và nhấn giọng tự nhiên từng câu!</div>'}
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
        const v = Number(ev.target.value) || 1.05;
        this.savePrefs({ speed: v });
        window.BiVoicePrefs?.setSpeed?.(v, 'mod55');
        NS.giongDangOrchestrator?.setSpeed?.(v);
        const lbl = body.querySelector('#mod55-speed-val');
        if (lbl) lbl.textContent = `${v.toFixed(2)}x`;
      });
      body.querySelector('#mod55-emphasis-slider')?.addEventListener('input', (ev) => {
        const emp = Number(ev.target.value);
        window.BiVoicePrefs?.setEmphasis?.(emp, 'mod55');
        const lbl = body.querySelector('#mod55-emphasis-val');
        if (lbl) lbl.textContent = `${Math.round(emp)}%`;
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
      try {
        NS.giongDangLangPicker?.bindWithin?.(body, {
          sourceModule: 'mod55_reader',
          getTextFn: () => String(this.readerText || ''),
          onChange: (nextLang) => {
            this.readerLang = nextLang;
          },
        });
        body.querySelector('#mod55-reader-textarea')?.addEventListener('input', () => {
          body.querySelector('#mod55-reader-lang')?._refreshMismatch?.();
        });
      } catch (_eM55Lp) {}
      body.querySelector('#mod55-breath-slider')?.addEventListener('input', (ev) => {
        const b = Math.max(0, Math.min(1, Number(ev.target.value)));
        this.savePrefs({ breathLevel: b });
        const lbl = body.querySelector('#mod55-breath-val');
        if (lbl) lbl.textContent = `${Math.round(b * 100)}%`;
      });
      body.querySelector('#btn-mod55-open-colab-gpu')?.addEventListener('click', () => {
        this.openColabFreeGpuModal();
      });
      body.querySelector('#btn-mod55-download-full-voice-27gb')?.addEventListener('click', () => {
        this.downloadLatestVoiceEngineFullBundle();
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
      body.querySelector('#chk-mod55-role-emotion-9')?.addEventListener('change', (ev) => {
        this.savePrefs({ enableRoleAndEmotionAnchors: Boolean(ev.target.checked) });
      });
      body.querySelector('#chk-mod55-auto-qa')?.addEventListener('change', (ev) => {
        this.savePrefs({ enableChunkAutoQa: Boolean(ev.target.checked) });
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
        this.toast('🔬 Đang kiểm tra chất lượng âm thanh và độ rõ của giọng nói...', 'info', 2800);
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
        this.toast(`✅ Đã kiểm tra xong chất lượng giọng nói (${passport.overallScore}/100 điểm)!`, 'success', 4800);
        this.renderActiveTab();
      });
      body.querySelector('#btn-mod55-export-master-elevenlabs')?.addEventListener('click', async () => {
        if (!this.clips.length) {
          this.toast('⚠️ Chưa có clip mẫu nào để đóng gói Master WAV.', 'warning');
          return;
        }
        if (!NS.giongDangVoiceAnalyzerPro?.buildMasterReferencePack) return;
        this.toast('🎚️ Đang lọc tạp âm và ghép thành file giọng chuẩn (.WAV)...', 'info', 3000);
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
        this.toast(`✅ Đã tải xong file giọng chuẩn (${pack.masterDurationSec} giây · ghép từ ${pack.includedAnchors.length} đoạn sạch nhất)!`, 'success', 7000);
        this.renderActiveTab();
      });
      body.querySelector('#btn-mod55-open-jobs-drawer')?.addEventListener('click', () => {
        NS.giongDangJobsDrawer?.openDrawer?.('active');
      });
      body.querySelector('#btn-mod55-ai-script-assistant')?.addEventListener('click', async () => {
        const text = String(this.readerText || '').trim();
        if (!text) {
          this.toast('⚠️ Vui lòng nhập hoặc nạp văn bản trước khi mở Trợ lý Đạo diễn AI.', 'warning');
          return;
        }
        await NS.giongDangAiScript?.openAssistantModal?.({
          sourceModule: 'mod55_reader',
          docId: 'mod55_reader_doc',
          title: 'Phòng Đọc Giọng Đăng (Mod 55)',
          rawText: text,
          lang: this.readerLang || 'vi',
          contextType: 'voice_studio',
          phoneticMode: 'A',
          onComplete: (res) => {
            this.readerLang = res.lang || this.readerLang;
            this.runReaderPlayback(false, {
              overrideText: res.compiledScript,
              hasAiScript: true,
              phoneticMode: res.phoneticMode || 'A',
              skipPreSynthesisGate: true,
            });
          },
        });
      });

      body.querySelector('#btn-mod55-copy-voice-prompt')?.addEventListener('click', async () => {
        const prof = this.getActiveProfile();
        const pass = prof?.acousticPassport;
        if (!pass) return;
        const promptTxt =
          pass.geminiCoachPrompt ||
          NS.giongDangVoiceAnalyzerPro?.buildGeminiVoiceCoachPrompt?.(pass, prof?.name || 'Giọng Đăng') ||
          pass.voiceDesignPrompt ||
          '';
        if (!promptTxt) return;
        if (NS.geminiBridge?.copyPromptAndOpenGemini) {
          await NS.geminiBridge.copyPromptAndOpenGemini(promptTxt, {
            toastMsg: '✅ Đã chép Hồ sơ phân tích giọng (12 chỉ số)! Đang mở Gemini để bạn dán...',
          });
          return;
        }
        const copied = Boolean(await NS.geminiBridge?.copyTextToClipboard?.(promptTxt));
        const skipOpen = Boolean(NS.geminiBridge?.isCopyOnlyNoNewTab?.());
        this.toast(
          copied
            ? (skipOpen ? '✅ Đã chép Hồ sơ phân tích giọng (không mở cửa sổ Gemini mới)!' : '✅ Đã chép Hồ sơ phân tích giọng!')
            : 'ℹ️ Hãy dán hồ sơ giọng sang Gemini.',
          copied ? 'success' : 'info',
          3600
        );
        if (!skipOpen) {
          try { global.open('https://gemini.google.com/app', '_blank', 'noopener,noreferrer'); } catch (_eOp) {}
        }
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
          this.toast('✅ Đã lưu cài đặt giọng đọc bảo mật ngay trên máy bạn!', 'success', 3600);
          this.renderActiveTab();
        }
      };
      body.querySelector('#btn-mod55-cloud-save-cfg')?.addEventListener('click', () => persistCloudPanelSettings(true));
      body.querySelector('#btn-mod55-predownload-offline-wasm')?.addEventListener('click', async () => {
        const btn = body.querySelector('#btn-mod55-predownload-offline-wasm');
        if (!NS.giongDangOfflineWasm?.predownloadOfflineModel) return;
        if (btn) {
          btn.disabled = true;
          btn.textContent = '⏳ Đang tải gói đọc tiếng Việt ngoại tuyến...';
        }
        try {
          const res = await NS.giongDangOfflineWasm.predownloadOfflineModel(this.readerLang || 'vi', (p) => {
            if (btn) btn.textContent = `📥 Đang tải gói ngoại tuyến (${p.pct || 0}%)...`;
            const el = document.getElementById('mod55-synth-status');
            if (el) el.textContent = p.label || '';
          });
          if (res.ok) {
            this.savePrefs({ voiceEngineMode: 'offline_wasm' });
            this.toast('✅ Đã tải xong gói đọc tiếng Việt ngoại tuyến! Từ giờ bạn có thể nghe bài dài miễn phí không cần mạng.', 'success', 5500);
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
        this.statusMsg = '🎬 Đang chia đoạn nghỉ hơi & nhịp đọc từng câu...';
        this.renderActiveTab();
        this.lastPlan = await NS.giongDangDirector.buildProsodyPlan(this.readerText, {
          lang: this.readerLang,
          modePreset: this.readerModePreset,
          useAiDirector: this.prefs.useAiProsodyDirector,
        });
        this.statusMsg = `✅ Đã chia xong ${this.lastPlan.length} đoạn đọc tự nhiên!`;
        this.renderActiveTab();
      });

      body.querySelector('#btn-mod55-speak-now')?.addEventListener('click', () => {
        const now = Date.now();
        if (now - (this._lastSpeakClickAt || 0) < 300) return;
        this._lastSpeakClickAt = now;
        const txt = String(this.readerText || '').trim();
        if (!txt) return this.toast('⚠️ Vui lòng nhập hoặc nạp văn bản trước khi đọc.', 'warning');
        this.openSpeakStartChoiceModal('giongdang');
      });
      body.querySelector('#btn-mod55-speak-system-ai')?.addEventListener('click', () => {
        const now = Date.now();
        if (now - (this._lastSpeakClickAt || 0) < 300) return;
        this._lastSpeakClickAt = now;
        const txt = String(this.readerText || '').trim();
        if (!txt) return this.toast('⚠️ Vui lòng nhập hoặc nạp văn bản trước khi đọc.', 'warning');
        this.openSpeakStartChoiceModal('system_ai');
      });
      body.querySelector('#btn-mod55-speak-temp-ai')?.addEventListener('click', () => {
        const now = Date.now();
        if (now - (this._lastSpeakClickAt || 0) < 350) return;
        this._lastSpeakClickAt = now;
        this.runReaderPlayback(true);
      });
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
        return this.toast('⚠️ Bạn chưa thu mẫu âm thanh nào. Hãy thu ít nhất 3–9 mẫu giọng trước!', 'warning');
      }

      const statusEl = document.getElementById('mod55-train-status-line');
      if (statusEl) {
        statusEl.textContent = '⏳ Bước 1/3: Đang xử lý 9 đoạn ghi âm và tạo hồ sơ giọng nói của bạn...';
      }
      this.toast('⏳ Đang xử lý các đoạn ghi âm và tạo hồ sơ giọng nói của bạn...', 'info', 3400);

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
          this.toast('🔍 Đang hoàn tất xử lý hồ sơ giọng trước khi đóng gói tệp .zip...', 'info', 2600);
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
        // v220: Xóa sạch bộ đệm speaker embedding cũ trong localStorage ngay khi nhập .giongdang.zip mới!
        try {
          global.localStorage?.removeItem(`gd_ov2_emb_${savedProf.id}`);
          global.localStorage?.removeItem('gd_ov2_emb_voice_giongdang_primary');
          global.localStorage?.removeItem('gd_ov2_emb_default');
        } catch (_eClrEmb) {}
        if (parsed.needsV3Reexport) {
          this.toast(
            '✨ Đã tự nâng cấp tạm gói giọng cũ lên chuẩn mới v220! Bạn nên bấm "Lưu & Xuất tệp .giongdang.zip mới" để giữ trọn chất giọng trầm ấm & ngữ điệu mượt nhất.',
            'warning',
            7800
          );
        }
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
          `✅ Đã nhập thành công: ${this.lastImportedFileName} (${parsed.clips.length} mẫu giọng)!`,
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
            const totalPages = Math.max(1, Number(pdf.numPages || 1));
            const pages = [];
            if (totalPages > 20) {
              this.toast(`📖 Đang đọc trọn vẹn ${totalPages} trang PDF (không cắt bớt trang nào)...`, 'info', 4500);
            }
            for (let p = 1; p <= totalPages; p += 1) {
              const page = await pdf.getPage(p);
              const tc = await page.getTextContent();
              pages.push(tc.items.map((it) => it.str).join(' '));
              if (p % 10 === 0 && p < totalPages) {
                await new Promise((r) => setTimeout(r, 0));
              }
            }
            extracted = pages.join('\n\n');
          }
        }
        if (!extracted.trim()) {
          this.toast('⚠️ Không trích xuất được chữ từ tệp này (nếu là ảnh chụp, hãy dùng Đọc chữ từ ảnh ở ĐăngLovePDF trước).', 'warning', 4200);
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
          return String(el?.innerText || '').trim();
        }
        if (kind === 'news') {
          const el =
            document.querySelector('#modal-mod50-wisdom-studio article, #mod50-summary-body, #mod50-feed-list') ||
            document.getElementById('modal-mod50-wisdom-studio');
          return String(el?.innerText || '').trim();
        }
      } catch (_e) {}
      return '';
    }

    _updatePlanDomInPlace() {
      try {
        const countEl = document.getElementById('mod55-plan-count');
        if (countEl) countEl.textContent = `${this.lastPlan.length} đoạn đọc`;
        const listEl = document.getElementById('mod55-plan-list');
        if (!listEl) return;
        if (!this.lastPlan.length) {
          listEl.innerHTML =
            '<div class="p-6 text-center rounded-xl border border-dashed border-zinc-800 text-xs text-zinc-400">Bấm "🎬 Xem cách ngắt nghỉ" hoặc "▶️ Đọc Ngay" để hệ thống chia đoạn nghỉ hơi và nhấn giọng tự nhiên từng câu!</div>';
          return;
        }
        const previewSlice = this.lastPlan.length > 400 ? this.lastPlan.slice(0, 400) : this.lastPlan;
        const extraNote =
          this.lastPlan.length > 400
            ? `<div class="p-2.5 rounded-xl border border-cyan-500/35 bg-cyan-950/30 text-[11px] text-cyan-200 text-center">📖 Đã đóng gói đủ 100% (${this.lastPlan.length} câu, không sót chữ nào) — hiển thị trước 400 câu đầu để cuộn thật mượt.</div>`
            : '';
        listEl.innerHTML =
          previewSlice
            .map(
              (it) => `
            <div data-plan-idx="${it.index}" class="p-2.5 rounded-xl border cursor-pointer transition hover:border-cyan-400/70 ${it.index === this.activeSentenceIdx ? 'border-emerald-400 bg-emerald-950/40' : 'border-zinc-800 bg-zinc-950/75'} space-y-1">
              <div class="flex flex-wrap items-center justify-between gap-1 text-[10.5px]">
                <span class="px-2 py-0.5 rounded-full bg-violet-500/20 text-violet-200 font-bold">#${it.index + 1} · ${escHtml(it.emotionLabel)}</span>
                <span class="text-zinc-400">Nhịp ${it.speedRatio}x · Nghỉ ${it.pauseAfterMs}ms</span>
              </div>
              <p class="text-xs text-zinc-100 leading-relaxed">${escHtml(it.text)}</p>
            </div>`
            )
            .join('') + extraNote;

        if (!listEl.dataset.seekBound) {
          listEl.dataset.seekBound = '1';
          listEl.addEventListener('click', (ev) => {
            const card = ev.target?.closest?.('[data-plan-idx]');
            if (!card) return;
            const idx = Number(card.getAttribute('data-plan-idx'));
            if (Number.isFinite(idx) && idx >= 0 && NS.giongDangOrchestrator?.getState?.().totalCount > 0) {
              NS.giongDangOrchestrator.seekToChunk(idx, true);
            }
          });
        }
      } catch (_eDom) {}
    }

    async runReaderPlayback(forceTempAi = false, runOpts = {}) {
      let text = String(runOpts.overrideText || this.readerText || '').trim();
      if (!text) {
        this.toast('⚠️ Vui lòng nhập hoặc nạp văn bản trước khi đọc.', 'warning');
        return;
      }

      let hasAiScript = Boolean(runOpts.hasAiScript);
      let phoneticMode = String(runOpts.phoneticMode || 'A').toUpperCase() === 'B' ? 'B' : 'A';
      if (!forceTempAi && !runOpts.skipPreSynthesisGate && NS.giongDangPreSynthModal?.open) {
        const gateRes = await NS.giongDangPreSynthModal.open({
          sourceModule: 'mod55_reader',
          docId: 'mod55_reader_doc',
          title: 'Phòng Đọc Giọng Đăng (Mod 55)',
          rawText: text,
          lang: this.readerLang || 'vi',
          contextType: 'voice_studio',
          phoneticMode,
        });
        if (!gateRes || gateRes.cancelled) return;
        this.readerLang = gateRes.lang || this.readerLang;
        text = gateRes.textToSpeak || text;
        hasAiScript = Boolean(gateRes.hasAiScript);
        phoneticMode = gateRes.phoneticMode || phoneticMode;
      }
      // Mở khóa WebAudio & Persistent Audio NGAY trong cử chỉ click trước mọi thao tác async!
      NS.giongDangDirector?.synth?._unlockPlaybackAudio?.();

      this.statusMsg = forceTempAi
        ? '🔊 Đang đọc tạm bằng giọng AI mẫu (theo yêu cầu)...'
        : '🎙️ Đang khởi phát trực tuyến & chuyển đổi sang GIỌNG THẬT của bạn...';
      const statusEl = document.getElementById('mod55-synth-status');
      if (statusEl) statusEl.textContent = this.statusMsg;

      // v205: Đóng gói 100% không sót câu bằng Dual-Ledger Lossless Chunker và truyền `precomputedDoc` xuống Orchestrator
      let plan = [];
      let precomputedDoc = null;
      if (NS.giongDangOrchestrator?.prepareLosslessDocument) {
        precomputedDoc = NS.giongDangOrchestrator.prepareLosslessDocument(text, this.readerLang, {
          modePreset: this.readerModePreset,
          maxChars: 240,
        });
        plan = precomputedDoc.chunks;
      } else {
        plan = await NS.giongDangDirector.buildProsodyPlan(text, {
          lang: this.readerLang,
          modePreset: this.readerModePreset,
          useAiDirector: this.prefs.useAiProsodyDirector,
        });
      }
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
        rawText: text,
        precomputedDoc,
        hasAiScript,
        phoneticMode,
        playMode: this.prefs.batchPlayMode || 'stream_when_ready',
        speedTier: this.prefs.batchSpeedTier || 'auto',
        showLoadingModal: true,
        profile,
        clips: this.clips.filter((c) => c.lang === this.readerLang || c.lang === 'vi'),
        speed: this.prefs.speed,
        lockedAccent,
        voiceSeed,
        breathLevel: Number.isFinite(Number(this.prefs.breathLevel)) ? Number(this.prefs.breathLevel) : 0.55,
        sidecarUrl: this.prefs.sidecarUrl,
        sidecarPin: this.prefs.sidecarPin || '',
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
          if (info?.cancelled) return;
          if (info?.engineLabel) {
            this.lastUsedEngineLabel = info.engineLabel;
          } else if (info?.engine) {
            this.lastUsedEngineLabel = info.engine;
          }
          if (info?.blocked) {
            this.statusMsg = `⚠️ ${info.reason}`;
            this.showSidecarOfflineActionToast(info.reason);
          } else if (info?.fallbackNote) {
            this.statusMsg = `⚡ ${info.fallbackNote}`;
            this.toast(`⚡ ${info.fallbackNote}`, 'info', 5200);
          } else if (info?.isCloned) {
            this.statusMsg = `✅ Đã đọc xong bằng giọng của bạn! Bấm Tải .WAV hoặc .MP3 để lưu lại.`;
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
        'echo curl.exe -sf --max-time 2 http://127.0.0.1:7865/health ^>nul 2^>^&1',
        'echo if not errorlevel 1 (',
        'echo   echo [OK] Tram Giong That http://127.0.0.1:7865 dang chay san sang!',
        'echo   timeout /t 2 ^>nul',
        'echo   exit /b 0',
        'echo ^)',
        'echo for /f "tokens=5" %%%%P in (\'netstat -ano ^^^| findstr ":7865 " ^^^| findstr "LISTENING"\') do taskkill /F /PID %%%%P ^>nul 2^>^&1',
        'echo "%%VENV_PY%%" -u -c "import os, pathlib, subprocess, sys; d=pathlib.Path(os.environ[\'GD_HOME\'])/\'server_dir.txt\'; sd=d.read_text(\'utf-8\').strip(); os.chdir(sd); sys.exit(subprocess.call([sys.executable, \'-u\', str(pathlib.Path(sd)/\'server.py\')]))"',
        'echo pause',
        ') > "%ASCII_BAT%"',
        'reg add "HKCU\\Software\\Classes\\giongdang" /ve /d "URL:Giong Dang Local AI Launcher" /f >nul 2>&1',
        'reg add "HKCU\\Software\\Classes\\giongdang" /v "URL Protocol" /d "" /f >nul 2>&1',
        'reg add "HKCU\\Software\\Classes\\giongdang\\shell\\open\\command" /ve /d "\\"%ASCII_BAT%\\" \\"%%1\\"" /f >nul 2>&1',
        'curl.exe -sf --max-time 2 http://127.0.0.1:7865/health >nul 2>&1',
        'if not errorlevel 1 (',
        '  echo [OK] Tram Giong That 48kHz dang chay san sang tai http://127.0.0.1:7865 !',
        '  timeout /t 2 >nul',
        '  exit /b 0',
        ')',
        'for /f "tokens=5" %%P in (\'netstat -ano ^| findstr ":7865 " ^| findstr "LISTENING"\') do taskkill /F /PID %%P >nul 2>&1',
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

    // ------------------------------------------------------------------------
    // v220: KHUNG CHỌN VỊ TRÍ ĐỌC KHÓA CỨNG LOẠI GIỌNG (GIỌNG CỦA BẠN / AI HỆ THỐNG)
    // ------------------------------------------------------------------------
    openSpeakStartChoiceModal(voiceMode = 'giongdang') {
      const mode = voiceMode === 'system_ai' ? 'system_ai' : 'giongdang';
      const txt = String(this.readerText || '').trim();
      if (!txt) {
        this.toast('⚠️ Vui lòng nhập hoặc nạp văn bản trước khi đọc.', 'warning');
        return;
      }
      const tr = (s) => (NS.i18n?.translateText ? NS.i18n.translateText(String(s || '')) : String(s || ''));
      document.getElementById('modal-mod55-start-choice')?.remove();
      const overlay = document.createElement('div');
      overlay.id = 'modal-mod55-start-choice';
      overlay.setAttribute('role', 'dialog');
      overlay.setAttribute('aria-modal', 'true');
      overlay.setAttribute('data-at-id', 'modal-mod55-start-choice');
      overlay.className = 'fixed inset-0 z-[2147483160] flex items-center justify-center p-3 sm:p-4';
      overlay.style.backgroundColor = 'rgba(2, 6, 14, 0.84)';
      const isUserVoice = mode === 'giongdang';
      overlay.innerHTML = `
        <div class="w-full max-w-md rounded-2xl border-2 ${isUserVoice ? 'border-violet-400/75' : 'border-amber-400/75'} shadow-2xl overflow-hidden text-zinc-100" style="background-color:#0b0f17;">
          <div class="px-4 py-3 border-b border-zinc-800 flex items-center justify-between gap-2" style="background-color:#111827;">
            <div class="font-extrabold text-sm ${isUserVoice ? 'text-violet-200' : 'text-amber-200'}">
              ${isUserVoice ? `🎙️ ${escHtml(tr('Đọc Bằng Giọng Của Bạn'))}` : `🤖 ${escHtml(tr('Giọng AI Hệ Thống (Đọc ngay)'))}`}
            </div>
            <button type="button" id="btn-mod55-choice-close" class="px-3 py-1.5 min-h-[34px] rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold cursor-pointer">✕ ${escHtml(tr('Đóng'))}</button>
          </div>
          <div class="p-4 space-y-3">
            <p class="text-xs text-zinc-300 leading-relaxed">
              ${escHtml(tr('Bạn muốn bắt đầu nghe từ đầu văn bản hay chọn một câu cụ thể để nghe từ câu đó trở đi?'))}
            </p>
            <div class="grid grid-cols-1 gap-2.5">
              <button type="button" id="btn-mod55-choice-from-start" data-at-id="mod55-choice-from-start" class="w-full px-4 py-3 min-h-[46px] rounded-xl ${isUserVoice ? 'bg-gradient-to-r from-violet-600 to-fuchsia-600 hover:from-violet-500 hover:to-fuchsia-500' : 'bg-amber-600 hover:bg-amber-500'} text-white text-sm font-bold cursor-pointer shadow-lg text-left flex items-center justify-between gap-2">
                <span>⏮️ ${escHtml(tr('Nghe từ đầu'))}</span>
                <span class="text-[11px] opacity-90">${escHtml(tr('Từ câu #1'))}</span>
              </button>
              <button type="button" id="btn-mod55-choice-pick-sentence" data-at-id="mod55-choice-pick-sentence" class="w-full px-4 py-3 min-h-[46px] rounded-xl bg-sky-600/90 hover:bg-sky-500 text-white text-sm font-bold cursor-pointer shadow text-left flex items-center justify-between gap-2">
                <span>🎯 ${escHtml(tr('Chọn câu cụ thể để nghe'))}</span>
                <span class="text-[11px] opacity-90">${escHtml(tr('Từ câu #n trở đi'))}</span>
              </button>
            </div>
          </div>
        </div>
      `;
      document.body.appendChild(overlay);
      const closeModal = () => overlay.remove();
      overlay.querySelector('#btn-mod55-choice-close')?.addEventListener('click', closeModal);
      overlay.addEventListener('click', (ev) => { if (ev.target === overlay) closeModal(); });

      overlay.querySelector('#btn-mod55-choice-from-start')?.addEventListener('click', () => {
        closeModal();
        if (mode === 'system_ai') {
          if (NS.voiceControlHub?.openSessionAndPlay) {
            NS.voiceControlHub.openSessionAndPlay(txt, {
              lang: this.readerLang,
              voiceMode: 'system_ai',
              startIndex: 0,
              rangeOnly: false,
              sourceId: 'mod55_reader',
              sourceLabel: 'Giọng Đăng Studio',
              rate: this.prefs.speed || 1.0,
              modePreset: this.readerModePreset,
            });
            this.statusMsg = '🤖 Đang đọc tức thì bằng Giọng AI Hệ Thống!';
            const el = document.getElementById('mod55-synth-status');
            if (el) el.textContent = this.statusMsg;
          }
        } else {
          // Khóa cứng Giọng Của Bạn (không bao giờ nhảy sang AI!)
          this.runReaderPlayback(false);
        }
      });

      overlay.querySelector('#btn-mod55-choice-pick-sentence')?.addEventListener('click', () => {
        closeModal();
        NS.voiceControlHub?.openPositionPicker?.(txt, {
          lang: this.readerLang,
          voiceMode: mode,
          lockVoiceMode: true,
          sourceId: 'mod55_reader',
          sourceLabel: 'Giọng Đăng Studio',
          rate: this.prefs.speed || 1.0,
          modePreset: this.readerModePreset,
        });
      });
    }

    // ------------------------------------------------------------------------
    // v220: POP-UP VÀNG NHẤP NHÁY BẤM ĐƯỢC -> TỰ NHẢY QUA GIỌNG ĐĂNG & BẬT 1 CHẠM
    // ------------------------------------------------------------------------
    _ensureSidecarToastStyles() {
      if (document.getElementById('gd-v220-pulse-styles')) return;
      const st = document.createElement('style');
      st.id = 'gd-v220-pulse-styles';
      st.textContent = `
        @keyframes gdYellowToastGlow {
          0%, 100% { box-shadow: 0 0 0 0 rgba(251, 191, 36, 0.72), 0 12px 32px rgba(0, 0, 0, 0.65); border-color: #fbbf24; }
          50% { box-shadow: 0 0 0 10px rgba(251, 191, 36, 0), 0 12px 36px rgba(245, 158, 11, 0.45); border-color: #fde68a; }
        }
        @keyframes gdBatBtnPulse5s {
          0%, 100% { transform: scale(1); box-shadow: 0 0 0 0 rgba(251, 191, 36, 0.85); }
          50% { transform: scale(1.09); box-shadow: 0 0 0 12px rgba(251, 191, 36, 0); }
        }
        .gd-yellow-toast-blink { animation: gdYellowToastGlow 1.15s ease-in-out infinite; }
        .gd-bat-btn-pulse-5s { animation: gdBatBtnPulse5s 0.75s ease-in-out 7; outline: 2px solid #fde047; outline-offset: 2px; }
      `;
      document.head.appendChild(st);
    }

    showSidecarOfflineActionToast(reasonText = '') {
      this._ensureSidecarToastStyles();
      const tr = (s) => (NS.i18n?.translateText ? NS.i18n.translateText(String(s || '')) : String(s || ''));
      const hasVoice = Boolean(this.clips && this.clips.length > 0) || Boolean(this.getActiveProfile()?.timbreProfile);
      document.getElementById('gd-sidecar-offline-action-toast')?.remove();

      const toast = document.createElement('div');
      toast.id = 'gd-sidecar-offline-action-toast';
      toast.setAttribute('role', 'alert');
      toast.setAttribute('data-at-id', 'gd-sidecar-offline-action-toast');
      toast.className = 'gd-yellow-toast-blink fixed bottom-4 right-4 z-[2147483400] max-w-md w-[calc(100vw-2rem)] rounded-2xl border-2 border-amber-400 text-amber-50 p-3.5 cursor-pointer select-none transition';
      toast.style.backgroundColor = '#1c1404';
      toast.innerHTML = `
        <div class="flex items-start gap-2.5">
          <div class="text-xl shrink-0 leading-none mt-0.5">⚠️</div>
          <div class="flex-1 min-w-0 space-y-1">
            <div class="text-xs sm:text-sm font-extrabold text-amber-200 leading-snug">
              ${hasVoice
                ? escHtml(tr('Chưa bật Bộ Đọc Giọng Thật trên máy tính'))
                : escHtml(tr('Bạn chưa nhập hoặc tạo mẫu giọng của mình'))}
            </div>
            <div class="text-[11px] text-amber-100/90 leading-relaxed">
              ${escHtml(reasonText || tr('Máy tính chưa mở bộ đọc giọng cục bộ ở cổng 7865.'))}
            </div>
            <div class="inline-flex items-center gap-1.5 mt-1 px-2.5 py-1 rounded-lg bg-amber-400 text-zinc-950 text-xs font-extrabold">
              👉 ${hasVoice ? escHtml(tr('Nhấn vào đây để bật ngay!')) : escHtml(tr('Nhấn vào đây để Nhập / Tạo giọng ngay!'))}
            </div>
          </div>
          <button type="button" id="btn-gd-offline-toast-close" class="px-2 py-1 rounded-lg bg-zinc-900/90 hover:bg-zinc-800 text-amber-200 text-xs font-bold cursor-pointer shrink-0">✕</button>
        </div>
      `;
      document.body.appendChild(toast);

      const dismiss = () => toast.remove();
      const autoTimer = setTimeout(dismiss, 14000);
      toast.querySelector('#btn-gd-offline-toast-close')?.addEventListener('click', (ev) => {
        ev.stopPropagation();
        clearTimeout(autoTimer);
        dismiss();
      });

      // QUAN TRỌNG: Xử lý ĐỒNG BỘ (0 await) ngay trong cú click pop-up vàng để giữ nguyên user activation gọi giongdang://start!
      toast.addEventListener('click', () => {
        clearTimeout(autoTimer);
        dismiss();
        const readyNow = Boolean(this.clips && this.clips.length > 0) || Boolean(this.getActiveProfile()?.timbreProfile);
        if (!readyNow) {
          this.toast('⚠️ Bạn chưa nhập hoặc tạo mẫu giọng — hãy chọn Nhập tệp giọng hoặc Tạo giọng mới!', 'warning', 4500);
          this.viewStage = 'GATE';
          this.openEntryGate();
          return;
        }
        // 1. Gọi ĐỒNG BỘ nút Bật Bộ Đọc Trên Máy ngay tại tick 0 để Chrome bật hộp thoại Allow lập tức!
        this.launchOrGenerateLocalBat(false);
        // 2. Mở thẳng màn hình Giọng Đăng, cuộn tới nút Bật Bộ Đọc Trên Máy & nhấp nháy phồng xẹp 5 giây!
        this.viewStage = 'APP';
        this.activeTab = 'reader';
        this.openStudio('reader');
        setTimeout(() => {
          const btn = document.getElementById('btn-mod55-oneclick-bat');
          if (btn) {
            btn.scrollIntoView({ behavior: 'smooth', block: 'center' });
            btn.classList.remove('gd-bat-btn-pulse-5s');
            void btn.offsetWidth;
            btn.classList.add('gd-bat-btn-pulse-5s');
            setTimeout(() => btn.classList.remove('gd-bat-btn-pulse-5s'), 5400);
          }
        }, 120);
      });
    }

    showBatNotInstalledDownloadToast() {
      this._ensureSidecarToastStyles();
      const tr = (s) => (NS.i18n?.translateText ? NS.i18n.translateText(String(s || '')) : String(s || ''));
      document.getElementById('gd-bat-missing-download-toast')?.remove();
      const box = document.createElement('div');
      box.id = 'gd-bat-missing-download-toast';
      box.setAttribute('role', 'alert');
      box.setAttribute('data-at-id', 'gd-bat-missing-download-toast');
      box.className = 'gd-yellow-toast-blink fixed bottom-4 right-4 z-[2147483400] max-w-md w-[calc(100vw-2rem)] rounded-2xl border-2 border-amber-400 text-amber-50 p-3.5 cursor-pointer select-none';
      box.style.backgroundColor = '#1c1404';
      box.innerHTML = `
        <div class="flex items-start gap-2.5">
          <div class="text-xl shrink-0 leading-none mt-0.5">📥</div>
          <div class="flex-1 min-w-0 space-y-1">
            <div class="text-xs sm:text-sm font-extrabold text-amber-200">${escHtml(tr('Máy bạn chưa cài tệp bật nhanh (.bat)'))}</div>
            <div class="text-[11px] text-amber-100/90 leading-relaxed">${escHtml(tr('Trình duyệt không phát hiện Bộ Đọc Trên Máy. Bấm thẳng vào thông báo này để tải tệp cài đặt 1 chạm ngay!'))}</div>
            <div class="inline-flex items-center gap-1.5 mt-1 px-2.5 py-1 rounded-lg bg-emerald-500 text-zinc-950 text-xs font-extrabold">
              ⬇️ ${escHtml(tr('Bấm vào đây để tải tệp .BAT ngay (1 chạm)'))}
            </div>
          </div>
          <button type="button" id="btn-gd-bat-dl-toast-close" class="px-2 py-1 rounded-lg bg-zinc-900/90 text-amber-200 text-xs font-bold cursor-pointer shrink-0">✕</button>
        </div>
      `;
      document.body.appendChild(box);
      const t = setTimeout(() => box.remove(), 16000);
      box.querySelector('#btn-gd-bat-dl-toast-close')?.addEventListener('click', (ev) => {
        ev.stopPropagation();
        clearTimeout(t);
        box.remove();
      });
      box.addEventListener('click', () => {
        clearTimeout(t);
        box.remove();
        this.downloadFixedBatFileNow();
      });
    }

    launchOrGenerateLocalBat(forceDownload = false) {
      if (forceDownload) return this.downloadFixedBatFileNow();
      const sidecarUrl = String(this.prefs.sidecarUrl || 'http://127.0.0.1:7865').trim();
      const tr = (s) => (NS.i18n?.translateText ? NS.i18n.translateText(String(s || '')) : String(s || ''));

      // 1. Nếu App Desktop Electron -> mở trực tiếp bằng IPC (không cần giao thức trình duyệt)
      if (global.NoirDesktopLocalEngine?.launchGiongDangSidecar) {
        return this._launchElectronSidecarAsync(sidecarUrl);
      }

      // 2. Nếu trạng thái đã kết nối sẵn -> chỉ kiểm tra nhẹ lại
      if (this.sidecarStatus?.ok) {
        return this._recheckSidecarConnectedAsync(sidecarUrl);
      }

      // 2b. v238: Tự làm mới Service Worker ngầm để bảo đảm sw.js mới không chặn localhost/127.0.0.1
      try {
        global.navigator?.serviceWorker?.getRegistration?.().then((reg) => reg?.update?.()).catch(() => {});
      } catch (_eSwUp) {}

      // 3. v220 CHỐT KỸ THUẬT: Gọi <a href="giongdang://start">.click() ĐỒNG BỘ 100% (0 await trước đó!)
      // để giữ trọn quyền cử chỉ người dùng (transient user activation) trên Chrome/Edge HTTPS!
      let browserLostFocus = false;
      const onBlurOrHide = () => { browserLostFocus = true; };
      try {
        global.addEventListener('blur', onBlurOrHide, { once: true });
        document.addEventListener('visibilitychange', onBlurOrHide, { once: true });
        const link = document.createElement('a');
        link.href = 'giongdang://start';
        link.style.display = 'none';
        document.body.appendChild(link);
        link.click();
        setTimeout(() => link.remove(), 250);
      } catch (_eProto) {}

      // Hiện ngay thông báo hướng dẫn người dùng bấm Cho phép / Allow ở hộp thoại trình duyệt
      this.toast(
        tr('🔔 Hãy bấm "Cho phép / Mở (Allow)" ở hộp thoại trình duyệt vừa bật lên ở góc trên màn hình để chạy Bộ Đọc Trên Máy!'),
        'info',
        7500
      );

      // 4. Sau 1.8 giây kiểm tra blur + thăm dò /health tối đa 45 giây (hiển thị live stage/progress từ FastAPI lifespan!)
      return this._pollSidecarAfterProtocolLaunch(sidecarUrl, () => browserLostFocus, () => {
        global.removeEventListener('blur', onBlurOrHide);
        document.removeEventListener('visibilitychange', onBlurOrHide);
      });
    }

    async _recheckSidecarConnectedAsync(sidecarUrl) {
      const p = await NS.giongDangDirector.synth.probeLocalGpuSidecar(sidecarUrl).catch(() => ({ ok: false }));
      if (p?.ok) {
        this.sidecarStatus = p;
        this.batDetectedOnMachine = true;
        this.toast(`✅ Trạm Giọng Thật 48kHz đang chạy sẵn (${(p.engines || []).join(', ')})!`, 'success', 4000);
        this.renderActiveTab();
      } else {
        this.sidecarStatus = p;
        this.renderActiveTab();
        this.showSidecarOfflineActionToast(p?.reason || '');
      }
    }

    async _launchElectronSidecarAsync(sidecarUrl) {
      this.toast('🚀 Đang tự động mở Bộ Đọc Giọng Thật Trên Máy...', 'info', 3500);
      const launchRes = await global.NoirDesktopLocalEngine.launchGiongDangSidecar().catch((e) => ({ ok: false, error: e?.message }));
      if (launchRes?.ok) {
        for (let i = 0; i < 30; i += 1) {
          await new Promise((r) => setTimeout(r, 1200));
          const p = await NS.giongDangDirector.synth.probeLocalGpuSidecar(sidecarUrl).catch(() => ({ ok: false }));
          if (p?.ok && p.ready !== false) {
            this.sidecarStatus = p;
            this.batDetectedOnMachine = true;
            this.toast('✅ Đã khởi động & kết nối Bộ Đọc Giọng Thật thành công!', 'success', 4800);
            this.renderActiveTab();
            return;
          }
        }
        this.toast('⏳ Bộ Đọc Giọng Thật đang khởi động trong cửa sổ mới — hãy đợi vài giây rồi bấm đọc!', 'info', 4800);
      }
    }

    async _pollSidecarAfterProtocolLaunch(sidecarUrl, getBlurFlag, cleanupListeners) {
      await new Promise((r) => setTimeout(r, 1800));
      cleanupListeners();

      const firstCheck = await NS.giongDangDirector.synth.probeLocalGpuSidecar(sidecarUrl).catch(() => ({ ok: false }));
      if (firstCheck?.ok && firstCheck.ready !== false) {
        this.sidecarStatus = firstCheck;
        this.batDetectedOnMachine = true;
        try { global.localStorage?.setItem('noir_giongdang_bat_installed_v1', '1'); } catch (_eLs) {}
        this.toast('✅ Đã bật & kết nối Bộ Đọc Giọng Thật chỉ với 1 chạm!', 'success', 4800);
        this.renderActiveTab();
        return;
      }

      const sawDialog = Boolean(getBlurFlag());
      const wasInstalled = this.batDetectedOnMachine || global.localStorage?.getItem('noir_giongdang_bat_installed_v1') === '1';

      // Nếu không hề mất tiêu điểm (không bật hộp thoại trình duyệt) và chưa từng phát hiện .bat -> báo chưa cài .bat (bấm 1 chạm tải ngay!)
      if (!sawDialog && !firstCheck?.ok && !wasInstalled) {
        this.showBatNotInstalledDownloadToast();
        return;
      }

      // Thăm dò tối đa 45 giây (hiển thị tiến độ nạp mô hình từ FastAPI lifespan!)
      const maxChecks = sawDialog || firstCheck?.ok ? 36 : 12;
      for (let i = 0; i < maxChecks; i += 1) {
        await new Promise((r) => setTimeout(r, 1200));
        const p = await NS.giongDangDirector.synth.probeLocalGpuSidecar(sidecarUrl).catch(() => ({ ok: false }));
        if (p?.ok) {
          this.batDetectedOnMachine = true;
          try { global.localStorage?.setItem('noir_giongdang_bat_installed_v1', '1'); } catch (_eLs) {}
          if (p.ready === false) {
            const pct = Number(p.progress) || 40;
            const stEl = document.getElementById('mod55-synth-status');
            if (stEl) stEl.textContent = `⏳ Bộ Đọc Trên Máy đã mở cổng — đang nạp mô hình giọng nói (${pct}%)...`;
            continue;
          }
          this.sidecarStatus = p;
          this.toast('✅ Đã bật & kết nối Bộ Đọc Giọng Thật sẵn sàng đọc liền mạch!', 'success', 4800);
          this.renderActiveTab();
          return;
        }
      }

      // Hết thời gian chờ mà vẫn chưa thấy cổng 7865 -> gợi ý 1 chạm tải tệp .BAT mới
      this.showBatNotInstalledDownloadToast();
    }

    async downloadRenderedAudio(fmt = 'wav') {
      const synth = NS.giongDangDirector?.synth;
      const orch = NS.giongDangOrchestrator;
      const orchState = orch?.getState?.();

      // v203: Xuất trực tiếp từ Kho Checkpoint IndexedDB (Zero-OOM < 30 MB RAM kể cả bài 100 phút!)
      if (orch?.exportCurrentJobAudio && orchState?.hasExportableAudio) {
        this.toast(
          fmt === 'mp3'
            ? '⏳ Đang đóng gói tệp âm thanh .MP3 gọn nhẹ (không tốn bộ nhớ)...'
            : '⏳ Đang đóng gói tệp âm thanh .WAV trọn bài...',
          'info',
          2600
        );
        const exported = await orch.exportCurrentJobAudio(fmt).catch(() => null);
        if (exported?.blob) {
          const url = URL.createObjectURL(exported.blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = `GiongDang_${new Date().toISOString().slice(0, 10)}.${exported.ext || fmt}`;
          document.body.appendChild(a);
          a.click();
          a.remove();
          setTimeout(() => URL.revokeObjectURL(url), 3000);
          this.toast(`✅ Đã tải xuống trọn bài .${String(exported.ext || fmt).toUpperCase()}!`, 'success');
          return;
        }
      }

      if (!synth?.lastRenderedWavBlob) {
        this.toast('ℹ️ Hãy bấm "Đọc Ngay" trước để tạo tệp âm thanh có thể tải về.', 'info');
        return;
      }
      let blob = synth.lastRenderedWavBlob;
      let ext = 'wav';
      if (fmt === 'mp3' && synth.lastRenderedSamples) {
        this.toast('⏳ Đang nén tệp MP3...', 'info', 2000);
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
        this.podcastStatusMsg = `✅ Đã nạp Giọng Người Thứ 2: "${savedProf.name}" (${parsed.clips.length} mẫu giọng)!`;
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
      this.viewStage = 'CREATE';
      this.activeTab = 'record';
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
                <p class="text-[11px] text-zinc-400">Tạo cuộc trò chuyện tự nhiên giữa 2 giọng người thật.</p>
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
            <h3 class="text-sm font-bold text-emerald-200">🔗 Dùng Giọng Của Bạn Cho Toàn Ứng Dụng</h3>
            <p class="text-xs text-zinc-300 mt-0.5">${escHtml(tr(`Khi bật công tắc bên dưới, mọi tính năng đọc trên ứng dụng đều tự động dùng hồ sơ ${profile?.name || 'Giọng Đăng'} cho cả 6 ngôn ngữ.`))}</p>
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
            <summary class="cursor-pointer font-bold text-amber-200 select-none">⚡ Tùy Chọn Nâng Cao (Không Bắt Buộc): Đọc Bằng Máy Tính Cá Nhân</summary>
            <p class="text-[11px] text-zinc-300 leading-relaxed pt-1">
              Mặc định Giọng Đăng đã tự chạy ngay trên trình duyệt (cả Điện thoại &amp; PC, không cần cài thêm). Nếu muốn chất lượng cao nhất miễn phí trên máy tính ở nhà, hãy tải và chạy tệp khởi động rồi bấm kiểm tra bên dưới:
              ${typeof location !== 'undefined' && location.protocol === 'https:' ? '<br/><span class="text-amber-300">⚠️ Lưu ý: Chế độ máy tính cá nhân hoạt động trực tiếp trên chính máy tính đang chạy tệp khởi động.</span>' : ''}
            </p>
            <div class="flex flex-col sm:flex-row gap-2">
              <input type="url" id="mod55-sidecar-url-inline" value="${escHtml(this.prefs.sidecarUrl)}" placeholder="http://127.0.0.1:7865" class="flex-1 px-3 py-1.5 min-h-[36px] rounded-xl bg-zinc-900 border border-zinc-700 text-xs text-zinc-100 font-mono" />
              <button type="button" id="btn-mod55-launch-bat-inline" class="px-3.5 py-1.5 min-h-[36px] rounded-xl bg-emerald-500 hover:bg-emerald-400 text-zinc-950 text-xs font-bold cursor-pointer whitespace-nowrap">🚀 Tải Tệp Khởi Động</button>
              <button type="button" id="btn-mod55-test-sidecar-inline" class="px-3.5 py-1.5 min-h-[36px] rounded-xl bg-amber-500 hover:bg-amber-400 text-zinc-950 text-xs font-bold cursor-pointer whitespace-nowrap">🔍 Kiểm tra kết nối</button>
            </div>
            <div id="mod55-inline-gpu-status" class="text-[11px] text-zinc-400">
              ${this.sidecarStatus?.ok ? `✅ Đã kết nối máy tính cá nhân (${escHtml(this.sidecarStatus.gpuName || 'Sẵn sàng')})` : 'ℹ️ Đang đọc trực tiếp trên trình duyệt (không cần cài thêm).'}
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
    // TAB 5 (v207): DÙNG GIỌNG ĐĂNG TRÊN ĐIỆN THOẠI (ĐỘC LẬP 0-.BAT + QR HTTPS + COLAB)
    // ------------------------------------------------------------------------
    parseQuickPairCode(rawInput) {
      const s = String(rawInput || '').trim();
      if (!s) return null;
      // Hỗ trợ 3 định dạng: (1) gd://https://xxx.trycloudflare.com#123456, (2) Deep-link ?gd_bridge=...&gd_pin=..., (3) URL thuần
      if (/^gd:\/\//i.test(s)) {
        const body = s.slice(5);
        const hashIdx = body.lastIndexOf('#');
        const url = (hashIdx > 0 ? body.slice(0, hashIdx) : body).trim().replace(/\/+$/, '');
        const pin = hashIdx > 0 ? body.slice(hashIdx + 1).trim() : '';
        if (/^https?:\/\//i.test(url)) return { url, pin };
      }
      if (s.includes('gd_bridge=')) {
        try {
          const u = new URL(s);
          const url = String(u.searchParams.get('gd_bridge') || '').trim().replace(/\/+$/, '');
          const pin = String(u.searchParams.get('gd_pin') || '').trim();
          if (/^https?:\/\//i.test(url)) return { url, pin };
        } catch (_eU) {}
      }
      if (/^https?:\/\//i.test(s)) {
        const hashIdx = s.lastIndexOf('#');
        const url = (hashIdx > 0 ? s.slice(0, hashIdx) : s).trim().replace(/\/+$/, '');
        const pin = hashIdx > 0 ? s.slice(hashIdx + 1).trim() : '';
        return { url, pin };
      }
      return null;
    }

    applyQuickPairData(parsed, silent = false) {
      if (!parsed || !parsed.url) return false;
      this.savePrefs({
        sidecarUrl: parsed.url,
        sidecarPin: parsed.pin || '',
        voiceEngineMode: 'auto',
      });
      if (!silent) {
        this.toast('✅ Đã ghép đôi điện thoại với Trạm Giọng Thật thành công! Giờ bạn có thể bấm đọc truyện ngay.', 'success', 4200);
      }
      return true;
    }

    renderGpuBridgeTab(body) {
      const st = this.sidecarStatus;
      const isMobileUa = /android|iphone|ipad|ipod|mobile/i.test(String(global.navigator?.userAgent || ''));
      const tunnelUrl = st?.tunnelUrl || this._lastLanInfo?.tunnel_url || '';
      const bridgePin = this._lastLanInfo?.bridge_pin || this.prefs.sidecarPin || '';
      const quickPairCode = tunnelUrl && bridgePin ? `gd://${tunnelUrl}#${bridgePin}` : (this._lastLanInfo?.quick_pair_code || '');
      const deepLinkUrl = tunnelUrl
        ? `https://quycryparis-cyber.github.io/webtieuthuyetreal1/?gd_bridge=${encodeURIComponent(tunnelUrl)}${bridgePin ? `&gd_pin=${encodeURIComponent(bridgePin)}` : ''}`
        : '';
      const colabNotebookUrl =
        'https://colab.research.google.com/github/quycryparis-cyber/webtieuthuyetreal1/blob/main/scripts/giong-dang-server/GiongDang_Colab_GPU_Free.ipynb';
      const clipCount = this.clips.length;
      const curMode = this.prefs.voiceEngineMode || 'auto';
      const isPairedHttps = /^https:\/\//i.test(String(this.prefs.sidecarUrl || ''));

      body.innerHTML = `
        <div class="space-y-4">
          <div class="rounded-2xl border border-emerald-500/45 bg-gradient-to-br from-emerald-950/45 via-zinc-900 to-zinc-950 p-4 space-y-2.5">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 class="text-sm sm:text-base font-bold text-emerald-200">📱 Dùng Giọng Đăng Ngay Trên Điện Thoại (Không Cần File .BAT)</h3>
                <p class="text-xs text-zinc-300 mt-0.5 leading-relaxed">
                  Chọn 1 trong 3 cách bên dưới tùy theo bạn đang cầm riêng điện thoại hay có bật thêm máy tính ở nhà.
                </p>
              </div>
              <span class="px-2.5 py-1 rounded-full text-[11px] font-bold border ${isPairedHttps ? 'border-emerald-400/60 bg-emerald-500/20 text-emerald-200' : 'border-cyan-400/50 bg-cyan-500/15 text-cyan-200'}">
                ${isPairedHttps ? '🔗 Đang nối Trạm từ xa' : '📱 Chế độ độc lập trên điện thoại'}
              </span>
            </div>
          </div>

          <div class="grid grid-cols-1 lg:grid-cols-3 gap-3">
            <!-- THẺ 1: ĐỌC ĐỘC LẬP 100% TRÊN ĐIỆN THOẠI -->
            <div class="rounded-2xl border ${curMode === 'mobile_locked_acoustic' || !isPairedHttps ? 'border-emerald-400/70 bg-emerald-950/20' : 'border-zinc-800 bg-zinc-900/85'} p-4 flex flex-col justify-between gap-3">
              <div class="space-y-1.5">
                <div class="text-sm font-bold text-emerald-200">1. 📱 Đọc ngay trên điện thoại</div>
                <p class="text-xs text-zinc-300 leading-relaxed">
                  <strong>Miễn phí · Không cần máy tính.</strong> Tự chọn giọng Nam hoặc Nữ gần nhất với mẫu giọng bạn đã thu, giữ âm sắc trầm bổng tự nhiên và đọc liền mạch không bị giật máy.
                </p>
              </div>
              <button type="button" id="btn-mod55-mobile-standalone-now" data-at-id="mod55-mobile-standalone" class="w-full px-3.5 py-2.5 min-h-[42px] rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer">
                ✅ Bật chế độ đọc ngay trên điện thoại
              </button>
            </div>

            <!-- THẺ 2: QUÉT QR NỐI MÁY TÍNH Ở NHÀ (GIỌNG THẬT 100%) -->
            <div class="rounded-2xl border ${isPairedHttps ? 'border-sky-400/70 bg-sky-950/25' : 'border-zinc-800 bg-zinc-900/85'} p-4 flex flex-col justify-between gap-3">
              <div class="space-y-1.5">
                <div class="text-sm font-bold text-sky-200">2. 🔗 Nối máy tính ở nhà qua QR</div>
                <p class="text-xs text-zinc-300 leading-relaxed">
                  <strong>Giọng thật 100% · Siêu nhanh.</strong> Chỉ cần mở Trạm trên máy tính 1 lần, máy tự tạo mã QR an toàn để điện thoại quét và dùng chung từ xa (kể cả khác Wi-Fi!).
                </p>
              </div>
              <div class="flex flex-wrap gap-2">
                <button type="button" id="btn-mod55-scan-qr-inapp" data-at-id="mod55-scan-qr-inapp" class="flex-1 px-3 py-2 min-h-[40px] rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold cursor-pointer">
                  📷 Quét mã QR
                </button>
                <button type="button" id="btn-mod55-test-sidecar" data-at-id="mod55-test-sidecar" class="px-3 py-2 min-h-[40px] rounded-xl border border-amber-400/60 bg-amber-500/20 hover:bg-amber-500/35 text-amber-200 text-xs font-bold cursor-pointer">
                  🔍 Kiểm tra
                </button>
              </div>
            </div>

            <!-- THẺ 3: CHẠY MIỄN PHÍ TRÊN GOOGLE COLAB (KHÔNG CẦN PC) -->
            <div class="rounded-2xl border border-violet-500/40 bg-zinc-900/85 p-4 flex flex-col justify-between gap-3">
              <div class="space-y-1.5">
                <div class="text-sm font-bold text-violet-200">3. ☁️ Chạy miễn phí trên Google Colab</div>
                <p class="text-xs text-zinc-300 leading-relaxed">
                  <strong>Không cần máy tính cá nhân.</strong> Mở trang Google Colab miễn phí (bật GPU miễn phí), bấm Chạy ▶ rồi quét mã QR hoặc dán mã nối nhanh vào khung bên dưới.
                </p>
              </div>
              <a href="${colabNotebookUrl}" target="_blank" rel="noopener noreferrer" id="btn-mod55-open-colab" data-at-id="mod55-open-colab" class="w-full text-center px-3.5 py-2.5 min-h-[42px] rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-xs font-bold cursor-pointer inline-flex items-center justify-center gap-1.5">
                🚀 Mở Trạm Google Colab miễn phí ↗
              </a>
            </div>
          </div>

          <!-- KHUNG GHÉP ĐÔI NHANH (DÁN MÃ gd://... HOẶC ĐỊA CHỈ + MÃ PIN) -->
          <div class="rounded-2xl border border-zinc-800 bg-zinc-900/90 p-4 space-y-3">
            <div class="text-xs font-bold text-zinc-200">📋 Ghép đôi nhanh cho Điện thoại (Dán mã nối nhanh từ máy tính hoặc Google Colab)</div>
            <div class="flex flex-col sm:flex-row gap-2">
              <input type="text" id="inp-mod55-quick-pair-code" value="${escHtml(this.prefs.sidecarUrl && this.prefs.sidecarPin ? `gd://${this.prefs.sidecarUrl}#${this.prefs.sidecarPin}` : this.prefs.sidecarUrl)}" placeholder="Dán mã gd://https://...#123456 hoặc đường dẫn trạm giọng thật" class="flex-1 px-3 py-2 min-h-[42px] rounded-xl bg-zinc-950 border border-zinc-700 text-xs text-zinc-100 font-mono" />
              <button type="button" id="btn-mod55-apply-quick-pair" data-at-id="mod55-apply-quick-pair" class="px-4 py-2 min-h-[42px] rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold cursor-pointer whitespace-nowrap">🔗 Lưu &amp; Kết nối ngay</button>
              <button type="button" id="btn-mod55-sync-bank-gpu" data-at-id="mod55-sync-bank" class="px-4 py-2 min-h-[42px] rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-xs font-bold cursor-pointer whitespace-nowrap">⬆️ Gửi ${clipCount} mẫu giọng</button>
            </div>
            <div class="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <input type="url" id="mod55-sidecar-url" value="${escHtml(this.prefs.sidecarUrl)}" placeholder="Địa chỉ trạm (https://... hoặc http://127.0.0.1:7865)" class="sm:col-span-2 px-3 py-2 min-h-[38px] rounded-xl bg-zinc-950 border border-zinc-800 text-xs text-zinc-300 font-mono" />
              <input type="text" id="mod55-sidecar-pin" value="${escHtml(this.prefs.sidecarPin || '')}" placeholder="Mã PIN 6 số (nếu dùng từ xa)" class="px-3 py-2 min-h-[38px] rounded-xl bg-zinc-950 border border-zinc-800 text-xs text-zinc-300 font-mono" />
            </div>

            <div class="p-3 rounded-xl border ${st?.ok ? 'border-emerald-500/50 bg-emerald-950/30 text-emerald-100' : 'border-zinc-800 bg-zinc-950/80 text-zinc-300'} text-xs space-y-1.5">
              ${st
                ? (st.ok
                  ? `<div class="font-bold text-emerald-300">✅ Đã kết nối Trạm Giọng Thật: ${escHtml(st.gpuName || 'Máy tính cá nhân')} (${escHtml(String(st.device || 'cpu').toUpperCase())})</div>
                     <div class="text-[11px] text-zinc-300">Bạn có thể qua Tab 1 và bấm đọc truyện ngay với tốc độ song song đa luồng!</div>`
                  : `ℹ️ Hiện chưa kết nối tới Trạm từ xa. Đừng lo — trên điện thoại vẫn đọc trực tiếp miễn phí bằng Chế độ 1!`)
                : (isMobileUa
                  ? 'ℹ️ Trên điện thoại, bạn có thể bấm đọc ngay bằng Chế độ 1 (không cần máy tính), hoặc dán mã nối nhanh từ máy tính / Google Colab để dùng giọng thật 100%.'
                  : 'ℹ️ Trên máy tính: bật tệp Mo_Giong_Dang_Local_GPU.bat rồi bấm "🔍 Kiểm tra" để hiện Mã QR cho điện thoại quét.')}
            </div>
          </div>

          <!-- KHUNG HIỆN MÃ QR CHO ĐIỆN THOẠI QUÉT (KHI MÁY TÍNH ĐÃ BẬT TRẠM) -->
          ${deepLinkUrl ? `
            <div class="p-4 rounded-2xl border border-sky-400/55 bg-sky-950/25 flex flex-col sm:flex-row items-center justify-between gap-4">
              <div class="space-y-1.5 text-xs flex-1 min-w-0">
                <div class="font-bold text-sky-200 text-sm">📱 Mã QR Kết Nối Điện Thoại (An toàn · Dùng được mọi nơi)</div>
                <p class="text-zinc-300 leading-relaxed">
                  Dùng camera điện thoại quét mã QR bên cạnh, hoặc sao chép mã nối nhanh bên dưới rồi dán vào Tab <strong>📱 5. Dùng Trên Điện Thoại</strong> trên điện thoại:
                </p>
                <div class="flex flex-wrap items-center gap-2 pt-1">
                  <code class="px-2.5 py-1.5 rounded-lg bg-zinc-950 border border-sky-500/40 text-sky-300 font-mono text-[11px] break-all select-all">${escHtml(quickPairCode || deepLinkUrl)}</code>
                  <button type="button" id="btn-mod55-copy-lan-url" class="px-3 py-1.5 min-h-[34px] rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold cursor-pointer">📋 Sao chép mã nối nhanh</button>
                </div>
              </div>
              <div id="mod55-lan-qr-box" class="p-2.5 rounded-xl bg-white shrink-0 shadow-lg"></div>
            </div>
          ` : ''}

          <!-- KHUNG QUÉT QR TRONG APP (CHO IOS WEBCLIP & ANDROID APK) -->
          <div id="mod55-qr-scanner-wrap" class="hidden rounded-2xl border border-sky-400/50 bg-zinc-950 p-3 space-y-2">
            <div class="flex items-center justify-between gap-2">
              <span class="text-xs font-bold text-sky-200">📷 Đưa mã QR trên màn hình máy tính vào khung camera...</span>
              <button type="button" id="btn-mod55-close-qr-scan" class="px-2.5 py-1 min-h-[32px] rounded-lg bg-rose-600 text-white text-xs font-bold cursor-pointer">✕ Đóng camera</button>
            </div>
            <video id="mod55-qr-video" playsinline muted class="w-full max-h-[260px] rounded-xl bg-black object-cover"></video>
          </div>
        </div>
      `;

      body.querySelector('#btn-mod55-mobile-standalone-now')?.addEventListener('click', () => {
        this.savePrefs({ voiceEngineMode: 'mobile_locked_acoustic', sidecarUrl: '', sidecarPin: '' });
        this.toast('✅ Đã bật chế độ đọc ngay trên điện thoại (Miễn phí · Tự khớp giọng Nam/Nữ)!', 'success', 3800);
        this.activeTab = 'reader';
        this.renderActiveTab();
      });

      const refreshSidecarAndQr = async (urlToTest) => {
        const cleanU = String(urlToTest || '').trim().replace(/\/+$/, '');
        this.sidecarStatus = await NS.giongDangDirector.synth.probeLocalGpuSidecar(cleanU || 'http://127.0.0.1:7865');
        if (this.sidecarStatus?.ok && /^http:\/\/(127\.0\.0\.1|localhost)/i.test(this.sidecarStatus.resolvedUrl || '')) {
          try {
            const rInfo = await fetch(`${this.sidecarStatus.resolvedUrl}/api/v1/lan-info`, { cache: 'no-store' });
            if (rInfo.ok) this._lastLanInfo = await rInfo.json();
          } catch (_eInf) {}
        }
        this.renderActiveTab();
      };

      body.querySelector('#btn-mod55-apply-quick-pair')?.addEventListener('click', async () => {
        const raw = String(body.querySelector('#inp-mod55-quick-pair-code')?.value || '').trim();
        const parsed = this.parseQuickPairCode(raw);
        if (!parsed) {
          this.toast('⚠️ Mã nối chưa đúng định dạng (cần bắt đầu bằng gd:// hoặc https://).', 'warning', 3200);
          return;
        }
        this.applyQuickPairData(parsed, false);
        await refreshSidecarAndQr(parsed.url);
      });

      body.querySelector('#mod55-sidecar-url')?.addEventListener('change', (ev) => {
        this.savePrefs({ sidecarUrl: String(ev.target.value || '').trim() });
      });
      body.querySelector('#mod55-sidecar-pin')?.addEventListener('change', (ev) => {
        this.savePrefs({ sidecarPin: String(ev.target.value || '').trim() });
      });
      body.querySelector('#btn-mod55-test-sidecar')?.addEventListener('click', async () => {
        const url = String(body.querySelector('#mod55-sidecar-url')?.value || '').trim();
        const pin = String(body.querySelector('#mod55-sidecar-pin')?.value || '').trim();
        this.savePrefs({ sidecarUrl: url, sidecarPin: pin });
        await refreshSidecarAndQr(url);
      });
      body.querySelector('#btn-mod55-sync-bank-gpu')?.addEventListener('click', async () => {
        const url = String(body.querySelector('#mod55-sidecar-url')?.value || this.prefs.sidecarUrl || '').trim();
        const pin = String(body.querySelector('#mod55-sidecar-pin')?.value || this.prefs.sidecarPin || '').trim();
        this.savePrefs({ sidecarUrl: url, sidecarPin: pin });
        const res = await NS.giongDangDirector.synth.syncVoiceBankToSidecar(url, this.activeProfileId, this.clips, pin);
        if (res.ok) {
          this.toast(`✅ Đã đồng bộ ${res.savedCount} mẫu giọng sạch sang Trạm Giọng Thật!`, 'success');
        } else {
          this.toast(`⚠️ ${res.reason}`, 'warning', 3800);
        }
      });
      body.querySelector('#btn-mod55-copy-lan-url')?.addEventListener('click', async () => {
        const val = quickPairCode || deepLinkUrl;
        if (!val) return;
        try {
          if (global.navigator?.clipboard?.writeText) await global.navigator.clipboard.writeText(val);
        } catch (_eCp) {}
        this.toast('✅ Đã sao chép mã nối nhanh cho điện thoại!', 'success', 3200);
      });

      // Quét QR ngay trong App (giải quyết iOS WebClip & Android APK cô lập bộ nhớ!)
      body.querySelector('#btn-mod55-scan-qr-inapp')?.addEventListener('click', async () => {
        const wrap = body.querySelector('#mod55-qr-scanner-wrap');
        const video = body.querySelector('#mod55-qr-video');
        if (!wrap || !video) return;
        if (!global.navigator?.mediaDevices?.getUserMedia || typeof global.BarcodeDetector !== 'function') {
          this.toast('ℹ️ Hãy dùng camera điện thoại quét QR trên máy tính, hoặc sao chép mã gd://... dán vào ô bên dưới nhé!', 'info', 4500);
          body.querySelector('#inp-mod55-quick-pair-code')?.focus();
          return;
        }
        wrap.classList.remove('hidden');
        let stream = null;
        let scanning = true;
        const stopCam = () => {
          scanning = false;
          try { stream?.getTracks?.().forEach((t) => t.stop()); } catch (_e) {}
          wrap.classList.add('hidden');
        };
        body.querySelector('#btn-mod55-close-qr-scan')?.addEventListener('click', stopCam, { once: true });
        try {
          stream = await global.navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
          video.srcObject = stream;
          await video.play();
          const detector = new global.BarcodeDetector({ formats: ['qr_code'] });
          const tick = async () => {
            if (!scanning || !video.isConnected) return;
            try {
              const codes = await detector.detect(video);
              for (const c of codes || []) {
                const parsed = this.parseQuickPairCode(c.rawValue || '');
                if (parsed) {
                  stopCam();
                  this.applyQuickPairData(parsed, false);
                  await refreshSidecarAndQr(parsed.url);
                  return;
                }
              }
            } catch (_eDet) {}
            if (scanning) setTimeout(tick, 320);
          };
          tick();
        } catch (_eCam) {
          stopCam();
          this.toast('⚠️ Chưa mở được camera — bạn hãy dán mã nối nhanh vào ô bên dưới nhé!', 'warning', 3800);
        }
      });

      // Tự kiểm tra trạm PC cục bộ khi mới mở tab trên Desktop để hiện ngay QR!
      if (!isMobileUa && !this._autoProbedBridgeTab) {
        this._autoProbedBridgeTab = true;
        refreshSidecarAndQr(this.prefs.sidecarUrl || 'http://127.0.0.1:7865').catch(() => {});
      }

      if (deepLinkUrl) {
        const qrHost = body.querySelector('#mod55-lan-qr-box');
        if (qrHost) {
          const drawQr = () => {
            try {
              if (typeof global.qrcode === 'function') {
                const qr = global.qrcode(0, 'M');
                qr.addData(deepLinkUrl);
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
      // v224: Mặc định bật giọng người dùng toàn App khi người dùng đã có hồ sơ giọng sẵn sàng (trừ khi họ chủ động tắt)!
      if (this.prefs && this.prefs.useAsAppDefaultVoice === false) return false;
      const prof = this.getActiveProfile?.();
      return Boolean(prof && (prof.trained || prof.speakerEmbeddingB64 || prof.acousticPassport || prof.timbreProfile));
    }

    async speakExternal(rawText, langCode = 'vi', options = {}) {
      const cleanLang = this._normalizeTo6LangCode(langCode);
      await this.ensureProfilesLoaded();
      if (typeof options.isStaleFn === 'function' && options.isStaleFn()) return false;
      const plan = options.precomputedDoc?.chunks?.length
        ? options.precomputedDoc.chunks
        : await NS.giongDangDirector.buildProsodyPlan(rawText, {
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
        rawText: String(rawText || ''),
        precomputedDoc: options.precomputedDoc || null,
        hasAiScript: Boolean(options.hasAiScript),
        phoneticMode: String(options.phoneticMode || 'A').toUpperCase() === 'B' ? 'B' : 'A',
        startIndex: options.startIndex,
        endIndex: options.endIndex,
        rangeOnly: Boolean(options.rangeOnly),
        isStaleFn: options.isStaleFn,
        onSentenceActive: options.onSentenceActive,
        playMode: this.prefs.batchPlayMode || 'stream_when_ready',
        speedTier: this.prefs.batchSpeedTier || 'auto',
        showLoadingModal: options.showLoadingModal !== undefined ? Boolean(options.showLoadingModal) : String(rawText || '').length > 220,
        profile,
        clips: this.clips.filter((c) => c.lang === cleanLang || c.lang === 'vi'),
        speed: Number(options.rate || this.prefs.speed) || 1.0,
        lockedAccent,
        voiceSeed,
        breathLevel: Number.isFinite(Number(this.prefs.breathLevel)) ? Number(this.prefs.breathLevel) : 0.55,
        sidecarUrl: this.prefs.sidecarUrl,
        sidecarPin: this.prefs.sidecarPin || '',
        engineMode: options.engineMode || this.prefs.voiceEngineMode || 'auto',
        cloudClone: profile?.cloudClone || null,
        strictRealVoiceOnly: strictReal,
        onComplete: (info) => {
          if (info?.blocked && info?.reason) {
            this.showSidecarOfflineActionToast(info.reason);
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
        this.speakExternal(label, this.getCurrentUiLang6(), { useAiDirector: false, ephemeral: true, showLoadingModal: false });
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

    // ------------------------------------------------------------------------
    // v203: MÀN HÌNH LOADING ẨN NỀN + VIÊN THUỐC GÓC + THÔNG BÁO XONG 100%
    // (100% ngôn ngữ phổ thông cấp 3 · 0% jargon · Đa thiết bị 320–1920px)
    // ------------------------------------------------------------------------
    bindGlobalBatchProgressUi() {
      if (this._batchUiBound || typeof document === 'undefined') return;
      this._batchUiBound = true;
      this._lastCompleteToastHash = '';
      if (NS.giongDangOrchestrator?.subscribe) {
        NS.giongDangOrchestrator.subscribe((st) => this.renderBatchProgressUi(st));
      }
    }

    _ensureBatchProgressNodes() {
      let modal = document.getElementById('modal-mod55-batch-loader');
      if (!modal) {
        modal = document.createElement('div');
        modal.id = 'modal-mod55-batch-loader';
        modal.setAttribute('role', 'dialog');
        modal.setAttribute('aria-modal', 'true');
        modal.setAttribute('aria-label', 'Đang chuẩn bị giọng đọc liền mạch');
        modal.setAttribute('data-at-id', 'modal-mod55-batch-loader');
        modal.setAttribute('data-at-safe', 'true');
        modal.style.zIndex = 'var(--z-modal-top, 2147483320)';
        modal.className = 'fixed inset-0 hidden items-center justify-center bg-black/75 backdrop-blur-sm p-3 sm:p-4';
        modal.innerHTML = `
          <div class="w-full max-w-lg rounded-2xl border border-cyan-400/45 bg-zinc-950 text-zinc-100 shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
            <div class="px-4 py-3 bg-gradient-to-r from-cyan-950/90 via-slate-900 to-indigo-950/90 border-b border-cyan-500/30 flex items-center justify-between gap-2">
              <div class="min-w-0">
                <div id="gd-loader-title" class="text-sm sm:text-base font-bold text-white truncate">🎙️ Đang chuẩn bị giọng đọc liền mạch</div>
                <div id="gd-loader-sub" class="text-[11px] text-cyan-200/85 truncate">Hệ thống đang xử lý trọn vẹn toàn bộ văn bản, không bỏ sót câu nào</div>
              </div>
              <button type="button" id="btn-gd-loader-close-min" data-at-id="btn-gd-loader-close-min" data-at-safe="true" title="Thu gọn ẩn xuống góc (vẫn chạy tiếp)" aria-label="Thu gọn ẩn xuống góc" class="shrink-0 min-h-[38px] min-w-[38px] px-2.5 rounded-xl border border-zinc-600/80 bg-zinc-900/90 hover:bg-zinc-800 text-zinc-100 font-bold text-sm flex items-center justify-center">✕</button>
            </div>
            <div class="p-4 space-y-3.5 overflow-y-auto">
              <div class="p-3.5 rounded-xl border border-zinc-800 bg-zinc-900/75 space-y-2">
                <div class="flex items-center justify-between gap-2 text-xs">
                  <span id="gd-loader-status" class="text-zinc-100 font-semibold leading-snug">Đang bắt đầu...</span>
                  <span id="gd-loader-pct" class="shrink-0 text-cyan-300 font-bold text-sm">0%</span>
                </div>
                <div class="w-full h-3 rounded-full bg-zinc-800 overflow-hidden">
                  <div id="gd-loader-bar" class="h-full rounded-full bg-gradient-to-r from-cyan-400 via-emerald-400 to-teal-300 transition-all duration-300" style="width: 0%"></div>
                </div>
                <div id="gd-loader-meta" class="flex flex-wrap items-center justify-between gap-1 text-[11px] text-zinc-400">
                  <span>0 / 0 câu</span>
                  <span>Tự lưu trên máy · Tải lại trang không mất công</span>
                </div>
                <div id="gd-loader-parallel-line" class="text-[11px] text-emerald-300/90 font-medium">⚡ Tự động chia luồng theo bộ nhớ máy</div>
                <div id="gd-loader-ram-line" class="text-[10.5px] text-sky-300/90 font-medium">💾 RAM Trạm Đọc: đang đo thực tế...</div>
              </div>

              <!-- v228 (Gate G5): Thanh trượt tốc độ đọc trực tiếp ngay trên màn hình chờ (0.60x–1.80x · đổi nóng <16ms · 0 tạo lại) -->
              <div class="p-3 rounded-xl border border-violet-500/35 bg-violet-950/20 space-y-2">
                <div class="flex items-center justify-between gap-2 text-xs">
                  <span class="font-bold text-violet-200">🎚️ Tốc độ đọc (đổi ngay khi đang nghe):</span>
                  <span id="gd-loader-speed-val" class="px-2 py-0.5 rounded-lg bg-violet-500/25 text-violet-100 font-bold text-xs">1.00×</span>
                </div>
                <input type="range" id="gd-loader-speed-slider" data-at-id="gd-loader-speed-slider" min="0.60" max="1.80" step="0.05" value="1.00" class="w-full accent-violet-400 cursor-pointer" />
                <div class="flex flex-wrap items-center justify-between gap-1.5">
                  <div class="flex items-center gap-1">
                    <button type="button" data-gd-quick-speed="0.80" class="px-2 py-1 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-[10.5px] font-bold text-zinc-200 cursor-pointer">0.8×</button>
                    <button type="button" data-gd-quick-speed="1.00" class="px-2 py-1 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-[10.5px] font-bold text-emerald-200 cursor-pointer">1.0×</button>
                    <button type="button" data-gd-quick-speed="1.20" class="px-2 py-1 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-[10.5px] font-bold text-zinc-200 cursor-pointer">1.2×</button>
                    <button type="button" data-gd-quick-speed="1.50" class="px-2 py-1 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-[10.5px] font-bold text-zinc-200 cursor-pointer">1.5×</button>
                  </div>
                  <span class="text-[10px] text-zinc-400">Giữ nguyên 100% câu đã tạo · Không chờ lại</span>
                </div>
              </div>

              <!-- v228 (Gate G1 & G3): Chọn nhanh chế độ động cơ Siêu Tốc (Online) vs Nguyên Bản 48kHz (Offline) -->
              <div class="space-y-1.5">
                <div class="text-[11px] font-bold text-zinc-300">Chế độ tăng tốc tạo giọng:</div>
                <div class="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                  <button type="button" id="btn-gd-engmode-turbo" data-at-id="btn-gd-engmode-turbo" data-at-safe="true" class="text-left px-2.5 py-2 rounded-xl border transition min-h-[44px] border-emerald-400/70 bg-emerald-950/40 hover:bg-emerald-900/45">
                    <div class="text-[11px] font-bold text-emerald-200">⚡ Siêu tốc (50 câu ~20s · Online)</div>
                    <div class="text-[10px] text-zinc-300 leading-tight">20 luồng + Vi nhịp điệu người thật · RAM ~750 MB</div>
                  </button>
                  <button type="button" id="btn-gd-engmode-offline" data-at-id="btn-gd-engmode-offline" data-at-safe="true" class="text-left px-2.5 py-2 rounded-xl border transition min-h-[44px] border-zinc-700 bg-zinc-900/70 hover:bg-zinc-800/80">
                    <div class="text-[11px] font-bold text-amber-200">🎙️ Nguyên bản 48kHz (Không mạng)</div>
                    <div class="text-[10px] text-zinc-400 leading-tight">Chạy ngoại tuyến 100% trên máy</div>
                  </button>
                </div>
              </div>

              <div class="space-y-1.5">
                <div class="text-[11px] font-bold text-zinc-300">Tốc độ xử lý theo bộ nhớ máy (mượt app không lag):</div>
                <div class="grid grid-cols-3 gap-1.5">
                  <button type="button" id="btn-gd-tier-eco" data-at-id="btn-gd-tier-eco" data-at-safe="true" class="text-center px-2 py-2 rounded-xl border transition min-h-[44px] border-zinc-700 bg-zinc-900/70 hover:bg-zinc-800/80">
                    <div class="text-[11px] font-bold text-zinc-200">🔋 Tiết kiệm</div>
                    <div class="text-[10px] text-zinc-400 leading-tight">Nhẹ máy</div>
                  </button>
                  <button type="button" id="btn-gd-tier-auto" data-at-id="btn-gd-tier-auto" data-at-safe="true" class="text-center px-2 py-2 rounded-xl border transition min-h-[44px] border-emerald-400/70 bg-emerald-950/40 hover:bg-emerald-900/45">
                    <div class="text-[11px] font-bold text-emerald-200">⚡ Tự động</div>
                    <div class="text-[10px] text-zinc-300 leading-tight">Theo RAM</div>
                  </button>
                  <button type="button" id="btn-gd-tier-turbo" data-at-id="btn-gd-tier-turbo" data-at-safe="true" class="text-center px-2 py-2 rounded-xl border transition min-h-[44px] border-zinc-700 bg-zinc-900/70 hover:bg-zinc-800/80">
                    <div class="text-[11px] font-bold text-violet-200">🚀 Siêu tốc</div>
                    <div class="text-[10px] text-zinc-400 leading-tight">Nhanh nhất</div>
                  </button>
                </div>
              </div>

              <div class="space-y-1.5">
                <div class="text-[11px] font-bold text-zinc-300">Chọn cách nghe phù hợp với bạn:</div>
                <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <button type="button" id="btn-gd-mode-stream" data-at-id="btn-gd-mode-stream" data-at-safe="true" class="text-left p-2.5 rounded-xl border transition min-h-[54px] border-cyan-400/60 bg-cyan-950/35 hover:bg-cyan-900/40">
                    <div class="text-xs font-bold text-cyan-200">▶️ Nghe ngay khi vừa đủ đọc</div>
                    <div class="text-[10.5px] text-zinc-300 mt-0.5 leading-snug">Vừa nghe mượt vừa tự làm tiếp các câu sau</div>
                  </button>
                  <button type="button" id="btn-gd-mode-wait100" data-at-id="btn-gd-mode-wait100" data-at-safe="true" class="text-left p-2.5 rounded-xl border transition min-h-[54px] border-zinc-700 bg-zinc-900/70 hover:bg-zinc-800/80">
                    <div class="text-xs font-bold text-amber-200">⏳ Đợi làm xong hết 100% rồi báo tôi</div>
                    <div class="text-[10.5px] text-zinc-300 mt-0.5 leading-snug">Ẩn xuống góc làm việc khác, xong sẽ báo ngay</div>
                  </button>
                </div>
              </div>

              <div id="gd-loader-cpu-hint" class="hidden p-2.5 rounded-xl border border-amber-500/35 bg-amber-950/30 text-[11px] text-amber-200 leading-snug">
                🐢 Máy đang tạo giọng bằng CPU nên hơi chậm — bạn nên bấm «Đợi làm xong hết 100%» rồi ẩn xuống góc để nghe 1 mạch thật êm!
              </div>

              <div class="flex flex-wrap items-center gap-1.5 pt-1">
                <button type="button" id="btn-gd-loader-switch-sysai" data-at-id="btn-gd-loader-switch-sysai" data-at-safe="true" class="flex-1 min-w-[140px] min-h-[38px] px-2.5 py-1.5 rounded-xl border border-amber-400/60 bg-amber-950/45 hover:bg-amber-900/55 text-amber-100 font-bold text-[11.5px]">🤖 Đọc ngay bằng AI Hệ Thống</button>
                <button type="button" id="btn-gd-loader-restart-0" data-at-id="btn-gd-loader-restart-0" data-at-safe="true" class="min-h-[38px] px-2.5 py-1.5 rounded-xl border border-zinc-600 bg-zinc-900 hover:bg-zinc-800 text-zinc-100 font-bold text-[11.5px]">⏮️ Nghe từ đầu</button>
                <button type="button" id="btn-gd-loader-pick-pos" data-at-id="btn-gd-loader-pick-pos" data-at-safe="true" class="min-h-[38px] px-2.5 py-1.5 rounded-xl border border-sky-400/60 bg-sky-950/55 hover:bg-sky-900/65 text-sky-100 font-bold text-[11.5px]">🎯 Chọn vị trí</button>
              </div>

              <div id="gd-loader-actions-ready" class="hidden flex-wrap items-center gap-2 pt-1">
                <button type="button" id="btn-gd-loader-play-toggle" data-at-id="btn-gd-loader-play-toggle" data-at-safe="true" class="flex-1 min-w-[120px] min-h-[40px] px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs">▶️ Nghe ngay</button>
                <button type="button" id="btn-gd-loader-dl-wav" data-at-id="btn-gd-loader-dl-wav" data-at-safe="true" class="min-h-[40px] px-3 py-2 rounded-xl border border-cyan-500/50 bg-cyan-950/50 hover:bg-cyan-900/60 text-cyan-100 font-bold text-xs">💾 Tải .WAV</button>
                <button type="button" id="btn-gd-loader-dl-mp3" data-at-id="btn-gd-loader-dl-mp3" data-at-safe="true" class="min-h-[40px] px-3 py-2 rounded-xl border border-violet-500/50 bg-violet-950/50 hover:bg-violet-900/60 text-violet-100 font-bold text-xs">🎵 Tải .MP3</button>
              </div>

              <div id="gd-loader-failed-box" class="hidden p-2.5 rounded-xl border border-amber-500/50 bg-amber-950/35 flex flex-wrap items-center justify-between gap-2">
                <span id="gd-loader-failed-text" class="text-[11px] text-amber-200">Có câu chưa đọc được.</span>
                <button type="button" id="btn-gd-loader-retry-failed" data-at-id="btn-gd-loader-retry-failed" data-at-safe="true" class="min-h-[34px] px-3 py-1 rounded-lg bg-amber-500 hover:bg-amber-400 text-zinc-950 font-bold text-[11px]">🔄 Thử tạo lại câu lỗi</button>
              </div>
            </div>
            <div class="px-4 py-3 border-t border-zinc-800 bg-zinc-900/60 flex flex-wrap items-center justify-between gap-2">
              <button type="button" id="btn-gd-loader-minimize" data-at-id="btn-gd-loader-minimize" data-at-safe="true" class="flex-1 sm:flex-none min-h-[40px] px-3.5 py-2 rounded-xl border border-cyan-500/45 bg-cyan-950/55 hover:bg-cyan-900/70 text-cyan-100 font-bold text-xs">➖ Ẩn xuống góc (vẫn chạy tiếp)</button>
              <button type="button" id="btn-gd-loader-cancel" data-at-id="btn-gd-loader-cancel" data-at-safe="true" class="flex-1 sm:flex-none min-h-[40px] px-3.5 py-2 rounded-xl border border-rose-500/45 bg-rose-950/50 hover:bg-rose-900/65 text-rose-200 font-bold text-xs">⏹️ Dừng & Hủy</button>
            </div>
          </div>
        `;
        document.body.appendChild(modal);

        const minimizeNow = () => NS.giongDangOrchestrator?.setMinimized?.(true);
        modal.querySelector('#btn-gd-loader-close-min')?.addEventListener('click', minimizeNow);
        modal.querySelector('#btn-gd-loader-minimize')?.addEventListener('click', minimizeNow);
        modal.querySelector('#btn-gd-mode-stream')?.addEventListener('click', () => {
          this.savePrefs({ batchPlayMode: 'stream_when_ready' });
          NS.giongDangOrchestrator?.setPlayMode?.('stream_when_ready');
        });
        modal.querySelector('#btn-gd-mode-wait100')?.addEventListener('click', () => {
          this.savePrefs({ batchPlayMode: 'wait_100_percent' });
          NS.giongDangOrchestrator?.setPlayMode?.('wait_100_percent');
        });
        const applySpeedTier = (tier) => {
          this.savePrefs({ batchSpeedTier: tier });
          NS.giongDangOrchestrator?.setSpeedTier?.(tier);
        };
        modal.querySelector('#btn-gd-tier-eco')?.addEventListener('click', () => applySpeedTier('eco'));
        modal.querySelector('#btn-gd-tier-auto')?.addEventListener('click', () => applySpeedTier('auto'));
        modal.querySelector('#btn-gd-tier-turbo')?.addEventListener('click', () => applySpeedTier('turbo'));
        const applyLiveSpeedFromLoader = (rawVal) => {
          const sp = Math.max(0.60, Math.min(1.80, Number(rawVal) || 1.0));
          this.savePrefs({ speed: sp });
          global.BiVoicePrefs?.setSpeed?.(sp, 'mod55_loader');
          NS.giongDangOrchestrator?.setSpeed?.(sp);
          const sSlider = modal.querySelector('#gd-loader-speed-slider');
          const sVal = modal.querySelector('#gd-loader-speed-val');
          if (sSlider) sSlider.value = sp.toFixed(2);
          if (sVal) sVal.textContent = `${sp.toFixed(2)}×`;
        };
        modal.querySelector('#gd-loader-speed-slider')?.addEventListener('input', (ev) => {
          applyLiveSpeedFromLoader(ev.target.value);
        });
        modal.querySelectorAll('[data-gd-quick-speed]').forEach((btn) => {
          btn.addEventListener('click', () => applyLiveSpeedFromLoader(btn.getAttribute('data-gd-quick-speed')));
        });
        const applyEngineSpeedMode = (mode) => {
          const m = mode === 'original_offline' ? 'original_offline' : 'turbo';
          this.savePrefs({ turboSpeedMode: m });
          NS.giongDangOrchestrator?.setSpeedMode?.(m);
        };
        modal.querySelector('#btn-gd-engmode-turbo')?.addEventListener('click', () => applyEngineSpeedMode('turbo'));
        modal.querySelector('#btn-gd-engmode-offline')?.addEventListener('click', () => applyEngineSpeedMode('original_offline'));
        modal.querySelector('#btn-gd-loader-switch-sysai')?.addEventListener('click', () => {
          const curTxt = NS.voiceControlHub?.getSession?.()?.rawText || NS.giongDangOrchestrator?.orchestrator?._activeJob?.doc?.rawNorm || this.readerText || '';
          const curIdx = Math.max(0, NS.giongDangOrchestrator?.getState?.()?.activeSentenceIdx || 0);
          NS.giongDangOrchestrator?.stop?.(true);
          if (curTxt && NS.voiceControlHub?.openSessionAndPlay) {
            NS.voiceControlHub.openSessionAndPlay(curTxt, {
              lang: this.readerLang || this.getCurrentUiLang6(),
              voiceMode: 'system_ai',
              startIndex: curIdx,
              rangeOnly: false,
            });
          }
        });
        modal.querySelector('#btn-gd-loader-restart-0')?.addEventListener('click', () => {
          if (NS.voiceControlHub?.getSession?.()) {
            NS.voiceControlHub.playFromStart();
          } else {
            NS.giongDangOrchestrator?.reconfigureRange?.(0, null, false, true);
          }
        });
        modal.querySelector('#btn-gd-loader-pick-pos')?.addEventListener('click', () => {
          const curTxt = NS.voiceControlHub?.getSession?.()?.rawText || NS.giongDangOrchestrator?.orchestrator?._activeJob?.doc?.rawNorm || this.readerText || '';
          if (curTxt) {
            NS.giongDangOrchestrator?.setMinimized?.(true);
            NS.voiceControlHub?.openPositionPicker?.(curTxt, {
              lang: this.readerLang || this.getCurrentUiLang6(),
            });
          }
        });
        modal.querySelector('#btn-gd-loader-play-toggle')?.addEventListener('click', () => {
          const st = NS.giongDangOrchestrator?.getState?.();
          if (st?.isPlaying) NS.giongDangOrchestrator?.pause?.();
          else NS.giongDangOrchestrator?.resume?.();
        });
        modal.querySelector('#btn-gd-loader-dl-wav')?.addEventListener('click', () => this.downloadRenderedAudio('wav'));
        modal.querySelector('#btn-gd-loader-dl-mp3')?.addEventListener('click', () => this.downloadRenderedAudio('mp3'));
        modal.querySelector('#btn-gd-loader-retry-failed')?.addEventListener('click', () => NS.giongDangOrchestrator?.retryFailedChunks?.());
        modal.querySelector('#btn-gd-loader-cancel')?.addEventListener('click', () => {
          const st = NS.giongDangOrchestrator?.getState?.();
          if (st && st.pct >= 20 && st.doneCount < st.totalCount) {
            if (!global.confirm(`Đã chuẩn bị được ${st.pct}% (${st.doneCount}/${st.totalCount} câu). Bạn có chắc muốn dừng và hủy tiến trình này không?`)) {
              return;
            }
          }
          NS.giongDangOrchestrator?.stop?.(true);
        });
      }

      let pill = document.getElementById('gd-bg-progress-pill');
      if (!pill) {
        pill = document.createElement('button');
        pill.type = 'button';
        pill.id = 'gd-bg-progress-pill';
        pill.setAttribute('data-at-id', 'gd-bg-progress-pill');
        pill.setAttribute('data-at-safe', 'true');
        pill.className = 'fixed bottom-4 right-4 z-[2147483200] hidden items-center gap-2 max-w-[calc(100vw-24px)] px-3.5 py-2.5 rounded-full border border-cyan-400/60 bg-zinc-950/95 text-cyan-100 shadow-2xl text-xs font-bold hover:bg-zinc-900 transition';
        pill.addEventListener('click', () => NS.giongDangOrchestrator?.openProgressModal?.());
        document.body.appendChild(pill);
      }

      let completeToast = document.getElementById('gd-bg-complete-toast');
      if (!completeToast) {
        completeToast = document.createElement('div');
        completeToast.id = 'gd-bg-complete-toast';
        completeToast.setAttribute('data-at-id', 'gd-bg-complete-toast');
        // v222: Đặt ở góc dưới phải (Desktop) / giữa dưới (Mobile) & z-index <= 2147483500 để TUYỆT ĐỐI KHÔNG đè vùng 64x64px nút Đóng góc phải trên!
        completeToast.style.zIndex = 'var(--z-global-toast, 2147483400)';
        completeToast.className = 'fixed bottom-4 left-1/2 -translate-x-1/2 sm:left-auto sm:translate-x-0 sm:bottom-5 sm:right-5 pointer-events-none hidden w-[min(92vw,370px)]';
        completeToast.innerHTML = `
          <div class="pointer-events-auto rounded-2xl border-2 border-emerald-400/80 bg-zinc-950/95 text-zinc-100 shadow-2xl p-3.5 space-y-2.5">
            <div class="flex items-start justify-between gap-2">
              <div class="text-xs font-bold text-emerald-300 leading-snug" id="gd-complete-toast-msg">✅ Giọng đọc đã xử lý xong hoàn toàn 100%!</div>
              <button type="button" id="btn-gd-complete-toast-close" aria-label="Đóng thông báo" class="shrink-0 min-h-[30px] min-w-[30px] rounded-lg border border-zinc-700 bg-zinc-900 text-zinc-200 text-xs font-bold cursor-pointer">✕</button>
            </div>
            <div class="flex flex-wrap items-center gap-2">
              <button type="button" id="btn-gd-complete-toast-play" class="flex-1 min-h-[36px] px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs cursor-pointer">▶️ Nghe ngay</button>
              <button type="button" id="btn-gd-complete-toast-wav" class="min-h-[36px] px-3 py-1.5 rounded-xl border border-cyan-500/50 bg-cyan-950/50 hover:bg-cyan-900/60 text-cyan-100 font-bold text-xs cursor-pointer">💾 Tải âm thanh</button>
            </div>
          </div>
        `;
        document.body.appendChild(completeToast);
        completeToast.querySelector('#btn-gd-complete-toast-close')?.addEventListener('click', () => {
          completeToast.classList.add('hidden');
        });
        completeToast.querySelector('#btn-gd-complete-toast-play')?.addEventListener('click', () => {
          completeToast.classList.add('hidden');
          const st = NS.giongDangOrchestrator?.getState?.();
          if (st?.isPlaying) {
            NS.giongDangOrchestrator?.seekToChunk?.(0, true);
          } else {
            NS.giongDangOrchestrator?.resume?.();
          }
        });
        completeToast.querySelector('#btn-gd-complete-toast-wav')?.addEventListener('click', () => {
          this.downloadRenderedAudio('wav');
        });
      }

      return { modal, pill, completeToast };
    }

    renderBatchProgressUi(st) {
      if (typeof document === 'undefined' || !st) return;
      const { modal, pill, completeToast } = this._ensureBatchProgressNodes();

      if (st.phase === 'idle' || st.phase === 'cancelled') {
        modal.classList.add('hidden');
        modal.classList.remove('flex');
        pill.classList.add('hidden');
        pill.classList.remove('flex');
        return;
      }

      const isDoneAll = st.totalCount > 0 && st.doneCount >= st.totalCount && st.failedCount === 0;
      const showModal = Boolean(st.modalOpen && !st.minimized);
      modal.classList.toggle('hidden', !showModal);
      modal.classList.toggle('flex', showModal);

      const showPill = Boolean(st.minimized);
      pill.classList.toggle('hidden', !showPill);
      pill.classList.toggle('flex', showPill);

      const titleEl = modal.querySelector('#gd-loader-title');
      const subEl = modal.querySelector('#gd-loader-sub');
      const statusEl = modal.querySelector('#gd-loader-status');
      const pctEl = modal.querySelector('#gd-loader-pct');
      const barEl = modal.querySelector('#gd-loader-bar');
      const metaEl = modal.querySelector('#gd-loader-meta');
      const parallelLineEl = modal.querySelector('#gd-loader-parallel-line');
      const btnTierEco = modal.querySelector('#btn-gd-tier-eco');
      const btnTierAuto = modal.querySelector('#btn-gd-tier-auto');
      const btnTierTurbo = modal.querySelector('#btn-gd-tier-turbo');
      const btnStream = modal.querySelector('#btn-gd-mode-stream');
      const btnWait = modal.querySelector('#btn-gd-mode-wait100');
      const readyBox = modal.querySelector('#gd-loader-actions-ready');
      const cpuHintBox = modal.querySelector('#gd-loader-cpu-hint');
      const playToggle = modal.querySelector('#btn-gd-loader-play-toggle');
      const failedBox = modal.querySelector('#gd-loader-failed-box');
      const failedText = modal.querySelector('#gd-loader-failed-text');

      if (titleEl) {
        titleEl.textContent = isDoneAll
          ? '✅ Giọng đọc đã sẵn sàng 100%'
          : st.isBuffering
            ? '⏳ Đang chuẩn bị câu tiếp theo...'
            : '🎙️ Đang chuẩn bị giọng đọc liền mạch';
      }
      if (cpuHintBox) {
        const showCpuHint = Boolean(st.isCpuSlowMode && !isDoneAll && st.totalCount > 5);
        cpuHintBox.classList.toggle('hidden', !showCpuHint);
      }
      if (subEl) {
        subEl.textContent = st.engineLabel || 'Đang xử lý trọn vẹn văn bản, không bỏ sót câu nào';
      }
      if (statusEl) statusEl.textContent = st.statusLine || `Đã chuẩn bị ${st.doneCount} / ${st.totalCount} câu`;
      if (pctEl) pctEl.textContent = `${st.pct}%`;
      if (barEl) barEl.style.width = `${Math.max(0, Math.min(100, st.pct))}%`;
      if (metaEl) {
        metaEl.innerHTML = `<span>${st.doneCount} / ${st.totalCount} câu (${(st.totalWords || 0).toLocaleString('vi-VN')} từ)</span><span>Tự lưu trên máy · Đổi tốc độ không mất công</span>`;
      }
      if (parallelLineEl) {
        const lanes = Math.max(1, Number(st.activeParallelLanes || 1));
        const ramGb = Math.max(2, Math.round(Number(st.effectiveRamGb || 8)));
        const isTurboNow = String(st.activeTurboMode || st.speedMode || 'turbo') === 'turbo';
        if (st.needsSidecarRestartForTurbo) {
          parallelLineEl.innerHTML = `<span>⚡ Mở lại Trạm PC để chạy Siêu Tốc gấp 20 lần</span> <span>(${lanes} · ${ramGb}GB)</span>`;
        } else if (isTurboNow) {
          parallelLineEl.innerHTML = `<span>⚡ Chế độ Siêu Tốc 20 luồng + Vi nhịp điệu người thật</span> <span>(${ramGb}GB)</span>`;
        } else {
          parallelLineEl.innerHTML = `<span>🎙️ Chế độ Nguyên bản 48kHz ngoại tuyến</span> <span>(${lanes} · ${ramGb}GB)</span>`;
        }
      }
      const ramLineEl = modal.querySelector('#gd-loader-ram-line');
      if (ramLineEl) {
        const privMb = Number(st.sidecarPrivateMb || st.sidecarRssMb || this.sidecarStatus?.sidecar_private_mb || this.sidecarStatus?.sidecar_rss_mb || 0);
        const capMb = Math.round(Number(st.ramCapMb || this.sidecarStatus?.ram_cap_1_12_mb || 1328));
        const jsHeapMb = (typeof performance !== 'undefined' && performance.memory?.usedJSHeapSize)
          ? Math.round(performance.memory.usedJSHeapSize / (1024 * 1024))
          : 0;
        if (privMb > 0) {
          ramLineEl.innerHTML = `<span>💾 RAM Trạm Đọc:</span> <span>${Math.round(privMb)} / ${capMb} MB</span>${jsHeapMb > 0 ? ` · <span>Trình duyệt:</span> <span>${jsHeapMb} MB</span>` : ''}`;
        } else if (jsHeapMb > 0) {
          ramLineEl.innerHTML = `<span>💾 RAM Trình duyệt:</span> <span>${jsHeapMb} / ${capMb} MB</span>`;
        } else {
          ramLineEl.innerHTML = `<span>💾 Giới hạn RAM an toàn:</span> <span>&lt;= ${capMb} MB</span>`;
        }
      }
      const loaderSpSlider = modal.querySelector('#gd-loader-speed-slider');
      const loaderSpVal = modal.querySelector('#gd-loader-speed-val');
      const curSp = Math.max(0.60, Math.min(1.80, Number(st.speed || global.BiVoicePrefs?.getSpeed?.() || this.prefs?.speed || 1.0)));
      if (loaderSpSlider && document.activeElement !== loaderSpSlider) {
        loaderSpSlider.value = curSp.toFixed(2);
      }
      if (loaderSpVal) {
        loaderSpVal.textContent = `${curSp.toFixed(2)}×`;
      }
      const curEngMode = String(st.speedMode || this.prefs?.turboSpeedMode || 'turbo');
      const btnEngTurbo = modal.querySelector('#btn-gd-engmode-turbo');
      const btnEngOffline = modal.querySelector('#btn-gd-engmode-offline');
      if (btnEngTurbo) {
        btnEngTurbo.className = `text-left px-2.5 py-2 rounded-xl border transition min-h-[44px] ${
          curEngMode === 'turbo' ? 'border-emerald-400 bg-emerald-950/50 ring-1 ring-emerald-400/50' : 'border-zinc-700 bg-zinc-900/70 hover:bg-zinc-800/80'
        }`;
      }
      if (btnEngOffline) {
        btnEngOffline.className = `text-left px-2.5 py-2 rounded-xl border transition min-h-[44px] ${
          curEngMode === 'original_offline' ? 'border-amber-400 bg-amber-950/45 ring-1 ring-amber-400/50' : 'border-zinc-700 bg-zinc-900/70 hover:bg-zinc-800/80'
        }`;
      }
      const curTier = st.speedTier || this.prefs?.batchSpeedTier || 'auto';
      const setTierStyle = (btn, active, activeCls) => {
        if (!btn) return;
        btn.className = `text-center px-2 py-2 rounded-xl border transition min-h-[44px] ${
          active ? activeCls : 'border-zinc-700 bg-zinc-900/70 hover:bg-zinc-800/80'
        }`;
      };
      setTierStyle(btnTierEco, curTier === 'eco', 'border-sky-400 bg-sky-950/50 ring-1 ring-sky-400/50');
      setTierStyle(btnTierAuto, curTier === 'auto', 'border-emerald-400 bg-emerald-950/50 ring-1 ring-emerald-400/50');
      setTierStyle(btnTierTurbo, curTier === 'turbo', 'border-violet-400 bg-violet-950/50 ring-1 ring-violet-400/50');

      const isStream = st.playMode !== 'wait_100_percent';
      if (btnStream) {
        btnStream.className = `text-left p-2.5 rounded-xl border transition min-h-[54px] ${
          isStream ? 'border-cyan-400 bg-cyan-950/50 ring-1 ring-cyan-400/50' : 'border-zinc-700 bg-zinc-900/70 hover:bg-zinc-800/80'
        }`;
      }
      if (btnWait) {
        btnWait.className = `text-left p-2.5 rounded-xl border transition min-h-[54px] ${
          !isStream ? 'border-amber-400 bg-amber-950/45 ring-1 ring-amber-400/50' : 'border-zinc-700 bg-zinc-900/70 hover:bg-zinc-800/80'
        }`;
      }

      if (readyBox) {
        const canControl = st.isPlaying || st.isPaused || isDoneAll || st.doneCount > 0;
        readyBox.classList.toggle('hidden', !canControl);
        readyBox.classList.toggle('flex', canControl);
      }
      if (playToggle) {
        playToggle.textContent = st.isBuffering
          ? '⏳ Đang nạp câu sau...'
          : st.isPlaying
            ? '⏸️ Tạm dừng'
            : st.isPaused
              ? '▶️ Nghe tiếp'
              : '▶️ Nghe ngay';
      }
      if (failedBox && failedText) {
        const hasFail = st.failedCount > 0;
        failedBox.classList.toggle('hidden', !hasFail);
        failedBox.classList.toggle('flex', hasFail);
        if (hasFail) failedText.textContent = `⚠️ Còn ${st.failedCount} câu chưa tạo xong — bấm để thử tạo lại ngay.`;
      }

      if (showPill) {
        if (isDoneAll) {
          pill.className = 'fixed bottom-4 right-4 z-[2147483200] flex items-center gap-2 max-w-[calc(100vw-24px)] px-3.5 py-2.5 rounded-full border-2 border-emerald-400 bg-emerald-950/95 text-emerald-100 shadow-2xl text-xs font-bold hover:bg-emerald-900 transition';
          pill.textContent = '✅ Giọng đọc xong 100% · Bấm để mở';
        } else if (st.failedCount > 0) {
          pill.className = 'fixed bottom-4 right-4 z-[2147483200] flex items-center gap-2 max-w-[calc(100vw-24px)] px-3.5 py-2.5 rounded-full border-2 border-amber-400 bg-amber-950/95 text-amber-100 shadow-2xl text-xs font-bold hover:bg-amber-900 transition';
          pill.textContent = `⚠️ Giọng đọc ${st.pct}% (${st.failedCount} câu lỗi) · Bấm để mở`;
        } else {
          pill.className = 'fixed bottom-4 right-4 z-[2147483200] flex items-center gap-2 max-w-[calc(100vw-24px)] px-3.5 py-2.5 rounded-full border border-cyan-400/60 bg-zinc-950/95 text-cyan-100 shadow-2xl text-xs font-bold hover:bg-zinc-900 transition';
          pill.textContent = `🎙️ Đang chuẩn bị giọng đọc: ${st.pct}% (${st.doneCount}/${st.totalCount}) · Bấm mở`;
        }
      }

      // Thông báo nổi khi hoàn tất 100% (chỉ hiện 1 lần cho mỗi jobHash; không cắt ngang câu đang nghe!)
      if (isDoneAll && st.completedNotified && st.jobHash && this._lastCompleteToastHash !== st.jobHash) {
        this._lastCompleteToastHash = st.jobHash;
        const msgEl = completeToast.querySelector('#gd-complete-toast-msg');
        const playBtn = completeToast.querySelector('#btn-gd-complete-toast-play');
        if (msgEl) {
          msgEl.textContent = `✅ Đã xử lý xong hoàn toàn 100% giọng đọc (${st.totalCount}/${st.totalCount} câu)!`;
        }
        if (playBtn) {
          playBtn.textContent = st.isPlaying ? '▶️ Nghe từ đầu' : '▶️ Nghe ngay';
        }
        completeToast.classList.remove('hidden');
      }

      // v206: Đồng bộ dịch 5 ngôn ngữ ngay lập tức cho mọi dòng tiến độ động (không sót 1 chữ Việt!)
      if (NS.i18n && NS.i18n.currentLang && NS.i18n.currentLang !== 'vi') {
        if (showModal) NS.i18n.translateElement(modal);
        if (showPill) NS.i18n.translateElement(pill);
        if (!completeToast.classList.contains('hidden')) NS.i18n.translateElement(completeToast);
      }
    }

    async downloadLatestVoiceEngineFullBundle() {
      let verTag = global.__BI_APP_VERSION__ || 'v229';
      let dlUrl = './downloads/BiNovel-GiongDang-VoiceEngine-Full-Installer.zip';
      let fileName = 'BiNovel-GiongDang-VoiceEngine-Full-Installer.zip';
      try {
        const res = await fetch(`./downloads/voice_engine_manifest.json?t=${Date.now()}`, { cache: 'no-store' });
        if (res.ok) {
          const mf = await res.json();
          if (mf?.version) verTag = String(mf.version);
          if (mf?.downloadUrl) dlUrl = `${mf.downloadUrl}?v=${encodeURIComponent(verTag)}&h=${encodeURIComponent(mf.bundleHash || '')}`;
          if (mf?.fileName) fileName = String(mf.fileName);
        }
      } catch (_eMf) {}
      const a = document.createElement('a');
      a.href = dlUrl;
      a.download = fileName;
      a.rel = 'noopener';
      document.body.appendChild(a);
      a.click();
      a.remove();
      this.toast(`📦 Đang tải Trọn Bộ Trình Xử Lý Giọng Nói bản mới nhất (${verTag} · ~2,7 GB khi cài). Giải nén & chạy tệp .bat/.sh để cài mới hoặc tự cập nhật!`, 'success');
    }

    openColabFreeGpuModal() {
      if (typeof document === 'undefined') return;
      document.getElementById('modal-mod55-colab-gpu-free')?.remove();
      const COLAB_URL = 'https://colab.research.google.com/github/quycryparis-cyber/webtieuthuyetreal1/blob/main/scripts/giong-dang-server/GiongDang_Colab_GPU_Free.ipynb';
      const COLAB_IPYNB_DL = './downloads/GiongDang_Colab_GPU_Free.ipynb';

      const parseColabPairText = (rawText) => {
        const s = String(rawText || '').trim();
        if (!s || /^#@title|^#!/i.test(s)) return null;
        // 1. JSON payload {"url":"...","pin":"..."}
        if (s.startsWith('{') && s.endsWith('}')) {
          try {
            const j = JSON.parse(s);
            if (j?.url && /^https?:\/\//i.test(String(j.url))) {
              return { url: String(j.url).trim().replace(/\/+$/, ''), pin: String(j.pin || '').trim() };
            }
          } catch (_eJ) {}
        }
        // 2. Full App URL containing ?gd_cloud=...&gd_pin=...
        const deepMatch = s.match(/https?:\/\/[^\s"'<>]+?[?&](?:gd_cloud|gd_bridge)=[^\s"'<>]+/i);
        if (deepMatch) {
          try {
            const u = new URL(deepMatch[0]);
            const brUrl = String(u.searchParams.get('gd_cloud') || u.searchParams.get('gd_bridge') || '').trim().replace(/\/+$/, '');
            const brPin = String(u.searchParams.get('gd_pin') || '').trim();
            if (/^https?:\/\//i.test(brUrl)) return { url: brUrl, pin: brPin };
          } catch (_eU) {}
        }
        // 3. Short code gd://https://...#PIN
        const gdMatch = s.match(/gd:\/\/(https?:\/\/[^\s"'<>#]+)(?:#([A-Za-z0-9_-]+))?/i);
        if (gdMatch) {
          return { url: gdMatch[1].trim().replace(/\/+$/, ''), pin: String(gdMatch[2] || '').trim() };
        }
        // 4. Direct https://*.trycloudflare.com or any https:// URL
        const urlMatch = s.match(/https?:\/\/[^\s"'<>#]+(?:#([A-Za-z0-9_-]+))?/i);
        if (urlMatch) {
          const base = urlMatch[0].split('#')[0].trim().replace(/\/+$/, '');
          if (!base.includes('colab.research.google.com') && !base.includes('github.com')) {
            return { url: base, pin: String(urlMatch[1] || '').trim() };
          }
        }
        return null;
      };

      const savedUrl = String(this.prefs?.sidecarUrl || '').trim().replace(/\/+$/, '');
      const savedPin = String(this.prefs?.sidecarPin || this.prefs?.bridgePin || '').trim();
      const isSavedCloud = /^https:\/\//i.test(savedUrl) && !/127\.0\.0\.1|localhost/i.test(savedUrl);
      const prefilledPairCode = isSavedCloud ? `gd://${savedUrl}${savedPin ? `#${savedPin}` : ''}` : '';
      const isConnectedNow = Boolean(this.sidecarStatus?.ok);

      const ov = document.createElement('div');
      ov.id = 'modal-mod55-colab-gpu-free';
      ov.setAttribute('role', 'dialog');
      ov.setAttribute('aria-modal', 'true');
      ov.setAttribute('aria-label', 'Máy Chủ GPU Miễn Phí (Google Colab)');
      ov.setAttribute('data-at-id', 'modal-mod55-colab-gpu-free');
      ov.style.zIndex = 'var(--z-modal-top, 2147483300)';
      ov.className = 'fixed inset-0 flex items-center justify-center bg-black/80 backdrop-blur-sm p-2.5 sm:p-4';
      ov.innerHTML = `
        <div class="w-full max-w-lg rounded-2xl border-2 border-emerald-400/55 bg-zinc-950 text-zinc-100 shadow-2xl overflow-hidden flex flex-col max-h-[92dvh]">
          <div style="display:flex;flex-direction:row;flex-wrap:nowrap;align-items:flex-start;justify-content:space-between;gap:8px;" class="px-4 py-3 bg-gradient-to-r from-emerald-950/90 via-slate-900 to-teal-950/90 border-b border-emerald-500/35 shrink-0">
            <div class="flex-1 min-w-0">
              <div class="text-sm sm:text-base font-bold text-emerald-200 leading-snug break-words">☁️ Máy Chủ GPU Miễn Phí (Google Colab T4)</div>
              <div class="text-[11px] text-zinc-300 mt-0.5 leading-snug break-words">0 MB cài đặt · Giọng thật 95% trên cả Điện thoại &amp; Máy tính!</div>
            </div>
            <button type="button" id="btn-mod55-colab-close" data-at-id="btn-mod55-colab-close" aria-label="Đóng" class="shrink-0 min-h-[38px] px-3 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs cursor-pointer">✕ Đóng</button>
          </div>
          <div class="p-3.5 sm:p-4 space-y-3 overflow-y-auto text-xs leading-relaxed">
            ${isConnectedNow || isSavedCloud ? `
              <div id="mod55-colab-ready-banner" class="p-3 rounded-xl border-2 ${isConnectedNow ? 'border-emerald-400 bg-emerald-950/35' : 'border-sky-400/60 bg-sky-950/25'} space-y-2">
                <div class="font-extrabold ${isConnectedNow ? 'text-emerald-200' : 'text-sky-200'}">
                  ${isConnectedNow ? '✅ Máy Chủ Giọng Thật Đã Nối Sẵn — Chỉ cần bấm mở giọng thật!' : '🔗 Đã lưu sẵn liên kết Máy Chủ GPU gần nhất'}
                </div>
                <div class="text-[11px] text-zinc-300 font-mono break-all">${escHtml(prefilledPairCode || savedUrl || 'http://127.0.0.1:7865')}</div>
                <button type="button" id="btn-mod55-colab-open-voice-now" data-at-id="btn-mod55-colab-open-voice-now" class="w-full min-h-[42px] px-4 py-2 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-400 hover:from-emerald-400 hover:to-teal-300 text-zinc-950 font-extrabold text-xs sm:text-sm shadow-lg cursor-pointer">🎙️ Bấm Mở &amp; Đọc Giọng Thật Ngay</button>
              </div>
            ` : ''}

            <div class="p-3 rounded-xl border border-emerald-500/35 bg-emerald-950/20 space-y-1.5">
              <div class="font-bold text-emerald-300">⚡ Tại sao nên dùng Máy Chủ GPU Miễn Phí?</div>
              <ul class="list-disc pl-4 space-y-1 text-zinc-200 text-[11.5px]">
                <li>Google cấp miễn phí card NVIDIA T4 (15 GB VRAM) — dựng 50 câu trong khoảng 6 đến 12 giây!</li>
                <li>Không phải tải 2,7 GB hay chạy tệp trên máy — mở thẳng được trên Android, iPhone, Laptop và PC.</li>
                <li>Giữ trọn giọng thật của bạn kèm nhịp điệu tự nhiên, bảo vệ bằng mã PIN 6 số riêng tư.</li>
              </ul>
            </div>

            <div class="space-y-2.5">
              <div class="p-3 rounded-xl border border-zinc-800 bg-zinc-900/75 space-y-2">
                <div class="font-bold text-cyan-200">Bước 1 — Bật GPU miễn phí trên Google Colab (1 chạm)</div>
                <p class="text-[11px] text-zinc-300">Bấm nút dưới → bấm nút Play (▶) trên Colab. Khi Colab chạy xong, bấm thẳng nút xanh trên Colab là App tự dán sẵn đường dẫn &amp; mã PIN — bạn chỉ việc bấm đọc giọng thật!</p>
                <a href="${COLAB_URL}" target="_blank" rel="noopener noreferrer" id="btn-mod55-colab-launch" data-at-id="btn-mod55-colab-launch" class="inline-flex items-center justify-center gap-1.5 w-full min-h-[42px] px-4 py-2 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-zinc-950 font-bold text-xs shadow-lg">🚀 Mở Google Colab GPU Miễn Phí Ngay</a>
              </div>

              <div class="p-3 rounded-xl border border-zinc-800 bg-zinc-900/75 space-y-2">
                <div class="font-bold text-amber-200">Bước 2 — Nối tự động (Đã tự dán sẵn nếu có trong bộ nhớ tạm)</div>
                <p class="text-[11px] text-zinc-300">Nếu bạn bấm nút xanh trên Colab hoặc chép mã nối nhanh, ô dưới sẽ tự nhận diện và dán sẵn:</p>
                <div class="flex flex-wrap gap-1.5">
                  <input type="text" id="inp-mod55-colab-pair" value="${escHtml(prefilledPairCode)}" placeholder="Tự dán mã gd://...#PIN hoặc đường dẫn từ Colab..." class="flex-1 min-w-[180px] px-3 py-2 min-h-[38px] rounded-xl bg-zinc-950 border border-zinc-700 text-xs text-sky-200 font-mono" />
                  <button type="button" id="btn-mod55-colab-autopaste" data-at-id="btn-mod55-colab-autopaste" class="px-3 py-2 min-h-[38px] rounded-xl bg-amber-400 hover:bg-amber-300 text-zinc-950 font-bold text-xs cursor-pointer">📋 Tự dán &amp; Nối</button>
                  <button type="button" id="btn-mod55-colab-connect" data-at-id="btn-mod55-colab-connect" class="px-3.5 py-2 min-h-[38px] rounded-xl bg-sky-500 hover:bg-sky-400 text-zinc-950 font-bold text-xs cursor-pointer">🔗 Nối ngay</button>
                </div>
              </div>

              <div class="p-3 rounded-xl border-2 border-indigo-500/50 bg-indigo-950/25 space-y-2">
                <div class="font-bold text-indigo-200">Bước 3 (Tùy chọn) — Tải Máy Chủ Giọng Nói (~2,7 GB) Về Máy Tính</div>
                <p class="text-[11px] text-zinc-300">Muốn chạy 100% nội bộ trên máy tính không cần mở Google Colab? Tải trọn bộ Máy Chủ Giọng Nói bản mới nhất (tự giữ nguyên 2,7 GB khi cập nhật bản mới):</p>
                <div class="flex flex-wrap gap-2">
                  <button type="button" id="btn-colab-modal-download-27gb" data-at-id="btn-colab-modal-download-27gb" class="flex-1 min-w-[200px] min-h-[42px] px-3.5 py-2 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-500 hover:to-violet-500 text-white font-extrabold text-xs shadow-lg cursor-pointer">📦 Tải Máy Chủ Giọng Nói Về Máy (~2,7 GB · Mới nhất)</button>
                  <a href="${COLAB_IPYNB_DL}" download="GiongDang_Colab_GPU_Free.ipynb" id="btn-colab-modal-download-ipynb" data-at-id="btn-colab-modal-download-ipynb" class="inline-flex items-center justify-center min-h-[42px] px-3 py-2 rounded-xl border border-indigo-400/50 bg-zinc-900 hover:bg-zinc-800 text-indigo-200 font-bold text-xs cursor-pointer">📓 Tải tệp Colab (.ipynb)</a>
                </div>
              </div>
            </div>
          </div>
        </div>
      `;
      document.body.appendChild(ov);

      const connectWithParsed = async (parsed, silentFail = false) => {
        if (!parsed || !parsed.url) return false;
        this.applyQuickPairData({ url: parsed.url, pin: parsed.pin }, true);
        await this.refreshSidecarStatusQuietly();
        if (this.sidecarStatus?.ok) {
          this.toast('✅ Đã tự nối thành công Máy Chủ GPU Miễn Phí! Bạn chỉ việc bấm đọc giọng thật ngay.', 'success');
          closeFn();
          this.render();
          return true;
        }
        if (!silentFail) {
          this.toast('⚠️ Đã lưu địa chỉ Colab nhưng chưa nhận phản hồi — hãy kiểm tra tab Colab vẫn đang chạy.', 'warn');
        }
        return false;
      };

      const tryAutoPasteFromClipboard = async (interactive = false) => {
        try {
          if (!navigator.clipboard?.readText) return false;
          const clip = await navigator.clipboard.readText();
          const parsed = parseColabPairText(clip);
          if (!parsed) {
            if (interactive) {
              this.toast('⚠️ Bộ nhớ tạm chưa có mã nối từ Colab (hãy bấm nút Sao chép mã màu xanh ở trang Colab trước).', 'warn');
            }
            return false;
          }
          const inp = ov.querySelector('#inp-mod55-colab-pair');
          const code = `gd://${parsed.url}${parsed.pin ? `#${parsed.pin}` : ''}`;
          if (inp) inp.value = code;
          return await connectWithParsed(parsed, !interactive);
        } catch (_eClip) {
          if (interactive) {
            this.toast('⚠️ Trình duyệt chặn đọc bộ nhớ tạm — hãy chạm vào ô trên rồi chọn Dán (Paste).', 'warn');
          }
          return false;
        }
      };

      const onWindowFocus = () => {
        if (document.body.contains(ov)) {
          tryAutoPasteFromClipboard(false);
        }
      };
      global.addEventListener?.('focus', onWindowFocus);

      const closeFn = () => {
        global.removeEventListener?.('focus', onWindowFocus);
        ov.remove();
      };

      ov.querySelector('#btn-mod55-colab-close')?.addEventListener('click', closeFn);
      ov.addEventListener('click', (e) => { if (e.target === ov) closeFn(); });
      ov.querySelector('#btn-mod55-colab-open-voice-now')?.addEventListener('click', async () => {
        closeFn();
        if (!this.isOpen) this.open();
        this.activeTab = 'studio';
        this.render();
        await this.refreshSidecarStatusQuietly();
        const speakBtn = document.getElementById('btn-mod55-speak-now');
        speakBtn?.scrollIntoView?.({ behavior: 'smooth', block: 'center' });
      });
      ov.querySelector('#btn-colab-modal-download-27gb')?.addEventListener('click', () => {
        this.downloadLatestVoiceEngineFullBundle();
      });
      ov.querySelector('#btn-mod55-colab-autopaste')?.addEventListener('click', () => {
        tryAutoPasteFromClipboard(true);
      });
      ov.querySelector('#btn-mod55-colab-connect')?.addEventListener('click', async () => {
        const raw = String(ov.querySelector('#inp-mod55-colab-pair')?.value || '').trim();
        const parsed = parseColabPairText(raw);
        if (!parsed) {
          this.toast('⚠️ Ô đang chứa văn bản không phải mã nối Colab! Hãy bấm nút xanh trên Colab hoặc dán mã gd://...#PIN.', 'warn');
          return;
        }
        await connectWithParsed(parsed, false);
      });

      // Tự thử đọc bộ nhớ tạm ngay khi mở khung (nếu người dùng vừa sao chép link từ Colab về)
      if (!isConnectedNow) {
        setTimeout(() => { if (document.body.contains(ov)) tryAutoPasteFromClipboard(false); }, 180);
      }

      if (NS.i18n?.currentLang && NS.i18n.currentLang !== 'vi') {
        NS.i18n.translateElement(ov);
      }
    }

    consumeDeepLinkBridgeParams() {
      try {
        if (typeof global.location === 'undefined' || !global.location.search) return false;
        const sp = new URLSearchParams(global.location.search);
        const brUrl = String(sp.get('gd_cloud') || sp.get('gd_bridge') || '').trim().replace(/\/+$/, '');
        const brPin = String(sp.get('gd_pin') || '').trim();
        const isCloud = Boolean(sp.get('gd_cloud'));
        if (brUrl && /^https?:\/\//i.test(brUrl)) {
          this.applyQuickPairData({ url: brUrl, pin: brPin }, false);
          sp.delete('gd_cloud');
          sp.delete('gd_bridge');
          sp.delete('gd_pin');
          const cleanQs = sp.toString();
          const newUrl = `${global.location.pathname}${cleanQs ? `?${cleanQs}` : ''}${global.location.hash || ''}`;
          global.history?.replaceState?.(null, '', newUrl);
          if (isCloud) {
            setTimeout(async () => {
              try {
                if (typeof this.open === 'function') this.open();
                this.activeTab = 'studio';
                await this.refreshSidecarStatusQuietly();
                this.render();
              } catch (_eOpen) {}
              this.toast?.('✅ Đã tự nối sẵn Máy Chủ GPU Miễn Phí (Google Colab)! Chỉ việc bấm «🎙️ Đọc Bằng Giọng Của Bạn» là chạy ngay.', 'success');
            }, 900);
          }
          return true;
        }
      } catch (_eDl) {}
      return false;
    }

    init() {
      if (this._initialized) return this;
      this._initialized = true;
      this.consumeDeepLinkBridgeParams();
      this.bindGlobalFeatureReadAloud();
      this.bindGlobalBatchProgressUi();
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
