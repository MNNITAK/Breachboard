/**
 * Browser smoke test for the Architecture Builder.
 *
 * Drives headless Chrome over the DevTools protocol using only Node built-ins
 * (Node 22+ for the global WebSocket), so it adds no dependencies.
 *
 *   npm run dev -- -p 3000          # in one terminal
 *   npm run test:e2e                # in another (optionally: npm run test:e2e -- http://localhost:3000/app)
 *
 * Use the same host name the dev server prints (localhost): Next.js blocks dev
 * resources requested from another origin such as 127.0.0.1.
 * Set CHROME_PATH if Chrome is not in the default macOS location.
 *
 * The checks adapt to whether the analysis backend answers (BACKEND_URL, default
 * http://localhost:8000; it must match the app's NEXT_PUBLIC_API_URL):
 * when it is down they assert that the UI reports the failure and never shows
 * invented results; when it is up they assert that results are rendered.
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
const key = async (k, code) => {
  for (const type of ['keyDown', 'keyUp']) {
    await send('Input.dispatchKeyEvent', { type, key: k, code, windowsVirtualKeyCode: k === 'Delete' ? 46 : k === 'Backspace' ? 8 : 27 });
  }
  await sleep(250);
};
const nodeCount = () => evaluate(`document.querySelectorAll('.react-flow__node').length`);
const edgeCount = () => evaluate(`document.querySelectorAll('.react-flow__edge').length`);
const notices = () => evaluate(`[...document.querySelectorAll('[aria-live] [role]')].map(e => e.textContent)`);
// Click a point on the edge that is really on top (not covered by a node)
const clickEdge = async (index) => {
  const p = await evaluate(`(() => {
    const el = document.querySelectorAll('.react-flow__edge-interaction')[${index}];
    if (!el) return null;
    const group = el.closest('.react-flow__edge');
    const ctm = el.getScreenCTM();
    const total = el.getTotalLength();
    for (let i = 1; i < 40; i++) {
      const m = el.getPointAtLength((total * i) / 40);
      const x = m.x * ctm.a + ctm.e, y = m.y * ctm.d + ctm.f;
      const top = document.elementFromPoint(x, y);
      if (top && group.contains(top)) return { x, y, id: group.dataset.testid || group.getAttribute('data-id') };
    }
    return null;
  })()`);
  if (!p) throw new Error('no clickable point on edge ' + index);
  await clickAt(p.x, p.y);
  await sleep(200);
  return p.id;
};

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
  check('page hydrates and shows the canvas', await waitFor(`!!document.querySelector('.react-flow__pane') && !!${byText('button', 'Templates')}`, 20000));

  await waitFor(`(() => { const b = ${byText('button', 'Templates')}; return !!b && Object.keys(b).some(k => k.startsWith('__reactProps')); })()`, 20000);
  await sleep(500);

  // --- toolbar
  const labels = await evaluate(`[...document.querySelectorAll('button')].map(b => b.textContent.trim())`);
  check('duplicate "Virtual Sandbox" button is gone', !labels.some((l) => l.includes('Virtual Sandbox')));
  check('"VM Attack Sim" button is present', labels.some((l) => l.includes('VM Attack Sim')));

  // --- template load + auto-save of the NEW graph
  await evaluate(`localStorage.clear()`);
  await click(byText('button', 'Templates'));
  await waitFor(byText('h3', 'E-Commerce Platform') + ' != null');
  await click(byText('h3', 'E-Commerce Platform'));
  const loaded = await waitFor(`document.querySelectorAll('.react-flow__node').length >= 10`);
  const n0 = await nodeCount(), e0 = await edgeCount();
  check('template loads onto the canvas', loaded, `${n0} nodes, ${e0} edges`);
  await sleep(400);
  const saved = await evaluate(`(() => { const all = JSON.parse(localStorage.getItem('insightx_architectures') || '{}'); const ids = Object.keys(all); if (ids.length !== 1) return { count: ids.length }; const a = all[ids[0]]; return { count: 1, nodes: a.nodes.length, connections: a.connections.length, name: a.metadata.company_name, types: a.nodes.map(n => n.type) }; })()`);
  check('auto-save stored the template graph, not the previous (empty) canvas', saved.count === 1 && saved.nodes === n0 && saved.connections === e0, JSON.stringify({ ...saved, types: undefined }));
  check('saved nodes carry real component types', saved.types && !saved.types.includes('custom'));
  check('no blocking alert: an in-app notice reports the load', (await notices()).some((t) => /template/i.test(t)), JSON.stringify(await notices()));

  // --- properties panel resolves template components
  await click(`[...document.querySelectorAll('.react-flow__node')].find(n => n.textContent.includes('Customer Devices'))`);
  await sleep(200);
  const panel = await evaluate(`document.body.innerText`);
  check('template node (user_workstation) opens a real properties form', /User Workstation Properties/i.test(panel) && !/not in the component library/.test(panel));

  // --- Backspace inside an input must not delete the selected node
  await click(`document.querySelector('input[aria-label="Architecture name"]')`);
  await key('Backspace', 'Backspace');
  check('Backspace while typing in an input does not delete the node', (await nodeCount()) === n0);

  // --- delete the selected node with the keyboard
  await click(`[...document.querySelectorAll('.react-flow__node')].find(n => n.textContent.includes('Customer Devices'))`);
  await key('Delete', 'Delete');
  const n1 = await nodeCount(), e1 = await edgeCount();
  check('Delete removes the selected node and its connections', n1 === n0 - 1 && e1 < e0, `${n0}->${n1} nodes, ${e0}->${e1} edges`);
  check('properties panel clears after deletion', /Select a component/.test(await evaluate(`document.body.innerText`)));

  // --- enhanced connection modal: per-edge state
  await clickEdge(0);
  check('clicking a connection opens the configuration modal', await waitFor(`!!document.querySelector('[aria-label="Connection configuration"]')`));
  check('old light-themed connection panel is not shown', !/Connection Properties/.test(await evaluate(`document.body.innerText`)));
  await key('Delete', 'Delete');
  check('Delete does nothing while a modal is open', (await nodeCount()) === n1 && (await edgeCount()) === e1);
  await evaluate(`(() => { const sel = document.querySelector('[aria-label="Connection configuration"] select'); sel.value = 'api_call'; sel.dispatchEvent(new Event('change', { bubbles: true })); })()`);
  await click(byText('[aria-label="Connection configuration"] button', 'Save Configuration'));
  await waitFor(`!document.querySelector('[aria-label="Connection configuration"]')`);
  await clickEdge(1);
  await waitFor(`!!document.querySelector('[aria-label="Connection configuration"]')`);
  check('a different connection opens with defaults (no state leak)', (await evaluate(`document.querySelector('[aria-label="Connection configuration"] select').value`)) === 'database_query');
  await click(byText('[aria-label="Connection configuration"] button', 'Cancel'));
  await waitFor(`!document.querySelector('[aria-label="Connection configuration"]')`);
  await clickEdge(0);
  await waitFor(`!!document.querySelector('[aria-label="Connection configuration"]')`);
  check('the configured connection reopens with its saved settings', (await evaluate(`document.querySelector('[aria-label="Connection configuration"] select').value`)) === 'api_call');
  await click(byText('[aria-label="Connection configuration"] button', 'Cancel'));
  await waitFor(`!document.querySelector('[aria-label="Connection configuration"]')`);

  // --- drop position under pan/zoom
  await evaluate(`(() => { const pane = document.querySelector('.react-flow__pane'); for (let i = 0; i < 3; i++) pane.dispatchEvent(new WheelEvent('wheel', { deltaY: 240, clientX: 900, clientY: 500, bubbles: true, cancelable: true })); })()`);
  await sleep(400);
  const transform = await evaluate(`document.querySelector('.react-flow__viewport').style.transform`);
  const before = await evaluate(`[...document.querySelectorAll('.react-flow__node')].map(n => n.dataset.id)`);
  await evaluate(`(() => { const target = document.querySelector('.react-flow').parentElement; const dt = new DataTransfer(); dt.setData('application/reactflow', JSON.stringify({ type: 'component', componentType: 'firewall' })); target.dispatchEvent(new DragEvent('drop', { clientX: 1000, clientY: 820, dataTransfer: dt, bubbles: true, cancelable: true })); })()`);
  await sleep(400);
  const dropped = await evaluate(`(() => { const before = ${JSON.stringify(before)}; const el = [...document.querySelectorAll('.react-flow__node')].find(n => !before.includes(n.dataset.id)); if (!el) return null; const r = el.getBoundingClientRect(); return { cx: r.x + r.width / 2, cy: r.y + r.height / 2, w: r.width }; })()`);
  check('a dropped component lands under the cursor when the canvas is zoomed/panned', !!dropped && Math.abs(dropped.cx - 1000) < 90 && Math.abs(dropped.cy - 820) < 90, `viewport ${transform}; centre ${dropped ? Math.round(dropped.cx) + ',' + Math.round(dropped.cy) : 'none'} for drop at 1000,820`);
  const n2 = await nodeCount();

  // Duplicate and self connections are covered by the unit tests (tests/connectionRules.test.ts).

  // --- backend down: analysis shows an error, never invented findings
  const backendUp = await evaluate(`fetch('${BACKEND}/health').then(r => r.ok).catch(() => false)`);
  console.log(`INFO  analysis backend at ${BACKEND} is ${backendUp ? 'UP' : 'DOWN'}`);
  await click(byText('button', 'Security Analysis'));
  if (!backendUp) {
    check('Security Analysis shows a clear error when the backend is unreachable', await waitFor(`/Analysis failed/.test(document.body.innerText) && /Cannot reach the analysis backend/.test(document.body.innerText)`));
  } else {
    check('Security Analysis renders results from the backend', await waitFor(`/OWASP/.test(document.body.innerText) && !/Analysis failed/.test(document.body.innerText)`, 15000));
  }
  await click(`[...document.querySelectorAll('button')].filter(b => (b.getAttribute('aria-label') === 'Close' || b.textContent.trim() === '✕') && !b.closest('[aria-live]') && b.closest('.fixed')).pop()`);
  await sleep(200);

  // --- attack flow
  await click(byText('button', 'Cyber Attacks'));
  check('attack catalog loads', await waitFor(`[...document.querySelectorAll('button')].some(b => /SQL Injection/.test(b.textContent))`));
  await click(`[...document.querySelectorAll('button')].find(b => /SQL Injection/.test(b.textContent))`);
  await sleep(300);
  const options = await evaluate(`[...document.querySelectorAll('select')].flatMap(s => [...s.options].map(o => o.textContent))`);
  const selectorNote = await evaluate(`[...document.querySelectorAll('div')].filter(d => /No component on the canvas matches|Add components to the canvas/.test(d.textContent) && d.children.length === 0).map(d => d.textContent)`);
  check('node pickers show component names, not raw ids', options.some((o) => /\(.*\)/.test(o) && !/^\d{10,}/.test(o)) || selectorNote.length > 0, JSON.stringify(options.filter((o) => /\(/.test(o)).slice(0, 3).concat(selectorNote.slice(0, 1))));
  await click(byText('button', 'Run Attack Simulation'));
  if (!backendUp) {
    check('attack simulation reports failure when the backend is unreachable', await waitFor(`[...document.querySelectorAll('[role="alert"]')].some(e => /Attack simulation failed/.test(e.textContent))`));
    check('no fabricated comparison view is shown', !(await evaluate(`/Architecture Comparison/.test(document.body.innerText)`)));
  } else {
    check('attack simulation completes against the backend', await waitFor(`/Architecture Comparison/.test(document.body.innerText) || [...document.querySelectorAll('[aria-live] [role]')].length > 0`, 15000), JSON.stringify(await notices()));
    if (await evaluate(`/Architecture Comparison/.test(document.body.innerText)`)) await click(`[...document.querySelectorAll('button')].filter(b => (b.getAttribute('aria-label') === 'Close' || b.textContent.trim() === '✕') && !b.closest('[aria-live]') && b.closest('.fixed')).pop()`);
  }
  check('canvas unchanged by the attack flow', (await nodeCount()) === n2);

  // --- VM attack modal
  await click(byText('button', 'VM Attack Sim'));
  if (!backendUp) {
    check('VM attack modal shows a visible error when scenarios cannot load', await waitFor(`[...document.querySelectorAll('[role="alert"]')].some(e => /Could not load attack scenarios/.test(e.textContent))`));
  } else {
    check('VM attack modal lists scenarios from the backend', await waitFor(`/scenarios/.test(document.body.innerText) && !/Could not load/.test(document.body.innerText)`, 15000));
  }
  check('no false "Canvas Updated" claim', !(await evaluate(`/Canvas Updated/.test(document.body.innerText)`)));
  await click(`[...document.querySelectorAll('button')].filter(b => (b.getAttribute('aria-label') === 'Close' || b.textContent.trim() === '✕') && !b.closest('[aria-live]') && b.closest('.fixed')).pop()`);
  await sleep(200);

  // --- heal + PDF reachability
  await click(byText('button', 'Heal Architecture'));
  await waitFor(byText('button', 'Start Healing Process') + ' != null');
  await click(byText('button', 'Start Healing Process'));
  if (!backendUp) {
    check('healing shows a clear failure when the backend is unreachable', await waitFor(`/Healing Failed/.test(document.body.innerText) && /Cannot reach the analysis backend/.test(document.body.innerText)`));
    await click(`[...document.querySelectorAll('button')].filter(b => b.textContent.trim() === 'Close' || (b.getAttribute('aria-label') === 'Close' && b.closest('.fixed'))).pop()`);
  } else {
    const healed = await waitFor(`!!${byText('button', 'Download Report (PDF)')}`, 20000);
    check('healing completes and the PDF download button is reachable', healed);
    if (healed) {
      const pdf = await evaluate(`fetch('${BACKEND}/api/healing-report/pdf', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ architecture: { metadata: { company_name: 'x' }, nodes: [], connections: [] } }) }).then(r => r.status + ' ' + r.headers.get('content-type')).catch(e => 'error ' + e.message)`);
      console.log('INFO  POST /healing-report/pdf ->', pdf);
      await click(byText('button', 'View Comparison'));
      check('comparison view opens from the healing modal', await waitFor(`/Comparison View/.test(document.body.innerText)`));
      await click(byText('button', 'Reject'));
    }
  }
  await sleep(200);

  // --- versions: inline form instead of prompt()
  await click(byText('button', 'Versions'));
  await waitFor(byText('button', 'Save Current as New Version') + ' != null');
  await click(byText('button', 'Save Current as New Version'));
  check('saving a version uses an inline form', await waitFor(`!!document.querySelector('input[aria-label="Version name"]')`));
  await click(byText('button', 'Save version'));
  check('version is stored', await waitFor(`JSON.parse(localStorage.getItem('architecture_versions') || '[]').length === 1`));
  await click(`[...document.querySelectorAll('button')].filter(b => (b.getAttribute('aria-label') === 'Close' || b.textContent.trim() === '✕') && !b.closest('[aria-live]') && b.closest('.fixed')).pop()`);
  await sleep(200);

  // --- clear with in-app confirmation; parent learns the canvas is empty
  await click(`[...document.querySelectorAll('button')].find(b => /Clear$/.test(b.textContent.trim()))`);
  check('Clear asks for confirmation in an in-app dialog', await waitFor(`!!document.querySelector('[role="dialog"][aria-labelledby="confirm-dialog-title"]')`));
  await click(byText('[role="dialog"] button', 'Clear canvas'));
  await sleep(400);
  check('canvas is empty after confirming', (await nodeCount()) === 0 && (await edgeCount()) === 0);
  check('toolbar reflects the empty canvas (Save disabled)', await evaluate(`${byText('button', 'Save')}.disabled === true`));

  // --- drag a component in, delete it: parent is told the canvas emptied
  await evaluate(`(() => { const target = document.querySelector('.react-flow').parentElement; const dt = new DataTransfer(); dt.setData('application/reactflow', JSON.stringify({ type: 'component', componentType: 'database' })); target.dispatchEvent(new DragEvent('drop', { clientX: 900, clientY: 500, dataTransfer: dt, bubbles: true, cancelable: true })); })()`);
  await sleep(300);
  check('dropping a component enables Save', (await nodeCount()) === 1 && (await evaluate(`${byText('button', 'Save')}.disabled === false`)));
  await click(`document.querySelector('.react-flow__node')`);
  await key('Backspace', 'Backspace');
  check('deleting the last node disables Save again (parent notified of empty canvas)', (await nodeCount()) === 0 && (await evaluate(`${byText('button', 'Save')}.disabled === true`)));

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
