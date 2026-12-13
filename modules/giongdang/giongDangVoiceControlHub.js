/**
 * ============================================================================
 * 🎙️ BI NOVEL STUDIO — BỘ ĐIỀU KHIỂN GIỌNG ĐỌC HỢP NHẤT & CHỌN VỊ TRÍ CÂU/ĐOẠN (v212)
 * (modules/giongdang/giongDangVoiceControlHub.js)
 * ============================================================================
 * - Hợp nhất điều khiển cho TẤT CẢ các chức năng nối Giọng Đăng:
 *     (1) Chuyển nóng 1 chạm: [🎙️ Giọng Đăng] <-> [🤖 Giọng AI Hệ Thống (Đọc ngay)]
 *     (2) Nút [⏮️ Nghe từ đầu] tua ngay về câu #1 đọc liền mạch tới cuối
 *     (3) Nút [🎯 Chọn vị trí cụ thể] mở #modal-gd-position-picker:
 *         • Hiển thị toàn bộ văn bản liền mạch như trang sách (nhóm theo đoạn <p>)
 *         • MỖI CÂU bọc khung mềm nội tuyến (`inline` + `box-decoration-break: clone`)
 *           chạm trực tiếp như nút bấm ngay trong dòng văn bản!
 *         • 2 chế độ: "Nghe từ câu chọn trở đi" hoặc "Chỉ nghe đoạn chọn (A → B)"
 *           (chạm nút đầu đoạn "📌 Chọn đoạn này" hoặc chạm câu đầu A → câu cuối B)
 *         • Tối ưu 60fps Mobile 375px cho 20.000+ từ: `content-visibility: auto`,
 *           `data-i18n-ignore="true"`, dựng 40 đoạn/frame, 1 event listener duy nhất!
 *     (4) Hợp nhất #gd-bg-progress-pill thành 1 thanh nổi gọn #gd-unified-reader-dock.
 * ============================================================================
 */
