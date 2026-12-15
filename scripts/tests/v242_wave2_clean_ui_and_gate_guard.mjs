#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..', '..');
const WORKSPACE_ROOT = path.resolve(ROOT, '..', '..');

const indexHtml = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const swJs = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
const mod15Js = fs.readFileSync(path.join(ROOT, 'mod15_api_key_vault_and_zero_congestion_client.js'), 'utf8');
const mod30Js = fs.readFileSync(path.join(ROOT, 'mod30_master_bootloader_and_integrity_guard.js'), 'utf8');
const mod33Js = fs.readFileSync(path.join(ROOT, 'mod33_unified_connection_guard_and_live_voice_studio.js'), 'utf8');
const noirHubJs = fs.readFileSync(path.join(ROOT, 'modules', 'ui', 'noirCardHubShell.js'), 'utf8');
const cleanUiJs = fs.readFileSync(path.join(ROOT, 'modules', 'ui', 'biCleanUiGuard.js'), 'utf8');
const bridgeJs = fs.readFileSync(path.join(ROOT, 'modules', 'danglovepdf-v2', 'geminiBridgeAndVision.js'), 'utf8');
const skillMd = fs.readFileSync(path.join(WORKSPACE_ROOT, '.agents', 'skills', 'LanguageGraphicBi', 'SKILL.md'), 'utf8');

const results = [];
function check(name, fn) {
  fn();
  results.push(name);
  console.log(`PASS: ${name}`);
}

check('1. Login gate in index.html has ONLY 1 step (real folder) and zero API key/hero/OPFS bloat', () => {
  const gateStart = indexHtml.indexOf('id="app-entry-connection-gate"');
  assert.ok(gateStart > -1, 'Missing #app-entry-connection-gate');
  const enterBtnPos = indexHtml.indexOf('id="btn-gate-enter-studio"', gateStart);
  assert.ok(enterBtnPos > gateStart, 'Login gate must keep #btn-gate-enter-studio');
  const gateBlock = indexHtml.slice(gateStart, enterBtnPos + 600);
  assert.ok(!gateBlock.includes('gate-input-gemini-api-key'), 'Login gate must NOT include Gemini API Key input');
  assert.ok(!gateBlock.includes('gate-hero-showcase-banner'), 'Login gate must NOT include hero showcase banner');
  assert.ok(!gateBlock.includes('gate-check-has-key'), 'Login gate must NOT include 3-step API key checklist');
  assert.ok(!gateBlock.includes('btn-gate-open-device-folder-modal'), 'Login gate must NOT include OPFS virtual folder modal button');
  assert.ok(gateBlock.includes('btn-gate-pick-workspace-folder'), 'Login gate must keep #btn-gate-pick-workspace-folder');
  assert.ok(gateBlock.includes('btn-gate-enter-studio'), 'Login gate must keep #btn-gate-enter-studio');
});

check('2. Mod 30 & Mod 33 unlock studio on folderSelected alone (zero Gemini API key requirement at login)', () => {
  assert.match(mod30Js, /canEnter\s*=\s*folderSelected/, 'mod30 getGateStatus must set canEnter = folderSelected');
  assert.match(mod33Js, /fullyReady\s*:\s*folderConnected/, 'mod33 must set fullyReady: folderConnected');
});

