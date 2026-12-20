/**
 * Browser test for zones, the component catalog and the protocol picker.
 * Needs the web app and the analysis backend running (same setup as e2e-smoke.mjs).
 *
 *   node scripts/e2e-zones.mjs [http://localhost:3000/app]
 *
 * Writes a screenshot to $SCREENSHOT (if set).
 */
import { spawn } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const APP = process.argv[2] || 'http://localhost:3000/app';
const CHROME =
  process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const PORT = 9338;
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
const edgeCount = () => evaluate(`document.querySelectorAll('.react-flow__edge').length`);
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

const drop = (payload, x, y) => evaluate(`(() => { const target = document.querySelector('.react-flow').parentElement; const dt = new DataTransfer(); dt.setData('application/reactflow', JSON.stringify(${JSON.stringify(payload)})); target.dispatchEvent(new DragEvent('drop', { clientX: ${x}, clientY: ${y}, dataTransfer: dt, bubbles: true, cancelable: true })); })()`);
const nodeBox = (selector) => evaluate(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (!el) return null; const r = el.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; })()`);
const mouseDrag = async (from, to, steps = 8) => {
  await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: from.x, y: from.y });
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: from.x, y: from.y, button: 'left', clickCount: 1 });
  for (let i = 1; i <= steps; i++) {
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: from.x + ((to.x - from.x) * i) / steps, y: from.y + ((to.y - from.y) * i) / steps, button: 'left', buttons: 1 });
    await sleep(30);
  }
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: to.x, y: to.y, button: 'left', clickCount: 1 });
  await sleep(300);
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
  await waitFor(`!!document.querySelector('.react-flow__pane')`, 20000);
  // Record analysis requests
  await evaluate(`(() => { window.__requests = []; const f = window.fetch; window.fetch = async (url, init) => { if (String(url).includes('/analyze')) window.__requests.push(JSON.parse(init.body)); const r = await f(url, init); if (String(url).includes('/analyze')) { window.__analysis = await r.clone().json(); } return r; }; })()`);

  // --- library
  const library = await evaluate(`document.querySelector('aside').innerText`);
  check('library shows the zone section and the new categories', /Zones & boundaries/.test(library) && /Clients & users/.test(library) && /AI & machine learning/.test(library));
  check('library lists 225 components, each once', /225 components/.test(library), library.split('\n').slice(-1)[0]);
  await click(`document.querySelector('input[aria-label="Search components"]')`);
  await send('Input.insertText', { text: 'vector' });
  await waitFor(`!/Expand all/.test(document.querySelector('aside').innerText)`, 3000);
  const searched = await evaluate(`document.querySelector('aside').innerText`);
  check('search finds catalog components by label', /Vector database/.test(searched), searched.split('\n').slice(0, 12).join(' / '));
  await click(`document.querySelector('button[aria-label="Clear search"]')`);

  // --- build: internet outside, a private subnet holding a document database
  await drop({ type: 'zone', zoneKind: 'private_subnet' }, 760, 260);
  await sleep(300);
  await drop({ type: 'component', componentType: 'internet' }, 400, 420);
  await sleep(300);
  await drop({ type: 'component', componentType: 'document_database' }, 980, 420);
  await sleep(500);
  const zoneHeader = await evaluate(`document.querySelector('.react-flow__node-zone')?.innerText || ''`);
  check('zone frame is drawn with its name and trust level', /Private subnet/.test(zoneHeader) && /Internal/.test(zoneHeader), zoneHeader.replace(/\n/g, ' '));
  check('stats count the zone separately', /2\s*components/.test(await evaluate(`document.body.innerText`)) && /1\s*zone/.test(await evaluate(`document.body.innerText`)));
  const catalogNode = await evaluate(`[...document.querySelectorAll('.react-flow__node-custom')].map(n => n.innerText).join(' | ')`);
  check('catalog components render with their labels', /Internet/.test(catalogNode) && /Document database/.test(catalogNode), catalogNode.replace(/\n/g, ' '));

  // connect internet -> database with a real handle drag
  const handles = await evaluate(`(() => { const nodes = [...document.querySelectorAll('.react-flow__node-custom')]; const find = (label) => nodes.find(n => n.innerText.includes(label)); const pt = (el) => { const r = el.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; }; const net = find('Internet'), db = find('Document database'); return { from: pt(net.querySelector('.react-flow__handle.source')), to: pt(db.querySelector('.react-flow__handle.target')) }; })()`);
  await mouseDrag(handles.from, handles.to, 12);
  check('components connect across the zone boundary', (await edgeCount()) === 1);

  // --- zone frame carries its contents
  const dbBefore = await nodeBox('.react-flow__node-custom:last-of-type');
  const header = await nodeBox('.react-flow__node-zone .zone-header');
  await mouseDrag({ x: header.x + 20, y: header.y + header.h / 2 }, { x: header.x + 100, y: header.y + header.h / 2 + 60 });
  const dbAfter = await nodeBox('.react-flow__node-custom:last-of-type');
  check('moving the zone moves the components inside it', dbAfter && Math.abs(dbAfter.x - dbBefore.x - 80) < 25 && Math.abs(dbAfter.y - dbBefore.y - 60) < 25, `moved ${Math.round(dbAfter.x - dbBefore.x)},${Math.round(dbAfter.y - dbBefore.y)}`);

  // --- protocol picker on the connection
  await clickEdge(0);
  check('connection dialog has a protocol picker', await waitFor(`!!document.querySelector('[aria-label="Connection configuration"] select[aria-label="Protocol"]')`));
  const protocolCount = await evaluate(`document.querySelectorAll('[aria-label="Connection configuration"] select[aria-label="Protocol"] option').length`);
  check('protocol picker lists the protocol catalog', protocolCount > 150, `${protocolCount} options`);
  await evaluate(`(() => { const s = document.querySelector('select[aria-label="Protocol"]'); const set = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set; set.call(s, 'mongodb'); s.dispatchEvent(new Event('change', { bubbles: true })); })()`);
  await sleep(200);
  check('a plaintext protocol offers its secure alternative', await waitFor(`[...document.querySelectorAll('[aria-label="Connection configuration"] button')].some(b => /^Use /.test(b.textContent.trim()))`), await evaluate(`[...document.querySelectorAll('[aria-label="Connection configuration"] button')].map(b => b.textContent.trim()).filter(t => /^Use /.test(t)).join()`));
  // keep plaintext so the backend has something to flag; switch encryption off
  await click(byText('button', 'Save Configuration'));
  await sleep(300);

  // --- analysis request carries zones, backend flags the exposed database
  await click(byText('button', 'Security Analysis'));
  await waitFor(`window.__requests.length > 0 && !!window.__analysis`, 15000);
  const request = await evaluate(`window.__requests[0]`);
  const arch = request.architecture;
  const db = arch.nodes.find((n) => n.type === 'document_database');
  check('analysis request: components only, frames in network_zones', arch.nodes.length === 2 && arch.network_zones.length === 1 && arch.network_zones[0].kind === 'private_subnet', JSON.stringify(arch.network_zones.map((z) => ({ kind: z.kind, trust: z.trust, components: z.components }))));
  check('analysis request: the database carries its zone and trust level', db?.properties.zone === 'private_subnet' && db?.properties.trust_level === 2);
  check('analysis request: the connection carries the chosen protocol', arch.connections[0]?.properties.protocol === 'mongodb', JSON.stringify(arch.connections[0]?.properties));
  const threats = await evaluate(`(window.__analysis.stride_threats || []).map(t => t.threat_id + ': ' + t.title)`);
  check('backend reports the database as exposed to the internet', threats.some((t) => t.startsWith('STRIDE-I-001')), threats.filter((t) => /I-001|TB-001/.test(t)).join(' | '));
  // The dialog defaults to TLS: an encrypted crossing is not flagged, an unencrypted one is.
  const crossingFlagged = threats.some((t) => t.startsWith('STRIDE-TB-001'));
  check('cross-boundary flow is flagged only when unencrypted', crossingFlagged === (arch.connections[0]?.properties.encrypted === false), `encrypted=${arch.connections[0]?.properties.encrypted}, flagged=${crossingFlagged}`);
  if (process.env.SCREENSHOT) {
    const shot = await send('Page.captureScreenshot', { format: 'png' });
    writeFileSync(process.env.SCREENSHOT.replace(/\.png$/, '-analysis.png'), Buffer.from(shot.data, 'base64'));
  }
  await key('Escape', 'Escape');
  await evaluate(`document.querySelector('[role="dialog"] button[aria-label="Close"]')?.click()`);
  await sleep(300);

  // --- save keeps the frame
  await click(byText('button', 'Save'));
  await sleep(300);
  const saved = await evaluate(`(() => { const all = JSON.parse(localStorage.getItem('architectures') || localStorage.getItem('insightx_architectures') || 'null'); if (all) return all; for (const k of Object.keys(localStorage)) { const v = localStorage.getItem(k); if (v.includes('network_zones')) return JSON.parse(v); } return null; })()`);
  const savedText = JSON.stringify(saved || {});
  check('saving stores the zone frame with its bounds', /"kind":"private_subnet"/.test(savedText) && /"bounds":\{/.test(savedText));

  if (process.env.SCREENSHOT) {
    const shot = await send('Page.captureScreenshot', { format: 'png' });
    writeFileSync(process.env.SCREENSHOT, Buffer.from(shot.data, 'base64'));
  }
  const realErrors = pageErrors.filter((e) => !/Failed to load resource|net::ERR|Failed to fetch|favicon/.test(e));
  check('no uncaught exceptions or console errors from the app', realErrors.length === 0, realErrors.slice(0, 5).join(' | '));
} catch (error) {
  check('zone test ran to completion', false, error.message);
} finally {
  try { ws?.close(); } catch {}
  chrome.kill();
  const failed = results.filter((r) => !r.ok);
  console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
  process.exit(failed.length ? 1 : 0);
}
