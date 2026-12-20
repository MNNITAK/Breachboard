/**
 * Browser check for the optional AI features (Ask AI tab, AI Quick Start).
 *
 * Opt-in and NOT part of `test:e2e`: it makes about three real, billed model calls, so it needs the API
 * running with AZURE_OPENAI_* configured (backend/.env). Same harness as e2e-smoke.mjs.
 *
 *   node scripts/e2e-ai.mjs [http://localhost:3000/app]
 */
import { spawn } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const APP = process.argv[2] || 'http://localhost:3000/app';
const CHROME =
  process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
// Origin of the analysis backend (without the /api prefix), used only to probe whether it is running
const BACKEND = (process.env.BACKEND_URL || 'http://localhost:8000').replace(/\/+$/, '');
const PORT = 9337;
const profile = mkdtempSync(path.join(tmpdir(), 'insightx-e2e-'));
const chrome = spawn(CHROME, [
  '--headless=new', `--remote-debugging-port=${PORT}`, `--user-data-dir=${profile}`,
  '--window-size=1700,1000', '--no-first-run', '--no-default-browser-check', 'about:blank',
], { stdio: 'ignore' });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  -> ' + detail : ''}`);
};

let ws, nextId = 1;
const pending = new Map();
const pageErrors = [];
const send = (method, params = {}) => new Promise((resolve, reject) => {
  const id = nextId++;
  pending.set(id, { resolve, reject });
  ws.send(JSON.stringify({ id, method, params }));
});
const evaluate = async (expression) => {
  const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) throw new Error('page eval failed: ' + JSON.stringify(r.exceptionDetails.exception?.description || r.exceptionDetails.text));
  return r.result.value;
};
const waitFor = async (expression, timeout = 8000) => {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    if (await evaluate(expression)) return true;
    await sleep(100);
  }
  return false;
};
const clickAt = async (x, y) => {
  for (const type of ['mousePressed', 'mouseReleased']) {
    await send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 });
  }
  await sleep(150);
};
// expression must evaluate to an Element (or null)
const click = async (expression) => {
  const p = await evaluate(`(() => { const el = ${expression}; if (!el) return null; el.scrollIntoView({block:'center'}); const r = el.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
  if (!p) throw new Error('element not found: ' + expression);
  await clickAt(p.x, p.y);
};
const byText = (tag, text) => `[...document.querySelectorAll(${JSON.stringify(tag)})].find(e => e.textContent.includes(${JSON.stringify(text)}))`;
const nodeCount = () => evaluate(`document.querySelectorAll('.react-flow__node').length`);
const edgeCount = () => evaluate(`document.querySelectorAll('.react-flow__edge').length`);

try {
  let target;
  for (let i = 0; i < 50 && !target; i++) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${PORT}/json`)).json();
      target = list.find((t) => t.type === 'page');
    } catch { await sleep(200); }
  }
  if (!target) throw new Error(`Chrome did not start (looked for it at ${CHROME})`);
  ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((r) => (ws.onopen = r));
  ws.onmessage = (event) => {
    const msg = JSON.parse(event.data);
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) reject(new Error(msg.error.message));
      else resolve(msg.result);
    } else if (msg.method === 'Runtime.exceptionThrown') {
      pageErrors.push('exception: ' + (msg.params.exceptionDetails.exception?.description || msg.params.exceptionDetails.text));
    } else if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') {
      pageErrors.push('console.error: ' + msg.params.args.map((a) => a.value ?? a.description ?? '').join(' ').slice(0, 300));
    }
  };
  await send('Runtime.enable');
  await send('Page.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 1700, height: 1000, deviceScaleFactor: 1, mobile: false });
  await send('Page.navigate', { url: APP });
  check('page hydrates', await waitFor(`!!document.querySelector('.react-flow__pane') && !!${byText('button', 'Templates')}`, 20000));
  await waitFor(`(() => { const b = ${byText('button', 'Templates')}; return !!b && Object.keys(b).some(k => k.startsWith('__reactProps')); })()`, 20000);
  await sleep(500);
  const status = await evaluate(`fetch('${BACKEND}/api/ai/status').then(r => r.json()).catch(() => null)`);
  check('AI is enabled on the backend', !!status?.enabled, JSON.stringify({ deployment: status?.deployment }));

  // --- AI Quick Start: model drafts a diagram, backend validates it, canvas shows it
  await evaluate(`localStorage.clear()`);
  await click(byText('button', 'Quick Start'));
  check('Quick Start dialog offers AI generation', await waitFor(`/Generate an Architecture with AI/.test(document.body.innerText)`));
  await click(`document.querySelector('textarea')`);
  await send('Input.insertText', { text: 'Online pharmacy: web and mobile clients, prescriptions database, payment provider, doctor portal' });
  await sleep(200);
  await click(`[...document.querySelectorAll('button')].find(b => /Generate Architecture/.test(b.textContent))`);
  const t0 = Date.now();
  const drew = await waitFor(`document.querySelectorAll('.react-flow__node').length >= 3`, 90000);
  const genNodes = await nodeCount(), genEdges = await edgeCount();
  check('AI-generated architecture appears on the canvas', drew, `${genNodes} nodes, ${genEdges} edges in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
  const types = await evaluate(`(() => { const all = JSON.parse(localStorage.getItem('insightx_architectures') || '{}'); const a = Object.values(all)[0]; return a ? a.nodes.map(n => n.type) : []; })()`);
  check('generated nodes are saved with real component types', types.length === genNodes && !types.includes('custom'), [...new Set(types)].join(', '));

  // --- Ask AI over the generated diagram
  await click(byText('button', 'Security Analysis'));
  await waitFor(`/OWASP/.test(document.body.innerText)`, 15000);
  check('"Ask AI" tab is shown when AI is enabled', await waitFor(`!!${byText('button', 'Ask AI')}`));
  await click(byText('button', 'Ask AI'));
  await waitFor(`(() => { const el = document.querySelector('[aria-label="Question for the AI copilot"]'); return !!el && !el.disabled; })()`, 10000);
  await click(`document.querySelector('[aria-label="Question for the AI copilot"]')`);
  await evaluate(`document.querySelector('[aria-label="Question for the AI copilot"]').focus()`);
  await send('Input.insertText', { text: 'Which single finding should I fix first, and why?' });
  await sleep(200);
  check('question is typed into the copilot input', (await evaluate(`document.querySelector('[aria-label="Question for the AI copilot"]').value`)).length > 10);
  const before = await evaluate(`document.body.innerText.length`);
  await click(`[...document.querySelectorAll('button')].find(b => b.textContent.trim() === 'Ask')`);
  const t1 = Date.now();
  const answered = await waitFor(`document.body.innerText.length > ${before} + 200 && !/Thinking/i.test(document.body.innerText)`, 90000);
  const text = await evaluate(`document.body.innerText`);
  const cited = [...new Set(text.match(/OWASP-A\d\d-\d{3}|STRIDE-[A-Z]+-\d+/g) || [])];
  check('copilot answers in the panel', answered, `${((Date.now() - t1) / 1000).toFixed(1)}s, cites ${cited.slice(0, 4).join(', ')}`);
  const errorShown = await evaluate(`[...document.querySelectorAll('[role="alert"]')].map(e => e.textContent).join(' | ')`);
  check('no error or unverified-reference warning', !errorShown, errorShown.slice(0, 200));
  await send('Page.captureScreenshot', { format: 'png' }).then((s) => import('node:fs').then((fs) => fs.writeFileSync(process.env.SCREENSHOT || path.join(tmpdir(), 'insightx-ai.png'), Buffer.from(s.data, 'base64'))));

  const realErrors = pageErrors.filter((e) => !/Failed to load resource|net::ERR|Failed to fetch|favicon/.test(e));
  check('no uncaught exceptions or console errors from the app', realErrors.length === 0, realErrors.slice(0, 5).join(' | '));
} catch (error) {
  check('smoke test ran to completion', false, error.message);
} finally {
  try { ws?.close(); } catch {}
  chrome.kill();
  const failed = results.filter((r) => !r.ok);
  console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
  process.exit(failed.length ? 1 : 0);
}
