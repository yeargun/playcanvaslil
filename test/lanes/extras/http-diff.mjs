// Differential test for platform/net Http: one seeded script of requests (get/post/put/del/request, option bags with
// headers, postdata objects/strings/FormData/Document, query, cache, retry, responseType, withCredentials, async,
// error callbacks) runs through upstream's Http and the lane's against a recording XMLHttpRequest fake whose
// responses (status, Content-Type, responseURL, bodies, send throws) are scripted too. Every observable read is
// compared: XHR calls and assigned fields in order, callback arguments, retry delays and log lines, the options bag
// after the call, the concurrency queue (maxConcurrentRequests), and the static tables.
//   node test/lanes/extras/http-diff.mjs [build]   (default: .tmp/lanes/extras.mjs)
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { JSDOM } from 'jsdom';
import { importLaneBuild } from './load-lane.mjs';

const root = resolve(new URL('../../..', import.meta.url).pathname);
const dom = new JSDOM('<!DOCTYPE html><html><body></body></html>');
for (const k of ['window', 'document', 'Document', 'FormData', 'navigator']) {
  Object.defineProperty(globalThis, k, { value: k === 'window' ? dom.window : dom.window[k], configurable: true, writable: true });
}

let log = [];
let timers = [];
const fakeLog = { xhrs: [] };
class FakeXhr {
  constructor() {
    this.id = fakeLog.xhrs.length;
    fakeLog.xhrs.push(this);
    this.readyState = 0; this.status = 0; this.responseURL = ''; this._headers = {};
    this.response = null; this.responseText = ''; this.responseXML = null; this._throw = false;
    let rt = ''; let wc = false;
    Object.defineProperty(this, 'responseType', { get: () => rt, set: (v) => { log.push(['xhr.responseType', this.id, v]); rt = v; } });
    Object.defineProperty(this, 'withCredentials', { get: () => wc, set: (v) => { log.push(['xhr.withCredentials', this.id, v]); wc = v; } });
  }
  open(method, url, async) { log.push(['xhr.open', this.id, method, url, async]); }
  setRequestHeader(k, v) { log.push(['xhr.header', this.id, k, v]); }
  getResponseHeader(k) { log.push(['xhr.getHeader', this.id, k]); return this._headers[k] ?? null; }
  send(data) {
    const d = data instanceof dom.window.FormData ? 'FormData' : data instanceof dom.window.Document ? 'Document' : data;
    log.push(['xhr.send', this.id, d]);
    if (this._throw) throw new Error('send failed');
    pending.push(this);
  }
}
let pending = [];
globalThis.XMLHttpRequest = FakeXhr;
globalThis.setTimeout = (fn, delay) => { log.push(['setTimeout', delay]); timers.push(fn); return timers.length; };

const up = await import(pathToFileURL(join(root, 'upstream/engine/src/platform/net/http.js')).href);
const lane = await importLaneBuild(process.argv[2]);
const { Debug } = await import(pathToFileURL(join(root, 'upstream/engine/src/core/debug.js')).href);
for (const k of Object.getOwnPropertyNames(Debug)) if (typeof Debug[k] === 'function') Debug[k] = () => {};

const rng = (seed) => () => {
  seed |= 0; seed = seed + 0x6D2B79F5 | 0;
  let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
  t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
  return ((t ^ t >>> 14) >>> 0) / 4294967296;
};

function view(v, depth = 0) {
  if (v === null || v === undefined || typeof v === 'boolean' || typeof v === 'string') return v;
  if (typeof v === 'number') return Object.is(v, -0) ? '-0' : Number.isNaN(v) ? 'NaN' : v;
  if (typeof v === 'function') return 'fn';
  if (v instanceof FakeXhr) return `xhr${v.id}`;
  if (v instanceof Error) return `Error:${v.constructor.name}:${v.message}`;
  if (v instanceof dom.window.FormData) return 'FormData';
  if (v instanceof dom.window.Document) return 'Document';
  if (v instanceof ArrayBuffer) return `ArrayBuffer${v.byteLength}`;
  if (depth > 3) return 'deep';
  if (Array.isArray(v)) return v.map((x) => view(x, depth + 1));
  const out = {};
  for (const k of Object.keys(v).sort()) out[k] = view(v[k], depth + 1);
  return out;
}

const urls = ['a/b.json', 'model.glb', 'x.xml', 'tex.png?v=2', 'data.bin', 'file.txt', 'http://h/p.json?q=1', 'snd.mp3',
  'noext', 'dir/file.basis', 'a.JSON', 'u.ktx2'];
const contentTypes = [null, 'application/json', 'application/json; charset=utf-8', 'text/plain', 'application/xml',
  'model/gltf-binary', 'application/octet-stream', 'audio/mpeg', 'image/dds', 'text/html;x'];

