/**
 * ============================================================================
 * 📸 MODULE 52: ĐĂNGSCAMMER — CAMSCANNER SIÊU VIP PRO (100% NỘI BỘ TRÊN MÁY)
 * ============================================================================
 * Chạy hoàn toàn trên phần cứng điện thoại / máy tính người dùng (Camera, Canvas,
 * IndexedDB, pdf-lib, PDF.js, Tesseract, BarcodeDetector/jsQR).
 * Bố cục 3 Tab chuẩn CamScanner (Trang chủ · Tập tin · Công cụ 5 cụm kiểu ĐăngLovePDF).
 * ============================================================================
 */
(function initMod52DangScammerStudio(global) {
  'use strict';

  const NS = (global.NoirStudio = global.NoirStudio || {});

  const escHtml = (s) =>
    String(s ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');

  // --------------------------------------------------------------------------
  // DANH MỤC 30 CÔNG CỤ CHIA ĐÚNG 5 CỤM NHƯ CAMSCANNER & ĐĂNGLOVEPDF
  // --------------------------------------------------------------------------
  const TOOL_GROUPS = [
    {
      id: 'scan',
      title: '📸 1. Quét tài liệu & Camera thông minh',
      subtitle: 'Quét giấy tờ 4 góc, Thẻ ID 2 mặt, Ảnh thẻ, Công thức, Dịch ảnh, Sách, Slide, Bảng trắng',
      accent: 'emerald',
      tools: [
        { id: 'scan_doc', name: 'Quét Tài Liệu', icon: '📄', desc: 'Chụp/chọn ảnh → Bẻ phẳng 4 góc + 6 bộ lọc CamScanner → Lưu PDF' },
        { id: 'id_card', name: 'Thẻ ID', icon: '🪪', desc: 'Quét CCCD / Bằng lái 2 mặt, tự ghép cân đối lên 1 trang A4' },
        { id: 'ocr_text', name: 'Trích xuất văn bản', icon: '🔤', desc: 'Quét & bóc tách chữ từ ảnh/PDF (Code OCR + AI Siêu tốc / AI Thủ công)' },
        { id: 'id_photo', name: 'Trình tạo ảnh ID', icon: '👤', desc: 'Tạo ảnh thẻ 3×4, 4×6, Visa, đổi nền Xanh/Trắng/Đỏ & xếp vỉ in 8 ảnh' },
        { id: 'formula_scan', name: 'Công thức', icon: '√x', desc: 'Chụp công thức Toán/Lý/Hóa/Tài chính → Chuyển sang LaTeX sắc nét' },
        { id: 'translate_img', name: 'Dịch ảnh', icon: '🌐', desc: 'Quét chữ trên ảnh & dịch tức thì kiểu Google Dịch (0-Token + AI)' },
        { id: 'book_split', name: 'Sách', icon: '📖', desc: 'Chụp 1 lần 2 trang sách mở liền → Tự tách đôi thành 2 trang thẳng' },
        { id: 'slide_scan', name: 'Trang chiếu', icon: '📽️', desc: 'Chụp màn hình máy chiếu góc xiên → Bẻ phẳng 16:9 & khử lóa' },
        { id: 'whiteboard', name: 'Bảng trắng', icon: '🧑‍🏫', desc: 'Chụp bảng lớp/họp → Tẩy nền xám trắng tinh, làm đậm mực bút lông' },
        { id: 'timestamp_cam', name: 'Nhãn thời gian', icon: '🕒', desc: 'Chụp ảnh hiện trường tự đóng dấu Ngày giờ + Tọa độ GPS + Ghi chú' },
      ],
    },
    {
      id: 'import',
      title: '📥 2. Nhập ảnh & Tập tin vào Kho',
      subtitle: 'Nạp ảnh từ thư viện hoặc nhập PDF/tài liệu sẵn có để quản lý tập trung',
      accent: 'sky',
      tools: [
        { id: 'import_image', name: 'Nhập ảnh', icon: '🖼️', desc: 'Chọn 1 hoặc nhiều ảnh từ máy → Cắt 4 góc, lọc màu & đóng gói PDF' },
        { id: 'import_file', name: 'Nhập tập tin', icon: '📂', desc: 'Nhập PDF / Ảnh có sẵn vào Kho Tập Tin ĐăngScammer để lưu & xử lý' },
      ],
    },
    {
      id: 'convert',
      title: '🔄 3. Chuyển đổi định dạng',
      subtitle: 'Xuất tài liệu đã quét hoặc PDF sang Word, Excel, PowerPoint, Ảnh lẻ & Ảnh dài cuộn',
      accent: 'amber',
      tools: [
        { id: 'to_word', name: 'Thành Word', icon: '📘', desc: 'Chuyển tài liệu quét hoặc PDF sang tệp Word (.DOCX) chỉnh sửa được' },
        { id: 'to_excel', name: 'Thành Excel', icon: '📗', desc: 'Bóc tách bảng dữ liệu sang Excel (.XLSX) bằng Code + AI riêng biệt' },
        { id: 'to_ppt', name: 'Thành PPT', icon: '📙', desc: 'Đóng gói toàn bộ các trang đã quét / PDF thành Slide PowerPoint (.PPTX)' },
        { id: 'pdf_to_img', name: 'PDF thành ảnh', icon: '🏞️', desc: 'Tách từng trang PDF sắc nét thành bộ ảnh PNG/JPG tải về máy' },
        { id: 'pdf_to_long_img', name: 'PDF thành ảnh dài', icon: '📜', desc: 'Ghép dọc tất cả trang PDF / trang scan thành 1 ảnh dài liền mạch' },
      ],
    },
    {
      id: 'edit',
      title: '✂️ 4. Sửa, Tẩy xóa, Khôi phục & Quản lý trang',
      subtitle: 'Ký tên, đóng dấu mờ, xóa vết bẩn thông minh, xóa con dấu đỏ/xanh, khôi phục ảnh mờ & xử lý PDF',
      accent: 'violet',
      tools: [
        { id: 'sign_doc', name: 'Ký tên', icon: '✒️', desc: 'Vẽ chữ ký tay trực tiếp trên màn hình & gắn vào đúng vị trí tài liệu' },
        { id: 'watermark_doc', name: 'Thêm logo mờ', icon: '💧', desc: 'Đóng dấu chữ mờ chống sao chép lặp phủ toàn trang tài liệu' },
        { id: 'smart_erase', name: 'Xóa thông minh', icon: '🧽', desc: 'Dùng tay tô xóa vết bẩn, chữ viết tay thừa tự hòa tiệp nền giấy' },
        { id: 'remove_stamp', name: 'Xóa dấu', icon: '🚫', desc: 'Xóa sạch con dấu đỏ/xanh bằng thuật toán HSV mà vẫn giữ nguyên chữ đen' },
        { id: 'photo_restore', name: 'Khôi phục ảnh', icon: '✨', desc: 'Làm nét ảnh mờ/cũ, cân bằng sáng & khử nhiễu (Unsharp Mask + Auto-Levels)' },
        { id: 'merge_files', name: 'Hợp nhất tập tin', icon: '🔗', desc: 'Gộp nhiều tài liệu trong Kho hoặc nhiều PDF thành 1 tệp duy nhất' },
        { id: 'extract_pdf', name: 'Trích xuất trang PDF', icon: '📑', desc: 'Tách lấy các trang cần dùng ra thành một tệp PDF mới gọn gàng' },
        { id: 'reorder_pages', name: 'Sắp lại thứ tự trang', icon: '🔀', desc: 'Kéo đổi thứ tự, xoay 90°, nhân bản hoặc xóa trang không cần thiết' },
        { id: 'lock_pdf', name: 'Khóa', icon: '🔒', desc: 'Đặt mật khẩu bảo vệ tệp PDF an toàn ngay trên thiết bị' },
      ],
    },
    {
      id: 'utilities',
      title: '🛠️ 5. Tiện ích thông minh',
      subtitle: 'Giải bài tập Solver AI, đếm vật thể CountCam, in nhanh Wi-Fi & quét mã QR/Barcode',
      accent: 'teal',
      tools: [
        { id: 'solver_ai', name: 'Solver AI', icon: '🧠', desc: 'Chụp đề Toán/Lý/Hóa/Anh → Giải từng bước (AI Siêu tốc & AI Thủ công)' },
        { id: 'count_cam', name: 'CountCam', icon: '🔢', desc: 'Tự đếm vật thể xếp hàng từ ảnh chụp (chạm ảnh để cộng/trừ thủ công)' },
        { id: 'print_doc', name: 'In', icon: '🖨️', desc: 'Chuẩn hóa lề A4 sạch đẹp và gửi lệnh in ngay tới máy in Wi-Fi/AirPrint' },
        { id: 'scan_qr', name: 'Quét mã', icon: '📱', desc: 'Quét trực tiếp mã QR & Mã vạch bằng Camera phần cứng hoặc từ ảnh sẵn có' },
      ],
    },
  ];

  const ALL_TOOLS = TOOL_GROUPS.flatMap((g) => g.tools.map((t) => ({ ...t, groupId: g.id })));

  const HOME_SHORTCUT_IDS = ['scan_doc', 'merge_files', 'import_image', 'import_file', 'id_card', 'ocr_text', 'solver_ai', '__all_tools__'];

  const FILTER_PRESETS = [
    { id: 'magic_color', label: 'Màu thần kỳ' },
    { id: 'magic_pro', label: '⭐ Magic Pro' },
    { id: 'original', label: 'Không có hiệu ứng' },
    { id: 'no_shadow', label: 'Không có bóng' },
    { id: 'remove_handwriting', label: 'Không có chữ viết tay' },
    { id: 'bw_sharp', label: 'Đen&Trắng' },
    { id: 'lighten', label: 'Làm sáng' },
    { id: 'grayscale', label: 'Thang xám' },
    { id: 'whiteboard', label: 'Bảng trắng' },
  ];

  const CAMERA_MODES = [
    { id: 'to_word', label: 'Thành Word' },
    { id: 'sign_doc', label: 'Ký tên' },
    { id: 'scan_doc', label: 'Quét' },
    { id: 'smart_erase', label: 'Xóa thông minh' },
    { id: 'id_card', label: 'Thẻ ID' },
    { id: 'timestamp_cam', label: 'Nhãn thời gian' },
    { id: 'book_split', label: 'Sách' },
    { id: 'whiteboard', label: 'Bảng trắng' },
  ];

  class DangScammerStudioController {
    constructor() {
      this.activeTab = 'home'; // 'home' | 'files' | 'tools'
      this.activeTool = null;
      this.docs = [];
      this.folders = [];
      this.activeFolderId = 'all';
      this.searchQuery = '';
      this.filesViewMode = 'list'; // 'list' | 'grid'
      this.filesSortMode = 'newest'; // 'newest' | 'az'
      this.selectedDocIds = new Set();
      this.collapsedGroups = new Set();
      this.activeDoc = null; // Document đang sửa trong Scan Editor
      this.scanPages = []; // [{ id, origDataUrl, processedDataUrl, thumbUrl, quad, filter, brightness, contrast, rotation, hd }]
      this.activePageIdx = 0;
      this.activeStream = null;
      this._camRafId = 0;
      this.camHdEnabled = true;
      this.camAutoEnhance = true;
      this.camGridEnabled = false;
      this.camOrientationDeg = 0;
      this.camBatchMode = true; // true = Hàng loạt, false = Đơn
      this.objectUrls = [];
      this._initialized = false;
    }

    get core() {
      return global.NoirDangScammerCore || NS.dangScammerCore;
    }

    getOssCluster3Status() {
      return this.core?.getOssCluster3Status?.() || {};
    }

    promptCluster3Upgrade(featureName, libIds, onInstalled) {
      const hub = global.NoirOssHub || NS.ossHub;
      if (!hub?.promptFeatureUpgrade) {
        this.toast('⚠️ Kho thư viện OSS chưa sẵn sàng.', 'warning');
        return Promise.resolve({ status: 'no_hub' });
      }
      return hub.promptFeatureUpgrade({
        featureId: `mod52_${(libIds || []).join('_')}`,
        featureName: featureName || 'Quét tài liệu & Mã vạch thông minh',
        libIds: Array.isArray(libIds) && libIds.length ? libIds : ['opencv_js', 'jscanify', 'cropper_js', 'zxing_js', 'tesseract_js'],
        headline: `📸 Tải gói hỗ trợ để ${featureName || 'tự bắt 4 góc giấy, cắt ảnh mượt & quét mọi mã vạch'}?`,
        benefit: 'Cài miễn phí một lần về máy giúp tự nhận diện 4 góc giấy và thẻ CCCD chính xác hơn, cắt ảnh mượt tay và quét được nhiều loại mã vạch hàng hóa ngay cả khi không có mạng.',
        onInstalled,
      });
    }

    buildOssStatusBannerHtml() {
      // Đợt 2/6: Ẩn hoàn toàn thanh trạng thái & nút nâng cấp OSS trên mặt tiền ĐăngScammer (quản lý gọn trong Mod 47)
      return '';
    }

    async openCropperJsModal(imgDataUrl, opts = {}) {
      if (!imgDataUrl) return null;
      const hub = global.NoirOssHub || NS.ossHub;
      const hasCropper = typeof global.Cropper === 'function' || Boolean(hub?.isInstalled?.('cropper_js'));
      if (!hasCropper && !opts.skipPrompt) {
        const res = await this.promptCluster3Upgrade('cắt khung ảnh mượt tay hơn', ['cropper_js']);
        if (res?.status !== 'installed' && res?.status !== 'already_installed') {
          return null;
        }
      }
      const CropperCtor = await this.core?.ensureCropperLocal?.();
      if (typeof CropperCtor !== 'function') {
        this.toast('⚠️ Chưa tải được chế độ cắt khung nâng cao — bạn có thể dùng bộ kéo 4 góc có sẵn.', 'warning', 3200);
        return null;
      }

      document.getElementById('modal-mod52-cropperjs')?.remove();
      return new Promise((resolve) => {
        const m = document.createElement('div');
        m.id = 'modal-mod52-cropperjs';
        m.setAttribute('role', 'dialog');
        m.setAttribute('aria-modal', 'true');
        m.setAttribute('data-at-id', 'mod52-cropperjs-modal');
        m.className = 'fixed inset-0 z-[2147483643] bg-black/90 backdrop-blur-md flex items-center justify-center p-2 sm:p-4 text-zinc-100';
        m.style.cssText = 'position:fixed;inset:0;width:100%;max-width:100vw;height:100dvh;font-family:"Be Vietnam Pro","Noto Sans SC","Noto Sans TC","Noto Sans JP","Noto Sans KR",system-ui,sans-serif;';

        m.innerHTML = `
          <div class="w-full max-w-4xl max-h-[94dvh] rounded-2xl border border-teal-400/60 bg-zinc-950 shadow-2xl flex flex-col overflow-hidden">
            <div class="px-3.5 py-2.5 border-b border-zinc-800 bg-zinc-900 flex items-center justify-between gap-2 shrink-0">
              <div class="text-xs sm:text-sm font-bold text-teal-200 truncate">✂️ Cắt &amp; Căn Khung Ảnh Mượt</div>
              <button type="button" id="btn-ds-cropper-close" data-at-id="mod52-cropperjs-close" data-at-expect="closes:#modal-mod52-cropperjs" class="px-3 py-1.5 min-h-[36px] rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold cursor-pointer shrink-0">✕ Đóng</button>
            </div>
            <div class="flex-1 min-h-[260px] max-h-[62dvh] bg-black flex items-center justify-center overflow-hidden p-2">
              <img id="img-ds-cropper-target" src="${imgDataUrl}" alt="Cắt ảnh" class="max-w-full max-h-full block" />
            </div>
            <div class="px-3.5 py-2.5 border-t border-zinc-800 bg-zinc-900/95 space-y-2 shrink-0 text-xs">
              <div class="noir-m-scroll-x flex items-center gap-1.5 overflow-x-auto flex-nowrap pb-0.5">
                <button type="button" data-crop-ratio="free" class="shrink-0 whitespace-nowrap px-2.5 py-1.5 min-h-[34px] rounded-lg bg-zinc-800 hover:bg-teal-600 font-bold cursor-pointer">Tự do</button>
                <button type="button" data-crop-ratio="0.707" class="shrink-0 whitespace-nowrap px-2.5 py-1.5 min-h-[34px] rounded-lg bg-zinc-800 hover:bg-teal-600 font-bold cursor-pointer">Khổ A4</button>
                <button type="button" data-crop-ratio="1.586" class="shrink-0 whitespace-nowrap px-2.5 py-1.5 min-h-[34px] rounded-lg bg-zinc-800 hover:bg-teal-600 font-bold cursor-pointer">Thẻ ID (CCCD)</button>
                <button type="button" data-crop-ratio="1.333" class="shrink-0 whitespace-nowrap px-2.5 py-1.5 min-h-[34px] rounded-lg bg-zinc-800 hover:bg-teal-600 font-bold cursor-pointer">4:3</button>
                <button type="button" data-crop-ratio="1" class="shrink-0 whitespace-nowrap px-2.5 py-1.5 min-h-[34px] rounded-lg bg-zinc-800 hover:bg-teal-600 font-bold cursor-pointer">1:1</button>
                <button type="button" id="btn-crop-rot-l" class="shrink-0 whitespace-nowrap px-2.5 py-1.5 min-h-[34px] rounded-lg bg-zinc-800 hover:bg-zinc-700 font-bold cursor-pointer">↺ -90°</button>
                <button type="button" id="btn-crop-rot-r" class="shrink-0 whitespace-nowrap px-2.5 py-1.5 min-h-[34px] rounded-lg bg-zinc-800 hover:bg-zinc-700 font-bold cursor-pointer">↻ +90°</button>
                <button type="button" id="btn-crop-reset" class="shrink-0 whitespace-nowrap px-2.5 py-1.5 min-h-[34px] rounded-lg bg-zinc-800 hover:bg-zinc-700 font-bold cursor-pointer">🔄 Đặt lại</button>
              </div>
              <div class="flex flex-wrap items-center justify-end gap-2">
                <button type="button" id="btn-ds-cropper-cancel" class="px-3.5 py-2 min-h-[36px] rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-200 font-bold cursor-pointer">✕ Hủy</button>
                <button type="button" id="btn-ds-cropper-apply" class="px-4 py-2 min-h-[36px] rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold cursor-pointer shadow">✅ Áp dụng cắt ảnh</button>
              </div>
            </div>
          </div>
        `;
        document.body.appendChild(m);
        NS.i18n?.translateElement?.(m);

        const imgEl = m.querySelector('#img-ds-cropper-target');
        const cropper = new CropperCtor(imgEl, {
          viewMode: 1,
          autoCropArea: 0.92,
          responsive: true,
          background: false,
          aspectRatio: Number(opts.aspectRatio) || NaN,
        });

        const cleanup = (val) => {
          try { cropper.destroy(); } catch (_eD) {}
          m.remove();
          resolve(val);
        };

        m.querySelector('#btn-ds-cropper-close')?.addEventListener('click', () => cleanup(null));
        m.querySelector('#btn-ds-cropper-cancel')?.addEventListener('click', () => cleanup(null));
        m.querySelector('#btn-crop-rot-l')?.addEventListener('click', () => cropper.rotate(-90));
        m.querySelector('#btn-crop-rot-r')?.addEventListener('click', () => cropper.rotate(90));
        m.querySelector('#btn-crop-reset')?.addEventListener('click', () => cropper.reset());
        m.querySelectorAll('[data-crop-ratio]').forEach((b) => {
          b.addEventListener('click', () => {
            const r = b.getAttribute('data-crop-ratio');
            cropper.setAspectRatio(r === 'free' ? NaN : Number(r));
          });
        });
        m.querySelector('#btn-ds-cropper-apply')?.addEventListener('click', () => {
          const outCv = cropper.getCroppedCanvas({ maxWidth: 2200, maxHeight: 2200, imageSmoothingQuality: 'high' });
          if (outCv) {
            cleanup(outCv.toDataURL('image/jpeg', 0.94));
          } else {
            cleanup(null);
          }
        });
      });
    }

    toast(msg, tone = 'info', ms = 3200) {
      if (NS.utils?.showToast) NS.utils.showToast(msg, tone, ms);
    }

    trackUrl(blob) {
      const u = URL.createObjectURL(blob);
      this.objectUrls.push(u);
      return u;
    }

    revokeUrls() {
      while (this.objectUrls.length) {
        try { URL.revokeObjectURL(this.objectUrls.pop()); } catch (_e) {}
      }
    }

    downloadBlob(blob, fileName) {
      const u = this.trackUrl(blob);
      const a = document.createElement('a');
      a.href = u;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      a.remove();
    }

    stopCameraStream() {
      if (this._camRafId) {
        try { global.cancelAnimationFrame(this._camRafId); } catch (_e) {}
        this._camRafId = 0;
      }
      if (this.activeStream) {
        try {
          this.activeStream.getTracks().forEach((tr) => tr.stop());
        } catch (_e) {}
        this.activeStream = null;
      }
    }

    async refreshVault() {
      if (!this.core?.vault) return;
      const [docs, folders, unified] = await Promise.all([
        this.core.vault.listDocuments(),
        this.core.vault.listFolders(),
        NS.docVault?.listProjects ? NS.docVault.listProjects({ includeBlobs: false }).catch(() => []) : Promise.resolve([]),
      ]);
      this.docs = docs || [];
      this.folders = folders || [];
      this.unifiedProjects = unified || [];
    }

    async saveActiveScanToUnifiedVault(kind = 'draft', titleOverride = '') {
      const title = String(titleOverride || this.activeDoc?.name || `DangScammer_${this.core.formatDateShort(Date.now()).replace(/[/: ]/g, '-')}`).trim();
      const saved = await this.core.vault.saveDocument({
        id: this.activeDoc?.id,
        name: title,
        folderId: this.activeDoc?.folderId || 'root',
        pages: this.scanPages,
        sourceType: this.activeTool?.id || 'scan',
      });
      this.activeDoc = saved;
      this.hasUnsavedScan = false;
      if (NS.docVault?.saveProject && this.scanPages.length) {
        let pdfBlob = null;
        if (kind === 'pdf' && this.core?.buildPdfBlobFromPageDataUrls) {
          pdfBlob = await this.core.buildPdfBlobFromPageDataUrls(this.scanPages.map((p) => p.processedDataUrl));
        }
        await NS.docVault.saveProject({
          id: kind === 'draft' ? `ds_${saved.id}` : null,
          studioId: 'dangscammer',
          kind,
          title: kind === 'pdf' ? `${saved.name}.pdf` : saved.name,
          subtitle: `${saved.pageCount} trang scan HD`,
          pageCount: saved.pageCount || this.scanPages.length,
          thumbUrl: saved.thumbUrl || this.scanPages[0]?.thumbUrl || '',
          fileName: `${saved.name}.pdf`,
          pdfBlob,
          payload: { docId: saved.id, name: saved.name },
        }).catch(() => {});
      }
      await this.refreshVault();
      this.toast(
        kind === 'pdf'
          ? `✅ Đã lưu tệp PDF "${saved.name}.pdf" (${saved.pageCount} trang) vào Kho!`
          : `✅ Đã lưu "${saved.name}" (${saved.pageCount} trang) vào Kho ĐăngScammer!`,
        'success',
        3200
      );
      return saved;
    }

    async loadSavedVaultProject(rec) {
      if (!rec) return;
      await this.openStudio();
      if (rec.payload?.docId && this.core?.vault?.getDocument) {
        const doc = await this.core.vault.getDocument(rec.payload.docId).catch(() => null);
        if (doc) {
          this.openDocumentEditor(doc);
          return;
        }
      }
      if (rec.pdfBlob && NS.docVault?.triggerBlobDownload) {
        NS.docVault.triggerBlobDownload(rec.pdfBlob, rec.fileName || `${rec.title}.pdf`);
      }
    }

    // ------------------------------------------------------------------------
    // MỞ CỬA SỔ CHÍNH ĐĂNGSCAMMER STUDIO
    // ------------------------------------------------------------------------
    async openStudio(initialToolId = null) {
      await this.refreshVault();
      let modal = document.getElementById('modal-mod52-dangscammer-studio');
      if (!modal) {
        modal = document.createElement('div');
        modal.id = 'modal-mod52-dangscammer-studio';
        modal.className = 'fixed inset-0 z-[2147483592] bg-zinc-950/95 backdrop-blur-lg flex items-center justify-center p-0 sm:p-3 overflow-hidden text-zinc-100';
        modal.style.cssText = 'position:fixed;inset:0;width:100%;max-width:100vw;height:100dvh;align-items:center;justify-content:center;font-family:"Be Vietnam Pro","Noto Sans SC","Noto Sans TC","Noto Sans JP","Noto Sans KR",system-ui,sans-serif;';
        modal.setAttribute('role', 'dialog');
        modal.setAttribute('aria-modal', 'true');
        modal.setAttribute('data-at-id', 'mod52-dangscammer-studio');
        modal.innerHTML = `
          <div class="w-full max-w-[1380px] h-[100dvh] sm:h-[94dvh] mx-auto rounded-none sm:rounded-2xl border-0 sm:border border-emerald-500/45 bg-zinc-950 shadow-2xl flex flex-col overflow-hidden relative">
            <!-- HEADER GHIM CỐ ĐỊNH + NÚT ĐÓNG LUÔN KHẢ KIẾN TRÊN MỌI MÀN HÌNH (0% CHỒNG ĐÈ MOBILE) -->
            <div class="relative z-20 w-full px-3 sm:px-5 py-2.5 border-b border-zinc-800 bg-gradient-to-r from-emerald-950/85 via-zinc-900 to-teal-950/80 flex items-center justify-between gap-2 shrink-0">
              <div class="flex items-center gap-2 min-w-0 flex-1 overflow-hidden">
                <div class="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 flex items-center justify-center text-base sm:text-lg shadow-md border border-emerald-300/60 shrink-0">📸</div>
                <div class="min-w-0 flex-1 overflow-hidden">
                  <div class="flex items-center gap-1.5 min-w-0">
                    <h2 id="mod52-header-title" class="text-sm sm:text-base font-bold text-emerald-200 truncate">ĐăngScammer</h2>
                    <span id="mod52-header-mobile-tip" class="hidden sm:inline-flex px-2 py-0.5 rounded-full bg-amber-400/20 border border-amber-300/60 text-amber-200 text-[10px] font-bold whitespace-nowrap shrink-0">📱 Hiệu quả nhất ở điện thoại</span>
                  </div>
                  <div class="text-[10.5px] text-zinc-400 truncate hidden sm:block">30 công cụ quét giấy tờ, cắt 4 góc, lọc màu đậm nét, xóa dấu, đếm vật thể &amp; Kho tập tin trên máy</div>
                </div>
              </div>
              <div class="flex items-center gap-1.5 shrink-0">
                <button type="button" id="btn-mod52-back" class="hidden px-2.5 py-1.5 min-h-[36px] rounded-xl border border-zinc-700 bg-zinc-800 hover:bg-zinc-700 text-zinc-100 text-xs font-bold cursor-pointer whitespace-nowrap">← Quay lại</button>
                <button type="button" id="btn-mod52-quick-cam" data-at-id="mod52-quick-cam" class="px-2.5 py-1.5 min-h-[36px] rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer whitespace-nowrap shadow">📷 Quét</button>
                <button type="button" id="btn-mod52-close-studio" data-at-id="mod52-studio-close" data-at-expect="closes:#modal-mod52-dangscammer-studio" aria-label="Đóng ĐăngScammer" class="px-3 py-1.5 min-h-[36px] rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold cursor-pointer shrink-0 whitespace-nowrap">✕ Đóng</button>
              </div>
            </div>

            <!-- THÂN NỘI DUNG CUỘN MƯỢT -->
            <div id="mod52-studio-body" class="flex-1 min-h-0 overflow-y-auto p-3 sm:p-5 bg-zinc-950"></div>

            <!-- THANH ĐIỀU HƯỚNG 3 TAB DƯỚI ĐÁY (GIỐNG CAMSCANNER) -->
            <div id="mod52-bottom-nav" class="relative z-20 shrink-0 border-t border-zinc-800 bg-zinc-900/98 px-2 py-1.5 grid grid-cols-3 gap-1.5">
              <button type="button" data-ds-tab="home" data-at-id="mod52-tab-home" class="ds-nav-btn flex flex-col sm:flex-row items-center justify-center gap-1 py-2 min-h-[42px] rounded-xl text-xs font-bold cursor-pointer transition">
                <span>🏠</span><span>Trang chủ</span>
              </button>
              <button type="button" data-ds-tab="files" data-at-id="mod52-tab-files" class="ds-nav-btn flex flex-col sm:flex-row items-center justify-center gap-1 py-2 min-h-[42px] rounded-xl text-xs font-bold cursor-pointer transition">
                <span>📁</span><span>Tập tin</span>
              </button>
              <button type="button" data-ds-tab="tools" data-at-id="mod52-tab-tools" class="ds-nav-btn flex flex-col sm:flex-row items-center justify-center gap-1 py-2 min-h-[42px] rounded-xl text-xs font-bold cursor-pointer transition">
                <span>🧰</span><span>Công cụ</span>
              </button>
            </div>
          </div>
        `;
        document.body.appendChild(modal);

        const guardExitThen = async (proceedFn) => {
          const hasDirty = Boolean(this.hasUnsavedScan && Array.isArray(this.scanPages) && this.scanPages.length > 0);
          if (hasDirty && NS.docVault?.confirmSaveBeforeExit) {
            const titleNow = String(document.getElementById('ds-doc-name-inp')?.value || this.activeDoc?.name || `DangScammer_${Date.now()}`).trim();
            const choice = await NS.docVault.confirmSaveBeforeExit({
              studioName: 'ĐăngScammer',
              itemSummary: `${this.scanPages.length} trang vừa quét "${titleNow}"`,
              hasUnsaved: true,
              allowSaveDraft: true,
              allowSavePdf: true,
              onSaveDraft: async () => {
                await this.saveActiveScanToUnifiedVault('draft', titleNow);
              },
              onSavePdf: async () => {
                await this.saveActiveScanToUnifiedVault('pdf', titleNow);
              },
            });
            if (choice === 'cancel') return;
          }
          this.hasUnsavedScan = false;
          proceedFn();
        };

        const closeStudio = () => {
          guardExitThen(() => {
            try { this._previewPanzoom?.destroy?.(); } catch (_ePz) {}
            this._previewPanzoom = null;
            this.stopCameraStream();
            this.activeTool = null;
            modal.classList.add('hidden');
            modal.style.display = 'none';
            try { NS.sessionVault?.clearActiveModal?.('dangscammer'); } catch (_eSv) {}
          });
        };

        modal.querySelector('#btn-mod52-close-studio')?.addEventListener('click', closeStudio);
        modal.querySelector('#btn-mod52-back')?.addEventListener('click', () => {
          guardExitThen(() => {
            try { this._previewPanzoom?.destroy?.(); } catch (_ePz) {}
            this._previewPanzoom = null;
            this.stopCameraStream();
            this.activeTool = null;
            // ĐÃ XÓA GIAO DIỆN CŨ 3 TAB CAMSCANNER: Quay thẳng về đúng lưới card mới người dùng vừa mở!
            modal.classList.add('hidden');
            modal.style.display = 'none';
            try { NS.sessionVault?.clearActiveModal?.('dangscammer'); } catch (_eSvBack) {}
            if (NS.cardHub) {
              if (!NS.cardHub.goBackFromTool?.('dangscammer')) {
                NS.cardHub.openDangScammer5GroupsModal?.();
              }
            }
          });
        });
        modal.querySelector('#btn-mod52-quick-cam')?.addEventListener('click', () => {
          this.launchTool('scan_doc', { openCameraImmediately: true });
        });
        modal.querySelectorAll('[data-ds-tab]').forEach((btn) => {
          btn.addEventListener('click', () => {
            this.stopCameraStream();
            this.activeTool = null;
            this.activeTab = btn.getAttribute('data-ds-tab') || 'home';
            this.renderMainView();
          });
        });
        document.addEventListener('keydown', (ev) => {
          if (ev.key === 'Escape' && !modal.classList.contains('hidden') && modal.style.display !== 'none') {
            closeStudio();
          }
        });
      }

      if (!initialToolId && NS.cardHub?.openDangScammer5GroupsModal) {
        modal.classList.add('hidden');
        modal.style.display = 'none';
        NS.cardHub.openDangScammer5GroupsModal();
        return;
      }

      modal.classList.remove('hidden');
      modal.style.display = 'flex';
      try { NS.sessionVault?.setActiveModal?.('dangscammer', initialToolId || null); } catch (_eSvOpen) {}
      if (initialToolId === '__vault_files__') {
        this.activeTool = { id: '__vault_files__', name: '📁 Kho tài liệu đã quét' };
        this.activeTab = 'files';
        this.updateChrome();
        const body = document.getElementById('mod52-studio-body');
        if (body) {
          this.renderFilesTab(body);
          try { NS.i18n?.translateElement?.(body); } catch (_e) {}
        }
      } else if (initialToolId) {
        this.launchTool(initialToolId);
      } else {
        this.activeTool = null;
        this.renderMainView();
      }
    }

    updateChrome() {
      const modal = document.getElementById('modal-mod52-dangscammer-studio');
      if (!modal) return;
      const backBtn = modal.querySelector('#btn-mod52-back');
      const quickCamBtn = modal.querySelector('#btn-mod52-quick-cam');
      const titleEl = modal.querySelector('#mod52-header-title');
      const mobileTip = modal.querySelector('#mod52-header-mobile-tip');
      const bottomNav = modal.querySelector('#mod52-bottom-nav');
      // Thanh đáy 3 tab cũ đã bị loại bỏ vĩnh viễn — luôn ẩn & dùng nút ← Quay lại để trở về đúng lưới card mới
      bottomNav?.classList.add('hidden');
      if (this.activeTool) {
        backBtn?.classList.remove('hidden');
        quickCamBtn?.classList.add('hidden');
        mobileTip?.classList.add('hidden');
        if (titleEl) titleEl.textContent = this.activeTool.name || 'ĐăngScammer';
      } else {
        backBtn?.classList.remove('hidden');
        quickCamBtn?.classList.remove('hidden');
        mobileTip?.classList.add('hidden');
        if (titleEl) titleEl.textContent = 'ĐăngScammer';
      }
      modal.querySelectorAll('.ds-nav-btn').forEach((b) => {
        const isAct = b.getAttribute('data-ds-tab') === this.activeTab;
        b.className = `ds-nav-btn flex flex-col sm:flex-row items-center justify-center gap-1 py-2 min-h-[42px] rounded-xl text-xs font-bold cursor-pointer transition ${
          isAct
            ? 'bg-emerald-600/25 border border-emerald-400/60 text-emerald-200'
            : 'bg-zinc-950/60 border border-transparent text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800/70'
        }`;
      });
    }

    renderMainView() {
      this.updateChrome();
      const body = document.getElementById('mod52-studio-body');
      if (!body) return;
      if (this.activeTab === 'files') {
        this.renderFilesTab(body);
        try { NS.i18n?.translateElement?.(body); } catch (_e) {}
        return;
      }
      // ĐÃ XÓA GIAO DIỆN CŨ 3 TAB: mọi điều hướng về trang chính/công cụ đều quay về lưới 5 thẻ card mới!
      if (NS.cardHub?.openDangScammer5GroupsModal) {
        const modal = document.getElementById('modal-mod52-dangscammer-studio');
        if (modal) {
          modal.classList.add('hidden');
          modal.style.display = 'none';
        }
        NS.cardHub.openDangScammer5GroupsModal();
        return;
      }
      this.renderFilesTab(body);
      try { NS.i18n?.translateElement?.(body); } catch (_e) {}
    }

    // ------------------------------------------------------------------------
    // TAB 1: TRANG CHỦ (8 LỐI TẮT + TÌM KIẾM + TỆP GẦN ĐÂY)
    // ------------------------------------------------------------------------
    renderHomeTab(body) {
      const q = this.searchQuery.trim().toLowerCase();
      const filteredDocs = this.docs.filter((d) => !q || String(d.name || '').toLowerCase().includes(q));

      const shortcutCards = HOME_SHORTCUT_IDS.map((sid) => {
        if (sid === '__all_tools__') {
          return `<button type="button" data-ds-shortcut="__all_tools__" class="flex flex-col items-center gap-1.5 p-2.5 rounded-2xl border border-zinc-800 bg-zinc-900/90 hover:border-emerald-400/60 hover:bg-zinc-800/90 transition cursor-pointer">
            <span class="w-11 h-11 rounded-2xl bg-emerald-500/20 border border-emerald-400/40 flex items-center justify-center text-xl">🧩</span>
            <span class="text-[11px] font-bold text-zinc-200 text-center leading-tight">Tất cả</span>
          </button>`;
        }
        const tool = ALL_TOOLS.find((t) => t.id === sid);
        if (!tool) return '';
        const label = sid === 'merge_files' ? 'Công cụ PDF' : tool.name;
        return `<button type="button" data-ds-shortcut="${tool.id}" class="flex flex-col items-center gap-1.5 p-2.5 rounded-2xl border border-zinc-800 bg-zinc-900/90 hover:border-emerald-400/60 hover:bg-zinc-800/90 transition cursor-pointer">
          <span class="w-11 h-11 rounded-2xl bg-zinc-800 border border-zinc-700 flex items-center justify-center text-xl">${tool.icon}</span>
          <span class="text-[11px] font-bold text-zinc-200 text-center leading-tight">${escHtml(label)}</span>
        </button>`;
      }).join('');

      body.innerHTML = `
        <div class="max-w-5xl mx-auto space-y-4 pb-12">
          <!-- Banner ưu tiên điện thoại + tìm kiếm -->
          <div class="rounded-2xl border border-amber-400/45 bg-gradient-to-r from-amber-950/55 via-zinc-900 to-emerald-950/55 p-3 flex flex-wrap items-center justify-between gap-2">
            <div class="text-xs font-bold text-amber-200 leading-relaxed">
              📱 <span>Hiệu quả nhất ở điện thoại</span> — Tận dụng trực tiếp Camera sau, đèn Flash, cảm ứng kéo 4 góc &amp; GPS của điện thoại. Trên máy tính vẫn nhập ảnh, quét PDF, lọc màu &amp; xử lý đầy đủ 30 công cụ!
            </div>
          </div>

          ${this.buildOssStatusBannerHtml()}

          <div class="relative">
            <input id="ds-home-search" type="search" value="${escHtml(this.searchQuery)}" placeholder="🔍 Tìm kiếm tài liệu đã quét hoặc công cụ..." class="w-full px-4 py-2.5 rounded-2xl bg-zinc-900 border border-zinc-700 focus:border-emerald-400 text-xs sm:text-sm text-zinc-100 outline-none" />
          </div>

          <!-- 8 lối tắt chuẩn CamScanner -->
          <div class="grid grid-cols-4 sm:grid-cols-8 gap-2">
            ${shortcutCards}
          </div>

          <!-- Gần đây -->
          <div class="space-y-2.5">
            <div class="flex items-center justify-between gap-2">
              <h3 class="text-sm sm:text-base font-bold text-zinc-100">🕒 Gần đây (${filteredDocs.length})</h3>
              <button type="button" id="btn-ds-see-all-files" class="text-xs font-bold text-emerald-300 hover:text-emerald-200 cursor-pointer">Xem tất cả ›</button>
            </div>
            ${this.renderDocsListHtml(filteredDocs.slice(0, 12), true)}
          </div>
        </div>
      `;

      body.querySelector('#btn-ds-upgrade-cluster3')?.addEventListener('click', () => {
        this.promptCluster3Upgrade(
          'tự bắt 4 góc giấy, cắt ảnh mượt & quét nhiều loại mã vạch hơn',
          ['opencv_js', 'jscanify', 'cropper_js', 'zxing_js', 'tesseract_js', 'jsqr', 'pica_js'],
          () => {
            this.renderHomeTab(body);
            try { NS.i18n?.translateElement?.(body); } catch (_e) {}
          }
        );
      });

      body.querySelector('#ds-home-search')?.addEventListener('input', (ev) => {
        this.searchQuery = ev.target.value || '';
        this.renderHomeTab(body);
        const inp = body.querySelector('#ds-home-search');
        if (inp) { inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length); }
      });
      body.querySelector('#btn-ds-see-all-files')?.addEventListener('click', () => {
        this.activeTab = 'files';
        this.renderMainView();
      });
      body.querySelectorAll('[data-ds-shortcut]').forEach((b) => {
        b.addEventListener('click', () => {
          const id = b.getAttribute('data-ds-shortcut');
          if (id === '__all_tools__') {
            this.activeTab = 'tools';
            this.renderMainView();
          } else if (id === 'merge_files') {
            this.activeTab = 'tools';
            this.renderMainView();
          } else {
            this.launchTool(id);
          }
        });
      });
      this.bindDocCardActions(body);
      const uvHost = body.querySelector('#ds-unified-vault-host');
      if (uvHost && NS.docVault?.bindProjectsGalleryEvents) {
        NS.docVault.bindProjectsGalleryEvents(uvHost, {
          onDeleted: async () => {
            await this.refreshVault();
            this.renderMainView();
          },
        });
      }
    }

    // ------------------------------------------------------------------------
    // TAB 2: TẬP TIN (NHẬP TẬP TIN · NHẬP ẢNH · TẠO THƯ MỤC · KHO ĐÃ MỞ)
    // ------------------------------------------------------------------------
    renderFilesTab(body) {
      const q = this.searchQuery.trim().toLowerCase();
      let list = this.docs.filter((d) => {
        const matchFolder = this.activeFolderId === 'all' || (d.folderId || 'root') === this.activeFolderId;
        const matchQ = !q || String(d.name || '').toLowerCase().includes(q);
        return matchFolder && matchQ;
      });
      if (this.filesSortMode === 'az') {
        list = [...list].sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''), 'vi'));
      } else {
        list = [...list].sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
      }

      const folderChips = [
        { id: 'all', name: `Tất cả (${this.docs.length})` },
        ...this.folders.map((f) => ({
          id: f.id,
          name: `📁 ${f.name} (${this.docs.filter((d) => d.folderId === f.id).length})`,
        })),
      ];

      body.innerHTML = `
        <div class="max-w-5xl mx-auto space-y-4 pb-12">
          <!-- 3 nút hành động lớn giống hệt ảnh CamScanner Tập tin -->
          <div class="grid grid-cols-3 gap-2.5">
            <button type="button" id="btn-ds-files-import-file" class="p-3 sm:p-4 rounded-2xl border border-sky-500/40 bg-sky-950/30 hover:bg-sky-900/45 flex flex-col items-center gap-1.5 cursor-pointer transition">
              <span class="text-2xl">📂</span>
              <span class="text-xs font-bold text-sky-200">Nhập tập tin</span>
            </button>
            <button type="button" id="btn-ds-files-import-img" class="p-3 sm:p-4 rounded-2xl border border-emerald-500/40 bg-emerald-950/30 hover:bg-emerald-900/45 flex flex-col items-center gap-1.5 cursor-pointer transition">
              <span class="text-2xl">🖼️</span>
              <span class="text-xs font-bold text-emerald-200">Nhập ảnh</span>
            </button>
            <button type="button" id="btn-ds-files-new-folder" class="p-3 sm:p-4 rounded-2xl border border-indigo-500/40 bg-indigo-950/30 hover:bg-indigo-900/45 flex flex-col items-center gap-1.5 cursor-pointer transition">
              <span class="text-2xl">📁</span>
              <span class="text-xs font-bold text-indigo-200">Tạo thư mục</span>
            </button>
          </div>

          <!-- Tìm kiếm + Thư mục + Sắp xếp -->
          <div class="flex flex-wrap items-center gap-2">
            <input id="ds-files-search" type="search" value="${escHtml(this.searchQuery)}" placeholder="🔍 Tìm tên tập tin..." class="flex-1 min-w-[180px] px-3.5 py-2 rounded-xl bg-zinc-900 border border-zinc-700 text-xs text-zinc-100" />
            <button type="button" id="btn-ds-sort-toggle" class="px-3 py-2 rounded-xl bg-zinc-900 border border-zinc-700 hover:bg-zinc-800 text-xs font-bold text-zinc-200 cursor-pointer">
              ${this.filesSortMode === 'newest' ? '↕️ Mới nhất' : '🔤 A → Z'}
            </button>
            <button type="button" id="btn-ds-view-toggle" class="px-3 py-2 rounded-xl bg-zinc-900 border border-zinc-700 hover:bg-zinc-800 text-xs font-bold text-zinc-200 cursor-pointer">
              ${this.filesViewMode === 'list' ? '⊞ Lưới' : '☰ Danh sách'}
            </button>
          </div>

          <div class="flex items-center gap-1.5 flex-wrap">
            ${folderChips.map((fc) => `
              <button type="button" data-ds-folder="${escHtml(fc.id)}" class="px-3 py-1 rounded-full text-xs font-bold cursor-pointer border transition ${
                this.activeFolderId === fc.id
                  ? 'bg-emerald-600 border-emerald-400 text-white'
                  : 'bg-zinc-900 border-zinc-700 text-zinc-300 hover:bg-zinc-800'
              }">${escHtml(fc.name)}</button>
            `).join('')}
          </div>

          ${this.selectedDocIds.size > 0 ? `
            <div class="p-2.5 rounded-xl border border-emerald-400/50 bg-emerald-950/40 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span class="font-bold text-emerald-200">✅ Đã chọn ${this.selectedDocIds.size} tập tin</span>
              <div class="flex items-center gap-2">
                <button type="button" id="btn-ds-batch-merge" class="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold cursor-pointer">🔗 Gộp thành 1 PDF</button>
                <button type="button" id="btn-ds-batch-delete" class="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-bold cursor-pointer">🗑️ Xóa đã chọn</button>
                <button type="button" id="btn-ds-batch-clear" class="px-2.5 py-1.5 rounded-lg bg-zinc-800 text-zinc-200 font-bold cursor-pointer">Bỏ chọn</button>
              </div>
            </div>
          ` : ''}

          ${this.renderDocsListHtml(list, false)}

          ${Array.isArray(this.unifiedProjects) && this.unifiedProjects.length && NS.docVault?.renderProjectsGalleryHtml ? `
            <div class="pt-4 border-t border-zinc-800 space-y-2.5">
              <div class="flex items-center justify-between gap-2">
                <h3 class="text-sm font-bold text-amber-200">🗂️ Dự Án Đã Lưu Gần Đây (ĐăngScammer · ĐăngLườiChépTay · ĐăngLovePDF)</h3>
                <span class="text-[11px] text-zinc-400 font-bold">${this.unifiedProjects.length} dự án</span>
              </div>
              <div id="ds-unified-vault-host">${NS.docVault.renderProjectsGalleryHtml(this.unifiedProjects, { studioId: 'all', maxItems: 12 })}</div>
            </div>
          ` : ''}
        </div>
      `;

      body.querySelector('#btn-ds-files-import-file')?.addEventListener('click', () => this.launchTool('import_file'));
      body.querySelector('#btn-ds-files-import-img')?.addEventListener('click', () => this.launchTool('import_image'));
      body.querySelector('#btn-ds-files-new-folder')?.addEventListener('click', async () => {
        const name = global.prompt('Nhập tên thư mục mới (VD: Bài tập, Hợp đồng, Giấy tờ tùy thân):');
        if (!name || !name.trim()) return;
        await this.core.vault.createFolder(name.trim());
        await this.refreshVault();
        this.toast(`✅ Đã tạo thư mục "${name.trim()}"!`, 'success', 2500);
        this.renderMainView();
      });
      body.querySelector('#ds-files-search')?.addEventListener('input', (ev) => {
        this.searchQuery = ev.target.value || '';
        this.renderFilesTab(body);
        const inp = body.querySelector('#ds-files-search');
        if (inp) { inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length); }
      });
      body.querySelector('#btn-ds-sort-toggle')?.addEventListener('click', () => {
        this.filesSortMode = this.filesSortMode === 'newest' ? 'az' : 'newest';
        this.renderMainView();
      });
      body.querySelector('#btn-ds-view-toggle')?.addEventListener('click', () => {
        this.filesViewMode = this.filesViewMode === 'list' ? 'grid' : 'list';
        this.renderMainView();
      });
      body.querySelectorAll('[data-ds-folder]').forEach((b) => {
        b.addEventListener('click', () => {
          this.activeFolderId = b.getAttribute('data-ds-folder') || 'all';
          this.renderMainView();
        });
      });
      body.querySelector('#btn-ds-batch-clear')?.addEventListener('click', () => {
        this.selectedDocIds.clear();
        this.renderMainView();
      });
      body.querySelector('#btn-ds-batch-delete')?.addEventListener('click', async () => {
        for (const id of Array.from(this.selectedDocIds)) {
          await this.core.vault.deleteDocument(id);
        }
        this.selectedDocIds.clear();
        await this.refreshVault();
        this.toast('🗑️ Đã xóa các tập tin đã chọn.', 'info', 2500);
        this.renderMainView();
      });
      body.querySelector('#btn-ds-batch-merge')?.addEventListener('click', async () => {
        const chosen = this.docs.filter((d) => this.selectedDocIds.has(d.id));
        const allPages = chosen.flatMap((d) => (d.pages || []).map((p) => p.processedDataUrl || p.dataUrl || p.origDataUrl)).filter(Boolean);
        if (!allPages.length) return this.toast('⚠️ Các tập tin đã chọn chưa có trang ảnh để gộp.', 'warning');
        this.toast('⏳ Đang gộp thành 1 tệp PDF...', 'info', 2000);
        const pdfBlob = await this.core.buildPdfBlobFromPageDataUrls(allPages);
        const mergedPages = chosen.flatMap((d) => d.pages || []);
        await this.core.vault.saveDocument({
          name: `HopNhat_${chosen.length}_TapTin_${this.core.formatDateShort(Date.now()).replace(/[/: ]/g, '-')}`,
          pages: mergedPages,
          sourceType: 'merged',
        });
        this.downloadBlob(pdfBlob, `DangScammer_HopNhat_${Date.now()}.pdf`);
        this.selectedDocIds.clear();
        await this.refreshVault();
        this.toast(`✅ Đã gộp ${allPages.length} trang thành 1 tệp PDF & lưu vào Kho!`, 'success', 3600);
        this.renderMainView();
      });
      this.bindDocCardActions(body);
      const uvHost = body.querySelector('#ds-unified-vault-host');
      if (uvHost && NS.docVault?.bindProjectsGalleryEvents) {
        NS.docVault.bindProjectsGalleryEvents(uvHost, {
          onDeleted: async () => {
            await this.refreshVault();
            this.renderMainView();
          },
        });
      }
    }

    renderDocsListHtml(list, isHome) {
      if (!list.length) {
        return `
          <div class="rounded-2xl border border-dashed border-zinc-700 bg-zinc-900/50 p-8 text-center space-y-3">
            <div class="text-4xl">📸</div>
            <div class="text-sm font-bold text-zinc-200">Chưa có tập tin nào trong Kho ĐăngScammer</div>
            <p class="text-xs text-zinc-400 max-w-md mx-auto">Bấm nút <b>📷 Quét</b>, <b>🖼️ Nhập ảnh</b> hoặc <b>📂 Nhập tập tin</b> để bắt đầu. Mọi tài liệu bạn mở/quét sẽ được tự động lưu bền vững ngay trên máy!</p>
            <div class="flex flex-wrap justify-center gap-2">
              <button type="button" id="btn-ds-empty-scan" class="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer">📷 Bắt đầu Quét ngay</button>
              <button type="button" id="btn-ds-empty-import" class="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold cursor-pointer">📂 Nhập tập tin sẵn có</button>
            </div>
          </div>
        `;
      }
      if (!isHome && this.filesViewMode === 'grid') {
        return `<div class="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
          ${list.map((d) => `
            <div class="rounded-2xl border border-zinc-800 bg-zinc-900/90 p-2.5 flex flex-col gap-2">
              <div class="relative aspect-[3/4] rounded-xl bg-zinc-950 overflow-hidden flex items-center justify-center border border-zinc-800">
                ${d.thumbUrl ? `<img src="${d.thumbUrl}" alt="" class="w-full h-full object-cover" />` : '<span class="text-3xl">📄</span>'}
                <input type="checkbox" data-ds-doc-check="${escHtml(d.id)}" ${this.selectedDocIds.has(d.id) ? 'checked' : ''} class="absolute top-2 right-2 w-4 h-4 accent-emerald-500 cursor-pointer" />
                <span class="absolute bottom-1.5 left-1.5 px-1.5 py-0.5 rounded bg-black/75 text-[10px] font-bold text-emerald-300">${d.pageCount || 1} trang</span>
              </div>
              <div class="text-xs font-bold text-zinc-100 truncate" title="${escHtml(d.name)}">${escHtml(d.name)}</div>
              <div class="text-[10.5px] text-zinc-400">${escHtml(this.core.formatDateShort(d.updatedAt))}</div>
              <div class="grid grid-cols-2 gap-1 pt-1">
                <button type="button" data-ds-doc-act="view" data-ds-doc-id="${escHtml(d.id)}" class="py-1.5 rounded-lg bg-zinc-800 hover:bg-emerald-600 text-[11px] font-bold text-zinc-100 cursor-pointer">👁️ Xem</button>
                <button type="button" data-ds-doc-act="pdf" data-ds-doc-id="${escHtml(d.id)}" class="py-1.5 rounded-lg bg-zinc-800 hover:bg-sky-600 text-[11px] font-bold text-zinc-100 cursor-pointer">⬇️ PDF</button>
              </div>
            </div>
          `).join('')}
        </div>`;
      }

      return `<div class="space-y-2.5">
        ${list.map((d) => `
          <div class="rounded-2xl border border-zinc-800 bg-zinc-900/85 hover:border-zinc-700 p-3 space-y-2.5 transition">
            <div class="flex items-center gap-3">
              <div data-ds-doc-act="view" data-ds-doc-id="${escHtml(d.id)}" class="w-14 h-16 rounded-xl bg-zinc-950 border border-zinc-800 overflow-hidden shrink-0 flex items-center justify-center cursor-pointer">
                ${d.thumbUrl ? `<img src="${d.thumbUrl}" alt="" class="w-full h-full object-cover" />` : '<span class="text-2xl">📄</span>'}
              </div>
              <div class="min-w-0 flex-1 cursor-pointer" data-ds-doc-act="view" data-ds-doc-id="${escHtml(d.id)}">
                <div class="text-xs sm:text-sm font-bold text-zinc-100 truncate">${escHtml(d.name)}</div>
                <div class="text-[11px] text-zinc-400 mt-0.5 flex items-center gap-2 flex-wrap">
                  <span>${escHtml(this.core.formatDateShort(d.updatedAt))}</span>
                  <span>·</span>
                  <span class="text-emerald-300 font-bold">📑 ${d.pageCount || 1} trang</span>
                </div>
              </div>
              <div class="flex items-center gap-1.5 shrink-0">
                <input type="checkbox" data-ds-doc-check="${escHtml(d.id)}" ${this.selectedDocIds.has(d.id) ? 'checked' : ''} aria-label="Chọn tập tin" class="w-4 h-4 accent-emerald-500 cursor-pointer" />
                <button type="button" data-ds-doc-act="rename" data-ds-doc-id="${escHtml(d.id)}" title="Đổi tên" class="px-2 py-1 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-xs cursor-pointer">✏️</button>
                <button type="button" data-ds-doc-act="delete" data-ds-doc-id="${escHtml(d.id)}" title="Xóa" class="px-2 py-1 rounded-lg bg-zinc-800 hover:bg-rose-600 text-xs cursor-pointer">🗑️</button>
              </div>
            </div>
            <!-- 3 nút hành động nhanh giống hệt CamScanner (Chia sẻ / Thành Word / Xem) -->
            <div class="grid grid-cols-3 sm:grid-cols-4 gap-1.5 pt-1 border-t border-zinc-800/80">
              <button type="button" data-ds-doc-act="pdf" data-ds-doc-id="${escHtml(d.id)}" class="py-1.5 px-2 rounded-xl bg-zinc-800 hover:bg-emerald-600 text-zinc-100 text-[11px] font-bold cursor-pointer">📤 Chia sẻ / PDF</button>
              <button type="button" data-ds-doc-act="word" data-ds-doc-id="${escHtml(d.id)}" class="py-1.5 px-2 rounded-xl bg-zinc-800 hover:bg-sky-600 text-zinc-100 text-[11px] font-bold cursor-pointer">📘 Thành Word</button>
              <button type="button" data-ds-doc-act="view" data-ds-doc-id="${escHtml(d.id)}" class="py-1.5 px-2 rounded-xl bg-zinc-800 hover:bg-amber-600 text-zinc-100 text-[11px] font-bold cursor-pointer">👁️ Xem &amp; Sửa</button>
              <button type="button" data-ds-doc-act="long_img" data-ds-doc-id="${escHtml(d.id)}" class="hidden sm:block py-1.5 px-2 rounded-xl bg-zinc-800 hover:bg-violet-600 text-zinc-100 text-[11px] font-bold cursor-pointer">📜 Ảnh dài</button>
            </div>
          </div>
        `).join('')}
      </div>`;
    }

    bindDocCardActions(body) {
      body.querySelector('#btn-ds-empty-scan')?.addEventListener('click', () => this.launchTool('scan_doc'));
      body.querySelector('#btn-ds-empty-import')?.addEventListener('click', () => this.launchTool('import_file'));

      body.querySelectorAll('[data-ds-doc-check]').forEach((chk) => {
        chk.addEventListener('change', () => {
          const id = chk.getAttribute('data-ds-doc-check');
          if (chk.checked) this.selectedDocIds.add(id);
          else this.selectedDocIds.delete(id);
          if (this.activeTab === 'files') this.renderMainView();
        });
      });

      body.querySelectorAll('[data-ds-doc-act]').forEach((el) => {
        el.addEventListener('click', async (ev) => {
          ev.stopPropagation();
          const act = el.getAttribute('data-ds-doc-act');
          const id = el.getAttribute('data-ds-doc-id');
          const doc = await this.core.vault.getDocument(id);
          if (!doc) return;

          if (act === 'delete') {
            await this.core.vault.deleteDocument(id);
            this.selectedDocIds.delete(id);
            await this.refreshVault();
            this.toast('🗑️ Đã xóa tập tin khỏi Kho.', 'info', 2200);
            this.renderMainView();
          } else if (act === 'rename') {
            const nn = global.prompt('Nhập tên mới cho tập tin:', doc.name);
            if (!nn || !nn.trim()) return;
            await this.core.vault.renameDocument(id, nn.trim());
            await this.refreshVault();
            this.renderMainView();
          } else if (act === 'view') {
            this.activeDoc = doc;
            this.scanPages = (doc.pages || []).map((p) => ({ ...p }));
            this.activePageIdx = 0;
            this.activeTool = ALL_TOOLS.find((t) => t.id === 'scan_doc');
            this.updateChrome();
            this.renderScanEditorWorkspace();
          } else if (act === 'pdf') {
            const urls = (doc.pages || []).map((p) => p.processedDataUrl || p.dataUrl || p.origDataUrl).filter(Boolean);
            if (!urls.length) return;
            const blob = await this.core.buildPdfBlobFromPageDataUrls(urls);
            if (global.navigator?.share && global.navigator?.canShare) {
              try {
                const file = new File([blob], `${doc.name}.pdf`, { type: 'application/pdf' });
                if (global.navigator.canShare({ files: [file] })) {
                  await global.navigator.share({ files: [file], title: doc.name });
                  return;
                }
              } catch (_eSh) {}
            }
            this.downloadBlob(blob, `${doc.name}.pdf`);
            this.toast('✅ Đã xuất tệp PDF sắc nét!', 'success', 2600);
          } else if (act === 'long_img') {
            const urls = (doc.pages || []).map((p) => p.processedDataUrl || p.dataUrl || p.origDataUrl).filter(Boolean);
            if (!urls.length) return;
            const canvases = await Promise.all(urls.map(async (u) => this.core.imageToCanvas(await this.core.loadImageFromUrl(u), 1400)));
            const longCv = this.core.stitchCanvasesToLongImage(canvases);
            if (longCv) {
              longCv.toBlob((bl) => {
                if (bl) this.downloadBlob(bl, `${doc.name}_AnhDai.png`);
                this.toast('✅ Đã ghép thành 1 ảnh dài liền mạch!', 'success', 2600);
              }, 'image/png');
            }
          } else if (act === 'word') {
            this.activeDoc = doc;
            this.launchTool('to_word', { presetDoc: doc });
          }
        });
      });
    }

    // ------------------------------------------------------------------------
    // TAB 3: CÔNG CỤ (5 CỤM RÚT GỌN Y HỆT ĐĂNGLOVEPDF & CAMSCANNER)
    // ------------------------------------------------------------------------
    renderToolsTab(body) {
      const q = this.searchQuery.trim().toLowerCase();
      const accentBorder = {
        emerald: 'border-emerald-500/45 bg-emerald-950/20',
        sky: 'border-sky-500/45 bg-sky-950/20',
        amber: 'border-amber-500/45 bg-amber-950/20',
        violet: 'border-violet-500/45 bg-violet-950/20',
        teal: 'border-teal-500/45 bg-teal-950/20',
      };
      const allCollapsed = TOOL_GROUPS.every((g) => this.collapsedGroups.has(g.id));

      const clustersHtml = TOOL_GROUPS.map((grp) => {
        const matched = grp.tools.filter((t) => !q || `${t.name} ${t.desc}`.toLowerCase().includes(q));
        if (!matched.length) return '';
        const isClosed = !q && this.collapsedGroups.has(grp.id);
        return `
          <div class="rounded-2xl border ${accentBorder[grp.accent] || 'border-zinc-800 bg-zinc-900/60'} overflow-hidden">
            <button type="button" data-ds-toggle-grp="${grp.id}" class="w-full px-4 py-3 flex items-center justify-between gap-2 text-left hover:bg-white/5 transition cursor-pointer">
              <div class="min-w-0">
                <div class="text-xs sm:text-sm font-bold text-zinc-100">${escHtml(grp.title)} <span class="text-[11px] font-semibold text-zinc-400">(${matched.length} công cụ)</span></div>
                <div class="text-[11px] text-zinc-400 truncate mt-0.5">${escHtml(grp.subtitle)}</div>
              </div>
              <span class="px-2.5 py-1 rounded-lg bg-zinc-900/90 border border-zinc-700 text-[11px] font-bold text-zinc-200 shrink-0">${isClosed ? '▼ Mở' : '▲ Thu gọn'}</span>
            </button>
            <div class="${isClosed ? 'hidden' : ''} p-3 pt-1 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5">
              ${matched.map((t) => `
                <button type="button" data-ds-tool="${t.id}" data-at-id="mod52-tool-${t.id}" class="group text-left p-3 rounded-xl border border-zinc-800 bg-zinc-950/85 hover:border-emerald-400/70 hover:bg-zinc-900 transition flex flex-col gap-1.5 cursor-pointer">
                  <div class="flex items-center gap-2">
                    <span class="w-9 h-9 rounded-xl bg-zinc-900 border border-zinc-700 group-hover:border-emerald-400/60 flex items-center justify-center text-lg shrink-0">${t.icon}</span>
                    <span class="text-xs sm:text-[13px] font-bold text-zinc-100 group-hover:text-emerald-200 leading-snug">${escHtml(t.name)}</span>
                  </div>
                  <p class="text-[11px] text-zinc-400 leading-relaxed line-clamp-2">${escHtml(t.desc)}</p>
                </button>
              `).join('')}
            </div>
          </div>
        `;
      }).join('');

      body.innerHTML = `
        <div class="max-w-6xl mx-auto space-y-3.5 pb-12">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <input id="ds-tools-search" type="search" value="${escHtml(this.searchQuery)}" placeholder="🔍 Tìm nhanh trong 30 công cụ ĐăngScammer (VD: Thẻ ID, Xóa dấu, CountCam, Ảnh dài...)" class="flex-1 min-w-[220px] px-3.5 py-2.5 rounded-xl bg-zinc-900 border border-zinc-700 text-xs text-zinc-100" />
            <button type="button" id="btn-ds-toggle-all-grps" class="px-3.5 py-2.5 rounded-xl border border-zinc-700 bg-zinc-900 hover:bg-zinc-800 text-xs font-bold text-zinc-200 cursor-pointer">
              ${allCollapsed ? '▼ Mở tất cả 5 cụm' : '▲ Thu gọn tất cả 5 cụm'}
            </button>
          </div>
          ${clustersHtml || '<div class="text-center py-10 text-xs text-zinc-400">Không tìm thấy công cụ khớp từ khóa.</div>'}
        </div>
      `;

      body.querySelector('#ds-tools-search')?.addEventListener('input', (ev) => {
        this.searchQuery = ev.target.value || '';
        this.renderToolsTab(body);
        const inp = body.querySelector('#ds-tools-search');
        if (inp) { inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length); }
      });
      body.querySelector('#btn-ds-toggle-all-grps')?.addEventListener('click', () => {
        if (allCollapsed) this.collapsedGroups.clear();
        else TOOL_GROUPS.forEach((g) => this.collapsedGroups.add(g.id));
        this.renderToolsTab(body);
      });
      body.querySelectorAll('[data-ds-toggle-grp]').forEach((b) => {
        b.addEventListener('click', () => {
          const gid = b.getAttribute('data-ds-toggle-grp');
          if (this.collapsedGroups.has(gid)) this.collapsedGroups.delete(gid);
          else this.collapsedGroups.add(gid);
          this.renderToolsTab(body);
        });
      });
      body.querySelectorAll('[data-ds-tool]').forEach((b) => {
        b.addEventListener('click', () => this.launchTool(b.getAttribute('data-ds-tool')));
      });
    }

    // ------------------------------------------------------------------------
    // BỘ ĐIỀU PHỐI MỞ 30 CÔNG CỤ
    // ------------------------------------------------------------------------
    launchTool(toolId, opts = {}) {
      const tool = ALL_TOOLS.find((t) => t.id === toolId);
      if (!tool) return;
      this.stopCameraStream();
      this.activeTool = tool;
      this.updateChrome();

      const body = document.getElementById('mod52-studio-body');
      if (!body) return;

      // Nhóm công cụ Scan 4 góc + Bộ lọc chuẩn (Quét tài liệu / Nhập ảnh / Slide 16:9 / Bảng trắng / Sách)
      if (['scan_doc', 'import_image', 'slide_scan', 'whiteboard', 'book_split'].includes(toolId)) {
        this.activeDoc = null;
        this.scanPages = [];
        this.activePageIdx = 0;
        const defaultFilter = toolId === 'whiteboard' ? 'whiteboard' : 'magic_color';
        const forcedAspect = toolId === 'slide_scan' ? 16 / 9 : null;
        this.renderScanEditorWorkspace({ defaultFilter, forcedAspect, isBookSplit: toolId === 'book_split', openCameraImmediately: Boolean(opts.openCameraImmediately) });
      } else if (toolId === 'import_file') {
        this.renderImportFileWorkspace(body);
      } else if (toolId === 'id_card') {
        this.renderIdCardWorkspace(body);
      } else if (toolId === 'id_photo') {
        this.renderIdPhotoWorkspace(body);
      } else if (toolId === 'timestamp_cam') {
        this.renderTimestampWorkspace(body);
      } else if (toolId === 'ocr_text' || toolId === 'formula_scan' || toolId === 'solver_ai') {
        this.renderOcrFormulaSolverWorkspace(body, toolId);
      } else if (toolId === 'translate_img') {
        this.renderTranslateImageWorkspace(body);
      } else if (toolId === 'remove_stamp' || toolId === 'photo_restore' || toolId === 'watermark_doc') {
        this.renderImageFilterStudioWorkspace(body, toolId);
      } else if (toolId === 'smart_erase') {
        this.renderSmartEraseWorkspace(body);
      } else if (toolId === 'sign_doc') {
        this.renderSignDocumentWorkspace(body);
      } else if (toolId === 'count_cam') {
        this.renderCountCamWorkspace(body);
      } else if (toolId === 'scan_qr') {
        this.renderQrScannerWorkspace(body);
      } else if (toolId === 'print_doc') {
        this.renderPrintWorkspace(body);
      } else if (['to_word', 'to_excel', 'to_ppt', 'pdf_to_img', 'pdf_to_long_img', 'merge_files', 'extract_pdf', 'reorder_pages', 'lock_pdf'].includes(toolId)) {
        this.renderConvertAndPdfBridgeWorkspace(body, toolId, opts.presetDoc || null);
      }
      try { NS.i18n?.translateElement?.(body); } catch (_e) {}
    }

    // ------------------------------------------------------------------------
    // CAMERA PHẦN CỨNG TRỰC TIẾP CHUẨN CAMSCANNER HD
    // (BO 4 GÓC XANH REAL-TIME · FLASH · HD · LƯỚI · HƯỚNG · ĐƠN/HÀNG LOẠT · BADGE ĐỎ SỬA ĐỔI)
    // ------------------------------------------------------------------------
    openLiveCameraModal(onCapturedDataUrl, opts = {}) {
      const facing = opts.facing || 'environment';
      const singleShotDirect = Boolean(opts.singleShotDirect);
      const onIdCardPairCaptured = typeof opts.onIdCardPairCaptured === 'function' ? opts.onIdCardPairCaptured : null;
      const customGuideLabel = String(opts.guideLabel || '');
      const initialMode = opts.camMode || (singleShotDirect ? 'scan_doc' : (this.activeTool?.id || 'scan_doc'));
      const allowBatch = singleShotDirect ? false : (opts.allowBatch !== false);
      const onFinishBatch = typeof opts.onFinish === 'function' ? opts.onFinish : null;
      const onUndoLast = typeof opts.onUndoLast === 'function' ? opts.onUndoLast : null;
      const onSwitchMode = typeof opts.onSwitchMode === 'function' ? opts.onSwitchMode : null;
      const onOpenTools = typeof opts.onOpenTools === 'function' ? opts.onOpenTools : null;
      const onImportFile = typeof opts.onImportFile === 'function' ? opts.onImportFile : null;

      document.getElementById('modal-mod52-live-cam')?.remove();
      if (!document.getElementById('mod52-cam-nowrap-guard')) {
        const camStyle = document.createElement('style');
        camStyle.id = 'mod52-cam-nowrap-guard';
        camStyle.textContent = `
          #modal-mod52-live-cam .ds-cam-scroll-x,
          #modal-mod52-live-cam #ds-cam-top-scroll,
          #modal-mod52-live-cam #ds-cam-mode-strip {
            display: flex !important;
            flex-wrap: nowrap !important;
            overflow-x: auto !important;
            overflow-y: hidden !important;
            max-width: 100% !important;
            min-width: 0 !important;
            -webkit-overflow-scrolling: touch;
            scrollbar-width: none;
          }
          #modal-mod52-live-cam .ds-cam-scroll-x::-webkit-scrollbar,
          #modal-mod52-live-cam #ds-cam-top-scroll::-webkit-scrollbar,
          #modal-mod52-live-cam #ds-cam-mode-strip::-webkit-scrollbar {
            display: none;
          }
          #modal-mod52-live-cam #btn-ds-cam-close,
          #modal-mod52-live-cam #ds-cam-top-scroll > button,
          #modal-mod52-live-cam #ds-cam-mode-strip > button,
          #modal-mod52-live-cam .ds-cam-scroll-x > button,
          #modal-mod52-live-cam .ds-cam-btn-nowrap {
            white-space: nowrap !important;
            word-break: keep-all !important;
            overflow-wrap: normal !important;
            flex-shrink: 0 !important;
            width: auto !important;
            min-width: max-content !important;
            max-width: none !important;
          }
        `;
        document.head.appendChild(camStyle);
      }
      const camModal = document.createElement('div');
      camModal.id = 'modal-mod52-live-cam';
      camModal.className = 'fixed inset-0 z-[2147483640] bg-black flex flex-col text-white select-none overflow-hidden';
      camModal.style.cssText = 'position:fixed;inset:0;width:100%;max-width:100vw;height:100dvh;font-family:"Be Vietnam Pro","Noto Sans SC","Noto Sans TC","Noto Sans JP","Noto Sans KR",system-ui,sans-serif;';
      camModal.setAttribute('role', 'dialog');
      camModal.setAttribute('aria-modal', 'true');
      camModal.setAttribute('data-at-id', 'mod52-live-camera-modal');

      let curFacing = facing;
      let flashMode = 'off'; // 'off' | 'on' | 'auto'
      let hwTorchSupported = false;
      let activeCamMode = CAMERA_MODES.some((m) => m.id === initialMode) ? initialMode : 'scan_doc';
      let isBatch = allowBatch ? this.camBatchMode : false;
      let capturedThumbs = (allowBatch && Array.isArray(this.scanPages))
        ? this.scanPages.map((p) => p.thumbUrl || p.processedDataUrl).filter(Boolean)
        : [];
      let liveQuad = null;
      let liveConfidence = 0;
      let idCardStep = 0; // 0 = Mặt trước, 1 = Mặt sau
      let idCardFrontUrl = null;
      let liveGpsText = '';

      camModal.innerHTML = `
        <!-- THANH CÔNG CỤ TRÊN CÙNG GIỐNG CAMSCANNER: ĐÓNG GHIM GÓC TRÁI + DẢI VUỐT NGANG MƯỢT (FLASH · TỰ LỌC HD · HD · LƯỚI · HƯỚNG · CAM) -->
        <div class="relative z-30 w-full max-w-full min-w-0 px-2.5 sm:px-4 py-2 bg-black/95 border-b border-zinc-800/80 flex items-center gap-2 shrink-0">
          <button type="button" id="btn-ds-cam-close" data-at-id="mod52-cam-close" data-at-expect="closes:#modal-mod52-live-cam" aria-label="Đóng Camera" class="ds-cam-btn-nowrap shrink-0 whitespace-nowrap w-auto min-w-max px-3 py-1.5 min-h-[36px] rounded-xl bg-rose-600/90 hover:bg-rose-500 text-white text-xs sm:text-sm font-bold cursor-pointer shadow">✕ Đóng</button>
          <div id="ds-cam-top-scroll" data-at-id="mod52-cam-top-toolbar" class="noir-m-scroll-x ds-cam-scroll-x flex-1 min-w-0 max-w-full flex flex-nowrap items-center gap-2 overflow-x-auto no-scrollbar py-0.5" style="-webkit-overflow-scrolling:touch;">
            <button type="button" id="btn-ds-cam-torch" title="Đèn Flash (Tắt / Bật / Tự động)" class="ds-cam-btn-nowrap shrink-0 whitespace-nowrap w-auto min-w-max px-2.5 py-1.5 min-h-[36px] rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-xs font-bold cursor-pointer">⚡ Flash: Tắt</button>
            <button type="button" id="btn-ds-cam-auto-hd" title="Tự động căn chỉnh & lọc sáng rõ chữ ngay khi chụp" class="ds-cam-btn-nowrap shrink-0 whitespace-nowrap w-auto min-w-max px-2.5 py-1.5 min-h-[36px] rounded-xl border text-xs font-bold cursor-pointer ${this.camAutoEnhance ? 'bg-emerald-600/30 border-emerald-400 text-emerald-200' : 'bg-zinc-900 border-zinc-700 text-zinc-300'}">✨ Tự lọc HD</button>
            <button type="button" id="btn-ds-cam-manual-quad" data-at-id="mod52-cam-manual-quad" title="Tự kéo chỉnh 4 góc bo trực tiếp trên khung Camera (khóa chống nhảy sang trang kế)" class="ds-cam-btn-nowrap shrink-0 whitespace-nowrap w-auto min-w-max px-3 py-1.5 min-h-[36px] rounded-xl border-2 border-amber-300 bg-gradient-to-r from-amber-500/90 to-orange-500/90 hover:from-amber-400 hover:to-orange-400 text-zinc-950 text-xs font-bold cursor-pointer shadow">📐 Bo góc thủ công</button>
            <button type="button" id="btn-ds-cam-auto-shutter" title="Tự động chụp khi 4 góc trang giấy đã khóa ổn định" class="ds-cam-btn-nowrap shrink-0 whitespace-nowrap w-auto min-w-max px-2.5 py-1.5 min-h-[36px] rounded-xl border text-xs font-bold cursor-pointer ${this.camAutoShutter ? 'bg-amber-500/30 border-amber-400 text-amber-200' : 'bg-zinc-900 border-zinc-700 text-zinc-300'}">🎯 Tự chụp</button>
            <button type="button" id="btn-ds-cam-hd" title="Chế độ chụp & bẻ phẳng siêu nét HD (2200px)" class="ds-cam-btn-nowrap shrink-0 whitespace-nowrap w-auto min-w-max px-2.5 py-1.5 min-h-[36px] rounded-xl border text-xs font-bold cursor-pointer ${this.camHdEnabled ? 'bg-white text-black border-white' : 'bg-zinc-900 text-zinc-300 border-zinc-700'}">HD</button>
            <button type="button" id="btn-ds-cam-grid" title="Bật/tắt lưới căn thẳng 3×3" class="ds-cam-btn-nowrap shrink-0 whitespace-nowrap w-auto min-w-max px-2.5 py-1.5 min-h-[36px] rounded-xl border text-xs font-bold cursor-pointer ${this.camGridEnabled ? 'bg-emerald-600/30 border-emerald-400 text-emerald-200' : 'bg-zinc-900 border-zinc-700 text-zinc-300'}">⊞ Lưới</button>
            <button type="button" id="btn-ds-cam-orient" title="Chỉnh hướng xoay ảnh chụp" class="ds-cam-btn-nowrap shrink-0 whitespace-nowrap w-auto min-w-max px-2.5 py-1.5 min-h-[36px] rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-xs font-bold cursor-pointer">↻ Hướng: ${this.camOrientationDeg}°</button>
            <button type="button" id="btn-ds-cam-flip" title="Đảo Camera Trước / Sau" class="ds-cam-btn-nowrap shrink-0 whitespace-nowrap w-auto min-w-max px-2.5 py-1.5 min-h-[36px] rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-xs font-bold cursor-pointer">🔄 Cam</button>
          </div>
        </div>

        <!-- KHUNG NGẮM CAMERA + LỚP CANVAS BO 4 GÓC XANH REAL-TIME + LƯỚI + BADGE SỬA ĐỔI GÓC DƯỚI TRÁI -->
        <div id="ds-cam-stage" class="relative flex-1 min-h-0 flex items-center justify-center bg-black overflow-hidden">
          <video id="ds-cam-video" autoplay playsinline muted class="w-full h-full object-contain"></video>

          <!-- Canvas vẽ khung bo 4 góc màu xanh CamScanner trực tiếp bám sát trang giấy -->
          <canvas id="ds-cam-overlay" class="pointer-events-none absolute inset-0 w-full h-full z-10"></canvas>

          <!-- Lớp lưới 3×3 căn thẳng trang (ẩn/hiện theo nút Lưới) -->
          <div id="ds-cam-grid-overlay" class="${this.camGridEnabled ? '' : 'hidden'} pointer-events-none absolute inset-4 sm:inset-8 border border-emerald-400/50 rounded-xl grid grid-cols-3 grid-rows-3 z-10">
            <div class="border-r border-b border-white/25"></div><div class="border-r border-b border-white/25"></div><div class="border-b border-white/25"></div>
            <div class="border-r border-b border-white/25"></div><div class="border-r border-b border-white/25"></div><div class="border-b border-white/25"></div>
            <div class="border-r border-white/25"></div><div class="border-r border-white/25"></div><div></div>
          </div>

          <!-- Nhãn trạng thái nhận diện 4 góc + Hướng dẫn chế độ (Thẻ ID / Nhãn thời gian / Sách) -->
          <div id="ds-cam-status-pill" class="pointer-events-none absolute top-2.5 left-1/2 -translate-x-1/2 z-20 px-3 py-1 rounded-full bg-black/70 border border-emerald-400/60 text-[11px] font-bold text-emerald-200 whitespace-nowrap shadow">
            🎯 Đang tự dò 4 góc trang giấy...
          </div>

          <!-- Khung dẫn hướng riêng cho Thẻ ID / Sách / Nhãn thời gian -->
          <div id="ds-cam-mode-guide" class="pointer-events-none absolute inset-0 z-15 flex items-center justify-center"></div>

          <!-- Hiệu ứng nháy màn hình khi chụp / Flash giả lập trời tối -->
          <div id="ds-cam-flash-veil" class="pointer-events-none hidden fixed inset-0 z-[2147483645] bg-white opacity-95"></div>

          <!-- Ô ĐƠN / HÀNG LOẠT NGAY PHÍA TRÊN THANH CHẾ ĐỘ (GIỐNG ẢNH 1 CAMSCANNER) -->
          ${allowBatch ? `
            <div class="absolute bottom-3 left-1/2 -translate-x-1/2 z-20 flex items-center p-0.5 rounded-full bg-black/75 border border-white/20 backdrop-blur-md">
              <button type="button" id="btn-ds-cam-mode-single" class="ds-cam-btn-nowrap shrink-0 whitespace-nowrap w-auto min-w-max px-3.5 py-1 rounded-full text-xs font-bold cursor-pointer transition ${!isBatch ? 'bg-zinc-200 text-black shadow' : 'text-zinc-300 hover:text-white'}">Đơn</button>
              <button type="button" id="btn-ds-cam-mode-batch" class="ds-cam-btn-nowrap shrink-0 whitespace-nowrap w-auto min-w-max px-3.5 py-1 rounded-full text-xs font-bold cursor-pointer transition ${isBatch ? 'bg-zinc-200 text-black shadow' : 'text-zinc-300 hover:text-white'}">Hàng loạt</button>
            </div>
          ` : ''}

          <!-- GÓC DƯỚI BÊN TRÁI: ẢNH THU NHỎ + CHẤM TRÒN ĐỎ BÁO SỐ ẢNH ĐÃ CHỤP + NÚT SỬA ĐỔI (Y HỆT CAMSCANNER) -->
          <button type="button" id="ds-cam-captured-dock" class="${capturedThumbs.length ? 'flex' : 'hidden'} absolute bottom-3 left-3 z-30 flex-col items-center gap-1 cursor-pointer group" title="Mở sửa đổi các trang đã chụp">
            <div class="relative w-14 h-16 rounded-lg border-2 border-white/90 bg-zinc-900 overflow-visible shadow-2xl">
              <img id="ds-cam-last-thumb" src="${capturedThumbs[capturedThumbs.length - 1] || ''}" alt="Ảnh vừa chụp" class="w-full h-full object-cover rounded-md" />
              <span id="ds-cam-count-badge" class="absolute -top-2 -right-2 min-w-[22px] h-[22px] px-1 rounded-full bg-red-600 text-white text-[11px] font-bold flex items-center justify-center shadow-lg border border-white/90">${capturedThumbs.length}</span>
            </div>
            <span class="px-2.5 py-0.5 rounded-full bg-emerald-500 group-hover:bg-emerald-400 text-white text-[11px] font-bold shadow whitespace-nowrap">Sửa đổi ›</span>
          </button>

          <!-- HỘP DỰ PHÒNG KHI KHÔNG CÓ CAMERA PHẦN CỨNG (PC / CHƯA CẤP QUYỀN) -->
          <div id="ds-cam-err" class="hidden absolute inset-x-4 max-w-md mx-auto z-30 p-4 rounded-2xl bg-zinc-900/95 border border-amber-400/60 text-center space-y-2.5">
            <div class="text-2xl">📷</div>
            <div id="ds-cam-err-txt" class="text-xs font-bold text-amber-200 leading-relaxed"></div>
            <label class="inline-block px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer">
              🖼️ Chụp bằng Camera máy / Chọn ảnh
              <input id="ds-cam-fallback-file" type="file" accept="image/*" capture="environment" multiple class="hidden" />
            </label>
          </div>
        </div>

        <!-- DẢI CHẾ ĐỘ QUÉT CAMSCANNER VUỐT NGANG CẢM ỨNG MƯỢT (THÀNH WORD · KÝ TÊN · QUÉT · XÓA THÔNG MINH · THẺ ID · NHÃN THỜI GIAN · SÁCH · BẢNG TRẮNG) -->
        <div id="ds-cam-mode-strip" data-at-id="mod52-cam-mode-strip" class="noir-m-scroll-x ds-cam-scroll-x relative z-30 w-full max-w-full min-w-0 bg-black border-t border-zinc-900 px-3 py-2 flex flex-nowrap items-center gap-2 overflow-x-auto no-scrollbar justify-start sm:justify-center shrink-0" style="-webkit-overflow-scrolling:touch;">
          ${CAMERA_MODES.map((m) => `
            <button type="button" data-ds-cam-mode="${m.id}" class="ds-cam-btn-nowrap shrink-0 whitespace-nowrap w-auto min-w-max px-2.5 py-1.5 min-h-[34px] rounded-lg text-xs font-bold cursor-pointer transition relative ${
              activeCamMode === m.id ? 'text-emerald-400 bg-emerald-950/40' : 'text-zinc-300 hover:text-white'
            }">${escHtml(m.label)}${activeCamMode === m.id ? '<span class="block mx-auto mt-0.5 w-1.5 h-1.5 rounded-full bg-emerald-400"></span>' : ''}</button>
          `).join('')}
        </div>

        <!-- THANH CHỤP DƯỚI ĐÁY (CHƯA CHỤP: TÍNH NĂNG · SHUTTER · NHẬP ẢNH · NHẬP TẬP TIN | ĐÃ CHỤP: HOÀN TÁC · SHUTTER · HOÀN THÀNH) -->
        <div class="relative z-30 px-3 sm:px-4 py-3 pb-4 bg-black flex items-center justify-between gap-2 shrink-0">
          <div class="flex items-center gap-2 min-w-[84px] justify-start">
            <button type="button" id="btn-ds-cam-features" class="ds-cam-btn-nowrap shrink-0 whitespace-nowrap w-auto min-w-max ${capturedThumbs.length ? 'hidden' : 'flex'} flex-col items-center gap-0.5 px-2 py-1 rounded-xl hover:bg-zinc-900 text-zinc-200 text-[11px] font-bold cursor-pointer">
              <span class="text-lg">⊞</span><span>Tính năng</span>
            </button>
            <button type="button" id="btn-ds-cam-undo" class="ds-cam-btn-nowrap shrink-0 whitespace-nowrap w-auto min-w-max ${capturedThumbs.length ? 'flex' : 'hidden'} flex-col items-center gap-0.5 px-2 py-1 rounded-xl hover:bg-zinc-900 text-zinc-200 text-[11px] font-bold cursor-pointer">
              <span class="text-lg">↩️</span><span>Hoàn tác</span>
            </button>
          </div>

          <button type="button" id="btn-ds-cam-shutter" data-at-id="mod52-cam-shutter" aria-label="Chụp ảnh tài liệu" class="w-[68px] h-[68px] rounded-full p-1 bg-transparent border-[4px] border-emerald-400 hover:border-emerald-300 active:scale-95 transition cursor-pointer shadow-[0_0_24px_rgba(16,185,129,0.45)] flex items-center justify-center shrink-0">
            <span class="w-full h-full rounded-full bg-white block"></span>
          </button>

          <div class="flex items-center gap-1.5 min-w-[84px] justify-end">
            <div id="ds-cam-right-idle" class="${capturedThumbs.length ? 'hidden' : 'flex'} items-center gap-1.5">
              <label class="shrink-0 whitespace-nowrap flex flex-col items-center gap-0.5 px-2 py-1 rounded-xl hover:bg-zinc-900 text-zinc-200 text-[11px] font-bold cursor-pointer">
                <span class="text-lg">🖼️</span><span>Nhập ảnh</span>
                <input id="ds-cam-pick-gallery" type="file" accept="image/*" multiple class="hidden" />
              </label>
              <label class="shrink-0 whitespace-nowrap flex flex-col items-center gap-0.5 px-2 py-1 rounded-xl hover:bg-zinc-900 text-zinc-200 text-[11px] font-bold cursor-pointer">
                <span class="text-lg">📂</span><span>Nhập tệp</span>
                <input id="ds-cam-pick-file" type="file" accept=".pdf,image/*" multiple class="hidden" />
              </label>
            </div>
            <button type="button" id="btn-ds-cam-done" class="ds-cam-btn-nowrap shrink-0 whitespace-nowrap w-auto min-w-max ${capturedThumbs.length ? 'flex' : 'hidden'} px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-white text-xs font-bold cursor-pointer shadow-lg items-center gap-1">
              ✅ Hoàn thành (<span id="ds-cam-done-count">${capturedThumbs.length}</span>)
            </button>
          </div>
        </div>
      `;
      document.body.appendChild(camModal);

      const videoEl = camModal.querySelector('#ds-cam-video');
      const overlayCv = camModal.querySelector('#ds-cam-overlay');
      const stageEl = camModal.querySelector('#ds-cam-stage');
      const statusPill = camModal.querySelector('#ds-cam-status-pill');
      const modeGuideEl = camModal.querySelector('#ds-cam-mode-guide');
      const errBox = camModal.querySelector('#ds-cam-err');
      const errTxt = camModal.querySelector('#ds-cam-err-txt');
      const torchBtn = camModal.querySelector('#btn-ds-cam-torch');
      const autoHdBtn = camModal.querySelector('#btn-ds-cam-auto-hd');
      const hdBtn = camModal.querySelector('#btn-ds-cam-hd');
      const gridBtn = camModal.querySelector('#btn-ds-cam-grid');
      const gridOverlay = camModal.querySelector('#ds-cam-grid-overlay');
      const orientBtn = camModal.querySelector('#btn-ds-cam-orient');
      const flashVeil = camModal.querySelector('#ds-cam-flash-veil');
      const dockBtn = camModal.querySelector('#ds-cam-captured-dock');
      const lastThumbImg = camModal.querySelector('#ds-cam-last-thumb');
      const countBadge = camModal.querySelector('#ds-cam-count-badge');
      const doneBtn = camModal.querySelector('#btn-ds-cam-done');
      const doneCount = camModal.querySelector('#ds-cam-done-count');
      const featBtn = camModal.querySelector('#btn-ds-cam-features');
      const undoBtn = camModal.querySelector('#btn-ds-cam-undo');
      const rightIdle = camModal.querySelector('#ds-cam-right-idle');

      const updateCapturedDockUi = () => {
        const cnt = capturedThumbs.length;
        if (cnt > 0) {
          dockBtn?.classList.remove('hidden');
          dockBtn?.classList.add('flex');
          if (lastThumbImg) lastThumbImg.src = capturedThumbs[cnt - 1];
          if (countBadge) countBadge.textContent = String(cnt);
          if (doneCount) doneCount.textContent = String(cnt);
          doneBtn?.classList.remove('hidden');
          doneBtn?.classList.add('flex');
          undoBtn?.classList.remove('hidden');
          undoBtn?.classList.add('flex');
          featBtn?.classList.add('hidden');
          featBtn?.classList.remove('flex');
          rightIdle?.classList.add('hidden');
          rightIdle?.classList.remove('flex');
        } else {
          dockBtn?.classList.add('hidden');
          dockBtn?.classList.remove('flex');
          doneBtn?.classList.add('hidden');
          doneBtn?.classList.remove('flex');
          undoBtn?.classList.add('hidden');
          undoBtn?.classList.remove('flex');
          featBtn?.classList.remove('hidden');
          featBtn?.classList.add('flex');
          rightIdle?.classList.remove('hidden');
          rightIdle?.classList.add('flex');
        }
      };

      const renderModeGuide = () => {
        if (!modeGuideEl) return;
        if (activeCamMode === 'id_card') {
          modeGuideEl.innerHTML = `
            <div class="w-[84%] max-w-[440px] aspect-[1.586/1] rounded-2xl border-2 border-dashed border-emerald-400 bg-emerald-500/10 flex flex-col items-center justify-between p-3 shadow-[0_0_0_9999px_rgba(0,0,0,0.42)]">
              <span class="px-2.5 py-0.5 rounded-full bg-emerald-600 text-white text-[11px] font-bold">🪪 ${idCardStep === 0 ? 'Bước 1/2: Đặt MẶT TRƯỚC Thẻ ID vào khung' : 'Bước 2/2: Đặt MẶT SAU Thẻ ID vào khung'}</span>
              <span class="text-[11px] text-emerald-200 font-bold">Tự động bẻ phẳng &amp; ghép 2 mặt chuẩn A4</span>
            </div>
          `;
        } else if (activeCamMode === 'book_split') {
          modeGuideEl.innerHTML = `
            <div class="w-full h-full flex items-center justify-center relative">
              <div class="h-[88%] border-l-2 border-dashed border-amber-400/90"></div>
              <span class="absolute top-12 px-3 py-1 rounded-full bg-amber-500/85 text-black text-[11px] font-bold">📖 Căn gáy sách vào đường vàng để tự tách 2 trang</span>
            </div>
          `;
        } else if (activeCamMode === 'timestamp_cam') {
          const nowStr = this.core.formatDateShort(Date.now());
          modeGuideEl.innerHTML = `
            <div class="absolute bottom-14 right-3 px-3 py-1.5 rounded-xl bg-black/75 border border-emerald-400/70 text-[11px] text-amber-200 font-bold leading-snug">
              <div>🕒 ${escHtml(nowStr)}</div>
              ${liveGpsText ? `<div class="text-emerald-200">📍 ${escHtml(liveGpsText)}</div>` : '<div class="text-zinc-300">📍 Tự đóng nhãn thời gian lên ảnh</div>'}
            </div>
          `;
        } else {
          modeGuideEl.innerHTML = '';
        }
      };

      const closeCam = (triggerFinish = false) => {
        this.stopCameraStream();
        camModal.remove();
        if (triggerFinish && onFinishBatch) onFinishBatch();
      };

      // VÒNG LẶP VẼ KHUNG BO 4 GÓC XANH CAMSCANNER REAL-TIME (~10 FPS · KHÓA ỔN ĐỊNH V3 CHỐNG NHẢY LOẠN!)
      const quadTracker = this.core.createQuadStabilityTracker
        ? this.core.createQuadStabilityTracker({ jumpThresh: 0.14, consensusNeeded: 3, lockFramesNeeded: 6 })
        : null;
      let lastDetectTs = 0;
      let liveLocked = false;
      let liveLockProgress = 0;
      let autoCaptureTriggeredAt = 0;
      let manualCamQuadMode = false;
      let draggingCamCornerIdx = -1;
      let lastCamDrawBox = { offX: 0, offY: 0, drawW: 1, drawH: 1 };

      const manualQuadBtn = camModal.querySelector('#btn-ds-cam-manual-quad');
      const syncManualCamQuadUi = () => {
        if (overlayCv) {
          overlayCv.classList.toggle('pointer-events-none', !manualCamQuadMode);
          overlayCv.classList.toggle('pointer-events-auto', manualCamQuadMode);
          overlayCv.style.touchAction = manualCamQuadMode ? 'none' : '';
          overlayCv.style.cursor = manualCamQuadMode ? 'crosshair' : '';
        }
        if (manualQuadBtn) {
          manualQuadBtn.textContent = manualCamQuadMode ? '🔒 Đang bo thủ công (Bấm về Tự động)' : '📐 Bo góc thủ công';
          manualQuadBtn.className = manualCamQuadMode
            ? 'ds-cam-btn-nowrap shrink-0 whitespace-nowrap w-auto min-w-max px-3 py-1.5 min-h-[36px] rounded-xl border-2 border-cyan-300 bg-cyan-500 text-zinc-950 text-xs font-bold cursor-pointer shadow-lg'
            : 'ds-cam-btn-nowrap shrink-0 whitespace-nowrap w-auto min-w-max px-3 py-1.5 min-h-[36px] rounded-xl border-2 border-amber-300 bg-gradient-to-r from-amber-500/90 to-orange-500/90 hover:from-amber-400 hover:to-orange-400 text-zinc-950 text-xs font-bold cursor-pointer shadow';
        }
        if (manualCamQuadMode) {
          if (!Array.isArray(liveQuad) || liveQuad.length !== 4) {
            liveQuad = [
              { x: 0.08, y: 0.08 },
              { x: 0.92, y: 0.08 },
              { x: 0.92, y: 0.92 },
              { x: 0.08, y: 0.92 },
            ];
          }
          liveLocked = true;
          liveConfidence = 0.99;
          if (statusPill) statusPill.textContent = '📐 Bo góc thủ công — Kéo 4 chấm tròn sát mép giấy rồi bấm Chụp!';
        }
      };

      manualQuadBtn?.addEventListener('click', () => {
        manualCamQuadMode = !manualCamQuadMode;
        syncManualCamQuadUi();
      });

      const getCamPointerNorm = (ev) => {
        const r = overlayCv.getBoundingClientRect();
        const cx = ev.clientX - r.left;
        const cy = ev.clientY - r.top;
        const nx = (cx - lastCamDrawBox.offX) / Math.max(1, lastCamDrawBox.drawW);
        const ny = (cy - lastCamDrawBox.offY) / Math.max(1, lastCamDrawBox.drawH);
        return { x: Math.max(0.01, Math.min(0.99, nx)), y: Math.max(0.01, Math.min(0.99, ny)), cx, cy };
      };

      overlayCv?.addEventListener('pointerdown', (ev) => {
        if (!manualCamQuadMode || !Array.isArray(liveQuad) || liveQuad.length !== 4) return;
        const p = getCamPointerNorm(ev);
        let bestIdx = -1;
        let bestDist = 48;
        liveQuad.forEach((pt, idx) => {
          const px = lastCamDrawBox.offX + pt.x * lastCamDrawBox.drawW;
          const py = lastCamDrawBox.offY + pt.y * lastCamDrawBox.drawH;
          const d = Math.hypot(p.cx - px, p.cy - py);
          if (d < bestDist) {
            bestDist = d;
            bestIdx = idx;
          }
        });
        if (bestIdx >= 0) {
          draggingCamCornerIdx = bestIdx;
          overlayCv.setPointerCapture?.(ev.pointerId);
          ev.preventDefault();
        }
      });
      overlayCv?.addEventListener('pointermove', (ev) => {
        if (!manualCamQuadMode || draggingCamCornerIdx < 0 || !Array.isArray(liveQuad)) return;
        const p = getCamPointerNorm(ev);
        liveQuad[draggingCamCornerIdx] = { x: p.x, y: p.y };
        ev.preventDefault();
      });
      overlayCv?.addEventListener('pointerup', () => { draggingCamCornerIdx = -1; });
      overlayCv?.addEventListener('pointercancel', () => { draggingCamCornerIdx = -1; });

      const runLiveOverlayLoop = (ts) => {
        if (!document.body.contains(camModal)) return;
        this._camRafId = global.requestAnimationFrame(runLiveOverlayLoop);
        if (!videoEl || !overlayCv || !stageEl || !videoEl.videoWidth || !videoEl.videoHeight) return;

        const rect = stageEl.getBoundingClientRect();
        const cw = Math.max(1, Math.round(rect.width));
        const ch = Math.max(1, Math.round(rect.height));
        if (overlayCv.width !== cw || overlayCv.height !== ch) {
          overlayCv.width = cw;
          overlayCv.height = ch;
        }
        const ctx = overlayCv.getContext('2d');
        ctx.clearRect(0, 0, cw, ch);

        // Tính khung hiển thị thật của video (object-contain) bên trong stage
        const vw = videoEl.videoWidth;
        const vh = videoEl.videoHeight;
        const videoRatio = vw / vh;
        const stageRatio = cw / ch;
        let drawW = cw, drawH = ch, offX = 0, offY = 0;
        if (videoRatio > stageRatio) {
          drawW = cw;
          drawH = cw / videoRatio;
          offY = (ch - drawH) * 0.5;
        } else {
          drawH = ch;
          drawW = ch * videoRatio;
          offX = (cw - drawW) * 0.5;
        }
        lastCamDrawBox = { offX, offY, drawW, drawH };

        // v201 PhanBienGemini: Kích hoạt lại tự động dò 4 góc mượt mà qua quadTracker (EMA + Hysteresis chống rung ~140ms/lượt)
        if (!liveQuad) {
          liveQuad = [
            { x: 0.04, y: 0.04 },
            { x: 0.96, y: 0.04 },
            { x: 0.96, y: 0.96 },
            { x: 0.04, y: 0.96 },
          ];
        }
        if (!manualCamQuadMode && activeCamMode !== 'id_card' && ts - lastDetectTs >= 145) {
          lastDetectTs = ts;
          try {
            const det = this.core.detectDocumentQuad(videoEl, {
              withConfidence: true,
              probeSize: 220,
              camMode: activeCamMode,
            });
            if (det?.quad && quadTracker?.update) {
              const tracked = quadTracker.update(det.quad, det.confidence || 0);
              if (tracked?.quad) {
                liveQuad = tracked.quad;
                liveConfidence = tracked.confidence || 0;
                liveLocked = Boolean(tracked.isLocked);
              }
            } else if (det?.quad) {
              liveQuad = det.quad;
              liveConfidence = det.confidence || 0;
              liveLocked = liveConfidence >= 0.75;
            }
          } catch (_eDetLive) {}
          if (statusPill) {
            statusPill.textContent = liveLocked
              ? '🟢 Đã khóa chắc 4 góc — Giữ yên để chụp sắc nét!'
              : liveConfidence >= 0.62
              ? '🎯 Đang căn 4 góc trang giấy...'
              : '📷 Đưa cả 4 mép giấy vào khung (hoặc chạm kéo 4 chấm góc)';
          }
          if (this.camAutoShutter && liveLocked && liveConfidence >= 0.74 && !capturingBusy && (ts - autoCaptureTriggeredAt > 2600)) {
            autoCaptureTriggeredAt = ts;
            camModal.querySelector('#btn-ds-cam-shutter')?.click?.();
          }
        } else if (statusPill && !manualCamQuadMode && activeCamMode === 'id_card' && ts - lastDetectTs >= 350) {
          lastDetectTs = ts;
          statusPill.textContent = idCardStep === 0 ? '🪪 Canh Mặt Trước Thẻ ID' : '🪪 Canh Mặt Sau Thẻ ID';
        }

        if (liveQuad && activeCamMode !== 'id_card') {
          const pts = liveQuad.map((p) => ({
            x: offX + p.x * drawW,
            y: offY + p.y * drawH,
          }));
          ctx.save();
          ctx.fillStyle = liveLocked ? 'rgba(16, 185, 129, 0.14)' : (liveConfidence >= 0.65 ? 'rgba(45, 212, 191, 0.08)' : 'rgba(251, 191, 36, 0.05)');
          ctx.strokeStyle = liveLocked ? '#10b981' : (liveConfidence >= 0.65 ? '#2dd4bf' : 'rgba(251, 191, 36, 0.7)');
          ctx.lineWidth = liveLocked ? 4 : (liveConfidence >= 0.65 ? 3 : 2);
          ctx.lineJoin = 'round';
          ctx.beginPath();
          ctx.moveTo(pts[0].x, pts[0].y);
          ctx.lineTo(pts[1].x, pts[1].y);
          ctx.lineTo(pts[2].x, pts[2].y);
          ctx.lineTo(pts[3].x, pts[3].y);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();

          // Vẽ 4 chốt góc sáng rõ (viền vàng khi đang khóa, xanh ngọc khi đã khóa chắc)
          pts.forEach((pt) => {
            ctx.beginPath();
            ctx.arc(pt.x, pt.y, liveLocked ? 8 : 6.5, 0, Math.PI * 2);
            ctx.fillStyle = liveLocked ? '#10b981' : '#f59e0b';
            ctx.fill();
            ctx.lineWidth = 2.5;
            ctx.strokeStyle = '#ffffff';
            ctx.stroke();
          });
          ctx.restore();
        }
      };

      const applyTorchConstraint = async () => {
        const track = this.activeStream?.getVideoTracks?.()[0];
        if (!track?.applyConstraints || !hwTorchSupported) return;
        try {
          await track.applyConstraints({ advanced: [{ torch: flashMode === 'on' }] });
        } catch (_eT) {}
      };

      const updateFlashBtnUi = () => {
        if (!torchBtn) return;
        const baseCls = 'ds-cam-btn-nowrap shrink-0 whitespace-nowrap w-auto min-w-max px-2.5 py-1.5 min-h-[36px] rounded-xl text-xs font-bold cursor-pointer';
        if (flashMode === 'on') {
          torchBtn.textContent = '⚡ Flash: Bật';
          torchBtn.className = `${baseCls} bg-amber-400 text-black border border-amber-300 shadow`;
        } else if (flashMode === 'auto') {
          torchBtn.textContent = '⚡ Flash: Tự động';
          torchBtn.className = `${baseCls} bg-emerald-600/35 text-emerald-200 border border-emerald-400`;
        } else {
          torchBtn.textContent = '⚡ Flash: Tắt';
          torchBtn.className = `${baseCls} bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-zinc-200`;
        }
      };

      const startStream = async () => {
        this.stopCameraStream();
        liveQuad = null;
        if (!global.navigator?.mediaDevices?.getUserMedia) {
          if (errTxt) errTxt.textContent = 'Trình duyệt không cấp quyền Camera trực tiếp (hoặc đang mở qua HTTP thường). Bạn có thể bấm nút bên dưới để chụp bằng Camera máy hoặc chọn ảnh!';
          errBox?.classList.remove('hidden');
          return;
        }
        try {
          const idealW = this.camHdEnabled ? 2560 : 1600;
          const idealH = this.camHdEnabled ? 1920 : 1200;
          const stream = await global.navigator.mediaDevices.getUserMedia({
            video: { facingMode: { ideal: curFacing }, width: { ideal: idealW }, height: { ideal: idealH } },
            audio: false,
          });
          this.activeStream = stream;
          if (videoEl) {
            videoEl.srcObject = stream;
            await videoEl.play().catch(() => {});
          }
          errBox?.classList.add('hidden');
          const track = stream.getVideoTracks()[0];
          const caps = track?.getCapabilities?.();
          hwTorchSupported = Boolean(caps?.torch);
          if (flashMode === 'on') await applyTorchConstraint();
          this._camRafId = global.requestAnimationFrame(runLiveOverlayLoop);
        } catch (err) {
          if (errTxt) errTxt.textContent = `Không mở được Camera trực tiếp (${err?.message || 'Chưa cấp quyền / Không có webcam'}). Bấm nút bên dưới để chụp hoặc chọn ảnh sẵn có!`;
          errBox?.classList.remove('hidden');
        }
      };

      const triggerVisualShutterFlash = async () => {
        if (!flashVeil) return;
        const needScreenFlash = (flashMode === 'on' && !hwTorchSupported) || flashMode === 'auto';
        flashVeil.classList.remove('hidden');
        await new Promise((r) => setTimeout(r, needScreenFlash ? 220 : 85));
        flashVeil.classList.add('hidden');
      };

      // CÁC SỰ KIỆN THANH TRÊN CÙNG
      camModal.querySelector('#btn-ds-cam-close')?.addEventListener('click', () => closeCam(false));
      torchBtn?.addEventListener('click', async () => {
        flashMode = flashMode === 'off' ? 'on' : (flashMode === 'on' ? 'auto' : 'off');
        updateFlashBtnUi();
        await applyTorchConstraint();
        if (flashMode === 'on' && !hwTorchSupported) {
          this.toast('⚡ Đã bật Flash trợ sáng màn hình (camera thiết bị không hỗ trợ đèn LED trực tiếp).', 'info', 2200);
        }
      });
      autoHdBtn?.addEventListener('click', () => {
        this.camAutoEnhance = !this.camAutoEnhance;
        autoHdBtn.className = `ds-cam-btn-nowrap shrink-0 whitespace-nowrap w-auto min-w-max px-2.5 py-1.5 min-h-[36px] rounded-xl border text-xs font-bold cursor-pointer ${
          this.camAutoEnhance ? 'bg-emerald-600/30 border-emerald-400 text-emerald-200' : 'bg-zinc-900 border-zinc-700 text-zinc-300'
        }`;
      });
      const autoShutterBtn = camModal.querySelector('#btn-ds-cam-auto-shutter');
      autoShutterBtn?.addEventListener('click', () => {
        this.camAutoShutter = !this.camAutoShutter;
        autoShutterBtn.className = `ds-cam-btn-nowrap shrink-0 whitespace-nowrap w-auto min-w-max px-2.5 py-1.5 min-h-[36px] rounded-xl border text-xs font-bold cursor-pointer ${
          this.camAutoShutter ? 'bg-amber-500/30 border-amber-400 text-amber-200' : 'bg-zinc-900 border-zinc-700 text-zinc-300'
        }`;
        this.toast(this.camAutoShutter ? '🎯 Đã bật Tự chụp khi 4 góc khóa chắc!' : '📷 Đã chuyển về bấm chụp thủ công.', 'info', 2000);
      });
      hdBtn?.addEventListener('click', () => {
        this.camHdEnabled = !this.camHdEnabled;
        hdBtn.className = `ds-cam-btn-nowrap shrink-0 whitespace-nowrap w-auto min-w-max px-2.5 py-1.5 min-h-[36px] rounded-xl border text-xs font-bold cursor-pointer ${
          this.camHdEnabled ? 'bg-white text-black border-white' : 'bg-zinc-900 text-zinc-300 border-zinc-700'
        }`;
        this.toast(this.camHdEnabled ? '✨ Đã bật chế độ quét HD siêu nét (2200px + Làm nét chữ)' : '📄 Đã chuyển chế độ Tiêu chuẩn (nhẹ dung lượng)', 'info', 2000);
      });
      gridBtn?.addEventListener('click', () => {
        this.camGridEnabled = !this.camGridEnabled;
        gridOverlay?.classList.toggle('hidden', !this.camGridEnabled);
        gridBtn.className = `ds-cam-btn-nowrap shrink-0 whitespace-nowrap w-auto min-w-max px-2.5 py-1.5 min-h-[36px] rounded-xl border text-xs font-bold cursor-pointer ${
          this.camGridEnabled ? 'bg-emerald-600/30 border-emerald-400 text-emerald-200' : 'bg-zinc-900 border-zinc-700 text-zinc-300'
        }`;
      });
      orientBtn?.addEventListener('click', () => {
        this.camOrientationDeg = (this.camOrientationDeg + 90) % 360;
        orientBtn.textContent = `↻ Hướng: ${this.camOrientationDeg}°`;
      });
      camModal.querySelector('#btn-ds-cam-flip')?.addEventListener('click', () => {
        curFacing = curFacing === 'environment' ? 'user' : 'environment';
        startStream();
      });

      // CHUYỂN ĐƠN / HÀNG LOẠT
      const btnSingle = camModal.querySelector('#btn-ds-cam-mode-single');
      const btnBatch = camModal.querySelector('#btn-ds-cam-mode-batch');
      const syncBatchToggleUi = () => {
        if (!btnSingle || !btnBatch) return;
        btnSingle.className = `ds-cam-btn-nowrap shrink-0 whitespace-nowrap w-auto min-w-max px-3.5 py-1 rounded-full text-xs font-bold cursor-pointer transition ${!isBatch ? 'bg-zinc-200 text-black shadow' : 'text-zinc-300 hover:text-white'}`;
        btnBatch.className = `ds-cam-btn-nowrap shrink-0 whitespace-nowrap w-auto min-w-max px-3.5 py-1 rounded-full text-xs font-bold cursor-pointer transition ${isBatch ? 'bg-zinc-200 text-black shadow' : 'text-zinc-300 hover:text-white'}`;
      };
      btnSingle?.addEventListener('click', () => { isBatch = false; this.camBatchMode = false; syncBatchToggleUi(); });
      btnBatch?.addEventListener('click', () => { isBatch = true; this.camBatchMode = true; syncBatchToggleUi(); });

      // CHUYỂN CHẾ ĐỘ QUÉT TRÊN THANH DƯỚI (QUÉT · THẺ ID · KÝ TÊN · NHÃN THỜI GIAN · SÁCH · BẢNG TRẮNG...)
      camModal.querySelectorAll('[data-ds-cam-mode]').forEach((mb) => {
        mb.addEventListener('click', () => {
          activeCamMode = mb.getAttribute('data-ds-cam-mode') || 'scan_doc';
          idCardStep = 0;
          idCardFrontUrl = null;
          camModal.querySelectorAll('[data-ds-cam-mode]').forEach((b) => {
            const isAct = b.getAttribute('data-ds-cam-mode') === activeCamMode;
            const info = CAMERA_MODES.find((x) => x.id === b.getAttribute('data-ds-cam-mode'));
            b.className = `ds-cam-btn-nowrap shrink-0 whitespace-nowrap w-auto min-w-max px-2.5 py-1.5 min-h-[34px] rounded-lg text-xs font-bold cursor-pointer transition relative ${isAct ? 'text-emerald-400 bg-emerald-950/40' : 'text-zinc-300 hover:text-white'}`;
            b.innerHTML = `${escHtml(info?.label || '')}${isAct ? '<span class="block mx-auto mt-0.5 w-1.5 h-1.5 rounded-full bg-emerald-400"></span>' : ''}`;
          });
          if (activeCamMode === 'timestamp_cam' && !liveGpsText && global.navigator?.geolocation) {
            global.navigator.geolocation.getCurrentPosition(
              (pos) => {
                liveGpsText = `${pos.coords.latitude.toFixed(5)}, ${pos.coords.longitude.toFixed(5)}`;
                renderModeGuide();
              },
              () => {},
              { timeout: 3000 }
            );
          }
          renderModeGuide();
        });
      });

      // XỬ LÝ MỖI ẢNH CHỤP HOẶC CHỌN TỪ THƯ VIỆN
      const processCapturedUrl = async (rawUrl, trackedQuad) => {
        // Chế độ chụp 1 tấm trực tiếp (Ảnh thẻ chân dung / Mặt riêng Thẻ ID / OCR): giao thẳng ảnh gốc không bẻ méo!
        if (singleShotDirect) {
          if (typeof onCapturedDataUrl === 'function') {
            await onCapturedDataUrl(rawUrl, () => closeCam(false), {
              detectedQuad: null,
              hd: this.camHdEnabled,
              autoEnhance: false,
              orientationDeg: this.camOrientationDeg,
              camMode: activeCamMode,
              singleShotDirect: true,
            });
          }
          closeCam(false);
          return;
        }

        // Chế độ Thẻ ID 2 mặt tích hợp ngay trong Camera!
        if (activeCamMode === 'id_card') {
          if (idCardStep === 0) {
            idCardFrontUrl = rawUrl;
            idCardStep = 1;
            capturedThumbs.push(rawUrl);
            updateCapturedDockUi();
            renderModeGuide();
            this.toast('🪪 Đã lưu Bước 1 (Mặt Trước)! Giờ lật MẶT SAU Thẻ ID rồi bấm chụp Bước 2.', 'success', 3000);
            return;
          }
          const frontRaw = idCardFrontUrl;
          const backRaw = rawUrl;
          idCardStep = 0;
          idCardFrontUrl = null;
          renderModeGuide();

          // Nếu được gọi từ màn hình Thẻ ID 2 mặt -> trả riêng từng mặt về đúng 2 ô Mặt Trước & Mặt Sau!
          if (onIdCardPairCaptured) {
            closeCam(false);
            await onIdCardPairCaptured(frontRaw, backRaw);
            return;
          }

          // Ghép 2 mặt lên A4 HD (dùng smartCropToAspect giữ nguyên tỷ lệ tự nhiên, KHÔNG bẻ méo!)
          const fImg = await this.core.loadImageFromUrl(frontRaw);
          const bImg = await this.core.loadImageFromUrl(backRaw);
          const fCv0 = this.core.imageToCanvas(fImg, 1500);
          const bCv0 = this.core.imageToCanvas(bImg, 1500);
          const fDet = this.core.detectDocumentQuad(fCv0, { withConfidence: true });
          const bDet = this.core.detectDocumentQuad(bCv0, { withConfidence: true });
          const fCard = fDet?.needsWarp
            ? this.core.perspectiveWarpCanvas(fCv0, fDet.quad, { forcedAspect: 1.586, maxDim: 1200 })
            : this.core.smartCropToAspect(fCv0, 1.586, 1200);
          const bCard = bDet?.needsWarp
            ? this.core.perspectiveWarpCanvas(bCv0, bDet.quad, { forcedAspect: 1.586, maxDim: 1200 })
            : this.core.smartCropToAspect(bCv0, 1.586, 1200);
          const fClean = this.core.applyScannerFilter(fCard, 'lighten', { hd: this.camHdEnabled });
          const bClean = this.core.applyScannerFilter(bCard, 'lighten', { hd: this.camHdEnabled });
          const a4Sheet = this.core.composeIdCardA4Sheet(fClean, bClean);
          const a4Url = a4Sheet.toDataURL('image/jpeg', 0.94);
          const res = await onCapturedDataUrl(a4Url, () => closeCam(false), {
            detectedQuad: [{ x: 0.005, y: 0.005 }, { x: 0.995, y: 0.005 }, { x: 0.995, y: 0.995 }, { x: 0.005, y: 0.995 }],
            hd: this.camHdEnabled,
            autoEnhance: false,
            filterOverride: 'original',
            orientationDeg: 0,
            camMode: 'id_card',
            precomposed: true,
          });
          capturedThumbs.push(res?.thumbUrl || a4Url);
          updateCapturedDockUi();
          this.toast('🪪 Đã ghép xong 2 mặt Thẻ ID lên trang A4 HD!', 'success', 2600);
          if (!isBatch) closeCam(true);
          return;
        }

        const captureMeta = {
          detectedQuad: trackedQuad || null,
          hd: this.camHdEnabled,
          autoEnhance: this.camAutoEnhance,
          orientationDeg: this.camOrientationDeg,
          camMode: activeCamMode,
          gpsText: liveGpsText,
          batchMode: isBatch,
        };
        const res = typeof onCapturedDataUrl === 'function'
          ? await onCapturedDataUrl(rawUrl, () => closeCam(false), captureMeta)
          : null;
        if (res?.thumbUrl) {
          capturedThumbs.push(res.thumbUrl);
        } else {
          capturedThumbs.push(rawUrl);
        }
        updateCapturedDockUi();

        // Chế độ chụp đặc thù cần chuyển thẳng sang công cụ sau khi chụp
        if (['to_word', 'smart_erase'].includes(activeCamMode) && onSwitchMode) {
          closeCam(false);
          onSwitchMode(activeCamMode, res);
          return;
        }
        if (activeCamMode === 'sign_doc' && onSwitchMode) {
          closeCam(false);
          onSwitchMode('sign_doc', res);
          return;
        }
        if (!isBatch) {
          closeCam(true);
        } else {
          this.toast(`📸 Đã chụp & căn chỉnh HD (${capturedThumbs.length} trang) — bấm "Sửa đổi" góc trái hoặc chụp tiếp!`, 'success', 1800);
        }
      };

      // NÚT CHỤP SHUTTER
      camModal.querySelector('#btn-ds-cam-shutter')?.addEventListener('click', async () => {
        if (!videoEl || !videoEl.videoWidth) {
          this.toast('⚠️ Camera chưa sẵn sàng — hãy dùng nút Nhập ảnh bên phải.', 'warning');
          return;
        }
        await triggerVisualShutterFlash();
        const cv = document.createElement('canvas');
        cv.width = videoEl.videoWidth;
        cv.height = videoEl.videoHeight;
        cv.getContext('2d').drawImage(videoEl, 0, 0, cv.width, cv.height);
        const snapQuad = liveQuad ? liveQuad.map((p) => ({ ...p })) : this.core.detectDocumentQuad(cv);
        const url = cv.toDataURL('image/jpeg', this.camHdEnabled ? 0.95 : 0.88);
        await processCapturedUrl(url, snapQuad);
      });

      // NÚT SỬA ĐỔI (GÓC DƯỚI TRÁI) & HOÀN THÀNH (GÓC DƯỚI PHẢI)
      dockBtn?.addEventListener('click', () => closeCam(true));
      doneBtn?.addEventListener('click', () => closeCam(true));

      // HOÀN TÁC ẢNH VỪA CHỤP
      undoBtn?.addEventListener('click', () => {
        if (!capturedThumbs.length) return;
        capturedThumbs.pop();
        if (onUndoLast) onUndoLast();
        updateCapturedDockUi();
        this.toast('↩️ Đã hoàn tác trang vừa chụp.', 'info', 1600);
      });

      // TÍNH NĂNG (MỞ TAB CÔNG CỤ)
      featBtn?.addEventListener('click', () => {
        closeCam(false);
        if (onOpenTools) onOpenTools();
        else {
          this.activeTool = null;
          this.activeTab = 'tools';
          this.renderMainView();
        }
      });

      // NHẬP ẢNH TỪ THƯ VIỆN
      const handleFiles = async (fileList) => {
        const arr = Array.from(fileList || []);
        if (!arr.length) return;
        for (const f of arr) {
          const url = await this.core.fileToDataUrl(f);
          await processCapturedUrl(url, null);
        }
        if (isBatch && capturedThumbs.length) closeCam(true);
      };
      camModal.querySelector('#ds-cam-pick-gallery')?.addEventListener('change', (ev) => handleFiles(ev.target.files));
      camModal.querySelector('#ds-cam-fallback-file')?.addEventListener('change', (ev) => handleFiles(ev.target.files));
      camModal.querySelector('#ds-cam-pick-file')?.addEventListener('change', async (ev) => {
        const files = Array.from(ev.target.files || []);
        if (!files.length) return;
        closeCam(false);
        if (onImportFile) onImportFile(files);
        else this.launchTool('import_file');
      });

      updateFlashBtnUi();
      renderModeGuide();
      updateCapturedDockUi();
      startStream();
    }

    // ------------------------------------------------------------------------
    // PHÒNG QUÉT & SỬA BẢN SCAN HD CHUẨN CAMSCANNER
    // (DẢI BỘ LỌC KÈM ẢNH THU NHỎ · SO SÁNH TRƯỚC/SAU · CẮT 4 GÓC · KÝ TÊN & NHÃN THỜI GIAN TRỰC TIẾP)
    // ------------------------------------------------------------------------
    renderScanEditorWorkspace(cfg = {}) {
      const body = document.getElementById('mod52-studio-body');
      if (!body) return;
      const defaultFilter = cfg.defaultFilter || 'magic_color';
      const forcedAspect = cfg.forcedAspect || null;
      const isBookSplitDefault = Boolean(cfg.isBookSplit);
      const docNameDefault = this.activeDoc?.name || `DangScammer ${this.core.formatDateShort(Date.now()).replace(/\//g, '-')}`;

      let cropMode = false;
      let compareOriginal = false;
      let filterThumbCacheKey = '';
      let filterThumbMap = {};

      const buildFilterMiniThumbs = async (pg) => {
        if (!pg?.origDataUrl) return {};
        const key = `${pg.id}_${pg.rotation || 0}_${JSON.stringify(pg.quad || [])}`;
        if (filterThumbCacheKey === key && Object.keys(filterThumbMap).length) return filterThumbMap;
        try {
          const img = await this.core.loadImageFromUrl(pg.origDataUrl);
          let cv = this.core.imageToCanvas(img, 240);
          if (pg.rotation) cv = this.core.rotateCanvas90(cv, pg.rotation);
          const warped = this.core.perspectiveWarpCanvas(cv, pg.quad, { forcedAspect, maxDim: 160 });
          const map = {};
          for (const fp of FILTER_PRESETS) {
            const out = this.core.applyScannerFilter(warped, fp.id, { hd: false });
            map[fp.id] = out.toDataURL('image/jpeg', 0.68);
          }
          filterThumbCacheKey = key;
          filterThumbMap = map;
          return map;
        } catch (_e) {
          return {};
        }
      };

      const addImagePage = async (dataUrl, captureMeta = {}) => {
        const useHd = captureMeta.hd !== undefined ? Boolean(captureMeta.hd) : this.camHdEnabled;
        const maxDim = useHd ? 2400 : 1600;
        const jpegQ = useHd ? 0.95 : 0.89;
        const orientDeg = Number(captureMeta.orientationDeg || 0);
        const mode = captureMeta.camMode || this.activeTool?.id || 'scan_doc';
        const isBook = isBookSplitDefault || mode === 'book_split';
        const autoEnh = captureMeta.autoEnhance !== undefined ? Boolean(captureMeta.autoEnhance) : this.camAutoEnhance;
        const chosenFilter = captureMeta.filterOverride || (
          !autoEnh ? 'original' : (mode === 'whiteboard' ? 'whiteboard' : defaultFilter)
        );

        const img = await this.core.loadImageFromUrl(dataUrl);
        let origCv = this.core.imageToCanvas(img, maxDim);
        if (orientDeg) origCv = this.core.rotateCanvas90(origCv, orientDeg);
        // MẶC ĐỊNH KHÔNG TỰ ĐỘNG BO 4 GÓC: khởi tạo sẵn hình chữ nhật khớp khung ảnh trừ lề nhẹ 2.5%!
        const defaultInsetQuad = [
          { x: 0.025, y: 0.025 },
          { x: 0.975, y: 0.025 },
          { x: 0.975, y: 0.975 },
          { x: 0.025, y: 0.975 },
        ];
        let quad = defaultInsetQuad;
        let shouldWarp = false;
        if (!captureMeta.precomposed && captureMeta.forceAutoQuad && Array.isArray(captureMeta.detectedQuad) && captureMeta.detectedQuad.length === 4 && !orientDeg) {
          const candidate = captureMeta.detectedQuad.map((p) => ({ ...p }));
          if (this.core.quadNeedsPerspectiveWarp?.(candidate)) {
            quad = candidate;
            shouldWarp = true;
          }
        }

        let warped = shouldWarp
          ? this.core.perspectiveWarpCanvas(origCv, quad, { forcedAspect, maxDim })
          : origCv;

        // TỰ ĐỘNG LÀM PHẲNG TỜ GIẤY CONG / LỒI (Paper Dewarp Engine) trước khi lọc & xuất PDF!
        const autoDewarpEnabled = captureMeta.autoDewarp !== false;
        let dewarpApplied = false;
        if (autoDewarpEnabled && !captureMeta.precomposed && NS.paperDewarpEngine?.dewarpCurvedPageCanvas) {
          try {
            const dwRes = NS.paperDewarpEngine.dewarpCurvedPageCanvas(warped, { strength: 1.0 });
            if (dwRes?.applied && dwRes.canvas) {
              warped = dwRes.canvas;
              dewarpApplied = true;
            }
          } catch (_eDw) {}
        }

        let createdPage = null;
        if (isBook) {
          const [rawLeftCv, rawRightCv] = this.core.splitBookSpreadCanvas(shouldWarp ? this.core.perspectiveWarpCanvas(origCv, quad, { forcedAspect, maxDim }) : origCv, 0.5);
          const [leftCv, rightCv] = this.core.splitBookSpreadCanvas(warped, 0.5);
          const pairs = [[leftCv, rawLeftCv], [rightCv, rawRightCv]];
          for (const [sideCv, rawSideCv] of pairs) {
            let filt = this.core.applyScannerFilter(sideCv, chosenFilter, { hd: useHd });
            if (mode === 'timestamp_cam') {
              filt = this.core.applyTimestampOverlay(filt, { locationText: captureMeta.gpsText || '' });
            }
            const pUrl = filt.toDataURL('image/jpeg', jpegQ);
            createdPage = {
              id: `pg_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
              origDataUrl: rawSideCv.toDataURL('image/jpeg', jpegQ),
              processedDataUrl: pUrl,
              thumbUrl: this.core.canvasToThumbDataUrl(filt),
              quad: defaultInsetQuad.map((p) => ({ ...p })),
              filter: chosenFilter,
              brightness: 0,
              contrast: 0,
              rotation: 0,
              hd: useHd,
              autoDewarp: autoDewarpEnabled,
              dewarpApplied,
            };
            this.scanPages.push(createdPage);
          }
          this.toast('📖 Đã tách 2 trang sách, tự làm phẳng & làm nét chữ HD!', 'success', 2600);
        } else {
          let filt = this.core.applyScannerFilter(warped, chosenFilter, { hd: useHd });
          if (mode === 'timestamp_cam') {
            filt = this.core.applyTimestampOverlay(filt, { locationText: captureMeta.gpsText || '' });
          }
          const pUrl = filt.toDataURL('image/jpeg', jpegQ);
          createdPage = {
            id: `pg_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            origDataUrl: origCv.toDataURL('image/jpeg', jpegQ),
            processedDataUrl: pUrl,
            thumbUrl: this.core.canvasToThumbDataUrl(filt),
            quad: quad.map((p) => ({ ...p })),
            filter: chosenFilter,
            brightness: 0,
            contrast: 0,
            rotation: 0,
            hd: useHd,
            autoDewarp: autoDewarpEnabled,
            dewarpApplied,
          };
          this.scanPages.push(createdPage);
          if (dewarpApplied) {
            this.toast('📄 Đã tự động phát hiện & làm phẳng độ cong tờ giấy!', 'success', 2600);
          }
        }
        this.activePageIdx = this.scanPages.length - 1;
        filterThumbCacheKey = '';
        if (!document.getElementById('modal-mod52-live-cam')) {
          drawEditor();
        }
        return createdPage;
      };

      const reprocessPage = async (pg) => {
        if (!pg?.origDataUrl) return;
        const useHd = pg.hd !== false;
        const maxDim = useHd ? 2400 : 1600;
        const jpegQ = useHd ? 0.95 : 0.89;
        const img = await this.core.loadImageFromUrl(pg.origDataUrl);
        let cv = this.core.imageToCanvas(img, maxDim);
        if (pg.rotation) cv = this.core.rotateCanvas90(cv, pg.rotation);
        const isDefaultInset =
          Array.isArray(pg.quad) &&
          pg.quad.length === 4 &&
          Math.abs(pg.quad[0].x - 0.025) < 0.004 &&
          Math.abs(pg.quad[0].y - 0.025) < 0.004 &&
          Math.abs(pg.quad[2].x - 0.975) < 0.004 &&
          Math.abs(pg.quad[2].y - 0.975) < 0.004;
        let warped = isDefaultInset
          ? cv
          : this.core.perspectiveWarpCanvas(cv, pg.quad, { forcedAspect, maxDim });
        if (pg.autoDewarp !== false && NS.paperDewarpEngine?.dewarpCurvedPageCanvas) {
          try {
            const dw = NS.paperDewarpEngine.dewarpCurvedPageCanvas(warped, { strength: 1.0 });
            if (dw?.applied && dw.canvas) {
              warped = dw.canvas;
              pg.dewarpApplied = true;
            }
          } catch (_eDwR) {}
        }
        let filt = this.core.applyScannerFilter(warped, pg.filter || 'magic_color', {
          brightness: pg.brightness || 0,
          contrast: pg.contrast || 0,
          hd: useHd,
          removeFingers: pg.removeFingers !== false,
        });
        if (pg.timestampOverlay) {
          filt = this.core.applyTimestampOverlay(filt, pg.timestampOverlay);
        }
        if (pg.signatureOverlay?.dataUrl) {
          const sigImg = await this.core.loadImageFromUrl(pg.signatureOverlay.dataUrl);
          const fctx = filt.getContext('2d');
          const sigW = Math.round(filt.width * (pg.signatureOverlay.scale || 0.28));
          const sigH = Math.round(sigW * (sigImg.height / Math.max(1, sigImg.width)));
          const sx = Math.round(filt.width * (pg.signatureOverlay.xFrac ?? 0.65));
          const sy = Math.round(filt.height * (pg.signatureOverlay.yFrac ?? 0.78));
          fctx.drawImage(sigImg, Math.max(8, Math.min(filt.width - sigW - 8, sx)), Math.max(8, Math.min(filt.height - sigH - 8, sy)), sigW, sigH);
        }
        pg.processedDataUrl = filt.toDataURL('image/jpeg', jpegQ);
        pg.thumbUrl = this.core.canvasToThumbDataUrl(filt);
      };

      const reprocessActivePage = async () => {
        const pg = this.scanPages[this.activePageIdx];
        if (pg) await reprocessPage(pg);
      };

      const openInlineSignatureModal = (pg) => {
        if (!pg) return;
        document.getElementById('modal-mod52-inline-sig')?.remove();
        const m = document.createElement('div');
        m.id = 'modal-mod52-inline-sig';
        m.className = 'fixed inset-0 z-[2147483642] bg-black/85 backdrop-blur-sm flex items-center justify-center p-2.5 sm:p-3 overflow-hidden text-white';
        m.setAttribute('role', 'dialog');
        m.setAttribute('aria-modal', 'true');
        m.innerHTML = `
          <div class="w-full max-w-lg max-h-[92dvh] rounded-2xl border border-emerald-500/50 bg-zinc-950 shadow-2xl flex flex-col overflow-hidden">
            <div class="px-4 py-3 border-b border-zinc-800 flex items-center justify-between gap-2 shrink-0">
              <div class="text-sm font-bold text-emerald-300 truncate">✒️ Ký tên trực tiếp lên Trang ${this.activePageIdx + 1}</div>
              <button type="button" id="btn-isig-close" class="px-3 py-1.5 min-h-[36px] rounded-xl bg-rose-600 hover:bg-rose-500 text-xs font-bold cursor-pointer shrink-0 whitespace-nowrap">✕ Đóng</button>
            </div>
            <div class="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 pb-6 space-y-3" style="-webkit-overflow-scrolling:touch;">
              <div class="rounded-xl bg-white overflow-hidden border-2 border-emerald-400/50">
                <canvas id="cv-inline-sig" width="600" height="220" class="w-full h-[180px] touch-none cursor-crosshair block"></canvas>
              </div>
              <div class="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div class="flex items-center gap-1.5">
                  <span class="text-zinc-400 font-bold">Mực:</span>
                  <button type="button" data-isig-ink="#0f172a" class="w-6 h-6 rounded-full bg-slate-900 border-2 border-emerald-400 cursor-pointer" title="Đen"></button>
                  <button type="button" data-isig-ink="#1d4ed8" class="w-6 h-6 rounded-full bg-blue-700 border-2 border-zinc-600 cursor-pointer" title="Xanh"></button>
                  <button type="button" data-isig-ink="#dc2626" class="w-6 h-6 rounded-full bg-red-600 border-2 border-zinc-600 cursor-pointer" title="Đỏ"></button>
                </div>
                <select id="sel-isig-pos" class="px-2.5 py-1.5 rounded-xl bg-zinc-900 border border-zinc-700 text-zinc-100 font-bold">
                  <option value="br">Góc dưới phải</option>
                  <option value="bl">Góc dưới trái</option>
                  <option value="bc">Giữa phía dưới</option>
                  <option value="tr">Góc trên phải</option>
                </select>
                <button type="button" id="btn-isig-clear" class="px-3 py-1.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 font-bold cursor-pointer">🧹 Xóa nét</button>
              </div>
              <div class="flex flex-wrap items-center justify-end gap-2 pt-1">
                ${pg.signatureOverlay ? '<button type="button" id="btn-isig-remove" class="px-3 py-2 rounded-xl bg-rose-950/80 hover:bg-rose-600 text-rose-200 text-xs font-bold cursor-pointer">🗑️ Gỡ chữ ký</button>' : ''}
                <button type="button" id="btn-isig-apply" class="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer">✅ Gắn chữ ký vào trang</button>
              </div>
            </div>
          </div>
        `;
        document.body.appendChild(m);

        const cv = m.querySelector('#cv-inline-sig');
        const ctx = cv.getContext('2d');
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        let ink = '#0f172a';
        let drawing = false;
        let hasStroke = false;

        const pt = (ev) => {
          const r = cv.getBoundingClientRect();
          const cx = ev.touches ? ev.touches[0].clientX : ev.clientX;
          const cy = ev.touches ? ev.touches[0].clientY : ev.clientY;
          return { x: ((cx - r.left) / Math.max(1, r.width)) * cv.width, y: ((cy - r.top) / Math.max(1, r.height)) * cv.height };
        };
        const down = (ev) => { ev.preventDefault(); drawing = true; hasStroke = true; const p = pt(ev); ctx.strokeStyle = ink; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(p.x, p.y); };
        const move = (ev) => { if (!drawing) return; ev.preventDefault(); const p = pt(ev); ctx.lineTo(p.x, p.y); ctx.stroke(); };
        const up = () => { drawing = false; };
        cv.addEventListener('mousedown', down); cv.addEventListener('mousemove', move); global.addEventListener('mouseup', up);
        cv.addEventListener('touchstart', down, { passive: false }); cv.addEventListener('touchmove', move, { passive: false }); cv.addEventListener('touchend', up);

        m.querySelectorAll('[data-isig-ink]').forEach((b) => {
          b.addEventListener('click', () => {
            ink = b.getAttribute('data-isig-ink') || '#0f172a';
            m.querySelectorAll('[data-isig-ink]').forEach((x) => { x.style.borderColor = x === b ? '#34d399' : '#52525b'; });
          });
        });
        m.querySelector('#btn-isig-close')?.addEventListener('click', () => m.remove());
        m.querySelector('#btn-isig-clear')?.addEventListener('click', () => { ctx.clearRect(0, 0, cv.width, cv.height); hasStroke = false; });
        m.querySelector('#btn-isig-remove')?.addEventListener('click', async () => {
          delete pg.signatureOverlay;
          m.remove();
          await reprocessActivePage();
          drawEditor();
        });
        m.querySelector('#btn-isig-apply')?.addEventListener('click', async () => {
          if (!hasStroke) return this.toast('⚠️ Hãy vẽ chữ ký lên khung trắng trước.', 'warning');
          const pos = m.querySelector('#sel-isig-pos')?.value || 'br';
          const posMap = { br: [0.64, 0.80], bl: [0.06, 0.80], bc: [0.36, 0.80], tr: [0.64, 0.06] };
          const [xFrac, yFrac] = posMap[pos] || posMap.br;
          pg.signatureOverlay = { dataUrl: cv.toDataURL('image/png'), xFrac, yFrac, scale: 0.30 };
          m.remove();
          await reprocessActivePage();
          this.toast('✒️ Đã gắn chữ ký lên trang tài liệu!', 'success', 2200);
          drawEditor();
        });
      };

      const openInlineTimestampModal = (pg) => {
        if (!pg) return;
        document.getElementById('modal-mod52-inline-ts')?.remove();
        const cur = pg.timestampOverlay || {};
        const m = document.createElement('div');
        m.id = 'modal-mod52-inline-ts';
        m.className = 'fixed inset-0 z-[2147483642] bg-black/85 backdrop-blur-sm flex items-center justify-center p-3 text-white';
        m.setAttribute('role', 'dialog');
        m.setAttribute('aria-modal', 'true');
        m.innerHTML = `
          <div class="w-full max-w-md rounded-2xl border border-amber-400/50 bg-zinc-950 p-4 space-y-3 shadow-2xl text-xs">
            <div class="flex items-center justify-between gap-2">
              <div class="text-sm font-bold text-amber-300">🕒 Gắn Nhãn Thời Gian lên Trang ${this.activePageIdx + 1}</div>
              <button type="button" id="btn-its-close" class="px-3 py-1.5 min-h-[36px] rounded-xl bg-rose-600 hover:bg-rose-500 text-xs font-bold cursor-pointer">✕ Đóng</button>
            </div>
            <label class="block space-y-1">
              <span class="font-bold text-zinc-300">📍 Vị trí / Địa điểm (GPS):</span>
              <div class="flex gap-1.5">
                <input id="inp-its-loc" type="text" value="${escHtml(cur.locationText || '')}" placeholder="VD: TP. Hồ Chí Minh hoặc bấm Lấy GPS" class="flex-1 px-3 py-2 rounded-xl bg-zinc-900 border border-zinc-700 text-zinc-100" />
                <button type="button" id="btn-its-gps" class="px-3 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-bold cursor-pointer whitespace-nowrap">📡 GPS</button>
              </div>
            </label>
            <label class="block space-y-1">
              <span class="font-bold text-zinc-300">📝 Ghi chú hiện trường:</span>
              <input id="inp-its-note" type="text" value="${escHtml(cur.noteText || '')}" placeholder="VD: Đã bàn giao hồ sơ / Bài tập nhóm..." class="w-full px-3 py-2 rounded-xl bg-zinc-900 border border-zinc-700 text-zinc-100" />
            </label>
            <label class="block space-y-1">
              <span class="font-bold text-zinc-300">📌 Góc đóng nhãn:</span>
              <select id="sel-its-pos" class="w-full px-3 py-2 rounded-xl bg-zinc-900 border border-zinc-700 text-zinc-100 font-bold">
                <option value="bottom-left" ${cur.position === 'bottom-left' ? 'selected' : ''}>Góc dưới trái</option>
                <option value="bottom-right" ${cur.position === 'bottom-right' ? 'selected' : ''}>Góc dưới phải</option>
                <option value="top-left" ${cur.position === 'top-left' ? 'selected' : ''}>Góc trên trái</option>
                <option value="top-right" ${cur.position === 'top-right' ? 'selected' : ''}>Góc trên phải</option>
              </select>
            </label>
            <div class="flex items-center justify-end gap-2 pt-1">
              ${pg.timestampOverlay ? '<button type="button" id="btn-its-remove" class="px-3 py-2 rounded-xl bg-rose-950/80 hover:bg-rose-600 text-rose-200 font-bold cursor-pointer">🗑️ Gỡ nhãn</button>' : ''}
              <button type="button" id="btn-its-apply" class="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-bold cursor-pointer">✅ Đóng Nhãn Thời Gian</button>
            </div>
          </div>
        `;
        document.body.appendChild(m);
        m.querySelector('#btn-its-close')?.addEventListener('click', () => m.remove());
        m.querySelector('#btn-its-gps')?.addEventListener('click', () => {
          if (!global.navigator?.geolocation) return this.toast('⚠️ Thiết bị không hỗ trợ GPS.', 'warning');
          global.navigator.geolocation.getCurrentPosition(
            (pos) => {
              const inp = m.querySelector('#inp-its-loc');
              if (inp) inp.value = `${pos.coords.latitude.toFixed(5)}, ${pos.coords.longitude.toFixed(5)}`;
              this.toast('📍 Đã lấy tọa độ GPS thành công!', 'success', 2000);
            },
            () => this.toast('⚠️ Không lấy được GPS — bạn có thể tự gõ địa điểm.', 'warning'),
            { timeout: 5000 }
          );
        });
        m.querySelector('#btn-its-remove')?.addEventListener('click', async () => {
          delete pg.timestampOverlay;
          m.remove();
          await reprocessActivePage();
          drawEditor();
        });
        m.querySelector('#btn-its-apply')?.addEventListener('click', async () => {
          pg.timestampOverlay = {
            locationText: m.querySelector('#inp-its-loc')?.value || '',
            noteText: m.querySelector('#inp-its-note')?.value || '',
            position: m.querySelector('#sel-its-pos')?.value || 'bottom-left',
          };
          m.remove();
          await reprocessActivePage();
          this.toast('🕒 Đã đóng Nhãn Thời Gian lên trang tài liệu!', 'success', 2200);
          drawEditor();
        });
      };

      const openProCamera = () => {
        this.openLiveCameraModal(
          async (url, _closeFn, meta) => addImagePage(url, meta),
          {
            camMode: this.activeTool?.id || 'scan_doc',
            allowBatch: true,
            onFinish: () => {
              cropMode = false;
              compareOriginal = false;
              drawEditor();
            },
            onUndoLast: () => {
              if (this.scanPages.length) {
                this.scanPages.pop();
                this.activePageIdx = Math.max(0, this.scanPages.length - 1);
              }
            },
            onSwitchMode: (modeId) => {
              if (modeId === 'sign_doc') {
                drawEditor();
                const pg = this.scanPages[this.activePageIdx];
                if (pg) openInlineSignatureModal(pg);
              } else if (modeId === 'smart_erase') {
                this.launchTool('smart_erase');
              } else if (modeId === 'to_word') {
                this.launchTool('to_word');
              }
            },
            onOpenTools: () => {
              this.stopCameraStream();
              this.activeTool = null;
              const m = document.getElementById('modal-mod52-dangscammer-studio');
              if (m) {
                m.classList.add('hidden');
                m.style.display = 'none';
              }
              NS.cardHub?.openDangScammer5GroupsModal?.();
            },
            onImportFile: () => this.launchTool('import_file'),
          }
        );
      };

      const drawEditor = () => {
        if (this.scanPages.length && !this.activeDoc?.id) this.hasUnsavedScan = true;
        const pg = this.scanPages[this.activePageIdx];
        body.innerHTML = `
          <div class="max-w-6xl mx-auto space-y-3 pb-4">
            <!-- Thanh tiêu đề tài liệu + Xuất nhanh -->
            <div class="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-zinc-800">
              <div class="flex items-center gap-2 flex-1 min-w-[200px]">
                <span class="text-xl">${this.activeTool?.icon || '📄'}</span>
                <input id="ds-doc-name-inp" type="text" value="${escHtml(docNameDefault)}" class="flex-1 px-3 py-1.5 rounded-xl bg-zinc-900 border border-zinc-700 text-xs sm:text-sm font-bold text-zinc-100" />
              </div>
              <div class="noir-m-scroll-x flex items-center gap-1.5 overflow-x-auto flex-nowrap sm:flex-wrap w-full sm:w-auto pb-1 sm:pb-0">
                <button type="button" id="btn-ds-add-cam" class="shrink-0 whitespace-nowrap px-3 py-1.5 min-h-[34px] rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer">📷 Chụp thêm</button>
                <label class="shrink-0 whitespace-nowrap inline-flex items-center px-3 py-1.5 min-h-[34px] rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold cursor-pointer">
                  🖼️ Chọn ảnh
                  <input id="inp-ds-pick-imgs" type="file" accept="image/*" multiple class="hidden" />
                </label>
                ${this.scanPages.length ? `
                  <button type="button" id="btn-ds-save-vault" data-at-id="mod52-save-vault-btn" class="shrink-0 whitespace-nowrap px-3.5 py-1.5 min-h-[36px] rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-zinc-950 text-xs font-bold cursor-pointer shadow-lg ring-2 ring-amber-300/75">💾 Lưu Kho</button>
                  <button type="button" id="btn-ds-export-pdf" class="shrink-0 whitespace-nowrap px-3 py-1.5 min-h-[36px] rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold cursor-pointer">⬇️ Xuất PDF</button>
                  <button type="button" id="btn-ds-export-long" class="shrink-0 whitespace-nowrap px-3 py-1.5 min-h-[36px] rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-xs font-bold cursor-pointer">📜 Ảnh dài</button>
                ` : ''}
                <button type="button" id="btn-ds-qr-share" data-at-id="mod52-btn-qr-share" class="shrink-0 whitespace-nowrap px-3 py-1.5 min-h-[34px] rounded-xl bg-teal-700 hover:bg-teal-600 text-white text-xs font-bold cursor-pointer">📱 Tạo mã QR</button>
              </div>
            </div>

            ${!pg ? `
              <div class="rounded-3xl border-2 border-dashed border-emerald-400/50 bg-zinc-900/60 p-8 sm:p-12 text-center space-y-4">
                <div class="text-5xl">${this.activeTool?.icon || '📸'}</div>
                <div class="text-sm sm:text-base font-bold text-zinc-100">${escHtml(this.activeTool?.name || 'Quét Tài Liệu')} — Tự Bo 4 Góc &amp; Lọc Chữ HD</div>
                <p class="text-xs text-zinc-400 max-w-lg mx-auto">${escHtml(this.activeTool?.desc || '')}</p>
                <div class="flex flex-wrap justify-center gap-2.5">
                  <button type="button" id="btn-ds-start-cam" class="px-5 py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-bold cursor-pointer shadow-lg">📷 Mở Camera Quét HD Ngay</button>
                  <label class="px-5 py-3 rounded-2xl bg-sky-600 hover:bg-sky-500 text-white text-sm font-bold cursor-pointer shadow-lg">
                    🖼️ Chọn 1 hoặc nhiều ảnh từ thiết bị
                    <input id="inp-ds-pick-imgs-2" type="file" accept="image/*" multiple class="hidden" />
                  </label>
                </div>
              </div>
            ` : `
              <!-- KHUNG HIỂN THỊ BẢN SCAN HD (KHÔNG ĐÈ CHỮ LÊN TRANG TÀI LIỆU) -->
              <div class="rounded-2xl border border-zinc-800 bg-zinc-950 p-2.5 sm:p-4 space-y-2.5">
                <div class="flex items-center justify-between gap-2 px-1">
                  <span class="text-[11.5px] font-bold text-emerald-300 truncate">
                    ${cropMode ? '✂️ Kéo 4 chốt xanh sát mép giấy' : (compareOriginal ? '📷 Đang xem ảnh gốc chưa lọc' : `✨ ${escHtml(FILTER_PRESETS.find((f) => f.id === (pg.filter || 'magic_color'))?.label || 'Màu thần kỳ')}`)}
                  </span>
                  <button type="button" id="btn-ds-del-page" title="Xóa trang hiện tại" class="px-2.5 py-1 min-h-[30px] rounded-lg bg-zinc-900 hover:bg-rose-600 border border-zinc-700 text-zinc-200 hover:text-white text-[11px] font-bold cursor-pointer shrink-0">🗑️ Xóa trang</button>
                </div>
                <div class="relative w-full min-h-[300px] max-h-[56dvh] rounded-xl bg-zinc-900/80 border border-zinc-800 flex items-center justify-center overflow-hidden p-2">
                  ${cropMode
                    ? '<canvas id="ds-quad-canvas" class="max-w-full max-h-[52dvh] touch-none cursor-crosshair rounded-lg"></canvas>'
                    : `<img id="ds-processed-preview" src="${compareOriginal ? pg.origDataUrl : pg.processedDataUrl}" alt="Bản scan rõ nét" class="max-w-full max-h-[52dvh] object-contain rounded-lg shadow-2xl cursor-grab touch-none" />
                       <div class="absolute bottom-2 right-2 z-20 flex items-center gap-1 rounded-full bg-black/75 border border-zinc-700 px-1.5 py-0.5 text-[11px] font-bold">
                         <button type="button" id="btn-ds-pz-out" class="px-1.5 py-0.5 text-zinc-200 hover:text-white cursor-pointer" title="Thu nhỏ">−</button>
                         <button type="button" id="btn-ds-pz-reset" class="px-1.5 py-0.5 text-emerald-300 hover:text-white cursor-pointer" title="Khớp khung">100%</button>
                         <button type="button" id="btn-ds-pz-in" class="px-1.5 py-0.5 text-zinc-200 hover:text-white cursor-pointer" title="Phóng to">+</button>
                       </div>`}
                </div>

                <!-- Thanh chuyển trang ◀ 1/N ▶ + Nút So sánh (y hệt ảnh 3 CamScanner) -->
                <div class="flex flex-wrap items-center justify-between gap-2">
                  <div class="flex items-center gap-1.5">
                    ${cropMode ? `
                      <button type="button" id="btn-ds-auto-quad" class="px-2.5 py-1.5 rounded-xl bg-emerald-700/80 hover:bg-emerald-600 text-white text-xs font-bold cursor-pointer">🎯 Tự dò 4 góc</button>
                      <button type="button" id="btn-ds-reset-quad" class="px-2.5 py-1.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-xs font-bold cursor-pointer">⬜ Toàn khung</button>
                      <button type="button" id="btn-ds-apply-quad" class="px-3 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-white text-xs font-bold cursor-pointer">✅ Áp dụng cắt</button>
                    ` : `
                      <button type="button" id="btn-ds-toggle-hd-page" class="px-2.5 py-1.5 rounded-xl border text-xs font-bold cursor-pointer ${pg.hd !== false ? 'bg-white text-black border-white' : 'bg-zinc-900 text-zinc-300 border-zinc-700'}">HD ${pg.hd !== false ? 'Bật' : 'Tắt'}</button>
                      <button type="button" id="btn-ds-toggle-finger-remove" data-at-id="mod52-toggle-finger-remove" class="px-2.5 py-1.5 rounded-xl border text-xs font-bold cursor-pointer ${pg.removeFingers !== false ? 'bg-emerald-600/30 border-emerald-400 text-emerald-200' : 'bg-zinc-900 text-zinc-300 border-zinc-700'}" title="Tự phát hiện và xóa ngón tay dính vào mép giấy">🖐️ Xóa ngón tay: ${pg.removeFingers !== false ? 'Bật' : 'Tắt'}</button>
                      <button type="button" id="btn-ds-reedit-quad-top" class="px-3 py-1.5 rounded-xl border-2 border-amber-400/80 bg-amber-500/20 hover:bg-amber-500/35 text-amber-200 text-xs font-bold cursor-pointer" title="Mở lại ảnh gốc chưa cắt để tự chỉnh lại 4 góc bo">📐 Chỉnh lại 4 góc (Ảnh gốc)</button>
                      ${this.scanPages.length > 1 ? '<button type="button" id="btn-ds-apply-all-filter" class="px-2.5 py-1.5 rounded-xl bg-zinc-800 hover:bg-emerald-600 text-zinc-200 text-xs font-bold cursor-pointer">✨ Áp cho tất cả trang</button>' : ''}
                    `}
                  </div>

                  <div class="flex items-center gap-2 px-3 py-1 rounded-full bg-zinc-900 border border-zinc-700 text-xs font-bold">
                    <button type="button" id="btn-ds-prev-pg" class="px-1.5 text-zinc-300 hover:text-white cursor-pointer disabled:opacity-30" ${this.activePageIdx <= 0 ? 'disabled' : ''}>◀</button>
                    <span class="text-zinc-100">${this.activePageIdx + 1} / ${this.scanPages.length}</span>
                    <button type="button" id="btn-ds-next-pg" class="px-1.5 text-zinc-300 hover:text-white cursor-pointer disabled:opacity-30" ${this.activePageIdx >= this.scanPages.length - 1 ? 'disabled' : ''}>▶</button>
                  </div>

                  <button type="button" id="btn-ds-compare-toggle" class="px-3 py-1.5 rounded-xl border text-xs font-bold cursor-pointer transition ${compareOriginal ? 'bg-amber-500 border-amber-300 text-black' : 'bg-zinc-900 border-zinc-700 text-zinc-200 hover:bg-zinc-800'}">
                    ◫ ${compareOriginal ? 'Đang xem Ảnh gốc' : 'So sánh'}
                  </button>
                </div>

                <!-- DẢI BỘ LỌC CAMSCANNER KÈM ẢNH THU NHỎ TRỰC QUAN (Y HỆT ẢNH 3!) -->
                <div class="space-y-2 pt-1 border-t border-zinc-800/80">
                  <div id="ds-filter-strip" class="flex items-stretch gap-2 overflow-x-auto pb-1.5">
                    ${FILTER_PRESETS.map((fp) => {
                      const isSel = (pg.filter || 'magic_color') === fp.id;
                      const thumbSrc = filterThumbMap[fp.id] || pg.thumbUrl || pg.processedDataUrl;
                      return `
                        <button type="button" data-ds-filter="${fp.id}" class="shrink-0 w-[86px] rounded-xl overflow-hidden border-2 cursor-pointer transition flex flex-col bg-zinc-900 ${
                          isSel ? 'border-emerald-400 shadow-[0_0_12px_rgba(16,185,129,0.45)]' : 'border-zinc-800 hover:border-zinc-600'
                        }">
                          <div class="w-full h-14 bg-zinc-950 overflow-hidden">
                            <img data-ds-fthumb="${fp.id}" src="${thumbSrc}" alt="" class="w-full h-full object-cover" />
                          </div>
                          <div class="px-1 py-1 text-[10.5px] font-bold truncate text-center ${isSel ? 'bg-emerald-600 text-white' : 'text-zinc-200'}">${escHtml(fp.label)}</div>
                        </button>
                      `;
                    }).join('')}
                  </div>

                  <!-- Chỉnh nhanh Độ sáng / Tương phản gọn 2 cột -->
                  <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-zinc-900/70 rounded-xl p-2.5 border border-zinc-800/80 text-xs">
                    <label class="flex items-center gap-2">
                      <span class="whitespace-nowrap font-bold text-zinc-300">☀️ Sáng (${pg.brightness || 0})</span>
                      <input id="ds-rng-bright" type="range" min="-40" max="40" value="${pg.brightness || 0}" class="flex-1 accent-emerald-400" />
                    </label>
                    <label class="flex items-center gap-2">
                      <span class="whitespace-nowrap font-bold text-zinc-300">🌗 Tương phản (${pg.contrast || 0})</span>
                      <input id="ds-rng-contrast" type="range" min="-40" max="40" value="${pg.contrast || 0}" class="flex-1 accent-emerald-400" />
                    </label>
                  </div>
                </div>

                <!-- THANH HÀNH ĐỘNG ĐÁY GỌN GÀNG (5 NÚT CỐT LÕI + TÙY CHỌN THÊM) -->
                <div class="pt-2 border-t border-zinc-800 space-y-2">
                  <div class="flex flex-wrap items-center gap-1.5">
                    <button type="button" id="btn-ds-bar-retake" class="px-3 py-2 min-h-[42px] rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-xs font-bold text-zinc-200 cursor-pointer">📷 Chụp lại</button>
                    <button type="button" id="btn-ds-toggle-crop" class="px-3 py-2 min-h-[42px] rounded-xl border text-xs font-bold cursor-pointer ${cropMode ? 'bg-emerald-600 border-emerald-400 text-white' : 'bg-zinc-900 hover:bg-zinc-800 border-zinc-800 text-zinc-200'}">✂️ ${cropMode ? 'Xong cắt' : 'Cắt 4 góc'}</button>
                    <button type="button" id="btn-ds-toggle-dewarp" data-at-id="mod52-btn-toggle-dewarp" class="px-3 py-2 min-h-[42px] rounded-xl border text-xs font-bold cursor-pointer ${pg.autoDewarp !== false ? 'bg-violet-600/85 border-violet-400 text-white' : 'bg-zinc-900 hover:bg-zinc-800 border-zinc-800 text-zinc-300'}">📄 Làm phẳng giấy ${pg.autoDewarp !== false ? 'ON' : 'OFF'}</button>
                    <button type="button" id="btn-ds-opencv-auto" data-at-id="mod52-btn-opencv-auto" class="px-3 py-2 min-h-[42px] rounded-xl bg-cyan-950/70 hover:bg-cyan-600 border border-cyan-500/45 text-xs font-bold text-cyan-200 hover:text-white cursor-pointer">🤖 Tự bắt 4 góc</button>
                    <button type="button" id="btn-ds-bar-ocr" class="px-3 py-2 min-h-[42px] rounded-xl bg-zinc-900 hover:bg-sky-700 border border-zinc-800 text-xs font-bold text-zinc-200 cursor-pointer">🔤 Đọc chữ</button>
                    <button type="button" id="btn-ds-bar-finish" class="ml-auto px-4 py-2 min-h-[42px] rounded-xl bg-emerald-500 hover:bg-emerald-400 text-white text-xs sm:text-sm font-bold cursor-pointer shadow-lg">✓ Lưu &amp; PDF</button>
                  </div>
                  <details id="ds-review-more-actions" class="rounded-xl border border-zinc-800 bg-zinc-900/70">
                    <summary class="cursor-pointer select-none px-3 py-2 min-h-[40px] flex items-center justify-between text-xs font-bold text-zinc-300 hover:text-white">
                      <span>⚙️ Tùy chọn thêm ▾</span>
                      <span class="text-[11px] text-zinc-400 font-normal">Xoay · Cắt mượt · Ký tên · In A4</span>
                    </summary>
                    <div class="p-2 pt-1 flex flex-wrap items-center gap-1.5 border-t border-zinc-800">
                      <button type="button" id="btn-ds-rotate-left" class="px-3 py-2 min-h-[40px] rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-xs font-bold text-zinc-200 cursor-pointer">↺ Xoay trái</button>
                      <button type="button" id="btn-ds-rotate-90" class="px-3 py-2 min-h-[40px] rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-xs font-bold text-zinc-200 cursor-pointer">↻ Xoay phải</button>
                      <button type="button" id="btn-ds-auto-deskew" class="px-3 py-2 min-h-[40px] rounded-xl bg-zinc-900 hover:bg-emerald-700 border border-zinc-700 text-xs font-bold text-zinc-200 cursor-pointer">📏 Tự nắn thẳng</button>
                      <button type="button" id="btn-ds-cropperjs" data-at-id="mod52-btn-cropperjs" class="px-3 py-2 min-h-[40px] rounded-xl bg-teal-950/70 hover:bg-teal-600 border border-teal-500/45 text-xs font-bold text-teal-200 hover:text-white cursor-pointer">📐 Cắt khung mượt</button>
                      <button type="button" id="btn-ds-bar-sign" class="px-3 py-2 min-h-[40px] rounded-xl bg-zinc-900 hover:bg-violet-700 border border-zinc-700 text-xs font-bold text-zinc-200 cursor-pointer">✒️ Ký tên</button>
                      <button type="button" id="btn-ds-bar-ts" class="px-3 py-2 min-h-[40px] rounded-xl bg-zinc-900 hover:bg-amber-600 border border-zinc-700 text-xs font-bold text-zinc-200 cursor-pointer">🕒 Nhãn thời gian</button>
                      <button type="button" id="btn-ds-dl-cur-png" class="px-3 py-2 min-h-[40px] rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-xs font-bold text-zinc-200 cursor-pointer">🖼️ Tải JPG</button>
                      <button type="button" id="btn-ds-print-cur" class="px-3 py-2 min-h-[40px] rounded-xl bg-zinc-900 hover:bg-teal-700 border border-zinc-700 text-xs font-bold text-zinc-200 cursor-pointer">🖨️ In A4</button>
                    </div>
                  </details>
                </div>

                <!-- Dải trang thu nhỏ khi có nhiều hơn 1 trang (kéo-thả đổi thứ tự mượt trên cả Mobile & PC) -->
                ${this.scanPages.length > 1 ? `
                  <div id="ds-pages-sortable-strip" class="flex items-center gap-2 overflow-x-auto pt-1">
                    ${this.scanPages.map((sp, i) => `
                      <button type="button" data-ds-pick-pg="${i}" data-ds-page-uid="${escHtml(sp.id || String(i))}" class="relative shrink-0 w-14 h-18 rounded-xl overflow-hidden border-2 cursor-grab active:cursor-grabbing ${i === this.activePageIdx ? 'border-emerald-400 shadow-lg' : 'border-zinc-700 opacity-75 hover:opacity-100'}">
                        <img src="${sp.thumbUrl || sp.processedDataUrl}" alt="" class="w-full h-full object-cover pointer-events-none" />
                        <span class="absolute bottom-0.5 right-0.5 px-1 rounded bg-black/80 text-[10px] font-bold text-white">${i + 1}</span>
                      </button>
                    `).join('')}
                  </div>
                ` : ''}
              </div>
            `}
          </div>
        `;

        // Cập nhật ảnh thu nhỏ thật cho từng bộ lọc bất đồng bộ (không chặn UI)
        if (pg && !cropMode) {
          buildFilterMiniThumbs(pg).then((map) => {
            Object.entries(map).forEach(([fid, url]) => {
              const imgEl = body.querySelector(`[data-ds-fthumb="${fid}"]`);
              if (imgEl && url) imgEl.src = url;
            });
          });
        }

        const pickFiles = async (fl) => {
          for (const f of Array.from(fl || [])) {
            const url = await this.core.fileToDataUrl(f);
            await addImagePage(url);
          }
          drawEditor();
        };
        body.querySelector('#inp-ds-pick-imgs')?.addEventListener('change', (ev) => pickFiles(ev.target.files));
        body.querySelector('#inp-ds-pick-imgs-2')?.addEventListener('change', (ev) => pickFiles(ev.target.files));
        body.querySelector('#btn-ds-add-cam')?.addEventListener('click', openProCamera);
        body.querySelector('#btn-ds-start-cam')?.addEventListener('click', openProCamera);
        body.querySelector('#btn-ds-bar-retake')?.addEventListener('click', openProCamera);

        body.querySelector('#btn-ds-prev-pg')?.addEventListener('click', () => {
          if (this.activePageIdx > 0) { this.activePageIdx--; cropMode = false; compareOriginal = false; drawEditor(); }
        });
        body.querySelector('#btn-ds-next-pg')?.addEventListener('click', () => {
          if (this.activePageIdx < this.scanPages.length - 1) { this.activePageIdx++; cropMode = false; compareOriginal = false; drawEditor(); }
        });
        body.querySelector('#btn-ds-compare-toggle')?.addEventListener('click', () => {
          compareOriginal = !compareOriginal;
          drawEditor();
        });
        body.querySelector('#btn-ds-toggle-hd-page')?.addEventListener('click', async () => {
          if (!pg) return;
          pg.hd = pg.hd === false;
          await reprocessActivePage();
          drawEditor();
        });
        body.querySelector('#btn-ds-toggle-finger-remove')?.addEventListener('click', async () => {
          if (!pg) return;
          pg.removeFingers = pg.removeFingers === false;
          await reprocessActivePage();
          this.toast(pg.removeFingers ? '🖐️ Đã bật tự xóa ngón tay dính mép ảnh!' : '🖐️ Đã tắt xóa ngón tay.', 'info', 2200);
          drawEditor();
        });
        body.querySelector('#btn-ds-reedit-quad-top')?.addEventListener('click', () => {
          if (!pg) return;
          cropMode = true;
          compareOriginal = false;
          drawEditor();
        });
        body.querySelector('#btn-ds-apply-all-filter')?.addEventListener('click', async () => {
          if (!pg) return;
          const targetFilter = pg.filter || 'magic_color';
          const targetHd = pg.hd !== false;
          this.toast(`⏳ Đang áp dụng bộ lọc cho toàn bộ ${this.scanPages.length} trang...`, 'info', 2000);
          for (const sp of this.scanPages) {
            sp.filter = targetFilter;
            sp.brightness = pg.brightness || 0;
            sp.contrast = pg.contrast || 0;
            sp.hd = targetHd;
            await reprocessPage(sp);
          }
          this.toast(`✅ Đã đồng bộ bộ lọc HD cho tất cả ${this.scanPages.length} trang!`, 'success', 2600);
          drawEditor();
        });

        body.querySelectorAll('[data-ds-pick-pg]').forEach((b) => {
          b.addEventListener('click', () => {
            this.activePageIdx = Number(b.getAttribute('data-ds-pick-pg')) || 0;
            cropMode = false;
            compareOriginal = false;
            drawEditor();
          });
        });

        body.querySelectorAll('[data-ds-filter]').forEach((b) => {
          b.addEventListener('click', async () => {
            if (!pg) return;
            pg.filter = b.getAttribute('data-ds-filter');
            compareOriginal = false;
            await reprocessActivePage();
            drawEditor();
          });
        });

        body.querySelector('#ds-rng-bright')?.addEventListener('change', async (ev) => {
          if (!pg) return;
          pg.brightness = Number(ev.target.value) || 0;
          await reprocessActivePage();
          drawEditor();
        });
        body.querySelector('#ds-rng-contrast')?.addEventListener('change', async (ev) => {
          if (!pg) return;
          pg.contrast = Number(ev.target.value) || 0;
          await reprocessActivePage();
          drawEditor();
        });
        body.querySelector('#btn-ds-rotate-left')?.addEventListener('click', async () => {
          if (!pg) return;
          pg.rotation = ((pg.rotation || 0) + 270) % 360;
          filterThumbCacheKey = '';
          await reprocessActivePage();
          drawEditor();
        });
        body.querySelector('#btn-ds-rotate-90')?.addEventListener('click', async () => {
          if (!pg) return;
          pg.rotation = ((pg.rotation || 0) + 90) % 360;
          filterThumbCacheKey = '';
          await reprocessActivePage();
          drawEditor();
        });
        body.querySelector('#btn-ds-auto-deskew')?.addEventListener('click', async () => {
          if (!pg?.origDataUrl) return;
          const img = await this.core.loadImageFromUrl(pg.origDataUrl);
          const cv = this.core.imageToCanvas(img, pg.hd !== false ? 2400 : 1600);
          const res = global.NoirOpenSourceOcrScanBridge?.autoDeskewCanvas?.(cv);
          if (res && Math.abs(res.angleDeg || 0) >= 0.45 && res.canvas) {
            pg.origDataUrl = res.canvas.toDataURL('image/jpeg', 0.95);
            filterThumbCacheKey = '';
            await reprocessActivePage();
            drawEditor();
            this.toast(`📏 Đã tự động nắn thẳng góc nghiêng (${res.angleDeg}°)!`, 'success', 2400);
          } else {
            this.toast('✅ Trang tài liệu đã ngay ngắn rồi!', 'info', 2000);
          }
        });
        body.querySelector('#btn-ds-del-page')?.addEventListener('click', () => {
          if (!this.scanPages.length) return;
          this.scanPages.splice(this.activePageIdx, 1);
          this.activePageIdx = Math.max(0, this.activePageIdx - 1);
          filterThumbCacheKey = '';
          drawEditor();
        });
        const toggleCrop = async () => {
          if (cropMode) {
            cropMode = false;
            filterThumbCacheKey = '';
            await reprocessActivePage();
            drawEditor();
          } else {
            cropMode = true;
            compareOriginal = false;
            drawEditor();
          }
        };
        body.querySelector('#btn-ds-toggle-crop')?.addEventListener('click', toggleCrop);
        body.querySelector('#btn-ds-apply-quad')?.addEventListener('click', toggleCrop);
        body.querySelector('#btn-ds-toggle-dewarp')?.addEventListener('click', async () => {
          if (!pg) return;
          pg.autoDewarp = pg.autoDewarp === false;
          filterThumbCacheKey = '';
          await reprocessActivePage();
          drawEditor();
          this.toast(
            pg.autoDewarp
              ? '📄 Đã bật tự động làm phẳng tờ giấy cong/lồi!'
              : 'ℹ️ Đã tắt tự động làm phẳng trang giấy.',
            'info',
            2200
          );
        });
        body.querySelector('#btn-ds-cropperjs')?.addEventListener('click', async () => {
          if (!pg?.origDataUrl) return;
          const croppedUrl = await this.openCropperJsModal(pg.origDataUrl, {
            aspectRatio: forcedAspect || NaN,
          });
          if (croppedUrl) {
            pg.origDataUrl = croppedUrl;
            pg.quad = [{ x: 0.005, y: 0.005 }, { x: 0.995, y: 0.005 }, { x: 0.995, y: 0.995 }, { x: 0.005, y: 0.995 }];
            pg.rotation = 0;
            filterThumbCacheKey = '';
            await reprocessActivePage();
            drawEditor();
            this.toast('✅ Đã cắt khung ảnh gọn đẹp!', 'success', 2400);
          }
        });
        body.querySelector('#btn-ds-opencv-auto')?.addEventListener('click', async () => {
          if (!pg?.origDataUrl) return;
          const st = this.getOssCluster3Status();
          const hasCv = (st.opencv_js?.installed || st.opencv_js?.loaded) && (st.jscanify?.installed || st.jscanify?.loaded);
          if (!hasCv) {
            const up = await this.promptCluster3Upgrade('tự động nhận diện 4 góc trang giấy chính xác hơn', ['opencv_js', 'jscanify']);
            if (up?.status !== 'installed' && up?.status !== 'already_installed') return;
          }
          const img = await this.core.loadImageFromUrl(pg.origDataUrl);
          let cv = this.core.imageToCanvas(img, 1200);
          if (pg.rotation) cv = this.core.rotateCanvas90(cv, pg.rotation);
          const ossBridge = global.NoirOpenSourceOcrScanBridge || NS.openSourceOcrScan;
          const det = ossBridge?.detectQuadWithOpenCvJscanify
            ? await ossBridge.detectQuadWithOpenCvJscanify(cv, { force: true })
            : { quad: this.core.detectDocumentQuad(cv), engineUsed: 'Nội bộ' };
          pg.quad = det.quad;
          pg.filter = 'magic_pro';
          filterThumbCacheKey = '';
          await reprocessActivePage();
          drawEditor();
          this.toast('🤖 Đã tự bắt 4 góc & làm nét trang giấy xong!', 'success', 2600);
        });
        body.querySelector('#btn-ds-auto-quad')?.addEventListener('click', async () => {
          if (!pg?.origDataUrl) return;
          const img = await this.core.loadImageFromUrl(pg.origDataUrl);
          let cv = this.core.imageToCanvas(img, 960);
          if (pg.rotation) cv = this.core.rotateCanvas90(cv, pg.rotation);
          pg.quad = this.core.detectDocumentQuad(cv);
          drawEditor();
          this.toast('🎯 Đã tự động bám sát lại 4 góc giấy!', 'success', 1800);
        });
        body.querySelector('#btn-ds-reset-quad')?.addEventListener('click', () => {
          if (!pg) return;
          pg.quad = [{ x: 0.025, y: 0.025 }, { x: 0.975, y: 0.025 }, { x: 0.975, y: 0.975 }, { x: 0.025, y: 0.975 }];
          drawEditor();
        });
        body.querySelector('#btn-ds-bar-sign')?.addEventListener('click', () => openInlineSignatureModal(pg));
        body.querySelector('#btn-ds-bar-ts')?.addEventListener('click', () => openInlineTimestampModal(pg));
        body.querySelector('#btn-ds-bar-ocr')?.addEventListener('click', async () => {
          await saveCurrentToVault();
          this.launchTool('ocr_text');
        });

        if (cropMode && pg) {
          this.mountInteractiveQuadCropper(body.querySelector('#ds-quad-canvas'), pg);
        }

        const saveCurrentToVault = async (kind = 'draft') => {
          const title = String(body.querySelector('#ds-doc-name-inp')?.value || docNameDefault).trim();
          const saved = await this.saveActiveScanToUnifiedVault(kind, title);
          return saved;
        };

        const exportPdfNow = async () => {
          const saved = await saveCurrentToVault('pdf');
          const blob = await this.core.buildPdfBlobFromPageDataUrls(this.scanPages.map((p) => p.processedDataUrl));
          this.downloadBlob(blob, `${saved.name}.pdf`);
          this.toast('✅ Đã xuất tệp PDF HD & lưu vào Kho!', 'success', 3000);
        };

        body.querySelector('#btn-ds-save-vault')?.addEventListener('click', () => saveCurrentToVault('draft'));
        body.querySelector('#btn-ds-export-pdf')?.addEventListener('click', exportPdfNow);
        body.querySelector('#btn-ds-bar-finish')?.addEventListener('click', exportPdfNow);
        body.querySelector('#btn-ds-export-long')?.addEventListener('click', async () => {
          const saved = await saveCurrentToVault();
          const cvs = await Promise.all(this.scanPages.map(async (p) => this.core.imageToCanvas(await this.core.loadImageFromUrl(p.processedDataUrl), 1600)));
          const longCv = this.core.stitchCanvasesToLongImage(cvs);
          if (longCv) {
            longCv.toBlob((bl) => {
              if (bl) this.downloadBlob(bl, `${saved.name}_AnhDai.png`);
              this.toast('✅ Đã ghép thành 1 ảnh dài liền mạch!', 'success', 2800);
            }, 'image/png');
          }
        });
        body.querySelector('#btn-ds-dl-cur-png')?.addEventListener('click', () => {
          if (!pg) return;
          const a = document.createElement('a');
          a.href = pg.processedDataUrl;
          a.download = `DangScammer_Trang_${this.activePageIdx + 1}.jpg`;
          a.click();
        });
        body.querySelector('#btn-ds-print-cur')?.addEventListener('click', () => {
          this.printPageDataUrls(this.scanPages.map((p) => p.processedDataUrl));
        });
        body.querySelector('#btn-ds-qr-share')?.addEventListener('click', () => {
          const docName = body.querySelector('#ds-doc-name-inp')?.value?.trim() || docNameDefault;
          NS.ossEnhancements?.openQrShareModal?.({
            title: '📱 Tạo Mã QR Chia Sẻ Nhanh',
            text: `${docName} (${this.scanPages.length} trang scan)`,
            filePrefix: docName || 'DangScammer_QR',
          });
        });
        // Phóng to / kéo xem mượt trên ảnh scan HD
        try { this._previewPanzoom?.destroy?.(); } catch (_ePz) {}
        this._previewPanzoom = null;
        const previewImg = body.querySelector('#ds-processed-preview');
        if (previewImg && !cropMode && NS.ossEnhancements?.attachPanzoom) {
          const resetBtn = body.querySelector('#btn-ds-pz-reset');
          const pzHandle = NS.ossEnhancements.attachPanzoom(previewImg, {
            wheelContainer: previewImg.parentElement,
            minScale: 0.6,
            maxScale: 4,
            onScaleChange: (sc) => {
              if (resetBtn) resetBtn.textContent = `${Math.round((sc || 1) * 100)}%`;
            },
          });
          this._previewPanzoom = pzHandle;
          body.querySelector('#btn-ds-pz-in')?.addEventListener('click', () => pzHandle?.zoomIn?.());
          body.querySelector('#btn-ds-pz-out')?.addEventListener('click', () => pzHandle?.zoomOut?.());
          resetBtn?.addEventListener('click', () => pzHandle?.reset?.());
        }
        // Kéo-thả đổi thứ tự trang scan trên cả điện thoại lẫn máy tính
        const stripEl = body.querySelector('#ds-pages-sortable-strip');
        if (stripEl && this.scanPages.length > 1) {
          NS.ossEnhancements?.attachSortable?.(stripEl, {
            draggable: '[data-ds-page-uid]',
            filter: 'input, textarea, select',
            onReorder: (_oldIdx, _newIdx, evt) => {
              const uids = Array.from(stripEl.querySelectorAll('[data-ds-page-uid]'))
                .map((el) => el.getAttribute('data-ds-page-uid'))
                .filter(Boolean);
              const activeUid = this.scanPages[this.activePageIdx]?.id || String(this.activePageIdx);
              const movedUid = evt?.item?.getAttribute?.('data-ds-page-uid') || activeUid;
              const byUid = new Map(this.scanPages.map((sp, i) => [String(sp.id || i), sp]));
              const nextPages = uids.map((u) => byUid.get(u)).filter(Boolean);
              if (nextPages.length === this.scanPages.length) {
                this.scanPages = nextPages;
                const nextActive = nextPages.findIndex((sp, i) => String(sp.id || i) === movedUid);
                this.activePageIdx = nextActive >= 0 ? nextActive : 0;
                drawEditor();
                this.toast('↕️ Đã cập nhật thứ tự trang scan!', 'success', 1600);
              }
            },
          });
        }
        try { NS.i18n?.translateElement?.(body); } catch (_e) {}
      };

      drawEditor();
      if (cfg.openCameraImmediately) {
        setTimeout(openProCamera, 120);
      }
    }

    async mountInteractiveQuadCropper(canvasEl, pageRec) {
      if (!canvasEl || !pageRec?.origDataUrl) return;
      const img = await this.core.loadImageFromUrl(pageRec.origDataUrl);
      let baseCv = this.core.imageToCanvas(img, 960);
      if (pageRec.rotation) baseCv = this.core.rotateCanvas90(baseCv, pageRec.rotation);
      canvasEl.width = baseCv.width;
      canvasEl.height = baseCv.height;
      canvasEl.style.touchAction = 'none';
      const ctx = canvasEl.getContext('2d');
      let draggingIdx = -1;

      const isConvexOrdered = (q) => {
        if (!Array.isArray(q) || q.length !== 4) return false;
        let sign = 0;
        for (let i = 0; i < 4; i++) {
          const a = q[i], b = q[(i + 1) % 4], c = q[(i + 2) % 4];
          if (Math.hypot(b.x - a.x, b.y - a.y) < 0.08) return false;
          const cross = (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x);
          if (Math.abs(cross) < 1e-4) return false;
          const s = cross > 0 ? 1 : -1;
          if (!sign) sign = s;
          else if (sign !== s) return false;
        }
        return true;
      };

      const draw = () => {
        ctx.clearRect(0, 0, canvasEl.width, canvasEl.height);
        ctx.drawImage(baseCv, 0, 0);
        const pts = pageRec.quad.map((p) => ({ x: p.x * canvasEl.width, y: p.y * canvasEl.height }));
        ctx.save();
        ctx.fillStyle = 'rgba(16, 185, 129, 0.16)';
        ctx.strokeStyle = '#34d399';
        ctx.lineWidth = Math.max(3, canvasEl.width * 0.005);
        ctx.beginPath();
        ctx.moveTo(pts[0].x, pts[0].y);
        pts.slice(1).forEach((pt) => ctx.lineTo(pt.x, pt.y));
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        const rad = Math.max(14, canvasEl.width * 0.022);
        pts.forEach((pt, idx) => {
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, rad, 0, Math.PI * 2);
          ctx.fillStyle = idx === draggingIdx ? '#fbbf24' : '#10b981';
          ctx.fill();
          ctx.lineWidth = 3;
          ctx.strokeStyle = '#ffffff';
          ctx.stroke();
        });

        // v201 PhanBienGemini: KÍNH LÚP PHÓNG ĐẠI 2.5x TỰ NÉ NGÓN TAY & MÉP MÀN HÌNH!
        if (draggingIdx >= 0 && pts[draggingIdx]) {
          const p = pts[draggingIdx];
          const loupeR = Math.max(54, Math.min(82, Math.round(Math.min(canvasEl.width, canvasEl.height) * 0.12)));
          const zoom = 2.5;
          // Đặt kính lúp phía trên điểm chạm; nếu sát mép trên thì tự lật sang ngang/xuống dưới để không bị cắt hay ngón tay che
          let lx = p.x;
          let ly = p.y - loupeR * 2.05;
          if (ly - loupeR < 10) {
            ly = Math.min(canvasEl.height - loupeR - 10, p.y + loupeR * 0.35);
            lx = p.x < canvasEl.width * 0.5 ? p.x + loupeR * 2.1 : p.x - loupeR * 2.1;
          }
          lx = Math.max(loupeR + 8, Math.min(canvasEl.width - loupeR - 8, lx));
          ly = Math.max(loupeR + 8, Math.min(canvasEl.height - loupeR - 8, ly));

          ctx.save();
          ctx.beginPath();
          ctx.arc(lx, ly, loupeR, 0, Math.PI * 2);
          ctx.closePath();
          ctx.clip();
          ctx.fillStyle = '#09090b';
          ctx.fillRect(lx - loupeR, ly - loupeR, loupeR * 2, loupeR * 2);
          const srcSpan = (loupeR * 2) / zoom;
          ctx.drawImage(
            baseCv,
            p.x - srcSpan * 0.5,
            p.y - srcSpan * 0.5,
            srcSpan,
            srcSpan,
            lx - loupeR,
            ly - loupeR,
            loupeR * 2,
            loupeR * 2
          );
          // Vẽ 2 cạnh xanh nối tới đỉnh phóng đại bên trong kính lúp
          const prevPt = pts[(draggingIdx + 3) % 4];
          const nextPt = pts[(draggingIdx + 1) % 4];
          ctx.strokeStyle = '#34d399';
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.moveTo(lx + (prevPt.x - p.x) * zoom, ly + (prevPt.y - p.y) * zoom);
          ctx.lineTo(lx, ly);
          ctx.lineTo(lx + (nextPt.x - p.x) * zoom, ly + (nextPt.y - p.y) * zoom);
          ctx.stroke();
          // Tâm chữ thập căn chuẩn từng pixel mép giấy
          ctx.strokeStyle = '#fbbf24';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(lx - 14, ly); ctx.lineTo(lx + 14, ly);
          ctx.moveTo(lx, ly - 14); ctx.lineTo(lx, ly + 14);
          ctx.stroke();
          ctx.restore();

          ctx.beginPath();
          ctx.arc(lx, ly, loupeR, 0, Math.PI * 2);
          ctx.lineWidth = 4;
          ctx.strokeStyle = '#fbbf24';
          ctx.stroke();
        }
        ctx.restore();
      };

      const getPos = (ev) => {
        const rect = canvasEl.getBoundingClientRect();
        return {
          x: Math.max(0.008, Math.min(0.992, (ev.clientX - rect.left) / Math.max(1, rect.width))),
          y: Math.max(0.008, Math.min(0.992, (ev.clientY - rect.top) / Math.max(1, rect.height))),
        };
      };

      const onDown = (ev) => {
        ev.preventDefault();
        const pos = getPos(ev);
        let best = -1, bestD = 0.16;
        pageRec.quad.forEach((p, idx) => {
          const d = Math.hypot(p.x - pos.x, p.y - pos.y);
          if (d < bestD) { bestD = d; best = idx; }
        });
        draggingIdx = best;
        if (draggingIdx >= 0) canvasEl.setPointerCapture?.(ev.pointerId);
        draw();
      };
      const onMove = (ev) => {
        if (draggingIdx < 0) return;
        ev.preventDefault();
        const candidate = pageRec.quad.map((p, i) => (i === draggingIdx ? getPos(ev) : p));
        if (isConvexOrdered(candidate)) {
          pageRec.quad[draggingIdx] = candidate[draggingIdx];
        }
        draw();
      };
      const onUp = (ev) => {
        if (draggingIdx >= 0) {
          try { canvasEl.releasePointerCapture?.(ev.pointerId); } catch (_eRel) {}
        }
        draggingIdx = -1;
        draw();
      };

      canvasEl.addEventListener('pointerdown', onDown);
      canvasEl.addEventListener('pointermove', onMove);
      canvasEl.addEventListener('pointerup', onUp);
      canvasEl.addEventListener('pointercancel', onUp);
      draw();
    }

    // ------------------------------------------------------------------------
    // NHẬP TẬP TIN (PDF / ẢNH SẴN CÓ -> LƯU VÀO KHO ĐĂNGSCAMMER)
    // ------------------------------------------------------------------------
    renderImportFileWorkspace(body) {
      body.innerHTML = `
        <div class="max-w-2xl mx-auto py-4 space-y-4">
          <div class="text-center space-y-1">
            <div class="text-4xl">📂</div>
            <h3 class="text-base sm:text-lg font-bold text-zinc-100">Nhập tập tin (PDF / Ảnh) vào Kho ĐăngScammer</h3>
            <p class="text-xs text-zinc-400">Hỗ trợ nhập thẳng tệp <b>.PDF</b> (tự dựng từng trang để xem, lọc màu, ký tên, ghép ảnh dài) hoặc loạt ảnh <b>JPG/PNG/WEBP</b>.</p>
          </div>
          <label class="block rounded-3xl border-2 border-dashed border-sky-400/60 hover:border-sky-300 bg-zinc-900/70 p-10 text-center space-y-3 cursor-pointer transition">
            <div class="text-5xl">📥</div>
            <div class="text-sm font-bold text-sky-200">Chạm để chọn tệp PDF hoặc Ảnh từ máy</div>
            <input id="inp-ds-import-any" type="file" accept=".pdf,image/*" multiple class="hidden" />
          </label>
          <div id="ds-import-status" class="hidden p-3 rounded-xl border border-emerald-500/40 bg-emerald-950/35 text-xs font-bold text-emerald-200 text-center"></div>
        </div>
      `;
      body.querySelector('#inp-ds-import-any')?.addEventListener('change', async (ev) => {
        const files = Array.from(ev.target.files || []);
        if (!files.length) return;
        const st = body.querySelector('#ds-import-status');
        if (st) { st.classList.remove('hidden'); st.textContent = `⏳ Đang nhập ${files.length} tập tin vào Kho...`; }
        try {
          for (const f of files) {
            if (/\.pdf$/i.test(f.name) || f.type === 'application/pdf') {
              const bytes = new Uint8Array(await f.arrayBuffer());
              const cvs = await this.core.renderPdfBytesToPageCanvases(bytes, { scale: 1.5, maxPages: 25 });
              const pages = cvs.map((cv, i) => {
                const u = cv.toDataURL('image/jpeg', 0.88);
                return {
                  id: `imp_${Date.now()}_${i}`,
                  origDataUrl: u,
                  processedDataUrl: u,
                  thumbUrl: this.core.canvasToThumbDataUrl(cv),
                  quad: [{ x: 0.01, y: 0.01 }, { x: 0.99, y: 0.01 }, { x: 0.99, y: 0.99 }, { x: 0.01, y: 0.99 }],
                  filter: 'original',
                  rotation: 0,
                };
              });
              await this.core.vault.saveDocument({
                name: f.name.replace(/\.pdf$/i, ''),
                pages,
                sourceType: 'imported_pdf',
              });
            } else {
              const durl = await this.core.fileToDataUrl(f);
              const img = await this.core.loadImageFromUrl(durl);
              const cv = this.core.imageToCanvas(img, 1600);
              const u = cv.toDataURL('image/jpeg', 0.9);
              await this.core.vault.saveDocument({
                name: f.name.replace(/\.[^.]+$/, ''),
                pages: [{ id: `imp_${Date.now()}`, origDataUrl: u, processedDataUrl: u, thumbUrl: this.core.canvasToThumbDataUrl(cv), quad: [{ x: 0.02, y: 0.02 }, { x: 0.98, y: 0.02 }, { x: 0.98, y: 0.98 }, { x: 0.02, y: 0.98 }], filter: 'original', rotation: 0 }],
                sourceType: 'imported_image',
              });
            }
          }
          await this.refreshVault();
          this.toast(`✅ Đã nhập xong ${files.length} tập tin vào Kho!`, 'success', 3200);
          this.activeTool = null;
          this.activeTab = 'files';
          this.renderMainView();
        } catch (err) {
          if (st) st.textContent = `❌ Lỗi nhập tệp: ${err?.message || err}`;
        }
      });
    }

    // ------------------------------------------------------------------------
    // THẺ ID 2 MẶT -> CHỤP ĐỘC LẬP MẶT TRƯỚC → MẶT SAU & GHÉP CÂN ĐỐI LÊN 1 TRANG A4
    // ------------------------------------------------------------------------
    renderIdCardWorkspace(body) {
      let frontCv = null;
      let backCv = null;
      let wmText = '';
      let autoDeskewCard = false; // Mặc định giữ nguyên tỷ lệ chuẩn, không bẻ méo thẻ!
      let sheetCv = null;

      const render = () => {
        if (frontCv || backCv) {
          sheetCv = this.core.composeIdCardA4Sheet(frontCv, backCv, { watermarkText: wmText });
        }
        body.innerHTML = `
          <div class="max-w-4xl mx-auto space-y-4">
            <!-- Nút chụp liền 2 bước tự động: Bước 1 Mặt Trước → Tự chuyển Bước 2 Mặt Sau -->
            <div class="rounded-2xl border border-emerald-500/45 bg-gradient-to-r from-emerald-950/60 via-zinc-900 to-sky-950/60 p-3.5 flex flex-wrap items-center justify-between gap-2.5">
              <div class="text-xs text-zinc-200 leading-relaxed flex-1 min-w-[200px]">
                <div class="font-bold text-emerald-300">🪪 Quy trình chuẩn 2 bước: Mặt Trước → tự chuyển sang Mặt Sau</div>
                <div class="text-[11px] text-zinc-400">Mỗi ảnh vào đúng ô riêng biệt, giữ nguyên tỷ lệ ISO ID-1 không bị bẻ méo!</div>
              </div>
              <button type="button" id="btn-id-auto-2step-cam" class="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer shadow whitespace-nowrap">📷 Chụp tự động 2 mặt (Trước → Sau)</button>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div class="rounded-2xl border ${frontCv ? 'border-emerald-400' : 'border-emerald-500/40'} bg-zinc-900 p-3.5 space-y-2 text-center">
                <div class="text-xs font-bold text-emerald-300">🪪 Bước 1: Mặt Trước Thẻ ID ${frontCv ? '✅' : '(Chưa chụp)'}</div>
                <div class="h-40 rounded-xl bg-zinc-950 border border-zinc-800 flex items-center justify-center overflow-hidden p-1">
                  ${frontCv ? `<img src="${frontCv.toDataURL('image/jpeg', 0.9)}" class="max-h-full max-w-full object-contain rounded" />` : '<span class="text-xs text-zinc-500">Chưa có ảnh mặt trước</span>'}
                </div>
                <div class="flex justify-center gap-2">
                  <button type="button" id="btn-id-front-cam" class="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer">📷 Chụp Mặt Trước</button>
                  <label class="px-3.5 py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-xs font-bold cursor-pointer">🖼️ Chọn ảnh<input id="inp-id-front" type="file" accept="image/*" class="hidden" /></label>
                </div>
              </div>
              <div class="rounded-2xl border ${backCv ? 'border-sky-400' : 'border-sky-500/40'} bg-zinc-900 p-3.5 space-y-2 text-center">
                <div class="text-xs font-bold text-sky-300">🪪 Bước 2: Mặt Sau Thẻ ID ${backCv ? '✅' : '(Chưa chụp)'}</div>
                <div class="h-40 rounded-xl bg-zinc-950 border border-zinc-800 flex items-center justify-center overflow-hidden p-1">
                  ${backCv ? `<img src="${backCv.toDataURL('image/jpeg', 0.9)}" class="max-h-full max-w-full object-contain rounded" />` : '<span class="text-xs text-zinc-500">Chưa có ảnh mặt sau</span>'}
                </div>
                <div class="flex justify-center gap-2">
                  <button type="button" id="btn-id-back-cam" class="px-3.5 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold cursor-pointer">📷 Chụp Mặt Sau</button>
                  <label class="px-3.5 py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-xs font-bold cursor-pointer">🖼️ Chọn ảnh<input id="inp-id-back" type="file" accept="image/*" class="hidden" /></label>
                </div>
              </div>
            </div>

            <div class="rounded-2xl border border-zinc-800 bg-zinc-900 p-3.5 space-y-2.5 text-xs">
              <label class="inline-flex items-center gap-2 cursor-pointer text-zinc-300">
                <input id="chk-id-deskew" type="checkbox" ${autoDeskewCard ? 'checked' : ''} class="accent-emerald-400" />
                <span>✂️ Tự bẻ phẳng khi thẻ bị chụp nghiêng mạnh (mặc định tắt để giữ 100% đúng tỷ lệ mặt thẻ)</span>
              </label>
              <div class="flex flex-wrap items-center gap-2">
                <label class="flex-1 min-w-[200px] space-y-1">
                  <span class="font-bold text-amber-300">🛡️ Chữ mờ chống lạm dụng (tùy chọn):</span>
                  <input id="inp-id-wm" type="text" value="${escHtml(wmText)}" placeholder="VD: CHỈ DÙNG ĐỂ ĐỐI CHIẾU HỒ SƠ" class="w-full px-3 py-1.5 rounded-xl bg-zinc-950 border border-zinc-700 text-zinc-100" />
                </label>
                <button type="button" id="btn-id-apply-wm" class="px-3.5 py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-100 font-bold cursor-pointer self-end">Áp chữ mờ</button>
              </div>
            </div>

            ${sheetCv ? `
              <div class="rounded-2xl border border-emerald-500/45 bg-zinc-900 p-4 space-y-3 text-center">
                <div class="text-xs font-bold text-emerald-300">✅ Bản ghép chuẩn khổ giấy A4 (Mặt Trước trên · Mặt Sau dưới · ISO ID-1)</div>
                <img src="${sheetCv.toDataURL('image/jpeg', 0.9)}" class="max-h-[48dvh] mx-auto rounded-xl border border-zinc-700 shadow-2xl" />
                <div class="flex flex-wrap justify-center gap-2">
                  <button type="button" id="btn-id-save-pdf" class="px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold cursor-pointer">⬇️ Lưu Kho &amp; Tải PDF A4</button>
                  <button type="button" id="btn-id-dl-png" class="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer">🖼️ Tải ảnh PNG</button>
                </div>
              </div>
            ` : ''}
          </div>
        `;

        const processCardSide = async (url) => {
          const img = await this.core.loadImageFromUrl(url);
          const cv = this.core.imageToCanvas(img, 1500);
          let cropped;
          if (autoDeskewCard) {
            const ossBridge = global.NoirOpenSourceOcrScanBridge || NS.openSourceOcrScan;
            const det = ossBridge?.detectQuadWithOpenCvJscanify
              ? await ossBridge.detectQuadWithOpenCvJscanify(cv)
              : this.core.detectDocumentQuad(cv, { withConfidence: true });
            cropped = det?.needsWarp
              ? this.core.perspectiveWarpCanvas(cv, det.quad, { forcedAspect: 1.586, maxDim: 1200 })
              : this.core.smartCropToAspect(cv, 1.586, 1200);
          } else {
            cropped = this.core.smartCropToAspect(cv, 1.586, 1200);
          }
          return this.core.applyScannerFilter(cropped, 'magic_pro', { hd: true });
        };

        const loadSide = async (url, isFront, autoAdvanceToBack = false) => {
          const clean = await processCardSide(url);
          if (isFront) frontCv = clean; else backCv = clean;
          render();
          if (isFront && !backCv && autoAdvanceToBack) {
            this.toast('🪪 Đã xong Mặt Trước! Tự động chuyển sang Bước 2: Chụp MẶT SAU Thẻ ID...', 'success', 2600);
            setTimeout(() => {
              this.openLiveCameraModal(
                async (u2) => { await loadSide(u2, false, false); },
                { singleShotDirect: true, title: '🪪 Bước 2: Chụp Mặt Sau Thẻ ID' }
              );
            }, 350);
          }
        };

        body.querySelector('#chk-id-deskew')?.addEventListener('change', (ev) => {
          autoDeskewCard = Boolean(ev.target.checked);
        });
        body.querySelector('#btn-id-auto-2step-cam')?.addEventListener('click', () => {
          this.openLiveCameraModal(() => {}, {
            camMode: 'id_card',
            allowBatch: false,
            onIdCardPairCaptured: async (frontRaw, backRaw) => {
              frontCv = await processCardSide(frontRaw);
              backCv = await processCardSide(backRaw);
              render();
              this.toast('✅ Đã ghép đủ 2 mặt (Mặt Trước & Mặt Sau) lên khổ A4 chuẩn!', 'success', 3200);
            },
          });
        });
        body.querySelector('#btn-id-front-cam')?.addEventListener('click', () => {
          this.openLiveCameraModal(
            async (u) => { await loadSide(u, true, true); },
            { singleShotDirect: true, title: '🪪 Bước 1: Chụp Mặt Trước Thẻ ID' }
          );
        });
        body.querySelector('#btn-id-back-cam')?.addEventListener('click', () => {
          this.openLiveCameraModal(
            async (u) => { await loadSide(u, false, false); },
            { singleShotDirect: true, title: '🪪 Bước 2: Chụp Mặt Sau Thẻ ID' }
          );
        });
        body.querySelector('#inp-id-front')?.addEventListener('change', async (ev) => { if (ev.target.files?.[0]) loadSide(await this.core.fileToDataUrl(ev.target.files[0]), true, false); });
        body.querySelector('#inp-id-back')?.addEventListener('change', async (ev) => { if (ev.target.files?.[0]) loadSide(await this.core.fileToDataUrl(ev.target.files[0]), false, false); });
        body.querySelector('#btn-id-apply-wm')?.addEventListener('click', () => {
          wmText = body.querySelector('#inp-id-wm')?.value || '';
          render();
        });
        body.querySelector('#btn-id-dl-png')?.addEventListener('click', () => {
          if (!sheetCv) return;
          sheetCv.toBlob((bl) => bl && this.downloadBlob(bl, `The_ID_2Mat_A4.png`), 'image/png');
        });
        body.querySelector('#btn-id-save-pdf')?.addEventListener('click', async () => {
          if (!sheetCv) return;
          const u = sheetCv.toDataURL('image/jpeg', 0.92);
          await this.core.vault.saveDocument({
            name: `Thẻ ID 2 mặt ${this.core.formatDateShort(Date.now())}`,
            pages: [{ id: `id_${Date.now()}`, origDataUrl: u, processedDataUrl: u, thumbUrl: this.core.canvasToThumbDataUrl(sheetCv), quad: [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }], filter: 'original' }],
            sourceType: 'id_card',
          });
          await this.refreshVault();
          const pdfBlob = await this.core.buildPdfBlobFromPageDataUrls([u]);
          this.downloadBlob(pdfBlob, `DangScammer_TheID_A4.pdf`);
          this.toast('✅ Đã ghép Thẻ ID 2 mặt lên A4, lưu Kho & tải PDF!', 'success', 3200);
        });
      };
      render();
    }

    // ------------------------------------------------------------------------
    // TRÌNH TẠO ẢNH ID (3x4, 4x6, VISA + ĐỔI NỀN XANH/TRẮNG/ĐỎ + XẾP VỈ IN 8 ẢNH)
    // ------------------------------------------------------------------------
    renderIdPhotoWorkspace(body) {
      let srcCv = null;
      let sizeId = '3x4';
      let bgHex = '#1d6fe2';
      let replaceBg = true;
      let tolerance = 48;
      let resultCv = null;

      const render = () => {
        if (srcCv) {
          resultCv = this.core.composeIdPhoto(srcCv, { sizeId, bgHex, replaceBg, tolerance });
        }
        body.innerHTML = `
          <div class="max-w-4xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
            <div class="lg:col-span-7 rounded-2xl border border-zinc-800 bg-zinc-900 p-4 text-center space-y-3">
              <div class="text-xs font-bold text-emerald-300">👤 Xem trước Ảnh Thẻ Chuẩn (${sizeId})</div>
              <div class="min-h-[260px] rounded-xl bg-zinc-950 border border-zinc-800 flex items-center justify-center p-3">
                ${resultCv
                  ? `<img src="${resultCv.toDataURL('image/png')}" class="max-h-[46dvh] rounded-lg shadow-2xl border-2 border-white/60" />`
                  : '<div class="text-xs text-zinc-400">Chụp chân dung trước nền sáng đều màu hoặc chọn ảnh từ máy</div>'}
              </div>
              <div class="flex flex-wrap justify-center gap-2">
                <button type="button" id="btn-idp-cam" class="px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold cursor-pointer">📷 Chụp chân dung</button>
                <label class="px-4 py-2 rounded-xl bg-sky-600 text-white text-xs font-bold cursor-pointer">🖼️ Chọn ảnh sẵn có<input id="inp-idp-file" type="file" accept="image/*" class="hidden" /></label>
              </div>
            </div>
            <div class="lg:col-span-5 rounded-2xl border border-zinc-800 bg-zinc-900 p-4 space-y-3 text-xs">
              <div class="font-bold text-amber-300 border-b border-zinc-800 pb-2">⚙️ Tùy chỉnh Ảnh Thẻ</div>
              <div class="space-y-1">
                <span class="font-bold">Kích thước chuẩn:</span>
                <div class="grid grid-cols-2 gap-1.5">
                  ${[['3x4', '3×4 cm'], ['4x6', '4×6 cm'], ['35x45', '3.5×4.5 Visa'], ['5x5', '5×5 Mỹ']].map(([id, lb]) => `
                    <button type="button" data-idp-sz="${id}" class="py-1.5 rounded-xl border font-bold cursor-pointer ${sizeId === id ? 'bg-emerald-600/30 border-emerald-400 text-emerald-200' : 'bg-zinc-950 border-zinc-700 text-zinc-300'}">${lb}</button>
                  `).join('')}
                </div>
              </div>
              <div class="space-y-1">
                <span class="font-bold">Màu nền ảnh thẻ:</span>
                <div class="grid grid-cols-4 gap-1.5">
                  <button type="button" data-idp-bg="#1d6fe2" class="py-1.5 rounded-xl font-bold text-white cursor-pointer border-2 ${replaceBg && bgHex === '#1d6fe2' ? 'border-amber-300' : 'border-transparent'}" style="background:#1d6fe2">Xanh</button>
                  <button type="button" data-idp-bg="#ffffff" class="py-1.5 rounded-xl font-bold text-zinc-900 cursor-pointer border-2 ${replaceBg && bgHex === '#ffffff' ? 'border-amber-400' : 'border-zinc-500'}" style="background:#ffffff">Trắng</button>
                  <button type="button" data-idp-bg="#d92626" class="py-1.5 rounded-xl font-bold text-white cursor-pointer border-2 ${replaceBg && bgHex === '#d92626' ? 'border-amber-300' : 'border-transparent'}" style="background:#d92626">Đỏ</button>
                  <button type="button" data-idp-bg="orig" class="py-1.5 rounded-xl font-bold text-zinc-200 bg-zinc-800 cursor-pointer border-2 ${!replaceBg ? 'border-amber-300' : 'border-zinc-700'}">Gốc</button>
                </div>
              </div>
              <label class="block space-y-1">
                <div class="flex justify-between"><span>Độ bám viền tách nền:</span><span class="font-bold text-emerald-300">${tolerance}</span></div>
                <input id="rng-idp-tol" type="range" min="18" max="95" value="${tolerance}" class="w-full accent-emerald-400" />
              </label>
              ${resultCv ? `
                <div class="pt-2 border-t border-zinc-800 space-y-2">
                  <button type="button" id="btn-idp-dl-single" class="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold cursor-pointer">⬇️ Tải 1 Ảnh Thẻ (.PNG)</button>
                  <button type="button" id="btn-idp-dl-sheet8" class="w-full py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold cursor-pointer">🖨️ Xuất Vỉ In 8 Ảnh Thẻ (A4 · PNG + PDF)</button>
                </div>
              ` : ''}
            </div>
          </div>
        `;

        const loadPortrait = async (u) => {
          srcCv = this.core.imageToCanvas(await this.core.loadImageFromUrl(u), 1200);
          render();
        };
        body.querySelector('#btn-idp-cam')?.addEventListener('click', () => this.openLiveCameraModal((u, close) => { close(); loadPortrait(u); }, { facing: 'user', singleShotDirect: true, title: '👤 Chụp Ảnh Thẻ' }));
        body.querySelector('#inp-idp-file')?.addEventListener('change', async (ev) => { if (ev.target.files?.[0]) loadPortrait(await this.core.fileToDataUrl(ev.target.files[0])); });
        body.querySelectorAll('[data-idp-sz]').forEach((b) => b.addEventListener('click', () => { sizeId = b.getAttribute('data-idp-sz'); render(); }));
        body.querySelectorAll('[data-idp-bg]').forEach((b) => b.addEventListener('click', () => {
          const v = b.getAttribute('data-idp-bg');
          if (v === 'orig') replaceBg = false; else { replaceBg = true; bgHex = v; }
          render();
        }));
        body.querySelector('#rng-idp-tol')?.addEventListener('change', (ev) => { tolerance = Number(ev.target.value) || 48; render(); });
        body.querySelector('#btn-idp-dl-single')?.addEventListener('click', () => resultCv?.toBlob((bl) => bl && this.downloadBlob(bl, `AnhThe_${sizeId}.png`), 'image/png'));
        body.querySelector('#btn-idp-dl-sheet8')?.addEventListener('click', async () => {
          if (!resultCv) return;
          const sheet = this.core.composeIdPrintSheet(resultCv, 8);
          sheet.toBlob((bl) => bl && this.downloadBlob(bl, `ViIn_8_AnhThe_${sizeId}.png`), 'image/png');
          const u = sheet.toDataURL('image/jpeg', 0.92);
          await this.core.vault.saveDocument({
            name: `Vỉ 8 Ảnh Thẻ ${sizeId}`,
            pages: [{ id: `idp_${Date.now()}`, origDataUrl: u, processedDataUrl: u, thumbUrl: this.core.canvasToThumbDataUrl(sheet) }],
            sourceType: 'id_photo',
          });
          await this.refreshVault();
          this.toast('✅ Đã xuất vỉ in 8 ảnh thẻ chuẩn & lưu Kho!', 'success', 3200);
        });
      };
      render();
    }

    // ------------------------------------------------------------------------
    // NHÃN THỜI GIAN (TIMESTAMP + GPS CAMERA)
    // ------------------------------------------------------------------------
    renderTimestampWorkspace(body) {
      let srcCv = null;
      let stampedCv = null;
      let locText = '';
      let noteText = '';
      let pos = 'bottom-left';

      const render = () => {
        if (srcCv) stampedCv = this.core.applyTimestampOverlay(srcCv, { locationText: locText, noteText, position: pos });
        body.innerHTML = `
          <div class="max-w-4xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
            <div class="lg:col-span-8 rounded-2xl border border-zinc-800 bg-zinc-900 p-4 text-center space-y-3">
              <div class="min-h-[280px] rounded-xl bg-zinc-950 border border-zinc-800 flex items-center justify-center p-2">
                ${stampedCv ? `<img src="${stampedCv.toDataURL('image/jpeg', 0.9)}" class="max-h-[52dvh] rounded-lg shadow-xl" />` : '<span class="text-xs text-zinc-400">Chụp ảnh hiện trường hoặc chọn ảnh để đóng dấu Ngày giờ + GPS</span>'}
              </div>
              <div class="flex flex-wrap justify-center gap-2">
                <button type="button" id="btn-ts-cam" class="px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold cursor-pointer">📷 Chụp ảnh đóng dấu</button>
                <label class="px-4 py-2 rounded-xl bg-sky-600 text-white text-xs font-bold cursor-pointer">🖼️ Chọn ảnh<input id="inp-ts-file" type="file" accept="image/*" class="hidden" /></label>
              </div>
            </div>
            <div class="lg:col-span-4 rounded-2xl border border-zinc-800 bg-zinc-900 p-4 space-y-3 text-xs">
              <div class="font-bold text-amber-300 border-b border-zinc-800 pb-2">🕒 Thiết lập Nhãn Thời Gian</div>
              <button type="button" id="btn-ts-gps" class="w-full py-2 rounded-xl bg-teal-700 hover:bg-teal-600 text-white font-bold cursor-pointer">📍 Tự động lấy Tọa độ GPS</button>
              <label class="block space-y-1"><span>Địa điểm / Tọa độ:</span><input id="inp-ts-loc" type="text" value="${escHtml(locText)}" placeholder="VD: Hà Nội / 21.0285, 105.8542" class="w-full px-3 py-1.5 rounded-xl bg-zinc-950 border border-zinc-700 text-zinc-100" /></label>
              <label class="block space-y-1"><span>Ghi chú hiện trường:</span><input id="inp-ts-note" type="text" value="${escHtml(noteText)}" placeholder="VD: Đã bàn giao / Điểm danh ca sáng" class="w-full px-3 py-1.5 rounded-xl bg-zinc-950 border border-zinc-700 text-zinc-100" /></label>
              <label class="block space-y-1"><span>Vị trí đóng dấu:</span>
                <select id="sel-ts-pos" class="w-full px-2.5 py-1.5 rounded-xl bg-zinc-950 border border-zinc-700 text-zinc-100">
                  <option value="bottom-left" ${pos === 'bottom-left' ? 'selected' : ''}>Góc dưới trái</option>
                  <option value="bottom-right" ${pos === 'bottom-right' ? 'selected' : ''}>Góc dưới phải</option>
                  <option value="top-left" ${pos === 'top-left' ? 'selected' : ''}>Góc trên trái</option>
                  <option value="top-right" ${pos === 'top-right' ? 'selected' : ''}>Góc trên phải</option>
                </select>
              </label>
              <button type="button" id="btn-ts-refresh" class="w-full py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-100 font-bold cursor-pointer">🔄 Cập nhật nhãn</button>
              ${stampedCv ? '<button type="button" id="btn-ts-save" class="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold cursor-pointer">💾 Lưu Kho &amp; Tải ảnh</button>' : ''}
            </div>
          </div>
        `;
        const load = async (u) => { srcCv = this.core.imageToCanvas(await this.core.loadImageFromUrl(u), 1600); render(); };
        body.querySelector('#btn-ts-cam')?.addEventListener('click', () => this.openLiveCameraModal((u, close) => { close(); load(u); }, { title: '🕒 Camera Nhãn Thời Gian' }));
        body.querySelector('#inp-ts-file')?.addEventListener('change', async (ev) => { if (ev.target.files?.[0]) load(await this.core.fileToDataUrl(ev.target.files[0])); });
        body.querySelector('#btn-ts-gps')?.addEventListener('click', () => {
          if (!global.navigator?.geolocation) return this.toast('⚠️ Thiết bị không hỗ trợ GPS.', 'warning');
          this.toast('📍 Đang định vị GPS...', 'info', 2000);
          global.navigator.geolocation.getCurrentPosition(
            (p) => {
              locText = `${p.coords.latitude.toFixed(5)}, ${p.coords.longitude.toFixed(5)}`;
              render();
              this.toast('✅ Đã lấy tọa độ GPS thành công!', 'success', 2200);
            },
            () => this.toast('⚠️ Chưa được cấp quyền GPS — bạn có thể gõ tay địa điểm.', 'warning')
          );
        });
        body.querySelector('#btn-ts-refresh')?.addEventListener('click', () => {
          locText = body.querySelector('#inp-ts-loc')?.value || '';
          noteText = body.querySelector('#inp-ts-note')?.value || '';
          pos = body.querySelector('#sel-ts-pos')?.value || 'bottom-left';
          render();
        });
        body.querySelector('#btn-ts-save')?.addEventListener('click', async () => {
          if (!stampedCv) return;
          const u = stampedCv.toDataURL('image/jpeg', 0.92);
          await this.core.vault.saveDocument({
            name: `Nhãn thời gian ${this.core.formatDateShort(Date.now())}`,
            pages: [{ id: `ts_${Date.now()}`, origDataUrl: u, processedDataUrl: u, thumbUrl: this.core.canvasToThumbDataUrl(stampedCv) }],
            sourceType: 'timestamp',
          });
          await this.refreshVault();
          stampedCv.toBlob((bl) => bl && this.downloadBlob(bl, `DangScammer_Timestamp_${Date.now()}.jpg`), 'image/jpeg', 0.92);
          this.toast('✅ Đã lưu vào Kho & tải ảnh đóng dấu thời gian!', 'success', 2800);
        });
      };
      render();
    }

    // ------------------------------------------------------------------------
    // OCR / CÔNG THỨC LATEX / SOLVER AI (TÁCH RIÊNG CODE · AI SIÊU TỐC · AI THỦ CÔNG)
    // ------------------------------------------------------------------------
    renderOcrFormulaSolverWorkspace(body, toolId) {
      let imgUrl = '';
      let gridPreviewUrl = '';
      let resultText = '';
      let telemetry = null;
      let tokenItems = [];
      let viewMode = 'original';
      let eraseGridOpt = true;
      let ocrProgress = { pct: 0, msg: '' };
      let activeSuggestIdx = -1;

      const isSolver = toolId === 'solver_ai';
      const isFormula = toolId === 'formula_scan';
      const titleMap = {
        ocr_text: '🔤 Trích Xuất Văn Bản & Chữ Viết Tay (OCR/ICR Hybrid)',
        formula_scan: '√x Quét Công Thức Toán / Lý / Hóa → LaTeX',
        solver_ai: '🧠 Solver AI — Giải Bài Tập Từng Bước Từ Ảnh Chụp',
      };

      const buildSixRulePrompt = (modeId, preserveStrike, rawCodeOcr) => {
        if (modeId === 'solve' || isSolver) {
          return [
            'BẠN LÀ GIA SƯ GIẢI BÀI TẬP CHUYÊN SÂU (SOLVER AI) CỦA ĐĂNGSCAMMER.',
            'QUY TẮC 6 BƯỚC:',
            '1. Chép lại chính xác đề bài từ ảnh gốc (đặt công thức trong `$...$` / `$$...$$`).',
            '2. Giữ nguyên đơn vị, số liệu gốc (nếu mờ đặt `[?]`, tuyệt đối không bịa số).',
            preserveStrike ? '3. Vết gạch xóa giữ nguyên bằng `~~nội dung~~`.' : '3. Bỏ qua chữ gạch xóa rõ ràng.',
            '4. Giải chi tiết từng bước, kiểm tra phép tính 2 lần.',
            '5. Dùng bảng Markdown nếu đề bài có bảng số liệu.',
            '6. Trả lời thẳng nội dung, không chèn lời chào mở đầu hay kết thúc thừa.',
            rawCodeOcr ? ['', '--- BẢN OCR THÔ THAM KHẢO ---', rawCodeOcr].join('\n') : '',
          ].filter(Boolean).join('\n');
        }
        if (modeId === 'table') {
          return [
            'HÃY CHUYỂN TOÀN BỘ BẢNG TRONG ẢNH THÀNH MARKDOWN TABLE CHUẨN:',
            '1. Bảo toàn 100% tiêu đề cột, hàng, số thập phân Việt (`65,95`), mã viết tắt (`BCWS`, `P/án`).',
            '2. Ô trống giữ trống `| |`, không tự suy diễn dữ liệu.',
            '3. Chữ mờ không đọc nổi đánh dấu `[?]`.',
            preserveStrike ? '4. Chữ bị gạch ngang bọc trong `~~...~~`.' : '4. Bỏ phần bị gạch xóa.',
            '5. Nếu có công thức trong ô, dùng `$...$`.',
            '6. Chỉ xuất Markdown Table + chú thích dưới bảng (không lời chào).',
          ].join('\n');
        }
        if (isFormula) {
          return [
            'BẠN LÀ CHUYÊN GIA NHẬN DIỆN CÔNG THỨC TOÁN / LÝ / HÓA SANG LATEX:',
            '1. Trả về mã LaTeX chuẩn trong `$$ ... $$` (phân số, căn, tích phân, ma trận chính xác 100%).',
            '2. Giữ đúng tên biến, hệ số, đơn vị vật lý.',
            '3. Giải thích ngắn gọn ý nghĩa biến số ngay bên dưới.',
            '4. Ký hiệu mờ không rõ đánh dấu `[?]`.',
            '5. Giữ nguyên khoảng trắng hợp lý.',
            '6. Không viết lời chào mở đầu/kết thúc.',
            rawCodeOcr ? ['', '--- BẢN OCR THÔ ---', rawCodeOcr].join('\n') : '',
          ].filter(Boolean).join('\n');
        }
        return [
          'BẠN LÀ ĐỘNG CƠ ICR/OCR ĐỌC CHỮ VIẾT TAY TIẾNG VIỆT CHUẨN XÁC 100%:',
          '1. Chép nguyên văn từng dòng, đúng chính tả dấu thanh tiếng Việt.',
          '2. Bảo toàn ký hiệu kỹ thuật, phân số `(5 . 100%)`, tên riêng, số liệu.',
          preserveStrike ? '3. Chữ bị gạch xóa giữ lại dưới dạng `~~chữ~~`.' : '3. Bỏ qua đoạn bị gạch xóa.',
          '4. Bảng biểu trình bày bằng Markdown Table `|...|`.',
          '5. Từ quá mờ không chắc chắn bọc bằng `[?từ_mờ]`, nghiêm cấm tự bịa chữ.',
          '6. CHỈ xuất văn bản kết quả thuần, KHÔNG thêm lời dẫn giải hay lời chào.',
          rawCodeOcr ? ['', '--- BẢN OCR THÔ ĐỂ ĐỐI CHIẾU ---', rawCodeOcr].join('\n') : '',
        ].filter(Boolean).join('\n');
      };

      const runGatekeeperScan = async (dataUrl) => {
        telemetry = null;
        const pipeline = global.NoirOcrPipeline || NS.ocrPipeline;
        if (!pipeline?.analyzeImageGatekeeper || !dataUrl) return;
        try {
          telemetry = await pipeline.analyzeImageGatekeeper(dataUrl);
          if (telemetry?.gridScore >= 0.25) eraseGridOpt = true;
        } catch (_eGk) {}
      };

      const loadInputFileOrBlob = async (fileOrBlob) => {
        if (!fileOrBlob) return;
        if (/application\/pdf/i.test(fileOrBlob.type) || /\.pdf$/i.test(fileOrBlob.name || '')) {
          try {
            const buf = new Uint8Array(await fileOrBlob.arrayBuffer());
            const pages = await this.core.renderPdfBytesToPageCanvases(buf, { scale: 2.0, maxPages: 1 });
            if (pages?.[0]) {
              const u = pages[0].toDataURL('image/png');
              pages[0].width = 1; pages[0].height = 1;
              await setImg(u);
              return;
            }
          } catch (errPdf) {
            this.toast(`❌ Lỗi đọc PDF: ${errPdf?.message || errPdf}`, 'error');
            return;
          }
        }
        await setImg(await this.core.fileToDataUrl(fileOrBlob));
      };

      const setImg = async (u) => {
        imgUrl = u;
        gridPreviewUrl = '';
        viewMode = 'original';
        activeSuggestIdx = -1;
        await runGatekeeperScan(u);
        render();
      };

      const openCropRotateModal = () => {
        if (!imgUrl) return this.toast('⚠️ Hãy nạp ảnh trước khi xoay hoặc cắt khung!', 'warning');
        document.getElementById('m52-ofs-crop-modal')?.remove();
        const modal = document.createElement('div');
        modal.id = 'm52-ofs-crop-modal';
        modal.setAttribute('role', 'dialog');
        modal.setAttribute('aria-modal', 'true');
        modal.className = 'fixed inset-0 z-[2147483646] bg-black/85 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5';
        let workingUrl = imgUrl;
        modal.innerHTML = `
          <div class="w-full max-w-2xl max-h-[92dvh] rounded-2xl border border-emerald-500/45 bg-zinc-900 text-zinc-100 shadow-2xl flex flex-col overflow-hidden">
            <div class="px-4 py-3 bg-zinc-950 border-b border-zinc-800 flex items-center justify-between gap-2 shrink-0">
              <div class="font-bold text-sm text-emerald-300">✂️ Xoay &amp; Cắt Khung Chuẩn Hóa Ảnh OCR</div>
              <button type="button" id="m52-crop-close" data-at-id="m52-ofs-crop-close" class="px-3 py-1.5 min-h-[38px] rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold cursor-pointer shrink-0">✕ Đóng</button>
            </div>
            <div class="flex-1 min-h-0 overflow-y-auto p-4 space-y-3 text-center">
              <div class="rounded-xl bg-zinc-950 border border-zinc-800 p-2 flex items-center justify-center">
                <img id="m52-crop-img" src="${workingUrl}" class="max-h-[48dvh] rounded-lg object-contain" />
              </div>
              <div class="flex flex-wrap justify-center gap-2 text-xs">
                <button type="button" id="m52-rot-left" data-at-id="m52-ofs-rot-l" class="px-3 py-2 min-h-[38px] rounded-xl bg-zinc-800 hover:bg-zinc-700 font-bold cursor-pointer">⟲ Xoay trái 90°</button>
                <button type="button" id="m52-rot-right" data-at-id="m52-ofs-rot-r" class="px-3 py-2 min-h-[38px] rounded-xl bg-zinc-800 hover:bg-zinc-700 font-bold cursor-pointer">⟳ Xoay phải 90°</button>
                <button type="button" id="m52-crop-trim10" data-at-id="m52-ofs-trim" class="px-3 py-2 min-h-[38px] rounded-xl bg-sky-700 hover:bg-sky-600 text-white font-bold cursor-pointer">✂️ Cắt gọn lề 8%</button>
                <button type="button" id="m52-crop-auto" data-at-id="m52-ofs-dewarp" class="px-3 py-2 min-h-[38px] rounded-xl bg-amber-600 hover:bg-amber-500 text-white font-bold cursor-pointer">🪄 Bẻ phẳng A4 tự động</button>
              </div>
            </div>
            <div class="px-4 py-3 bg-zinc-950 border-t border-zinc-800 flex justify-end gap-2 shrink-0">
              <button type="button" id="m52-crop-apply" data-at-id="m52-ofs-crop-apply" class="px-5 py-2 min-h-[40px] rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer">✅ Áp dụng ảnh này</button>
            </div>
          </div>
        `;
        document.body.appendChild(modal);
        const imgEl = modal.querySelector('#m52-crop-img');
        const closeModal = () => modal.remove();
        modal.querySelector('#m52-crop-close')?.addEventListener('click', closeModal);
        modal.addEventListener('click', (ev) => { if (ev.target === modal) closeModal(); });

        const applyCanvasTransform = async (fn) => {
          const im = await this.core.loadImageFromUrl(workingUrl);
          const cv = document.createElement('canvas');
          cv.width = im.naturalWidth || im.width;
          cv.height = im.naturalHeight || im.height;
          cv.getContext('2d').drawImage(im, 0, 0);
          const outCv = await fn(cv);
          workingUrl = outCv.toDataURL('image/png');
          cv.width = 1; cv.height = 1;
          if (outCv !== cv) { outCv.width = 1; outCv.height = 1; }
          if (imgEl) imgEl.src = workingUrl;
        };

        modal.querySelector('#m52-rot-right')?.addEventListener('click', () => applyCanvasTransform((cv) => {
          const r = document.createElement('canvas');
          r.width = cv.height; r.height = cv.width;
          const ctx = r.getContext('2d');
          ctx.translate(r.width / 2, r.height / 2);
          ctx.rotate(Math.PI / 2);
          ctx.drawImage(cv, -cv.width / 2, -cv.height / 2);
          return r;
        }));
        modal.querySelector('#m52-rot-left')?.addEventListener('click', () => applyCanvasTransform((cv) => {
          const r = document.createElement('canvas');
          r.width = cv.height; r.height = cv.width;
          const ctx = r.getContext('2d');
          ctx.translate(r.width / 2, r.height / 2);
          ctx.rotate(-Math.PI / 2);
          ctx.drawImage(cv, -cv.width / 2, -cv.height / 2);
          return r;
        }));
        modal.querySelector('#m52-crop-trim10')?.addEventListener('click', () => applyCanvasTransform((cv) => {
          const mx = Math.round(cv.width * 0.08);
          const my = Math.round(cv.height * 0.08);
          const r = document.createElement('canvas');
          r.width = Math.max(64, cv.width - mx * 2);
          r.height = Math.max(64, cv.height - my * 2);
          r.getContext('2d').drawImage(cv, mx, my, r.width, r.height, 0, 0, r.width, r.height);
          return r;
        }));
        modal.querySelector('#m52-crop-auto')?.addEventListener('click', () => applyCanvasTransform((cv) => {
          const forge = global.NoirHandwritingFontForge || NS.handwritingFontForge;
          if (forge?.preprocessViaDangScammer) {
            return forge.preprocessViaDangScammer(cv, { filterId: 'original', maxDim: 1920 }).canvas || cv;
          }
          return cv;
        }));
        modal.querySelector('#m52-crop-apply')?.addEventListener('click', async () => {
          closeModal();
          await setImg(workingUrl);
          this.toast('✅ Đã cập nhật ảnh xoay/cắt khung!', 'success', 2200);
        });
      };

      const openFloatingManualAi3StepModal = async () => {
        if (!imgUrl) return this.toast('⚠️ Hãy nạp ảnh trước khi mở Luồng AI Thủ Công!', 'warning');
        const gBridge = global.NoirGeminiBridge || NS.geminiBridge;
        const pipeline = global.NoirOcrPipeline || NS.ocrPipeline;
        const post = global.NoirViSpellViterbi || NS.viSpellViterbi;

        let normRes = { dataUrl: imgUrl, mimeType: 'image/jpeg', width: 0, height: 0 };
        if (pipeline?.prepareNormalizedImageForAi) {
          try {
            const im = await this.core.loadImageFromUrl(imgUrl);
            normRes = await pipeline.prepareNormalizedImageForAi(im, { maxDim: 2048 });
          } catch (_eN) {}
        }

        document.getElementById('m52-manual-ai-3step-modal')?.remove();
        const modal = document.createElement('div');
        modal.id = 'm52-manual-ai-3step-modal';
        modal.setAttribute('role', 'dialog');
        modal.setAttribute('aria-modal', 'true');
        modal.className = 'fixed inset-0 z-[2147483646] bg-black/85 backdrop-blur-sm flex items-center justify-center p-2.5 sm:p-5';
        let promptMode = isSolver ? 'solve' : 'verbatim';
        let preserveStrike = true;

        const refreshPromptBox = () => {
          const box = modal.querySelector('#m52-man-prompt');
          if (box) box.value = buildSixRulePrompt(promptMode, preserveStrike, resultText);
        };

        modal.innerHTML = `
          <div class="w-full max-w-2xl max-h-[92dvh] rounded-2xl border border-sky-500/45 bg-zinc-900 text-zinc-100 shadow-2xl flex flex-col overflow-hidden">
            <div class="px-4 py-3 bg-zinc-950 border-b border-zinc-800 flex items-center justify-between gap-2 shrink-0">
              <div class="font-bold text-sm text-sky-300">📋 AI Thủ Công 0-Token — Quy trình Nổi 3 Bước</div>
              <button type="button" id="m52-man-close" data-at-id="m52-ofs-man-close" class="px-3 py-1.5 min-h-[38px] rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold cursor-pointer shrink-0">✕ Đóng</button>
            </div>
            <div class="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 space-y-3 text-xs">
              <div class="p-3 rounded-xl border border-emerald-500/35 bg-zinc-950 space-y-2">
                <div class="font-bold text-emerald-300">Bước 1 · Chọn chế độ &amp; Tải ảnh chuẩn (&lt;=2048px WebP giữ nguyên dòng kẻ cho Vision AI)</div>
                <div class="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <button type="button" data-mode="verbatim" class="m52-man-mode px-3 py-2 rounded-xl border border-emerald-500 bg-emerald-600/30 font-bold cursor-pointer">📝 Chép nguyên văn</button>
                  <button type="button" data-mode="solve" class="m52-man-mode px-3 py-2 rounded-xl border border-zinc-700 bg-zinc-900 font-bold cursor-pointer">🧠 Giải bài từng bước</button>
                  <button type="button" data-mode="table" class="m52-man-mode px-3 py-2 rounded-xl border border-zinc-700 bg-zinc-900 font-bold cursor-pointer">📊 Bảng Markdown</button>
                </div>
                <div class="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <label class="inline-flex items-center gap-2 cursor-pointer font-bold text-zinc-200">
                    <input id="m52-man-strike" type="checkbox" checked class="accent-emerald-500" /> Giữ vết gạch xóa <code class="text-amber-300">~~chữ~~</code>
                  </label>
                  <button type="button" id="m52-man-dl-img" data-at-id="m52-ofs-man-dl" class="px-3.5 py-2 min-h-[38px] rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-bold cursor-pointer">💾 Tải Ảnh Chuẩn (${normRes.width || 'HD'}px)</button>
                </div>
              </div>
              <div class="p-3 rounded-xl border border-amber-500/35 bg-zinc-950 space-y-2">
                <div class="flex flex-wrap items-center justify-between gap-2">
                  <span class="font-bold text-amber-300">Bước 2 · Copy Siêu Lệnh 6 Quy Tắc &amp; Dán ảnh vào Gemini Web</span>
                  <div class="flex gap-1.5">
                    <button type="button" id="m52-man-copy-prompt" data-at-id="m52-ofs-man-copy" class="px-3 py-1.5 min-h-[36px] rounded-xl bg-amber-600 hover:bg-amber-500 text-white font-bold cursor-pointer">📋 Copy Siêu Lệnh</button>
                    <a href="https://gemini.google.com/app" target="_blank" rel="noopener noreferrer" data-at-id="m52-ofs-man-gemini" class="px-3 py-1.5 min-h-[36px] inline-flex items-center rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold">🌐 Mở Gemini ↗</a>
                  </div>
                </div>
                <textarea id="m52-man-prompt" rows="5" readonly class="w-full p-2.5 rounded-xl bg-zinc-900 border border-zinc-800 text-[11px] font-mono text-zinc-300"></textarea>
              </div>
              <div class="p-3 rounded-xl border border-violet-500/35 bg-zinc-950 space-y-2">
                <div class="flex items-center justify-between gap-2">
                  <span class="font-bold text-violet-300">Bước 3 · Dán kết quả AI trả về (Tự lọc rác Auto-Clean)</span>
                  <button type="button" id="m52-man-paste" data-at-id="m52-ofs-man-paste" class="px-3 py-1.5 min-h-[36px] rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-100 font-bold cursor-pointer">📋 Dán nhanh</button>
                </div>
                <textarea id="m52-man-reply" rows="5" placeholder="Dán câu trả lời từ Gemini/ChatGPT vào đây..." class="w-full p-2.5 rounded-xl bg-zinc-900 border border-zinc-700 text-xs font-mono text-zinc-100"></textarea>
              </div>
            </div>
            <div class="px-4 py-3 bg-zinc-950 border-t border-zinc-800 flex justify-end gap-2 shrink-0">
              <button type="button" id="m52-man-apply" data-at-id="m52-ofs-man-apply" class="px-5 py-2 min-h-[42px] rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer">✨ Áp dụng &amp; Auto-Clean vào khung</button>
            </div>
          </div>
        `;
        document.body.appendChild(modal);
        refreshPromptBox();

        const closeModal = () => modal.remove();
        modal.querySelector('#m52-man-close')?.addEventListener('click', closeModal);
        modal.addEventListener('click', (ev) => { if (ev.target === modal) closeModal(); });

        modal.querySelectorAll('.m52-man-mode').forEach((btn) => {
          btn.addEventListener('click', () => {
            promptMode = btn.getAttribute('data-mode') || 'verbatim';
            modal.querySelectorAll('.m52-man-mode').forEach((b) => {
              b.className = b === btn
                ? 'm52-man-mode px-3 py-2 rounded-xl border border-emerald-500 bg-emerald-600/30 font-bold cursor-pointer'
                : 'm52-man-mode px-3 py-2 rounded-xl border border-zinc-700 bg-zinc-900 font-bold cursor-pointer';
            });
            refreshPromptBox();
          });
        });

        modal.querySelector('#m52-man-strike')?.addEventListener('change', (ev) => {
          preserveStrike = Boolean(ev.target.checked);
          refreshPromptBox();
        });

        modal.querySelector('#m52-man-dl-img')?.addEventListener('click', () => {
          const u8 = this.core.dataUrlToUint8(normRes.dataUrl);
          const ext = /webp/i.test(normRes.mimeType) ? 'webp' : 'jpg';
          this.downloadBlob(new Blob([u8], { type: normRes.mimeType }), `AnhChuan_DangScammer.${ext}`);
        });

        modal.querySelector('#m52-man-copy-prompt')?.addEventListener('click', async () => {
          const val = modal.querySelector('#m52-man-prompt')?.value || '';
          await global.navigator?.clipboard?.writeText?.(val);
          this.toast('✅ Đã chép Siêu Lệnh 6 Quy Tắc!', 'success', 2200);
        });

        modal.querySelector('#m52-man-paste')?.addEventListener('click', async () => {
          try {
            const clip = await global.navigator?.clipboard?.readText?.();
            const rep = modal.querySelector('#m52-man-reply');
            if (rep && clip) rep.value = clip;
          } catch (_eC) {
            this.toast('⚠️ Trình duyệt chặn đọc Clipboard tự động, hãy Ctrl+V vào ô.', 'warning', 2400);
          }
        });

        modal.querySelector('#m52-man-apply')?.addEventListener('click', () => {
          const raw = String(modal.querySelector('#m52-man-reply')?.value || '').trim();
          if (!raw) return this.toast('⚠️ Hãy dán nội dung từ Gemini trước!', 'warning');
          const cleaned = post?.cleanAiOcrReply ? post.cleanAiOcrReply(raw, { convertBasicLatex: true }) : { text: raw, uncertainWords: [] };
          const parsed = gBridge?.parseStructuredOcrIcrReply?.(cleaned.text || raw, 'ocr');
          resultText = String(parsed?.isStructuredJson ? parsed.fullText : (cleaned.text || raw)).trim();
          tokenItems = post?.processOcrText ? post.processOcrText(resultText).tokens : [];
          closeModal();
          render();
          const warnMsg = cleaned.uncertainWords?.length ? ` (Có ${cleaned.uncertainWords.length} vị trí [?] cần rà)` : '';
          this.toast(`✅ Đã áp dụng & Auto-Clean kết quả AI!${warnMsg}`, 'success', 3200);
        });
      };

      const renderTelemetryBanner = () => {
        if (!telemetry) {
          return `<div class="p-2.5 rounded-xl bg-zinc-950 border border-zinc-800 text-[11px] text-zinc-400">📡 Đang chờ nạp ảnh để ImageGatekeeper đo góc nghiêng, mờ nhòe &amp; mật độ ô ly...</div>`;
        }
        const typeLabelMap = {
          grid_handwriting: '✍️ Vở ô ly viết tay',
          handwriting: '✍️ Chữ viết tay',
          printed: '🖨️ Văn bản in sắc nét',
        };
        const warnHtml = telemetry.warnings?.length
          ? `<div class="mt-1.5 space-y-1 text-[11px] text-amber-200">${telemetry.warnings.map((w) => `<div>${escHtml(w)}</div>`).join('')}</div>`
          : '';
        return `
          <div class="p-2.5 rounded-xl bg-zinc-950 border border-emerald-500/35 text-left text-[11px] space-y-1">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <span class="font-bold text-emerald-300">🔬 Telemetry: ${typeLabelMap[telemetry.detectedType] || telemetry.detectedType} (${telemetry.elapsedMs}ms)</span>
              <span class="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-200 font-bold">Dự kiến Offline: ~${telemetry.offlineExpectedAccuracy}%</span>
            </div>
            <div class="text-zinc-400">Ô ly: <b>${Math.round((telemetry.gridScore || 0) * 100)}%</b> · Nét tay: <b>${Math.round((telemetry.handwritingScore || 0) * 100)}%</b> · Độ nét (Laplacian): <b>${telemetry.blurVariance}</b></div>
            ${warnHtml}
          </div>
        `;
      };

      const renderTokenInspectionHtml = () => {
        const lowTokens = tokenItems
          .map((tk, idx) => ({ ...tk, idx }))
          .filter((tk) => tk.lowConfidence && tk.candidates?.length > 1);
        if (!lowTokens.length) return '';
        const chips = lowTokens.slice(0, 18).map((tk) => `
          <span class="relative inline-block">
            <button type="button" data-tk-idx="${tk.idx}" data-at-id="m52-ofs-low-word-${tk.idx}" class="m52-low-word-btn px-2 py-0.5 rounded-lg bg-amber-500/20 border-b-2 border-amber-400 text-amber-200 text-[11px] font-bold cursor-pointer hover:bg-amber-500/35">${escHtml(tk.text)} ▾</button>
            ${activeSuggestIdx === tk.idx ? `
              <span class="absolute left-0 top-full mt-1 z-30 flex items-center gap-1 p-1.5 rounded-xl bg-zinc-950 border border-amber-400 shadow-xl whitespace-nowrap">
                ${tk.candidates.slice(0, 3).map((cand) => `<button type="button" data-tk-idx="${tk.idx}" data-cand="${escHtml(cand)}" class="m52-cand-pick px-2 py-1 rounded-lg bg-zinc-800 hover:bg-emerald-600 text-white text-[11px] font-bold cursor-pointer">${escHtml(cand)}</button>`).join('')}
              </span>
            ` : ''}
          </span>
        `).join('');
        return `
          <div class="p-2.5 rounded-xl border border-amber-500/40 bg-amber-950/20 space-y-1.5 text-left">
            <div class="text-[11px] font-bold text-amber-300">🔍 Gợi ý sửa nhanh từ nghi ngờ (Chạm từ gạch vàng để chọn 1-trong-3 phương án Viterbi):</div>
            <div id="ofs-token-review" class="flex flex-wrap gap-1.5">${chips}</div>
          </div>
        `;
      };

      const render = () => {
        const recMode = telemetry?.recommendedMode || (isSolver || isFormula ? 'gemini_api' : 'offline');
        const activeImg = (viewMode === 'clean_grid' && gridPreviewUrl) ? gridPreviewUrl : imgUrl;

        body.innerHTML = `
          <div class="max-w-6xl mx-auto space-y-4">
            <div class="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
              <div class="lg:col-span-6 rounded-2xl border border-zinc-800 bg-zinc-900 p-4 space-y-3">
                <div class="flex flex-wrap items-center justify-between gap-2">
                  <div class="text-sm font-bold text-emerald-300">${titleMap[toolId]}</div>
                  ${imgUrl ? `<button type="button" id="btn-ofs-crop-modal" data-at-id="m52-ofs-open-crop" class="px-3 py-1.5 min-h-[34px] rounded-xl bg-zinc-800 hover:bg-emerald-700 text-zinc-100 text-[11px] font-bold cursor-pointer">✂️ Xoay / Cắt khung</button>` : ''}
                </div>

                <div class="grid grid-cols-3 gap-2 text-center">
                  <button type="button" id="btn-ofs-cam" data-at-id="m52-ofs-cam" class="p-2.5 min-h-[58px] rounded-xl border border-emerald-500/45 bg-emerald-950/30 hover:bg-emerald-900/50 text-emerald-200 text-xs font-bold cursor-pointer flex flex-col items-center justify-center gap-1"><span>📷</span><span>Camera HD</span></button>
                  <label data-at-id="m52-ofs-file" class="p-2.5 min-h-[58px] rounded-xl border border-sky-500/45 bg-sky-950/30 hover:bg-sky-900/50 text-sky-200 text-xs font-bold cursor-pointer flex flex-col items-center justify-center gap-1"><span>🖼️</span><span>Chọn Ảnh / PDF</span><input id="inp-ofs-file" type="file" accept="image/*,.pdf" class="hidden" /></label>
                  <button type="button" id="btn-ofs-paste-img" data-at-id="m52-ofs-paste" class="p-2.5 min-h-[58px] rounded-xl border border-violet-500/45 bg-violet-950/30 hover:bg-violet-900/50 text-violet-200 text-xs font-bold cursor-pointer flex flex-col items-center justify-center gap-1"><span>📋</span><span>Dán Ctrl+V</span></button>
                </div>

                ${gridPreviewUrl ? `
                  <div class="flex items-center justify-center gap-1.5 text-[11px]">
                    <button type="button" id="btn-ofs-view-orig" class="px-3 py-1 rounded-lg font-bold cursor-pointer ${viewMode === 'original' ? 'bg-emerald-600 text-white' : 'bg-zinc-800 text-zinc-300'}">🖼️ Ảnh gốc</button>
                    <button type="button" id="btn-ofs-view-clean" class="px-3 py-1 rounded-lg font-bold cursor-pointer ${viewMode === 'clean_grid' ? 'bg-cyan-600 text-white' : 'bg-zinc-800 text-zinc-300'}">🧼 Soi ảnh sau lọc ô ly</button>
                  </div>
                ` : ''}

                <div class="min-h-[210px] rounded-xl bg-zinc-950 border border-zinc-800 flex items-center justify-center p-2">
                  ${activeImg ? `<img src="${activeImg}" class="max-h-[42dvh] rounded-lg object-contain" />` : '<span class="text-xs text-zinc-400">Chụp, chọn tệp Ảnh/PDF hoặc nhấn Ctrl+V để dán trực tiếp</span>'}
                </div>

                ${renderTelemetryBanner()}

                <div class="grid grid-cols-1 gap-2.5 pt-1 text-left">
                  ${!isSolver ? `
                    <div class="p-3 rounded-xl border ${recMode === 'offline' ? 'border-emerald-400 bg-emerald-950/25' : 'border-zinc-800 bg-zinc-950'} space-y-2 text-xs">
                      <div class="flex items-center justify-between gap-2">
                        <span class="font-bold text-emerald-300">⚡ Luồng 2A — Offline 0-AI (Trên máy)</span>
                        ${recMode === 'offline' ? '<span class="px-2 py-0.5 rounded-full bg-emerald-500 text-zinc-950 text-[10px] font-bold">★ GỢI Ý</span>' : ''}
                      </div>
                      <div class="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                        <select id="sel-ofs-oss-engine" class="px-2.5 py-1.5 rounded-lg bg-zinc-900 border border-zinc-700 text-zinc-100 font-bold">
                          <option value="auto">⚡ Tự động (Xóa Ô Ly + Tesseract Best + Viterbi)</option>
                          <option value="tesseract_line">📝 Từng dòng PSM-7 + Viterbi Chính tả</option>
                          <option value="trocr_onnx">🧠 TrOCR ONNX (Chữ tay tiếng Anh / WebGPU)</option>
                          <option value="local_vietocr">💻 VietOCR Local GPU (Cổng 7865)</option>
                        </select>
                        <select id="sel-ofs-oss-lang" class="px-2.5 py-1.5 rounded-lg bg-zinc-900 border border-zinc-700 text-zinc-100 font-bold">
                          <option value="vie" selected>🇻🇳 Chỉ Tiếng Việt (Chặn ảo giác Anh)</option>
                          <option value="vie+eng">🇻🇳+🇬🇧 Song ngữ Việt + Anh</option>
                          <option value="eng">🇬🇧 Chỉ Tiếng Anh</option>
                          <option value="chi_sim+eng">🇨🇳 Tiếng Trung giản thể</option>
                          <option value="jpn+eng">🇯🇵 Tiếng Nhật</option>
                          <option value="kor+eng">🇰🇷 Tiếng Hàn</option>
                        </select>
                      </div>
                      <div class="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                        <label class="inline-flex items-center gap-1.5 cursor-pointer text-zinc-300">
                          <input id="chk-ofs-erase-grid" type="checkbox" ${eraseGridOpt ? 'checked' : ''} class="accent-emerald-500" /> Xóa ô ly bảo vệ giao điểm &amp; lề đỏ
                        </label>
                        <button type="button" id="btn-ofs-clear-cache" class="text-zinc-400 hover:text-rose-300 underline cursor-pointer">🧹 Xóa bộ đệm ONNX</button>
                      </div>
                      ${ocrProgress.pct > 0 ? `<div class="text-[11px] text-cyan-300 font-bold">⏳ ${ocrProgress.pct}% — ${escHtml(ocrProgress.msg)}</div>` : ''}
                      <button type="button" id="btn-ofs-code-ocr" data-at-id="m52-ofs-run-offline" class="w-full py-2.5 min-h-[42px] rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold cursor-pointer">🚀 Đọc chữ Offline ngay (0 Token · 0 AI)</button>
                    </div>
                  ` : ''}

                  <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <button type="button" id="btn-ofs-ai-fast" data-at-id="m52-ofs-ai-fast" class="p-3 min-h-[54px] rounded-xl border ${recMode === 'gemini_api' ? 'border-amber-400' : 'border-violet-500/45'} bg-gradient-to-r from-violet-600 to-amber-600 hover:from-violet-500 hover:to-amber-500 text-white text-xs font-bold cursor-pointer text-left space-y-0.5">
                      <div class="flex items-center justify-between gap-1">
                        <span>⚡ 2B · AI Siêu Tốc (API)</span>
                        ${recMode === 'gemini_api' ? '<span class="px-1.5 py-0.5 rounded bg-black/40 text-amber-200 text-[10px]">★ GỢI Ý</span>' : ''}
                      </div>
                      <div class="text-[10px] font-normal text-white/90">${isSolver ? 'Giải đề LaTeX' : 'Nén WebP 2048px → Gemini Vision'}</div>
                    </button>

                    <button type="button" id="btn-ofs-ai-manual" data-at-id="m52-ofs-ai-manual" class="p-3 min-h-[54px] rounded-xl border ${recMode === 'manual_0token' ? 'border-sky-400' : 'border-sky-500/45'} bg-sky-950/45 hover:bg-sky-900/60 text-sky-100 text-xs font-bold cursor-pointer text-left space-y-0.5">
                      <div class="flex items-center justify-between gap-1">
                        <span>📋 2C · AI Thủ Công (0 Token)</span>
                        ${recMode === 'manual_0token' ? '<span class="px-1.5 py-0.5 rounded bg-sky-500 text-zinc-950 text-[10px]">★ GỢI Ý</span>' : ''}
                      </div>
                      <div class="text-[10px] font-normal text-sky-200/85">Mở Hộp Thoại Nổi 3 Bước + Auto-Clean</div>
                    </button>
                  </div>
                </div>
              </div>

              <div class="lg:col-span-6 rounded-2xl border border-zinc-800 bg-zinc-900 p-4 space-y-3">
                <div class="flex flex-wrap items-center justify-between gap-2">
                  <span class="text-xs font-bold text-amber-300">📝 Kết quả trích xuất / Kiểm chứng Viterbi</span>
                  <div class="flex flex-wrap gap-1.5">
                    <button type="button" id="btn-ofs-copy" data-at-id="m52-ofs-copy" class="px-2.5 py-1.5 min-h-[34px] rounded-lg bg-zinc-800 hover:bg-emerald-600 text-xs font-bold cursor-pointer">📋 Chép</button>
                    <button type="button" id="btn-ofs-docx" data-at-id="m52-ofs-docx" class="px-2.5 py-1.5 min-h-[34px] rounded-lg bg-zinc-800 hover:bg-sky-600 text-xs font-bold cursor-pointer">📘 Word (TNR 13)</button>
                    <button type="button" id="btn-ofs-push-handwrite" data-at-id="m52-ofs-push-m54" class="px-3 py-1.5 min-h-[34px] rounded-lg bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold cursor-pointer">✍️ Chép Tay 1-Chạm</button>
                  </div>
                </div>
                ${renderTokenInspectionHtml()}
                <textarea id="ta-ofs-result" rows="13" placeholder="Kết quả sẽ hiện tại đây..." class="w-full p-3 rounded-xl bg-zinc-950 border border-zinc-700 text-xs text-zinc-100 font-mono leading-relaxed">${escHtml(resultText)}</textarea>
                <div id="ofs-katex-preview" class="hidden p-3 rounded-xl bg-zinc-950 border border-emerald-500/40 text-sm text-emerald-100 overflow-x-auto"></div>
              </div>
            </div>
          </div>
        `;




        body.querySelector('#btn-ofs-cam')?.addEventListener('click', () => this.openLiveCameraModal((u, close) => { close(); setImg(u); }, { singleShotDirect: true, title: titleMap[toolId] }));
        body.querySelector('#inp-ofs-file')?.addEventListener('change', async (ev) => { if (ev.target.files?.[0]) await loadInputFileOrBlob(ev.target.files[0]); });
        body.querySelector('#btn-ofs-paste-img')?.addEventListener('click', async () => {
          try {
            const items = await global.navigator?.clipboard?.read?.();
            for (const item of items || []) {
              const imgType = item.types?.find((t) => t.startsWith('image/'));
              if (imgType) {
                const blob = await item.getType(imgType);
                await loadInputFileOrBlob(blob);
                return;
              }
            }
            this.toast('⚠️ Chưa thấy ảnh trong Clipboard! Hãy Copy ảnh rồi bấm Ctrl+V.', 'warning', 2600);
          } catch (_eClip) {
            this.toast('⚠️ Hãy nhấn Ctrl+V trực tiếp vào khung làm việc để dán ảnh.', 'info', 2600);
          }
        });
        body.querySelector('#btn-ofs-crop-modal')?.addEventListener('click', openCropRotateModal);
        body.querySelector('#btn-ofs-view-orig')?.addEventListener('click', () => { viewMode = 'original'; render(); });
        body.querySelector('#btn-ofs-view-clean')?.addEventListener('click', () => { viewMode = 'clean_grid'; render(); });
        body.querySelector('#chk-ofs-erase-grid')?.addEventListener('change', (ev) => { eraseGridOpt = Boolean(ev.target.checked); });
        body.querySelector('#btn-ofs-clear-cache')?.addEventListener('click', async () => {
          const dv = global.NoirUnifiedDocVault || NS.docVault;
          const res = await dv?.clearOcrAssetCache?.();
          this.toast(`🧹 Đã dọn bộ đệm mô hình OCR/ONNX (${res?.freedCaches || 0} kho Cache)!`, 'success', 2600);
        });

        body.querySelectorAll('.m52-low-word-btn').forEach((btn) => {
          btn.addEventListener('click', () => {
            const idx = Number(btn.getAttribute('data-tk-idx'));
            activeSuggestIdx = activeSuggestIdx === idx ? -1 : idx;
            render();
          });
        });
        body.querySelectorAll('.m52-cand-pick').forEach((btn) => {
          btn.addEventListener('click', () => {
            const idx = Number(btn.getAttribute('data-tk-idx'));
            const cand = btn.getAttribute('data-cand') || '';
            if (tokenItems[idx] && cand) {
              const prevWord = tokenItems[idx].text;
              tokenItems[idx].text = cand;
              tokenItems[idx].lowConfidence = false;
              resultText = resultText.replace(prevWord, cand);
            }
            activeSuggestIdx = -1;
            render();
          });
        });

        body.querySelector('#ta-ofs-result')?.addEventListener('input', (ev) => { resultText = String(ev.target.value || ''); });

        if (resultText && global.katex) {
          const m = resultText.match(/\$\$([\s\S]+?)\$\$|\$([^$\n]+)\$/);
          const pv = body.querySelector('#ofs-katex-preview');
          if (m && pv) {
            try {
              pv.innerHTML = global.katex.renderToString((m[1] || m[2] || '').trim(), { throwOnError: false, displayMode: true });
              pv.classList.remove('hidden');
            } catch (_eK) {}
          }
        }

        body.querySelector('#btn-ofs-code-ocr')?.addEventListener('click', async () => {
          if (!imgUrl) return this.toast('⚠️ Hãy chụp, chọn hoặc dán ảnh trước!', 'warning');
          const localIcr = global.NoirLocalVisionIcr || NS.localVisionIcr;
          const engineId = body.querySelector('#sel-ofs-oss-engine')?.value || 'auto';
          const lang = body.querySelector('#sel-ofs-oss-lang')?.value || 'vie';
          const gBridge = global.NoirGeminiBridge || NS.geminiBridge;
          const loader = gBridge?.showAiFullLoadingOverlay?.(
            '⚡ Đọc chữ Offline 0-AI (Lọc ô ly + Viterbi)',
            'Đang khởi chạy 4 bước xử lý hoàn toàn trên máy...'
          );
          try {
            let outRes;
            if (localIcr?.recognizeHandwritingLocally) {
              outRes = await localIcr.recognizeHandwritingLocally(imgUrl, {
                engineMode: engineId,
                lang,
                removeGrid: eraseGridOpt,
                signal: loader?.signal,
                onProgress: (p, msg) => {
                  ocrProgress = { pct: p, msg };
                  loader?.update?.(msg, p);
                },
              });
            } else {
              const Tesseract = await this.core.ensureTesseractLocal();
              const res = await Tesseract.recognize(imgUrl, lang);
              outRes = { text: String(res?.data?.text || '').trim(), tokens: [] };
            }
            if (loader?.isCancelled?.()) return;
            resultText = String(outRes?.text || '').trim();
            tokenItems = Array.isArray(outRes?.tokens) ? outRes.tokens : [];
            if (outRes?.preprocessedPreviewUrl) gridPreviewUrl = outRes.preprocessedPreviewUrl;
            if (outRes?.gatekeeper) telemetry = outRes.gatekeeper;
            ocrProgress = { pct: 100, msg: 'Hoàn tất!' };
            loader?.close?.();
            render();
            this.toast(`✅ Đã đọc xong bằng ${outRes?.engineUsed || 'Offline OCR'}!`, 'success', 3200);
          } catch (err) {
            ocrProgress = { pct: 0, msg: '' };
            if (loader?.isCancelled?.() || err?.message === 'USER_CANCELLED' || err?.name === 'AbortError') return;
            loader?.close?.();
            this.toast(`❌ Lỗi OCR: ${err?.message || err}`, 'error', 3600);
          }
        });

        body.querySelector('#btn-ofs-ai-fast')?.addEventListener('click', async () => {
          if (!imgUrl) return this.toast('⚠️ Hãy nạp ảnh trước!', 'warning');
          const gBridge = global.NoirGeminiBridge || NS.geminiBridge;
          if (!gBridge?.hasApiKey?.()) {
            gBridge?.openApiKeyQuickModal?.({ onSaved: () => body.querySelector('#btn-ofs-ai-fast')?.click() });
            return;
          }
          const pipeline = global.NoirOcrPipeline || NS.ocrPipeline;
          const post = global.NoirViSpellViterbi || NS.viSpellViterbi;
          const loader = gBridge.showAiFullLoadingOverlay?.(`⚡ ${titleMap[toolId]}`, 'Đang nén WebP <=2048px & gửi Gemini Vision...');
          try {
            let normDataUrl = imgUrl;
            if (pipeline?.prepareNormalizedImageForAi) {
              const im = await this.core.loadImageFromUrl(imgUrl);
              const nr = await pipeline.prepareNormalizedImageForAi(im, { maxDim: 2048 });
              normDataUrl = nr.dataUrl || imgUrl;
            }
            const b64 = normDataUrl.split(',')[1] || '';
            const mime = /^data:image\/(png|webp)/i.test(normDataUrl) ? `image/${RegExp.$1.toLowerCase()}` : 'image/jpeg';
            const out = await gBridge.callGeminiGenerateContent({
              parts: [{ text: buildSixRulePrompt(isSolver ? 'solve' : 'verbatim', true, resultText) }, { inlineData: { mimeType: mime, data: b64 } }],
              taskType: 'doc_multimodal',
              temperature: 0.15,
              maxOutputTokens: 8192,
              signal: loader?.signal,
            });
            if (loader?.isCancelled?.()) return;
            const parsed = gBridge.parseStructuredOcrIcrReply?.(out, 'ocr');
            const rawOut = String(parsed?.isStructuredJson ? parsed.fullText : out).trim();
            const cleaned = post?.cleanAiOcrReply ? post.cleanAiOcrReply(rawOut, { convertBasicLatex: true }) : { text: rawOut };
            resultText = String(cleaned.text || rawOut).trim();
            tokenItems = post?.processOcrText ? post.processOcrText(resultText).tokens : [];
            loader?.close?.();
            render();
            this.toast('✅ Gemini Vision API đã hoàn tất!', 'success', 3000);
          } catch (err) {
            if (loader?.isCancelled?.() || err?.name === 'AbortError') return;
            loader?.close?.();
            this.toast(`❌ Gemini API lỗi (${err?.message || err}) — Bạn có thể chuyển sang Luồng 2C (0-Token)!`, 'warning', 4000);
          }
        });

        body.querySelector('#btn-ofs-ai-manual')?.addEventListener('click', openFloatingManualAi3StepModal);

        body.querySelector('#btn-ofs-copy')?.addEventListener('click', () => {
          const txt = body.querySelector('#ta-ofs-result')?.value || '';
          global.navigator?.clipboard?.writeText?.(txt);
          this.toast('✅ Đã sao chép kết quả!', 'success', 2000);
        });
        body.querySelector('#btn-ofs-docx')?.addEventListener('click', async () => {
          const txt = body.querySelector('#ta-ofs-result')?.value || '';
          if (!txt.trim()) return this.toast('⚠️ Chưa có nội dung để tải Word.', 'warning');
          const bl = await this.core.buildDocxBlobFromText(this.activeTool?.name || 'DangScammer', txt);
          this.downloadBlob(bl, `DangScammer_${toolId}.docx`);
        });
        body.querySelector('#btn-ofs-push-handwrite')?.addEventListener('click', async () => {
          const txt = String(body.querySelector('#ta-ofs-result')?.value || resultText || '').trim();
          if (!txt) return this.toast('⚠️ Chưa có văn bản để đẩy sang ĐăngLườiChépTay!', 'warning');
          if (NS.dangLuoiChepTay?.openWithText) {
            this.close();
            await NS.dangLuoiChepTay.openWithText(txt, { fromTool: 'DangScammer OCR' });
          } else {
            this.toast('⚠️ Module ĐăngLườiChépTay chưa sẵn sàng.', 'warning');
          }
        });
      };

      const onPasteGlobal = async (ev) => {
        if (!document.body.contains(body)) {
          global.removeEventListener('paste', onPasteGlobal);
          return;
        }
        const items = ev.clipboardData?.items || [];
        for (const it of items) {
          if (it.type?.startsWith('image/')) {
            const f = it.getAsFile();
            if (f) {
              ev.preventDefault();
              await loadInputFileOrBlob(f);
              break;
            }
          }
        }
      };
      global.addEventListener('paste', onPasteGlobal);
      render();
    }

    // ------------------------------------------------------------------------
    // DỊCH ẢNH (CHỤP -> OCR CODE -> DỊCH MIỄN PHÍ KIỂU GOOGLE DỊCH + AI RIÊNG)
    // ------------------------------------------------------------------------
    renderTranslateImageWorkspace(body) {
      let imgUrl = '';
      let srcText = '';
      let dstText = '';
      let targetLang = 'vi';

      const render = () => {
        body.innerHTML = `
          <div class="max-w-5xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
            <div class="lg:col-span-5 rounded-2xl border border-zinc-800 bg-zinc-900 p-4 space-y-3 text-center">
              <div class="text-sm font-bold text-sky-300">🌐 Dịch Ảnh Tức Thì (0-Token Kiểu Google Dịch)</div>
              <div class="min-h-[220px] rounded-xl bg-zinc-950 border border-zinc-800 flex items-center justify-center p-2">
                ${imgUrl ? `<img src="${imgUrl}" class="max-h-[40dvh] rounded-lg object-contain" />` : '<span class="text-xs text-zinc-400">Chụp biển báo, trang sách, thực đơn ngoại ngữ hoặc chọn ảnh</span>'}
              </div>
              <div class="flex flex-wrap justify-center gap-2">
                <button type="button" id="btn-tr-cam" class="px-3.5 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold cursor-pointer">📷 Chụp ảnh</button>
                <label class="px-3.5 py-2 rounded-xl bg-sky-600 text-white text-xs font-bold cursor-pointer">🖼️ Chọn ảnh<input id="inp-tr-file" type="file" accept="image/*" class="hidden" /></label>
              </div>
              <label class="block text-left text-xs space-y-1">
                <span class="font-bold text-zinc-300">Dịch sang ngôn ngữ:</span>
                <select id="sel-tr-lang" class="w-full px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-700 text-zinc-100">
                  <option value="vi" ${targetLang === 'vi' ? 'selected' : ''}>🇻🇳 Tiếng Việt</option>
                  <option value="en" ${targetLang === 'en' ? 'selected' : ''}>🇺🇸 Tiếng Anh (English)</option>
                  <option value="zh-CN" ${targetLang === 'zh-CN' ? 'selected' : ''}>🇨🇳 Tiếng Trung Giản Thể</option>
                  <option value="zh-TW" ${targetLang === 'zh-TW' ? 'selected' : ''}>🇹🇼 Tiếng Trung Phồn Thể</option>
                  <option value="ja" ${targetLang === 'ja' ? 'selected' : ''}>🇯🇵 Tiếng Nhật (日本語)</option>
                  <option value="ko" ${targetLang === 'ko' ? 'selected' : ''}>🇰🇷 Tiếng Hàn (한국어)</option>
                  <option value="fr" ${targetLang === 'fr' ? 'selected' : ''}>🇫🇷 Tiếng Pháp</option>
                </select>
              </label>
              <div class="space-y-2 pt-1">
                <button type="button" id="btn-tr-run-code" class="w-full py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold cursor-pointer">🚀 Quét chữ &amp; Dịch ngay (100% JS · 0-API-Key)</button>
                <button type="button" id="btn-tr-ai-fast" class="w-full py-2 rounded-xl bg-gradient-to-r from-violet-600 to-amber-600 text-white text-xs font-bold cursor-pointer">⚡ AI Siêu Tốc · Dịch chuẩn ngữ cảnh (Gemini API)</button>
                <button type="button" id="btn-tr-ai-manual" class="w-full py-2 rounded-xl border border-sky-500/55 bg-sky-950/40 text-sky-100 text-xs font-bold cursor-pointer">📋 AI Thủ Công (0-Token · Copy Prompt + Gửi ảnh)</button>
              </div>
            </div>
            <div class="lg:col-span-7 rounded-2xl border border-zinc-800 bg-zinc-900 p-4 space-y-3 text-xs">
              <div class="space-y-1">
                <label class="font-bold text-zinc-300">Văn bản gốc (có thể tự gõ hoặc sửa sau khi quét):</label>
                <textarea id="ta-tr-src" rows="6" placeholder="Dán hoặc quét văn bản gốc tại đây..." class="w-full p-2.5 rounded-xl bg-zinc-950 border border-zinc-700 text-zinc-100">${escHtml(srcText)}</textarea>
              </div>
              <div class="flex items-center justify-between gap-2">
                <span class="font-bold text-emerald-300">✨ Bản dịch song ngữ:</span>
                <div class="flex gap-1.5">
                  <button type="button" id="btn-tr-text-only" class="px-2.5 py-1 rounded-lg bg-emerald-700 hover:bg-emerald-600 text-white font-bold cursor-pointer">🔄 Dịch lại văn bản trên</button>
                  <button type="button" id="btn-tr-copy" class="px-2.5 py-1 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-100 font-bold cursor-pointer">📋 Chép bản dịch</button>
                </div>
              </div>
              <textarea id="ta-tr-dst" rows="7" placeholder="Bản dịch sẽ hiển thị ở đây..." class="w-full p-2.5 rounded-xl bg-zinc-950 border border-emerald-500/45 text-emerald-100">${escHtml(dstText)}</textarea>
            </div>
          </div>
        `;
        body.querySelector('#sel-tr-lang')?.addEventListener('change', (ev) => { targetLang = ev.target.value; });
        body.querySelector('#btn-tr-cam')?.addEventListener('click', () => this.openLiveCameraModal((u, close) => { close(); imgUrl = u; render(); }, { title: '🌐 Chụp Ảnh Cần Dịch' }));
        body.querySelector('#inp-tr-file')?.addEventListener('change', async (ev) => { if (ev.target.files?.[0]) { imgUrl = await this.core.fileToDataUrl(ev.target.files[0]); render(); } });

        const runFreeTranslate = async (txt) => {
          const r = await this.core.translateTextFree(txt, { sl: 'auto', tl: targetLang });
          dstText = r.translatedText;
          render();
          this.toast(`✅ Đã dịch xong qua ${r.engine}!`, 'success', 2600);
        };

        body.querySelector('#btn-tr-text-only')?.addEventListener('click', async () => {
          srcText = body.querySelector('#ta-tr-src')?.value || '';
          if (!srcText.trim()) return this.toast('⚠️ Hãy nhập hoặc quét văn bản gốc trước.', 'warning');
          try { await runFreeTranslate(srcText); } catch (err) { this.toast(`❌ ${err?.message || err}`, 'error', 3600); }
        });

        body.querySelector('#btn-tr-run-code')?.addEventListener('click', async () => {
          srcText = body.querySelector('#ta-tr-src')?.value || '';
          if (!imgUrl && !srcText.trim()) return this.toast('⚠️ Hãy chụp ảnh hoặc nhập văn bản gốc!', 'warning');
          try {
            if (imgUrl && !srcText.trim()) {
              this.toast('⏳ Đang quét chữ trên ảnh rồi dịch...', 'info', 3500);
              const Tesseract = await this.core.ensureTesseractLocal();
              const ocr = await Tesseract.recognize(imgUrl, 'eng+vie');
              srcText = String(ocr?.data?.text || '').trim();
            }
            await runFreeTranslate(srcText);
          } catch (err) {
            this.toast(`❌ ${err?.message || err}`, 'error', 3800);
          }
        });

        const trPrompt = () => `Hãy đọc trực tiếp toàn bộ chữ trong ảnh tôi đính kèm (đối chiếu và sửa lỗi bản quét thô nếu có) và dịch thật tự nhiên, chuẩn ngữ cảnh sang ngôn ngữ "${targetLang}". Giữ rõ từng đoạn/mục.\n${srcText ? `\n--- BẢN QUÉT THÔ ---\n${srcText}` : ''}`;

        body.querySelector('#btn-tr-ai-fast')?.addEventListener('click', async () => {
          const gBridge = global.NoirGeminiBridge || NS.geminiBridge;
          if (!gBridge?.hasApiKey?.()) { gBridge?.openApiKeyQuickModal?.(); return; }
          const loader = gBridge.showAiFullLoadingOverlay?.('⚡ Đang dịch ảnh bằng Gemini AI...', 'Đọc trực tiếp chữ trên ảnh & dịch tự nhiên');
          try {
            const parts = [{ text: trPrompt() }];
            if (imgUrl) parts.push({ inlineData: { mimeType: /^data:image\/png/i.test(imgUrl) ? 'image/png' : 'image/jpeg', data: imgUrl.split(',')[1] || '' } });
            dstText = await gBridge.callGeminiGenerateContent({ parts, taskType: 'doc_multimodal', temperature: 0.2 });
            loader?.close?.();
            render();
          } catch (err) {
            loader?.showError?.('⚠️ Lỗi Gemini API', String(err?.message || err));
          }
        });

        body.querySelector('#btn-tr-ai-manual')?.addEventListener('click', () => {
          const gBridge = global.NoirGeminiBridge || NS.geminiBridge;
          gBridge?.openManualAiAssistantModal?.({
            taskTitle: 'Dịch Ảnh — AI Thủ công (0-Token)',
            promptText: trPrompt(),
            attachFileName: imgUrl ? 'AnhCanDich.jpg' : '',
            attachFileBlob: imgUrl ? new Blob([this.core.dataUrlToUint8(imgUrl)], { type: 'image/jpeg' }) : null,
            applyBtnLabel: '✅ Nạp bản dịch vào khung',
            onApplyPasted: (raw) => { dstText = String(raw || '').trim(); render(); },
          });
        });

        body.querySelector('#btn-tr-copy')?.addEventListener('click', () => {
          global.navigator?.clipboard?.writeText?.(body.querySelector('#ta-tr-dst')?.value || '');
          this.toast('✅ Đã sao chép bản dịch!', 'success', 2000);
        });
      };
      render();
    }

    // ------------------------------------------------------------------------
    // XÓA DẤU ĐỎ/XANH · KHÔI PHỤC ẢNH · THÊM LOGO MỜ (LIVE PREVIEW)
    // ------------------------------------------------------------------------
    renderImageFilterStudioWorkspace(body, toolId) {
      let srcCv = null;
      let outCv = null;
      let stampColor = 'red';
      let stampStrength = 70;
      let contrast = 15;
      let brightness = 8;
      let wmText = 'BẢN SAO · ĐĂNGSCAMMER';
      let wmOpacity = 0.28;

      const render = () => {
        if (srcCv) {
          if (toolId === 'remove_stamp') {
            outCv = this.core.applyScannerFilter(srcCv, 'remove_stamp', { stampColor, stampStrength });
          } else if (toolId === 'photo_restore') {
            outCv = this.core.applyScannerFilter(srcCv, 'photo_restore', { brightness, contrast });
          } else {
            outCv = this.core.applyWatermarkOverlay(srcCv, { text: wmText, opacity: wmOpacity, tile: true });
          }
        }
        body.innerHTML = `
          <div class="max-w-5xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
            <div class="lg:col-span-8 rounded-2xl border border-zinc-800 bg-zinc-900 p-4 text-center space-y-3">
              <div class="text-sm font-bold text-emerald-300">${this.activeTool?.icon} ${escHtml(this.activeTool?.name)}</div>
              <div class="min-h-[280px] rounded-xl bg-zinc-950 border border-zinc-800 flex items-center justify-center p-2">
                ${outCv ? `<img src="${outCv.toDataURL('image/jpeg', 0.92)}" class="max-h-[54dvh] rounded-lg shadow-xl" />` : '<span class="text-xs text-zinc-400">Chụp hoặc chọn ảnh tài liệu để xử lý tức thì ngay trên máy</span>'}
              </div>
              <div class="flex flex-wrap justify-center gap-2">
                <button type="button" id="btn-if-cam" class="px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold cursor-pointer">📷 Chụp ảnh</button>
                <label class="px-4 py-2 rounded-xl bg-sky-600 text-white text-xs font-bold cursor-pointer">🖼️ Chọn ảnh<input id="inp-if-file" type="file" accept="image/*" class="hidden" /></label>
              </div>
            </div>
            <div class="lg:col-span-4 rounded-2xl border border-zinc-800 bg-zinc-900 p-4 space-y-3 text-xs">
              <div class="font-bold text-amber-300 border-b border-zinc-800 pb-2">⚙️ Tinh chỉnh thời gian thực</div>
              ${toolId === 'remove_stamp' ? `
                <div class="space-y-1">
                  <span class="font-bold">Màu con dấu cần xóa:</span>
                  <div class="grid grid-cols-3 gap-1.5">
                    ${[['red', '🔴 Dấu đỏ'], ['blue', '🔵 Dấu xanh'], ['both', '🔴🔵 Cả hai']].map(([v, lb]) => `
                      <button type="button" data-st-col="${v}" class="py-1.5 rounded-xl border font-bold cursor-pointer ${stampColor === v ? 'bg-rose-600/30 border-rose-400 text-rose-200' : 'bg-zinc-950 border-zinc-700 text-zinc-300'}">${lb}</button>
                    `).join('')}
                  </div>
                </div>
                <label class="block space-y-1">
                  <div class="flex justify-between"><span>Độ mạnh lọc màu dấu:</span><span class="font-bold text-emerald-300">${stampStrength}%</span></div>
                  <input id="rng-st-str" type="range" min="20" max="100" value="${stampStrength}" class="w-full accent-rose-400" />
                </label>
              ` : toolId === 'photo_restore' ? `
                <label class="block space-y-1"><div class="flex justify-between"><span>☀️ Tăng sáng:</span><span>${brightness}</span></div><input id="rng-pr-b" type="range" min="-30" max="40" value="${brightness}" class="w-full accent-emerald-400" /></label>
                <label class="block space-y-1"><div class="flex justify-between"><span>✨ Độ nét &amp; Tương phản:</span><span>${contrast}</span></div><input id="rng-pr-c" type="range" min="0" max="50" value="${contrast}" class="w-full accent-emerald-400" /></label>
              ` : `
                <label class="block space-y-1"><span>Nội dung chữ chìm:</span><input id="inp-wm-t" type="text" value="${escHtml(wmText)}" class="w-full px-3 py-1.5 rounded-xl bg-zinc-950 border border-zinc-700 text-zinc-100" /></label>
                <label class="block space-y-1"><div class="flex justify-between"><span>Độ mờ:</span><span>${Math.round(wmOpacity * 100)}%</span></div><input id="rng-wm-op" type="range" min="10" max="75" value="${Math.round(wmOpacity * 100)}" class="w-full accent-amber-400" /></label>
                <button type="button" id="btn-wm-apply" class="w-full py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-100 font-bold cursor-pointer">🔄 Cập nhật logo mờ</button>
              `}
              ${outCv ? `
                <div class="pt-2 border-t border-zinc-800 space-y-2">
                  <button type="button" id="btn-if-save-pdf" class="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold cursor-pointer">💾 Lưu Kho &amp; Xuất PDF</button>
                  <button type="button" id="btn-if-dl-jpg" class="w-full py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-100 font-bold cursor-pointer">🖼️ Tải ảnh (.JPG)</button>
                </div>
              ` : ''}
            </div>
          </div>
        `;
        const load = async (u) => { srcCv = this.core.imageToCanvas(await this.core.loadImageFromUrl(u), 1600); render(); };
        body.querySelector('#btn-if-cam')?.addEventListener('click', () => this.openLiveCameraModal((u, close) => { close(); load(u); }, { title: this.activeTool?.name }));
        body.querySelector('#inp-if-file')?.addEventListener('change', async (ev) => { if (ev.target.files?.[0]) load(await this.core.fileToDataUrl(ev.target.files[0])); });
        body.querySelectorAll('[data-st-col]').forEach((b) => b.addEventListener('click', () => { stampColor = b.getAttribute('data-st-col'); render(); }));
        body.querySelector('#rng-st-str')?.addEventListener('change', (ev) => { stampStrength = Number(ev.target.value) || 70; render(); });
        body.querySelector('#rng-pr-b')?.addEventListener('change', (ev) => { brightness = Number(ev.target.value) || 0; render(); });
        body.querySelector('#rng-pr-c')?.addEventListener('change', (ev) => { contrast = Number(ev.target.value) || 15; render(); });
        body.querySelector('#btn-wm-apply')?.addEventListener('click', () => {
          wmText = body.querySelector('#inp-wm-t')?.value || '';
          wmOpacity = (Number(body.querySelector('#rng-wm-op')?.value) || 28) / 100;
          render();
        });
        body.querySelector('#btn-if-dl-jpg')?.addEventListener('click', () => outCv?.toBlob((bl) => bl && this.downloadBlob(bl, `DangScammer_${toolId}.jpg`), 'image/jpeg', 0.92));
        body.querySelector('#btn-if-save-pdf')?.addEventListener('click', async () => {
          if (!outCv) return;
          const u = outCv.toDataURL('image/jpeg', 0.92);
          await this.core.vault.saveDocument({
            name: `${this.activeTool?.name} ${this.core.formatDateShort(Date.now())}`,
            pages: [{ id: `if_${Date.now()}`, origDataUrl: u, processedDataUrl: u, thumbUrl: this.core.canvasToThumbDataUrl(outCv) }],
            sourceType: toolId,
          });
          await this.refreshVault();
          this.downloadBlob(await this.core.buildPdfBlobFromPageDataUrls([u]), `DangScammer_${toolId}.pdf`);
          this.toast('✅ Đã lưu vào Kho & xuất PDF!', 'success', 2800);
        });
      };
      render();
    }

    // ------------------------------------------------------------------------
    // XÓA THÔNG MINH (SMART ERASE — BÚT TÔ HÒA TIỆP MÀU NỀN GIẤY + UNDO)
    // ------------------------------------------------------------------------
    renderSmartEraseWorkspace(body) {
      let curCv = null;
      const history = [];
      let brushSize = 26;

      const render = () => {
        body.innerHTML = `
          <div class="max-w-4xl mx-auto space-y-3 text-center">
            <div class="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-zinc-800">
              <div class="text-sm font-bold text-emerald-300">🧽 Xóa Thông Minh — Tô ngón tay/chuột lên vết bẩn hoặc chữ thừa</div>
              <div class="flex flex-wrap items-center gap-2 text-xs">
                <button type="button" id="btn-se-cam" class="px-3 py-1.5 rounded-xl bg-emerald-600 text-white font-bold cursor-pointer">📷 Chụp</button>
                <label class="px-3 py-1.5 rounded-xl bg-sky-600 text-white font-bold cursor-pointer">🖼️ Chọn ảnh<input id="inp-se-file" type="file" accept="image/*" class="hidden" /></label>
                ${curCv ? `
                  <label class="flex items-center gap-1.5 bg-zinc-900 px-2.5 py-1 rounded-xl border border-zinc-700"><span>Cỡ bút:</span><input id="rng-se-sz" type="range" min="8" max="60" value="${brushSize}" class="w-20 accent-emerald-400" /></label>
                  <button type="button" id="btn-se-undo" class="px-3 py-1.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-100 font-bold cursor-pointer">↩️ Hoàn tác</button>
                  <button type="button" id="btn-se-save" class="px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold cursor-pointer">💾 Lưu Kho &amp; Tải</button>
                ` : ''}
              </div>
            </div>
            <div class="relative min-h-[300px] rounded-2xl bg-zinc-900 border border-zinc-800 flex items-center justify-center p-3 overflow-hidden">
              ${curCv
                ? '<canvas id="ds-se-canvas" class="max-w-full max-h-[60dvh] touch-none cursor-crosshair rounded-xl shadow-xl"></canvas>'
                : '<span class="text-xs text-zinc-400">Chọn hoặc chụp trang giấy có vết mực/chữ thừa cần xóa sạch</span>'}
            </div>
          </div>
        `;
        const load = async (u) => {
          curCv = this.core.imageToCanvas(await this.core.loadImageFromUrl(u), 1300);
          history.length = 0;
          render();
        };
        body.querySelector('#btn-se-cam')?.addEventListener('click', () => this.openLiveCameraModal((u, close) => { close(); load(u); }, { title: '🧽 Chụp Ảnh Cần Xóa Thông Minh' }));
        body.querySelector('#inp-se-file')?.addEventListener('change', async (ev) => { if (ev.target.files?.[0]) load(await this.core.fileToDataUrl(ev.target.files[0])); });
        body.querySelector('#rng-se-sz')?.addEventListener('input', (ev) => { brushSize = Number(ev.target.value) || 26; });
        body.querySelector('#btn-se-undo')?.addEventListener('click', () => {
          if (!history.length) return;
          curCv = history.pop();
          render();
        });
        body.querySelector('#btn-se-save')?.addEventListener('click', async () => {
          if (!curCv) return;
          const u = curCv.toDataURL('image/jpeg', 0.92);
          await this.core.vault.saveDocument({
            name: `Xóa thông minh ${this.core.formatDateShort(Date.now())}`,
            pages: [{ id: `se_${Date.now()}`, origDataUrl: u, processedDataUrl: u, thumbUrl: this.core.canvasToThumbDataUrl(curCv) }],
            sourceType: 'smart_erase',
          });
          await this.refreshVault();
          curCv.toBlob((bl) => bl && this.downloadBlob(bl, `DangScammer_XoaThongMinh.jpg`), 'image/jpeg', 0.92);
          this.toast('✅ Đã lưu vào Kho & tải ảnh sạch!', 'success', 2600);
        });

        const cvEl = body.querySelector('#ds-se-canvas');
        if (cvEl && curCv) {
          cvEl.width = curCv.width;
          cvEl.height = curCv.height;
          const ctx = cvEl.getContext('2d');
          ctx.drawImage(curCv, 0, 0);

          const maskCv = document.createElement('canvas');
          maskCv.width = curCv.width;
          maskCv.height = curCv.height;
          const mctx = maskCv.getContext('2d');
          let drawing = false;

          const getPt = (ev) => {
            const rect = cvEl.getBoundingClientRect();
            const cx = ev.touches ? ev.touches[0].clientX : ev.clientX;
            const cy = ev.touches ? ev.touches[0].clientY : ev.clientY;
            return { x: ((cx - rect.left) / rect.width) * cvEl.width, y: ((cy - rect.top) / rect.height) * cvEl.height };
          };
          const start = (ev) => {
            ev.preventDefault();
            drawing = true;
            mctx.clearRect(0, 0, maskCv.width, maskCv.height);
            const p = getPt(ev);
            mctx.lineCap = 'round'; mctx.lineJoin = 'round'; mctx.lineWidth = brushSize; mctx.strokeStyle = 'rgba(255,255,255,1)';
            ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.lineWidth = brushSize; ctx.strokeStyle = 'rgba(16,185,129,0.55)';
            mctx.beginPath(); mctx.moveTo(p.x, p.y);
            ctx.beginPath(); ctx.moveTo(p.x, p.y);
          };
          const move = (ev) => {
            if (!drawing) return;
            ev.preventDefault();
            const p = getPt(ev);
            mctx.lineTo(p.x, p.y); mctx.stroke();
            ctx.lineTo(p.x, p.y); ctx.stroke();
          };
          const end = () => {
            if (!drawing) return;
            drawing = false;
            const snap = document.createElement('canvas');
            snap.width = curCv.width; snap.height = curCv.height;
            snap.getContext('2d').drawImage(curCv, 0, 0);
            history.push(snap);
            if (history.length > 10) history.shift();
            curCv = this.core.applySmartEraseMask(curCv, maskCv);
            ctx.clearRect(0, 0, cvEl.width, cvEl.height);
            ctx.drawImage(curCv, 0, 0);
          };
          cvEl.addEventListener('mousedown', start);
          cvEl.addEventListener('mousemove', move);
          global.addEventListener('mouseup', end);
          cvEl.addEventListener('touchstart', start, { passive: false });
          cvEl.addEventListener('touchmove', move, { passive: false });
          cvEl.addEventListener('touchend', end);
        }
      };
      render();
    }

    // ------------------------------------------------------------------------
    // KÝ TÊN TRỰC TIẾP LÊN TÀI LIỆU
    // ------------------------------------------------------------------------
    renderSignDocumentWorkspace(body) {
      let docCv = null;
      let sigUrl = '';
      let inkColor = '#1d4ed8';
      let sigX = 0.72;
      let sigY = 0.82;
      let sigScale = 0.28;

      const buildSignedCanvas = async () => {
        if (!docCv) return null;
        const out = document.createElement('canvas');
        out.width = docCv.width;
        out.height = docCv.height;
        const ctx = out.getContext('2d');
        ctx.drawImage(docCv, 0, 0);
        if (sigUrl) {
          const simg = await this.core.loadImageFromUrl(sigUrl);
          const sw = out.width * sigScale;
          const sh = sw * (simg.height / Math.max(1, simg.width));
          ctx.drawImage(simg, out.width * sigX - sw / 2, out.height * sigY - sh / 2, sw, sh);
        }
        return out;
      };

      const render = async () => {
        const previewCv = await buildSignedCanvas();
        body.innerHTML = `
          <div class="max-w-5xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
            <div class="lg:col-span-7 rounded-2xl border border-zinc-800 bg-zinc-900 p-4 text-center space-y-3">
              <div class="text-xs font-bold text-emerald-300">✒️ Chạm lên tài liệu bên dưới để chọn vị trí đặt chữ ký</div>
              <div class="min-h-[260px] rounded-xl bg-zinc-950 border border-zinc-800 flex items-center justify-center p-2">
                ${previewCv ? `<img id="img-ds-sign-pv" src="${previewCv.toDataURL('image/jpeg', 0.9)}" class="max-h-[52dvh] rounded-lg cursor-crosshair shadow-xl" />` : '<span class="text-xs text-zinc-400">Chọn ảnh trang hợp đồng/giấy tờ cần ký tên</span>'}
              </div>
              <div class="flex flex-wrap justify-center gap-2">
                <button type="button" id="btn-sg-cam" class="px-3.5 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold cursor-pointer">📷 Chụp tài liệu</button>
                <label class="px-3.5 py-2 rounded-xl bg-sky-600 text-white text-xs font-bold cursor-pointer">🖼️ Chọn ảnh<input id="inp-sg-file" type="file" accept="image/*" class="hidden" /></label>
              </div>
            </div>
            <div class="lg:col-span-5 rounded-2xl border border-zinc-800 bg-zinc-900 p-4 space-y-3 text-xs">
              <div class="font-bold text-amber-300">✍️ Bảng Vẽ Chữ Ký Tay</div>
              <canvas id="ds-sig-pad" width="420" height="170" class="w-full rounded-xl bg-white border-2 border-zinc-600 touch-none cursor-crosshair"></canvas>
              <div class="flex items-center justify-between gap-2">
                <div class="flex items-center gap-1.5">
                  <button type="button" data-ink="#1d4ed8" class="w-6 h-6 rounded-full border-2 border-white cursor-pointer" style="background:#1d4ed8" title="Mực xanh"></button>
                  <button type="button" data-ink="#09090b" class="w-6 h-6 rounded-full border-2 border-white cursor-pointer" style="background:#09090b" title="Mực đen"></button>
                  <button type="button" data-ink="#dc2626" class="w-6 h-6 rounded-full border-2 border-white cursor-pointer" style="background:#dc2626" title="Mực đỏ"></button>
                </div>
                <div class="flex gap-1.5">
                  <button type="button" id="btn-sg-clear" class="px-2.5 py-1 rounded-lg bg-zinc-800 text-zinc-200 font-bold cursor-pointer">Xóa nét</button>
                  <button type="button" id="btn-sg-use" class="px-3 py-1 rounded-lg bg-emerald-600 text-white font-bold cursor-pointer">✅ Gắn chữ ký</button>
                </div>
              </div>
              <label class="block space-y-1">
                <div class="flex justify-between"><span>Cỡ chữ ký:</span><span>${Math.round(sigScale * 100)}%</span></div>
                <input id="rng-sg-sc" type="range" min="12" max="55" value="${Math.round(sigScale * 100)}" class="w-full accent-emerald-400" />
              </label>
              ${previewCv ? '<button type="button" id="btn-sg-save" class="w-full py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold cursor-pointer">💾 Lưu Kho &amp; Xuất PDF đã ký</button>' : ''}
            </div>
          </div>
        `;
        const pad = body.querySelector('#ds-sig-pad');
        if (pad) {
          const pctx = pad.getContext('2d');
          let dr = false;
          const pt = (ev) => {
            const r = pad.getBoundingClientRect();
            const x = ((ev.touches ? ev.touches[0].clientX : ev.clientX) - r.left) * (pad.width / r.width);
            const y = ((ev.touches ? ev.touches[0].clientY : ev.clientY) - r.top) * (pad.height / r.height);
            return { x, y };
          };
          const s = (ev) => { ev.preventDefault(); dr = true; const p = pt(ev); pctx.strokeStyle = inkColor; pctx.lineWidth = 3.5; pctx.lineCap = 'round'; pctx.beginPath(); pctx.moveTo(p.x, p.y); };
          const m = (ev) => { if (!dr) return; ev.preventDefault(); const p = pt(ev); pctx.lineTo(p.x, p.y); pctx.stroke(); };
          const e = () => { dr = false; };
          pad.addEventListener('mousedown', s); pad.addEventListener('mousemove', m); global.addEventListener('mouseup', e);
          pad.addEventListener('touchstart', s, { passive: false }); pad.addEventListener('touchmove', m, { passive: false }); pad.addEventListener('touchend', e);
          body.querySelector('#btn-sg-clear')?.addEventListener('click', () => pctx.clearRect(0, 0, pad.width, pad.height));
          body.querySelector('#btn-sg-use')?.addEventListener('click', () => { sigUrl = pad.toDataURL('image/png'); render(); });
        }
        body.querySelectorAll('[data-ink]').forEach((b) => b.addEventListener('click', () => { inkColor = b.getAttribute('data-ink'); }));
        body.querySelector('#rng-sg-sc')?.addEventListener('change', (ev) => { sigScale = (Number(ev.target.value) || 28) / 100; render(); });
        body.querySelector('#img-ds-sign-pv')?.addEventListener('click', (ev) => {
          const r = ev.target.getBoundingClientRect();
          sigX = Math.max(0.08, Math.min(0.92, (ev.clientX - r.left) / r.width));
          sigY = Math.max(0.08, Math.min(0.92, (ev.clientY - r.top) / r.height));
          render();
        });
        const load = async (u) => { docCv = this.core.imageToCanvas(await this.core.loadImageFromUrl(u), 1500); render(); };
        body.querySelector('#btn-sg-cam')?.addEventListener('click', () => this.openLiveCameraModal((u, close) => { close(); load(u); }, { title: '✒️ Chụp Trang Cần Ký' }));
        body.querySelector('#inp-sg-file')?.addEventListener('change', async (ev) => { if (ev.target.files?.[0]) load(await this.core.fileToDataUrl(ev.target.files[0])); });
        body.querySelector('#btn-sg-save')?.addEventListener('click', async () => {
          const finalCv = await buildSignedCanvas();
          if (!finalCv) return;
          const u = finalCv.toDataURL('image/jpeg', 0.92);
          await this.core.vault.saveDocument({
            name: `Đã ký tên ${this.core.formatDateShort(Date.now())}`,
            pages: [{ id: `sg_${Date.now()}`, origDataUrl: u, processedDataUrl: u, thumbUrl: this.core.canvasToThumbDataUrl(finalCv) }],
            sourceType: 'signed',
          });
          await this.refreshVault();
          this.downloadBlob(await this.core.buildPdfBlobFromPageDataUrls([u]), `DangScammer_DaKyTen.pdf`);
          this.toast('✅ Đã gắn chữ ký, lưu Kho & xuất PDF!', 'success', 2800);
        });
      };
      render();
    }

    // ------------------------------------------------------------------------
    // COUNTCAM — ĐẾM VẬT THỂ TỰ ĐỘNG + CHẠM CỘNG/TRỪ THỦ CÔNG
    // ------------------------------------------------------------------------
    renderCountCamWorkspace(body) {
      let srcCv = null;
      let markers = [];
      let sensitivity = 55;
      let mode = 'auto';

      const drawCountCanvas = (cvEl) => {
        if (!cvEl || !srcCv) return;
        cvEl.width = srcCv.width;
        cvEl.height = srcCv.height;
        const ctx = cvEl.getContext('2d');
        ctx.drawImage(srcCv, 0, 0);
        const rad = Math.max(13, Math.round(Math.min(cvEl.width, cvEl.height) * 0.022));
        markers.forEach((m, idx) => {
          const x = m.xPct * cvEl.width;
          const y = m.yPct * cvEl.height;
          ctx.beginPath();
          ctx.arc(x, y, rad, 0, Math.PI * 2);
          ctx.fillStyle = '#059669';
          ctx.fill();
          ctx.lineWidth = 2.5;
          ctx.strokeStyle = '#fef08a';
          ctx.stroke();
          ctx.fillStyle = '#ffffff';
          ctx.font = `700 ${Math.round(rad * 1.05)}px "Be Vietnam Pro", system-ui, sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(String(idx + 1), x, y + 1);
        });
      };

      const render = () => {
        body.innerHTML = `
          <div class="max-w-5xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
            <div class="lg:col-span-8 rounded-2xl border border-zinc-800 bg-zinc-900 p-4 text-center space-y-3">
              <div class="flex items-center justify-between gap-2">
                <span class="text-sm font-bold text-emerald-300">🔢 CountCam — Đếm vật thể tự động</span>
                <span class="px-3 py-1 rounded-full bg-amber-400 text-zinc-950 font-bold text-sm">Tổng: ${markers.length} vật thể</span>
              </div>
              <div class="min-h-[280px] rounded-xl bg-zinc-950 border border-zinc-800 flex items-center justify-center p-2">
                ${srcCv
                  ? '<canvas id="ds-cc-canvas" class="max-w-full max-h-[54dvh] rounded-lg cursor-pointer shadow-xl"></canvas>'
                  : '<span class="text-xs text-zinc-400">Chụp ảnh các vật thể xếp hàng (ống thép, gạch, bút, sách...) để đếm tự động</span>'}
              </div>
              <div class="text-[11px] text-zinc-400">💡 Mẹo: Chạm vào chỗ trống trên ảnh để <b>cộng thêm (+1)</b>; chạm vào chấm số đang có để <b>xóa bớt (-1)</b>!</div>
              <div class="flex flex-wrap justify-center gap-2">
                <button type="button" id="btn-cc-cam" class="px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold cursor-pointer">📷 Chụp vật thể</button>
                <label class="px-4 py-2 rounded-xl bg-sky-600 text-white text-xs font-bold cursor-pointer">🖼️ Chọn ảnh<input id="inp-cc-file" type="file" accept="image/*" class="hidden" /></label>
              </div>
            </div>
            <div class="lg:col-span-4 rounded-2xl border border-zinc-800 bg-zinc-900 p-4 space-y-3 text-xs">
              <div class="font-bold text-amber-300 border-b border-zinc-800 pb-2">⚙️ Tinh chỉnh bộ đếm</div>
              <label class="block space-y-1">
                <div class="flex justify-between"><span>Độ nhạy nhận diện:</span><span class="font-bold text-emerald-300">${sensitivity}%</span></div>
                <input id="rng-cc-sens" type="range" min="15" max="90" value="${sensitivity}" class="w-full accent-emerald-400" />
              </label>
              <label class="block space-y-1"><span>Chế độ tương phản vật thể:</span>
                <select id="sel-cc-mode" class="w-full px-2.5 py-1.5 rounded-xl bg-zinc-950 border border-zinc-700 text-zinc-100">
                  <option value="auto" ${mode === 'auto' ? 'selected' : ''}>Tự động (Tối + Sáng)</option>
                  <option value="dark" ${mode === 'dark' ? 'selected' : ''}>Vật thể tối trên nền sáng</option>
                  <option value="bright" ${mode === 'bright' ? 'selected' : ''}>Vật thể sáng trên nền tối</option>
                </select>
              </label>
              ${srcCv ? `
                <button type="button" id="btn-cc-recount" class="w-full py-2 rounded-xl bg-emerald-700 hover:bg-emerald-600 text-white font-bold cursor-pointer">🔄 Quét đếm lại tự động</button>
                <button type="button" id="btn-cc-clear" class="w-full py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-200 font-bold cursor-pointer">🧹 Xóa chấm để đếm tay</button>
                <button type="button" id="btn-cc-dl" class="w-full py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold cursor-pointer">⬇️ Tải ảnh đã đánh số (${markers.length})</button>
              ` : ''}
            </div>
          </div>
        `;
        const cvEl = body.querySelector('#ds-cc-canvas');
        if (cvEl && srcCv) {
          drawCountCanvas(cvEl);
          cvEl.addEventListener('click', (ev) => {
            const r = cvEl.getBoundingClientRect();
            const xPct = (ev.clientX - r.left) / r.width;
            const yPct = (ev.clientY - r.top) / r.height;
            const hitIdx = markers.findIndex((m) => Math.hypot(m.xPct - xPct, m.yPct - yPct) < 0.038);
            if (hitIdx >= 0) markers.splice(hitIdx, 1);
            else markers.push({ id: markers.length + 1, xPct, yPct });
            render();
          });
        }
        const runDetect = () => {
          if (!srcCv) return;
          markers = this.core.detectCountableObjects(srcCv, { sensitivity, mode });
          render();
        };
        const load = async (u) => { srcCv = this.core.imageToCanvas(await this.core.loadImageFromUrl(u), 1200); runDetect(); };
        body.querySelector('#btn-cc-cam')?.addEventListener('click', () => this.openLiveCameraModal((u, close) => { close(); load(u); }, { title: '🔢 CountCam — Chụp vật thể' }));
        body.querySelector('#inp-cc-file')?.addEventListener('change', async (ev) => { if (ev.target.files?.[0]) load(await this.core.fileToDataUrl(ev.target.files[0])); });
        body.querySelector('#rng-cc-sens')?.addEventListener('change', (ev) => { sensitivity = Number(ev.target.value) || 55; runDetect(); });
        body.querySelector('#sel-cc-mode')?.addEventListener('change', (ev) => { mode = ev.target.value; runDetect(); });
        body.querySelector('#btn-cc-recount')?.addEventListener('click', runDetect);
        body.querySelector('#btn-cc-clear')?.addEventListener('click', () => { markers = []; render(); });
        body.querySelector('#btn-cc-dl')?.addEventListener('click', () => {
          if (!cvEl) return;
          cvEl.toBlob((bl) => bl && this.downloadBlob(bl, `CountCam_${markers.length}_VatThe.png`), 'image/png');
        });
      };
      render();
    }

    // ------------------------------------------------------------------------
    // QUÉT MÃ QR & MÃ VẠCH (CAMERA PHẦN CỨNG + TẢI ẢNH QR)
    // ------------------------------------------------------------------------
    renderQrScannerWorkspace(body) {
      let decoded = null;
      let scanLoopId = null;

      const stopLoop = () => {
        if (scanLoopId) clearInterval(scanLoopId);
        scanLoopId = null;
        this.stopCameraStream();
      };

      const render = () => {
        const st3 = this.getOssCluster3Status();
        const zxReady = Boolean(st3.zxing_js?.installed || st3.zxing_js?.loaded);
        const jsqrReady = Boolean(st3.jsqr?.installed || st3.jsqr?.loaded);
        body.innerHTML = `
          <div class="max-w-2xl mx-auto space-y-4 text-center">
            <div class="space-y-1">
              <div class="text-sm sm:text-base font-bold text-emerald-300">📱 Quét Mã QR &amp; Mã Vạch Sản Phẩm</div>
              <p class="text-xs text-zinc-400">Đưa camera lại gần mã QR hoặc chọn ảnh có sẵn để giải mã ngay trên máy.</p>
            </div>
            <div class="relative rounded-2xl border border-zinc-800 bg-black overflow-hidden min-h-[260px] flex items-center justify-center">
              <video id="ds-qr-video" autoplay playsinline muted class="max-h-[45dvh] object-contain"></video>
              <div class="pointer-events-none absolute w-48 h-48 border-2 border-emerald-400 rounded-2xl shadow-[0_0_0_9999px_rgba(0,0,0,0.45)]"></div>
            </div>
            <div class="flex flex-wrap justify-center gap-2">
              <button type="button" id="btn-qr-start" class="px-4 py-2.5 min-h-[38px] rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer">📷 Bật Camera Quét QR/Barcode</button>
              <label class="px-4 py-2.5 min-h-[38px] rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold cursor-pointer inline-flex items-center">🖼️ Giải mã từ Ảnh có sẵn<input id="inp-qr-img" type="file" accept="image/*" class="hidden" /></label>
              <button type="button" id="btn-qr-stop" class="px-3.5 py-2.5 min-h-[38px] rounded-xl bg-zinc-800 hover:bg-rose-600 text-zinc-200 hover:text-white text-xs font-bold cursor-pointer">⏹ Dừng / Hủy quét</button>
            </div>
            ${decoded ? `
              <div class="p-4 rounded-2xl border-2 border-emerald-400/70 bg-emerald-950/35 text-left space-y-2">
                <div class="text-xs font-bold text-emerald-300">✅ Đã đọc mã (${escHtml(decoded.format)}):</div>
                <div class="p-2.5 rounded-xl bg-zinc-950 border border-zinc-700 text-xs font-mono text-zinc-100 break-all">${escHtml(decoded.value)}</div>
                <div class="flex flex-wrap gap-2">
                  <button type="button" id="btn-qr-copy" class="px-3.5 py-1.5 rounded-xl bg-emerald-600 text-white text-xs font-bold cursor-pointer">📋 Sao chép nội dung</button>
                  ${/^https?:\/\//i.test(decoded.value) ? `<a href="${escHtml(decoded.value)}" target="_blank" rel="noopener noreferrer" class="px-3.5 py-1.5 rounded-xl bg-sky-600 text-white text-xs font-bold">🌐 Mở liên kết ↗</a>` : ''}
                </div>
              </div>
            ` : '<div class="text-xs text-zinc-400">Hỗ trợ quét QR Code, mã vạch sách EAN-13, Code128, UPC, PDF417 &amp; DataMatrix ngay trên máy!</div>'}
          </div>
        `;

        body.querySelector('#btn-qr-upgrade-zxing')?.addEventListener('click', () => {
          this.promptCluster3Upgrade('quét nhiều loại mã vạch hàng hóa hơn', ['zxing_js', 'jsqr'], () => render());
        });
        body.querySelector('#btn-qr-stop')?.addEventListener('click', () => {
          stopLoop();
          this.toast('⏹️ Đã dừng quét camera QR/Barcode.', 'info', 2000);
        });
        body.querySelector('#btn-qr-copy')?.addEventListener('click', () => {
          global.navigator?.clipboard?.writeText?.(decoded?.value || '');
          this.toast('✅ Đã sao chép nội dung mã!', 'success', 2000);
        });
        body.querySelector('#inp-qr-img')?.addEventListener('change', async (ev) => {
          const f = ev.target.files?.[0];
          if (!f) return;
          const img = await this.core.loadImageFromUrl(await this.core.fileToDataUrl(f));
          const cv = this.core.imageToCanvas(img, 1200);
          const res = await this.core.decodeQrOrBarcodeFromCanvas(cv, { allowZxingLoad: zxReady });
          if (res) {
            decoded = res;
            stopLoop();
            render();
            this.toast(`✅ Đã giải mã ${res.format} (${res.engine})!`, 'success', 2400);
          } else {
            this.toast('⚠️ Không thấy mã QR/Barcode rõ nét trong ảnh này.', 'warning', 3000);
          }
        });
        body.querySelector('#btn-qr-start')?.addEventListener('click', async () => {
          stopLoop();
          const vid = body.querySelector('#ds-qr-video');
          if (!global.navigator?.mediaDevices?.getUserMedia || !vid) {
            return this.toast('⚠️ Không mở được Camera trực tiếp — hãy dùng nút "Giải mã từ Ảnh có sẵn".', 'warning', 3200);
          }
          try {
            const stream = await global.navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false });
            this.activeStream = stream;
            vid.srcObject = stream;
            await vid.play().catch(() => {});
            const probe = document.createElement('canvas');
            scanLoopId = setInterval(async () => {
              if (!vid.isConnected || !vid.videoWidth) return;
              probe.width = Math.min(800, vid.videoWidth);
              probe.height = Math.round(probe.width * (vid.videoHeight / vid.videoWidth));
              probe.getContext('2d').drawImage(vid, 0, 0, probe.width, probe.height);
              const hit = await this.core.decodeQrOrBarcodeFromCanvas(probe);
              if (hit) {
                decoded = hit;
                stopLoop();
                render();
                this.toast('✅ Đã quét được mã!', 'success', 2400);
              }
            }, 420);
          } catch (err) {
            this.toast(`⚠️ Chưa cấp quyền Camera (${err?.message || ''}). Hãy dùng nút giải mã ảnh!`, 'warning', 3400);
          }
        });
        try { NS.i18n?.translateElement?.(body); } catch (_e) {}
      };
      render();
    }

    // ------------------------------------------------------------------------
    // IN NHANH A4 (WIFI / AIRPRINT / ANDROID PRINT SERVICE)
    // ------------------------------------------------------------------------
    printPageDataUrls(pageUrls) {
      const list = (Array.isArray(pageUrls) ? pageUrls : []).filter(Boolean);
      if (!list.length) return this.toast('⚠️ Chưa có trang nào để in.', 'warning');
      const win = global.open('', '_blank', 'width=900,height=1000');
      if (!win) return this.toast('⚠️ Trình duyệt chặn cửa sổ in — hãy cho phép popup.', 'warning');
      win.document.write(`<!DOCTYPE html><html><head><meta charset="utf-8"><title>In Tài Liệu — ĐăngScammer</title><style>@page{margin:8mm;}body{margin:0;background:#fff;text-align:center;}img{max-width:100%;max-height:275mm;page-break-after:always;display:block;margin:0 auto 12px;}</style></head><body>${list.map((u) => `<img src="${u}" />`).join('')}<script>window.onload=function(){setTimeout(function(){window.print();},260);};<\/script></body></html>`);
      win.document.close();
    }

    renderPrintWorkspace(body) {
      body.innerHTML = `
        <div class="max-w-3xl mx-auto space-y-4">
          <div class="text-center space-y-1">
            <div class="text-4xl">🖨️</div>
            <h3 class="text-base font-bold text-zinc-100">In Tài Liệu Trực Tiếp (Máy In Wi-Fi / AirPrint / Android)</h3>
            <p class="text-xs text-zinc-400">Chọn 1 tập tin trong Kho ĐăngScammer bên dưới hoặc nạp ảnh/PDF mới để in chuẩn khổ A4.</p>
          </div>
          <label class="block rounded-2xl border border-dashed border-teal-400/50 bg-zinc-900/70 p-5 text-center cursor-pointer">
            <span class="text-xs font-bold text-teal-200">🖼️ Hoặc chọn ảnh từ máy để in ngay</span>
            <input id="inp-ds-print-file" type="file" accept="image/*" multiple class="hidden" />
          </label>
          <div class="space-y-2">
            ${this.docs.map((d) => `
              <div class="flex items-center justify-between gap-2 p-3 rounded-xl bg-zinc-900 border border-zinc-800">
                <div class="min-w-0">
                  <div class="text-xs font-bold text-zinc-100 truncate">${escHtml(d.name)}</div>
                  <div class="text-[11px] text-zinc-400">${d.pageCount || 1} trang</div>
                </div>
                <button type="button" data-ds-print-doc="${escHtml(d.id)}" class="px-3.5 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-500 text-white text-xs font-bold cursor-pointer shrink-0">🖨️ In ngay</button>
              </div>
            `).join('') || '<div class="text-center text-xs text-zinc-500 py-4">Kho tập tin hiện chưa có tài liệu.</div>'}
          </div>
        </div>
      `;
      body.querySelector('#inp-ds-print-file')?.addEventListener('change', async (ev) => {
        const urls = await Promise.all(Array.from(ev.target.files || []).map((f) => this.core.fileToDataUrl(f)));
        this.printPageDataUrls(urls);
      });
      body.querySelectorAll('[data-ds-print-doc]').forEach((b) => {
        b.addEventListener('click', async () => {
          const doc = await this.core.vault.getDocument(b.getAttribute('data-ds-print-doc'));
          if (doc) this.printPageDataUrls((doc.pages || []).map((p) => p.processedDataUrl || p.dataUrl || p.origDataUrl));
        });
      });
    }

    // ------------------------------------------------------------------------
    // CHUYỂN ĐỔI & CÔNG CỤ PDF (THÀNH WORD / EXCEL / PPT / ẢNH DÀI / GỘP / TÁCH / KHÓA)
    // Xử lý trực tiếp tập tin trong Kho HOẶC nối 1 chạm sang ĐăngLovePDF Pro!
    // ------------------------------------------------------------------------
    renderConvertAndPdfBridgeWorkspace(body, toolId, presetDoc = null) {
      const mod46ToolMap = {
        to_word: 'pdf_to_docx',
        to_excel: 'pdf_to_excel',
        to_ppt: 'pdf_pptx',
        pdf_to_img: 'pdf_to_img',
        merge_files: 'merge',
        extract_pdf: 'split',
        reorder_pages: 'organize',
        lock_pdf: 'protect',
      };
      const targetMod46Id = mod46ToolMap[toolId] || '';

      body.innerHTML = `
        <div class="max-w-4xl mx-auto space-y-4">
          <div class="rounded-2xl border border-emerald-500/40 bg-zinc-900 p-4 flex flex-wrap items-center justify-between gap-3">
            <div class="space-y-0.5 min-w-0">
              <div class="text-sm sm:text-base font-bold text-emerald-200">${this.activeTool?.icon} ${escHtml(this.activeTool?.name)}</div>
              <div class="text-xs text-zinc-400">${escHtml(this.activeTool?.desc)}</div>
            </div>
            ${targetMod46Id ? `<button type="button" id="btn-ds-open-mod46" class="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold cursor-pointer shrink-0">🚀 Mở động cơ Pro ĐăngLovePDF</button>` : ''}
          </div>

          <label class="block rounded-2xl border-2 border-dashed border-amber-400/50 bg-zinc-900/60 p-6 text-center space-y-2 cursor-pointer hover:border-amber-300 transition">
            <div class="text-3xl">📂</div>
            <div class="text-xs sm:text-sm font-bold text-amber-200">Chọn tệp PDF / Ảnh trực tiếp từ máy để xử lý ngay</div>
            <input id="inp-ds-conv-file" type="file" accept=".pdf,image/*" ${toolId === 'merge_files' ? 'multiple' : ''} class="hidden" />
          </label>

          <div id="ds-conv-status" class="hidden p-3 rounded-xl border border-sky-500/40 bg-sky-950/35 text-xs font-bold text-sky-200 text-center"></div>

          <div class="space-y-2">
            <div class="text-xs font-bold text-zinc-300">📁 Hoặc chọn nhanh tài liệu đã lưu trong Kho ĐăngScammer (${this.docs.length}):</div>
            ${this.docs.map((d) => `
              <div class="flex items-center justify-between gap-2 p-3 rounded-xl bg-zinc-900 border ${presetDoc?.id === d.id ? 'border-emerald-400' : 'border-zinc-800'}">
                <div class="flex items-center gap-2.5 min-w-0">
                  <div class="w-10 h-12 rounded-lg bg-zinc-950 overflow-hidden shrink-0 flex items-center justify-center">
                    ${d.thumbUrl ? `<img src="${d.thumbUrl}" class="w-full h-full object-cover" />` : '📄'}
                  </div>
                  <div class="min-w-0">
                    <div class="text-xs font-bold text-zinc-100 truncate">${escHtml(d.name)}</div>
                    <div class="text-[11px] text-zinc-400">${d.pageCount || 1} trang · ${escHtml(this.core.formatDateShort(d.updatedAt))}</div>
                  </div>
                </div>
                <button type="button" data-ds-run-vault="${escHtml(d.id)}" class="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer shrink-0">⚡ Chạy ngay</button>
              </div>
            `).join('') || '<div class="text-xs text-zinc-500 text-center py-4">Chưa có tệp trong Kho — hãy chọn tệp ở khung trên.</div>'}
          </div>
        </div>
      `;

      const statusEl = body.querySelector('#ds-conv-status');
      const setSt = (txt) => { if (statusEl) { statusEl.classList.remove('hidden'); statusEl.textContent = txt; } };

      const handoffToMod46 = (fileObj = null) => {
        if (!targetMod46Id || !NS.dangLovePdf?.openDangLovePdfStudio) {
          this.toast('⚠️ Không tìm thấy động cơ ĐăngLovePDF.', 'warning');
          return;
        }
        const modal = document.getElementById('modal-mod52-dangscammer-studio');
        if (modal) { modal.classList.add('hidden'); modal.style.display = 'none'; }
        NS.dangLovePdf.openDangLovePdfStudio(targetMod46Id);
        if (fileObj && typeof NS.dangLovePdf.ingestFiles === 'function') {
          setTimeout(() => NS.dangLovePdf.ingestFiles([fileObj]), 220);
        }
      };

      body.querySelector('#btn-ds-open-mod46')?.addEventListener('click', () => handoffToMod46());

      const runOnPageUrls = async (name, urls) => {
        if (!urls.length) return this.toast('⚠️ Không có trang nào để xử lý.', 'warning');
        if (toolId === 'pdf_to_long_img') {
          setSt(`⏳ Đang ghép dọc ${urls.length} trang thành 1 ảnh dài liền mạch...`);
          const cvs = await Promise.all(urls.map(async (u) => this.core.imageToCanvas(await this.core.loadImageFromUrl(u), 1400)));
          const longCv = this.core.stitchCanvasesToLongImage(cvs);
          if (longCv) {
            longCv.toBlob((bl) => {
              if (bl) this.downloadBlob(bl, `${name}_AnhDai.png`);
              setSt(`✅ Đã xuất ảnh dài liền mạch (${urls.length} trang)!`);
            }, 'image/png');
          }
          return;
        }
        if (toolId === 'to_ppt') {
          setSt(`⏳ Đang đóng gói ${urls.length} trang thành PowerPoint (.PPTX)...`);
          const pptxBlob = await this.core.buildPptxBlobFromPageDataUrls(urls, name);
          this.downloadBlob(pptxBlob, `${name}.pptx`);
          setSt(`✅ Đã tạo xong tệp ${name}.pptx (${urls.length} slide)!`);
          return;
        }
        if (toolId === 'pdf_to_img') {
          setSt(`⏳ Đang đóng gói ${urls.length} trang ảnh...`);
          if (urls.length === 1) {
            const a = document.createElement('a'); a.href = urls[0]; a.download = `${name}_Trang1.jpg`; a.click();
          } else {
            const JSZip = await this.core.ensureJsZipLocal();
            const z = new JSZip();
            urls.forEach((u, idx) => z.file(`${name}_Trang_${idx + 1}.jpg`, this.core.dataUrlToUint8(u)));
            this.downloadBlob(await z.generateAsync({ type: 'blob' }), `${name}_AnhPDF.zip`);
          }
          setSt(`✅ Đã tách xong ${urls.length} ảnh sắc nét!`);
          return;
        }
        // Chuyển thành PDF File rồi đẩy thẳng vào động cơ ĐăngLovePDF Pro (Word / Excel / Extract / Reorder / Lock / Merge)
        setSt('⏳ Đang chuẩn bị tệp PDF & chuyển sang bộ xử lý chuyên sâu...');
        const pdfBlob = await this.core.buildPdfBlobFromPageDataUrls(urls);
        const pdfFile = new File([pdfBlob], `${name}.pdf`, { type: 'application/pdf' });
        handoffToMod46(pdfFile);
      };

      body.querySelector('#inp-ds-conv-file')?.addEventListener('change', async (ev) => {
        const fl = Array.from(ev.target.files || []);
        if (!fl.length) return;
        const f0 = fl[0];
        if (toolId === 'pdf_to_long_img' || toolId === 'to_ppt' || toolId === 'pdf_to_img') {
          const urls = [];
          for (const f of fl) {
            if (/\.pdf$/i.test(f.name) || f.type === 'application/pdf') {
              setSt(`⏳ Đang đọc các trang từ "${f.name}"...`);
              const cvs = await this.core.renderPdfBytesToPageCanvases(new Uint8Array(await f.arrayBuffer()), { scale: 1.6, maxPages: 25 });
              cvs.forEach((c) => urls.push(c.toDataURL('image/jpeg', 0.9)));
            } else {
              urls.push(await this.core.fileToDataUrl(f));
            }
          }
          await runOnPageUrls(f0.name.replace(/\.[^.]+$/, ''), urls);
        } else {
          handoffToMod46(f0);
        }
      });

      body.querySelectorAll('[data-ds-run-vault]').forEach((b) => {
        b.addEventListener('click', async () => {
          const doc = await this.core.vault.getDocument(b.getAttribute('data-ds-run-vault'));
          if (!doc) return;
          const urls = (doc.pages || []).map((p) => p.processedDataUrl || p.dataUrl || p.origDataUrl).filter(Boolean);
          await runOnPageUrls(doc.name, urls);
        });
      });

      if (presetDoc) {
        setSt(`💡 Đã chọn sẵn "${presetDoc.name}" — bấm "⚡ Chạy ngay" bên cạnh tập tin để chuyển đổi!`);
      }
    }

    openQuickInGuestMode() {
      try {
        if (NS.guestMode?.enterGuestMode) {
          NS.guestMode.enterGuestMode({
            targetScreen: 'SCREEN_6_SYSTEM',
            skipDefaultTab5: true,
            customToast: '📸 Đã vào Chế Độ Khách & mở ngay ĐăngScammer (CamScanner Siêu VIP Pro)!',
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
      document.addEventListener('click', (ev) => {
        const gateBtn = ev.target?.closest?.('#btn-gate-quick-dangscammer');
        if (gateBtn) {
          ev.preventDefault();
          ev.stopPropagation();
          this.openQuickInGuestMode();
        }
      }, true);
      return this;
    }
  }

  const dangScammer = new DangScammerStudioController();
  dangScammer.TOOL_GROUPS = TOOL_GROUPS;
  dangScammer.ALL_TOOLS = ALL_TOOLS;
  dangScammer.getToolGroups = () => TOOL_GROUPS;
  NS.dangScammer = dangScammer;
  global.NoirDangScammer = dangScammer;

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', () => dangScammer.init());
    } else {
      dangScammer.init();
    }
  }
})(typeof window !== 'undefined' ? window : globalThis);
