#!/usr/bin/env node
/**
 * ============================================================================
 * 🌐 LOCAL i18n DEV STUDIO SERVER: scripts/local-i18n-studio/server.mjs
 * ============================================================================
 * Chạy cục bộ thuần Node.js tại `http://127.0.0.1:4199` (chỉ lắng nghe loopback).
 * Không dùng bất kỳ framework ngoài nào (Express/Fastify = 0).
 *
 * Cách chạy:
 *   node "Code/Code true/scripts/local-i18n-studio/server.mjs"
 *   node "Code/Code true/scripts/local-i18n-studio/server.mjs" --open
 * ============================================================================
 */
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawn } from 'node:child_process';
import { STUDIO_DIR, CODE_ROOT, LANG_CODES, loadAllPacks } from './packsLoader.mjs';
import { scanProject } from './scanner.mjs';
import {
  probeOllama,
  getNllbStatus,
  translateOffline,
  normalizeToTaiwanTraditional,
} from './translator.mjs';
import { writeTranslationsToPacks } from './writer.mjs';

const HOST = '127.0.0.1';
const PORT = Number(process.env.I18N_STUDIO_PORT || process.env.PORT || 4199);
const UI_HTML_PATH = path.join(STUDIO_DIR, 'ui.html');

// Quản lý tác vụ dịch đang chạy (hỗ trợ SSE tiến độ % thật + nút Hủy)
const jobs = new Map();

function sendJson(res, statusCode, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

function readJsonBody(req, maxBytes = 15 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > maxBytes) {
        reject(new Error('Request body quá lớn'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        const raw = Buffer.concat(chunks).toString('utf8');
        resolve(raw ? JSON.parse(raw) : {});
      } catch (err) {
        reject(new Error(`JSON không hợp lệ: ${err.message}`));
      }
    });
    req.on('error', reject);
  });
}

function emitJobEvent(job, eventName, data) {
  const msg = `event: ${eventName}\ndata: ${JSON.stringify(data)}\n\n`;
  for (const clientRes of job.clients) {
    try {
      clientRes.write(msg);
    } catch (_e) {
      job.clients.delete(clientRes);
    }
  }
}

function openBrowserUrl(url) {
  try {
    if (process.platform === 'win32') {
      spawn('cmd', ['/c', 'start', '', url], { detached: true, stdio: 'ignore' }).unref();
    } else if (process.platform === 'darwin') {
      spawn('open', [url], { detached: true, stdio: 'ignore' }).unref();
    } else {
      spawn('xdg-open', [url], { detached: true, stdio: 'ignore' }).unref();
    }
  } catch (_e) {
    // Ignore auto-open failure
  }
}