check('3. Mod 15 exposes on-demand Gemini API Key Verify modal & triggers it inside generateTextWithFallback', () => {
  assert.ok(mod15Js.includes('async ensureVerifiedApiKeyInteractive'), 'mod15 must define async ensureVerifiedApiKeyInteractive');
  assert.ok(mod15Js.includes('modal-bi-ondemand-gemini-verify'), 'mod15 must render #modal-bi-ondemand-gemini-verify');
  assert.ok(mod15Js.includes('verifyKeyWithLowestFlashLite'), 'mod15 must preserve exact Flash-Lite verify flow');
  assert.match(mod15Js, /await\s+(?:this\.)?ensureVerifiedApiKeyInteractive\s*\(/, 'generateTextWithFallback must call ensureVerifiedApiKeyInteractive');
});

check('4. BiCleanUiGuard is loaded in index.html, cached in sw.js, and strips decorative emojis while preserving close X and math', () => {
  assert.ok(indexHtml.includes('modules/ui/biCleanUiGuard.js'), 'index.html must load modules/ui/biCleanUiGuard.js');
  assert.ok(swJs.includes('./modules/ui/biCleanUiGuard.js'), 'sw.js CORE_ASSETS must cache ./modules/ui/biCleanUiGuard.js');

  const sandboxGlobal = {};
  const runner = vm.runInThisContext(`(function(window, globalThis) {\n${cleanUiJs}\nreturn window.BiCleanUiGuard;\n})`);
  const api = runner(sandboxGlobal, sandboxGlobal);
  assert.ok(api && typeof api.stripDecorativeEmoji === 'function', 'BiCleanUiGuard.stripDecorativeEmoji must be exported');

  assert.equal(api.stripDecorativeEmoji('🎯 Viết Tập Trung'), 'Viết Tập Trung');
  assert.equal(api.stripDecorativeEmoji('🎨 Dạng câu trả lời của AI'), 'Dạng câu trả lời của AI');
  assert.equal(api.stripDecorativeEmoji('✨ Dùng AI biên tập'), 'Dùng AI biên tập');
  assert.equal(api.stripDecorativeEmoji('✕ Đóng'), '✕ Đóng');
  assert.equal(api.stripDecorativeEmoji('2 × 3 = 6 → ∞'), '2 × 3 = 6 → ∞');
  assert.equal(api.stripDecorativeEmoji('Tiếng Việt · 中文 · 日本語 · 한국어'), 'Tiếng Việt · 中文 · 日本語 · 한국어');
});

check('5. Index.html & NoirCardHubShell strip visible icons & gray descriptions while keeping 1s Tooltip metadata', () => {
  assert.ok(!indexHtml.includes('🎨 Dạng câu trả lời của AI'), '#cmd-v209-code-format-wrap must not have 🎨 icon');
  assert.ok(!indexHtml.includes('<p class="mt-1 text-xs leading-relaxed text-zinc-400">Bàn viết tinh gọn'), '#modal-writing-mode-chooser must not show visible gray description');
  assert.ok(indexHtml.includes('data-bi-tip-desc="Bàn viết tinh gọn'), '#modal-writing-mode-chooser must keep description in data-bi-tip-desc');
  assert.ok(!noirHubJs.includes('${card.icon}'), 'noirCardHubShell must not render ${card.icon} in subhub/nested cards');
  assert.ok(noirHubJs.includes('data-noir-tooltip-title'), 'noirCardHubShell must preserve 1s tooltip title');
  assert.ok(noirHubJs.includes('data-noir-tooltip-desc'), 'noirCardHubShell must preserve 1s tooltip desc');
});

check('6. NotebookLM copy-only checkbox no longer breaks inline <p> sentences', () => {
  assert.ok(bridgeJs.includes('parentParagraph'), 'geminiBridgeAndVision.js must detect parentParagraph for inline CTA buttons');
  assert.ok(bridgeJs.includes("parentParagraph.insertAdjacentElement('afterend', row)"), 'geminiBridgeAndVision.js must place checkbox in a clean separate block row after <p>');
});

check('7. LanguageGraphicBi skill permanently enforces Tiêu chí 6 (0 Icons + 0 Gray Descriptions, Keep 1s Tooltips)', () => {
  assert.ok(skillMd.includes('Tiêu chí 6'), 'SKILL.md must include Tiêu chí 6');
  assert.ok(skillMd.includes('biCleanUiGuard.js'), 'SKILL.md must reference biCleanUiGuard.js');
  assert.ok(skillMd.includes('ensureVerifiedApiKeyInteractive'), 'SKILL.md must reference on-demand Gemini API verify');
});

console.log(`\nALL ${results.length}/${results.length} V242 WAVE 2 CLEAN-UI & LOGIN-GATE GUARD CHECKS PASSED`);
