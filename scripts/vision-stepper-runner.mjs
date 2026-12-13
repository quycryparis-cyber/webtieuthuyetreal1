#!/usr/bin/env node
/**
 * ============================================================================
 * 👁️ VISION-STEPPER RUNNER FOR ACTION "LanguageGraphicBi"
 * ============================================================================
 * Điều phối Chrome thật (CDP) kết nối chế độ nội bộ `window.__AUTOTESTER__.visionStepper`:
 * - AutoTester CHỈ bấm từng nút / từng danh sách / từng pop-up rồi DỪNG HẲN.
 * - Runner chụp ảnh PNG chuẩn độ nét cao ở Desktop (1280x800) và Mobile (375x812)
 *   cùng danh sách gợi ý chữ Việt sót & tràn viền để Thị giác máy tính Antigravity
 *   đọc trực tiếp từng ảnh bằng `read_file` và tinh chỉnh hoàn hảo!
 * ============================================================================
 */
import http from 'node:http';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const APP_ROOT = path.resolve(__dirname, '..');
const MANIFEST_PATH = path.join(APP_ROOT, 'autotester', 'generated', 'visionReviewedManifest.json');

function parseArgs(argv) {
  const out = {
    lang: 'zh-CN',
    viewports: ['desktop', 'mobile'],
    outDir: path.resolve(APP_ROOT, '.vision_stepper_out'),
    onlySteps: null,
    delta: false,
    markReviewed: false,
  };
  for (let i = 2; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--lang' && argv[i + 1]) out.lang = argv[++i];
    else if (a === '--viewports' && argv[i + 1]) out.viewports = argv[++i].split(',').map((s) => s.trim()).filter(Boolean);
    else if (a === '--out' && argv[i + 1]) out.outDir = path.resolve(argv[++i]);
    else if (a === '--steps' && argv[i + 1]) out.onlySteps = new Set(argv[++i].split(',').map((s) => s.trim()).filter(Boolean));
    else if (a === '--delta') out.delta = true;
    else if (a === '--mark-reviewed') out.markReviewed = true;
  }
  return out;
}

function loadReviewedManifest() {
  try {
    if (fs.existsSync(MANIFEST_PATH)) {
      const parsed = JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf-8'));
      if (parsed && typeof parsed.surfaces === 'object') return parsed;
    }
  } catch (_eM) {}
  return { version: 'v233', updatedAt: '', surfaces: {} };
}

function saveReviewedManifest(mf) {
  fs.mkdirSync(path.dirname(MANIFEST_PATH), { recursive: true });
  mf.updatedAt = new Date().toISOString();
  fs.writeFileSync(MANIFEST_PATH, JSON.stringify(mf, null, 2), 'utf-8');
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
};

function startStaticServer() {
  return new Promise((resolve) => {
    const srv = http.createServer((req, res) => {
      const cleanUrl = (req.url || '/').split('?')[0];
      const rel = cleanUrl === '/' ? 'index.html' : decodeURIComponent(cleanUrl.replace(/^\/+/, ''));
      const full = path.join(APP_ROOT, rel);
      if (!full.startsWith(APP_ROOT) || !fs.existsSync(full) || fs.statSync(full).isDirectory()) {
        res.writeHead(404);
        res.end('Not found');
        return;
      }
      const ext = path.extname(full).toLowerCase();
      res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream', 'Cache-Control': 'no-store' });
      fs.createReadStream(full).pipe(res);
    });
    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address();
      resolve({ srv, port: addr.port });
    });
  });
}

function findChromeBin() {
  const candidates = [
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  ];
  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }
  throw new Error('Không tìm thấy Chrome hoặc Edge trên máy!');
}

class CdpClient {
  constructor(wsUrl) {
    this.ws = new WebSocket(wsUrl);
    this.nextId = 1;
    this.pending = new Map();
    this.ready = new Promise((resolve, reject) => {
      this.ws.addEventListener('open', () => resolve());
      this.ws.addEventListener('error', (e) => reject(e));
    });
    this.ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(String(ev.data));
      if (msg.id && this.pending.has(msg.id)) {
        const p = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) p.reject(new Error(msg.error.message || JSON.stringify(msg.error)));
        else p.resolve(msg.result);
      }
    });
  }
  async send(method, params = {}) {
    await this.ready;
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  async evalJson(expression) {
    const res = await this.send('Runtime.evaluate', {
      expression,
      awaitPromise: true,
      returnByValue: true,
    });
    if (res?.exceptionDetails) {
      throw new Error(res.exceptionDetails.exception?.description || res.exceptionDetails.text || 'Eval error');
    }
    return res?.result?.value;
  }
  close() {
    try { this.ws.close(); } catch (_e) {}
  }
}

