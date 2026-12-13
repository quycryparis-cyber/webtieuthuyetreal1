/**
 * ============================================================================
 * ⏱️ BI BACKGROUND TIMER WORKER (v237 — SPEC-BNS-MOD55-BG-v230 Layer 2)
 * (modules/core/biBgTimerWorker.js)
 * ============================================================================
 * Dedicated lightweight Web Worker cung cấp bộ hẹn giờ không bị trình duyệt
 * bóp xuống >= 1000 ms khi người dùng ẩn tab / chuyển ứng dụng.
 * ============================================================================
 */
'use strict';

const _timeouts = new Map();
const _intervals = new Map();

self.onmessage = function onBiBgTimerMessage(evt) {
  const msg = evt && evt.data;
  if (!msg || typeof msg !== 'object') return;
  const cmd = msg.cmd;
  const id = msg.id;

  if (cmd === 'setTimeout') {
    const delay = Math.max(0, Number(msg.delayMs) || 0);
    const handle = setTimeout(() => {
      _timeouts.delete(id);
      self.postMessage({ type: 'fire', id });
    }, delay);
    _timeouts.set(id, handle);
    return;
  }

  if (cmd === 'clearTimeout') {
    const handle = _timeouts.get(id);
    if (handle !== undefined) {
      clearTimeout(handle);
      _timeouts.delete(id);
    }
    return;
  }

  if (cmd === 'setInterval') {
    const interval = Math.max(10, Number(msg.intervalMs) || 50);
    const handle = setInterval(() => {
      self.postMessage({ type: 'tick', id });
    }, interval);
    _intervals.set(id, handle);
    return;
  }

  if (cmd === 'clearInterval') {
    const handle = _intervals.get(id);
    if (handle !== undefined) {
      clearInterval(handle);
      _intervals.delete(id);
    }
    return;
  }

  if (cmd === 'clearAll') {
    for (const h of _timeouts.values()) clearTimeout(h);
    for (const h of _intervals.values()) clearInterval(h);
    _timeouts.clear();
    _intervals.clear();
    self.postMessage({ type: 'cleared' });
  }
};