function session(pc, seed) {
  const r = rng(seed);
  const pick = (a) => a[Math.floor(r() * a.length)];
  log = []; timers = []; pending = []; fakeLog.xhrs = [];
  const savedLog = console.log;
  console.log = (...a) => log.push(['console.log', a.map(String)]);
  const http = new pc.Http();
  log.push(['statics', view(pc.Http.ContentType), view(pc.Http.ResponseType), view(pc.Http.binaryExtensions), pc.Http.retryDelay]);
  log.push(['fields', http.withCredentials, http.maxConcurrentRequests]);
  const cb = (tag) => (err, res) => log.push(['callback', tag, view(err), view(res)]);

  for (let step = 0; step < 400; step++) {
    const k = r();
    if (k < 0.5) {
      const tag = step;
      const opts = {};
      if (r() < 0.4) opts.headers = r() < 0.5 ? { 'X-A': '1' } : { 'Content-Type': pick(['application/json', 'application/x-www-form-urlencoded', 'text/foo']) };
      if (r() < 0.2) opts.async = r() < 0.5;
      if (r() < 0.2) opts.cache = r() < 0.5;
      if (r() < 0.2) opts.query = { z: String(step), y: 'a b' };
      if (r() < 0.3) { opts.retry = true; if (r() < 0.5) opts.maxRetries = Math.floor(r() * 3); if (r() < 0.3) opts.maxRetryDelay = 300; }
      if (r() < 0.2) opts.responseType = pick(['', 'text', 'json', 'arraybuffer', 'blob', 'document']);
      if (r() < 0.2) opts.withCredentials = r() < 0.5;
      if (r() < 0.15) opts.error = (status, xhr, e) => log.push(['options.error', tag, view(status), view(xhr), view(e)]);
      const postdata = pick([undefined, { a: 1, 'b c': 'x&y' }, 'raw string', 42, new dom.window.FormData(),
        document.implementation.createDocument(null, 'r'), { nested: { v: [1, 2] } }]);
      const url = pick(urls);
      const m = pick(['get', 'post', 'put', 'del', 'request', 'getFn']);
      let xhr;
      try {
        if (m === 'get') xhr = http.get(url, opts, cb(tag));
        else if (m === 'getFn') xhr = http.get(url, cb(tag));
        else if (m === 'post') xhr = http.post(url, postdata, opts, cb(tag));
        else if (m === 'put') xhr = http.put(url, postdata, opts, cb(tag));
        else if (m === 'del') xhr = http.del(url, opts, cb(tag));
        else { if (postdata !== undefined) opts.postdata = postdata; xhr = http.request(pick(['GET', 'PATCH', 'HEAD']), url, opts, cb(tag)); }
        log.push(['returned', tag, view(xhr), view(opts)]);
      } catch (e) {
        log.push(['throws', tag, e.constructor.name, e.message]);
      }
      if (xhr && r() < 0.05) xhr._throw = true;
    } else if (k < 0.85 && pending.length) {
      const xhr = pending.splice(Math.floor(r() * pending.length), 1)[0];
      const kind = r();
      if (kind < 0.1) { xhr.onerror(); }
      xhr.readyState = r() < 0.05 ? 3 : 4;
      xhr.status = pick([200, 200, 204, 205, 304, 0, 0, 404, 500, 201]);
      if (xhr.status === 0 && r() < 0.5) xhr.responseURL = pick(['file:///a', 'app://x', 'http://h/', '']);
      const ct = pick(contentTypes);
      if (ct) xhr._headers['Content-Type'] = ct;
      xhr.responseText = pick(['{"a":1}', 'plain', '{bad json', '[1,2]']);
      xhr.response = r() < 0.5 ? new ArrayBuffer(8) : { parsed: true };
      xhr.responseXML = r() < 0.5 ? null : document.implementation.createDocument(null, 'x');
      xhr.onreadystatechange();
    } else if (k < 0.92 && timers.length) {
      timers.shift()();
    } else if (k < 0.96) {
      const v = pick([0, 1, 2, 4, Infinity, 128]);
      http.maxConcurrentRequests = v;
      log.push(['maxConcurrentRequests', view(http.maxConcurrentRequests)]);
    } else {
      http.withCredentials = r() < 0.5;
      log.push(['withCredentials', http.withCredentials]);
    }
  }
  console.log = savedLog;
  return log;
}

let reads = 0, differences = 0;
for (const seed of [1, 7, 13, 99, 2024, 31337]) {
  const a = session(up, seed), b = session(lane, seed);
  const n = Math.max(a.length, b.length);
  for (let i = 0; i < n; i++) {
    reads++;
    // `cache: false` timestamps (`ts=<now()>`) are wall-clock reads, not behaviour.
    const ts = (v) => JSON.stringify(v)?.replace(/ts=[\d.]+/g, 'ts=T');
    const x = ts(a[i]), y = ts(b[i]);
    if (x !== y) {
      if (differences < 8) console.error(`seed ${seed} #${i}\n  upstream ${x?.slice(0, 700)}\n  lane     ${y?.slice(0, 700)}`);
      differences++;
    }
  }
}
console.log(JSON.stringify({ reads, differences }));
process.exit(differences ? 1 : 0);
