/**
 * ============================================================================
 * 🎨 AUTOTESTER ULTRA FRONT-END SHELL ("BÁC SĨ APP" — v118)
 * ============================================================================
 * - Màn hình chờ xoay biểu tượng thương hiệu + % tiến độ trực tiếp khi đang khám.
 * - Điểm sức khỏe 5 Trụ cột (Đúng chức năng, Đồng bộ, Độ mượt, Dễ bấm, Bền bỉ) + KPI sống.
 * - Laptop: Side Drawer gọn bên phải + Viên thuốc thu gọn.
 * - Điện thoại: Bottom Sheet 3 nấc (8% / 48% / 92%).
 * - Đúng 2 Tab: (1) Kết quả khám & (2) Chọn bài kiểm tra (4 cụm đóng kín mặc định).
 * ============================================================================
 */
(function initAutoTesterShell(globalScope) {
  'use strict';

  const AT = (globalScope.__NoirAutoTesterNS = globalScope.__NoirAutoTesterNS || {});

  function escHtml(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  class AutoTesterShell {
    constructor(controller) {
      this.ctrl = controller;
      this.rootEl = null;
      this.minimized = false;
      this.mobileSnap = 'mid'; // 'mini' | 'mid' | 'full'
      this.activeTab = 'results'; // 'results' | 'suites'
      this.settingsOpen = false;
      this.passedExpanded = false;
      this.openGroups = new Set(); // Mặc định 4 cụm đều đóng kín!
      this.enabledTestIds = new Set(AT.SUITE_GROUPS.flatMap((g) => g.tests.map((t) => t.id)));
      this.speedMode = 'fast'; // 'fast' | 'visual'
      this.chaosEnabled = true;
      this.crossViewportAuto = true;
      this.recordings = [];
      this._spotlightTimer = null;
    }

    mount() {
      if (this.rootEl) return;
      const root = document.createElement('div');
      root.id = 'at-root-container';
      root.className = 'at-root';
      root.setAttribute('data-autotester-ui', 'true');
      document.body.appendChild(root);
      this.rootEl = root;
      this.refreshRecordings().then(() => this.render());
      this.render();
    }

    unmount() {
      this.clearSpotlight();
      if (this.rootEl) {
        this.rootEl.remove();
        this.rootEl = null;
      }
    }

    async refreshRecordings() {
      this.recordings = (await AT.recorder.listRecordings()) || [];
    }

    clearSpotlight() {
      if (this._spotlightTimer) {
        clearTimeout(this._spotlightTimer);
        this._spotlightTimer = null;
      }
      if (this._spotlightTrackCleanup) {
        try { this._spotlightTrackCleanup(); } catch (_e) {}
        this._spotlightTrackCleanup = null;
      }
      document.querySelectorAll('.at-spotlight-box').forEach((el) => el.remove());
    }

    async _autoRevealTargetElement(firstSel, meta = {}) {
      const ns = globalScope.NoirStudio || {};
      const hint = `${firstSel || ''} ${meta.moduleRef || ''} ${meta.id || ''}`.toLowerCase();

      const tryQuery = () => {
        if (!firstSel) return null;
        try { return document.querySelector(firstSel); } catch (_e) { return null; }
      };

      let el = tryQuery();

      // 1. Nếu phần tử chưa dựng trong DOM (nằm trong Modal động) -> tự mở đúng Modal/Studio!
      if (!el) {
        if (/mod46|danglovepdf|opt-pro-|inp-mod46|btn-mod46/.test(hint) && ns.dangLovePdf?.openDangLovePdfStudio) {
          ns.dangLovePdf.openDangLovePdfStudio();
          await AT.sleep(280);
          el = tryQuery() || document.getElementById('modal-mod46-danglovepdf-studio');
        } else if (/inv-|invest|mod49/.test(hint) && ns.worldClockStudio?.openModal) {
          ns.worldClockStudio.openModal('market');
          await AT.sleep(320);
          el = tryQuery() || document.getElementById('mod42-world-clock-modal');
        } else if (/w20-|wisdom|mod50/.test(hint) && ns.worldClockStudio?.openModal) {
          ns.worldClockStudio.openModal('wisdom');
          await AT.sleep(320);
          el = tryQuery() || document.getElementById('mod42-world-clock-modal');
        } else if (/mod42|world-clock|weather|alarm/.test(hint) && ns.worldClockStudio?.openModal) {
          ns.worldClockStudio.openModal('timezone');
          await AT.sleep(280);
          el = tryQuery() || document.getElementById('mod42-world-clock-modal');
        } else if (/mod51|lang-studio|flashcard/.test(hint) && (ns.langLearningStudio?.open || ns.mod51?.open)) {
          await (ns.langLearningStudio?.open || ns.mod51?.open)();
          await AT.sleep(280);
          el = tryQuery() || document.getElementById('modal-mod51-lang-studio');
        } else if (/mod45|fx570|desmos|calc/.test(hint)) {
          const tab5Btn = document.querySelector('[data-s14-tab="SCREEN_5_UTILITIES"], [data-s14-tab="SCREEN_5_TOOLS"]');
          tab5Btn?.click?.();
          await AT.sleep(220);
          el = tryQuery();
        }
      }

      if (!el) return null;

      // 2. Nếu phần tử nằm trong 1 Tab/Màn hình chính đang ẩn -> tự chuyển thẳng tới Tab đó!
      const screenParent = el.closest?.('section[id^="SCREEN_"], div[id^="SCREEN_"], [data-screen-id]');
      if (screenParent) {
        const screenId = screenParent.id || screenParent.getAttribute('data-screen-id');
        const isHidden = screenParent.classList.contains('hidden') || getComputedStyle(screenParent).display === 'none';
        if (isHidden && screenId) {
          if (typeof ns.navigator?.navigateToScreen === 'function') {
            ns.navigator.navigateToScreen(screenId);
          } else {
            document.querySelector(`[data-s14-tab="${screenId}"]`)?.click?.();
          }
          await AT.sleep(200);
        }
      }

      // 3. Tự mở các khung <details> hoặc accordion đang gập chứa phần tử lỗi
      let cur = el.parentElement;
      while (cur && cur !== document.body) {
        if (cur.tagName === 'DETAILS' && !cur.open) {
          cur.open = true;
        }
        if (cur.classList?.contains('hidden') && !/^modal-/i.test(cur.id || '')) {
          cur.classList.remove('hidden');
        }
        cur = cur.parentElement;
      }

      return el;
    }

    async highlightTargetOnPage(selector, labelText = 'Vị trí lỗi ở đây!', meta = {}) {
      this.clearSpotlight();
      const firstSel = String(selector || '').split(',')[0].trim();
      const el = await this._autoRevealTargetElement(firstSel, meta);
      if (!el) {
        this.ctrl.notify('Không tìm thấy vị trí cụ thể trên DOM hiện tại — hãy xem tên tệp trong mục "Xem chi tiết cho lập trình viên".', 'warning');
        return;
      }

      // Thu gọn bảng Bác sĩ App sang góc để không che khuất vị trí lỗi
      if (window.innerWidth < 768) {
        this.mobileSnap = 'mini';
      } else {
        this.minimized = true;
      }
      this.render();

      try {
        el.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'center' });
      } catch (_e) {}

      await AT.sleep(260);

      const box = document.createElement('div');
      box.className = 'at-spotlight-box';
      box.setAttribute('data-autotester-ui', 'true');
      box.innerHTML = `<div class="at-spotlight-tag">🎯 ${escHtml(labelText || 'Vị trí lỗi ở đây!')}</div>`;
      document.body.appendChild(box);

      const prevOutline = el.style.outline;
      const prevOutlineOffset = el.style.outlineOffset;
      el.style.outline = '3px solid #f43f5e';
      el.style.outlineOffset = '3px';

      const syncBoxPosition = () => {
        if (!el.isConnected || !box.isConnected) return;
        const rect = el.getBoundingClientRect();
        box.style.left = `${Math.max(4, rect.left - 6)}px`;
        box.style.top = `${Math.max(4, rect.top - 6)}px`;
        box.style.width = `${Math.max(32, rect.width + 12)}px`;
        box.style.height = `${Math.max(32, rect.height + 12)}px`;
      };
      syncBoxPosition();

      const onRelayout = () => syncBoxPosition();
      window.addEventListener('scroll', onRelayout, true);
      window.addEventListener('resize', onRelayout);

      const cleanup = () => {
        window.removeEventListener('scroll', onRelayout, true);
        window.removeEventListener('resize', onRelayout);
        if (el.isConnected) {
          el.style.outline = prevOutline;
          el.style.outlineOffset = prevOutlineOffset;
        }
        box.remove();
      };
      this._spotlightTrackCleanup = cleanup;
      this._spotlightTimer = setTimeout(() => {
        cleanup();
        this._spotlightTrackCleanup = null;
        this._spotlightTimer = null;
      }, 5500);
    }

    _renderLoadingSplashHtml(prog) {
      const pct = Math.max(0, Math.min(100, Math.round(prog.pct || 0)));
      return `
        <div id="at-loading-splash" class="at-loading-splash" data-autotester-ui="true" role="status" aria-live="polite">
          <div class="at-splash-card">
            <div class="at-splash-orbit">
              <img
                src="assets/favicon-portrait-192.png"
                onerror="this.onerror=null;this.src='assets/app-icon-192.png';"
                alt="Bác sĩ App"
                class="at-splash-avatar"
              />
            </div>
            <div class="at-splash-title">${escHtml(AT.PLAIN_VI_MAP.loadingTitle)}</div>
            <div id="at-splash-pct" class="at-splash-pct">${pct}%</div>
            <div class="at-splash-bar-track">
              <div class="at-splash-bar-fill" style="width:${pct}%"></div>
            </div>
            <div class="at-splash-step">${escHtml(prog.text || AT.PLAIN_VI_MAP.loadingSub)}</div>
            <div class="at-splash-safe-note">🛡️ Bản thảo &amp; dữ liệu thật của bạn luôn được bảo vệ 100%</div>
            <button type="button" id="at-splash-btn-stop" class="at-splash-stop-btn">⏹ ${escHtml(AT.PLAIN_VI_MAP.stop)}</button>
          </div>
        </div>
      `;
    }

    render() {
      if (!this.rootEl) return;
      const isRunning = this.ctrl.isRunning;
      const report = this.ctrl.lastReport;
      const prog = this.ctrl.progress;
      const splashHtml = isRunning ? this._renderLoadingSplashHtml(prog) : '';

      // Chế độ thu gọn thành viên thuốc nổi trên Laptop
      if (this.minimized && window.innerWidth >= 768) {
        const badge = report ? `${report.totalScore}/100` : isRunning ? `${prog.pct}%` : 'Sẵn sàng';
        this.rootEl.innerHTML = `
          ${splashHtml}
          <div id="at-min-pill" class="at-minimized-pill" title="Bấm để mở lại bảng Bác sĩ App">
            <span>🩺 Bác sĩ App</span>
            <span style="padding:2px 8px;border-radius:999px;background:rgba(16,185,129,0.22);color:#6ee7b7;">${escHtml(badge)}</span>
          </div>
        `;
        this.rootEl.querySelector('#at-min-pill')?.addEventListener('click', () => {
          this.minimized = false;
          this.render();
        });
        this.rootEl.querySelector('#at-splash-btn-stop')?.addEventListener('click', () => this.ctrl.abortRun());
        return;
      }

      const snapClass = `at-snap-${this.mobileSnap}`;

      this.rootEl.innerHTML = `
        ${splashHtml}
        <div class="at-panel ${snapClass}">
          <!-- Thanh kéo 3 nấc cho điện thoại -->
          <div class="at-sheet-handle-row">
            <button type="button" class="at-snap-btn" data-at-snap="mini">Nhỏ (8%)</button>
            <div class="at-sheet-pill"></div>
            <button type="button" class="at-snap-btn" data-at-snap="mid">Vừa (48%)</button>
            <button type="button" class="at-snap-btn" data-at-snap="full">Mở rộng (92%)</button>
          </div>

          <!-- Header gọn 1 dòng -->
          <div class="at-header">
            <div class="at-brand">
              <span>🩺</span>
              <span>Bác sĩ App</span>
              <span style="font-size:10px;padding:1px 6px;border-radius:999px;background:rgba(16,185,129,0.2);border:1px solid rgba(52,211,153,0.45);color:#6ee7b7;font-weight:700;">v3.0</span>
              ${report && this.mobileSnap === 'mini' ? `<span style="font-size:12px;color:#fbbf24;">(${report.totalScore}/100)</span>` : ''}
            </div>
            <div class="at-header-actions">
              <button type="button" id="at-btn-power-off" class="at-power-toggle" title="Gạt sang Tắt để đóng hoàn toàn và dọn sạch bộ nhớ">● BẬT · Tắt</button>
              <button type="button" id="at-btn-settings" class="at-icon-btn" title="Cài đặt phụ">⚙️</button>
              <button type="button" id="at-btn-minimize" class="at-icon-btn" title="Thu gọn bảng">▼</button>
            </div>
          </div>

          <!-- Hộp Cài đặt phụ (thu gọn mặc định) -->
          ${this.settingsOpen ? this._renderSettingsHtml() : ''}

          <!-- 3 Nút bấm chính (cao >= 48px) -->
          <div class="at-primary-actions">
            ${
              isRunning
                ? `<button type="button" id="at-btn-stop" class="at-btn-big at-btn-red">⏹ Dừng ngay</button>`
                : `
                  <button type="button" id="at-btn-run-all" class="at-btn-big at-btn-green">▶ Khám tổng quát</button>
                  <button type="button" id="at-btn-run-current" class="at-btn-big at-btn-blue">⚡ Kiểm tra trang này</button>
                  <button type="button" id="at-btn-vision-stepper" class="at-btn-big" style="grid-column:1 / -1;background:linear-gradient(135deg,#4f46e5,#0891b2);color:#fff;min-height:42px;font-size:12px;">👁️ Chế độ Bấm Từng Nút (LanguageGraphicBi · Chờ Thị Giác)</button>
                `
            }
          </div>

          <!-- Bộ Giả Lập Đa Khung Hình Mobile & Desktop (320 / 375 / 414 / 768 / 1280 / 1920px) -->
          <div class="at-vp-bar">
            <button type="button" class="at-vp-chip ${(!AT.viewportSim?.isSimulated?.() ? 'is-active' : '')}" data-at-sim-vp="real">🖥️ Thật (${AT.viewportSim?._customWidth || AT.viewportSim?.getWidth?.() || window.innerWidth}px)</button>
            <button type="button" class="at-vp-chip ${(AT.viewportSim?._customWidth === 320 ? 'is-active' : '')}" data-at-sim-vp="320">📱 320px</button>
            <button type="button" class="at-vp-chip ${(AT.viewportSim?.mode === 'mobile' && (!AT.viewportSim?._customWidth || AT.viewportSim?._customWidth === 375) ? 'is-active' : '')}" data-at-sim-vp="375">📱 375px</button>
            <button type="button" class="at-vp-chip ${(AT.viewportSim?._customWidth === 414 ? 'is-active' : '')}" data-at-sim-vp="414">📱 414px</button>
            <button type="button" class="at-vp-chip ${(AT.viewportSim?._customWidth === 768 ? 'is-active' : '')}" data-at-sim-vp="768">📟 768px</button>
            <button type="button" class="at-vp-chip ${(AT.viewportSim?.mode === 'desktop' && (!AT.viewportSim?._customWidth || AT.viewportSim?._customWidth === 1280) ? 'is-active' : '')}" data-at-sim-vp="1280">💻 1280px</button>
            <button type="button" class="at-vp-chip ${(AT.viewportSim?._customWidth === 1920 ? 'is-active' : '')}" data-at-sim-vp="1920">🖥️ 1920px</button>
          </div>

          <!-- Thanh tiến độ gọn -->
          ${
            isRunning || prog.text
              ? `
            <div class="at-progress-wrap">
              <div class="at-progress-track"><div class="at-progress-fill" style="width:${prog.pct}%"></div></div>
              <div class="at-progress-text">${escHtml(prog.text || 'Đang chuẩn bị...')}</div>
            </div>`
              : ''
          }

          <!-- Đúng 2 Tab chuyển mục -->
          <div class="at-tabs">
            <button type="button" class="at-tab-btn ${this.activeTab === 'results' ? 'at-active' : ''}" data-at-tab="results">📋 Kết quả khám</button>
            <button type="button" class="at-tab-btn ${this.activeTab === 'suites' ? 'at-active' : ''}" data-at-tab="suites">☑️ Chọn bài kiểm tra</button>
          </div>

          <!-- Thân nội dung -->
          <div class="at-body">
            ${this.activeTab === 'results' ? this._renderResultsTabHtml(report) : this._renderSuitesTabHtml()}
          </div>
        </div>
      `;

      this._bindEvents();
    }

    _renderSettingsHtml() {
      return `
        <div class="at-settings-popover">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
            <span style="font-weight: 700;">Tốc độ chạy khám:</span>
            <select id="at-sel-speed" style="background:#18181b;color:#f4f4f5;border:1px solid #52525b;border-radius:8px;padding:4px 8px;font-size:11.5px;">
              <option value="fast" ${this.speedMode === 'fast' ? 'selected' : ''}>Siêu nhanh</option>
              <option value="visual" ${this.speedMode === 'visual' ? 'selected' : ''}>Vừa phải để mắt kịp nhìn</option>
            </select>
          </div>
          <label class="at-check-row">
            <input type="checkbox" id="at-chk-chaos" ${this.chaosEnabled ? 'checked' : ''} />
            <span>Bật chế độ Thử bấm phá &amp; nạp file hỏng</span>
          </label>
          <label class="at-check-row">
            <input type="checkbox" id="at-chk-cross-vp" ${this.crossViewportAuto ? 'checked' : ''} />
            <span>Tự giả lập quét chéo cả Mobile (375px) &amp; Desktop (1280px)</span>
          </label>
          <div style="display:flex;gap:6px;flex-wrap:wrap;">
            <button type="button" id="at-btn-export-json" class="at-small-btn">⬇️ Tải báo cáo (.json)</button>
            <button type="button" id="at-btn-update-baselines" class="at-small-btn" style="border-color:rgba(16,185,129,0.55);color:#6ee7b7;">📌 Cập nhật Baseline Chuẩn</button>
            <button type="button" id="at-btn-clear-hist" class="at-small-btn">🗑️ Xóa lịch sử khám cũ</button>
          </div>
        </div>
      `;
    }

    _renderResultsTabHtml(report) {
      if (!report) {
        return `
          <div class="at-score-card" style="text-align:center;padding:20px 14px;">
            <div style="font-size:32px;">🩺</div>
            <div style="font-weight: 700;font-size:14px;color:#ecfdf5;margin-top:6px;">Bác sĩ App toàn diện đã sẵn sàng!</div>
            <div style="font-size:12px;color:#a1a1aa;margin-top:4px;">
              Bấm nút xanh <strong>▶ Khám tổng quát</strong> để tự động kiểm tra 5 trụ cột: Đúng chức năng, Đồng bộ nút bấm &amp; YouTube PiP, Độ mượt, Giao diện điện thoại và Độ bền.
            </div>
            <div style="font-size:11px;color:#6ee7b7;margin-top:8px;">
              🛡️ Bảo vệ tuyệt đối bản thảo, Story Bible &amp; không bao giờ tốn Token AI thật.
            </div>
          </div>
        `;
      }

      const scoreCls = report.totalScore >= 85 ? 'at-score-good' : report.totalScore >= 65 ? 'at-score-warn' : 'at-score-bad';
      const deltaTxt =
        report.runNumber > 1
          ? report.scoreDelta > 0
            ? `▲ Tăng ${report.scoreDelta} điểm`
            : report.scoreDelta < 0
              ? `▼ Giảm ${Math.abs(report.scoreDelta)} điểm`
              : 'Giữ nguyên điểm'
          : 'Lần khám đầu tiên';

      const pillarColors = {
        functional: '#10b981',
        sync: '#06b6d4',
        smoothness: '#38bdf8',
        visual: '#a855f7',
        resilience: '#f59e0b',
      };
      const pillarEntries = Object.entries(report.pillars || {});
      const pillarsHtml = pillarEntries
        .map(([k, p], idx) => {
          const pct = Math.round((p.score / Math.max(1, p.max)) * 100);
          const fullSpan = pillarEntries.length % 2 === 1 && idx === pillarEntries.length - 1 ? 'at-pillar-full' : '';
          return `
            <div class="${fullSpan}">
              <div class="at-pillar-label"><span>${escHtml(p.label)}</span><span>${p.score}/${p.max}</span></div>
              <div class="at-pillar-bar"><div class="at-pillar-fill" style="width:${pct}%;background:${pillarColors[k] || '#10b981'}"></div></div>
            </div>
          `;
        })
        .join('');

      const kpis = report.kpis || { buttonsTested: 0, deadButtonsFound: 0, syncPassed: 0, syncTotal: 0 };
      const bridgeSnap = this.ctrl.lastBridgePayload || null;
      const b3Count = bridgeSnap?.aiDelegationQueue?.length ?? 0;
      const syncReqCount = bridgeSnap?.surfaceDelta?.syncRequests?.length ?? 0;
      const flakyCount = AT.retryVerifier?.flakyWarnings?.length ?? 0;
      const kpiHtml = `
        <div class="at-kpi-row">
          <span class="at-kpi-pill">🖱️ Đã kiểm: ${kpis.buttonsTested} nút</span>
          <span class="at-kpi-pill" style="color:${kpis.deadButtonsFound > 0 ? '#fca5a5' : '#6ee7b7'};">⚡ Nút liệt: ${kpis.deadButtonsFound}</span>
          <span class="at-kpi-pill" style="color:#67e8f9;">🔄 Đồng bộ: ${kpis.syncPassed}/${kpis.syncTotal}</span>
          <span class="at-kpi-pill" style="color:#fcd34d;">🤖 Rổ 3 AI: ${b3Count}</span>
          <span class="at-kpi-pill" style="color:#c4b5fd;">🔄 Sync Rổ 2: ${syncReqCount}</span>
          ${flakyCount > 0 ? `<span class="at-kpi-pill" style="color:#fde68a;">⚠️ Flaky: ${flakyCount}</span>` : ''}
        </div>
      `;

      const regHtml = report.regressions.length
        ? `<div class="at-regression-banner">⚠️ ${escHtml(AT.PLAIN_VI_MAP.regressionTitle)}: ${report.regressions.map((r) => escHtml(r.plainTitle)).join(', ')}</div>`
        : '';

      const issuesHtml = report.issues.length
        ? report.issues
            .map((it, idx) => {
              const sevTag =
                it.severity === 'P0'
                  ? AT.PLAIN_VI_MAP.sevP0
                  : it.severity === 'P1'
                    ? AT.PLAIN_VI_MAP.sevP1
                    : AT.PLAIN_VI_MAP.sevP2;
              const sevCls = it.severity === 'P0' ? '' : it.severity === 'P1' ? 'at-sev-p1' : 'at-sev-p2';
              return `
                <div class="at-issue-card ${sevCls}">
                  <div style="font-size:10.5px;font-weight: 700;opacity:0.9;margin-bottom:2px;">${sevTag}</div>
                  <div class="at-issue-title">${escHtml(it.plainTitle)}</div>
                  <div class="at-issue-desc">${escHtml(it.plainDesc)}</div>
                  <div class="at-issue-actions">
                    ${(it.selector || it.moduleRef) ? `<button type="button" class="at-small-btn at-small-btn-target" data-at-highlight="${escHtml(it.selector || '')}" data-at-hlabel="${escHtml(it.plainTitle)}" data-at-hmod="${escHtml(it.moduleRef || '')}" data-at-hid="${escHtml(it.id || '')}">🎯 Chỉ thẳng chỗ bị lỗi</button>` : ''}
                    <button type="button" class="at-small-btn" data-at-toggle-dev="dev-${idx}">Xem chi tiết cho lập trình viên ▼</button>
                  </div>
                  <div id="at-dev-${idx}" class="at-dev-details at-hidden">Mã: ${escHtml(it.code)}
Tệp: ${escHtml(it.moduleRef || 'app')}
Selector: ${escHtml(it.selector || '(không có)')}
Chi tiết: ${escHtml(it.techDetail || '')}
Đề xuất: ${escHtml(it.fixAdvice || '')}</div>
                </div>
              `;
            })
            .join('')
        : `<div class="at-score-card" style="border-color:rgba(16,185,129,0.55);color:#a7f3d0;font-weight: 700;text-align:center;">🎉 Tuyệt vời! Không phát hiện lỗi hay lệch đồng bộ nào!</div>`;

      const passedCount = report.passed.length;
      const totalCount = report.passed.length + report.issues.length;
      const passedHtml = `
        <div>
          <button type="button" id="at-btn-toggle-passed" class="at-passed-summary">
            <span>✅ ${passedCount}/${totalCount} mục chạy ngon</span>
            <span>${this.passedExpanded ? 'Thu gọn ▲' : 'Bấm xem thêm ▼'}</span>
          </button>
          ${
            this.passedExpanded
              ? `<div class="at-passed-list">
                  ${report.passed
                    .map((p) => `<div class="at-passed-item">✅ <strong>${escHtml(p.plainTitle)}</strong><div style="font-size:11px;color:#a1a1aa;">${escHtml(p.plainDesc)}</div></div>`)
                    .join('')}
                </div>`
              : ''
          }
        </div>
      `;

      const crumbsHtml = report.breadcrumbs.length
        ? `
          <details style="font-size:11.5px;color:#a1a1aa;">
            <summary style="cursor:pointer;font-weight:700;color:#d4d4d8;">🕒 ${escHtml(AT.PLAIN_VI_MAP.breadcrumbsBtn)} (${report.breadcrumbs.length})</summary>
            <div style="margin-top:6px;display:flex;flex-direction:column;gap:3px;padding-left:6px;">
              ${report.breadcrumbs.map((b, i) => `<div>${i + 1}. [${escHtml(b.time)}] ${escHtml(b.action)}</div>`).join('')}
            </div>
          </details>
        `
        : '';

      return `
        <div class="at-score-card">
          <div class="at-score-top">
            <div>
              <div style="font-size:11px;color:#a1a1aa;font-weight:700;">ĐIỂM SỨC KHỎE 5 TRỤ CỘT</div>
              <div class="at-score-num ${scoreCls}">${report.totalScore}<span style="font-size:15px;color:#71717a;">/100</span></div>
            </div>
            <div style="text-align:right;">
              <span class="at-delta-pill">${escHtml(deltaTxt)}</span>
              <div style="font-size:10.5px;color:#a1a1aa;margin-top:4px;">Vòng #${report.runNumber} · ${escHtml(report.browserSignature || report.viewport)}</div>
            </div>
          </div>
          <div class="at-pillars">${pillarsHtml}</div>
          ${kpiHtml}
          ${regHtml}
          <button type="button" id="at-btn-copy-rx" class="at-btn-copy-rx">${escHtml(AT.PLAIN_VI_MAP.copyRxBtn)}</button>
          <button type="button" id="at-btn-copy-bridge" class="at-btn-copy-bridge">🤝 Chép JSON Phối Hợp Antigravity (&lt;2K Token)</button>
          <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:6px;">
            <button type="button" id="at-btn-update-baselines-inline" class="at-small-btn" style="flex:1;border-color:rgba(16,185,129,0.55);color:#6ee7b7;font-weight:700;">📌 Cập nhật Baseline Chuẩn (Pha 4)</button>
          </div>
          ${
            bridgeSnap
              ? `<details id="at-bridge-json-details" style="margin-top:8px;font-size:11px;color:#cbd5e1;">
                  <summary style="cursor:pointer;font-weight:700;color:#67e8f9;">📦 Xem JSON Phối Hợp Antigravity v3.0 (~${bridgeSnap.estimatedTokens || 0} token · ${bridgeSnap.hardBugs?.length || 0} lỗi cứng · ${b3Count} Rổ 3 · ${syncReqCount} Sync Rổ 2)</summary>
                  <pre id="at-bridge-json-preview" style="margin-top:6px;padding:8px;border-radius:10px;background:#09090b;border:1px solid #27272a;color:#a7f3d0;font-size:10px;line-height:1.4;max-height:220px;overflow:auto;white-space:pre-wrap;word-break:break-word;">${escHtml(JSON.stringify(bridgeSnap, null, 2))}</pre>
                </details>`
              : ''
          }
          ${this._renderV3ReportTablesHtml()}
        </div>
        ${issuesHtml}
        ${passedHtml}
        ${crumbsHtml}
      `;
    }

    _renderV3ReportTablesHtml() {
      const v3 = AT.v3ReportData || {};
      const vpRows = Array.isArray(v3.viewportMatrix) ? v3.viewportMatrix : [];
      const defects = Array.isArray(v3.layoutDefects) ? v3.layoutDefects : [];
      const langRows = Array.isArray(v3.i18nPopupSweep) ? v3.i18nPopupSweep : [];
      const sec = v3.securityAndOss || {};
      const eng = sec.ossEngines || {};

      const vpTable = vpRows.length
        ? `<div class="at-v3-table-wrap"><table class="at-v3-table">
            <thead><tr><th>Mốc thiết bị</th><th>Tràn</th><th>Cắt nút</th><th>Chữ dọc</th><th>Nhồi nút</th><th>SVG</th></tr></thead>
            <tbody>
              ${vpRows.map((r) => `<tr>
                <td>${escHtml(r.label)}</td>
                <td class="${r.overflowIssues ? 'at-v3-badge-err' : 'at-v3-badge-ok'}">${r.overflowIssues || 0}</td>
                <td class="${r.modalControlIssues ? 'at-v3-badge-err' : 'at-v3-badge-ok'}">${r.modalControlIssues || 0}</td>
                <td class="${r.squishedIssues ? 'at-v3-badge-err' : 'at-v3-badge-ok'}">${r.squishedIssues || 0}</td>
                <td class="${r.crowdedToolbarIssues ? 'at-v3-badge-err' : 'at-v3-badge-ok'}">${r.crowdedToolbarIssues || 0}</td>
                <td class="${r.diagramClipIssues ? 'at-v3-badge-err' : 'at-v3-badge-ok'}">${r.diagramClipIssues || 0}</td>
              </tr>`).join('')}
            </tbody>
          </table></div>`
        : '<div style="margin-top:4px;color:#a1a1aa;">Chưa chạy quét 8 mốc thiết bị.</div>';

      const defectsTable = defects.length
        ? `<div class="at-v3-table-wrap"><table class="at-v3-table">
            <thead><tr><th>Mã lỗi</th><th>Mốc</th><th>Phần tử</th></tr></thead>
            <tbody>
              ${defects.slice(0, 12).map((d) => `<tr>
                <td class="at-v3-badge-err">${escHtml(d.code)}</td>
                <td>${escHtml(d.viewport || '')}</td>
                <td title="${escHtml(d.techDetail || '')}">${escHtml(String(d.selector || '').slice(0, 28))}</td>
              </tr>`).join('')}
            </tbody>
          </table></div>`
        : '<div style="margin-top:4px;" class="at-v3-badge-ok">✅ 0 khung nhồi nút · 0 chữ xếp dọc · 0 hộp thoại khóa cuộn · 0 SVG cắt mép.</div>';

      const langTable = langRows.length
        ? `<div class="at-v3-table-wrap"><table class="at-v3-table">
            <thead><tr><th>Ngôn ngữ</th><th>Pop-up</th><th>Sót Việt</th><th>Tràn nút</th></tr></thead>
            <tbody>
              ${langRows.map((l) => `<tr>
                <td class="at-v3-badge-info">${escHtml(String(l.lang || '').toUpperCase())}</td>
                <td>${l.popupsChecked || 0}/9</td>
                <td class="${l.leaks ? 'at-v3-badge-err' : 'at-v3-badge-ok'}">${l.leaks || 0}</td>
                <td class="${l.overflows ? 'at-v3-badge-err' : 'at-v3-badge-ok'}">${l.overflows || 0}</td>
              </tr>`).join('')}
            </tbody>
          </table></div>`
        : '<div style="margin-top:4px;color:#a1a1aa;">Chưa chạy quét sâu 5 ngôn ngữ & 9 Pop-up.</div>';

      const secTable = `<div class="at-v3-table-wrap"><table class="at-v3-table">
        <thead><tr><th>Hạng mục Bảo mật &amp; OSS v3.0</th><th>Trạng thái</th></tr></thead>
        <tbody>
          <tr><td>WCAG / A11y (axe-core)</td><td class="at-v3-badge-info">${escHtml(eng.axe || 'chưa chạy')} (${sec.axeViolations || 0} cảnh báo)</td></tr>
          <tr><td>Visual Diff (pixelmatch)</td><td class="at-v3-badge-info">${escHtml(eng.pixelmatch || 'chưa chạy')}</td></tr>
          <tr><td>Fuzzing biên (fast-check)</td><td class="at-v3-badge-info">${escHtml(eng.fastCheck || 'chưa chạy')}</td></tr>
          <tr><td>Catalog OSS CORS &amp; JSON hỏng</td><td class="${sec.corruptedStateOk !== false && !(sec.badUrls || []).length ? 'at-v3-badge-ok' : 'at-v3-badge-err'}">${sec.catalogValid || 0}/${sec.catalogTotal || 0} hợp lệ · JSON hỏng: ${sec.corruptedStateOk !== false ? 'OK' : 'LỖI'}</td></tr>
          <tr><td>Nhãn dev thừa mặt tiền</td><td class="${sec.jargonCount ? 'at-v3-badge-err' : 'at-v3-badge-ok'}">${sec.jargonCount || 0} lỗi lọt</td></tr>
        </tbody>
      </table></div>`;

      return `
        <div id="at-v3-report-tables" class="at-v3-sections">
          <details class="at-v3-details">
            <summary><span>📐 8 Mốc thiết bị (320–1920px)</span><span class="at-v3-badge-info">${vpRows.length}/8 mốc</span></summary>
            ${vpTable}
          </details>
          <details class="at-v3-details">
            <summary><span>🚨 Khung nhồi nút / Tràn chữ / Khóa cuộn</span><span class="${defects.length ? 'at-v3-badge-err' : 'at-v3-badge-ok'}">${defects.length} lỗi</span></summary>
            ${defectsTable}
          </details>
          <details class="at-v3-details">
            <summary><span>🌐 Kiểm tra 5 ngôn ngữ &amp; Pop-up</span><span class="at-v3-badge-info">${langRows.length}/5 ngôn ngữ</span></summary>
            ${langTable}
          </details>
          <details class="at-v3-details">
            <summary><span>🔐 Bảo mật &amp; OSS (v3.0)</span><span class="${(sec.badUrls || []).length || sec.jargonCount ? 'at-v3-badge-err' : 'at-v3-badge-ok'}">${sec.catalogValid || 0}/${sec.catalogTotal || 0} OSS</span></summary>
            ${secTable}
          </details>
        </div>
      `;
    }

    _renderSuitesTabHtml() {
      const recActive = AT.recorder.recording;
      const recCount = AT.recorder.currentSteps.length;

      const groupsHtml = AT.SUITE_GROUPS.map((g) => {
        const isOpen = this.openGroups.has(g.id);
        const checkedInGroup = g.tests.filter((t) => this.enabledTestIds.has(t.id)).length;
        return `
          <div class="at-group-box">
            <button type="button" class="at-group-head" data-at-group="${g.id}">
              <span>${g.icon} ${escHtml(g.title)} <span style="font-size:11px;color:#6ee7b7;">(${checkedInGroup}/${g.tests.length})</span></span>
              <span>${isOpen ? '▲' : '▼'}</span>
            </button>
            ${
              isOpen
                ? `<div class="at-group-body">
                    ${g.tests
                      .map(
                        (t) => `
                      <label class="at-check-row">
                        <input type="checkbox" data-at-test-id="${t.id}" ${this.enabledTestIds.has(t.id) ? 'checked' : ''} />
                        <span>${escHtml(t.label)}</span>
                      </label>`
                      )
                      .join('')}
                  </div>`
                : ''
            }
          </div>
        `;
      }).join('');

      const savedRecsHtml = this.recordings.length
        ? `<div style="margin-top:8px;display:flex;flex-direction:column;gap:5px;">
            ${this.recordings
              .map(
                (r) => `
              <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;padding:6px 8px;border-radius:8px;background:rgba(9,9,11,0.8);border:1px solid rgba(63,63,70,0.6);">
                <span style="font-size:11.5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">🎬 ${escHtml(r.name)} (${r.steps?.length || 0} bước)</span>
                <div style="display:flex;gap:4px;flex-shrink:0;">
                  <button type="button" class="at-small-btn" data-at-replay-rec="${escHtml(r.id)}">▶ Chạy</button>
                  <button type="button" class="at-small-btn" data-at-del-rec="${escHtml(r.id)}">✕</button>
                </div>
              </div>`
              )
              .join('')}
          </div>`
        : '';

      return `
        ${groupsHtml}
        <div class="at-score-card">
          <div style="font-weight: 700;font-size:12.5px;color:#fecaca;margin-bottom:6px;">🎬 ${escHtml(AT.PLAIN_VI_MAP.recorder)}</div>
          <div style="font-size:11.5px;color:#a1a1aa;margin-bottom:8px;">Tự bấm các nút trên trang web như bình thường — Bác sĩ App sẽ ghi lại thành kịch bản từ khóa tiếng Việt để chạy lặp lại giúp bạn.</div>
          <button type="button" id="at-btn-toggle-record" class="at-small-btn" style="width:100%;padding:9px;font-weight: 700;background:${recActive ? '#dc2626' : 'rgba(239,68,68,0.2)'};border-color:#ef4444;color:#fff;">
            ${recActive ? `⏹ Dừng & Lưu kịch bản mẫu (đã ghi ${recCount} bước)` : '🔴 Quay mẫu mới'}
          </button>
          ${savedRecsHtml}
        </div>
      `;
    }

    showRunConfirmModal(onConfirm) {
      document.getElementById('modal-at-run-confirm')?.remove();
      const modal = document.createElement('div');
      modal.id = 'modal-at-run-confirm';
      modal.setAttribute('data-autotester-ui', 'true');
      modal.setAttribute('role', 'dialog');
      modal.setAttribute('aria-modal', 'true');
      modal.setAttribute('aria-labelledby', 'at-run-confirm-title');
      modal.style.cssText = 'position:fixed;inset:0;z-index:2147483647;background:rgba(0,0,0,0.78);backdrop-filter:blur(8px);display:flex;align-items:center;justify-content:center;padding:16px;';
      modal.innerHTML = `
        <div style="width:100%;max-width:440px;border-radius:22px;border:2px solid rgba(251,191,36,0.75);background:linear-gradient(180deg,#18181b,#09090b);color:#f4f4f5;box-shadow:0 24px 70px rgba(0,0,0,0.85);overflow:hidden;">
          <div style="padding:14px 18px;border-bottom:1px solid #27272a;background:linear-gradient(90deg,rgba(245,158,11,0.18),rgba(16,185,129,0.14));font-weight: 700;font-size:13px;color:#fcd34d;letter-spacing:0.03em;text-transform:uppercase;">
            🩺 Xác nhận bắt đầu chẩn đoán
          </div>
          <div style="padding:22px 20px;text-align:center;">
            <h3 id="at-run-confirm-title" style="margin:0 0 18px;font-size:15.5px;font-weight: 700;line-height:1.5;color:#ffffff;">
              Một khi bấm thì không thể thoát giữa chừng (Để đảm bảo cái autotester này chẩn đoán chính xác nhất), bạn chắc chắn chứ?
            </h3>
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;">
              <button type="button" id="btn-at-confirm-yes" style="padding:12px 16px;border-radius:14px;border:1.5px solid #34d399;background:#059669;color:#ffffff;font-weight: 700;font-size:14px;cursor:pointer;">
                Có
              </button>
              <button type="button" id="btn-at-confirm-no" style="padding:12px 16px;border-radius:14px;border:1.5px solid #52525b;background:#27272a;color:#e4e4e7;font-weight: 700;font-size:14px;cursor:pointer;">
                Không
              </button>
            </div>
          </div>
        </div>
      `;
      document.body.appendChild(modal);
      try { globalScope.NoirStudio?.i18n?.translateElement?.(modal); } catch (_eTrAt) {}
      const close = () => modal.remove();
      modal.querySelector('#btn-at-confirm-no')?.addEventListener('click', close);
      modal.addEventListener('click', (ev) => { if (ev.target === modal) close(); });
      modal.querySelector('#btn-at-confirm-yes')?.addEventListener('click', () => {
        close();
        if (typeof onConfirm === 'function') onConfirm();
      });
      modal.querySelector('#btn-at-confirm-yes')?.focus?.();
    }

    _bindEvents() {
      const r = this.rootEl;
      if (!r) return;

      r.querySelector('#at-splash-btn-stop')?.addEventListener('click', () => this.ctrl.abortRun());
      r.querySelector('#at-btn-power-off')?.addEventListener('click', () => this.ctrl.closeAndCleanup());
      r.querySelector('#at-btn-settings')?.addEventListener('click', () => {
        this.settingsOpen = !this.settingsOpen;
        this.render();
      });
      r.querySelector('#at-btn-minimize')?.addEventListener('click', () => {
        if (window.innerWidth < 768) {
          this.mobileSnap = this.mobileSnap === 'mini' ? 'mid' : 'mini';
        } else {
          this.minimized = true;
        }
        this.render();
      });

      r.querySelectorAll('[data-at-snap]').forEach((b) => {
        b.addEventListener('click', () => {
          this.mobileSnap = b.dataset.atSnap;
          this.render();
        });
      });

      r.querySelector('#at-btn-run-all')?.addEventListener('click', () => {
        this.showRunConfirmModal(() => this.ctrl.runAllSelected());
      });
      r.querySelector('#at-btn-run-current')?.addEventListener('click', () => {
        this.showRunConfirmModal(() => this.ctrl.runCurrentScreenOnly());
      });
      r.querySelector('#at-btn-vision-stepper')?.addEventListener('click', async () => {
        if (!AT.visionStepper) return this.ctrl.notify('⚠️ Chưa nạp chế độ Bấm Từng Nút.', 'warning');
        const info = await AT.visionStepper.initSession({ lang: 'zh-CN' });
        this.ctrl.notify(`👁️ Đã bật Vision-Stepper (${info.totalSteps} bước · zh-CN). Gọi nextStep() để bấm từng nút chờ Thị giác Antigravity!`, 'success');
      });
      r.querySelector('#at-btn-stop')?.addEventListener('click', () => this.ctrl.abortRun());

      r.querySelectorAll('[data-at-sim-vp]').forEach((b) => {
        b.addEventListener('click', () => {
          const mode = b.dataset.atSimVp || 'real';
          if (mode === 'real') {
            AT.viewportGeometry?.restoreViewportWidth?.();
            AT.viewportSim?.apply?.('real');
            this.ctrl.notify('🖥️ Đã về kích thước màn hình thật');
          } else {
            const numW = Number(mode);
            if (Number.isFinite(numW) && numW >= 320 && AT.viewportGeometry?.applyViewportWidth) {
              const bp = AT.VIEWPORT_MATRIX?.find((x) => x.width === numW);
              AT.viewportGeometry.applyViewportWidth(numW, bp?.height || (numW < 768 ? 812 : 900), bp?.label || `${numW}px`);
              this.ctrl.notify(`📐 Đang giả lập khung hình ${bp?.label || `${numW}px`}`);
            } else {
              AT.viewportSim?.apply?.(mode);
            }
          }
          this.render();
        });
      });
      r.querySelector('#at-chk-cross-vp')?.addEventListener('change', (e) => {
        this.crossViewportAuto = Boolean(e.target.checked);
      });

      r.querySelectorAll('[data-at-tab]').forEach((b) => {
        b.addEventListener('click', () => {
          this.activeTab = b.dataset.atTab;
          this.render();
        });
      });

      r.querySelector('#at-sel-speed')?.addEventListener('change', (e) => {
        this.speedMode = e.target.value;
      });
      r.querySelector('#at-chk-chaos')?.addEventListener('change', (e) => {
        this.chaosEnabled = Boolean(e.target.checked);
      });
      r.querySelector('#at-btn-clear-hist')?.addEventListener('click', () => {
        AT.loopEngine.clearHistory();
        this.ctrl.notify('🗑️ Đã xóa sạch lịch sử khám cũ.');
      });
      r.querySelector('#at-btn-export-json')?.addEventListener('click', () => this.ctrl.exportReportJson());
      const triggerBaselineUpdate = async () => {
        if (!globalScope.__AUTOTESTER__?.updateBaselines) return;
        const res = await globalScope.__AUTOTESTER__.updateBaselines();
        this.ctrl.notify(`📌 Đã cập nhật Baseline Chuẩn (${res?.surfacesSaved || 0} bề mặt · Ảnh chuẩn YIQ: ${res?.visualSaved ? 'OK' : 'N/A'})!`, 'success');
      };
      r.querySelector('#at-btn-update-baselines')?.addEventListener('click', triggerBaselineUpdate);
      r.querySelector('#at-btn-update-baselines-inline')?.addEventListener('click', triggerBaselineUpdate);

      r.querySelector('#at-btn-copy-rx')?.addEventListener('click', () => this.ctrl.copyAiPrescription());
      r.querySelector('#at-btn-copy-bridge')?.addEventListener('click', () => this.ctrl.copyTokenCappedBridgeJson());
      r.querySelector('#at-btn-toggle-passed')?.addEventListener('click', () => {
        this.passedExpanded = !this.passedExpanded;
        this.render();
      });

      r.querySelectorAll('[data-at-highlight]').forEach((b) => {
        b.addEventListener('click', () => {
          this.highlightTargetOnPage(b.dataset.atHighlight, b.dataset.atHlabel, {
            moduleRef: b.dataset.atHmod || '',
            id: b.dataset.atHid || '',
          });
        });
      });
      r.querySelectorAll('[data-at-toggle-dev]').forEach((b) => {
        b.addEventListener('click', () => {
          const box = r.querySelector(`#at-${b.dataset.atToggleDev}`);
          box?.classList.toggle('at-hidden');
        });
      });

      r.querySelectorAll('[data-at-group]').forEach((b) => {
        b.addEventListener('click', () => {
          const gid = b.dataset.atGroup;
          if (this.openGroups.has(gid)) this.openGroups.delete(gid);
          else this.openGroups.add(gid);
          this.render();
        });
      });
      r.querySelectorAll('[data-at-test-id]').forEach((chk) => {
        chk.addEventListener('change', (e) => {
          const id = e.target.dataset.atTestId;
          if (e.target.checked) this.enabledTestIds.add(id);
          else this.enabledTestIds.delete(id);
        });
      });

      r.querySelector('#at-btn-toggle-record')?.addEventListener('click', async () => {
        if (AT.recorder.recording) {
          const saved = await AT.recorder.stopAndSave();
          await this.refreshRecordings();
          this.ctrl.notify(saved ? `💾 Đã lưu kịch bản mẫu (${saved.steps.length} bước)!` : 'Chưa ghi nhận thao tác nào.');
        } else {
          AT.recorder.start(() => this.render());
          this.ctrl.notify('🔴 Đang quay thao tác mẫu — hãy bấm các nút trên web như bình thường rồi bấm Dừng & Lưu!');
        }
        this.render();
      });

      r.querySelectorAll('[data-at-replay-rec]').forEach((b) => {
        b.addEventListener('click', () => this.ctrl.replayRecording(b.dataset.atReplayRec));
      });
      r.querySelectorAll('[data-at-del-rec]').forEach((b) => {
        b.addEventListener('click', async () => {
          await AT.recorder.deleteRecording(b.dataset.atDelRec);
          await this.refreshRecordings();
          this.render();
        });
      });
    }
  }

  AT.AutoTesterShell = AutoTesterShell;
})(typeof window !== 'undefined' ? window : globalThis);