const VIEWPORT_SPECS = {
  desktop: { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false },
  tablet: { width: 768, height: 1024, deviceScaleFactor: 1, mobile: true },
  mobile: { width: 375, height: 812, deviceScaleFactor: 1, mobile: true },
};

const PROBE_DOM_FN = `(() => {
  const viRe = /[ăâđêôơưĂÂĐÊÔƠƯáàảãạấầẩẫậắằẳẵặéèẻẽẹếềểễệíìỉĩịóòỏõọốồổỗộớờởỡợúùủũụứừửữựýỳỷỹỵ]/;
  const jargonRe = /\\b(F0|F1|F2|240Hz|120–240Hz|ArUco|K-Means|Photometry|Red-Channel|WSOLA|LUFS|Highpass|Formant|WebGL2|OSS lưu kho|Vĩ độ|Kinh độ|Single-Stroke|Skeleton|E04|E05|E07|E09|E10)\\b/i;
  const vw = window.innerWidth;
  const vh = window.innerHeight;

  const isVisible = (el) => {
    if (!el || el.nodeType !== 1) return false;
    if (el.closest('[data-autotester-ui="true"], [data-i18n-ignore="true"], script, style, noscript')) return false;
    const st = getComputedStyle(el);
    if (st.display === 'none' || st.visibility === 'hidden' || Number(st.opacity) === 0) return false;
    const r = el.getBoundingClientRect();
    return r.width > 1 && r.height > 1 && r.bottom > 0 && r.top < vh && r.right > 0 && r.left < vw;
  };

  // Tìm container ưu tiên: hộp thoại mở trên cùng nếu có, ngược lại toàn trang
  const dialogs = Array.from(document.querySelectorAll('[role="dialog"], [aria-modal="true"]')).filter(isVisible);
  const scopeRoot = dialogs.length ? dialogs[dialogs.length - 1] : document.body;

  const viLeaks = [];
  const jargonHits = [];
  const seen = new Set();
  const walker = document.createTreeWalker(scopeRoot, NodeFilter.SHOW_TEXT);
  let node;
  while ((node = walker.nextNode())) {
    const txt = String(node.nodeValue || '').replace(/\\s+/g, ' ').trim();
    if (!txt || txt.length < 2) continue;
    const par = node.parentElement;
    if (!isVisible(par)) continue;
    if (par.closest('#mod42-header-live-clock, #mod42-header-clock-dock, #textarea-chapter-content, textarea, code, pre')) continue;
    if (viRe.test(txt) && !seen.has(txt)) {
      seen.add(txt);
      viLeaks.push(txt.slice(0, 140));
    }
    if (jargonRe.test(txt) && !seen.has('J:' + txt)) {
      seen.add('J:' + txt);
      jargonHits.push(txt.slice(0, 140));
    }
  }

  // Kiểm tra tràn viền & mất nút
  const docOverflowPx = Math.max(0, Math.round(document.documentElement.scrollWidth - vw));
  const clippedButtons = [];
  scopeRoot.querySelectorAll('button, a, label').forEach((btn) => {
    if (!isVisible(btn)) return;
    const r = btn.getBoundingClientRect();
    if (r.right > vw + 4 || r.left < -4) {
      clippedButtons.push({
        id: btn.id || btn.getAttribute('data-at-id') || '',
        text: String(btn.innerText || '').replace(/\\s+/g, ' ').trim().slice(0, 50),
        left: Math.round(r.left),
        right: Math.round(r.right),
        vw,
      });
    }
  });

  // Kiểm tra nút Đóng của hộp thoại
  let dialogCloseOk = true;
  if (dialogs.length) {
    const topDlg = dialogs[dialogs.length - 1];
    const closeEl = topDlg.querySelector('[id*="close"], [data-at-id*="close"], button[aria-label*="Đóng"], button[aria-label*="Close"]');
    if (closeEl) {
      const cr = closeEl.getBoundingClientRect();
      if (cr.width < 16 || cr.height < 16 || cr.right > vw + 4 || cr.top < -4) dialogCloseOk = false;
    }
  }

  // Tiêu chí 5 (v226): Tooltip Coverage Gate — 100% nút / menu / pill hiển thị phải phân giải được Tên (>=2 ký tự) & Mô tả (>=10 ký tự)
  let tooltipTotal = 0;
  let tooltipCovered = 0;
  const tooltipMissing = [];
  const tipApi = window.BiGlobalTooltip;
  scopeRoot.querySelectorAll('button, [role="button"], [role="menuitem"], .status-pill').forEach((el) => {
    if (!isVisible(el)) return;
    if (el.getAttribute('data-bi-tip-ignore') === '1') return;
    tooltipTotal += 1;
    const info = tipApi && typeof tipApi.resolveTooltip === 'function' ? tipApi.resolveTooltip(el) : null;
    if (info && String(info.title || '').trim().length >= 2 && String(info.desc || '').trim().length >= 10) {
      tooltipCovered += 1;
    } else if (tooltipMissing.length < 15) {
      tooltipMissing.push({
        id: el.id || el.getAttribute('data-at-id') || '',
        text: String(el.innerText || '').replace(/\\s+/g, ' ').trim().slice(0, 50),
      });
    }
  });

  return {
    scope: dialogs.length ? (dialogs[dialogs.length - 1].id || 'dialog') : 'page',
    docOverflowPx,
    dialogCloseOk,
    clippedButtons: clippedButtons.slice(0, 8),
    viLeakCount: viLeaks.length,
    viLeaks: viLeaks.slice(0, 25),
    jargonCount: jargonHits.length,
    jargonHits: jargonHits.slice(0, 15),
    tooltipTotal,
    tooltipCovered,
    tooltipMissingCount: Math.max(0, tooltipTotal - tooltipCovered),
    tooltipMissing,
  };
})()`;