(function initGiongDangVoiceControlHub(global) {
  'use strict';

  const NS = (global.NoirStudio = global.NoirStudio || {});
  if (NS.__V212_VOICE_CONTROL_HUB_READY__) return;
  NS.__V212_VOICE_CONTROL_HUB_READY__ = true;

  const STYLE_ID = 'bi-v212-voice-hub-styles';
  const DOCK_ID = 'gd-unified-reader-dock';
  const PICKER_ID = 'modal-gd-position-picker';

  const LANG6_TO_BCP47 = Object.freeze({
    vi: 'vi-VN',
    en: 'en-US',
    'zh-CN': 'zh-CN',
    'zh-TW': 'zh-TW',
    ko: 'ko-KR',
    ja: 'ja-JP',
  });

  const esc = (s) =>
    String(s ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');

  const tr = (s) =>
    NS.i18n?.translateText ? NS.i18n.translateText(String(s || '')) : String(s || '');

  function normalizeLang6(raw) {
    const s = String(raw || 'vi').toLowerCase();
    if (s.startsWith('en')) return 'en';
    if (s === 'zh-tw' || s === 'zh-hk' || s.includes('hant')) return 'zh-TW';
    if (s.startsWith('zh')) return 'zh-CN';
    if (s.startsWith('ko')) return 'ko';
    if (s.startsWith('ja')) return 'ja';
    return 'vi';
  }

  function ensureStyles() {
    if (typeof document === 'undefined' || document.getElementById(STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = `
      #${PICKER_ID} .gd-p {
        margin: 0 0 14px 0;
        line-height: 2.08;
        font-size: 14.5px;
        color: #e4e4e7;
        content-visibility: auto;
        contain-intrinsic-size: auto 72px;
        word-break: normal;
        overflow-wrap: break-word;
      }
      #${PICKER_ID} .gd-p-pick {
        display: inline-flex;
        align-items: center;
        gap: 3px;
        margin-right: 6px;
        padding: 1px 7px;
        border-radius: 999px;
        border: 1px solid rgba(56, 189, 248, 0.42);
        background: rgba(14, 116, 144, 0.28);
        color: #7dd3fc;
        font-size: 10.5px;
        font-weight: 700;
        vertical-align: middle;
        cursor: pointer;
        line-height: 1.5;
      }
      #${PICKER_ID} .gd-p-pick:hover {
        background: rgba(14, 165, 233, 0.42);
        color: #ffffff;
      }
      #${PICKER_ID} .gd-s {
        display: inline;
        padding: 2px 5px;
        margin: 0 2px;
        border-radius: 7px;
        border: 1px solid rgba(148, 163, 184, 0.24);
        background: rgba(39, 39, 42, 0.52);
        cursor: pointer;
        -webkit-box-decoration-break: clone;
        box-decoration-break: clone;
      }
      #${PICKER_ID} .gd-s:hover {
        border-color: rgba(56, 189, 248, 0.72);
        background: rgba(14, 116, 144, 0.3);
      }
      #${PICKER_ID} .gd-s.is-selected {
        border-color: rgba(16, 185, 129, 0.85);
        background: rgba(6, 95, 70, 0.48);
        color: #ecfdf5;
      }
      #${PICKER_ID} .gd-s.is-start-anchor {
        border-color: rgba(251, 191, 36, 0.95);
        background: rgba(180, 83, 9, 0.55);
        color: #fef3c7;
      }
      #${PICKER_ID} .gd-s.is-active-playing {
        border-color: rgba(192, 132, 252, 0.95);
        background: rgba(107, 33, 168, 0.58);
        color: #ffffff;
      }
      #${PICKER_ID} .gd-s-num {
        display: inline-block;
        font-size: 10px;
        font-weight: 700;
        color: #94a3b8;
        margin-right: 4px;
        user-select: none;
        vertical-align: baseline;
      }
      #${PICKER_ID} .gd-s.is-selected .gd-s-num,
      #${PICKER_ID} .gd-s.is-start-anchor .gd-s-num,
      #${PICKER_ID} .gd-s.is-active-playing .gd-s-num {
        color: #fde68a;
      }
      #${DOCK_ID} {
        position: fixed;
        right: 12px;
        bottom: 14px;
        z-index: 44;
        max-width: min(calc(100vw - 24px), 520px);
      }
      @media (max-width: 768px) {
        #${DOCK_ID} {
          left: 8px;
          right: 8px;
          bottom: 70px;
          max-width: none;
        }
      }
    `;
    document.head.appendChild(style);
  }

  /**
   * Dựng tài liệu 1-to-1 chuẩn (CanonicalUnitDoc) dùng chung cho cả Giọng Đăng & Giọng AI Hệ Thống.
   */
  function buildCanonicalDoc(rawText, lang = 'vi', modePreset = 'auto') {
    const clean = String(rawText || '').trim();
    if (!clean) return { rawNorm: '', chunks: [], paragraphs: [], totalWords: 0 };
    const orch = NS.giongDangOrchestrator;
    let doc = null;
    if (orch?.prepareLosslessDocument) {
      doc = orch.prepareLosslessDocument(clean, normalizeLang6(lang), {
        maxChars: 240,
        enableSmartPacking: true,
        modePreset: modePreset || 'auto',
      });
    } else {
      // Dự phòng độc lập nếu orchestrator chưa nạp
      const rawNorm = clean.replace(/\r\n/g, '\n');
      const lines = rawNorm.split(/\n+/).map((l) => l.trim()).filter(Boolean);
      const chunks = [];
      lines.forEach((line, pIdx) => {
        const sents = line.split(/(?<=[.!?。！？…])\s+/).map((s) => s.trim()).filter(Boolean);
        sents.forEach((txt, sIdx) => {
          chunks.push({
            index: chunks.length,
            paraIdx: pIdx,
            rawText: txt,
            speakText: txt,
            text: txt,
            isParagraphEnd: sIdx === sents.length - 1,
            isCuePause: false,
            pauseAfterMs: sIdx === sents.length - 1 ? 140 : 60,
          });
        });
      });
      doc = {
        rawNorm,
        chunks,
        rawSentenceCount: chunks.length,
        totalWords: rawNorm.split(/\s+/).filter(Boolean).length,
        totalChunks: chunks.length,
        losslessVerified: true,
      };
    }

    // Nhóm sẵn thành paragraphs[] theo paraIdx để render 60fps & chọn cả đoạn 1 chạm
    const paraMap = new Map();
    const paragraphs = [];
    for (let i = 0; i < (doc.chunks || []).length; i += 1) {
      const ch = doc.chunks[i];
      const pId = Number.isFinite(Number(ch.paraIdx)) ? Number(ch.paraIdx) : 0;
      if (!paraMap.has(pId)) {
        const pObj = { paraIdx: pId, startIdx: i, endIdx: i, chunks: [] };
        paraMap.set(pId, pObj);
        paragraphs.push(pObj);
      }
      const pObj = paraMap.get(pId);
      pObj.endIdx = i;
      pObj.chunks.push(ch);
    }
    doc.paragraphs = paragraphs;
    return doc;
  }

  class VoiceControlHub {
    constructor() {
      this._sessionGen = 0;
      this._activeSession = null;
      this._preferredVoiceMode = this._loadPreferredMode();
      this._dockEl = null;
      this._pickerEl = null;
      this._pickerRenderRaf = 0;
      this._tab1EditBound = false;
      this._orchUnsub = null;
      this._bindOrchestratorBridge();
    }

    _loadPreferredMode() {
      try {
        const saved = global.localStorage?.getItem('bi_voice_hub_mode_v212');
        if (saved === 'system_ai' || saved === 'giongdang') return saved;
      } catch (_e) {}
      return NS.giongDang?.isDefaultAppVoiceEnabled?.() ? 'giongdang' : 'system_ai';
    }

    _savePreferredMode(mode) {
      const clean = mode === 'system_ai' ? 'system_ai' : 'giongdang';
      this._preferredVoiceMode = clean;
      try {
        global.localStorage?.setItem('bi_voice_hub_mode_v212', clean);
      } catch (_e) {}
      return clean;
    }

    getPreferredVoiceMode() {
      return this._preferredVoiceMode;
    }

    getSession() {
      return this._activeSession ? { ...this._activeSession } : null;
    }

    _bindOrchestratorBridge() {
      if (this._orchUnsub || !NS.giongDangOrchestrator?.subscribe) return;
      this._orchUnsub = NS.giongDangOrchestrator.subscribe((st) => {
        if (!this._activeSession || this._activeSession.voiceMode !== 'giongdang') return;
        if (Number.isFinite(Number(st.activeSentenceIdx)) && st.activeSentenceIdx >= 0) {
          this._activeSession.currentIdx = st.activeSentenceIdx;
        }
        this._activeSession.isPlaying = Boolean(st.isPlaying);
        this._activeSession.isPaused = Boolean(st.isPaused);
        this._activeSession.pct = Number(st.pct || 0);
        this._activeSession.phase = st.phase || 'idle';
        this._activeSession.statusLine = st.statusLine || '';
        this._renderDock();
        this._syncPickerActiveHighlight();
      });
    }

    _bindTab1LiveEditWatcher() {
      if (this._tab1EditBound || typeof document === 'undefined') return;
      const ta = document.getElementById('textarea-chapter-content');
      if (!ta) return;
      this._tab1EditBound = true;
      let timer = null;
      ta.addEventListener('input', () => {
        if (!this._activeSession || this._activeSession.sourceId !== 'tab1_editor') return;
        clearTimeout(timer);
        timer = setTimeout(() => {
          if (!this._activeSession || this._activeSession.sourceId !== 'tab1_editor') return;
          const liveNow = String(ta.value || '').trim();
          const dirty = liveNow !== this._activeSession.rawText;
          if (dirty !== Boolean(this._activeSession.textDirty)) {
            this._activeSession.textDirty = dirty;
            this._renderDock();
          }
        }, 700);
      });
    }

    _stopAllEnginesSync() {
      try { NS.giongDangOrchestrator?.stop?.(true); } catch (_e1) {}
      try { NS.giongDangDirector?.synth?.stop?.(); } catch (_e2) {}
      try { NS.neuralVoice?.stop?.(); } catch (_e3) {}
      try { global.speechSynthesis?.pause?.(); global.speechSynthesis?.cancel?.(); } catch (_e4) {}
      if (!this._stoppingMod55Guard) {
        this._stoppingMod55Guard = true;
        try { NS.giongDang?.stopAllAudio?.(true); } catch (_e5) {}
        this._stoppingMod55Guard = false;
      }
    }

    stop(hideDock = true) {
      this._sessionGen += 1;
      this._stopAllEnginesSync();
      if (this._activeSession) {
        this._activeSession.isPlaying = false;
        this._activeSession.isPaused = false;
        this._activeSession.phase = 'stopped';
        if (typeof this._activeSession.onComplete === 'function') {
          try { this._activeSession.onComplete({ cancelled: true }); } catch (_e) {}
        }
      }
      if (hideDock) {
        this._activeSession = null;
        if (this._dockEl) this._dockEl.classList.add('hidden');
      } else {
        this._renderDock();
      }
      return true;
    }

    /**
     * Mở phiên đọc hợp nhất và phát ngay từ [startIndex .. endIndex] bằng Giọng Đăng HOẶC Giọng AI Hệ Thống!
     */
    openSessionAndPlay(rawText, opts = {}) {
      this._bindOrchestratorBridge();
      this._bindTab1LiveEditWatcher();
      const text = String(rawText || '').trim();
      if (!text) {
        NS.utils?.showToast?.(`⚠️ ${tr('Chưa có văn bản để đọc.')}`, 'warning', 2500);
        return false;
      }

      const sourceId = opts.sourceId || 'generic';
      const lang = normalizeLang6(
        opts.lang ||
          NS.giongDangLangPicker?.getModuleLang?.(sourceId, NS.giongDang?.getCurrentUiLang6?.() || 'vi') ||
          NS.giongDang?.getCurrentUiLang6?.() ||
          NS.i18n?.getCurrentLang?.() ||
          'vi'
      );
      const voiceMode = opts.voiceMode === 'system_ai' || opts.voiceMode === 'giongdang'
        ? opts.voiceMode
        : this._preferredVoiceMode;
      this._savePreferredMode(voiceMode);

      // v234 (SPEC Gate G2): Mở Pop-up Xác nhận AI (3 trạng thái cache) trước khi tạo Giọng Đăng cho văn bản dài (>= 8 đơn vị)
      if (
        voiceMode === 'giongdang' &&
        !opts.skipPreSynthesisGate &&
        !opts.ephemeral &&
        !opts.hasAiScript &&
        NS.giongDangPreSynthModal?.open
      ) {
        const unitCount = NS.giongDangAiScript?.countWordsMultilingual
          ? NS.giongDangAiScript.countWordsMultilingual(text, lang)
          : text.split(/\s+/).filter(Boolean).length;
        if (unitCount >= 8) {
          NS.giongDangPreSynthModal.open({
            sourceModule: sourceId,
            docId: opts.docId || sourceId,
            title: opts.sourceLabel || tr('Đọc văn bản'),
            rawText: text,
            lang,
            contextType: opts.contextType || 'novel',
            phoneticMode: opts.phoneticMode || (opts.contextType === 'language_learning' ? 'B' : 'A'),
          }).then((gateRes) => {
            if (!gateRes || gateRes.cancelled) {
              if (typeof opts.onComplete === 'function') {
                try { opts.onComplete({ cancelled: true }); } catch (_eC) {}
              }
              return;
            }
            this.openSessionAndPlay(gateRes.textToSpeak || text, {
              ...opts,
              lang: gateRes.lang || lang,
              hasAiScript: Boolean(gateRes.hasAiScript),
              phoneticMode: gateRes.phoneticMode || opts.phoneticMode || 'A',
              precomputedDoc: gateRes.hasAiScript ? null : opts.precomputedDoc,
              skipPreSynthesisGate: true,
            });
          });
          return true;
        }
      }

      const doc = opts.precomputedDoc?.chunks?.length
        ? opts.precomputedDoc
        : buildCanonicalDoc(text, lang, opts.modePreset || 'auto');
      if (!doc.chunks.length) {
        NS.utils?.showToast?.(`⚠️ ${tr('Không tìm thấy câu hợp lệ để đọc.')}`, 'warning', 2500);
        return false;
      }

      const n = doc.chunks.length;
      const startIdx = Math.max(0, Math.min(n - 1, Math.floor(Number(opts.startIndex) || 0)));
      const endIdx = Math.max(
        startIdx,
        Math.min(n - 1, opts.endIndex !== undefined && opts.endIndex !== null ? Math.floor(Number(opts.endIndex)) : n - 1)
      );
      const rangeOnly = Boolean(opts.rangeOnly);

      // Tăng sessionGen đồng bộ & dừng cả 2 engine trước khi mở khóa âm thanh ngay trong click stack!
      const gen = ++this._sessionGen;
      this._stopAllEnginesSync();
      try { NS.giongDangOrchestrator?.orchestrator?._unlockAudioSync?.(); } catch (_eU) {}

      this._activeSession = {
        rawText: text,
        doc,
        lang,
        voiceMode,
        startIdx,
        endIdx,
        rangeOnly,
        currentIdx: startIdx,
        isPlaying: true,
        isPaused: false,
        pct: voiceMode === 'system_ai' ? 100 : 0,
        phase: voiceMode === 'system_ai' ? 'playing' : 'rendering',
        statusLine:
          voiceMode === 'system_ai'
            ? `🤖 ${tr('Đang đọc tức thì bằng Giọng AI Hệ Thống')} (#${startIdx + 1}/${n})`
            : `🎙️ ${tr('Đang khởi phát Giọng Đăng')} (#${startIdx + 1}/${n})`,
        sourceId: opts.sourceId || 'generic',
        sourceLabel: opts.sourceLabel || tr('Đọc văn bản'),
        getLiveTextFn: typeof opts.getLiveTextFn === 'function' ? opts.getLiveTextFn : null,
        textDirty: false,
        rate: Number(opts.rate || NS.giongDang?.prefs?.speed || 1.0),
        modePreset: opts.modePreset || 'auto',
        onComplete: typeof opts.onComplete === 'function' ? opts.onComplete : null,
        sessionGen: gen,
      };

      this._renderDock();
      this._syncPickerActiveHighlight();

      if (voiceMode === 'system_ai') {
        const bcp = LANG6_TO_BCP47[lang] || 'vi-VN';
        const ok = NS.neuralVoice?.speakFromUnits?.(doc, bcp, {
          startIndex: startIdx,
          endIndex: endIdx,
          rate: this._activeSession.rate,
          onSentenceActive: (idx) => {
            if (gen !== this._sessionGen || !this._activeSession) return;
            this._activeSession.currentIdx = idx;
            this._activeSession.isPlaying = true;
            this._activeSession.statusLine = `🤖 ${tr('Giọng AI Hệ Thống')} · #${idx + 1}/${n}`;
            this._renderDock();
            this._syncPickerActiveHighlight();
          },
          onComplete: (info) => {
            if (gen !== this._sessionGen || !this._activeSession) return;
            this._activeSession.isPlaying = false;
            this._activeSession.phase = 'completed';
            this._activeSession.statusLine = `✅ ${tr('Đã đọc xong')}`;
            this._renderDock();
            if (typeof opts.onComplete === 'function') opts.onComplete(info);
          },
        });
        if (!ok && global.speechSynthesis) {
          // Dự phòng tối thiểu nếu mod33 chưa sẵn sàng
          const sliceText = doc.chunks.slice(startIdx, endIdx + 1).map((c) => c.speakText || c.text).join(' ');
          const u = new global.SpeechSynthesisUtterance(sliceText.slice(0, 1200));
          u.lang = bcp;
          u.onend = () => {
            if (gen !== this._sessionGen || !this._activeSession) return;
            this._activeSession.isPlaying = false;
            this._renderDock();
          };
          global.speechSynthesis.speak(u);
        }
        return true;
      }

      // Chế độ Giọng Đăng (Mod 55 + Orchestrator có ưu tiên startIndex / endIndex / rangeOnly!)
      if (NS.giongDang?.speakExternal) {
        NS.giongDang.speakExternal(text, lang, {
          precomputedDoc: doc,
          startIndex: startIdx,
          endIndex: endIdx,
          rangeOnly,
          hasAiScript: Boolean(opts.hasAiScript),
          phoneticMode: opts.phoneticMode || 'A',
          rate: this._activeSession.rate,
          modePreset: this._activeSession.modePreset,
          showLoadingModal: opts.showLoadingModal !== undefined ? Boolean(opts.showLoadingModal) : true,
          isStaleFn: () => gen !== this._sessionGen,
          onSentenceActive: (idx) => {
            if (gen !== this._sessionGen || !this._activeSession) return;
            this._activeSession.currentIdx = idx;
            this._renderDock();
            this._syncPickerActiveHighlight();
          },
          onComplete: (info) => {
            if (gen !== this._sessionGen || !this._activeSession) return;
            this._activeSession.isPlaying = false;
            this._renderDock();
            if (typeof opts.onComplete === 'function') opts.onComplete(info);
          },
        });
        return true;
      }
      return false;
    }

    /**
     * Chuyển nóng giữa Giọng Đăng <-> Giọng AI Hệ Thống ngay tại câu hiện tại!
     */
    switchVoiceMode(nextMode) {
      const targetMode = nextMode === 'system_ai' ? 'system_ai' : 'giongdang';
      this._savePreferredMode(targetMode);
      if (!this._activeSession) return false;
      const s = this._activeSession;
      return this.openSessionAndPlay(s.rawText, {
        precomputedDoc: s.doc,
        lang: s.lang,
        voiceMode: targetMode,
        startIndex: s.currentIdx || s.startIdx || 0,
        endIndex: s.endIdx,
        rangeOnly: s.rangeOnly,
        sourceId: s.sourceId,
        sourceLabel: s.sourceLabel,
        getLiveTextFn: s.getLiveTextFn,
        rate: s.rate,
        modePreset: s.modePreset,
        showLoadingModal: targetMode === 'giongdang',
        onComplete: s.onComplete,
      });
    }

    /**
     * ⏮️ Nghe từ đầu: tua về câu #1 (index 0) và đọc liền mạch tới hết văn bản!
     */
    playFromStart(rawTextOpt = null, opts = {}) {
      const s = this._activeSession;
      if (!rawTextOpt && s && s.doc?.chunks?.length) {
        const n = s.doc.chunks.length;
        // Nếu đang chạy Giọng Đăng cùng doc -> tận dụng reconfigureRange giữ 100% cache!
        if (s.voiceMode === 'giongdang' && NS.giongDangOrchestrator?.reconfigureRange && NS.giongDangOrchestrator?.getState?.().totalCount > 0) {
          s.startIdx = 0;
          s.endIdx = n - 1;
          s.rangeOnly = false;
          s.currentIdx = 0;
          s.isPlaying = true;
          NS.giongDangOrchestrator.reconfigureRange(0, n - 1, false, true);
          this._renderDock();
          this._syncPickerActiveHighlight();
          NS.utils?.showToast?.(`⏮️ ${tr('Đang phát lại từ câu đầu tiên (#1)!')}`, 'info', 2200);
          return true;
        }
        return this.openSessionAndPlay(s.rawText, {
          precomputedDoc: s.doc,
          lang: s.lang,
          voiceMode: opts.voiceMode || s.voiceMode,
          startIndex: 0,
          endIndex: n - 1,
          rangeOnly: false,
          sourceId: s.sourceId,
          sourceLabel: s.sourceLabel,
          getLiveTextFn: s.getLiveTextFn,
          rate: s.rate,
          modePreset: s.modePreset,
          onComplete: s.onComplete,
        });
      }
      const text = String(rawTextOpt || '').trim();
      if (!text) return false;
      return this.openSessionAndPlay(text, { ...opts, startIndex: 0, rangeOnly: false });
    }

    togglePlayPause() {
      const s = this._activeSession;
      if (!s) return;
      if (s.voiceMode === 'giongdang') {
        const st = NS.giongDangOrchestrator?.getState?.();
        if (st?.isPlaying) NS.giongDangOrchestrator?.pause?.();
        else NS.giongDangOrchestrator?.resume?.();
        return;
      }
      if (s.isPlaying) {
        this._stopAllEnginesSync();
        s.isPlaying = false;
        s.isPaused = true;
        s.phase = 'paused';
        this._renderDock();
      } else {
        this.openSessionAndPlay(s.rawText, {
          precomputedDoc: s.doc,
          lang: s.lang,
          voiceMode: 'system_ai',
          startIndex: s.currentIdx || 0,
          endIndex: s.endIdx,
          rangeOnly: s.rangeOnly,
          sourceId: s.sourceId,
          sourceLabel: s.sourceLabel,
          getLiveTextFn: s.getLiveTextFn,
          rate: s.rate,
          modePreset: s.modePreset,
          onComplete: s.onComplete,
        });
      }
    }

    /**
     * Đồng bộ lại văn bản khi tác giả sửa chữ ở Tab 1 giữa chừng (giữ nguyên vị trí tương đồng gần nhất!)
     */
    refreshFromLiveText() {
      const s = this._activeSession;
      if (!s || typeof s.getLiveTextFn !== 'function') return;
      const fresh = String(s.getLiveTextFn() || '').trim();
      if (!fresh) return;
      const oldChunkText = String(s.doc?.chunks?.[s.currentIdx]?.text || '').slice(0, 24);
      const oldRatio = s.doc?.chunks?.length ? s.currentIdx / s.doc.chunks.length : 0;
      const newDoc = buildCanonicalDoc(fresh, s.lang, s.modePreset);
      let mappedIdx = Math.min(newDoc.chunks.length - 1, Math.round(oldRatio * newDoc.chunks.length));
      if (oldChunkText.length >= 8) {
        const found = newDoc.chunks.findIndex((c) => String(c.text || '').includes(oldChunkText));
        if (found >= 0) mappedIdx = found;
      }
      this.openSessionAndPlay(fresh, {
        precomputedDoc: newDoc,
        lang: s.lang,
        voiceMode: s.voiceMode,
        startIndex: Math.max(0, mappedIdx),
        endIndex: newDoc.chunks.length - 1,
        rangeOnly: false,
        sourceId: s.sourceId,
        sourceLabel: s.sourceLabel,
        getLiveTextFn: s.getLiveTextFn,
        rate: s.rate,
        modePreset: s.modePreset,
        onComplete: s.onComplete,
      });
    }

    // ========================================================================
    // THANH ĐIỀU KHIỂN NỔI HỢP NHẤT (#gd-unified-reader-dock)
    // ========================================================================
    _ensureDock() {
      ensureStyles();
      if (this._dockEl && document.body.contains(this._dockEl)) return this._dockEl;
      const el = document.createElement('div');
      el.id = DOCK_ID;
      el.setAttribute('data-at-id', 'gd-unified-reader-dock');
      el.className = 'hidden rounded-2xl border border-cyan-400/55 bg-zinc-950/95 backdrop-blur-md text-zinc-100 shadow-2xl p-2.5 space-y-2';
      document.body.appendChild(el);
      this._dockEl = el;
      return el;
    }

    _renderDock() {
      if (typeof document === 'undefined') return;
      const s = this._activeSession;
      const dock = this._ensureDock();
      // Ẩn viên thuốc cũ #gd-bg-progress-pill khi Dock hợp nhất đang hiện (tránh chồng chéo Mobile 375px!)
      const legacyPill = document.getElementById('gd-bg-progress-pill');
      if (!s) {
        dock.classList.add('hidden');
        return;
      }
      if (legacyPill) {
        legacyPill.classList.add('hidden');
        legacyPill.classList.remove('flex');
      }
      dock.classList.remove('hidden');

      const total = s.doc?.chunks?.length || 0;
      const curNum = Math.min(total, (s.currentIdx || 0) + 1);
      const isSys = s.voiceMode === 'system_ai';
      const rangeBadge = s.rangeOnly
        ? `#${s.startIdx + 1}→#${s.endIdx + 1}`
        : `#${curNum}/${total}`;

      dock.innerHTML = `
        <div class="flex flex-wrap items-center justify-between gap-1.5">
          <div class="flex items-center gap-1.5 min-w-0 flex-1">
            <span class="text-xs font-extrabold ${isSys ? 'text-amber-300' : 'text-cyan-300'} truncate">${isSys ? '🤖' : '🎙️'} ${esc(isSys ? tr('Giọng AI Hệ Thống') : tr('Giọng Đăng'))}</span>
            <span class="px-1.5 py-0.5 rounded-md bg-zinc-800 border border-zinc-700 text-[10.5px] font-bold text-zinc-200 whitespace-nowrap shrink-0">${esc(rangeBadge)}</span>
            ${!isSys && s.pct < 100 && s.phase === 'rendering' ? `<span class="px-1.5 py-0.5 rounded-md bg-cyan-950 border border-cyan-500/45 text-[10px] font-bold text-cyan-200 whitespace-nowrap shrink-0">${s.pct}%</span>` : ''}
          </div>
          <div class="flex items-center gap-1 shrink-0">
            ${NS.giongDangLangPicker?.renderHtml ? NS.giongDangLangPicker.renderHtml({ id: 'gd-dock-lang-picker', sourceModule: s.sourceId || 'voice_hub', value: s.lang, compact: true, atId: 'gd-dock-lang-picker' }) : ''}
            <button type="button" id="btn-gd-dock-jobs-drawer" data-at-id="btn-gd-dock-jobs-drawer" class="px-2 py-1 min-h-[30px] rounded-lg bg-zinc-800 hover:bg-zinc-700 border border-emerald-500/40 text-emerald-200 text-[11px] font-bold cursor-pointer" title="${esc(tr('Mở Quản lý Đa tác vụ & Kho Audio'))}">📋</button>
            ${!isSys ? `<button type="button" id="btn-gd-dock-progress" class="px-2 py-1 min-h-[30px] rounded-lg bg-zinc-800 hover:bg-zinc-700 border border-cyan-500/40 text-cyan-200 text-[11px] font-bold cursor-pointer" title="${esc(tr('Mở bảng tiến độ giọng đọc'))}">📊</button>` : ''}
            <button type="button" id="btn-gd-dock-close" aria-label="${esc(tr('Dừng & đóng thanh đọc'))}" class="px-2 py-1 min-h-[30px] rounded-lg bg-rose-600/85 hover:bg-rose-500 text-white text-[11px] font-bold cursor-pointer">✕</button>
          </div>
        </div>
        ${s.textDirty ? `
          <div class="flex flex-wrap items-center justify-between gap-1.5 px-2 py-1 rounded-lg bg-amber-950/50 border border-amber-500/45 text-[11px] text-amber-200">
            <span>📝 ${esc(tr('Văn bản vừa chỉnh sửa'))}</span>
            <button type="button" id="btn-gd-dock-refresh-text" class="px-2 py-0.5 rounded-md bg-amber-400 text-zinc-950 font-bold text-[10.5px] cursor-pointer">${esc(tr('Cập nhật danh sách câu'))}</button>
          </div>
        ` : ''}
        <div class="flex flex-wrap items-center gap-1.5">
          <button type="button" id="btn-gd-dock-playpause" class="px-2.5 py-1.5 min-h-[34px] rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer whitespace-nowrap shrink-0">${s.isPlaying ? `⏸️ ${esc(tr('Tạm dừng'))}` : `▶️ ${esc(tr('Tiếp tục'))}`}</button>
          <button type="button" id="btn-gd-dock-restart" data-at-id="btn-gd-dock-restart" class="px-2.5 py-1.5 min-h-[34px] rounded-xl bg-zinc-800 hover:bg-zinc-700 border border-zinc-600 text-zinc-100 text-xs font-bold cursor-pointer whitespace-nowrap shrink-0">⏮️ ${esc(tr('Nghe từ đầu'))}</button>
          <button type="button" id="btn-gd-dock-pick-pos" data-at-id="btn-gd-dock-pick-pos" class="px-2.5 py-1.5 min-h-[34px] rounded-xl bg-sky-600/90 hover:bg-sky-500 text-white text-xs font-bold cursor-pointer whitespace-nowrap shrink-0">🎯 ${esc(tr('Chọn vị trí cụ thể'))}</button>
          <button type="button" id="btn-gd-dock-swap-mode" data-at-id="btn-gd-dock-swap-mode" class="px-2.5 py-1.5 min-h-[34px] rounded-xl border ${isSys ? 'border-violet-400/60 bg-violet-950/60 text-violet-200' : 'border-amber-400/60 bg-amber-950/55 text-amber-200'} text-xs font-bold cursor-pointer whitespace-nowrap shrink-0">${isSys ? `🎙️ ${esc(tr('Đổi sang Giọng Đăng'))}` : `🤖 ${esc(tr('Giọng AI Hệ Thống'))}`}</button>
        </div>
      `;

      dock.querySelector('#btn-gd-dock-playpause')?.addEventListener('click', () => this.togglePlayPause());
      dock.querySelector('#btn-gd-dock-restart')?.addEventListener('click', () => this.playFromStart());
      dock.querySelector('#btn-gd-dock-pick-pos')?.addEventListener('click', () => this.openPositionPicker());
      dock.querySelector('#btn-gd-dock-swap-mode')?.addEventListener('click', () => this.switchVoiceMode(isSys ? 'giongdang' : 'system_ai'));
      dock.querySelector('#btn-gd-dock-jobs-drawer')?.addEventListener('click', () => NS.giongDangJobsDrawer?.openDrawer?.('active'));
      dock.querySelector('#btn-gd-dock-progress')?.addEventListener('click', () => NS.giongDangOrchestrator?.openProgressModal?.());
      dock.querySelector('#btn-gd-dock-close')?.addEventListener('click', () => this.stop(true));
      dock.querySelector('#btn-gd-dock-refresh-text')?.addEventListener('click', () => this.refreshFromLiveText());
      try {
        NS.giongDangLangPicker?.bindWithin?.(dock, {
          sourceModule: s.sourceId || 'voice_hub',
          onChange: (nextLang) => {
            if (this._activeSession) this._activeSession.lang = nextLang;
          },
        });
      } catch (_eLP) {}
    }

    // ========================================================================
    // CỬA SỔ NỔI "🎯 CHỌN VỊ TRÍ CỤ THỂ" (VĂN BẢN LIỀN MẠCH · CÂU INLINE BỌC KHUNG)
    // ========================================================================
    openPositionPicker(rawTextOpt = null, opts = {}) {
      ensureStyles();
      const s = this._activeSession;
      const rawText = String(
        rawTextOpt !== null && rawTextOpt !== undefined
          ? rawTextOpt
          : (typeof s?.getLiveTextFn === 'function' ? s.getLiveTextFn() : s?.rawText) || ''
      ).trim();

      if (!rawText) {
        NS.utils?.showToast?.(`⚠️ ${tr('Chưa có văn bản để chọn vị trí đọc.')}`, 'warning', 2600);
        return false;
      }

      const lang = normalizeLang6(opts.lang || s?.lang || NS.giongDang?.getCurrentUiLang6?.() || 'vi');
      const doc = (s && s.rawText === rawText && s.doc?.chunks?.length)
        ? s.doc
        : buildCanonicalDoc(rawText, lang, opts.modePreset || s?.modePreset || 'auto');
      if (!doc.chunks.length) {
        NS.utils?.showToast?.(`⚠️ ${tr('Không tìm thấy câu hợp lệ trong văn bản.')}`, 'warning', 2600);
        return false;
      }

      document.getElementById(PICKER_ID)?.remove();
      if (this._pickerRenderRaf) {
        global.cancelAnimationFrame?.(this._pickerRenderRaf);
        this._pickerRenderRaf = 0;
      }

      const n = doc.chunks.length;
      const lockedVoiceMode = opts.lockVoiceMode && (opts.voiceMode === 'giongdang' || opts.voiceMode === 'system_ai')
        ? opts.voiceMode
        : null;
      const pickerState = {
        voiceMode: lockedVoiceMode || opts.voiceMode || s?.voiceMode || this._preferredVoiceMode,
        lockVoiceMode: Boolean(lockedVoiceMode),
        selectMode: s?.rangeOnly ? 'range' : 'from_here', // 'from_here' | 'range'
        startIdx: Math.max(0, Math.min(n - 1, Number(opts.startIndex ?? s?.currentIdx ?? 0))),
        endIdx: Math.max(0, Math.min(n - 1, Number(opts.endIndex ?? (s?.rangeOnly ? s.endIdx : n - 1)))),
        awaitingSecondTap: false,
      };
      if (pickerState.endIdx < pickerState.startIdx) pickerState.endIdx = pickerState.startIdx;

      const modal = document.createElement('div');
      modal.id = PICKER_ID;
      modal.setAttribute('role', 'dialog');
      modal.setAttribute('aria-modal', 'true');
      modal.setAttribute('aria-label', tr('Chọn vị trí câu hoặc đoạn muốn nghe'));
      modal.setAttribute('data-at-id', 'modal-gd-position-picker');
      modal.className = 'fixed inset-0 z-[2147483150] bg-black/80 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4';

      modal.innerHTML = `
        <div class="w-full max-w-3xl max-h-[92dvh] rounded-2xl border-2 border-sky-400/55 bg-zinc-950 text-zinc-100 shadow-2xl flex flex-col overflow-hidden">
          <!-- Header -->
          <div class="px-4 py-3 border-b border-zinc-800 bg-gradient-to-r from-sky-950/85 via-zinc-900 to-violet-950/75 flex flex-wrap items-center justify-between gap-2 shrink-0">
            <div class="min-w-0 flex-1">
              <div class="text-sm sm:text-base font-extrabold text-sky-200 leading-tight">🎯 ${esc(tr('Chọn Vị Trí Cụ Thể Để Nghe'))}</div>
              <div class="text-[11px] text-zinc-300 mt-0.5">${esc(tr('Bấm trực tiếp vào bất kỳ câu nào trong văn bản hoặc chọn nguyên 1 đoạn văn để nghe ngay!'))}</div>
            </div>
            <button type="button" id="btn-gd-picker-close-x" data-at-id="btn-gd-picker-close-x" class="px-3 py-1.5 min-h-[36px] rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs cursor-pointer shrink-0">✕ ${esc(tr('Đóng'))}</button>
          </div>

          <!-- Controls Bar -->
          <div class="px-3.5 py-2.5 border-b border-zinc-800 bg-zinc-900/85 space-y-2 shrink-0">
            <div class="flex flex-wrap items-center gap-1.5">
              <button type="button" id="btn-gd-pk-voice-real" data-at-id="btn-gd-pk-voice-real" class="px-3 py-1.5 min-h-[34px] rounded-xl border text-xs font-bold cursor-pointer transition">🎙️ ${esc(tr('Giọng Đăng (Giọng của bạn)'))}</button>
              <button type="button" id="btn-gd-pk-voice-sys" data-at-id="btn-gd-pk-voice-sys" class="px-3 py-1.5 min-h-[34px] rounded-xl border text-xs font-bold cursor-pointer transition">🤖 ${esc(tr('Giọng AI Hệ Thống (Đọc ngay)'))}</button>
              ${NS.giongDangLangPicker?.renderHtml ? NS.giongDangLangPicker.renderHtml({ id: 'gd-pk-lang-picker', sourceModule: opts.sourceId || s?.sourceId || 'voice_hub', value: lang, compact: true, atId: 'gd-pk-lang-picker', wrapClass: 'ml-auto' }) : ''}
            </div>
            <div class="flex flex-wrap items-center gap-1.5">
              <button type="button" id="btn-gd-pk-mode-from" data-at-id="btn-gd-pk-mode-from" class="px-3 py-1.5 min-h-[34px] rounded-xl border text-xs font-bold cursor-pointer transition">🎯 ${esc(tr('Nghe từ câu chọn trở đi'))}</button>
              <button type="button" id="btn-gd-pk-mode-range" data-at-id="btn-gd-pk-mode-range" class="px-3 py-1.5 min-h-[34px] rounded-xl border text-xs font-bold cursor-pointer transition">📑 ${esc(tr('Chỉ nghe đoạn đã chọn (A → B)'))}</button>
              <div class="flex items-center gap-1 ml-auto">
                <input type="number" id="inp-gd-pk-jump" min="1" max="${n}" placeholder="#${n}" class="w-20 px-2 py-1 min-h-[34px] rounded-lg bg-zinc-950 border border-zinc-700 text-xs text-zinc-100 font-bold" />
                <button type="button" id="btn-gd-pk-jump" class="px-2.5 py-1 min-h-[34px] rounded-lg bg-zinc-800 hover:bg-zinc-700 border border-zinc-600 text-xs font-bold text-zinc-100 cursor-pointer">${esc(tr('Tới câu'))}</button>
              </div>
            </div>
            ${global.BiVoicePrefs?.renderCompactControlsHtml ? global.BiVoicePrefs.renderCompactControlsHtml('vchub_picker') : ''}
          </div>

          <!-- Flowing Inline-Wrapped Text Reader (data-i18n-ignore prevents i18n observer scanning 1000+ spans!) -->
          <div id="gd-inline-reader" data-i18n-ignore="true" class="p-4 overflow-y-auto flex-1 min-h-0 bg-zinc-950/90 select-none"></div>

          <!-- Sticky Footer -->
          <div class="px-3.5 py-3 border-t border-zinc-800 bg-zinc-900/95 flex flex-wrap items-center justify-between gap-2 shrink-0">
            <div id="gd-pk-summary" class="text-xs font-bold text-emerald-300 min-w-0 flex-1"></div>
            <div class="flex flex-wrap items-center gap-2 ml-auto">
              <button type="button" id="btn-gd-pk-restart-all" data-at-id="btn-gd-pk-restart-all" class="px-3 py-2 min-h-[40px] rounded-xl bg-zinc-800 hover:bg-zinc-700 border border-zinc-600 text-zinc-100 font-bold text-xs cursor-pointer">⏮️ ${esc(tr('Nghe từ đầu'))}</button>
              <button type="button" id="btn-gd-pk-play-selected" data-at-id="btn-gd-pk-play-selected" class="px-4 py-2 min-h-[40px] rounded-xl bg-gradient-to-r from-emerald-600 to-teal-500 hover:from-emerald-500 hover:to-teal-400 text-white font-extrabold text-xs sm:text-sm cursor-pointer shadow-lg">▶️ ${esc(tr('Phát từ vị trí đã chọn'))}</button>
            </div>
          </div>
        </div>
      `;

      document.body.appendChild(modal);
      this._pickerEl = modal;
      try { global.BiVoicePrefs?.bindControls?.(modal); } catch (_eBvp) {}
      try {
        NS.giongDangLangPicker?.bindWithin?.(modal, {
          sourceModule: opts.sourceId || s?.sourceId || 'voice_hub',
          getTextFn: () => rawText,
          onChange: (nextLang) => {
            pickerState.lang = nextLang;
          },
        });
      } catch (_eLP2) {}

      const readerEl = modal.querySelector('#gd-inline-reader');
      const summaryEl = modal.querySelector('#gd-pk-summary');
      const btnVoiceReal = modal.querySelector('#btn-gd-pk-voice-real');
      const btnVoiceSys = modal.querySelector('#btn-gd-pk-voice-sys');
      const btnModeFrom = modal.querySelector('#btn-gd-pk-mode-from');
      const btnModeRange = modal.querySelector('#btn-gd-pk-mode-range');
      const spanEls = new Array(n);

      const syncToolbarUi = () => {
        const isSys = pickerState.voiceMode === 'system_ai';
        btnVoiceReal.className = `px-3 py-1.5 min-h-[34px] rounded-xl border text-xs font-bold cursor-pointer transition ${!isSys ? 'border-violet-400 bg-violet-600/35 text-white' : 'border-zinc-700 bg-zinc-950 text-zinc-400 hover:text-zinc-200'}`;
        btnVoiceSys.className = `px-3 py-1.5 min-h-[34px] rounded-xl border text-xs font-bold cursor-pointer transition ${isSys ? 'border-amber-400 bg-amber-500/30 text-amber-100' : 'border-zinc-700 bg-zinc-950 text-zinc-400 hover:text-zinc-200'}`;

        const isRange = pickerState.selectMode === 'range';
        btnModeFrom.className = `px-3 py-1.5 min-h-[34px] rounded-xl border text-xs font-bold cursor-pointer transition ${!isRange ? 'border-sky-400 bg-sky-600/35 text-white' : 'border-zinc-700 bg-zinc-950 text-zinc-400 hover:text-zinc-200'}`;
        btnModeRange.className = `px-3 py-1.5 min-h-[34px] rounded-xl border text-xs font-bold cursor-pointer transition ${isRange ? 'border-emerald-400 bg-emerald-600/35 text-white' : 'border-zinc-700 bg-zinc-950 text-zinc-400 hover:text-zinc-200'}`;

        if (summaryEl) {
          if (isRange) {
            const cnt = Math.max(1, pickerState.endIdx - pickerState.startIdx + 1);
            summaryEl.textContent = pickerState.awaitingSecondTap
              ? `📑 ${tr('Đã chọn đầu đoạn')} #${pickerState.startIdx + 1} — ${tr('hãy chạm câu kết thúc (hoặc bấm Phát ngay)!')}`
              : `📑 ${tr('Chỉ nghe đoạn chọn')}: #${pickerState.startIdx + 1} → #${pickerState.endIdx + 1} (${cnt} ${tr('câu')})`;
          } else {
            summaryEl.textContent = `🎯 ${tr('Nghe từ câu')} #${pickerState.startIdx + 1} → #${n} (${n - pickerState.startIdx} ${tr('câu')})`;
          }
        }
      };

      const paintHighlights = () => {
        const isRange = pickerState.selectMode === 'range';
        const activeNow = this._activeSession?.isPlaying ? this._activeSession.currentIdx : -1;
        // v216 Paragraph-Windowed Virtualization: chỉ cập nhật các span đang mount trong 3 block hoạt động (< 250 node)!
        const mountedSpans = readerEl.querySelectorAll('.pp-block span.gd-s[data-i]');
        for (let k = 0; k < mountedSpans.length; k += 1) {
          const sp = mountedSpans[k];
          const i = Number(sp.dataset.i);
          if (!Number.isFinite(i)) continue;
          const isStart = i === pickerState.startIdx;
          const isInRange = isRange
            ? i >= pickerState.startIdx && i <= pickerState.endIdx
            : i >= pickerState.startIdx;
          sp.classList.toggle('is-start-anchor', isStart);
          sp.classList.toggle('is-selected', !isStart && isInRange);
          sp.classList.toggle('is-active-playing', i === activeNow);
        }
        syncToolbarUi();
      };

      // v216 QA Gate #5 (chốt cùng Gemini 4 Neon · Cao):
      // Paragraph-Windowed Virtualization — giữ 100% giao diện văn bản liền mạch inline-flow (<p> bọc <span>),
      // gom mỗi block = 8 đoạn văn, chỉ mount đúng 3 block quanh khung nhìn (tổng DOM luôn < 250 <span> thay vì 2.558!),
      // khóa minHeight trước khi xả DOM để 0 giật cuộn, nhảy nhanh O(1)!
      const paras = doc.paragraphs || [];
      const PARAS_PER_BLOCK = 8;
      const blocks = [];
      const sentToBlock = new Int32Array(n);
      for (let p = 0; p < paras.length; p += PARAS_PER_BLOCK) {
        const bIdx = blocks.length;
        const slice = paras.slice(p, p + PARAS_PER_BLOCK);
        const startPara = p;
        let estHeight = 0;
        for (let m = 0; m < slice.length; m += 1) {
          const pObj = slice[m];
          estHeight += Math.max(44, Math.ceil((pObj.chunks?.length || 1) * 26));
          for (let j = 0; j < pObj.chunks.length; j += 1) {
            const ci = pObj.chunks[j].index;
            if (ci >= 0 && ci < n) sentToBlock[ci] = bIdx;
          }
        }
        blocks.push({ bIdx, startPara, slice, mounted: false, el: null, estHeight: Math.min(900, Math.max(120, estHeight)) });
      }

      const activeMountedBlocks = new Set();
      const mountBlock = (bIdx) => {
        const blk = blocks[bIdx];
        if (!blk || blk.mounted || !blk.el) return;
        const frag = document.createDocumentFragment();
        for (let m = 0; m < blk.slice.length; m += 1) {
          const pObj = blk.slice[m];
          const pEl = document.createElement('p');
          pEl.className = 'gd-p';
          pEl.dataset.p = String(pObj.paraIdx);

          const pBtn = document.createElement('button');
          pBtn.type = 'button';
          pBtn.className = 'gd-p-pick';
          pBtn.dataset.pStart = String(pObj.startIdx);
          pBtn.dataset.pEnd = String(pObj.endIdx);
          pBtn.textContent = `📌 ${tr('Đoạn')} ${blk.startPara + m + 1}`;
          pEl.appendChild(pBtn);

          for (let j = 0; j < pObj.chunks.length; j += 1) {
            const ch = pObj.chunks[j];
            const sp = document.createElement('span');
            sp.className = 'gd-s';
            sp.dataset.i = String(ch.index);
            sp.dataset.sentIdx = String(ch.index);
            sp.setAttribute('role', 'button');
            sp.setAttribute('tabindex', '0');

            const numEl = document.createElement('sup');
            numEl.className = 'gd-s-num';
            numEl.textContent = `#${ch.index + 1}`;
            sp.appendChild(numEl);
            sp.appendChild(document.createTextNode(`${ch.rawText || ch.text || ''} `));

            pEl.appendChild(sp);
            pEl.appendChild(document.createTextNode(' '));
            spanEls[ch.index] = sp;
          }
          frag.appendChild(pEl);
        }
        blk.el.replaceChildren(frag);
        blk.el.style.minHeight = '';
        blk.mounted = true;
        activeMountedBlocks.add(bIdx);
      };

      const unmountBlock = (bIdx) => {
        const blk = blocks[bIdx];
        if (!blk || !blk.mounted || !blk.el) return;
        const h = blk.el.offsetHeight || blk.estHeight;
        blk.el.style.minHeight = `${h}px`;
        blk.el.replaceChildren();
        for (let m = 0; m < blk.slice.length; m += 1) {
          const chs = blk.slice[m].chunks || [];
          for (let j = 0; j < chs.length; j += 1) spanEls[chs[j].index] = null;
        }
        blk.mounted = false;
        activeMountedBlocks.delete(bIdx);
      };

      const activateWindowAroundBlock = (centerIdx) => {
        const keep = new Set([centerIdx - 1, centerIdx, centerIdx + 1].filter((x) => x >= 0 && x < blocks.length));
        for (const existing of Array.from(activeMountedBlocks)) {
          if (!keep.has(existing)) unmountBlock(existing);
        }
        for (const k of keep) mountBlock(k);
        paintHighlights();
      };

      const outerFrag = document.createDocumentFragment();
      for (let b = 0; b < blocks.length; b += 1) {
        const div = document.createElement('div');
        div.className = 'pp-block';
        div.dataset.block = String(b);
        div.style.contain = 'layout style';
        div.style.minHeight = `${blocks[b].estHeight}px`;
        blocks[b].el = div;
        outerFrag.appendChild(div);
      }
      readerEl.appendChild(outerFrag);

      const initialBlock = sentToBlock[pickerState.startIdx] || 0;
      activateWindowAroundBlock(initialBlock);

      if (typeof IntersectionObserver !== 'undefined') {
        const io = new IntersectionObserver(
          (entries) => {
            let bestVisible = -1;
            for (let i = 0; i < entries.length; i += 1) {
              if (entries[i].isIntersecting) {
                const bi = Number(entries[i].target.dataset.block);
                if (Number.isFinite(bi)) { bestVisible = bi; break; }
              }
            }
            if (bestVisible >= 0) {
              activateWindowAroundBlock(bestVisible);
            }
          },
          { root: readerEl, rootMargin: '360px 0px', threshold: 0.01 }
        );
        for (let b = 0; b < blocks.length; b += 1) io.observe(blocks[b].el);
        this._pickerIo = io;
      }

      // Tự cuộn tức thì O(1) tới câu đang chọn
      const startSpan = readerEl.querySelector(`span.gd-s[data-i="${pickerState.startIdx}"]`);
      if (startSpan) {
        startSpan.scrollIntoView?.({ block: 'center', behavior: 'instant' });
      }
      this._pickerJumpToIdx = (targetIdx) => {
        const safe = Math.max(0, Math.min(n - 1, Number(targetIdx) || 0));
        const bIdx = sentToBlock[safe] || 0;
        activateWindowAroundBlock(bIdx);
        const el = readerEl.querySelector(`span.gd-s[data-i="${safe}"]`);
        el?.scrollIntoView?.({ block: 'center', behavior: 'instant' });
      };

      // 1 Event Listener duy nhất cho toàn bộ 1.000+ câu & nút đầu đoạn!
      readerEl.addEventListener('click', (ev) => {
        const pBtn = ev.target?.closest?.('.gd-p-pick');
        if (pBtn) {
          const ps = Number(pBtn.dataset.pStart);
          const pe = Number(pBtn.dataset.pEnd);
          if (Number.isFinite(ps) && Number.isFinite(pe)) {
            pickerState.selectMode = 'range';
            pickerState.startIdx = ps;
            pickerState.endIdx = pe;
            pickerState.awaitingSecondTap = false;
            paintHighlights();
          }
          return;
        }
        const sp = ev.target?.closest?.('.gd-s[data-i]');
        if (!sp) return;
        const idx = Number(sp.dataset.i);
        if (!Number.isFinite(idx)) return;
        if (pickerState.selectMode === 'from_here') {
          pickerState.startIdx = idx;
          pickerState.endIdx = n - 1;
          pickerState.awaitingSecondTap = false;
        } else {
          if (!pickerState.awaitingSecondTap) {
            pickerState.startIdx = idx;
            pickerState.endIdx = idx;
            pickerState.awaitingSecondTap = true;
          } else {
            const a = Math.min(pickerState.startIdx, idx);
            const b = Math.max(pickerState.startIdx, idx);
            pickerState.startIdx = a;
            pickerState.endIdx = b;
            pickerState.awaitingSecondTap = false;
          }
        }
        paintHighlights();
      });

      const closeModal = () => {
        if (this._pickerRenderRaf) {
          global.cancelAnimationFrame?.(this._pickerRenderRaf);
          this._pickerRenderRaf = 0;
        }
        try { this._pickerIo?.disconnect?.(); } catch (_eIo) {}
        this._pickerIo = null;
        this._pickerJumpToIdx = null;
        modal.remove();
        this._pickerEl = null;
      };

      modal.querySelector('#btn-gd-picker-close-x')?.addEventListener('click', closeModal);
      modal.addEventListener('click', (ev) => { if (ev.target === modal) closeModal(); });

      btnVoiceReal?.addEventListener('click', () => {
        pickerState.voiceMode = 'giongdang';
        this._savePreferredMode('giongdang');
        syncToolbarUi();
      });
      btnVoiceSys?.addEventListener('click', () => {
        pickerState.voiceMode = 'system_ai';
        this._savePreferredMode('system_ai');
        syncToolbarUi();
      });
      btnModeFrom?.addEventListener('click', () => {
        pickerState.selectMode = 'from_here';
        pickerState.endIdx = n - 1;
        pickerState.awaitingSecondTap = false;
        paintHighlights();
      });
      btnModeRange?.addEventListener('click', () => {
        pickerState.selectMode = 'range';
        pickerState.endIdx = Math.min(n - 1, pickerState.startIdx);
        pickerState.awaitingSecondTap = true;
        paintHighlights();
      });

      modal.querySelector('#btn-gd-pk-jump')?.addEventListener('click', () => {
        const inp = modal.querySelector('#inp-gd-pk-jump');
        const target = Math.max(1, Math.min(n, parseInt(inp?.value, 10) || 1)) - 1;
        pickerState.startIdx = target;
        if (pickerState.selectMode === 'from_here') pickerState.endIdx = n - 1;
        else pickerState.endIdx = Math.max(target, pickerState.endIdx);
        if (typeof this._pickerJumpToIdx === 'function') {
          this._pickerJumpToIdx(target);
        } else {
          paintHighlights();
          spanEls[target]?.scrollIntoView?.({ block: 'center', behavior: 'smooth' });
        }
      });

      modal.querySelector('#btn-gd-pk-restart-all')?.addEventListener('click', () => {
        closeModal();
        this.openSessionAndPlay(rawText, {
          precomputedDoc: doc,
          lang,
          voiceMode: pickerState.voiceMode,
          startIndex: 0,
          endIndex: n - 1,
          rangeOnly: false,
          sourceId: opts.sourceId || s?.sourceId || 'picker',
          sourceLabel: opts.sourceLabel || s?.sourceLabel || tr('Đọc văn bản'),
          getLiveTextFn: opts.getLiveTextFn || s?.getLiveTextFn,
          rate: opts.rate || s?.rate,
          modePreset: opts.modePreset || s?.modePreset,
          onComplete: opts.onComplete || s?.onComplete,
        });
      });

      modal.querySelector('#btn-gd-pk-play-selected')?.addEventListener('click', () => {
        const rangeOnly = pickerState.selectMode === 'range';
        const sIdx = pickerState.startIdx;
        const eIdx = rangeOnly ? pickerState.endIdx : n - 1;
        closeModal();
        this.openSessionAndPlay(rawText, {
          precomputedDoc: doc,
          lang,
          voiceMode: pickerState.voiceMode,
          startIndex: sIdx,
          endIndex: eIdx,
          rangeOnly,
          sourceId: opts.sourceId || s?.sourceId || 'picker',
          sourceLabel: opts.sourceLabel || s?.sourceLabel || tr('Đọc văn bản'),
          getLiveTextFn: opts.getLiveTextFn || s?.getLiveTextFn,
          rate: opts.rate || s?.rate,
          modePreset: opts.modePreset || s?.modePreset,
          onComplete: opts.onComplete || s?.onComplete,
        });
      });

      return true;
    }

    _syncPickerActiveHighlight() {
      if (!this._pickerEl || !this._activeSession) return;
      const cur = this._activeSession.currentIdx;
      this._pickerEl.querySelectorAll('.gd-s.is-active-playing').forEach((el) => el.classList.remove('is-active-playing'));
      const curEl = this._pickerEl.querySelector(`.gd-s[data-i="${cur}"]`);
      if (curEl) curEl.classList.add('is-active-playing');
    }
  }

  const hub = new VoiceControlHub();
  const api = Object.freeze({
    hub,
    buildCanonicalDoc,
    getSession: () => hub.getSession(),
    getPreferredVoiceMode: () => hub.getPreferredVoiceMode(),
    openSessionAndPlay: (...args) => hub.openSessionAndPlay(...args),
    switchVoiceMode: (...args) => hub.switchVoiceMode(...args),
    playFromStart: (...args) => hub.playFromStart(...args),
    openPositionPicker: (...args) => hub.openPositionPicker(...args),
    togglePlayPause: () => hub.togglePlayPause(),
    stop: (...args) => hub.stop(...args),
    refreshFromLiveText: () => hub.refreshFromLiveText(),
  });

  NS.voiceControlHub = api;
  global.NoirVoiceControlHub = api;
})(typeof window !== 'undefined' ? window : globalThis);