const server = http.createServer(async (req, res) => {
  try {
    const urlObj = new URL(req.url || '/', `http://${HOST}:${PORT}`);
    const pathname = urlObj.pathname;

    // 1. Giao diện chính
    if (req.method === 'GET' && (pathname === '/' || pathname === '/index.html')) {
      const html = fs.readFileSync(UI_HTML_PATH, 'utf8');
      res.writeHead(200, {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-store',
      });
      res.end(html);
      return;
    }

    // 2. Trạng thái môi trường & 2 lõi dịch + thống kê 5 gói ngôn ngữ
    if (req.method === 'GET' && pathname === '/api/status') {
      const [ollama, loaded] = await Promise.all([
        probeOllama(),
        Promise.resolve().then(() => loadAllPacks(CODE_ROOT)),
      ]);
      const nllb = getNllbStatus();
      sendJson(res, 200, {
        ok: true,
        codeRoot: CODE_ROOT,
        langs: LANG_CODES,
        packStats: loaded.stats,
        engines: {
          ollama,
          nllb,
        },
      });
      return;
    }

    // 3. Quét toàn bộ 54 Mod + HTML + modules/**/*
    if ((req.method === 'POST' || req.method === 'GET') && pathname === '/api/scan') {
      const report = scanProject(CODE_ROOT);
      sendJson(res, 200, { ok: true, report });
      return;
    }

    // 4. Chuẩn hóa nhanh Phồn thể Đài Loan bằng opencc-js (cn -> twp)
    if (req.method === 'POST' && pathname === '/api/normalize-tw') {
      const body = await readJsonBody(req);
      const texts = Array.isArray(body.texts) ? body.texts : [];
      const normalized = texts.map((t) => normalizeToTaiwanTraditional(String(t ?? '')));
      sendJson(res, 200, { ok: true, normalized });
      return;
    }

    // 5. Khởi chạy tác vụ dịch thô Offline (Lõi 1 Ollama hoặc Lõi 2 NLLB-200 ONNX)
    if (req.method === 'POST' && pathname === '/api/translate/start') {
      const body = await readJsonBody(req);
      const items = Array.isArray(body.items) ? body.items : [];
      const targetLangs = Array.isArray(body.targetLangs) && body.targetLangs.length > 0
        ? body.targetLangs.filter((l) => LANG_CODES.includes(l))
        : LANG_CODES;
      const engine = ['auto', 'ollama', 'nllb'].includes(body.engine) ? body.engine : 'auto';
      const ollamaModel = typeof body.ollamaModel === 'string' && body.ollamaModel.trim() ? body.ollamaModel.trim() : null;

      if (items.length === 0) {
        sendJson(res, 400, { ok: false, error: 'Chưa chọn chuỗi nào để dịch.' });
        return;
      }

      const jobId = crypto.randomUUID();
      const abortController = new AbortController();
      const job = {
        id: jobId,
        status: 'running',
        engine,
        abortController,
        clients: new Set(),
        lastProgress: { stage: 'starting', percent: 0, current: 0, total: items.length },
        result: null,
        error: null,
      };
      jobs.set(jobId, job);

      // Chạy bất đồng bộ và phát SSE
      (async () => {
        try {
          const out = await translateOffline({
            items,
            targetLangs,
            engine,
            ollamaModel,
            signal: abortController.signal,
            onProgress: (p) => {
              job.lastProgress = p;
              emitJobEvent(job, 'progress', p);
            },
          });
          job.status = 'done';
          job.result = out;
          emitJobEvent(job, 'done', { ok: true, ...out });
        } catch (err) {
          const isCancelled = err?.message === 'CANCELLED' || err?.name === 'AbortError' || abortController.signal.aborted;
          job.status = isCancelled ? 'cancelled' : 'error';
          job.error = isCancelled ? 'Đã hủy theo yêu cầu của tác giả.' : (err?.message || String(err));
          emitJobEvent(job, isCancelled ? 'cancelled' : 'error', { ok: false, error: job.error });
        } finally {
          for (const clientRes of job.clients) {
            try {
              clientRes.end();
            } catch (_e) {}
          }
          job.clients.clear();
          setTimeout(() => jobs.delete(jobId), 10 * 60 * 1000).unref();
        }
      })();

      sendJson(res, 200, { ok: true, jobId });
      return;
    }

    // 6. Stream tiến độ SSE
    if (req.method === 'GET' && pathname === '/api/translate/stream') {
      const jobId = urlObj.searchParams.get('jobId');
      const job = jobId ? jobs.get(jobId) : null;
      if (!job) {
        sendJson(res, 404, { ok: false, error: 'Không tìm thấy tác vụ dịch.' });
        return;
      }

      res.writeHead(200, {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-cache, no-transform',
        Connection: 'keep-alive',
      });

      if (job.status === 'done') {
        res.write(`event: done\ndata: ${JSON.stringify({ ok: true, ...job.result })}\n\n`);
        res.end();
        return;
      }
      if (job.status === 'cancelled') {
        res.write(`event: cancelled\ndata: ${JSON.stringify({ ok: false, error: job.error })}\n\n`);
        res.end();
        return;
      }
      if (job.status === 'error') {
        res.write(`event: error\ndata: ${JSON.stringify({ ok: false, error: job.error })}\n\n`);
        res.end();
        return;
      }

      job.clients.add(res);
      res.write(`event: progress\ndata: ${JSON.stringify(job.lastProgress)}\n\n`);
      req.on('close', () => {
        job.clients.delete(res);
      });
      return;
    }

    // 7. Hủy tác vụ dịch
    if (req.method === 'POST' && pathname === '/api/translate/cancel') {
      const body = await readJsonBody(req);
      const job = body.jobId ? jobs.get(body.jobId) : null;
      if (job && job.status === 'running') {
        job.abortController.abort();
        sendJson(res, 200, { ok: true, cancelled: true });
        return;
      }
      sendJson(res, 200, { ok: true, cancelled: false });
      return;
    }

    // 8. Ghi thẳng vào 5 tệp i18n_lang_*.js + tự sao lưu + chạy node --check
    if (req.method === 'POST' && pathname === '/api/save') {
      const body = await readJsonBody(req);
      const rows = Array.isArray(body.rows) ? body.rows : [];
      if (rows.length === 0) {
        sendJson(res, 400, { ok: false, error: 'Không có dòng nào cần ghi.' });
        return;
      }
      const result = writeTranslationsToPacks(rows, CODE_ROOT);
      sendJson(res, 200, { ok: true, result });
      return;
    }

    sendJson(res, 404, { ok: false, error: `Endpoint không tồn tại: ${pathname}` });
  } catch (err) {
    sendJson(res, 500, { ok: false, error: err?.message || String(err) });
  }
});

server.listen(PORT, HOST, () => {
  const url = `http://${HOST}:${PORT}`;
  console.log('\n======================================================================');
  console.log('🌐 LOCAL i18n DEV STUDIO — CÔNG CỤ DỊCH CỤC BỘ (0 KB VÀO APP CHÍNH)');
  console.log('======================================================================');
  console.log(`  ▶ Địa chỉ Web Studio : ${url}`);
  console.log(`  ▶ Thư mục dự án      : ${CODE_ROOT}`);
  console.log('  ▶ Lõi 1 (Ưu tiên)    : Ollama Local LLM (qwen2.5:7b / 3b / gemma3)');
  console.log('  ▶ Lõi 2 (Thuần Node) : @huggingface/transformers (NLLB-200 ONNX)');
  console.log('  ▶ Hậu xử lý Đài Loan : opencc-js (cn -> twp)');
  console.log('  ▶ Nhấn Ctrl+C trong cửa sổ này để tắt máy chủ cục bộ.');
  console.log('======================================================================\n');

  if (process.argv.includes('--open')) {
    openBrowserUrl(url);
  }
});