async function run() {
  const args = parseArgs(process.argv);
  fs.mkdirSync(args.outDir, { recursive: true });
  const { srv, port } = await startStaticServer();
  const debugPort = 9333 + Math.floor(Math.random() * 400);
  const chromeBin = findChromeBin();
  const userDataDir = path.join(args.outDir, '_chrome_profile');
  fs.mkdirSync(userDataDir, { recursive: true });

  const chrome = spawn(
    chromeBin,
    [
      '--headless=new',
      '--disable-gpu',
      '--no-sandbox',
      `--remote-debugging-port=${debugPort}`,
      `--user-data-dir=${userDataDir}`,
      '--window-size=1280,800',
      `http://127.0.0.1:${port}/index.html`,
    ],
    { stdio: 'ignore' }
  );

  let cdp = null;
  try {
    let wsUrl = null;
    for (let i = 0; i < 80; i += 1) {
      await new Promise((r) => setTimeout(r, 250));
      try {
        const resp = await fetch(`http://127.0.0.1:${debugPort}/json/list`);
        const pages = await resp.json();
        const page = pages.find((p) => p.type === 'page' && p.webSocketDebuggerUrl);
        if (page) {
          wsUrl = page.webSocketDebuggerUrl;
          break;
        }
      } catch (_eW) {}
    }
    if (!wsUrl) throw new Error('Chrome CDP không khởi động kịp.');

    cdp = new CdpClient(wsUrl);
    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');

    // Chờ ứng dụng tải hoàn tất (NoirStudio + __AUTOTESTER__)
    for (let i = 0; i < 60; i += 1) {
      const ready = await cdp.evalJson('Boolean(window.NoirStudio && window.NoirStudio.i18n && window.__AUTOTESTER__ && window.__AUTOTESTER__.visionStepper)');
      if (ready) break;
      await new Promise((r) => setTimeout(r, 300));
    }

    const reviewedManifest = loadReviewedManifest();
    let skippedUnchanged = 0;

    const report = {
      generatedAt: new Date().toISOString(),
      lang: args.lang,
      deltaMode: args.delta,
      viewports: args.viewports,
      results: [],
    };

    for (const vpName of args.viewports) {
      const vp = VIEWPORT_SPECS[vpName] || VIEWPORT_SPECS.desktop;
      await cdp.send('Emulation.setDeviceMetricsOverride', {
        width: vp.width,
        height: vp.height,
        deviceScaleFactor: vp.deviceScaleFactor,
        mobile: vp.mobile,
      });
      await new Promise((r) => setTimeout(r, 250));

      const initInfo = await cdp.evalJson(`window.__AUTOTESTER__.visionStepper.initSession(${JSON.stringify({ lang: args.lang })})`);
      const total = initInfo?.totalSteps || 0;
      console.log(`👁️ [Vision-Stepper${args.delta ? ' DELTA' : ''}] Viewport=${vpName} (${vp.width}x${vp.height}) · Lang=${args.lang} · Steps=${total}`);

      for (let s = 0; s < total; s += 1) {
        const st = await cdp.evalJson('window.__AUTOTESTER__.visionStepper.nextStep()');
        if (!st || st.done) break;
        if (args.onlySteps && !args.onlySteps.has(st.stepId)) continue;

        const domProbe = await cdp.evalJson(PROBE_DOM_FN);
        const surfaceKey = `${vpName}::${st.stepId}`;
        const sigInput = JSON.stringify({
          scope: domProbe.scope,
          openDialogs: st.openDialogs,
          tooltipTotal: domProbe.tooltipTotal,
          tooltipCovered: domProbe.tooltipCovered,
          viLeaks: domProbe.viLeaks,
          clipped: domProbe.clippedButtons,
          overflow: domProbe.docOverflowPx,
        });
        const surfaceHash = crypto.createHash('sha256').update(sigInput).digest('hex').slice(0, 16);
        const isClean = domProbe.viLeakCount === 0 && domProbe.docOverflowPx <= 2 && domProbe.clippedButtons.length === 0 && domProbe.dialogCloseOk && domProbe.jargonCount === 0 && domProbe.tooltipMissingCount === 0;

        if (args.delta && isClean && reviewedManifest.surfaces[surfaceKey] === surfaceHash) {
          skippedUnchanged += 1;
          continue;
        }

        const shotFile = `${String(s + 1).padStart(2, '0')}_${vpName}_${st.stepId}.png`;
        const shotPath = path.join(args.outDir, shotFile);
        const shot = await cdp.send('Page.captureScreenshot', { format: 'png' });
        fs.writeFileSync(shotPath, Buffer.from(shot.data, 'base64'));

        const entry = {
          viewport: vpName,
          stepIndex: st.stepIndex,
          stepId: st.stepId,
          label: st.label,
          surfaceHash,
          screenshot: shotPath,
          openDialogs: st.openDialogs,
          error: st.error,
          ...domProbe,
        };
        report.results.push(entry);
        if (args.markReviewed && isClean) {
          reviewedManifest.surfaces[surfaceKey] = surfaceHash;
        }
        const flag = !isClean ? '⚠️' : '✅';
        console.log(`  ${flag} [${vpName} #${s + 1}/${total}] ${st.stepId} | viLeaks=${entry.viLeakCount} | overflow=${entry.docOverflowPx}px | clipped=${entry.clippedButtons.length} | jargon=${entry.jargonCount}`);
      }
      await cdp.evalJson('window.__AUTOTESTER__.visionStepper.finishSession()');
    }

    if (args.markReviewed) saveReviewedManifest(reviewedManifest);
    report.skippedUnchanged = skippedUnchanged;
    const summaryPath = path.join(args.outDir, 'vision_stepper_report.json');
    fs.writeFileSync(summaryPath, JSON.stringify(report, null, 2), 'utf-8');
    console.log(`\n📄 Đã lưu báo cáo thị giác (bỏ qua ${skippedUnchanged} bề mặt cũ không đổi): ${summaryPath}`);
  } finally {
    if (cdp) cdp.close();
    try { chrome.kill(); } catch (_eK) {}
    try { srv.close(); } catch (_eS) {}
  }
}

run().catch((err) => {
  console.error('❌ Vision-Stepper Runner lỗi:', err);
  process.exit(1);
});
