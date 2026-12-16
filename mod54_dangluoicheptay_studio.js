/**
 * ============================================================================
 * ✍️ MODULE 54: ĐĂNGLƯỜICHÉPTAY — STUDIO CHUYỂN VĂN BẢN THÀNH PDF VIẾT TAY
 * ============================================================================
 * Tổ chức gọn gàng thành 6 cụm điều khiển thu gọn/mở rộng (Frontend tối ưu cho
 * cả PC & Điện thoại) kèm khung xem trước trang viết tay trực tiếp theo thời gian thực.
 * ============================================================================
 */
(function initMod54DangLuoiChepTayStudio(global) {
  'use strict';

  const NS = (global.NoirStudio = global.NoirStudio || {});

  const escHtml = (s) =>
    String(s ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');

  const SAMPLE_DEFAULT_TEXT = [
    '# BÀI TẬP CÁ NHÂN — PHÂN TÍCH TỔNG QUAN',
    '',
    'Hôm nay mình thử chuyển đoạn văn bản đánh máy này sang ==chữ viết tay siêu thật== bằng công cụ ĐăngLườiChépTay.',
    '- Hỗ trợ đầy đủ dấu tiếng Việt, tự bám sát dòng kẻ ô ly / kẻ ngang và có độ rung nét tự nhiên như người thật viết.',
    '- Bạn có thể nạp thẳng file Font viết tay riêng (.TTF / .OTF) của chính mình, chỉnh độ đậm ngòi bút, màu mực, ánh sáng đèn bàn và ~~độ cứng máy móc~~ độ tự nhiên của bản scan!',
    '',
    '## Bảng tổng hợp minh họa (Đường kẻ vẽ tay)',
    '| Hạng mục | Mô tả chi tiết | Trạng thái |',
    '| --- | --- | --- |',
    '| Font viết tay riêng | Nạp .TTF / .OTF lưu bền vững trên máy | Sẵn sàng |',
    '| Giả lập file scan | Bóng gáy vở, ánh sáng chéo & CamScanner Magic | Siêu thật |',
    '| Xuất bản nhiều trang | Xuất PDF A4, ảnh JPG, ảnh dài & lưu Kho Scan | 100% nội bộ |',
  ].join('\n');

  class DangLuoiChepTayController {
    constructor() {
      this.text = SAMPLE_DEFAULT_TEXT;
      this.docTitle = 'Bai_Viet_Tay_DangLuoiChepTay';
      this.cfg = null;
      this.customFonts = [];
      this.renderedCanvases = [];
      this.activePageIdx = 0;
      this.previewZoom = 100;
      const isNarrowInit = typeof window !== 'undefined' && window.innerWidth < 1024;
      this.openClusters = new Set(isNarrowInit ? ['export', 'content'] : ['export', 'content', 'font']);
      this.activeStep = 1; // 1 = Nạp mẫu chữ tay | 2 = Nhập văn bản & cài đặt nét bút | 3 = Xem trước & xuất PDF
      this.mobileTab = 'edit'; // 'edit' | 'preview' (khi ở chế độ Mobile gọn)
      this.layoutPref = 'auto'; // 'auto' | 'mobile' | 'pc'
      this.renderDebounce = null;
      this.objectUrls = [];
      this.sampleMode = 'compact_45_vi'; // 'compact_45_vi' | 'style_transfer' | 'guided_sheet_to_ttf' | 'glyph_grid' | 'signature_stamp'
      this.writeVitStatus = null; // Trạng thái OSS WriteViT chạy cục bộ (tùy chọn)
      this.isDirty = false;
      this.currentProjectId = null;
      this.savedProjects = [];
      this._busyAbortCtrl = null;
      this._initialized = false;
    }

    markDirty() {
      this.isDirty = true;
    }

    async refreshSavedProjects() {
      if (!NS.docVault?.listProjects) {
        this.savedProjects = [];
        return [];
      }
      this.savedProjects = await NS.docVault.listProjects({ studioId: 'dangluoicheptay', includeBlobs: false }).catch(() => []);
      return this.savedProjects;
    }

    async openWithText(rawText, opts = {}) {
      this.text = String(rawText || '').trim() || this.text;
      if (opts.docTitle) this.docTitle = String(opts.docTitle);
      this.activeStep = 2;
      this.mobileTab = 'edit';
      this.markDirty();
      await this.openStudio();
      this.toast(`✍️ Đã nạp ${this.text.length} ký tự sang Bước 2 (ĐăngLườiChépTay)!`, 'success', 3200);
    }

    pullChapterFromTab1() {
      const novelTa =
        document.getElementById('textarea-chapter-content') ||
        document.getElementById('novel-editor');
      const activeChap = NS.chapters?.getActiveChapter?.() || NS.state?.chapters?.find?.((c) => c.id === NS.state?.activeChapterId) || null;
      const chapTitle =
        document.getElementById('input-chapter-title')?.value?.trim() ||
        document.getElementById('chapter-title-input')?.value?.trim() ||
        activeChap?.title?.trim() ||
        '';
      const novelVal = String(novelTa?.value || activeChap?.content || '').trim();
      if (!novelVal) {
        this.toast('⚠️ Bản thảo ở Tab 1 đang trống.', 'warning');
        return false;
      }
      this.text = (chapTitle ? `# ${chapTitle}\n\n` : '') + novelVal;
      if (chapTitle) this.docTitle = chapTitle;
      this.activeStep = 2;
      this.renderWorkspace();
      this.toast('✅ Đã nạp nguyên văn chương hiện tại từ Tab 1!', 'success', 2600);
      return true;
    }

    async saveProjectToVault(kind = 'draft') {
      if (!this.renderedCanvases.length) this.refreshPreviewNow();
      const firstCv = this.renderedCanvases[0] || null;
      const thumbUrl = firstCv && this.scamCore?.canvasToThumbDataUrl ? this.scamCore.canvasToThumbDataUrl(firstCv) : '';
      const cleanName = String(this.docTitle || 'Bai_Viet_Tay').trim().replace(/[\\/:*?"<>|]/g, '_') || 'Bai_Viet_Tay';
      let pdfBlob = null;
      if (kind === 'pdf' && this.renderedCanvases.length && this.scamCore?.buildPdfBlobFromPageDataUrls) {
        const urls = this.renderedCanvases.map((c) => c.toDataURL('image/jpeg', 0.92));
        pdfBlob = await this.scamCore.buildPdfBlobFromPageDataUrls(urls, { fitA4: true });
      }
      // Lưu bản sao gọn cấu hình (bỏ canvas/buffer nặng không tuần tự hóa được)
      const safeCfg = { ...(this.ensureCfg() || {}) };
      delete safeCfg._cachedSigImg;
      if (safeCfg.sampleProfile) {
        safeCfg.sampleProfile = {
          mode: safeCfg.sampleProfile.mode,
          inkHex: safeCfg.sampleProfile.inkHex,
          slantDeg: safeCfg.sampleProfile.slantDeg,
          strokeThickness: safeCfg.sampleProfile.strokeThickness,
          scaleX: safeCfg.sampleProfile.scaleX,
          recommendedFontFamily: safeCfg.sampleProfile.recommendedFontFamily,
          recommendedPenStyle: safeCfg.sampleProfile.recommendedPenStyle,
          cleanInkPreviewUrl: safeCfg.sampleProfile.cleanInkPreviewUrl,
          cleanWhitePreviewUrl: safeCfg.sampleProfile.cleanWhitePreviewUrl,
          originalPreviewUrl: safeCfg.sampleProfile.originalPreviewUrl,
          signatureStampDataUrl: safeCfg.sampleProfile.signatureStampDataUrl,
          hasLabeledGlyphs: Boolean(safeCfg.sampleProfile.hasLabeledGlyphs),
          useGlyphMixing: Boolean(safeCfg.sampleProfile.useGlyphMixing),
          vectorGlyphs: safeCfg.sampleProfile.vectorGlyphs || null,
          morphoDNA: safeCfg.sampleProfile.morphoDNA || null,
          skeletonMap: safeCfg.sampleProfile.skeletonMap || null,
          altSkeletonMap: safeCfg.sampleProfile.altSkeletonMap || null,
          extractedGlyphCount: Number(safeCfg.sampleProfile.extractedGlyphCount) || 0,
        };
      }
      if (NS.docVault?.saveProject) {
        const rec = await NS.docVault.saveProject({
          id: kind === 'draft' ? this.currentProjectId : null,
          studioId: 'dangluoicheptay',
          kind,
          title: kind === 'pdf' ? `${cleanName}.pdf` : cleanName,
          subtitle: `${this.renderedCanvases.length || 1} trang viết tay · Font ${safeCfg.fontFamily || 'Patrick Hand'}`,
          pageCount: this.renderedCanvases.length || 1,
          thumbUrl,
          fileName: `${cleanName}.pdf`,
          pdfBlob,
          payload: {
            text: this.text,
            docTitle: this.docTitle,
            cfg: safeCfg,
          },
        });
        if (kind === 'draft') this.currentProjectId = rec?.id || this.currentProjectId;
      }
      // Đồng bộ sang Kho ĐăngScammer cũ để người dùng xem ở đâu cũng thấy!
      if (this.scamCore?.vault?.saveDocument && this.renderedCanvases.length) {
        try {
          const pages = this.renderedCanvases.map((cv, i) => {
            const u = cv.toDataURL('image/jpeg', 0.88);
            return { id: `dl_${Date.now()}_${i}`, origDataUrl: u, processedDataUrl: u, thumbUrl: this.scamCore.canvasToThumbDataUrl(cv) };
          });
          await this.scamCore.vault.saveDocument({
            name: `${cleanName} (Viết tay)`,
            pages,
            sourceType: 'handwriting',
          });
        } catch (_eSync) {}
      }
      this.isDirty = false;
      await this.refreshSavedProjects();
      this.toast(
        kind === 'pdf'
          ? `✅ Đã lưu tệp PDF "${cleanName}.pdf" (${this.renderedCanvases.length} trang) vào Kho Dự Án!`
          : `✅ Đã lưu dự án đang làm "${cleanName}" vào Kho! Bạn có thể mở lại làm tiếp bất cứ lúc nào.`,
        'success',
        3400
      );
      return true;
    }

    async loadSavedProject(rec) {
      if (!rec) return;
      await this.openStudio();
      if (rec.payload?.text !== undefined) {
        this.text = String(rec.payload.text || '');
        this.docTitle = String(rec.payload.docTitle || rec.title || this.docTitle);
        if (rec.payload.cfg) {
          this.cfg = { ...(this.eng?.DEFAULT_CONFIG || {}), ...rec.payload.cfg };
        }
        this.currentProjectId = rec.id || null;
        this.isDirty = false;
        this.renderWorkspace();
        this.toast(`📂 Đã mở lại dự án viết tay "${this.docTitle}"!`, 'success', 2800);
      } else if (rec.pdfBlob && NS.docVault?.triggerBlobDownload) {
        NS.docVault.triggerBlobDownload(rec.pdfBlob, rec.fileName || `${rec.title}.pdf`);
      }
    }

    async requestCloseStudio() {
      const modal = document.getElementById('modal-mod54-dangluoicheptay');
      if (!modal || modal.classList.contains('hidden') || modal.style.display === 'none') return;
      if (this.isDirty && NS.docVault?.confirmSaveBeforeExit) {
        const choice = await NS.docVault.confirmSaveBeforeExit({
          studioName: 'ĐăngLườiChépTay',
          itemSummary: `bài viết tay "${this.docTitle}" (${this.renderedCanvases.length || 1} trang)`,
          hasUnsaved: this.isDirty,
          allowSaveDraft: true,
          allowSavePdf: true,
          onSaveDraft: () => this.saveProjectToVault('draft'),
          onSavePdf: () => this.saveProjectToVault('pdf'),
        });
        if (choice === 'cancel') return;
      }
      try { this._busyAbortCtrl?.abort(); } catch (_eAb) {}
      this.closeStudio();
    }

    promptHandwritingOssUpgrade(featureName, libIds, onInstalled) {
      const hub = global.NoirOssHub || NS.ossHub;
      if (!hub?.promptFeatureUpgrade) return Promise.resolve({ status: 'no_hub' });
      return hub.promptFeatureUpgrade({
        featureId: `mod54_${(libIds || []).join('_')}`,
        featureName: featureName || 'Mô phỏng nét viết tay tự nhiên',
        libIds: Array.isArray(libIds) && libIds.length ? libIds : ['perfect_freehand', 'opentype_js', 'opencv_js'],
        headline: '✍️ Tải gói hỗ trợ để giả nét chữ viết tay thật & tách nền ảnh mẫu đẹp hơn?',
        benefit: 'Cài miễn phí về máy để mô phỏng lực nhấn bút bi/bút máy tự nhiên, nhận dạng font viết tay riêng và tách sạch nền vở ảnh chữ mẫu của bạn.',
        onInstalled: async (res) => {
          await this.eng?.ensureFreehandLoaded?.().catch(() => {});
          await this.eng?.ensureOpentypeLoaded?.().catch(() => {});
          if (typeof onInstalled === 'function') await onInstalled(res);
        },
      });
    }

    setBusyState(visible, msg = '', percent = null) {
      const bar = document.getElementById('m54-busy-bar');
      const txt = document.getElementById('m54-busy-msg');
      const pctEl = document.getElementById('m54-busy-pct');
      const fillEl = document.getElementById('m54-busy-fill');
      if (!bar) return;
      if (visible) {
        bar.classList.remove('hidden');
        if (txt) txt.textContent = msg || '⏳ Đang xử lý tệp của bạn...';
        const pct = percent === null ? null : Math.max(0, Math.min(100, Math.round(Number(percent) || 0)));
        if (pctEl) pctEl.textContent = pct === null ? '' : `${pct}%`;
        if (fillEl) fillEl.style.width = `${pct === null ? 25 : pct}%`;
      } else {
        bar.classList.add('hidden');
        if (pctEl) pctEl.textContent = '';
        if (fillEl) fillEl.style.width = '0%';
      }
    }

    async handleDocumentFileUpload(file) {
      if (!file || !this.eng?.extractDocumentTextFromFile) return null;
      try { this._busyAbortCtrl?.abort(); } catch (_eA) {}
      const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
      this._busyAbortCtrl = ctrl;
      this.setBusyState(true, `⏳ Đang đọc tệp "${file.name}"...`, 8);

      try {
        const res = await this.eng.extractDocumentTextFromFile(file, {
          signal: ctrl?.signal,
          timeoutMs: 12000,
          onProgress: (pct, message) => {
            if (!ctrl?.signal?.aborted) this.setBusyState(true, `⏳ ${message}`, pct);
          },
        });
        if (ctrl?.signal?.aborted) return null;
        this.text = res.text;
        this.docTitle = res.title || this.docTitle;
        this.loadedDocFileName = res.fileName || file.name || '';
        this.markDirty();
        this.renderWorkspace();
        this.toast(
          res.truncated
            ? `✅ Đã nạp "${res.fileName}" (chỉ lấy 150.000 ký tự đầu để máy chạy mượt)!`
            : `✅ Đã nạp tệp "${res.fileName}" vào ĐăngLườiChépTay!`,
          'success',
          3600
        );
        return res;
      } catch (err) {
        if (err?.message === 'USER_CANCELLED' || ctrl?.signal?.aborted) {
          this.toast('🛑 Đã hủy đọc tệp tài liệu.', 'info', 2200);
          return null;
        }
        this.toast(`❌ Lỗi đọc tệp: ${err?.message || err}`, 'error', 4600);
        return null;
      } finally {
        this._busyAbortCtrl = null;
        this.setBusyState(false);
      }
    }

    async handleCustomFontUpload(file) {
      if (!file || !this.eng?.customFontVault?.addFontFile) return null;
      const cfg = this.ensureCfg();
      try { this._busyAbortCtrl?.abort(); } catch (_eA) {}
      const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
      this._busyAbortCtrl = ctrl;
      this.setBusyState(true, `⏳ Đang kiểm tra & nạp font "${file.name}"...`, 35);
      try {
        const rec = await this.eng.customFontVault.addFontFile(file, { signal: ctrl?.signal });
        if (ctrl?.signal?.aborted) return null;
        this.setBusyState(true, `⏳ Đang cập nhật bản xem trước chữ viết tay...`, 82);
        this.customFonts = await this.eng.customFontVault.listFonts();
        cfg.fontFamily = rec.family;
        this.loadedFontFileName = file.name || rec.fileName || '';
        this.renderWorkspace();
        if (global.document?.fonts?.ready) {
          global.document.fonts.ready.then(() => this.refreshPreviewNow()).catch(() => {});
        }
        this.toast(
          `✅ Đã nạp & áp dụng ngay font riêng "${file.name}"${rec.fontMetrics?.glyphCount ? ` (${rec.fontMetrics.glyphCount} glyphs)` : ''}!`,
          'success',
          3600
        );
        return rec;
      } catch (err) {
        if (err?.message === 'USER_CANCELLED' || ctrl?.signal?.aborted) {
          this.toast('🛑 Đã hủy nạp font riêng.', 'info', 2200);
          return null;
        }
        this.toast(`❌ Không nạp được font (.TTF/.OTF/.WOFF/.WOFF2): ${err?.message || err}`, 'error', 4600);
        return null;
      } finally {
        this._busyAbortCtrl = null;
        this.setBusyState(false);
      }
    }

    async handleSampleImageUpload(fileOrInput, modeOverride = null) {
      if (!fileOrInput || !this.eng?.analyzeHandwritingSampleImage) return null;
      const cfg = this.ensureCfg();
      const useMode = modeOverride || this.sampleMode || 'style_transfer';
      try { this._busyAbortCtrl?.abort(); } catch (_eA) {}
      const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
      this._busyAbortCtrl = ctrl;
      this.setBusyState(true, '⏳ Đang thu gọn & tách nền ảnh mẫu chữ viết tay...', 10);

      try {
        const profile = await this.eng.analyzeHandwritingSampleImage(fileOrInput, {
          mode: useMode,
          langCode: cfg.handwritingLang || 'vi',
          signal: ctrl?.signal,
          timeoutMs: 12000,
          onProgress: (pct, message) => {
            if (!ctrl?.signal?.aborted) this.setBusyState(true, `⏳ ${message}`, pct);
          },
        });
        if (ctrl?.signal?.aborted) return null;

        // v221: Nạp ảnh mẫu mới -> Băm SHA-256 khóa phiên & XÓA TRẮNG hoàn toàn skeletonMap / morphoDNA cũ!
        let sampleSha256 = `photo_${Date.now()}_${fileOrInput?.size || 0}`;
        try {
          if (typeof fileOrInput?.arrayBuffer === 'function' && global.crypto?.subtle?.digest) {
            const ab = await fileOrInput.arrayBuffer();
            const hashBuf = await global.crypto.subtle.digest('SHA-256', ab);
            sampleSha256 = Array.from(new Uint8Array(hashBuf)).map((b) => b.toString(16).padStart(2, '0')).join('');
          }
        } catch (_eH) {}

        const paraLib = global.NoirHandwritingParametricGlyphs || NS.handwritingParametricGlyphs || null;
        const physMod = global.NoirHandwritingPhysics || NS.handwritingPhysics || null;
        let freshEmpiricalDNA = profile.morphoDNA || {};
        if (useMode === 'style_transfer' && physMod?.extractPhotoMorphoDNAAndLines && profile.cleanWhitePreviewUrl) {
          try {
            const deepStats = await physMod.extractPhotoMorphoDNAAndLines(profile.cleanWhitePreviewUrl);
            if (deepStats?.empiricalDNA) {
              freshEmpiricalDNA = deepStats.empiricalDNA;
              profile.slantDeg = deepStats.slantDegEst;
            }
          } catch (_eDeep) {}
        }
        const compiledDNA = paraLib?.fuseEmpiricalAndAiMorphoDNA
          ? paraLib.fuseEmpiricalAndAiMorphoDNA(freshEmpiricalDNA, {
              slantDeg: profile.slantDeg,
              bowlAspectRatio: profile.scaleX || freshEmpiricalDNA.bowlAspectRatio,
            })
          : freshEmpiricalDNA;

        this.loadedSampleFileName = String(fileOrInput?.name || 'Mau_Chu_Viet_Tay');
        cfg.sampleProfile = {
          ...profile,
          sourceImageSha256: sampleSha256,
          morphoDNA: compiledDNA,
          skeletonMap: profile.skeletonMap || {},
          altSkeletonMap: profile.altSkeletonMap || {},
        };
        cfg.morphoDNA = compiledDNA;
        cfg.slantDeg = compiledDNA.slantDeg ?? profile.slantDeg ?? cfg.slantDeg;
        cfg.cursiveConnectionProb = compiledDNA.cursiveConnectionProb ?? cfg.cursiveConnectionProb;
        cfg.useSampleProfile = true;
        this.sampleProfile = cfg.sampleProfile;
        this.markDirty();

        // Chỉ tự chuyển fontFamily sang .TTF tự tổng hợp khi đủ >= 65 ký tự (từ Bảng Mẫu 72 Chữ Việt)
        // để tránh ô vuông thiếu dấu tiếng Việt; với trang vở tự do (~30-55 chữ), giữ font Việt đầy đủ kết hợp ghép sprite chữ thật (0 ô vuông!).
        if (profile.synthesizedTtf?.buffer && useMode === 'guided_sheet_to_ttf' && profile.extractedGlyphCount >= 65 && this.eng?.customFontVault?.addFontFile) {
          try {
            const ttfFile = new File([profile.synthesizedTtf.blob], `${profile.synthesizedTtf.familyName || 'ChuVietTay'}.ttf`, { type: 'font/ttf' });
            const savedFont = await this.eng.customFontVault.addFontFile(ttfFile, { signal: ctrl?.signal });
            if (savedFont?.family) {
              this.customFonts = await this.eng.customFontVault.listFonts();
              cfg.fontFamily = savedFont.family;
            }
          } catch (_eRegTtf) {}
        }

        if (useMode === 'signature_stamp' && profile.signatureStampDataUrl) {
          cfg.applySignatureStamp = true;
          const sigImg = new Image();
          sigImg.onload = () => {
            cfg._cachedSigImg = sigImg;
            this.refreshPreviewNow();
          };
          sigImg.src = profile.signatureStampDataUrl;
        } else {
          if (profile.inkHex) cfg.inkColor = profile.inkHex;
          if (profile.strokeThickness) cfg.penThickness = Math.max(0.7, Math.min(2.0, profile.strokeThickness));
          if (profile.recommendedPenStyle) cfg.penStyle = profile.recommendedPenStyle;
          if (profile.recommendedFontFamily && !String(cfg.fontFamily || '').startsWith('DangLuoiCustom_')) {
            cfg.fontFamily = profile.recommendedFontFamily;
          }
          if (profile.recommendedLineSpacing) cfg.lineSpacing = profile.recommendedLineSpacing;
        }
        this.renderWorkspace();
        this.toast(
          profile.synthesizedTtf
            ? `✅ ĐăngScammer đã xóa ô ly & tạo Font .TTF chữ viết tay thật (${profile.extractedGlyphCount} ký tự · ${profile.elapsedMs}ms)!`
            : profile.extractedGlyphCount > 0
              ? `✅ Đã xóa sạch ô ly & tách ${profile.extractedGlyphCount} nét chữ viết tay thật của bạn (${profile.elapsedMs}ms)!`
              : useMode === 'signature_stamp'
                ? `✅ Đã tách nền chữ ký riêng (${profile.elapsedMs}ms) & gắn sẵn vào cuối trang!`
                : `✅ ĐăngScammer đã xóa ô ly & học phong cách chữ viết tay (${profile.processedWidth}×${profile.processedHeight}px · Nghiêng ${profile.slantDeg}° · Tỷ lệ ngang ${profile.scaleX || 1}x)!`,
          'success',
          4600
        );
        return profile;
      } catch (err) {
        if (err?.message === 'USER_CANCELLED' || ctrl?.signal?.aborted) {
          this.toast('🛑 Đã hủy phân tích ảnh mẫu.', 'info', 2200);
          return null;
        }
        this.toast(`❌ Lỗi phân tích ảnh mẫu: ${err?.message || err}`, 'error', 4600);
        return null;
      } finally {
        this._busyAbortCtrl = null;
        this.setBusyState(false);
      }
    }

    isMobileFluidLayout() {
      if (this.layoutPref === 'mobile') return true;
      if (this.layoutPref === 'pc') return false;
      return typeof window !== 'undefined' && window.innerWidth < 1024;
    }

    get eng() {
      return global.NoirDangLuoiEngine || NS.dangLuoiEngine;
    }

    get scamCore() {
      return global.NoirDangScammerCore || NS.dangScammerCore;
    }

    toast(msg, tone = 'info', ms = 3000) {
      if (NS.utils?.showToast) NS.utils.showToast(msg, tone, ms);
    }

    downloadBlob(blob, fileName) {
      const u = URL.createObjectURL(blob);
      this.objectUrls.push(u);
      const a = document.createElement('a');
      a.href = u;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      a.remove();
    }

    ensureCfg() {
      if (!this.cfg && this.eng?.DEFAULT_CONFIG) {
        this.cfg = { ...this.eng.DEFAULT_CONFIG };
      }
      return this.cfg;
    }

    async openStudio() {
      this.ensureCfg();
      this.eng?.ensureBuiltinHandwritingFontsLoaded?.();
      this.eng?.ensureFreehandLoaded?.().catch(() => {});
      this.eng?.ensureOpentypeLoaded?.().catch(() => {});
      if (this.eng?.customFontVault) {
        this.customFonts = await this.eng.customFontVault.listFonts().catch(() => []);
      }
      await this.refreshSavedProjects();

      let modal = document.getElementById('modal-mod54-dangluoicheptay');
      if (!modal) {
        modal = document.createElement('div');
        modal.id = 'modal-mod54-dangluoicheptay';
        modal.className = 'fixed inset-0 z-[2147483100] bg-zinc-950/95 backdrop-blur-lg flex items-center justify-center p-0 sm:p-3 overflow-hidden text-zinc-100';
        modal.style.cssText = 'position:fixed;inset:0;width:100%;max-width:100vw;height:100dvh;align-items:center;justify-content:center;font-family:"Be Vietnam Pro","Noto Sans SC","Noto Sans TC","Noto Sans JP","Noto Sans KR",system-ui,sans-serif;';
        modal.setAttribute('role', 'dialog');
        modal.setAttribute('aria-modal', 'true');
        modal.setAttribute('data-at-id', 'mod54-dangluoicheptay-studio');
        modal.innerHTML = `
          <div class="w-full max-w-[1420px] h-[100dvh] sm:h-[94dvh] mx-auto rounded-none sm:rounded-2xl border-0 sm:border border-amber-400/50 bg-zinc-950 shadow-2xl flex flex-col overflow-hidden">
            <!-- Header thoáng gọn chuẩn Mobile + Desktop (không nhét quá nhiều nút gây méo nhỏ) -->
            <div class="relative z-20 px-3 sm:px-5 py-2.5 border-b border-zinc-800 bg-gradient-to-r from-amber-950/85 via-zinc-900 to-indigo-950/85 flex items-center justify-between gap-2 shrink-0">
              <div class="flex items-center gap-2 min-w-0 flex-1">
                <span class="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-gradient-to-br from-amber-500 to-rose-600 border border-amber-300/70 flex items-center justify-center text-base sm:text-lg shrink-0 shadow">✍️</span>
                <div class="min-w-0">
                  <div class="flex items-center gap-2">
                    <h2 class="text-sm sm:text-base font-bold text-amber-200 truncate">ĐăngLườiChépTay</h2>
                    <span class="hidden md:inline-block px-2 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/50 text-emerald-200 text-[10px] font-bold whitespace-nowrap">100% Trên Máy · Font Riêng &amp; Giả Lập Scan Thật</span>
                  </div>
                  <div class="text-[10.5px] text-zinc-400 truncate hidden lg:block">Biến văn bản đánh máy &amp; bảng biểu thành trang viết tay chân thực (Ô ly, Kẻ ngang, Bóng gáy, Ánh sáng &amp; PDF)</div>
                </div>
              </div>
              <div class="flex items-center gap-1.5 shrink-0">
                <button type="button" id="btn-mod54-top-save-vault" data-at-id="mod54-save-vault-top" class="px-3 py-1.5 min-h-[36px] rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-zinc-950 text-xs font-bold cursor-pointer whitespace-nowrap shadow-lg ring-2 ring-amber-300/60">💾 Lưu Kho</button>
                <button type="button" id="btn-mod54-layout-toggle" title="Chuyển bố cục Mobile vuốt gọn / PC 2 cột" class="px-2.5 py-1.5 min-h-[36px] rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-zinc-200 text-xs font-bold cursor-pointer whitespace-nowrap">📱 Gọn</button>
                <button type="button" id="btn-mod54-top-export-pdf" data-at-id="mod54-export-pdf" class="px-3 py-1.5 min-h-[36px] rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer whitespace-nowrap shadow">⬇️ PDF</button>
                <button type="button" id="btn-mod54-close-studio" data-at-id="mod54-studio-close" data-at-expect="closes:#modal-mod54-dangluoicheptay" aria-label="Đóng ĐăngLườiChépTay" class="px-3 py-1.5 min-h-[36px] rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold cursor-pointer shrink-0 whitespace-nowrap">✕ Đóng</button>
              </div>
            </div>

            <!-- Dải công cụ thao tác nhanh tự xuống dòng gọn trong khung -->
            <div class="relative z-20 px-3 py-2 bg-zinc-900/90 border-b border-zinc-800/80 flex items-center gap-1.5 flex-wrap shrink-0">
              <button type="button" id="btn-mod54-reroll-seed" class="shrink-0 whitespace-nowrap px-3 py-1.5 min-h-[34px] rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-100 text-xs font-bold cursor-pointer">🎲 Đổi nét tự nhiên</button>
              <button type="button" id="btn-mod54-quick-tab1" class="shrink-0 whitespace-nowrap px-3 py-1.5 min-h-[34px] rounded-xl bg-sky-950/80 hover:bg-sky-700 border border-sky-500/40 text-sky-200 text-xs font-bold cursor-pointer">📖 Lấy chương Tab 1</button>
              <button type="button" id="btn-mod54-quick-jpg" class="shrink-0 whitespace-nowrap px-3 py-1.5 min-h-[34px] rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-xs font-bold cursor-pointer">🖼️ Tải JPG</button>
              <button type="button" id="btn-mod54-quick-zip" class="shrink-0 whitespace-nowrap px-3 py-1.5 min-h-[34px] rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-xs font-bold cursor-pointer">📦 Tải ZIP</button>
              <button type="button" id="btn-mod54-quick-vault" class="shrink-0 whitespace-nowrap px-3 py-1.5 min-h-[34px] rounded-xl bg-amber-950/80 hover:bg-amber-700 border border-amber-500/40 text-amber-200 text-xs font-bold cursor-pointer">💾 Lưu Kho Scan</button>
            </div>

            <!-- Thanh tiến độ % thật + nút Hủy dùng chung cho mọi luồng tải tệp (.DOCX/.PDF/Ảnh mẫu/Font) -->
            <div id="m54-busy-bar" data-at-id="mod54-busy-progress-bar" class="hidden relative z-20 px-3 sm:px-5 py-2 bg-zinc-900 border-b border-amber-400/50 shrink-0 space-y-1.5">
              <div class="flex items-center justify-between gap-2 text-xs">
                <span id="m54-busy-msg" class="font-bold text-amber-200 truncate flex-1">⏳ Đang xử lý tệp...</span>
                <span id="m54-busy-pct" class="font-mono font-bold text-emerald-300 shrink-0">0%</span>
                <button type="button" id="btn-m54-cancel-busy" data-at-id="mod54-cancel-busy" class="px-2.5 py-1 min-h-[30px] rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-bold cursor-pointer shrink-0">✕ Hủy</button>
              </div>
              <div class="w-full h-1.5 rounded-full bg-zinc-800 overflow-hidden">
                <div id="m54-busy-fill" class="h-full bg-gradient-to-r from-amber-400 to-emerald-400 transition-all duration-150" style="width:0%"></div>
              </div>
            </div>

            <!-- Thân cuộn dọc mượt tự do (Mobile: 2 Tab chuyển đổi thoáng rộng · PC: 2 Cột) -->
            <div id="mod54-studio-body" class="flex-1 min-h-0 overflow-y-auto p-3 sm:p-4 bg-zinc-950" style="-webkit-overflow-scrolling:touch;"></div>
          </div>
        `;
        document.body.appendChild(modal);

        const close = () => this.requestCloseStudio();
        modal.querySelector('#btn-mod54-close-studio')?.addEventListener('click', close);
        modal.querySelector('#btn-mod54-top-save-vault')?.addEventListener('click', async () => {
          await this.saveProjectToVault('draft');
          this.renderWorkspace();
        });
        modal.querySelector('#btn-m54-cancel-busy')?.addEventListener('click', () => {
          try { this._busyAbortCtrl?.abort(); } catch (_eC) {}
        });
        modal.querySelector('#btn-mod54-layout-toggle')?.addEventListener('click', () => {
          const curMobile = this.isMobileFluidLayout();
          this.layoutPref = curMobile ? 'pc' : 'mobile';
          this.renderWorkspace();
        });
        modal.querySelector('#btn-mod54-reroll-seed')?.addEventListener('click', () => {
          this.cfg.seed = Math.floor(Math.random() * 9999999) + 1;
          this.refreshPreviewNow();
          this.toast('🎲 Đã tạo lại độ tự nhiên nét viết & ánh sáng mới!', 'info', 2000);
        });
        modal.querySelector('#btn-mod54-quick-tab1')?.addEventListener('click', () => {
          this.pullChapterFromTab1();
        });
        modal.querySelector('#btn-mod54-quick-jpg')?.addEventListener('click', () => {
          document.getElementById('btn-m54-exp-jpg')?.click();
        });
        modal.querySelector('#btn-mod54-quick-zip')?.addEventListener('click', () => {
          document.getElementById('btn-m54-exp-zip')?.click();
        });
        modal.querySelector('#btn-mod54-quick-vault')?.addEventListener('click', () => {
          document.getElementById('btn-m54-save-scam')?.click();
        });
        modal.querySelector('#btn-mod54-top-export-pdf')?.addEventListener('click', () => this.exportMultiPagePdf());
        document.addEventListener('keydown', (ev) => {
          if (ev.key === 'Escape' && !modal.classList.contains('hidden') && modal.style.display !== 'none') {
            close();
          }
        });
      }

      modal.classList.remove('hidden');
      modal.style.display = 'flex';
      try { NS.sessionVault?.setActiveModal?.('dangluoicheptay', null); } catch (_eSvOpen) {}
      this.renderWorkspace();

      // Tự vẽ lại khi Google Fonts viết tay tải xong
      if (global.document?.fonts?.ready) {
        global.document.fonts.ready.then(() => {
          if (!modal.classList.contains('hidden')) this.refreshPreviewNow();
        });
      }
    }

    _releaseCanvasBitmap(cv) {
      if (!cv) return;
      try {
        const ctx = cv.getContext?.('2d');
        if (ctx && cv.width > 0 && cv.height > 0) ctx.clearRect(0, 0, cv.width, cv.height);
        cv.width = 1;
        cv.height = 1;
        cv.width = 0;
        cv.height = 0;
        cv.remove?.();
      } catch (_e) {}
    }

    _releaseAllRenderedCanvases() {
      if (Array.isArray(this.renderedCanvases)) {
        for (let i = 0; i < this.renderedCanvases.length; i += 1) {
          this._releaseCanvasBitmap(this.renderedCanvases[i]);
          this.renderedCanvases[i] = null;
        }
        this.renderedCanvases = [];
      }
      this._cachedPageDataUrls = [];
      this._cachedThumbDataUrls = [];
      try { NS.ramGovernor?.releaseBucket?.('mod54_canvas'); } catch (_e) {}
    }

    closeStudio() {
      try { this._previewPanzoom?.destroy?.(); } catch (_ePz) {}
      this._previewPanzoom = null;
      // v216 QA Gate #7: Giải phóng 100% <canvas> A4 & GPU backing store ngay khi đóng modal!
      this._releaseAllRenderedCanvases();
      const stage = document.getElementById('mod54-preview-img-host');
      if (stage) stage.innerHTML = '';
      const strip = document.getElementById('mod54-preview-thumbs');
      if (strip) strip.innerHTML = '';
      const modal = document.getElementById('modal-mod54-dangluoicheptay');
      if (modal) {
        modal.classList.add('hidden');
        modal.style.display = 'none';
      }
      try { NS.sessionVault?.clearActiveModal?.('dangluoicheptay'); } catch (_eSvClose) {}
    }

    schedulePreviewRender() {
      clearTimeout(this.renderDebounce);
      this.renderDebounce = setTimeout(() => this.refreshPreviewNow(), 220);
    }

    refreshPreviewNow() {
      if (!this.eng) return;
      // Giải phóng toàn bộ canvas cũ trước khi vẽ đợt mới (chống cộng dồn 30MB/trang trong RAM!)
      this._releaseAllRenderedCanvases();
      const allCanvases = this.eng.renderDocumentPages(this.text, this.cfg) || [];
      this._totalRenderedPages = allCanvases.length;
      if (this.activePageIdx >= allCanvases.length) {
        this.activePageIdx = Math.max(0, allCanvases.length - 1);
      }
      // Chụp sẵn JPEG nhẹ cho mọi trang & thumbnail 1 lần duy nhất rồi GIẢI PHÓNG ngay các canvas ngoài cửa sổ trượt 3 trang!
      this._cachedPageDataUrls = new Array(allCanvases.length);
      this._cachedThumbDataUrls = new Array(allCanvases.length);
      this.renderedCanvases = new Array(allCanvases.length).fill(null);
      for (let i = 0; i < allCanvases.length; i += 1) {
        const cv = allCanvases[i];
        try {
          this._cachedPageDataUrls[i] = cv.toDataURL('image/jpeg', 0.88);
          this._cachedThumbDataUrls[i] = cv.toDataURL('image/jpeg', 0.42);
        } catch (_eUrl) {
          this._cachedPageDataUrls[i] = '';
          this._cachedThumbDataUrls[i] = '';
        }
        // Chỉ giữ sống tối đa 3 canvas quanh trang đang xem ([active-1, active, active+1])
        if (Math.abs(i - this.activePageIdx) <= 1) {
          this.renderedCanvases[i] = cv;
          try { NS.ramGovernor?.forceAcquire?.(`mod54_cv_${i}`, 'mod54_canvas', (cv.width || 1) * (cv.height || 1) * 4); } catch (_e) {}
        } else {
          this._releaseCanvasBitmap(cv);
        }
      }
      this.paintPreviewStage();
    }

    paintPreviewStage() {
      const stage = document.getElementById('mod54-preview-img-host');
      const info = document.getElementById('mod54-preview-page-info');
      const strip = document.getElementById('mod54-preview-thumbs');
      const totalPages = (this._cachedPageDataUrls && this._cachedPageDataUrls.length) || this.renderedCanvases.length || 0;
      if (!stage || !totalPages) return;
      const tr = (s) => (typeof NS.i18n?.translateText === 'function' ? NS.i18n.translateText(String(s || '')) : String(s || ''));
      const pageUrl = this._cachedPageDataUrls?.[this.activePageIdx] || this.renderedCanvases[this.activePageIdx]?.toDataURL?.('image/jpeg', 0.88) || '';
      if (info) info.textContent = tr(`Trang ${this.activePageIdx + 1} / ${totalPages}`);
      const widthPct = Math.max(55, Math.min(160, Number(this.previewZoom) || 100));
      try { this._previewPanzoom?.destroy?.(); } catch (_ePz) {}
      this._previewPanzoom = null;
      stage.innerHTML = `<img id="mod54-preview-page-img" src="${pageUrl}" alt="${escHtml(tr(`Trang viết tay ${this.activePageIdx + 1}`))}" class="rounded-lg shadow-2xl border border-zinc-700 bg-white block mx-auto cursor-grab touch-none" style="width:${widthPct}%;max-width:none;height:auto;" />`;
      const imgEl = stage.querySelector('#mod54-preview-page-img');
      if (imgEl && NS.ossEnhancements?.attachPanzoom) {
        this._previewPanzoom = NS.ossEnhancements.attachPanzoom(imgEl, {
          wheelContainer: stage,
          minScale: 0.6,
          maxScale: 3.5,
          onScaleChange: (sc) => {
            const zl = document.getElementById('mod54-zoom-lbl');
            if (zl) zl.textContent = `${Math.round((sc || 1) * widthPct)}%`;
          },
        });
      }

      if (strip) {
        strip.innerHTML = Array.from({ length: totalPages }, (_, i) => `
            <button type="button" data-m54-pg="${i}" class="relative shrink-0 w-14 h-20 rounded-lg overflow-hidden border-2 cursor-pointer transition ${
              i === this.activePageIdx ? 'border-amber-400 shadow-lg scale-105' : 'border-zinc-700 opacity-75 hover:opacity-100'
            }">
              <img src="${this._cachedThumbDataUrls?.[i] || ''}" alt="" class="w-full h-full object-cover" />
              <span class="absolute bottom-0.5 right-0.5 px-1 rounded bg-black/80 text-[9.5px] font-bold text-white">${i + 1}</span>
            </button>
          `).join('');
        strip.querySelectorAll('[data-m54-pg]').forEach((b) => {
          b.addEventListener('click', () => {
            this.activePageIdx = Number(b.getAttribute('data-m54-pg')) || 0;
            this.paintPreviewStage();
          });
        });
      }
    }

    async exportMultiPagePdf(dpi = 150) {
      const tr = (s) => (typeof NS.i18n?.translateText === 'function' ? NS.i18n.translateText(String(s || '')) : String(s || ''));
      const cleanName = String(this.docTitle || 'DangLuoiChepTay').trim().replace(/[\\/:*?"<>|]/g, '_') || 'DangLuoiChepTay';
      if (dpi === 300 && this.eng?.exportHandwritingPdfSequential) {
        this.toast(tr('🖨️ Đang xuất PDF nét cao từng trang cho mượt máy...'), 'info', 2800);
        try {
          const blob = await this.eng.exportHandwritingPdfSequential(this.text, this.ensureCfg(), {
            dpi: 300,
            onProgress: (_p, msg) => this.toast(msg, 'info', 1200),
          });
          this.downloadBlob(blob, `${cleanName}_300DPI.pdf`);
          this.toast(tr(`✅ Đã xuất xong ${cleanName}_300DPI.pdf!`), 'success', 3600);
          return;
        } catch (errSeq) {
          this.toast(`⚠️ Fallback PDF 150 DPI: ${errSeq?.message || errSeq}`, 'warning', 3200);
        }
      }
      if (!this.renderedCanvases.length) this.refreshPreviewNow();
      if (!this.renderedCanvases.length) return;
      const urls = this.renderedCanvases.map((c) => c.toDataURL('image/jpeg', 0.92));
      if (!this.scamCore?.buildPdfBlobFromPageDataUrls) {
        return this.toast(tr('⚠️ Đang nạp bộ xuất PDF — vui lòng thử lại.'), 'warning');
      }
      this.toast(tr(`⏳ Đang đóng gói ${urls.length} trang viết tay thành PDF A4...`), 'info', 2500);
      const blob = await this.scamCore.buildPdfBlobFromPageDataUrls(urls, { fitA4: true });
      this.downloadBlob(blob, `${cleanName}.pdf`);
      this.toast(tr(`✅ Đã xuất xong ${cleanName}.pdf (${urls.length} trang viết tay)!`), 'success', 3400);
    }

    renderClusterCard(id, title, subtitle, accentClass, innerHtml) {
      const isOpen = this.openClusters.has(id);
      return `
        <div class="rounded-2xl border ${accentClass} overflow-hidden" data-m54-cluster="${id}">
          <button type="button" data-m54-toggle="${id}" class="w-full px-3.5 py-2.5 flex items-center justify-between gap-2 text-left hover:bg-white/5 transition cursor-pointer">
            <div class="min-w-0">
              <div class="text-xs sm:text-[13px] font-bold text-zinc-100">${escHtml(title)}</div>
              <div class="text-[10.5px] text-zinc-400 truncate">${escHtml(subtitle)}</div>
            </div>
            <span class="px-2 py-0.5 rounded-lg bg-zinc-900 border border-zinc-700 text-[10.5px] font-bold text-zinc-200 shrink-0">${isOpen ? '▲ Thu gọn' : '▼ Mở'}</span>
          </button>
          <div class="${isOpen ? '' : 'hidden'} px-3.5 pb-3.5 pt-1 space-y-3 text-xs border-t border-zinc-800/70">
            ${innerHtml}
          </div>
        </div>
      `;
    }

    // ------------------------------------------------------------------------
    // FLOATING MODAL 1A: QUY TRÌNH NỔI 4 BƯỚC — MẪU GIẤY A4 105 Ô ARUCO CYAN
    // ------------------------------------------------------------------------
    openFloating105CellModal() {
      const phys = global.NoirHandwritingPhysics || NS.handwritingPhysics;
      if (!phys) return this.toast('⚠️ Tính năng tách tờ mẫu 105 ô chưa sẵn sàng, hãy tải lại trang!', 'warning');
      const cfg = this.ensureCfg();
      const existing = document.getElementById('m54-105cell-modal');
      if (existing) existing.remove();

      const modal = document.createElement('div');
      modal.id = 'm54-105cell-modal';
      modal.setAttribute('role', 'dialog');
      modal.setAttribute('aria-modal', 'true');
      modal.className = 'fixed inset-0 z-[2147483140] bg-black/85 backdrop-blur-sm flex items-center justify-center p-2.5 sm:p-5';
      document.body.appendChild(modal);

      let modalStep = 1; // 1: Tải/Chụp, 2: Review/ManualCorners/Test, 3: Compile+Save
      let sheetDataUrl = '';
      let manualCorners = null;
      let slicedResult = null;
      let compiledProfile = null;
      let testSampleWord = 'Xin chào ĐăngLườiChépTay!';
      let activeCellIdx = -1;

      const renderCellEditorSubModal = (cellObj) => {
        if (!cellObj) return;
        document.getElementById('m54-cell-edit-modal')?.remove();
        const sub = document.createElement('div');
        sub.id = 'm54-cell-edit-modal';
        sub.setAttribute('role', 'dialog');
        sub.setAttribute('aria-modal', 'true');
        sub.className = 'fixed inset-0 z-[2147483160] bg-black/85 flex items-center justify-center p-3';
        const W = 220, H = 220;
        sub.innerHTML = `
          <div class="w-full max-w-sm rounded-2xl border border-amber-400/50 bg-zinc-900 text-zinc-100 shadow-2xl overflow-hidden flex flex-col">
            <div class="px-4 py-2.5 bg-zinc-950 border-b border-zinc-800 flex items-center justify-between gap-2">
              <span class="font-bold text-xs text-amber-300">✍️ Sửa / Vẽ bù Ô #${cellObj.index + 1}: "${escHtml(cellObj.displayLabel)}"</span>
              <button type="button" id="m54-ce-close" data-at-id="m54-ce-close" class="px-2.5 py-1 min-h-[34px] rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold cursor-pointer">✕ Đóng</button>
            </div>
            <div class="p-4 space-y-3 text-center text-xs">
              <div class="mx-auto rounded-xl border-2 border-cyan-500/50 bg-white overflow-hidden touch-none select-none relative" style="width:${W}px;height:${H}px;">
                <canvas id="m54-ce-cv" width="${W}" height="${H}" class="w-full h-full cursor-crosshair"></canvas>
              </div>
              <div class="flex flex-wrap justify-center gap-2">
                <button type="button" id="m54-ce-mode-draw" class="px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-bold cursor-pointer">✏️ Bút vẽ bù</button>
                <button type="button" id="m54-ce-mode-erase" class="px-3 py-1.5 rounded-lg bg-amber-600 text-white font-bold cursor-pointer">🧽 Cục tẩy bụi / ngón tay</button>
                <button type="button" id="m54-ce-clear" class="px-3 py-1.5 rounded-lg bg-zinc-800 text-zinc-200 font-bold cursor-pointer">🗑️ Xóa trắng</button>
              </div>
            </div>
            <div class="px-4 py-2.5 bg-zinc-950 border-t border-zinc-800 flex justify-end gap-2">
              <button type="button" id="m54-ce-save" data-at-id="m54-ce-save" class="px-4 py-2 min-h-[38px] rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer">✅ Lưu ô này</button>
            </div>
          </div>
        `;
        document.body.appendChild(sub);
        const cv = sub.querySelector('#m54-ce-cv');
        const cctx = cv.getContext('2d', { willReadFrequently: true });
        if (cellObj.cleanCanvas) cctx.drawImage(cellObj.cleanCanvas, 0, 0, W, H);
        let mode = 'draw';
        let drawing = false;
        sub.querySelector('#m54-ce-mode-draw')?.addEventListener('click', () => { mode = 'draw'; });
        sub.querySelector('#m54-ce-mode-erase')?.addEventListener('click', () => { mode = 'erase'; });
        sub.querySelector('#m54-ce-clear')?.addEventListener('click', () => { cctx.clearRect(0, 0, W, H); });
        sub.querySelector('#m54-ce-close')?.addEventListener('click', () => sub.remove());

        const getXY = (ev) => {
          const r = cv.getBoundingClientRect();
          return { x: ((ev.clientX - r.left) / r.width) * W, y: ((ev.clientY - r.top) / r.height) * H };
        };
        cv.addEventListener('pointerdown', (ev) => { drawing = true; cv.setPointerCapture?.(ev.pointerId); const p = getXY(ev); cctx.beginPath(); cctx.moveTo(p.x, p.y); });
        cv.addEventListener('pointermove', (ev) => {
          if (!drawing) return;
          const p = getXY(ev);
          cctx.lineCap = 'round';
          if (mode === 'erase') {
            cctx.globalCompositeOperation = 'destination-out';
            cctx.lineWidth = 18;
          } else {
            cctx.globalCompositeOperation = 'source-over';
            cctx.strokeStyle = '#0f172a';
            cctx.lineWidth = 5;
          }
          cctx.lineTo(p.x, p.y);
          cctx.stroke();
          cctx.beginPath();
          cctx.moveTo(p.x, p.y);
        });
        const stop = () => { drawing = false; cctx.globalCompositeOperation = 'source-over'; };
        cv.addEventListener('pointerup', stop);
        cv.addEventListener('pointercancel', stop);

        sub.querySelector('#m54-ce-save')?.addEventListener('click', () => {
          const tiny = document.createElement('canvas');
          tiny.width = 72; tiny.height = 92;
          tiny.getContext('2d').drawImage(cv, 0, 0, 72, 92);
          cellObj.cleanCanvas = tiny;
          cellObj.dataUrl = tiny.toDataURL('image/png');
          cellObj.hasInk = true;
          sub.remove();
          renderModal();
        });
      };

      const renderModal = () => {
        const filled = slicedResult?.filledCount || 0;
        modal.innerHTML = `
          <div class="w-full max-w-3xl max-h-[92dvh] rounded-2xl border border-amber-400/50 bg-zinc-900 text-zinc-100 shadow-2xl flex flex-col overflow-hidden">
            <div class="px-4 py-3 bg-zinc-950 border-b border-zinc-800 flex items-center justify-between gap-2 shrink-0">
              <div class="font-bold text-sm text-amber-300">📋 In Tờ Mẫu Giấy A4 105 Ô (Lấy Nét Chữ Thật)</div>
              <button type="button" id="m54-105-close" data-at-id="m54-105-close" class="px-3 py-1.5 min-h-[38px] rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold cursor-pointer shrink-0">✕ Đóng</button>
            </div>
            <div class="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 space-y-3 text-xs">
              <!-- THANH BƯỚC NỔI 1 -> 2 -> 3 -->
              <div class="grid grid-cols-3 gap-2">
                <button type="button" data-ms="1" class="m54-105-tab py-2 rounded-xl border font-bold cursor-pointer ${modalStep === 1 ? 'border-amber-400 bg-amber-500/20 text-amber-200' : 'border-zinc-800 bg-zinc-950 text-zinc-400'}">1. Tải A4 &amp; Chụp</button>
                <button type="button" data-ms="2" class="m54-105-tab py-2 rounded-xl border font-bold cursor-pointer ${modalStep === 2 ? 'border-cyan-400 bg-cyan-500/20 text-cyan-200' : 'border-zinc-800 bg-zinc-950 text-zinc-400'}">2. Kiểm tra 105 Ô (${filled})</button>
                <button type="button" data-ms="3" class="m54-105-tab py-2 rounded-xl border font-bold cursor-pointer ${modalStep === 3 ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200' : 'border-zinc-800 bg-zinc-950 text-zinc-400'}">3. Tạo kiểu chữ &amp; Lưu</button>
              </div>

              ${modalStep === 1 ? `
                <div class="p-3.5 rounded-xl border border-amber-500/35 bg-zinc-950 space-y-3">
                  <div class="font-bold text-amber-300">Bước 1 · Tải tờ mẫu giấy A4 105 ô để in ra, viết chữ vào rồi chụp ảnh tải lên</div>
                  <p class="text-[11px] text-zinc-300 leading-relaxed">Máy sẽ dựa vào 4 ô vuông đen ở 4 góc trang để tự căn thẳng tờ giấy và tách sạch nét chữ của bạn (hỗ trợ cả bản in màu lẫn in đen trắng).</p>
                  <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <button type="button" id="m54-105-dl-pdf" data-at-id="m54-105-dl-pdf" class="py-2.5 px-3 min-h-[42px] rounded-xl bg-amber-600 hover:bg-amber-500 text-white font-bold cursor-pointer">⬇️ Tải PDF tờ mẫu A4 (105 ô)</button>
                    <label data-at-id="m54-105-upload" class="py-2.5 px-3 min-h-[42px] inline-flex items-center justify-center rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white font-bold cursor-pointer">📸 Chụp / Chọn Ảnh Đã Viết<input id="m54-105-file" type="file" accept="image/*,.pdf" class="hidden" /></label>
                  </div>
                  ${manualCorners && sheetDataUrl ? `
                    <div class="p-3 rounded-xl border border-rose-500/50 bg-rose-950/25 space-y-2">
                      <div class="font-bold text-rose-200">⚠️ Máy chưa tự thấy đủ 4 góc giấy — Bạn hãy chạm lần lượt 4 góc (Trái trên → Phải trên → Trái dưới → Phải dưới) rồi bấm Cắt Ngay:</div>
                      <canvas id="m54-105-corner-cv" class="max-h-[40dvh] mx-auto rounded-lg border border-zinc-700 cursor-crosshair"></canvas>
                      <button type="button" id="m54-105-manual-slice" class="w-full py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold cursor-pointer">✂️ Áp dụng 4 góc &amp; Cắt 105 Ô</button>
                    </div>
                  ` : ''}
                </div>
              ` : modalStep === 2 ? `
                <div class="space-y-3">
                  <div class="flex flex-wrap items-center justify-between gap-2">
                    <span class="font-bold text-cyan-300">Bảng 105 Ô Đã Tách (${filled}/105 ô có chữ · Chạm ô bất kỳ để tẩy bụi hoặc vẽ bù)</span>
                    ${slicedResult?.isBwFallback ? '<span class="px-2 py-0.5 rounded bg-amber-500/20 text-amber-200 text-[10px] font-bold">Đã tự nhận chế độ giấy in đen trắng</span>' : ''}
                  </div>
                  <div class="grid grid-cols-5 sm:grid-cols-10 gap-1 max-h-[38dvh] overflow-y-auto p-1 rounded-xl bg-zinc-950 border border-zinc-800">
                    ${(slicedResult?.cells || []).map((c, idx) => `
                      <button type="button" data-cell-idx="${idx}" class="m54-105-cell p-1 rounded-lg border text-center cursor-pointer transition ${c.hasInk ? 'border-emerald-500/50 bg-white text-zinc-900' : 'border-zinc-800 bg-zinc-900 text-zinc-500'}">
                        <div class="text-[9px] font-bold truncate ${c.hasInk ? 'text-emerald-700' : 'text-zinc-500'}">${escHtml(c.displayLabel)}</div>
                        ${c.hasInk ? `<img src="${c.dataUrl}" class="h-7 mx-auto object-contain" />` : '<div class="h-7 flex items-center justify-center text-[10px]">—</div>'}
                      </button>
                    `).join('')}
                  </div>
                  <div class="flex justify-end">
                    <button type="button" id="m54-105-goto-3" class="px-4 py-2 min-h-[40px] rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold cursor-pointer">Tiếp sang Tạo kiểu chữ &amp; Lưu ▶</button>
                  </div>
                </div>
              ` : `
                <div class="p-3.5 rounded-xl border border-emerald-500/40 bg-zinc-950 space-y-3">
                  <div class="font-bold text-emerald-300">Bước 3 · Dùng thử bộ chữ viết tay của bạn &amp; Lưu lại</div>
                  <label class="block space-y-1">
                    <span class="text-zinc-300 font-bold">Gõ thử câu để kiểm tra tức thì bộ chữ vừa tách:</span>
                    <input id="m54-105-test-inp" type="text" value="${escHtml(testSampleWord)}" class="w-full px-3 py-2 rounded-xl bg-zinc-900 border border-zinc-700 text-xs text-zinc-100" />
                  </label>
                  <canvas id="m54-105-test-cv" width="600" height="110" class="w-full rounded-xl border border-zinc-800 bg-[#fdfbf2]"></canvas>
                  <div class="flex flex-wrap gap-2">
                    <button type="button" id="m54-105-compile-apply" data-at-id="m54-105-compile" class="flex-1 py-2.5 px-4 min-h-[42px] rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold cursor-pointer">✅ Lưu bộ chữ &amp; Áp dụng Ngay!</button>
                    ${compiledProfile?.ttfBuffer ? `<button type="button" id="m54-105-dl-ttf" class="py-2.5 px-4 min-h-[42px] rounded-xl bg-amber-600 hover:bg-amber-500 text-white font-bold cursor-pointer">⬇️ Tải tệp kiểu chữ (.TTF)</button>` : ''}
                  </div>
                </div>
              `}
            </div>
          </div>
        `;
        try { NS.i18n?.translateElement?.(modal); } catch (_eTr) {}

        modal.querySelector('#m54-105-close')?.addEventListener('click', () => modal.remove());
        modal.addEventListener('click', (ev) => { if (ev.target === modal) modal.remove(); });
        modal.querySelectorAll('.m54-105-tab').forEach((b) => {
          b.addEventListener('click', () => {
            modalStep = Number(b.getAttribute('data-ms')) || 1;
            renderModal();
          });
        });
        modal.querySelector('#m54-105-dl-pdf')?.addEventListener('click', async () => {
          try {
            const { pdfBytes } = await phys.generate105CellA4TemplatePdf();
            this.downloadBlob(new Blob([pdfBytes], { type: 'application/pdf' }), 'DangLuoiChepTay_To_Mau_105_O_A4.pdf');
            this.toast('📋 Đã tải xong tờ mẫu PDF A4 105 ô! Hãy in ra, viết chữ của bạn vào rồi chụp tải lên.', 'success', 3800);
          } catch (err) {
            this.toast(`❌ Lỗi tạo PDF 105 ô: ${err?.message || err}`, 'error');
          }
        });
        modal.querySelector('#m54-105-file')?.addEventListener('change', async (ev) => {
          const f = ev.target.files?.[0];
          if (!f) return;
          sheetDataUrl = await this.scamCore.fileToDataUrl(f);
          manualCorners = null;
          try {
            slicedResult = await phys.slice105CellSheet(sheetDataUrl);
            modalStep = 2;
            renderModal();
            this.toast(`✅ Đã tách xong ${slicedResult.filledCount}/105 ô chữ từ ảnh của bạn!`, 'success', 3200);
          } catch (err) {
            if (err?.code === 'E04_ARUCO_NOT_FOUND' && err.fallbackCorners) {
              manualCorners = err.fallbackCorners;
              renderModal();
              const cc = modal.querySelector('#m54-105-corner-cv');
              if (cc) {
                const im = await this.scamCore.loadImageFromUrl(sheetDataUrl);
                cc.width = Math.min(540, im.naturalWidth || im.width);
                cc.height = Math.round(cc.width * ((im.naturalHeight || im.height) / Math.max(1, im.naturalWidth || im.width)));
                const cctx = cc.getContext('2d');
                cctx.drawImage(im, 0, 0, cc.width, cc.height);
                const sx = cc.width / (im.naturalWidth || im.width);
                const sy = cc.height / (im.naturalHeight || im.height);
                const paintPts = () => {
                  cctx.drawImage(im, 0, 0, cc.width, cc.height);
                  cctx.fillStyle = '#f43f5e';
                  manualCorners.forEach((pt, i) => {
                    cctx.beginPath(); cctx.arc(pt.x * sx, pt.y * sy, 7, 0, Math.PI * 2); cctx.fill();
                    cctx.fillStyle = '#ffffff'; cctx.font = 'bold 10px sans-serif'; cctx.fillText(String(i + 1), pt.x * sx - 3, pt.y * sy + 3);
                    cctx.fillStyle = '#f43f5e';
                  });
                };
                paintPts();
                let ptrIdx = 0;
                cc.addEventListener('click', (cev) => {
                  const r = cc.getBoundingClientRect();
                  const x = ((cev.clientX - r.left) / r.width) * (im.naturalWidth || im.width);
                  const y = ((cev.clientY - r.top) / r.height) * (im.naturalHeight || im.height);
                  manualCorners[ptrIdx % 4] = { x, y };
                  ptrIdx++;
                  paintPts();
                });
              }
            } else {
              this.toast(`❌ Lỗi tách mẫu: ${err?.message || err}`, 'error');
            }
          }
        });
        modal.querySelector('#m54-105-manual-slice')?.addEventListener('click', async () => {
          if (!sheetDataUrl || !manualCorners) return;
          slicedResult = await phys.slice105CellSheet(sheetDataUrl, manualCorners);
          manualCorners = null;
          modalStep = 2;
          renderModal();
        });
        modal.querySelectorAll('.m54-105-cell').forEach((btn) => {
          btn.addEventListener('click', () => {
            const idx = Number(btn.getAttribute('data-cell-idx'));
            if (slicedResult?.cells?.[idx]) renderCellEditorSubModal(slicedResult.cells[idx]);
          });
        });
        modal.querySelector('#m54-105-goto-3')?.addEventListener('click', () => { modalStep = 3; renderModal(); });

        const drawTestPreview = () => {
          const tcv = modal.querySelector('#m54-105-test-cv');
          if (!tcv || !slicedResult?.cells) return;
          const tctx = tcv.getContext('2d');
          tctx.fillStyle = '#fdfbf2'; tctx.fillRect(0, 0, tcv.width, tcv.height);
          let cx = 18;
          const byChar = {};
          slicedResult.cells.forEach((c) => { if (c.hasInk && !c.isAlternate) byChar[c.charKey] = c.cleanCanvas; });
          for (const ch of Array.from(testSampleWord || '')) {
            if (ch === ' ') { cx += 16; continue; }
            const cvImg = byChar[ch] || byChar[ch.normalize('NFD').replace(/[\u0300-\u036f]/g, '')];
            if (cvImg) {
              tctx.drawImage(cvImg, cx, 26, 30, 44);
              cx += 28;
            } else {
              tctx.fillStyle = '#143a8c'; tctx.font = '26px "Patrick Hand", sans-serif';
              tctx.fillText(ch, cx, 58);
              cx += tctx.measureText(ch).width + 2;
            }
          }
        };
        if (modalStep === 3) drawTestPreview();
        modal.querySelector('#m54-105-test-inp')?.addEventListener('input', (ev) => {
          testSampleWord = String(ev.target.value || '');
          drawTestPreview();
        });
        modal.querySelector('#m54-105-compile-apply')?.addEventListener('click', async () => {
          if (!slicedResult?.cells) return this.toast('⚠️ Hãy nạp và tách mẫu 105 ô trước!', 'warning');
          compiledProfile = await phys.compileDualProfile({ cells: slicedResult.cells, name: `Dang105_${Date.now() % 10000}` });
          const glyphPool = {};
          const glyphSprites = {};
          slicedResult.cells.forEach((c) => {
            if (c.hasInk && c.cleanCanvas && !c.isAlternate) {
              glyphPool[c.charKey] = glyphPool[c.charKey] || [];
              glyphPool[c.charKey].push(c.cleanCanvas);
              if (!glyphSprites[c.charKey]) glyphSprites[c.charKey] = c.cleanCanvas;
            }
          });
          cfg.sampleProfile = {
            mode: '105_cell_aruco',
            inkHex: cfg.inkColor || '#143a8c',
            hasLabeledGlyphs: true,
            useGlyphMixing: true,
            glyphPool,
            glyphSprites,
            skeletonMap: compiledProfile.skeletonMap,
            altSkeletonMap: compiledProfile.altSkeletonMap,
            synthesizedTtf: compiledProfile.ttfBuffer ? { blob: new Blob([compiledProfile.ttfBuffer], { type: 'font/ttf' }), familyName: compiledProfile.name, glyphCount: compiledProfile.metrics.baseGlyphCount } : null,
          };
          cfg.useSampleProfile = true;
          this.loadedSampleFileName = `Mẫu 105 Ô (${slicedResult.filledCount} ô)`;
          try { await NS.docVault?.saveHandwritingProfile?.(compiledProfile); } catch (_eSaveP) {}
          modal.remove();
          this.activeStep = 2;
          this.renderWorkspace();
          this.toast(`✅ Đã tạo và áp dụng xong bộ chữ viết tay của bạn (${compiledProfile.metrics.baseGlyphCount} chữ cái)!`, 'success', 3800);
        });
        modal.querySelector('#m54-105-dl-ttf')?.addEventListener('click', () => {
          if (!compiledProfile?.ttfBuffer) return;
          this.downloadBlob(new Blob([compiledProfile.ttfBuffer], { type: 'font/ttf' }), `${compiledProfile.name}.ttf`);
        });
      };
      renderModal();
    }

    // ------------------------------------------------------------------------
    // ------------------------------------------------------------------------
    // FLOATING MODAL 1C (v207): HỌC HÌNH DÁNG CHỮ VIẾT TAY THẬT TỪ 1 ẢNH VỞ Ô LY
    // ------------------------------------------------------------------------
    openFloating1PhotoStyleModal() {
      const phys = global.NoirHandwritingPhysics || NS.handwritingPhysics;
      const paraLib = global.NoirHandwritingParametricGlyphs || NS.handwritingParametricGlyphs;
      const cfg = this.ensureCfg();
      if (!phys) return this.toast('⚠️ Tính năng học dáng chữ từ 1 ảnh chưa sẵn sàng, hãy tải lại trang!', 'warning');
      document.getElementById('m54-1photo-modal')?.remove();
      const modal = document.createElement('div');
      modal.id = 'm54-1photo-modal';
      modal.setAttribute('role', 'dialog');
      modal.setAttribute('aria-modal', 'true');
      modal.setAttribute('data-at-id', 'm54-1photo-modal');
      modal.className = 'fixed inset-0 z-[2147483140] bg-black/85 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5';
      document.body.appendChild(modal);
      let photoUrl = '';
      let photoStats = null;
      let photoSha256 = '';
      let manualLinesText = '';

      // v244: HANDWRITING_DNA_V6_PROMPT — SCHEMA LAI 2 TẦNG (~750–1.150 TOKEN): MACRO 6 CỰC TRỊ + MICRO PER-CHARACTER 3 BIẾN THỂ [v0,v1,v2] + CJK 8 NÉT VĨNH TỰ BÁT PHÁP × 3 = 24 BIẾN THỂ!
      const HANDWRITING_DNA_V4_PROMPT = [
        `Bạn là Chuyên gia Pháp y Chữ viết tay & Sinh cơ học Nét bút (Bi Novel Studio v244 — Multi-Script 3-Variant Engine).`,
        `Tôi đã đính kèm ảnh chụp trang chữ viết tay thật. QUY TẮC CỨNG: Tuyệt đối KHÔNG chọn kiểu trung bình an toàn, KHÔNG tạo đường thẳng cứng đơ như máy. Quan sát kỹ từng ký tự thật trên ảnh rồi xuất DUY NHẤT 1 khối JSON hợp lệ theo lược đồ Lai 2 Tầng dưới đây (KHÔNG viết chữ giải thích ngoài khối JSON):`,
        '```json',
        `{`,
        `  "evidence": {`,
        `    "sampleChar1": "<Mô tả cụ thể chữ a / g / y rõ nhất trên ảnh: bụng tròn đóng kín hay hở, đuôi móc vòng hay gạch chéo?>",`,
        `    "sampleChar2": "<Mô tả cụ thể chữ h / l / b / k / T rõ nhất trên ảnh: vòng khuyết bầu rộng hay nét mảnh cong nhẹ, độ bo góc ra sao?>",`,
        `    "sampleChar3": "<Mô tả cụ thể chữ m / n / t và dấu tiếng Việt (hoặc nét Hán/Kana/Hangul/Cyrillic nếu có): độ uốn mượt, độ lệch dấu?>",`,
        `    "ruleRelation": "<Chân chữ bám khít dòng kẻ, nổi trên dòng, tụt dưới dòng hay nhảy nhấp nhô trên/dưới thất thường?>"`,
        `  },`,
        `  "_visualNotes": "<2 câu tổng kết phong cách người viết thật: độ ngoáy, độ mềm nét và đặc trưng bất đối xứng>",`,
        `  "script": "<chọn 1 hệ chữ chủ đạo trên ảnh: latin | kana | jamo | cyrillic | cjk8>",`,
        `  "skeletonFamily": "<BẮT BUỘC chọn 1 cực trị sát nhất: print_sharp | semi_cursive | round_cursive | fast_slanted>",`,
        `  "baselineMode": "<BẮT BUỘC chọn 1: locked_line | floating_high | sinking_low | erratic_bounce>",`,
        `  "cornerGeometry": "<BẮT BUỘC chọn 1: razor_angular | mixed | wide_round>",`,
        `  "sizeVariance": "<BẮT BUỘC chọn 1: uniform | moderate | wild_jumping>",`,
        `  "diacriticStyle": "<BẮT BUỘC chọn 1: neat_centered | slanted_fast | flattened_shifted>",`,
        `  "scrawlLevel": "<BẮT BUỘC chọn 1: neat | student_fast | heavy_scrawl>",`,
        `  "slantDeg": 6,`,
        `  "lines": ["<Chép nguyên văn dòng D1 trong ảnh>", "<Dòng D2 nếu có>", "<Dòng D3 nếu có>"],`,
        `  "inkColorHex": "#143a8c",`,
        `  "paperTintHex": "#faf8f2",`,
        `  "paperType": "<chọn 1: grid_4_hoabinh | grid_4 | grid_5 | grid_caro | dot_grid | lined_notebook | exam_paper | plain_a4 | vintage_cream | camscanner_magic_grid>",`,
        `  "penStyle": "<chọn 1: ballpoint | gel | fountain | pencil>",`,
        `  "penPressure": "<chọn 1: light | normal | heavy>",`,
        `  "nibSizeMm": 0.5,`,
        `  "mistakeRate": 0.015,`,
        `  "letterForms": {`,
        `    "a": "<one_story_round | one_story_open | two_story_print>",`,
        `    "e": "<closed_loop | open_angular>",`,
        `    "r": "<print_hook | flat_top_cursive | sharp_v>",`,
        `    "b_h_k_l": "<single_stick | narrow_loop | wide_loop>",`,
        `    "g_y_p_q": "<closed_loop | open_j_hook | straight_slash>",`,
        `    "m_n_u": "<rounded | sharp_peak | flat_bridge>",`,
        `    "t_d": "<short_center | long_right_flick | slashed>",`,
        `    "o": "<closed_round | open_top_gap>",`,
        `    "s": "<round_s | sharp_z_s>",`,
        `    "f": "<tall_double_loop | simple_print_hook>",`,
        `    "v_w": "<sharp_angle | rounded_cup>",`,
        `    "capsStyle": "<sharp_print | round_print | cursive>",`,
        `    "diacriticStyle": "<neat_short | wide_sweeping | sharp_slash>",`,
        `    "digitStyle": "<sharp_print | round_cursive | slanted_fast>"`,
        `  },`,
        `  "obs": "<Chuỗi liền các ký tự bạn thực sự nhìn thấy rõ trên ảnh mẫu, VD: anhgtoerTAH2>",`,
        `  "g": {`,
        `    "a": [[62,4,6,3,74,96],[56,6,8,4,68,103],[68,3,4,2,80,91]],`,
        `    "T": [[48,3,5,1,62,98],[42,5,7,2,56,105],[54,2,3,1,70,92]]`,
        `  },`,
        `  "cjk8": {`,
        `    "heng": [[42,4,-2,1,68,100],[36,6,-4,2,62,106],[48,3,-1,1,74,94]],`,
        `    "shu":  [[44,3,2,1,66,98],[38,5,4,2,60,104],[50,2,1,1,72,94]],`,
        `    "pie":  [[56,6,4,2,76,100],[50,8,6,3,70,106],[62,5,2,1,82,95]],`,
        `    "na":   [[54,5,3,3,74,102],[48,7,5,4,68,108],[60,4,2,2,80,96]],`,
        `    "dian": [[66,3,2,1,80,98],[60,5,4,2,74,104],[72,2,1,1,86,92]],`,
        `    "ti":   [[50,5,-3,2,72,100],[44,7,-5,3,66,106],[56,4,-2,1,78,94]],`,
        `    "zhe":  [[46,4,3,2,64,98],[40,6,5,3,58,105],[52,3,2,1,70,93]],`,
        `    "gou":  [[52,5,4,5,70,100],[46,7,6,6,64,106],[58,4,2,4,76,94]]`,
        `  }`,
        `}`,
        '```',
        `QUY TẮC BẮT BUỘC CHO TẦNG MICRO ("g" & "cjk8"):`,
        `1. Mỗi ký tự trong "g" và mỗi nét trong "cjk8" PHẢI có ĐÚNG 3 phiên bản [v0, v1, v2] khác nhau rõ rệt (để 2 chữ giống nhau đứng gần không bị lặp như máy).`,
        `2. Mỗi phiên bản là mảng 6 số nguyên [round, bow, slant, hook, soft, wScale]:`,
        `   - round (0..100): độ tròn/méo bụng nét (cao = tròn bầu, thấp = dẹt/méo góc nhẹ).`,
        `   - bow (-10..10, khác 0): độ uốn võng tự nhiên của cổ tay (tuyệt đối KHÔNG để 0 thẳng đơ).`,
        `   - slant (-15..25): độ nghiêng riêng (độ).`,
        `   - hook (0..10): độ dài móc/đuôi vẩy cuối nét.`,
        `   - soft (0..100): độ bo mềm viền góc rẽ (cao = viền bo mượt tròn hơn).`,
        `   - wScale (75..125): tỷ lệ co giãn ngang (%).`,
        `3. Trong "g": xuất ĐẦY ĐỦ các ký tự nhìn thấy trong "obs" CỘNG ít nhất 10 ký tự neo hình học (Latin/Việt: a, e, h, g, t, r, T, A, H, 2; Nhật Kana: あ, い, の, ん, ア, カ; Hàn Jamo: ㄱ, ㄴ, ㅁ, ㅇ, ㅏ, ㅓ; Nga: а, е, н, т, р, А, Н).`,
        `4. Trong "cjk8": BẮT BUỘC giữ đủ cả 8 nét Vĩnh Tự Bát Pháp (heng=Ngang 横, shu=Sổ 竖, pie=Phẩy 撇, na=Mác 捺, dian=Chấm 点, ti=Hất 提, zhe=Gập 折, gou=Móc 钩) × 3 phiên bản = 24 mẫu nét khớp đúng cá tính tay người viết trên ảnh (mượt cong, bo mềm tự nhiên).`,
        `5. Lưu ý: Thay toàn bộ số ví dụ bằng số đo THẬT từ ảnh (dạng number, không bọc nháy kép). Giữ tổng JSON gọn dưới 1.200 token để không bị cắt cụt.`,
      ].join('\n');

      const applyStyleAndShapeObj = (obj, typedLines = []) => {
        if (!obj) return;
        if (obj.inkColorHex) cfg.inkColor = obj.inkColorHex;
        if (obj.paperTintHex) cfg.paperColorHex = obj.paperTintHex;
        if (typeof obj.slantDeg === 'number') cfg.slantDeg = obj.slantDeg;
        if (typeof obj.cursiveConnectionProb === 'number') cfg.cursiveConnectionProb = obj.cursiveConnectionProb;
        if (typeof obj.nibSizeMm === 'number') cfg.nibSizeMm = obj.nibSizeMm;
        if (obj.penStyle) cfg.penStyle = obj.penStyle;
        if (obj.penPressure) cfg.penPressure = obj.penPressure;
        if (typeof obj.mistakeRate === 'number') { cfg.mistakeRate = obj.mistakeRate; cfg.autoMistakeStrike = obj.mistakeRate > 0.004; }
        if (obj.paperType) cfg.paperType = obj.paperType;

        // v227: Hợp nhất morphoDNA Prompt v5 (6 Enum cực trị + evidence) — tuyệt đối giữ nguyên cực trị AI không bị kéo về trung bình!
        const aiPayload = {
          ...(obj.morphoDNA || {}),
          ...(obj.skeletonFamily ? { skeletonFamily: obj.skeletonFamily, archetype: obj.skeletonFamily } : {}),
          ...(obj.baselineMode ? { baselineMode: obj.baselineMode } : {}),
          ...(obj.cornerGeometry ? { cornerGeometry: obj.cornerGeometry } : {}),
          ...(obj.sizeVarianceMode ? { sizeVarianceMode: obj.sizeVarianceMode } : {}),
          ...(obj.diacriticStyleMode ? { diacriticStyleMode: obj.diacriticStyleMode } : {}),
          ...(obj.scrawlLevel ? { scrawlLevel: obj.scrawlLevel } : {}),
          ...(obj.kinematicFlow ? { kinematicFlow: obj.kinematicFlow } : {}),
          ...(obj.evidence ? { evidence: obj.evidence } : {}),
          ...(obj.macro ? { macro: obj.macro } : {}),
          ...(obj.letterForms ? { letterForms: obj.letterForms } : {}),
          ...(obj.script ? { script: obj.script } : {}),
          ...(typeof obj.obs === 'string' ? { obs: obj.obs } : {}),
          ...(obj.g && typeof obj.g === 'object' ? { g: obj.g } : {}),
          ...(obj.cjk8 && typeof obj.cjk8 === 'object' ? { cjk8: obj.cjk8 } : {}),
          ...(obj._visualNotes ? { _visualNotes: obj._visualNotes } : {}),
        };
        const fusedDNA = paraLib?.fuseEmpiricalAndAiMorphoDNA
          ? paraLib.fuseEmpiricalAndAiMorphoDNA(photoStats?.empiricalDNA || {}, aiPayload)
          : (obj.morphoDNA || photoStats?.empiricalDNA || {});
        if (typeof fusedDNA.slantDeg === 'number') cfg.slantDeg = fusedDNA.slantDeg;
        if (typeof fusedDNA.cursiveConnectionProb === 'number') cfg.cursiveConnectionProb = fusedDNA.cursiveConnectionProb;

        // Cắt nét chữ thật trực tiếp từ ảnh sạch bằng De-Shear DP Forced Alignment
        const alignLines = typedLines.length ? typedLines : (Array.isArray(obj.lines) ? obj.lines : []);
        let realSkels = { skeletonMap: {}, altSkeletonMap: {}, extractedCount: 0 };
        if (photoStats?.cleanBin && photoStats?.linesMeta?.length && alignLines.length && phys.extractRealSkeletonsByForcedAlignment) {
          const rawAligned = phys.extractRealSkeletonsByForcedAlignment(
            photoStats.cleanBin,
            photoStats.W,
            photoStats.H,
            photoStats.linesMeta,
            alignLines,
            fusedDNA.slantDeg ?? cfg.slantDeg
          );
          const validateFn = this.eng?.validateRealGlyphSkeleton;
          if (typeof validateFn === 'function') {
            const cleanMap = {};
            const cleanAlt = {};
            for (const [kCh, sk] of Object.entries(rawAligned.skeletonMap || {})) {
              if (validateFn(kCh, sk)) cleanMap[kCh] = sk;
            }
            for (const [kCh, sk] of Object.entries(rawAligned.altSkeletonMap || {})) {
              if (validateFn(kCh, sk)) cleanAlt[kCh] = sk;
            }
            realSkels = {
              skeletonMap: cleanMap,
              altSkeletonMap: cleanAlt,
              extractedCount: Object.keys(cleanMap).length,
            };
          } else {
            realSkels = rawAligned;
          }
        }

        // v221 CHỐT CHỐNG RÒ RỈ MẪU CŨ: Dùng `sourceImageSha256` — Hễ đổi ảnh mới hoặc nạp JSON mới là XÓA TRẮNG skeletonMap/altSkeletonMap cũ (0% thừa kế nét mẫu trước!)
        const newSessionSha = photoSha256 || `vision_json_${Date.now()}`;
        const sameImageSession = Boolean(photoSha256 && cfg.sampleProfile?.sourceImageSha256 === photoSha256);
        const clonedProfile = {
          mode: 'photo_shape_clone_v221',
          sourceImageSha256: newSessionSha,
          archetype: fusedDNA.archetype || 'semi_cursive_student',
          styleSummaryVi: String(obj._visualNotes || obj.styleSummaryVi || fusedDNA.styleSummaryVi || ''),
          inkHex: cfg.inkColor,
          slantDeg: fusedDNA.slantDeg ?? cfg.slantDeg,
          scaleX: fusedDNA.bowlAspectRatio ?? 1.0,
          morphoDNA: fusedDNA,
          skeletonMap: realSkels.extractedCount > 0 ? realSkels.skeletonMap : (sameImageSession ? (cfg.sampleProfile?.skeletonMap || {}) : {}),
          altSkeletonMap: realSkels.extractedCount > 0 ? realSkels.altSkeletonMap : (sameImageSession ? (cfg.sampleProfile?.altSkeletonMap || {}) : {}),
          extractedGlyphCount: realSkels.extractedCount,
          hasLabeledGlyphs: true,
          cleanWhitePreviewUrl: photoStats?.numberedPreviewDataUrl || photoUrl || '',
          analyzedAt: Date.now(),
        };
        cfg.sampleProfile = clonedProfile;
        cfg.useSampleProfile = true;
        cfg.morphoDNA = fusedDNA;
        this.sampleProfile = clonedProfile;
        const archBadge = paraLib?.ARCHETYPE_PRESETS?.[fusedDNA.archetype]?.label || fusedDNA.archetype || 'v221';
        this.loadedSampleFileName = realSkels.extractedCount > 0
          ? `${archBadge} (${realSkels.extractedCount} chữ gốc)`
          : `${archBadge} (Nghiêng ${fusedDNA.slantDeg}°)`;
        this.markDirty();
        this.refreshPreviewNow();
        return { extractedCount: realSkels.extractedCount, hasDna: true, archetype: fusedDNA.archetype };
      };

      const render = () => {
        modal.innerHTML = `
          <div class="w-full max-w-xl max-h-[92dvh] rounded-2xl border border-cyan-400/50 bg-zinc-900 text-zinc-100 shadow-2xl flex flex-col overflow-hidden">
            <div class="px-4 py-3 bg-zinc-950 border-b border-zinc-800 flex items-center justify-between gap-2 shrink-0">
              <div class="font-bold text-sm text-cyan-300">📸 Học Hình Dáng Chữ Viết Tay Thật Từ 1 Ảnh Vở</div>
              <button type="button" id="m54-1p-close" data-at-id="m54-1p-close" class="px-3 py-1.5 min-h-[38px] rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold cursor-pointer shrink-0">✕ Đóng</button>
            </div>
            <div class="flex-1 min-h-0 overflow-y-auto p-4 space-y-3 text-xs">
              <!-- BƯỚC 1: CHỌN 1 ẢNH TRANG VỞ Ô LY -->
              <div class="p-3 rounded-xl border border-cyan-500/35 bg-zinc-950 space-y-2.5 text-center">
                <label data-at-id="m54-1p-upload" class="w-full py-2.5 px-4 min-h-[42px] inline-flex items-center justify-center rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white font-bold cursor-pointer">
                  📷 Bước 1: Chọn 1 Ảnh Trang Vở Viết Tay Của Bạn
                  <input id="m54-1p-file" type="file" accept="image/*" class="hidden" />
                </label>
                ${photoStats?.numberedPreviewDataUrl || photoUrl ? `
                  <div class="grid grid-cols-1 sm:grid-cols-2 gap-2 items-center">
                    <img src="${photoUrl}" class="max-h-[24dvh] mx-auto rounded-lg object-contain border border-zinc-800" alt="Ảnh vở gốc" />
                    ${photoStats?.numberedPreviewDataUrl ? `<img src="${photoStats.numberedPreviewDataUrl}" class="max-h-[24dvh] mx-auto rounded-lg object-contain border border-emerald-500/40 bg-white" alt="Ảnh đã xóa ô ly & đánh số dòng" />` : ''}
                  </div>
                ` : ''}
                ${photoStats ? `
                  <div class="p-2.5 rounded-xl bg-zinc-900 border border-emerald-500/40 text-left space-y-1">
                    <div class="font-bold text-emerald-300">✅ Đã tự xóa ô ly, khử bóng đèn và tìm thấy ${photoStats.linesMeta?.length || 0} dòng chữ thật:</div>
                    <div class="flex flex-wrap gap-3 text-[11px]">
                      <span>🎨 Giấy: <b class="inline-block w-3 h-3 rounded align-middle border border-white/40" style="background:${photoStats.paperTintHex}"></b></span>
                      <span>✒️ Mực: <b class="inline-block w-3 h-3 rounded align-middle border border-white/40" style="background:${photoStats.inkColorHex}"></b></span>
                      <span>📐 Nghiêng: <b>${photoStats.slantDegEst}°</b></span>
                      <span>📏 Lề đỏ: <b>${photoStats.hasRedMargin ? 'Có' : 'Không'}</b></span>
                    </div>
                  </div>
                ` : ''}
              </div>

              <!-- BƯỚC 2A: COPY CÂU LỆNH NÂNG CẤP & MỞ GEMINI (MIỄN PHÍ 0 ĐỒNG) -->
              <div class="p-3 rounded-xl border border-violet-500/35 bg-zinc-950 space-y-2">
                <div class="font-bold text-violet-300">🚀 Bước 2 (Khuyên dùng · Miễn phí): Nhờ Gemini đọc chữ &amp; đo 30 đặc trưng dáng nét</div>
                <p class="text-[11px] text-zinc-400 leading-relaxed">
                  Bấm nút bên dưới để sao chép sẵn câu lệnh chuẩn &amp; mở Gemini. Gửi kèm ảnh trang vở của bạn lên Gemini rồi dán khối kết quả trả về vào ô dưới — hệ thống sẽ cắt đúng hình dáng từng chữ thật của bạn!
                </p>
                <button type="button" id="m54-1p-copy" data-at-id="m54-1p-copy-open-gemini" data-ai-prompt-cta="true" class="bi-ai-prompt-pulse w-full py-2.5 px-4 min-h-[42px] rounded-xl bg-gradient-to-r from-violet-600 to-sky-600 hover:from-violet-500 hover:to-sky-500 text-white font-bold cursor-pointer">
                  🚀 Sao chép câu lệnh phân tích dáng chữ &amp; Mở Gemini ngay (Miễn phí)
                </button>
                <textarea id="m54-1p-json" rows="4" placeholder="Dán khối kết quả JSON từ Gemini vào đây..." class="w-full p-2.5 rounded-xl bg-zinc-900 border border-zinc-700 text-[11px] font-mono text-zinc-100"></textarea>
              </div>

              <!-- BƯỚC 2B: TỰ GÕ NHANH 1-2 DÒNG (100% OFFLINE KHÔNG CẦN AI) -->
              <div class="p-3 rounded-xl border border-emerald-500/30 bg-zinc-950 space-y-1.5">
                <div class="font-bold text-emerald-300">✍️ Hoặc tự gõ nhanh 1–2 dòng chữ đầu trong ảnh (Không cần mở AI)</div>
                <textarea id="m54-1p-manual-lines" rows="2" placeholder="Mỗi dòng ứng với dòng D1, D2 trên ảnh đã xóa ô ly bên trên..." class="w-full p-2 rounded-xl bg-zinc-900 border border-zinc-700 text-xs text-zinc-100">${manualLinesText}</textarea>
              </div>
            </div>
            <div class="px-4 py-3 bg-zinc-950 border-t border-zinc-800 flex justify-end gap-2 shrink-0">
              <button type="button" id="m54-1p-apply" data-at-id="m54-1p-apply" class="px-5 py-2.5 min-h-[42px] rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer">✅ Tạo Nét Chữ Của Tôi &amp; Áp Dụng Ngay</button>
            </div>
          </div>
        `;
        try { NS.i18n?.translateElement?.(modal); } catch (_eTr) {}
        modal.querySelector('#m54-1p-close')?.addEventListener('click', () => modal.remove());
        modal.addEventListener('click', (ev) => { if (ev.target === modal) modal.remove(); });
        modal.querySelector('#m54-1p-manual-lines')?.addEventListener('input', (ev) => {
          manualLinesText = String(ev.target.value || '');
        });
        modal.querySelector('#m54-1p-file')?.addEventListener('change', async (ev) => {
          const f = ev.target.files?.[0];
          if (!f) return;
          // v221: Tính SHA-256 của ảnh mới để tách biệt hoàn toàn với mọi mẫu trước đó!
          try {
            const ab = await f.arrayBuffer();
            if (global.crypto?.subtle?.digest) {
              const hBuf = await global.crypto.subtle.digest('SHA-256', ab);
              photoSha256 = Array.from(new Uint8Array(hBuf)).map((b) => b.toString(16).padStart(2, '0')).join('');
            } else {
              photoSha256 = `photo_${Date.now()}_${f.size}`;
            }
          } catch (_eSha) {
            photoSha256 = `photo_${Date.now()}_${f.size}`;
          }
          photoUrl = await this.scamCore.fileToDataUrl(f);
          photoStats = phys.extractPhotoMorphoDNAAndLines
            ? await phys.extractPhotoMorphoDNAAndLines(photoUrl)
            : await phys.measurePaperAndInkPhotometry(photoUrl);
          render();
        });
        modal.querySelector('#m54-1p-copy')?.addEventListener('click', async () => {
          if (NS.geminiBridge?.copyPromptAndOpenGemini) {
            await NS.geminiBridge.copyPromptAndOpenGemini(HANDWRITING_DNA_V4_PROMPT, {
              toastMsg: '✅ Đã chép siêu câu lệnh phân tích dáng chữ v4 (4 họ nét + 18 nhóm chữ)! Đang mở Gemini để bạn dán & gửi kèm ảnh...',
            });
            return;
          }
          let copied = false;
          try {
            if (global.navigator?.clipboard?.writeText) {
              await global.navigator.clipboard.writeText(HANDWRITING_DNA_V4_PROMPT);
              copied = true;
            }
          } catch (_eC) {}
          if (!copied) {
            try {
              const ta = document.createElement('textarea');
              ta.value = HANDWRITING_DNA_V4_PROMPT;
              ta.setAttribute('readonly', '');
              ta.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0;';
              document.body.appendChild(ta);
              ta.focus();
              ta.select();
              ta.setSelectionRange(0, HANDWRITING_DNA_V4_PROMPT.length);
              copied = document.execCommand('copy');
              ta.remove();
            } catch (_eFb) {}
          }
          this.toast(
            copied
              ? '✅ Đã chép câu lệnh phân tích dáng chữ! Đang mở Gemini để bạn dán & đính kèm ảnh vở...'
              : 'ℹ️ Đang mở Gemini — hãy chép câu lệnh và gửi kèm ảnh trang vở của bạn.',
            copied ? 'success' : 'info',
            4200
          );
          try { global.open('https://gemini.google.com/app', '_blank', 'noopener,noreferrer'); } catch (_eOp) {}
        });
        modal.querySelector('#m54-1p-apply')?.addEventListener('click', () => {
          const jsonTxt = String(modal.querySelector('#m54-1p-json')?.value || '').trim();
          const typedArr = String(modal.querySelector('#m54-1p-manual-lines')?.value || '')
            .split(/\r?\n/)
            .map((s) => s.trim())
            .filter(Boolean);
          if (jsonTxt) {
            try {
              const safeObj = phys.parseStyleJsonSafe(jsonTxt);
              const res = applyStyleAndShapeObj(safeObj, typedArr);
              modal.remove();
              this.renderWorkspace();
              this.toast(
                res?.extractedCount > 0
                  ? `✅ Đã học ${res.extractedCount} nét chữ thật từ ảnh vở + đồng bộ trọn bộ dáng nét liền mạch!`
                  : '✅ Đã áp dụng trọn bộ 30 đặc trưng dáng nét viết tay thật của bạn!',
                'success',
                3800
              );
              return;
            } catch (eJson) {
              return this.toast(eJson.message, 'warning', 3200);
            }
          }
          if (photoStats) {
            const res = applyStyleAndShapeObj(
              {
                inkColorHex: photoStats.inkColorHex,
                paperTintHex: photoStats.paperTintHex,
                paperType: photoStats.hasRedMargin ? 'grid_4_hoabinh' : 'plain_a4',
                slantDeg: photoStats.slantDegEst,
                morphoDNA: photoStats.empiricalDNA || {},
              },
              typedArr
            );
            modal.remove();
            this.renderWorkspace();
            this.toast(
              res?.extractedCount > 0
                ? `✅ Đã tách ${res.extractedCount} nét chữ thật từ ảnh vở (không cần AI) + áp dụng dáng chữ liền mạch!`
                : '✅ Đã tự đo dáng nét, độ nghiêng & màu mực từ ảnh vở và áp dụng nét viết tay liền mạch!',
              'success',
              3600
            );
            return;
          }
          this.toast('⚠️ Hãy chọn 1 ảnh trang vở hoặc dán kết quả phân tích trước nhé!', 'warning');
        });
      };
      render();
    }

    // ------------------------------------------------------------------------
    // FLOATING MODAL 1D: KHO FONT .TTF/.OTF & HỒ SƠ NÉT CHỮ ĐÃ LƯU
    // ------------------------------------------------------------------------
    async openFloatingFontVaultModal() {
      const cfg = this.ensureCfg();
      const profiles = (await NS.docVault?.listHandwritingProfiles?.().catch(() => [])) || [];
      document.getElementById('m54-font-vault-modal')?.remove();
      const modal = document.createElement('div');
      modal.id = 'm54-font-vault-modal';
      modal.setAttribute('role', 'dialog');
      modal.setAttribute('aria-modal', 'true');
      modal.className = 'fixed inset-0 z-[2147483140] bg-black/85 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5';
      const allFonts = [...(this.eng.BUILTIN_FONTS || []), ...(this.customFonts || [])];

      modal.innerHTML = `
        <div class="w-full max-w-xl max-h-[90dvh] rounded-2xl border border-indigo-400/50 bg-zinc-900 text-zinc-100 shadow-2xl flex flex-col overflow-hidden">
          <div class="px-4 py-3 bg-zinc-950 border-b border-zinc-800 flex items-center justify-between gap-2 shrink-0">
            <div class="font-bold text-sm text-indigo-300">🔤 Kho Font .TTF / .OTF &amp; Hồ Sơ Nét Chữ Đã Lưu</div>
            <button type="button" id="m54-fv-close" data-at-id="m54-fv-close" class="px-3 py-1.5 min-h-[38px] rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold cursor-pointer shrink-0">✕ Đóng</button>
          </div>
          <div class="flex-1 min-h-0 overflow-y-auto p-4 space-y-3 text-xs">
            <label class="w-full py-2.5 px-4 min-h-[42px] inline-flex items-center justify-center rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold cursor-pointer">
              + Nạp Tệp Font Riêng (.TTF / .OTF / .WOFF2)
              <input id="m54-fv-upload" type="file" accept=".ttf,.otf,.woff,.woff2" class="hidden" />
            </label>
            <div class="space-y-1.5">
              <div class="font-bold text-amber-300">Font viết tay tích hợp sẵn &amp; Font riêng (${allFonts.length}):</div>
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                ${allFonts.map((f) => `
                  <button type="button" data-fv-font="${escHtml(f.family)}" class="m54-fv-pick px-3 py-2 rounded-xl border text-left font-bold cursor-pointer ${cfg.fontFamily === f.family ? 'border-emerald-400 bg-emerald-950/50 text-emerald-200' : 'border-zinc-800 bg-zinc-950 text-zinc-200'}">${escHtml(f.label)}</button>
                `).join('')}
              </div>
            </div>
            <div class="space-y-1.5 pt-2 border-t border-zinc-800">
              <div class="font-bold text-emerald-300">Hồ Sơ Chữ Viết Tay 105 Ô Đã Lưu (${profiles.length}):</div>
              ${profiles.length ? profiles.map((pr) => `
                <div class="p-2.5 rounded-xl border border-zinc-800 bg-zinc-950 flex items-center justify-between gap-2">
                  <div>
                    <div class="font-bold text-zinc-100">${escHtml(pr.name)}</div>
                    <div class="text-[10px] text-zinc-400">${pr.metrics?.baseGlyphCount || 0} chữ gốc · ${pr.metrics?.altGlyphCount || 0} biến thể</div>
                  </div>
                  <div class="flex gap-1.5">
                    <button type="button" data-pr-load="${escHtml(pr.id)}" class="m54-pr-load px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold cursor-pointer">Nạp</button>
                    <button type="button" data-pr-del="${escHtml(pr.id)}" class="m54-pr-del px-2.5 py-1.5 rounded-lg bg-rose-900 hover:bg-rose-600 text-white font-bold cursor-pointer">Xóa</button>
                  </div>
                </div>
              `).join('') : '<div class="text-zinc-400 text-[11px]">Chưa có hồ sơ chữ viết tay nào được lưu trên máy.</div>'}
            </div>
          </div>
        </div>
      `;
      document.body.appendChild(modal);
      try { NS.i18n?.translateElement?.(modal); } catch (_eTr) {}
      modal.querySelector('#m54-fv-close')?.addEventListener('click', () => modal.remove());
      modal.addEventListener('click', (ev) => { if (ev.target === modal) modal.remove(); });
      modal.querySelector('#m54-fv-upload')?.addEventListener('change', async (ev) => {
        const f = ev.target.files?.[0];
        if (f) { modal.remove(); await this.handleCustomFontUpload(f); }
      });
      modal.querySelectorAll('.m54-fv-pick').forEach((b) => {
        b.addEventListener('click', () => {
          cfg.fontFamily = b.getAttribute('data-fv-font') || 'Patrick Hand';
          modal.remove();
          this.renderWorkspace();
        });
      });
      modal.querySelectorAll('.m54-pr-load').forEach((b) => {
        b.addEventListener('click', () => {
          const id = b.getAttribute('data-pr-load');
          const pr = profiles.find((x) => x.id === id);
          if (pr) {
            cfg.sampleProfile = { mode: '105_cell_aruco', skeletonMap: pr.skeletonMap, altSkeletonMap: pr.altSkeletonMap, hasLabeledGlyphs: true };
            cfg.useSampleProfile = true;
            this.loadedSampleFileName = pr.name;
            modal.remove();
            this.renderWorkspace();
            this.toast(`✅ Đã nạp hồ sơ "${pr.name}"!`, 'success', 2400);
          }
        });
      });
      modal.querySelectorAll('.m54-pr-del').forEach((b) => {
        b.addEventListener('click', async () => {
          await NS.docVault?.deleteHandwritingProfile?.(b.getAttribute('data-pr-del'));
          modal.remove();
          this.openFloatingFontVaultModal();
        });
      });
    }

    // ------------------------------------------------------------------------
    // FLOATING MODAL BƯỚC 2: KHUNG NỔI TÙY CHỌN CHO TỪNG CARD TRONG 5 CỤM
    // ------------------------------------------------------------------------
    openFloatingStep2OptionModal(groupId) {
      const cfg = this.ensureCfg();
      document.getElementById('m54-step2-opt-modal')?.remove();
      const modal = document.createElement('div');
      modal.id = 'm54-step2-opt-modal';
      modal.setAttribute('role', 'dialog');
      modal.setAttribute('aria-modal', 'true');
      modal.className = 'fixed inset-0 z-[2147483140] bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5';

      const titleMap = {
        pen: '🖋️ Nhóm 1: Ngòi Bút, Độ Đậm & Màu Mực',
        paper: '📓 Nhóm 2: Giấy Vở Ô Ly, Đảo Lề Gáy & Khoảng Dòng',
        kinematics: '✋ Nhóm 3: Độ Tự Nhiên Của Nét Viết & Nối Chữ',
        optics: '📸 Nhóm 4: Ánh Đèn, Bóng Gáy Vở & Hằn Mực Mặt Sau',
        content: '📖 Nhóm 5: Tiêu Đề Đỏ, Đánh Số Trang & Dạ Quang',
      };

      const bodyByGroup = {
        pen: `
          <div class="space-y-3">
            <label class="block space-y-1"><span class="font-bold text-amber-200">Cỡ ngòi bút vật lý:</span>
              <select id="m54-pop-nib" class="w-full px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-700 font-bold">
                <option value="0.38" ${Number(cfg.nibSizeMm) <= 0.4 ? 'selected' : ''}>✒️ Ngòi Kim 0.38mm (Mảnh sắc)</option>
                <option value="0.5" ${Math.abs(Number(cfg.nibSizeMm ?? 0.5) - 0.5) < 0.08 ? 'selected' : ''}>🖊️ Bút bi Thiên Long 0.5mm (Chuẩn HS)</option>
                <option value="0.7" ${Number(cfg.nibSizeMm) >= 0.65 ? 'selected' : ''}>🖋️ Bút Gel / Mực nước 0.7mm (Đậm mướt)</option>
              </select>
            </label>
            <label class="block space-y-1"><span class="font-bold text-cyan-200">Kiểu ngòi &amp; áp lực nét:</span>
              <select id="m54-pop-penstyle" class="w-full px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-700 font-bold">
                ${(this.eng.PEN_STYLES || []).map((ps) => `<option value="${escHtml(ps.id)}" ${cfg.penStyle === ps.id ? 'selected' : ''}>${escHtml(ps.label)}</option>`).join('')}
              </select>
            </label>
            <label class="block space-y-1"><span class="font-bold text-emerald-200">Lực ghì tay:</span>
              <select id="m54-pop-pressure" class="w-full px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-700 font-bold">
                ${(this.eng.PEN_PRESSURE_MODES || []).map((pm) => `<option value="${escHtml(pm.id)}" ${cfg.penPressure === pm.id ? 'selected' : ''}>${escHtml(pm.label)}</option>`).join('')}
              </select>
            </label>
            <label class="block space-y-1"><div class="flex justify-between"><span>Độ đậm tổng (0.5x–2.5x):</span><b class="text-amber-300" id="m54-pop-thick-v">${Number(cfg.penThickness).toFixed(1)}x</b></div><input id="m54-pop-thick" type="range" min="5" max="25" value="${Math.round(cfg.penThickness * 10)}" class="w-full accent-amber-400" /></label>
            <div>
              <div class="font-bold text-sky-200 mb-1.5">Màu mực nhanh:</div>
              <div class="flex flex-wrap gap-1.5">
                ${(this.eng.INK_PRESETS || []).map((ip) => `<button type="button" data-pop-ink="${ip.hex}" class="px-2.5 py-1.5 rounded-xl border text-[11px] font-bold cursor-pointer ${cfg.inkColor.toLowerCase() === ip.hex.toLowerCase() ? 'border-amber-300 bg-zinc-800' : 'border-zinc-700 bg-zinc-950'}"><span class="inline-block w-2.5 h-2.5 rounded-full mr-1" style="background:${ip.hex}"></span>${escHtml(ip.label)}</button>`).join('')}
                <input id="m54-pop-ink-c" type="color" value="${cfg.inkColor}" class="w-9 h-8 rounded border border-zinc-700 cursor-pointer" />
              </div>
            </div>
          </div>
        `,
        paper: `
          <div class="space-y-3">
            <label class="block space-y-1"><span class="font-bold text-violet-200">Loại giấy / Ô ly Việt Nam:</span>
              <select id="m54-pop-paper" class="w-full px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-700 font-bold">
                ${(this.eng.PAPER_TYPES || []).map((pt) => `<option value="${pt.id}" ${cfg.paperType === pt.id ? 'selected' : ''}>${escHtml(pt.label)}</option>`).join('')}
              </select>
            </label>
            <div class="grid grid-cols-2 gap-2.5">
              <label class="block space-y-1"><div class="flex justify-between"><span>Khoảng cách dòng:</span><b class="text-amber-300" id="m54-pop-ls-v">${cfg.lineSpacing}px</b></div><input id="m54-pop-ls" type="range" min="32" max="68" value="${cfg.lineSpacing}" class="w-full accent-amber-400" /></label>
              <label class="block space-y-1"><div class="flex justify-between"><span>Cỡ chữ:</span><b class="text-amber-300" id="m54-pop-fs-v">${cfg.fontSize}px</b></div><input id="m54-pop-fs" type="range" min="18" max="48" value="${cfg.fontSize}" class="w-full accent-amber-400" /></label>
            </div>
            <label class="inline-flex items-center gap-2 cursor-pointer font-bold text-zinc-200">
              <input id="m54-pop-mirror" type="checkbox" ${cfg.spineMirrorMargins !== false ? 'checked' : ''} class="accent-emerald-500" /> Tự động đảo lề gáy / lề đỏ giữa Trang Chẵn &amp; Trang Lẻ
            </label>
            <div class="flex flex-wrap gap-1.5">
              ${(this.eng.PAPER_COLOR_PRESETS || []).map((pc) => `<button type="button" data-pop-pcol="${pc.hex}" class="px-2.5 py-1.5 rounded-xl border text-[11px] font-bold cursor-pointer ${String(cfg.paperColorHex).toLowerCase() === pc.hex.toLowerCase() ? 'border-amber-300 bg-zinc-800' : 'border-zinc-700 bg-zinc-950'}"><span class="inline-block w-2.5 h-2.5 rounded-full mr-1 border border-zinc-500" style="background:${pc.hex}"></span>${escHtml(pc.label)}</button>`).join('')}
            </div>
          </div>
        `,
        kinematics: `
          <div class="space-y-3">
            <label class="block space-y-1"><span class="font-bold text-amber-200">✍️ Độ viết ngoáy tự nhiên (chống đều kiểu máy):</span>
              <select id="m54-pop-scrawl" class="w-full px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-700 font-bold">
                <option value="neat" ${cfg.scrawlPreset === 'neat' ? 'selected' : ''}>📐 Nắn nót sạch đẹp (Ít lệch, gọn gàng)</option>
                <option value="natural" ${(cfg.scrawlPreset || 'natural') === 'natural' ? 'selected' : ''}>✍️ Viết tự nhiên hằng ngày (Chữ to nhỏ &amp; nén cuối từ như người thật)</option>
                <option value="fast_scrawl" ${cfg.scrawlPreset === 'fast_scrawl' ? 'selected' : ''}>⚡ Viết vội ghi bài trên lớp (Ngoáy mạnh, dòng hơi dốc, chữ không đều)</option>
              </select>
            </label>
            <label class="block space-y-1"><div class="flex justify-between"><span>🔗 Tỷ lệ viết nối nét giữa các chữ:</span><b class="text-emerald-300" id="m54-pop-lig-v">${Math.round(Number(cfg.cursiveConnectionProb ?? 0.35) * 100)}%</b></div><input id="m54-pop-lig" type="range" min="0" max="90" value="${Math.round(Number(cfg.cursiveConnectionProb ?? 0.35) * 100)}" class="w-full accent-emerald-400" /></label>
            <label class="block space-y-1"><div class="flex justify-between"><span>📐 Độ nghiêng nét chữ:</span><b class="text-cyan-300" id="m54-pop-sl-v">${Number(cfg.slantDeg || 0)}°</b></div><input id="m54-pop-sl" type="range" min="-18" max="24" value="${Number(cfg.slantDeg || 0)}" class="w-full accent-cyan-400" /></label>
            <label class="block space-y-1"><div class="flex justify-between"><span>✨ Độ tự nhiên của chữ viết (tránh giống máy in):</span><b class="text-emerald-300" id="m54-pop-jit-v">${cfg.jitterIntensity}%</b></div><input id="m54-pop-jit" type="range" min="0" max="100" value="${cfg.jitterIntensity}" class="w-full accent-emerald-400" /></label>
            <label class="block space-y-1"><div class="flex justify-between"><span>↔️ Giãn cách chữ:</span><b class="text-sky-300" id="m54-pop-sp-v">${Number(cfg.letterSpacing || 0)}px</b></div><input id="m54-pop-sp" type="range" min="-2" max="8" value="${Number(cfg.letterSpacing || 0)}" class="w-full accent-sky-400" /></label>
            <div class="flex flex-wrap gap-3 text-[11px]">
              <label class="inline-flex items-center gap-1.5 cursor-pointer"><input id="m54-pop-mistake" type="checkbox" ${cfg.autoMistakeStrike ? 'checked' : ''} class="accent-rose-400" /> Gạch sửa nhầm tự nhiên (~1–3%)</label>
              <label class="inline-flex items-center gap-1.5 cursor-pointer"><input id="m54-pop-rtbl" type="checkbox" ${cfg.roughTableLines !== false ? 'checked' : ''} class="accent-emerald-400" /> Kẻ bảng hơi run tay như vẽ thật</label>
            </div>
          </div>
        `,
        optics: `
          <div class="space-y-3">
            <label class="block space-y-1"><span class="font-bold text-teal-200">Kiểu chụp ảnh trang vở:</span>
              <select id="m54-pop-scan" class="w-full px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-700 font-bold">
                ${(this.eng.SCAN_MODES || []).map((sm) => `<option value="${sm.id}" ${cfg.scanMode === sm.id ? 'selected' : ''}>${escHtml(sm.label)}</option>`).join('')}
              </select>
            </label>
            <div class="grid grid-cols-2 gap-2.5">
              <label class="block space-y-1"><div class="flex justify-between"><span>Ánh đèn bàn chéo:</span><b id="m54-pop-lt-v">${cfg.lightingStrength}%</b></div><input id="m54-pop-lt" type="range" min="0" max="100" value="${cfg.lightingStrength}" class="w-full accent-teal-400" /></label>
              <label class="block space-y-1"><div class="flex justify-between"><span>Độ cong mép gáy:</span><b id="m54-pop-spn-v">${cfg.spineShadow}%</b></div><input id="m54-pop-spn" type="range" min="0" max="100" value="${cfg.spineShadow}" class="w-full accent-teal-400" /></label>
              <label class="block space-y-1"><div class="flex justify-between"><span>Nghiêng chụp tờ giấy:</span><b id="m54-pop-skw-v">±${Number(cfg.pageSkewDeg).toFixed(1)}°</b></div><input id="m54-pop-skw" type="range" min="0" max="18" value="${Math.round(cfg.pageSkewDeg * 10)}" class="w-full accent-teal-400" /></label>
              <label class="block space-y-1"><div class="flex justify-between"><span>Độ nhiễu ảnh chụp điện thoại:</span><b id="m54-pop-grn-v">${cfg.cameraGrain}%</b></div><input id="m54-pop-grn" type="range" min="0" max="75" value="${cfg.cameraGrain}" class="w-full accent-teal-400" /></label>
            </div>
            <div class="flex flex-wrap gap-3 text-[11px]">
              <label class="inline-flex items-center gap-1.5 cursor-pointer"><input id="m54-pop-ghost" type="checkbox" ${cfg.ghostingPass !== false ? 'checked' : ''} class="accent-emerald-400" /> Hằn nhẹ nét mực từ mặt sau giấy</label>
              <label class="inline-flex items-center gap-1.5 cursor-pointer"><input id="m54-pop-webgl" type="checkbox" ${cfg.webglCurlPass !== false ? 'checked' : ''} class="accent-cyan-400" /> Uốn cong mép gáy vở tự nhiên</label>
              <label class="inline-flex items-center gap-1.5 cursor-pointer"><input id="m54-pop-desk" type="checkbox" ${cfg.deskBorder ? 'checked' : ''} class="accent-amber-400" /> Viền mặt bàn gỗ tối</label>
            </div>
          </div>
        `,
        content: `
          <div class="space-y-3">
            <div class="flex flex-wrap gap-3 text-xs">
              <label class="inline-flex items-center gap-2 cursor-pointer"><input id="m54-pop-hdink" type="checkbox" ${cfg.useSeparateHeadingInk ? 'checked' : ''} class="accent-rose-400" /><span>Mực riêng cho Tiêu đề (# / ##)</span><input id="m54-pop-hdc" type="color" value="${cfg.headingInkColor}" class="w-7 h-6 rounded border border-zinc-700" /></label>
              <label class="inline-flex items-center gap-2 cursor-pointer"><input id="m54-pop-pgn" type="checkbox" ${cfg.showHandPageNumbers ? 'checked' : ''} class="accent-emerald-400" /><span>Đánh số trang viết tay (1/N)</span></label>
            </div>
            <label class="block space-y-1"><span class="text-zinc-300 font-bold">Màu bút dạ quang (<code>==nội dung==</code>):</span><input id="m54-pop-hlc" type="color" value="${cfg.highlighterColor || '#fef08a'}" class="w-12 h-8 rounded border border-zinc-700 cursor-pointer" /></label>
          </div>
        `,
      };

      modal.innerHTML = `
        <div class="w-full max-w-lg max-h-[88dvh] rounded-2xl border border-sky-500/45 bg-zinc-900 text-zinc-100 shadow-2xl flex flex-col overflow-hidden">
          <div class="px-4 py-3 bg-zinc-950 border-b border-zinc-800 flex items-center justify-between gap-2 shrink-0">
            <div class="font-bold text-sm text-sky-300">${titleMap[groupId] || 'Tùy chỉnh'}</div>
            <button type="button" id="m54-opt-close" data-at-id="m54-opt-close" class="px-3 py-1.5 min-h-[38px] rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold cursor-pointer shrink-0">✕ Đóng</button>
          </div>
          <div class="flex-1 min-h-0 overflow-y-auto p-4 text-xs">${bodyByGroup[groupId] || ''}</div>
          <div class="px-4 py-3 bg-zinc-950 border-t border-zinc-800 flex justify-end gap-2 shrink-0">
            <button type="button" id="m54-opt-done" data-at-id="m54-opt-done" class="px-5 py-2 min-h-[40px] rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer">✅ Áp dụng &amp; Vẽ lại ngay</button>
          </div>
        </div>
      `;
      document.body.appendChild(modal);
      try { NS.i18n?.translateElement?.(modal); } catch (_eTr) {}

      const closeDone = () => { modal.remove(); this.markDirty(); this.renderWorkspace(); };
      modal.querySelector('#m54-opt-close')?.addEventListener('click', closeDone);
      modal.querySelector('#m54-opt-done')?.addEventListener('click', closeDone);
      modal.addEventListener('click', (ev) => { if (ev.target === modal) closeDone(); });

      // Bind group inputs directly onto cfg + live preview update
      const bindSelect = (sel, key, parse = (v) => v) => modal.querySelector(sel)?.addEventListener('change', (e) => { cfg[key] = parse(e.target.value); this.schedulePreviewRender(); });
      const bindChk = (sel, key) => modal.querySelector(sel)?.addEventListener('change', (e) => { cfg[key] = Boolean(e.target.checked); this.schedulePreviewRender(); });
      const bindRng = (sel, lbl, key, xform = (v) => Number(v), fmt = (v) => String(v)) => {
        modal.querySelector(sel)?.addEventListener('input', (e) => {
          cfg[key] = xform(e.target.value);
          const l = modal.querySelector(lbl);
          if (l) l.textContent = fmt(cfg[key]);
          this.schedulePreviewRender();
        });
      };

      bindSelect('#m54-pop-nib', 'nibSizeMm', Number);
      bindSelect('#m54-pop-penstyle', 'penStyle');
      bindSelect('#m54-pop-pressure', 'penPressure');
      bindRng('#m54-pop-thick', '#m54-pop-thick-v', 'penThickness', (v) => (Number(v) || 10) / 10, (v) => `${v.toFixed(1)}x`);
      modal.querySelectorAll('[data-pop-ink]').forEach((b) => b.addEventListener('click', () => { cfg.inkColor = b.getAttribute('data-pop-ink'); this.schedulePreviewRender(); }));
      modal.querySelector('#m54-pop-ink-c')?.addEventListener('input', (e) => { cfg.inkColor = e.target.value; this.schedulePreviewRender(); });

      bindSelect('#m54-pop-paper', 'paperType');
      bindRng('#m54-pop-ls', '#m54-pop-ls-v', 'lineSpacing', Number, (v) => `${v}px`);
      bindRng('#m54-pop-fs', '#m54-pop-fs-v', 'fontSize', Number, (v) => `${v}px`);
      bindChk('#m54-pop-mirror', 'spineMirrorMargins');
      modal.querySelectorAll('[data-pop-pcol]').forEach((b) => b.addEventListener('click', () => { cfg.paperColorHex = b.getAttribute('data-pop-pcol'); this.schedulePreviewRender(); }));

      bindSelect('#m54-pop-scrawl', 'scrawlPreset');
      bindRng('#m54-pop-lig', '#m54-pop-lig-v', 'cursiveConnectionProb', (v) => Number(v) / 100, (v) => `${Math.round(v * 100)}%`);
      bindRng('#m54-pop-sl', '#m54-pop-sl-v', 'slantDeg', Number, (v) => `${v}°`);
      bindRng('#m54-pop-jit', '#m54-pop-jit-v', 'jitterIntensity', Number, (v) => `${v}%`);
      bindRng('#m54-pop-sp', '#m54-pop-sp-v', 'letterSpacing', Number, (v) => `${v}px`);
      bindChk('#m54-pop-mistake', 'autoMistakeStrike');
      bindChk('#m54-pop-rtbl', 'roughTableLines');

      bindSelect('#m54-pop-scan', 'scanMode');
      bindRng('#m54-pop-lt', '#m54-pop-lt-v', 'lightingStrength', Number, (v) => `${v}%`);
      bindRng('#m54-pop-spn', '#m54-pop-spn-v', 'spineShadow', Number, (v) => `${v}%`);
      bindRng('#m54-pop-skw', '#m54-pop-skw-v', 'pageSkewDeg', (v) => Number(v) / 10, (v) => `±${v.toFixed(1)}°`);
      bindRng('#m54-pop-grn', '#m54-pop-grn-v', 'cameraGrain', Number, (v) => `${v}%`);
      bindChk('#m54-pop-ghost', 'ghostingPass');
      bindChk('#m54-pop-webgl', 'webglCurlPass');
      bindChk('#m54-pop-desk', 'deskBorder');

      bindChk('#m54-pop-hdink', 'useSeparateHeadingInk');
      modal.querySelector('#m54-pop-hdc')?.addEventListener('input', (e) => { cfg.headingInkColor = e.target.value; this.schedulePreviewRender(); });
      bindChk('#m54-pop-pgn', 'showHandPageNumbers');
      modal.querySelector('#m54-pop-hlc')?.addEventListener('input', (e) => { cfg.highlighterColor = e.target.value; this.schedulePreviewRender(); });
    }

    /**
     * Bảng Vẽ Nhanh Chữ Tay Trực Tiếp (Touch / Chuột) — vẽ từng chữ cái hoặc dấu thanh ngay trên màn hình,
     * lưu thẳng vào sampleProfile.glyphPool -> NFD ghép đủ 134 ký tự tiếng Việt bằng nét tay thật!
     */
    openQuickDrawGlyphPad(initialChar = null) {
      const forge = global.NoirHandwritingFontForge || NS.handwritingFontForge;
      const cfg = this.ensureCfg();
      const langPreset = forge?.getLanguageSheetPreset ? forge.getLanguageSheetPreset(cfg.handwritingLang || 'vi') : null;
      const baseSlots = Array.from(langPreset?.slots || forge?.COMPACT_45_VI_SLOTS || ['a','ă','â','b','c','d','đ','e','ê','g','h','i','k','l','m','n','o','ô','ơ','p','q','r','s','t','u','ư','v','x','y','´','`','̉','˜','.','0','1','2','3','4','5','6','7','8','9',',']);
      const upperPunctSlots = Array.from(forge?.EXTENDED_UPPER_PUNCT_SLOTS || ['A','Ă','Â','B','C','D','Đ','E','Ê','G','H','I','K','L','M','N','O','Ô','Ơ','P','Q','R','S','T','U','Ư','V','X','Y','?','!',':',';','-','(',')','/','%']);
      const toneLabels = forge?.TONE_MARK_SLOT_LABELS || {};
      // Nạp lười perfect_freehand & simplex_noise OSS cho nét bút bi thật mượt & biến thể hữu cơ
      try { NS.ossHub?.ensureLoaded?.('perfect_freehand')?.catch?.(() => {}); } catch (_ePf) {}
      try { NS.ossHub?.ensureLoaded?.('simplex_noise')?.catch?.(() => {}); } catch (_eSn) {}
      if (!cfg.sampleProfile) {
        cfg.sampleProfile = {
          mode: 'quick_draw',
          inkHex: cfg.inkColor || '#1b3fa0',
          slantDeg: Number(cfg.slantDeg) || 0,
          strokeThickness: Number(cfg.penThickness) || 1.0,
          scaleX: 1.0,
          hasLabeledGlyphs: true,
          useGlyphMixing: true,
          glyphPool: {},
          glyphSprites: {},
          vectorGlyphs: {},
          extractedGlyphCount: 0,
        };
      }
      const sp = cfg.sampleProfile;
      sp.glyphPool = sp.glyphPool || {};
      sp.glyphSprites = sp.glyphSprites || {};
      sp.vectorGlyphs = sp.vectorGlyphs || {};
      sp.hasLabeledGlyphs = true;
      sp.useGlyphMixing = true;
      cfg.useSampleProfile = true;

      let activeTab = 'core'; // 'core' (45 ô) | 'upper' (Chữ hoa & Dấu câu)
      let slots = baseSlots;
      if (initialChar && upperPunctSlots.includes(initialChar) && !baseSlots.includes(initialChar)) {
        activeTab = 'upper';
        slots = upperPunctSlots;
      }
      let curIdx = initialChar ? Math.max(0, slots.indexOf(initialChar)) : 0;
      let curVariant = 0; // Hỗ trợ 0, 1, 2 (tối đa 3 biến thể thật cho mỗi ký tự!)
      const PAD_SIZE = 260;
      const BASELINE_Y = 198; // khít đúng đường kẻ nét đứt bottom:62px

      let modal = document.getElementById('modal-m54-quickdraw-pad');
      if (modal) modal.remove();

      modal = document.createElement('div');
      modal.id = 'modal-m54-quickdraw-pad';
      modal.setAttribute('role', 'dialog');
      modal.setAttribute('aria-modal', 'true');
      modal.setAttribute('data-at-id', 'modal-m54-quickdraw-pad');
      modal.className = 'fixed inset-0 z-[2147483140] bg-black/80 backdrop-blur-sm flex items-center justify-center p-2.5 sm:p-5 overflow-y-auto';
      modal.style.zIndex = 'var(--z-studio-modal, 2147483140)';

      const drawVectorPreviewOnPad = (cctx, vecRec, inkHex, penThick) => {
        if (!vecRec || !Array.isArray(vecRec.strokes) || !vecRec.strokes.length) return;
        cctx.save();
        cctx.lineCap = 'round';
        cctx.lineJoin = 'round';
        cctx.strokeStyle = inkHex;
        cctx.fillStyle = inkHex;
        const baseW = Math.max(3.2, 5.2 * (Number(penThick) || 1));
        for (const stroke of vecRec.strokes) {
          if (!Array.isArray(stroke) || stroke.length < 1) continue;
          // Chấm đọng mực đầu nét bút bi
          const p0 = stroke[0];
          cctx.globalAlpha = 0.94;
          cctx.beginPath();
          cctx.arc(p0.x * PAD_SIZE, p0.y * PAD_SIZE, baseW * 0.56, 0, Math.PI * 2);
          cctx.fill();
          for (let i = 1; i < stroke.length; i++) {
            const a = stroke[i - 1];
            const b = stroke[i];
            const dist = Math.hypot((b.x - a.x) * PAD_SIZE, (b.y - a.y) * PAD_SIZE);
            const tRatio = i / Math.max(1, stroke.length - 1);
            const endTaper = tRatio < 0.12 ? 0.78 + tRatio * 1.8 : tRatio > 0.88 ? 0.78 + (1 - tRatio) * 1.8 : 1.0;
            const velFactor = Math.max(0.72, Math.min(1.12, 1.08 - dist * 0.015));
            cctx.lineWidth = Math.max(2.2, baseW * velFactor * endTaper * (b.p || 0.75) * 1.25);
            cctx.globalAlpha = Math.max(0.74, Math.min(1.0, (0.82 + 0.16 * velFactor) * (tRatio < 0.08 || tRatio > 0.92 ? 0.86 : 1.0)));
            cctx.beginPath();
            cctx.moveTo(a.x * PAD_SIZE, a.y * PAD_SIZE);
            cctx.lineTo(b.x * PAD_SIZE, b.y * PAD_SIZE);
            cctx.stroke();
          }
          // Chấm đọng mực nhẹ điểm dừng bút bi
          const pEnd = stroke[stroke.length - 1];
          cctx.globalAlpha = 0.95;
          cctx.beginPath();
          cctx.arc(pEnd.x * PAD_SIZE, pEnd.y * PAD_SIZE, baseW * 0.48, 0, Math.PI * 2);
          cctx.fill();
        }
        cctx.restore();
      };

      const renderPadInner = () => {
        slots = activeTab === 'upper' ? upperPunctSlots : baseSlots;
        if (curIdx >= slots.length) curIdx = 0;
        const ch = slots[curIdx];
        const doneCore = baseSlots.filter((c) => Boolean(sp.vectorGlyphs?.[c]?.length || sp.glyphPool[c]?.length)).length;
        const doneUpper = upperPunctSlots.filter((c) => Boolean(sp.vectorGlyphs?.[c]?.length || sp.glyphPool[c]?.length)).length;
        const lbl = toneLabels[ch] ? `${ch} (${toneLabels[ch]})` : ch;
        const existingVecVariants = Array.isArray(sp.vectorGlyphs?.[ch]) ? sp.vectorGlyphs[ch] : [];
        const variantCount = Math.max(existingVecVariants.length, (sp.glyphPool[ch] || []).length);

        modal.innerHTML = `
          <div class="my-auto w-full max-w-lg rounded-2xl border-2 border-emerald-400/60 bg-zinc-900 text-zinc-100 shadow-2xl overflow-hidden flex flex-col">
            <div class="px-4 py-3 border-b border-zinc-800 bg-emerald-950/60 flex items-center justify-between gap-2">
              <div class="min-w-0">
                <h3 class="text-sm font-bold text-emerald-300">✍️ Bảng Vẽ Chữ Tay Trực Tiếp (${doneCore}/${baseSlots.length} chữ cơ bản · ${doneUpper}/${upperPunctSlots.length} chữ hoa/dấu)</h3>
                <p class="text-[11px] text-zinc-300">Vẽ trực tiếp bằng ngón tay hoặc chuột, có thể lưu tối đa 3 kiểu viết khác nhau cho mỗi chữ để nhìn tự nhiên hơn!</p>
              </div>
              <button type="button" id="btn-m54-qd-close" data-at-expect="closes:#modal-m54-quickdraw-pad" class="px-3 py-1.5 min-h-[34px] rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs cursor-pointer shrink-0">✕ Đóng</button>
            </div>
            <div class="p-4 space-y-3 text-xs">
              <div class="flex items-center gap-1.5">
                <button type="button" id="btn-m54-qd-tab-core" class="flex-1 py-1.5 rounded-xl font-bold cursor-pointer border ${activeTab === 'core' ? 'border-emerald-400 bg-emerald-600 text-white' : 'border-zinc-700 bg-zinc-950 text-zinc-300'}">45 Chữ Thường &amp; Dấu (${doneCore}/45)</button>
                <button type="button" id="btn-m54-qd-tab-upper" class="flex-1 py-1.5 rounded-xl font-bold cursor-pointer border ${activeTab === 'upper' ? 'border-violet-400 bg-violet-600 text-white' : 'border-zinc-700 bg-zinc-950 text-zinc-300'}">Chữ Hoa &amp; Dấu Câu (${doneUpper}/${upperPunctSlots.length})</button>
              </div>
              <div class="flex items-center justify-between gap-2">
                <span class="text-zinc-300">Đang vẽ ký tự: <strong class="text-xl text-amber-300 ml-1">${escHtml(lbl)}</strong></span>
                <div class="flex items-center gap-1">
                  ${[0, 1, 2].map((vIdx) => {
                    const hasV = Boolean(existingVecVariants[vIdx] || sp.glyphPool[ch]?.[vIdx]);
                    return `<button type="button" data-qd-variant="${vIdx}" class="px-2 py-1 rounded-lg text-[10.5px] font-bold cursor-pointer border ${curVariant === vIdx ? 'border-amber-300 bg-amber-500 text-black' : hasV ? 'border-emerald-500/60 bg-emerald-950 text-emerald-200' : 'border-zinc-700 bg-zinc-950 text-zinc-400'}">Mẫu ${vIdx + 1}${hasV ? '✓' : ''}</button>`;
                  }).join('')}
                </div>
              </div>
              <div class="relative rounded-2xl border-2 border-cyan-500/50 bg-white overflow-hidden touch-none select-none mx-auto" style="width:260px;height:260px;">
                <div class="pointer-events-none absolute inset-0 flex items-center justify-center text-[110px] font-bold text-slate-200 select-none">${escHtml(ch)}</div>
                <div class="pointer-events-none absolute left-3 right-3 border-b border-dashed border-sky-400/80" style="bottom:62px;"></div>
                <div class="pointer-events-none absolute left-3 right-3 border-b border-dotted border-slate-300" style="top:86px;"></div>
                <canvas id="cv-m54-qd-canvas" width="260" height="260" class="relative z-10 w-full h-full cursor-crosshair"></canvas>
              </div>
              <div class="text-center text-[10.5px] text-zinc-400">Đã lưu <strong>${variantCount}</strong> mẫu cho ký tự "${escHtml(ch)}" · Mẹo: Vẽ 2–3 mẫu giúp chữ giống hệt viết tay thật!</div>
              <div class="flex flex-wrap items-center justify-center gap-2">
                <button type="button" id="btn-m54-qd-prev" class="px-3 py-2 min-h-[36px] rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-200 font-bold cursor-pointer">◀ Trước</button>
                <button type="button" id="btn-m54-qd-clear" class="px-3 py-2 min-h-[36px] rounded-xl bg-amber-950 hover:bg-amber-700 border border-amber-500/50 text-amber-200 font-bold cursor-pointer">🧹 Xóa vẽ lại</button>
                <button type="button" id="btn-m54-qd-save-next" class="px-4 py-2 min-h-[36px] rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold cursor-pointer shadow">✅ Lưu &amp; Chữ tiếp theo ▶</button>
              </div>
              <div class="flex flex-wrap gap-1 pt-2 border-t border-zinc-800 max-h-24 overflow-y-auto">
                ${slots.map((s, idx) => {
                  const cnt = Math.max((sp.vectorGlyphs?.[s] || []).length, (sp.glyphPool[s] || []).length);
                  return `<button type="button" data-qd-slot="${idx}" class="w-7 h-7 rounded-lg text-[11px] font-bold cursor-pointer border ${
                    idx === curIdx
                      ? 'border-amber-300 bg-amber-500 text-black'
                      : cnt > 0
                        ? 'border-emerald-500/60 bg-emerald-950/70 text-emerald-200'
                        : 'border-zinc-700 bg-zinc-950 text-zinc-400 hover:bg-zinc-800'
                  }">${escHtml(s)}</button>`;
                }).join('')}
              </div>
            </div>
          </div>`;

        const cv = modal.querySelector('#cv-m54-qd-canvas');
        const cctx = cv.getContext('2d', { willReadFrequently: true });
        const inkHex = cfg.inkColor || '#1b3fa0';
        const penThick = Number(cfg.penThickness) || 1;

        let recordedStrokes = [];
        let activeStroke = null;
        let drawing = false;
        let hasInk = false;

        // Nạp lại nét vẽ vector hoặc bitmap cũ của biến thể hiện tại (giữ nguyên đường baseline!)
        if (existingVecVariants[curVariant]?.strokes?.length) {
          recordedStrokes = JSON.parse(JSON.stringify(existingVecVariants[curVariant].strokes));
          drawVectorPreviewOnPad(cctx, existingVecVariants[curVariant], inkHex, penThick);
          hasInk = true;
        } else if (sp.glyphPool[ch]?.[curVariant]) {
          const prev = sp.glyphPool[ch][curVariant];
          const sc = Math.min(180 / Math.max(1, prev.width), 180 / Math.max(1, prev.height));
          const dw = prev.width * sc;
          const dh = prev.height * sc;
          cctx.drawImage(prev, (PAD_SIZE - dw) / 2, BASELINE_Y - dh * 0.88, dw, dh);
          hasInk = true;
        }

        const getPt = (ev) => {
          const r = cv.getBoundingClientRect();
          const x = Math.max(0, Math.min(PAD_SIZE, ((ev.clientX - r.left) / r.width) * PAD_SIZE));
          const y = Math.max(0, Math.min(PAD_SIZE, ((ev.clientY - r.top) / r.height) * PAD_SIZE));
          const p = ev.pressure && ev.pressure > 0 ? Math.max(0.35, Math.min(1.0, ev.pressure)) : 0.72;
          return { x: Number((x / PAD_SIZE).toFixed(4)), y: Number((y / PAD_SIZE).toFixed(4)), t: Date.now(), p: Number(p.toFixed(2)) };
        };

        const redrawLiveCanvas = () => {
          cctx.clearRect(0, 0, PAD_SIZE, PAD_SIZE);
          drawVectorPreviewOnPad(cctx, { strokes: recordedStrokes }, inkHex, penThick);
        };

        cv.addEventListener('pointerdown', (ev) => {
          drawing = true;
          hasInk = true;
          cv.setPointerCapture?.(ev.pointerId);
          const p = getPt(ev);
          activeStroke = [p];
          recordedStrokes.push(activeStroke);
          redrawLiveCanvas();
        });
        cv.addEventListener('pointermove', (ev) => {
          if (!drawing || !activeStroke) return;
          const evList = typeof ev.getCoalescedEvents === 'function' ? ev.getCoalescedEvents() : [ev];
          let added = false;
          for (const ce of (evList.length ? evList : [ev])) {
            const p = getPt(ce);
            const prev = activeStroke[activeStroke.length - 1];
            if (!prev || Math.hypot((p.x - prev.x) * PAD_SIZE, (p.y - prev.y) * PAD_SIZE) >= 1.4) {
              activeStroke.push(p);
              added = true;
            }
          }
          if (added) redrawLiveCanvas();
        });
        const endStroke = () => {
          drawing = false;
          activeStroke = null;
        };
        cv.addEventListener('pointerup', endStroke);
        cv.addEventListener('pointercancel', endStroke);

        const saveCurrentStroke = () => {
          const img = cctx.getImageData(0, 0, PAD_SIZE, PAD_SIZE).data;
          let minX = PAD_SIZE, minY = PAD_SIZE, maxX = 0, maxY = 0, cnt = 0;
          for (let y = 0; y < PAD_SIZE; y++) {
            for (let x = 0; x < PAD_SIZE; x++) {
              if (img[(y * PAD_SIZE + x) * 4 + 3] > 24) {
                if (x < minX) minX = x;
                if (x > maxX) maxX = x;
                if (y < minY) minY = y;
                if (y > maxY) maxY = y;
                cnt++;
              }
            }
          }
          if (cnt >= 6 && maxX >= minX && maxY >= minY) {
            const tw = maxX - minX + 8;
            const th = maxY - minY + 8;
            const tight = document.createElement('canvas');
            tight.width = tw;
            tight.height = th;
            tight.getContext('2d').drawImage(cv, Math.max(0, minX - 4), Math.max(0, minY - 4), tw, th, 0, 0, tw, th);
            if (!Array.isArray(sp.glyphPool[ch])) sp.glyphPool[ch] = [];
            sp.glyphPool[ch][curVariant] = tight;
            sp.glyphPool[ch] = sp.glyphPool[ch].filter(Boolean);
            sp.glyphSprites[ch] = sp.glyphPool[ch][0];

            if (recordedStrokes.length) {
              const nonEmpty = recordedStrokes.filter((s) => Array.isArray(s) && s.length > 0);
              if (nonEmpty.length) {
                const firstStroke = nonEmpty[0];
                const lastStroke = nonEmpty[nonEmpty.length - 1];
                const vecRec = {
                  strokes: nonEmpty,
                  baselineRatio: BASELINE_Y / PAD_SIZE,
                  inkBox: {
                    minX: minX / PAD_SIZE,
                    minY: minY / PAD_SIZE,
                    maxX: maxX / PAD_SIZE,
                    maxY: maxY / PAD_SIZE,
                  },
                  entryPoint: { x: firstStroke[0].x, y: firstStroke[0].y },
                  exitPoint: { x: lastStroke[lastStroke.length - 1].x, y: lastStroke[lastStroke.length - 1].y },
                };
                if (!Array.isArray(sp.vectorGlyphs[ch])) sp.vectorGlyphs[ch] = [];
                sp.vectorGlyphs[ch][curVariant] = vecRec;
                sp.vectorGlyphs[ch] = sp.vectorGlyphs[ch].filter(Boolean);
              }
            }

            sp._tintCache?.clear?.();
            sp.extractedGlyphCount = Object.keys(sp.glyphPool).length;
            this.markDirty();
          }
        };

        const closePad = () => {
          if (hasInk) saveCurrentStroke();
          modal.remove();
          this.renderWorkspace();
        };
        modal.querySelector('#btn-m54-qd-close')?.addEventListener('click', closePad);
        modal.querySelector('#btn-m54-qd-tab-core')?.addEventListener('click', () => {
          if (hasInk) saveCurrentStroke();
          activeTab = 'core';
          curIdx = 0;
          curVariant = 0;
          renderPadInner();
        });
        modal.querySelector('#btn-m54-qd-tab-upper')?.addEventListener('click', () => {
          if (hasInk) saveCurrentStroke();
          activeTab = 'upper';
          curIdx = 0;
          curVariant = 0;
          renderPadInner();
        });
        modal.querySelectorAll('[data-qd-variant]').forEach((b) => {
          b.addEventListener('click', () => {
            if (hasInk) saveCurrentStroke();
            curVariant = Number(b.getAttribute('data-qd-variant')) || 0;
            renderPadInner();
          });
        });
        modal.querySelector('#btn-m54-qd-clear')?.addEventListener('click', () => {
          cctx.clearRect(0, 0, PAD_SIZE, PAD_SIZE);
          recordedStrokes = [];
          activeStroke = null;
          hasInk = false;
        });
        modal.querySelector('#btn-m54-qd-prev')?.addEventListener('click', () => {
          if (hasInk) saveCurrentStroke();
          curIdx = (curIdx - 1 + slots.length) % slots.length;
          curVariant = 0;
          renderPadInner();
        });
        modal.querySelector('#btn-m54-qd-save-next')?.addEventListener('click', () => {
          saveCurrentStroke();
          curIdx = (curIdx + 1) % slots.length;
          curVariant = 0;
          renderPadInner();
        });
        modal.querySelectorAll('[data-qd-slot]').forEach((b) => {
          b.addEventListener('click', () => {
            if (hasInk) saveCurrentStroke();
            curIdx = Number(b.getAttribute('data-qd-slot')) || 0;
            curVariant = 0;
            renderPadInner();
          });
        });
      };

      document.body.appendChild(modal);
      NS.modalStack?.bringToFront?.(modal);
      renderPadInner();
    }

    async probeLocalWriteViTStatus() {
      try {
        const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
        const t = setTimeout(() => ctrl?.abort(), 1400);
        const res = await fetch('http://127.0.0.1:8765/health', { signal: ctrl?.signal });
        clearTimeout(t);
        if (res.ok) {
          const data = await res.json().catch(() => ({}));
          this.writeVitStatus = {
            online: true,
            writevitReady: Boolean(data?.writevit_ready),
            gpu: data?.gpu_name || 'Local Python OSS',
          };
        } else {
          this.writeVitStatus = { online: false };
        }
      } catch (_e) {
        this.writeVitStatus = { online: false };
      }
      const badge = document.getElementById('m54-writevit-status-badge');
      if (badge) {
        badge.textContent = this.writeVitStatus?.writevitReady
          ? `🟢 WriteViT Cục Bộ Sẵn Sàng (${this.writeVitStatus.gpu})`
          : this.writeVitStatus?.online
            ? '🟡 Server Cục Bộ đang chạy (Đang dùng NFD Mực Thật trên trình duyệt)'
            : '⚡ Chạy 100% Trình Duyệt (Mực Thật NFD · 0 cần cài đặt)';
      }
    }

    renderWorkspace() {
      const body = document.getElementById('mod54-studio-body');
      if (!body || !this.eng) return;
      const cfg = this.ensureCfg();
      const forge = global.NoirHandwritingFontForge || NS.handwritingFontForge;
      const curHwLang = cfg.handwritingLang || 'vi';
      const langPreset = forge?.getLanguageSheetPreset ? forge.getLanguageSheetPreset(curHwLang) : null;
      const allLangPresets = forge?.LANGUAGE_SHEET_PRESETS ? Object.values(forge.LANGUAGE_SHEET_PRESETS) : [];
      const slots45 = Array.from(langPreset?.slots || forge?.COMPACT_45_VI_SLOTS || ['a','ă','â','b','c','d','đ','e','ê','g','h','i','k','l','m','n','o','ô','ơ','p','q','r','s','t','u','ư','v','x','y','´','`','̉','˜','.','0','1','2','3','4','5','6','7','8','9',',']);
      const allFonts = [
        ...this.customFonts.map((f) => ({ family: f.family, label: f.label, customId: f.id })),
        ...this.eng.BUILTIN_FONTS.map((f) => ({ family: f.family, label: f.label, customId: null })),
      ];
      const sp = cfg.sampleProfile || null;
      const glyphPool = sp?.glyphPool || {};
      const tr = (s) => (typeof NS.i18n?.translateText === 'function' ? NS.i18n.translateText(String(s || '')) : String(s || ''));
      const captured45 = slots45.filter((ch) => Boolean(glyphPool[ch]?.length)).length;

      // ======================================================================
      // BƯỚC 1: CARD GRID 4 CỔNG NẠP NÉT CHỮ (NHẤN TỪNG CARD -> MỞ KHUNG NỔI)
      // ======================================================================
      const step1Html = `
        <div class="space-y-3" data-at-id="m54-step1-sample-panel">
          <div class="p-3 rounded-2xl border border-emerald-500/45 bg-emerald-950/20 space-y-3">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div class="text-xs sm:text-sm font-bold text-emerald-300">📌 Bước 1: Chọn Cách Tạo Nét Chữ Viết Tay Của Bạn</div>
                <p class="text-[11px] text-zinc-300 mt-0.5">Chọn 1 trong 4 cách đơn giản bên dưới: in tờ mẫu ra viết, vẽ thẳng lên màn hình, chụp 1 trang vở mẫu hoặc dùng kiểu chữ có sẵn.</p>
              </div>
              <span id="m54-writevit-status-badge" class="px-2.5 py-1 rounded-full bg-zinc-900 border border-emerald-500/40 text-[10.5px] font-bold text-emerald-200 whitespace-nowrap">⚡ Xử lý ngay trên máy (Không gửi ảnh ra ngoài)</span>
            </div>

            ${(this.loadedSampleFileName || this.loadedFontFileName) ? `
              <div class="p-2.5 rounded-xl border border-emerald-400/60 bg-emerald-950/45 text-[11.5px] text-emerald-100 flex flex-wrap items-center gap-2 font-bold" data-at-id="m54-loaded-files-banner">
                ${this.loadedSampleFileName ? `<span>📸 Đã nạp mẫu: <strong class="text-white">${escHtml(this.loadedSampleFileName)}</strong></span>` : ''}
                ${this.loadedFontFileName ? `<span>🔤 Kiểu chữ riêng: <strong class="text-white">${escHtml(this.loadedFontFileName)}</strong></span>` : ''}
              </div>
            ` : ''}

            <!-- CARD GRID 4 CỔNG NẠP HỒ SƠ NÉT CHỮ -->
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button type="button" id="btn-m54-card-105cell" data-at-id="m54-card-105cell" class="p-3.5 rounded-2xl border border-amber-400/60 bg-gradient-to-br from-amber-950/45 to-zinc-950 hover:border-amber-300 text-left space-y-1.5 cursor-pointer transition shadow">
                <div class="flex items-center justify-between gap-2">
                  <span class="text-xs font-bold text-amber-300">📋 1 · In Tờ Mẫu Giấy A4 (105 Ô)</span>
                  <span class="px-2 py-0.5 rounded-full bg-amber-500 text-zinc-950 text-[9.5px] font-bold">Giống thật nhất</span>
                </div>
                <p class="text-[11px] text-zinc-300 leading-snug">Tải tờ mẫu 105 ô về in ra giấy, viết chữ của bạn vào rồi chụp tải lên để chép giống nét thật.</p>
              </button>

              <button type="button" id="btn-m54-open-quickdraw" data-at-id="m54-card-quickdraw" class="p-3.5 rounded-2xl border border-emerald-400/55 bg-gradient-to-br from-emerald-950/45 to-zinc-950 hover:border-emerald-300 text-left space-y-1.5 cursor-pointer transition shadow">
                <div class="flex items-center justify-between gap-2">
                  <span class="text-xs font-bold text-emerald-300">✍️ 2 · Vẽ Thẳng Lên Màn Hình</span>
                  <span class="px-2 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/40 text-emerald-200 text-[9.5px] font-bold">${captured45}/${slots45.length} ô</span>
                </div>
                <p class="text-[11px] text-zinc-300 leading-snug">Vẽ thẳng nét chữ lên màn hình bằng ngón tay hoặc bút cảm ứng, không cần in giấy.</p>
              </button>

              <button type="button" id="btn-m54-card-1photo" data-at-id="m54-card-1photo" data-ai-prompt-cta="true" class="bi-ai-prompt-pulse p-3.5 rounded-2xl border-2 border-cyan-400/85 bg-gradient-to-br from-cyan-950/65 to-zinc-950 hover:border-cyan-200 text-left space-y-1.5 cursor-pointer transition shadow-lg">
                <div class="flex flex-wrap items-center justify-between gap-2">
                  <span class="text-xs font-bold text-cyan-200">📸 3 · Chụp 1 Trang Vở Mẫu</span>
                  <span class="px-2 py-0.5 rounded-full bg-cyan-400 text-zinc-950 text-[9.5px] font-extrabold">✨ Nhanh · Đề xuất</span>
                </div>
                <p class="text-[11px] text-zinc-200 leading-snug">Chụp 1 bức ảnh trang vở viết tay bất kỳ để máy tự học nét chữ, màu mực, độ nghiêng và bù đủ 100% chữ cái còn thiếu.</p>
              </button>

              <button type="button" id="btn-m54-card-fontvault" data-at-id="m54-card-fontvault" class="p-3.5 rounded-2xl border border-indigo-400/55 bg-gradient-to-br from-indigo-950/45 to-zinc-950 hover:border-indigo-300 text-left space-y-1.5 cursor-pointer transition shadow">
                <div class="flex items-center justify-between gap-2">
                  <span class="text-xs font-bold text-indigo-300">🔤 4 · Kho Kiểu Chữ &amp; Hồ Sơ Lưu</span>
                  <span class="px-2 py-0.5 rounded-full bg-indigo-500/20 border border-indigo-400/40 text-indigo-200 text-[9.5px] font-bold">Có sẵn</span>
                </div>
                <p class="text-[11px] text-zinc-300 leading-snug">Chọn nhanh 7 kiểu chữ viết tay đẹp có sẵn, tải kiểu chữ riêng hoặc mở lại mẫu đã lưu.</p>
              </button>
            </div>
          </div>

          <!-- TỜ MẪU 45 Ô 6 NGÔN NGỮ & LƯỚI PHỦ NHANH -->
          <details class="p-3 rounded-2xl border border-zinc-800 bg-zinc-950/85 space-y-2">
            <summary class="text-xs font-bold text-emerald-300 cursor-pointer select-none">🔍 Tờ Mẫu Nhanh 45 Ô (6 Ngôn Ngữ) &amp; Lưới Kiểm Tra Độ Phủ (${captured45}/${slots45.length})</summary>
            <div class="pt-2 space-y-2.5">
              <div class="flex flex-wrap items-center gap-1.5" data-at-id="m54-6lang-selector">
                <span class="text-[11px] font-bold text-amber-200 mr-1">🌐 Ngôn ngữ:</span>
                ${allLangPresets.map((lp) => `
                  <button type="button" data-m54-hw-lang="${escHtml(lp.code)}" class="px-2.5 py-1 min-h-[32px] rounded-xl text-[11px] font-bold cursor-pointer border transition ${
                    curHwLang === lp.code
                      ? 'border-amber-300 bg-amber-500 text-zinc-950 shadow'
                      : 'border-zinc-700 bg-zinc-900 text-zinc-200 hover:border-amber-400/60'
                  }">${lp.flag} ${escHtml(lp.code.toUpperCase())}</button>
                `).join('')}
              </div>
              <div class="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <button type="button" id="btn-m54-dl-compact45" class="px-2.5 py-2 min-h-[36px] rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-[11px] font-bold cursor-pointer">📋 Tải Tờ Mẫu ${slots45.length} Ô</button>
                <label data-at-id="mod54-upload-sample-image" class="px-2.5 py-2 min-h-[36px] inline-flex items-center justify-center rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white text-[11px] font-bold cursor-pointer">
                  📸 Nạp Ảnh / PDF 45 Ô
                  <input id="inp-m54-sample-img" type="file" accept=".png,.jpg,.jpeg,.webp,.pdf,image/*,application/pdf" class="hidden" />
                </label>
                <label class="px-2.5 py-2 min-h-[36px] inline-flex items-center justify-center rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-[11px] font-bold cursor-pointer">
                  + Nạp Font (.TTF/.OTF)
                  <input id="inp-m54-custom-font" type="file" accept=".ttf,.otf,.woff,.woff2,font/ttf,font/otf,font/woff,font/woff2,application/font-sfnt" class="hidden" />
                </label>
              </div>
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <select id="sel-m54-sample-mode" class="w-full px-2.5 py-1.5 rounded-xl bg-zinc-900 border border-zinc-700 text-xs font-bold text-zinc-100">
                  <option value="compact_45_vi" ${this.sampleMode === 'compact_45_vi' ? 'selected' : ''}>⭐ Tờ Mẫu 45 Ô (Lấy nét chữ thật)</option>
                  <option value="style_transfer" ${this.sampleMode === 'style_transfer' ? 'selected' : ''}>📄 Scan Trang Vở Tự Do</option>
                  <option value="guided_sheet_to_ttf" ${this.sampleMode === 'guided_sheet_to_ttf' ? 'selected' : ''}>📋 Bảng Mẫu 72 Chữ Việt</option>
                  <option value="signature_stamp" ${this.sampleMode === 'signature_stamp' ? 'selected' : ''}>✒️ Tách Chữ Ký riêng</option>
                </select>
                <select id="sel-m54-font" class="w-full px-2.5 py-1.5 rounded-xl bg-zinc-900 border border-zinc-700 text-xs font-bold text-zinc-100">
                  ${allFonts.map((f) => `<option value="${escHtml(f.family)}" ${cfg.fontFamily === f.family ? 'selected' : ''}>${escHtml(f.label)}</option>`).join('')}
                </select>
              </div>
              <div class="flex flex-wrap gap-1" id="m54-glyph-coverage-grid">
                ${slots45.map((ch) => {
                  const hasIt = Boolean(glyphPool[ch]?.length);
                  return `<button type="button" data-m54-draw-char="${escHtml(ch)}" class="w-7 h-7 rounded-lg text-[11px] font-bold cursor-pointer border transition ${hasIt ? 'border-emerald-400/70 bg-emerald-950/75 text-emerald-200' : 'border-zinc-700 bg-zinc-900 text-zinc-400'}">${escHtml(ch)}</button>`;
                }).join('')}
              </div>
              ${sp ? `
                <div class="flex flex-wrap items-center gap-3 pt-1 text-[11px]">
                  <label class="inline-flex items-center gap-1.5 cursor-pointer"><input id="chk-m54-use-sample" type="checkbox" ${cfg.useSampleProfile !== false ? 'checked' : ''} class="accent-cyan-400" /><span>Dùng nét chữ thật trên toàn bài</span></label>
                  ${sp.signatureStampDataUrl ? `<label class="inline-flex items-center gap-1.5 cursor-pointer"><input id="chk-m54-sig-stamp" type="checkbox" ${cfg.applySignatureStamp ? 'checked' : ''} class="accent-amber-400" /><span>Gắn chữ ký cuối trang</span></label>` : ''}
                  ${sp.synthesizedTtf?.blob ? `<button type="button" id="btn-m54-dl-synth-ttf" class="px-2.5 py-1 rounded-lg bg-emerald-600 text-white font-bold cursor-pointer">⬇️ Tải .TTF (${sp.synthesizedTtf.glyphCount} chữ)</button>` : ''}
                  <button type="button" id="btn-m54-clear-sample" class="px-2.5 py-1 rounded-lg bg-rose-950 text-rose-200 font-bold cursor-pointer">✕ Xóa mẫu</button>
                </div>
              ` : ''}
            </div>
          </details>

          <div class="flex justify-end">
            <button type="button" data-m54-goto-step="2" class="px-4 py-2.5 min-h-[40px] rounded-xl bg-amber-500 hover:bg-amber-400 text-zinc-950 font-bold text-xs cursor-pointer shadow">Tiếp sang Bước 2: Nhập văn bản &amp; Tùy chọn Card →</button>
          </div>
        </div>
      `;

      // ======================================================================
      // BƯỚC 2: TRÌNH SOẠN THẢO + CARD GRID 5 NHÓM TÙY CHỌN MỞ KHUNG NỔI CHI TIẾT
      // ======================================================================
      const step2Html = `
        <div class="space-y-3" data-at-id="m54-step2-text-settings-panel">
          <div class="p-3 rounded-2xl border border-amber-500/45 bg-amber-950/15 space-y-2">
            <div class="text-xs sm:text-sm font-bold text-amber-300">✍️ Bước 2A: Nhập Văn Bản &amp; Liên Kết Tài Liệu</div>
            <div class="flex flex-wrap items-center gap-1.5">
              <button type="button" id="btn-m54-ins-table" class="whitespace-nowrap px-2.5 py-1.5 min-h-[34px] rounded-xl bg-emerald-950/70 hover:bg-emerald-700 border border-emerald-500/45 text-emerald-200 font-bold text-[11px] cursor-pointer">+ Bảng vẽ tay</button>
              <button type="button" id="btn-m54-ins-head" class="whitespace-nowrap px-2.5 py-1.5 min-h-[34px] rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-100 font-bold text-[11px] cursor-pointer">+ Tiêu đề #</button>
              <button type="button" id="btn-m54-ins-hl" class="whitespace-nowrap px-2.5 py-1.5 min-h-[34px] rounded-xl bg-amber-950/70 hover:bg-amber-700 border border-amber-400/45 text-amber-200 font-bold text-[11px] cursor-pointer">+ Dạ quang ==...==</button>
              <button type="button" id="btn-m54-ins-strike" class="whitespace-nowrap px-2.5 py-1.5 min-h-[34px] rounded-xl bg-rose-950/60 hover:bg-rose-700 border border-rose-500/40 text-rose-200 font-bold text-[11px] cursor-pointer">+ Gạch sửa</button>
              <button type="button" id="btn-m54-pull-tab1" class="whitespace-nowrap px-2.5 py-1.5 min-h-[34px] rounded-xl bg-sky-950/70 hover:bg-sky-700 border border-sky-400/45 text-sky-200 font-bold text-[11px] cursor-pointer">📖 Lấy chương Tab 1</button>
              <label data-at-id="mod54-import-doc-btn" class="whitespace-nowrap inline-flex items-center px-2.5 py-1.5 min-h-[34px] rounded-xl bg-indigo-950/70 hover:bg-indigo-700 border border-indigo-400/45 text-indigo-200 font-bold text-[11px] cursor-pointer">
                📂 Nhập Word / PDF / TXT
                <input id="inp-m54-import-doc" type="file" accept=".txt,.md,.doc,.docx,.pdf,text/plain,application/msword,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document" class="hidden" />
              </label>
            </div>
            <input id="inp-m54-doc-title" type="text" value="${escHtml(this.docTitle)}" placeholder="Tên tệp PDF xuất ra..." class="w-full px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-700 text-xs font-bold text-amber-200" />
            <textarea id="ta-m54-content" rows="6" placeholder="Nhập hoặc dán bài cần chép tay vào đây..." class="w-full p-3 rounded-xl bg-zinc-950 border border-zinc-700 focus:border-amber-400 text-xs sm:text-sm text-zinc-100 leading-relaxed outline-none font-mono">${escHtml(this.text)}</textarea>
          </div>

          <!-- CARD GRID 5 NHÓM TÙY CHỌN (BẤM VÀO CARD -> MỞ KHUNG NỔI CHI TIẾT) -->
          <div class="p-3 rounded-2xl border border-sky-500/45 bg-sky-950/15 space-y-2.5 text-xs">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div class="text-xs sm:text-sm font-bold text-sky-300">🎛️ Bước 2B: Chỉnh Bút, Giấy &amp; Hiệu Ứng (Chạm từng ô để tùy chỉnh)</div>
              <button type="button" id="btn-m54-reroll-organic" class="px-2.5 py-1 min-h-[30px] rounded-lg bg-emerald-950/80 hover:bg-emerald-700 border border-emerald-400/50 text-emerald-200 text-[11px] font-bold cursor-pointer">🎲 Đổi nhẹ kiểu viết</button>
            </div>
            <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
              <button type="button" data-m54-opt-card="pen" data-at-id="m54-opt-card-pen" class="p-3 rounded-xl border border-amber-400/45 bg-zinc-950 hover:border-amber-300 text-left space-y-1 cursor-pointer">
                <div class="font-bold text-amber-300">🖋️ 1 · Ngòi Bút &amp; Mực</div>
                <div class="text-[10.5px] text-zinc-400">Ngòi ${cfg.nibSizeMm || 0.5}mm · ${Number(cfg.penThickness).toFixed(1)}x · <span class="inline-block w-2.5 h-2.5 rounded-full align-middle" style="background:${cfg.inkColor}"></span></div>
              </button>
              <button type="button" data-m54-opt-card="paper" data-at-id="m54-opt-card-paper" class="p-3 rounded-xl border border-violet-400/45 bg-zinc-950 hover:border-violet-300 text-left space-y-1 cursor-pointer">
                <div class="font-bold text-violet-300">📓 2 · Giấy &amp; Ô Ly VN</div>
                <div class="text-[10.5px] text-zinc-400">${escHtml((this.eng.PAPER_TYPES.find((x) => x.id === cfg.paperType)?.label || cfg.paperType).slice(0, 26))}</div>
              </button>
              <button type="button" data-m54-opt-card="kinematics" data-at-id="m54-opt-card-kinematics" class="p-3 rounded-xl border border-emerald-400/45 bg-zinc-950 hover:border-emerald-300 text-left space-y-1 cursor-pointer">
                <div class="font-bold text-emerald-300">✋ 3 · Nét Chữ Tự Nhiên</div>
                <div class="text-[10.5px] text-zinc-400">Nối chữ ${Math.round(Number(cfg.cursiveConnectionProb ?? 0.35) * 100)}% · Nghiêng ${Number(cfg.slantDeg || 0)}° · Tự nhiên ${cfg.jitterIntensity}%</div>
              </button>
              <button type="button" data-m54-opt-card="optics" data-at-id="m54-opt-card-optics" class="p-3 rounded-xl border border-teal-400/45 bg-zinc-950 hover:border-teal-300 text-left space-y-1 cursor-pointer">
                <div class="font-bold text-teal-300">📸 4 · Ánh Đèn &amp; Cong Gáy Vở</div>
                <div class="text-[10.5px] text-zinc-400">Đèn ${cfg.lightingStrength}% · Hằn mực ${cfg.ghostingPass !== false ? 'Bật' : 'Tắt'} · Cong gáy ${cfg.webglCurlPass !== false ? 'Bật' : 'Phẳng'}</div>
              </button>
              <button type="button" data-m54-opt-card="content" data-at-id="m54-opt-card-content" class="p-3 rounded-xl border border-sky-400/45 bg-zinc-950 hover:border-sky-300 text-left space-y-1 cursor-pointer sm:col-span-2 lg:col-span-2">
                <div class="font-bold text-sky-300">📖 5 · Tiêu Đề Đỏ, Đánh Số Trang &amp; Dạ Quang</div>
                <div class="text-[10.5px] text-zinc-400">Tiêu đề riêng: ${cfg.useSeparateHeadingInk ? 'Bật' : 'Tắt'} · Số trang: ${cfg.showHandPageNumbers ? 'Bật' : 'Tắt'}</div>
              </button>
            </div>

            <!-- THANH TRƯỢT NHANH TƯƠNG THÍCH NGAY BÊN DƯỚI (THU GỌN/MỞ) -->
            <details class="rounded-xl border border-zinc-800 bg-zinc-950/75 p-2.5">
              <summary class="font-bold text-zinc-300 cursor-pointer select-none">🎚️ Mở thanh chỉnh nhanh trực tiếp (Loại giấy, Cỡ chữ, Ngòi, Màu)</summary>
              <div class="pt-2.5 space-y-2.5">
                <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <label class="space-y-1 block"><div class="flex justify-between"><span>🖋️ Độ đậm nét:</span><span id="lbl-m54-thick" class="font-bold text-amber-300">${Number(cfg.penThickness).toFixed(1)}x</span></div><input id="rng-m54-thick" type="range" min="5" max="25" value="${Math.round(cfg.penThickness * 10)}" class="w-full accent-amber-400" /></label>
                  <label class="space-y-1 block"><div class="flex justify-between"><span>🔠 Cỡ chữ:</span><span id="lbl-m54-fsize" class="font-bold text-amber-300">${cfg.fontSize}px</span></div><input id="rng-m54-fsize" type="range" min="18" max="48" value="${cfg.fontSize}" class="w-full accent-amber-400" /></label>
                  <label class="space-y-1 block"><div class="flex justify-between"><span>📐 Độ nghiêng:</span><span id="lbl-m54-slant" class="font-bold text-cyan-300">${Number(cfg.slantDeg || 0)}°</span></div><input id="rng-m54-slant" type="range" min="-18" max="24" value="${Number(cfg.slantDeg || 0)}" class="w-full accent-cyan-400" /></label>
                  <label class="space-y-1 block"><div class="flex justify-between"><span>✨ Độ tự nhiên:</span><span id="lbl-m54-jitter" class="font-bold text-emerald-300">${cfg.jitterIntensity}%</span></div><input id="rng-m54-jitter" type="range" min="0" max="100" value="${cfg.jitterIntensity}" class="w-full accent-emerald-400" /></label>
                  <label class="space-y-1 block"><div class="flex justify-between"><span>↕️ Giãn dòng:</span><span id="lbl-m54-lspace" class="font-bold text-amber-300">${cfg.lineSpacing}px</span></div><input id="rng-m54-lspace" type="range" min="32" max="68" value="${cfg.lineSpacing}" class="w-full accent-amber-400" /></label>
                  <label class="space-y-1 block"><div class="flex justify-between"><span>📏 Chữ sát dòng kẻ:</span><span id="lbl-m54-base" class="font-bold text-amber-300">${cfg.baselineOffset}px</span></div><input id="rng-m54-base" type="range" min="-16" max="14" value="${cfg.baselineOffset}" class="w-full accent-amber-400" /></label>
                </div>
                <div class="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <select id="sel-m54-pressure" class="px-2.5 py-1.5 rounded-xl bg-zinc-900 border border-zinc-700 text-xs font-bold">${(this.eng.PEN_PRESSURE_MODES || []).map((pm) => `<option value="${escHtml(pm.id)}" ${(cfg.penPressure || 'normal') === pm.id ? 'selected' : ''}>${escHtml(pm.label)}</option>`).join('')}</select>
                  <select id="sel-m54-penstyle" class="px-2.5 py-1.5 rounded-xl bg-zinc-900 border border-zinc-700 text-xs font-bold">${(this.eng.PEN_STYLES || []).map((ps) => `<option value="${escHtml(ps.id)}" ${(cfg.penStyle || 'ballpoint') === ps.id ? 'selected' : ''}>${escHtml(ps.label)}</option>`).join('')}</select>
                  <select id="sel-m54-paper" class="px-2.5 py-1.5 rounded-xl bg-zinc-900 border border-zinc-700 text-xs font-bold">${this.eng.PAPER_TYPES.map((pt) => `<option value="${pt.id}" ${cfg.paperType === pt.id ? 'selected' : ''}>${escHtml(pt.label)}</option>`).join('')}</select>
                </div>
              </div>
            </details>
          </div>

          <div class="flex items-center justify-between gap-2">
            <button type="button" data-m54-goto-step="1" class="px-3.5 py-2 min-h-[38px] rounded-xl border border-zinc-700 bg-zinc-900 hover:bg-zinc-800 text-zinc-200 font-bold text-xs cursor-pointer">← Quay lại Bước 1</button>
            <button type="button" data-m54-goto-step="3" class="px-4 py-2.5 min-h-[40px] rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs cursor-pointer shadow">Tiếp sang Bước 3: Xuất PDF 300 DPI →</button>
          </div>
        </div>
      `;

      // ======================================================================
      // BƯỚC 3: XUẤT PDF VIẾT TAY SIÊU NÉT & LƯU DỰ ÁN / BỘ CHỮ
      // ======================================================================
      const savedGalleryHtml = NS.docVault?.renderProjectsGalleryHtml
        ? NS.docVault.renderProjectsGalleryHtml(this.savedProjects, {
            studioId: 'dangluoicheptay',
            maxItems: 6,
            emptyText: 'Chưa có bài viết tay nào lưu trong Kho. Bấm "💾 Lưu Dự Án" để mở lại làm tiếp bất cứ lúc nào!',
          })
        : '';
      const step3Html = `
        <div class="space-y-3" data-at-id="m54-step3-export-panel">
          <div class="p-3.5 rounded-2xl border border-emerald-500/50 bg-emerald-950/20 space-y-3">
            <div>
              <div class="text-xs sm:text-sm font-bold text-emerald-300">📤 Bước 3: Xuất File PDF Chữ Viết Tay &amp; Lưu Dự Án</div>
              <p class="text-[11px] text-zinc-300 mt-0.5">Kiểm tra bản xem trước bên cạnh (hoặc bấm "👁️ Xem trang viết tay" trên điện thoại) rồi chọn định dạng xuất.</p>
            </div>
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button type="button" id="btn-m54-exp-pdf" data-at-id="m54-exp-pdf-150" class="py-3 px-3 min-h-[42px] rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs cursor-pointer shadow-lg">⬇️ Xuất PDF Nhanh (Gọn nhẹ)</button>
              <button type="button" id="btn-m54-exp-pdf-300" data-at-id="m54-exp-pdf-300" class="py-3 px-3 min-h-[42px] rounded-xl bg-amber-600 hover:bg-amber-500 text-white font-bold text-xs cursor-pointer shadow-lg">🖨️ Xuất PDF Siêu Nét (Để in giấy)</button>
              <button type="button" id="btn-m54-save-scam" class="py-2.5 px-3 min-h-[38px] rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-zinc-950 font-bold text-xs cursor-pointer shadow-lg">💾 Lưu Dự Án / PDF Vào Kho</button>
              <button type="button" id="btn-m54-exp-jpg" class="py-2.5 px-3 min-h-[38px] rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-bold text-xs cursor-pointer">🖼️ Tải Trang Hiện Tại (.JPG)</button>
              <button type="button" id="btn-m54-exp-zip" class="py-2.5 px-3 min-h-[38px] rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs cursor-pointer">📦 Tải Tất Cả Trang Ảnh (.ZIP)</button>
              <button type="button" id="btn-m54-exp-long" class="py-2.5 px-3 min-h-[38px] rounded-xl bg-violet-600 hover:bg-violet-500 text-white font-bold text-xs cursor-pointer">📜 Ghép 1 Ảnh Dài (.PNG)</button>
              <button type="button" id="btn-m54-print" class="py-2.5 px-3 min-h-[38px] rounded-xl bg-teal-700 hover:bg-teal-600 text-white font-bold text-xs cursor-pointer sm:col-span-2">🖨️ In Ngay (Khổ A4)</button>
            </div>
          </div>

          <div class="p-3 rounded-2xl border border-zinc-800 bg-zinc-950/80 space-y-2">
            <div class="flex items-center justify-between gap-2">
              <span class="text-xs font-bold text-amber-200">📂 Dự Án Viết Tay Đã Lưu (${this.savedProjects.length})</span>
              <button type="button" id="btn-m54-save-pdf-vault" class="px-2.5 py-1 rounded-lg bg-emerald-950 hover:bg-emerald-700 border border-emerald-500/45 text-emerald-200 text-[11px] font-bold cursor-pointer">📕 Lưu bản PDF vào Kho</button>
            </div>
            <div id="m54-saved-projects-host">${savedGalleryHtml}</div>
          </div>

          <div class="flex justify-start">
            <button type="button" data-m54-goto-step="2" class="px-3.5 py-2 min-h-[38px] rounded-xl border border-zinc-700 bg-zinc-900 hover:bg-zinc-800 text-zinc-200 font-bold text-xs cursor-pointer">← Quay lại Bước 2 (Sửa văn bản / nét bút)</button>
          </div>
        </div>
      `;

      const isMobileMode = this.isMobileFluidLayout();
      const layoutBtn = document.getElementById('btn-mod54-layout-toggle');
      if (layoutBtn) layoutBtn.textContent = isMobileMode ? '🖥️ 2 Cột' : '📱 Gọn';

      const showEditorCol = !isMobileMode || this.mobileTab === 'edit';
      const showPreviewCol = !isMobileMode || this.mobileTab === 'preview';
      const activeStepHtml = this.activeStep === 1 ? step1Html : this.activeStep === 2 ? step2Html : step3Html;

      body.innerHTML = `
        <div class="max-w-[1380px] mx-auto space-y-3 pb-10">
          <!-- THANH 3 BƯỚC HƯỚNG DẪN RÕ RÀNG (CHẠM CHUYỂN TỨC THÌ) -->
          <div class="grid grid-cols-3 gap-1.5 sm:gap-2.5 p-1.5 rounded-2xl bg-zinc-900 border border-zinc-800 shadow" data-at-id="m54-3step-nav">
            ${[
              { n: 1, icon: '📥', title: tr('Bước 1: Nạp Mẫu'), sub: tr(`${captured45}/45 chữ thật`) },
              { n: 2, icon: '✍️', title: tr('Bước 2: Văn Bản & Bút'), sub: `${cfg.fontSize}px · ${Number(cfg.penThickness).toFixed(1)}x` },
              { n: 3, icon: '📤', title: tr('Bước 3: Xuất PDF'), sub: tr(`${this.renderedCanvases.length || 1} trang A4`) },
            ]
              .map(
                (st) => `
              <button type="button" data-m54-goto-step="${st.n}" class="p-2 sm:p-2.5 rounded-xl border text-left transition cursor-pointer ${
                this.activeStep === st.n
                  ? 'border-emerald-400 bg-emerald-600/25 text-emerald-100 shadow'
                  : 'border-zinc-800 bg-zinc-950/70 text-zinc-300 hover:border-zinc-600'
              }">
                <div class="text-[11px] sm:text-xs font-bold truncate">${st.icon} ${st.title}</div>
                <div class="text-[10px] text-zinc-400 truncate hidden sm:block">${st.sub}</div>
              </button>`
              )
              .join('')}
          </div>

          ${isMobileMode ? `
            <div class="grid grid-cols-2 gap-1.5 p-1 rounded-2xl bg-zinc-900 border border-zinc-800 sticky top-0 z-20 shadow-lg">
              <button type="button" id="btn-m54-mtab-edit" class="py-2.5 min-h-[40px] rounded-xl text-xs font-bold cursor-pointer transition ${this.mobileTab === 'edit' ? 'bg-amber-500 text-black shadow' : 'text-zinc-300 hover:bg-zinc-800'}">✏️ Thiết lập (Bước ${this.activeStep})</button>
              <button type="button" id="btn-m54-mtab-preview" class="py-2.5 min-h-[40px] rounded-xl text-xs font-bold cursor-pointer transition ${this.mobileTab === 'preview' ? 'bg-emerald-500 text-black shadow' : 'text-zinc-300 hover:bg-zinc-800'}">👁️ Xem trang viết tay</button>
            </div>
          ` : ''}

          <div class="${isMobileMode ? 'space-y-3' : 'grid grid-cols-1 lg:grid-cols-12 gap-4 items-start'}">
            <!-- CỘT TRÁI: GIAO DIỆN TỪNG BƯỚC (1 → 2 → 3) -->
            <div class="${isMobileMode ? (showEditorCol ? 'block' : 'hidden') : 'lg:col-span-6'} space-y-2.5">
              ${activeStepHtml}
            </div>

            <!-- CỘT PHẢI: KHUNG XEM TRƯỚC TRANG VIẾT TAY THẬT TRỰC TIẾP (0 Ô VUÔNG LỖI) -->
            <div class="${isMobileMode ? (showPreviewCol ? 'block' : 'hidden') : 'lg:col-span-6 lg:sticky lg:top-1'} rounded-2xl border border-zinc-800 bg-zinc-900/85 p-3 space-y-2.5">
              <div class="noir-m-scroll-x flex items-center justify-between gap-2 text-xs pb-2 border-b border-zinc-800 overflow-x-auto flex-nowrap">
                <div class="flex items-center gap-1.5 shrink-0">
                  <button type="button" id="btn-m54-prev-pg" class="px-3 py-1.5 min-h-[34px] rounded-lg bg-zinc-800 hover:bg-zinc-700 font-bold cursor-pointer">◀</button>
                  <span id="mod54-preview-page-info" class="px-2 font-bold text-amber-300 whitespace-nowrap">${escHtml(tr('Trang 1 / 1'))}</span>
                  <button type="button" id="btn-m54-next-pg" class="px-3 py-1.5 min-h-[34px] rounded-lg bg-zinc-800 hover:bg-zinc-700 font-bold cursor-pointer">▶</button>
                </div>
                <div class="flex items-center gap-1.5 shrink-0">
                  <button type="button" id="btn-m54-zout" class="px-2.5 py-1.5 min-h-[34px] rounded-lg bg-zinc-800 hover:bg-zinc-700 font-bold cursor-pointer">➖</button>
                  <span id="mod54-zoom-lbl" class="text-[11px] font-bold text-emerald-300 w-10 text-center">${this.previewZoom}%</span>
                  <button type="button" id="btn-m54-zin" class="px-2.5 py-1.5 min-h-[34px] rounded-lg bg-zinc-800 hover:bg-zinc-700 font-bold cursor-pointer">➕</button>
                  <button type="button" id="btn-m54-force-render" class="px-3 py-1.5 min-h-[34px] rounded-lg bg-emerald-700 hover:bg-emerald-600 text-white font-bold cursor-pointer whitespace-nowrap">🔄 Vẽ lại</button>
                </div>
              </div>
              <div id="mod54-preview-img-host" class="w-full ${isMobileMode ? 'min-h-[55dvh]' : 'max-h-[66dvh]'} overflow-auto rounded-xl bg-zinc-950 border border-zinc-800 p-2 sm:p-3"></div>
              <div id="mod54-preview-thumbs" class="flex items-center gap-2 overflow-x-auto pb-1"></div>
            </div>
          </div>
        </div>
      `;

      body.querySelectorAll('[data-m54-goto-step]').forEach((b) => {
        b.addEventListener('click', () => {
          this.activeStep = Math.max(1, Math.min(3, Number(b.getAttribute('data-m54-goto-step')) || 1));
          this.mobileTab = 'edit';
          this.renderWorkspace();
        });
      });
      body.querySelector('#btn-m54-mtab-edit')?.addEventListener('click', () => {
        this.mobileTab = 'edit';
        this.renderWorkspace();
      });
      body.querySelector('#btn-m54-mtab-preview')?.addEventListener('click', () => {
        this.mobileTab = 'preview';
        this.renderWorkspace();
      });

      this.bindWorkspaceEvents(body, ['export', 'content', 'font', 'ink_jitter', 'paper', 'lighting_scan'], false);
      this.refreshPreviewNow();
      if (this.activeStep === 1 && !this.writeVitStatus) {
        this.probeLocalWriteViTStatus().catch(() => {});
      }
      try { NS.i18n?.translateElement?.(document.getElementById('modal-mod54-dangluoicheptay')); } catch (_e) {}
    }

    bindWorkspaceEvents(body, allClusterIds, allExpanded) {
      const cfg = this.cfg;

      body.querySelector('#btn-m54-toggle-all')?.addEventListener('click', () => {
        if (allExpanded) this.openClusters.clear();
        else allClusterIds.forEach((id) => this.openClusters.add(id));
        this.renderWorkspace();
      });
      body.querySelectorAll('[data-m54-toggle]').forEach((b) => {
        b.addEventListener('click', () => {
          const cid = b.getAttribute('data-m54-toggle');
          if (this.openClusters.has(cid)) this.openClusters.delete(cid);
          else this.openClusters.add(cid);
          this.renderWorkspace();
        });
      });

      // Cụm 1: Nội dung & chèn nhanh
      const ta = body.querySelector('#ta-m54-content');
      const insertSnippet = (snippet) => {
        if (!ta) return;
        const pos = ta.selectionStart ?? ta.value.length;
        ta.value = ta.value.slice(0, pos) + snippet + ta.value.slice(pos);
        this.text = ta.value;
        this.schedulePreviewRender();
        ta.focus();
      };
      ta?.addEventListener('input', () => { this.text = ta.value; this.markDirty(); this.schedulePreviewRender(); });
      body.querySelector('#inp-m54-doc-title')?.addEventListener('input', (ev) => { this.docTitle = ev.target.value; this.markDirty(); });
      body.querySelector('#btn-m54-ins-table')?.addEventListener('click', () => {
        insertSnippet('\n| Cột 1 | Cột 2 | Cột 3 |\n| --- | --- | --- |\n| Dữ liệu A | Dữ liệu B | Dữ liệu C |\n');
      });
      body.querySelector('#btn-m54-ins-head')?.addEventListener('click', () => insertSnippet('\n# Tiêu đề mục mới\n'));
      body.querySelector('#btn-m54-ins-hl')?.addEventListener('click', () => insertSnippet(' ==đoạn tô dạ quang== '));
      body.querySelector('#btn-m54-ins-strike')?.addEventListener('click', () => insertSnippet(' ~~chữ gạch bỏ~~ '));
      body.querySelector('#btn-m54-pull-tab1')?.addEventListener('click', () => {
        this.pullChapterFromTab1();
      });
      body.querySelector('#inp-m54-import-doc')?.addEventListener('change', async (ev) => {
        const f = ev.target.files?.[0];
        ev.target.value = '';
        if (!f) return;
        await this.handleDocumentFileUpload(f);
      });

      // Cụm 2: Font, Pen Style (perfect-freehand), Ảnh mẫu chữ viết tay & Font riêng (opentype.js)
      body.querySelector('#btn-m54-upgrade-oss')?.addEventListener('click', () => {
        this.promptHandwritingOssUpgrade('giả nét chữ viết tay thật & tách nền ảnh mẫu đẹp hơn', ['perfect_freehand', 'opentype_js', 'opencv_js'], () => this.renderWorkspace());
      });
      body.querySelector('#sel-m54-font')?.addEventListener('change', (ev) => { cfg.fontFamily = ev.target.value; this.refreshPreviewNow(); });
      body.querySelector('#sel-m54-penstyle')?.addEventListener('change', (ev) => { cfg.penStyle = ev.target.value || 'ballpoint'; this.refreshPreviewNow(); });
      body.querySelector('#sel-m54-sample-mode')?.addEventListener('change', (ev) => { this.sampleMode = ev.target.value || 'style_transfer'; });
      body.querySelector('#inp-m54-sample-img')?.addEventListener('change', async (ev) => {
        const f = ev.target.files?.[0];
        ev.target.value = '';
        if (!f) return;
        await this.handleSampleImageUpload(f, this.sampleMode);
      });
      body.querySelector('#btn-m54-clear-sample')?.addEventListener('click', () => {
        // v221: Xóa sạch hoàn toàn sampleProfile, morphoDNA, skeletonMap & nhãn mẫu cũ (0% rò rỉ sang mẫu sau!)
        cfg.sampleProfile = null;
        cfg.morphoDNA = null;
        cfg.useSampleProfile = false;
        cfg.applySignatureStamp = false;
        cfg._cachedSigImg = null;
        this.sampleProfile = null;
        this.loadedSampleFileName = '';
        this.markDirty();
        this.renderWorkspace();
      });
      body.querySelector('#chk-m54-use-sample')?.addEventListener('change', (ev) => {
        cfg.useSampleProfile = Boolean(ev.target.checked);
        this.refreshPreviewNow();
      });
      body.querySelector('#chk-m54-sig-stamp')?.addEventListener('change', (ev) => {
        cfg.applySignatureStamp = Boolean(ev.target.checked);
        this.refreshPreviewNow();
      });
      body.querySelector('#chk-m54-ot-jitter')?.addEventListener('change', (ev) => {
        cfg.useOpentypeVectorJitter = Boolean(ev.target.checked);
        this.refreshPreviewNow();
      });
      body.querySelector('#inp-m54-custom-font')?.addEventListener('change', async (ev) => {
        const f = ev.target.files?.[0];
        ev.target.value = '';
        if (!f) return;
        await this.handleCustomFontUpload(f);
      });
      body.querySelectorAll('[data-m54-del-font]').forEach((b) => {
        b.addEventListener('click', async () => {
          const id = b.getAttribute('data-m54-del-font');
          await this.eng.customFontVault.deleteFont(id);
          this.customFonts = await this.eng.customFontVault.listFonts();
          if (!this.customFonts.some((x) => x.family === cfg.fontFamily) && cfg.fontFamily.startsWith('DangLuoiCustom_')) {
            cfg.fontFamily = 'Patrick Hand';
          }
          this.renderWorkspace();
        });
      });
      // Chọn ngôn ngữ mẫu chữ tay (6 ngôn ngữ)
      body.querySelectorAll('[data-m54-hw-lang]').forEach((b) => {
        b.addEventListener('click', () => {
          cfg.handwritingLang = b.getAttribute('data-m54-hw-lang') || 'vi';
          if (cfg.handwritingLang === 'zh-CN' || cfg.handwritingLang === 'zh-TW') {
            try { NS.ossHub?.ensureLoaded?.('hanzi_writer')?.catch?.(() => {}); } catch (_eHz) {}
          }
          this.renderWorkspace();
        });
      });

      // Thanh trượt Live Preview tức thì (không phá DOM mất con trỏ khi kéo trượt!)
      const bindLiveRange = (id, lblId, applyVal, fmtVal) => {
        const inp = body.querySelector(id);
        if (!inp) return;
        const onUpdate = () => {
          const v = applyVal(inp.value);
          const lbl = lblId ? body.querySelector(lblId) : null;
          if (lbl && fmtVal) lbl.textContent = fmtVal(v);
          this.schedulePreviewRender();
        };
        inp.addEventListener('input', onUpdate);
        inp.addEventListener('change', () => {
          applyVal(inp.value);
          this.refreshPreviewNow();
        });
      };
      bindLiveRange('#rng-m54-fsize', '#lbl-m54-fsize', (v) => (cfg.fontSize = Number(v) || 30), (v) => `${v}px`);
      bindLiveRange('#rng-m54-thick', '#lbl-m54-thick', (v) => {
        const val = (Number(v) || 10) / 10;
        cfg.penThickness = val;
        if (cfg.morphoDNA) cfg.morphoDNA.strokeWeightScale = val;
        if (cfg.sampleProfile?.morphoDNA) cfg.sampleProfile.morphoDNA.strokeWeightScale = val;
        return val;
      }, (v) => `${v.toFixed(1)}x`);
      bindLiveRange('#rng-m54-slant', '#lbl-m54-slant', (v) => {
        const val = Number(v) || 0;
        cfg.slantDeg = val;
        if (cfg.morphoDNA) cfg.morphoDNA.slantDeg = val;
        if (cfg.sampleProfile) {
          cfg.sampleProfile.slantDeg = val;
          if (cfg.sampleProfile.morphoDNA) cfg.sampleProfile.morphoDNA.slantDeg = val;
        }
        return val;
      }, (v) => `${v}°`);
      bindLiveRange('#rng-m54-jitter', '#lbl-m54-jitter', (v) => {
        const val = Number(v) || 0;
        cfg.jitterIntensity = val;
        const mess = Math.max(0.05, Math.min(0.95, val / 100));
        if (cfg.morphoDNA) cfg.morphoDNA.messiness = mess;
        if (cfg.sampleProfile?.morphoDNA) cfg.sampleProfile.morphoDNA.messiness = mess;
        return val;
      }, (v) => `${v}%`);
      bindLiveRange('#rng-m54-lspacing', '#lbl-m54-lspacing', (v) => {
        const val = Number(v) || 0;
        cfg.letterSpacing = val;
        const sc = Math.max(0.72, Math.min(1.35, 0.96 + val * 0.04));
        if (cfg.morphoDNA) cfg.morphoDNA.letterSpacingScale = sc;
        if (cfg.sampleProfile?.morphoDNA) cfg.sampleProfile.morphoDNA.letterSpacingScale = sc;
        return val;
      }, (v) => `${v}px`);
      bindLiveRange('#rng-m54-lspace', '#lbl-m54-lspace', (v) => (cfg.lineSpacing = Number(v) || 46), (v) => `${v}px`);
      bindLiveRange('#rng-m54-base', '#lbl-m54-base', (v) => (cfg.baselineOffset = Number(v) || 0), (v) => `${v}px`);

      body.querySelector('#sel-m54-pressure')?.addEventListener('change', (ev) => {
        cfg.penPressure = ev.target.value || 'normal';
        this.refreshPreviewNow();
      });
      body.querySelector('#btn-m54-reroll-organic')?.addEventListener('click', () => {
        cfg.seed = Math.floor(Date.now() % 100000000);
        this.refreshPreviewNow();
        this.toast('🎲 Đã tạo biến thể nét chữ tự nhiên mới trên toàn trang!', 'info', 2000);
      });
      body.querySelectorAll('[data-m54-paper-color]').forEach((b) => {
        b.addEventListener('click', () => {
          cfg.paperColorHex = b.getAttribute('data-m54-paper-color') || '#fdfbf2';
          this.renderWorkspace();
        });
      });
      body.querySelector('#inp-m54-paper-custom')?.addEventListener('input', (ev) => {
        cfg.paperColorHex = ev.target.value;
        this.schedulePreviewRender();
      });

      body.querySelector('#btn-m54-card-105cell')?.addEventListener('click', () => this.openFloating105CellModal());
      body.querySelector('#btn-m54-card-1photo')?.addEventListener('click', () => this.openFloating1PhotoStyleModal());
      body.querySelector('#btn-m54-card-fontvault')?.addEventListener('click', () => this.openFloatingFontVaultModal());
      body.querySelectorAll('[data-m54-opt-card]').forEach((cardBtn) => {
        cardBtn.addEventListener('click', () => {
          const gid = cardBtn.getAttribute('data-m54-opt-card');
          if (gid) this.openFloatingStep2OptionModal(gid);
        });
      });

      body.querySelector('#btn-m54-open-quickdraw')?.addEventListener('click', () => this.openQuickDrawGlyphPad(null));
      body.querySelectorAll('[data-m54-draw-char]').forEach((b) => {
        b.addEventListener('click', () => {
          const ch = b.getAttribute('data-m54-draw-char') || null;
          this.openQuickDrawGlyphPad(ch);
        });
      });
      body.querySelector('#btn-m54-dl-compact45')?.addEventListener('click', () => {
        const forge = global.NoirHandwritingFontForge || NS.handwritingFontForge;
        const langCode = cfg.handwritingLang || 'vi';
        const preset = forge?.getLanguageSheetPreset ? forge.getLanguageSheetPreset(langCode) : null;
        const sheetCv = forge?.generateLanguageSheetCanvas
          ? forge.generateLanguageSheetCanvas(langCode)
          : forge?.generateCompact45VietnameseSheetCanvas?.();
        if (!sheetCv) return;
        sheetCv.toBlob((bl) => {
          if (bl) this.downloadBlob(bl, preset?.fileName || 'To_Mau_Chu_Viet_Tay_A4.png');
          this.toast(`📋 Đã tải tờ mẫu ${preset?.label || '45 ô'} A4! Viết tay vào các ô rồi chụp nạp lên ở Bước 1.`, 'success', 4800);
        }, 'image/png');
      });

      // Cụm 3: Màu mực & Human Jitter
      body.querySelectorAll('[data-m54-ink]').forEach((b) => b.addEventListener('click', () => { cfg.inkColor = b.getAttribute('data-m54-ink'); this.renderWorkspace(); }));
      body.querySelector('#inp-m54-ink-custom')?.addEventListener('input', (ev) => { cfg.inkColor = ev.target.value; this.schedulePreviewRender(); });
      body.querySelector('#chk-m54-head-ink')?.addEventListener('change', (ev) => { cfg.useSeparateHeadingInk = Boolean(ev.target.checked); this.refreshPreviewNow(); });
      body.querySelector('#inp-m54-head-color')?.addEventListener('input', (ev) => { cfg.headingInkColor = ev.target.value; this.schedulePreviewRender(); });
      body.querySelector('#inp-m54-hl-color')?.addEventListener('input', (ev) => { cfg.highlighterColor = ev.target.value; this.schedulePreviewRender(); });
      body.querySelector('#chk-m54-rough-tbl')?.addEventListener('change', (ev) => { cfg.roughTableLines = Boolean(ev.target.checked); this.refreshPreviewNow(); });
      body.querySelector('#chk-m54-auto-strike')?.addEventListener('change', (ev) => { cfg.autoMistakeStrike = Boolean(ev.target.checked); this.refreshPreviewNow(); });

      // Cụm 4: Kiểu giấy
      body.querySelector('#sel-m54-paper')?.addEventListener('change', (ev) => { cfg.paperType = ev.target.value; this.refreshPreviewNow(); });
      body.querySelector('#inp-m54-exam-title')?.addEventListener('input', (ev) => { cfg.examHeaderTitle = ev.target.value; this.schedulePreviewRender(); });
      body.querySelector('#inp-m54-exam-name')?.addEventListener('input', (ev) => { cfg.examStudentName = ev.target.value; this.schedulePreviewRender(); });
      bindLiveRange('#rng-m54-warmth', null, (v) => (cfg.paperWarmth = Number(v) || 0), null);
      bindLiveRange('#rng-m54-lopa', null, (v) => (cfg.lineOpacity = Number(v) || 42), null);
      body.querySelector('#chk-m54-pgnum')?.addEventListener('change', (ev) => { cfg.showHandPageNumbers = Boolean(ev.target.checked); this.refreshPreviewNow(); });

      // Cụm 5: Ánh sáng & Scan
      body.querySelector('#sel-m54-scanmode')?.addEventListener('change', (ev) => { cfg.scanMode = ev.target.value; this.refreshPreviewNow(); });
      body.querySelector('#rng-m54-light')?.addEventListener('change', (ev) => { cfg.lightingStrength = Number(ev.target.value) || 0; this.renderWorkspace(); });
      body.querySelector('#rng-m54-spine')?.addEventListener('change', (ev) => { cfg.spineShadow = Number(ev.target.value) || 0; this.renderWorkspace(); });
      body.querySelector('#rng-m54-skew')?.addEventListener('change', (ev) => { cfg.pageSkewDeg = (Number(ev.target.value) || 0) / 10; this.renderWorkspace(); });
      body.querySelector('#rng-m54-grain')?.addEventListener('change', (ev) => { cfg.cameraGrain = Number(ev.target.value) || 0; this.renderWorkspace(); });
      body.querySelector('#chk-m54-desk')?.addEventListener('change', (ev) => { cfg.deskBorder = Boolean(ev.target.checked); this.refreshPreviewNow(); });

      // Cụm 6: Xuất tệp
      body.querySelector('#btn-m54-exp-pdf')?.addEventListener('click', () => this.exportMultiPagePdf(150));
      body.querySelector('#btn-m54-exp-pdf-300')?.addEventListener('click', () => this.exportMultiPagePdf(300));
      body.querySelector('#btn-m54-exp-jpg')?.addEventListener('click', () => {
        const cur = this.renderedCanvases[this.activePageIdx];
        if (!cur) return;
        cur.toBlob((bl) => bl && this.downloadBlob(bl, `${this.docTitle}_Trang_${this.activePageIdx + 1}.jpg`), 'image/jpeg', 0.92);
      });
      body.querySelector('#btn-m54-exp-zip')?.addEventListener('click', async () => {
        if (!this.renderedCanvases.length || !this.scamCore?.ensureJsZipLocal) return;
        const bg = NS.biBackgroundRunner || global.BiBackgroundRunner;
        const doZip = async (bgCtx) => {
          const JSZip = await this.scamCore.ensureJsZipLocal();
          const z = new JSZip();
          for (let i = 0; i < this.renderedCanvases.length; i++) {
            const cv = this.renderedCanvases[i];
            z.file(`${this.docTitle}_Trang_${i + 1}.jpg`, this.scamCore.dataUrlToUint8(cv.toDataURL('image/jpeg', 0.92)));
            bgCtx?.update?.(i + 1, this.renderedCanvases.length, `Đang nén trang ${i + 1}/${this.renderedCanvases.length}...`);
            if (bgCtx?.yieldTick) await bgCtx.yieldTick();
          }
          this.downloadBlob(await z.generateAsync({ type: 'blob' }), `${this.docTitle}_VietTay.zip`);
          this.toast(`✅ Đã nén ${this.renderedCanvases.length} trang ảnh viết tay (.ZIP)!`, 'success', 2800);
        };
        if (bg?.runTask) await bg.runTask({ moduleId: 'mod54_handwriting_zip', title: 'Nén ảnh viết tay (.ZIP)', totalSteps: this.renderedCanvases.length }, doZip);
        else await doZip(null);
      });
      body.querySelector('#btn-m54-exp-long')?.addEventListener('click', () => {
        if (!this.renderedCanvases.length || !this.scamCore?.stitchCanvasesToLongImage) return;
        const longCv = this.scamCore.stitchCanvasesToLongImage(this.renderedCanvases, { gap: 10 });
        longCv?.toBlob((bl) => bl && this.downloadBlob(bl, `${this.docTitle}_AnhDai.png`), 'image/png');
        this.toast('✅ Đã ghép thành 1 ảnh dài viết tay!', 'success', 2600);
      });
      body.querySelector('#btn-m54-dl-guided-sheet')?.addEventListener('click', () => {
        const forge = global.NoirHandwritingFontForge || NS.handwritingFontForge;
        if (!forge?.generateGuidedVietnameseSheetCanvas) return;
        const sheetCv = forge.generateGuidedVietnameseSheetCanvas();
        sheetCv.toBlob((bl) => {
          if (bl) this.downloadBlob(bl, 'Bang_Mau_72_Chu_Viet_DangLuoiChepTay_A4.png');
          this.toast('📋 Đã tải Bảng Mẫu 72 Chữ Việt A4! Hãy viết tay vào từng ô rồi chụp nạp lại ở chế độ Bảng Mẫu 72 Chữ Việt.', 'success', 4500);
        }, 'image/png');
      });
      body.querySelector('#btn-m54-dl-synth-ttf')?.addEventListener('click', () => {
        const blob = cfg.sampleProfile?.synthesizedTtf?.blob;
        if (!blob) return;
        this.downloadBlob(blob, `${cfg.sampleProfile.synthesizedTtf.familyName || 'ChuVietTayCuaBan'}.ttf`);
        this.toast('⬇️ Đã tải tệp Font .TTF chữ viết tay của riêng bạn!', 'success', 3200);
      });
      body.querySelector('#btn-m54-save-scam')?.addEventListener('click', async () => {
        await this.saveProjectToVault('draft');
        this.renderWorkspace();
      });
      body.querySelector('#btn-m54-save-pdf-vault')?.addEventListener('click', async () => {
        await this.saveProjectToVault('pdf');
        this.renderWorkspace();
      });
      const projHost = body.querySelector('#m54-saved-projects-host');
      if (projHost && NS.docVault?.bindProjectsGalleryEvents) {
        NS.docVault.bindProjectsGalleryEvents(projHost, {
          onOpen: (rec) => this.loadSavedProject(rec),
          onDeleted: async () => {
            await this.refreshSavedProjects();
            this.renderWorkspace();
          },
        });
      }
      body.querySelector('#btn-m54-print')?.addEventListener('click', () => {
        if (NS.dangScammer?.printPageDataUrls) {
          NS.dangScammer.printPageDataUrls(this.renderedCanvases.map((c) => c.toDataURL('image/jpeg', 0.92)));
        }
      });

      // Điều hướng & Zoom xem trước
      body.querySelector('#btn-m54-prev-pg')?.addEventListener('click', () => {
        if (this.activePageIdx > 0) { this.activePageIdx -= 1; this.paintPreviewStage(); }
      });
      body.querySelector('#btn-m54-next-pg')?.addEventListener('click', () => {
        if (this.activePageIdx < this.renderedCanvases.length - 1) { this.activePageIdx += 1; this.paintPreviewStage(); }
      });
      body.querySelector('#btn-m54-zout')?.addEventListener('click', () => {
        this.previewZoom = Math.max(60, this.previewZoom - 15);
        const zl = body.querySelector('#mod54-zoom-lbl');
        if (zl) zl.textContent = `${this.previewZoom}%`;
        this.paintPreviewStage();
      });
      body.querySelector('#btn-m54-zin')?.addEventListener('click', () => {
        this.previewZoom = Math.min(150, this.previewZoom + 15);
        const zl = body.querySelector('#mod54-zoom-lbl');
        if (zl) zl.textContent = `${this.previewZoom}%`;
        this.paintPreviewStage();
      });
      body.querySelector('#btn-m54-force-render')?.addEventListener('click', () => this.refreshPreviewNow());
    }

    openQuickInGuestMode() {
      try {
        if (NS.guestMode?.enterGuestMode) {
          NS.guestMode.enterGuestMode({
            targetScreen: 'SCREEN_6_SYSTEM',
            skipDefaultTab5: true,
            customToast: '✍️ Đã vào Chế Độ Khách & mở ngay ĐăngLườiChépTay!',
          });
        } else {
          document.getElementById('btn-gate-enter-guest-mode')?.click();
        }
      } catch (_e) {}
      setTimeout(() => this.openStudio(), 120);
    }

    init() {
      if (this._initialized) return this;
      this._initialized = true;
      // v223: Cầu nối nhận tranh vẽ trực tiếp từ Mod 56 Xưởng Vẽ Paint (`bi:mod54:attach-drawing`)
      if (typeof global !== 'undefined' && !global.__biMod54PaintBridgeBound) {
        global.__biMod54PaintBridgeBound = true;
        global.addEventListener('bi:mod54:attach-drawing', async (ev) => {
          const detail = ev?.detail || {};
          if (!detail.blob) return;
          try {
            const reader = new FileReader();
            const dataUrl = await new Promise((res) => {
              reader.onload = () => res(String(reader.result || ''));
              reader.onerror = () => res('');
              reader.readAsDataURL(detail.blob);
            });
            if (!dataUrl) return;
            if (!this.cfg.sampleProfile) this.cfg.sampleProfile = {};
            this.cfg.sampleProfile.signatureStampDataUrl = dataUrl;
            this.cfg.applySignatureStamp = true;
            this.cfg._cachedSigImg = null;
            this.activeStep = 2;
            this.openStudio?.();
            setTimeout(() => {
              this.refreshPreviewNow?.();
              this.toast?.(`🎨 Đã nhận hình vẽ "${detail.title || 'Paint'}" và gắn vào cuối trang chép tay!`, 'success', 3600);
            }, 250);
          } catch (_eBr) {}
        });
      }
      return this;
    }
  }

  const dangLuoi = new DangLuoiChepTayController();
  NS.dangLuoiChepTay = dangLuoi;
  NS.mod54 = dangLuoi;
  global.NoirDangLuoiChepTay = dangLuoi;

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', () => dangLuoi.init());
    } else {
      dangLuoi.init();
    }
  }
})(typeof window !== 'undefined' ? window : globalThis);
