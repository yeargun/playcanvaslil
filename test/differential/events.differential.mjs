import { lil, upstream, surface, report, rand, int, pick, same, reseed } from './harness.mjs';
const U = { ...(await upstream('core/event-handler.js')), ...(await upstream('core/event-handle.js')), ...(await upstream('core/tags.js')) };
const L = lil;
surface(U.EventHandler, L.EventHandler, 'EventHandler');
surface(U.EventHandle, L.EventHandle, 'EventHandle');
surface(U.Tags, L.Tags, 'Tags', { dropped: ['_has', '_processArguments'] });

// One random script, run on both sides with the same draws; the log holds every observable effect.
function run(side, s) {
  reseed(s);
  const log = [];
  const h = new side.EventHandler();
  const names = ['a', 'b', 'c', 'd'];
  const scopes = [{ id: 's0' }, { id: 's1' }, undefined];
  const fns = Array.from({ length: 6 }, (_, k) => function (...args) {
    log.push(['call', k, this?.id ?? (this === h ? 'self' : typeof this), args.length, args.slice(0, 2).join(',')]);
    const r = rand();
    if (r < 0.15) h.off(pick(names), rand() < 0.5 ? pick(fns) : undefined, rand() < 0.3 ? pick(scopes) : undefined);
    else if (r < 0.3) handles.push(h.on(pick(names), pick(fns), pick(scopes)));
    else if (r < 0.35 && depth < 3) { depth++; h.fire(pick(names), k, depth); depth--; }
    else if (r < 0.4 && handles.length) pick(handles).off();
  });
  const handles = [];
  let depth = 0;
  for (let i = 0; i < 300; i++) {
    const r = rand();
    if (r < 0.3) handles.push(h.on(pick(names), pick(fns), pick(scopes)));
    else if (r < 0.4) handles.push(h.once(pick(names), pick(fns), pick(scopes)));
    else if (r < 0.5) h.off(rand() < 0.1 ? undefined : pick(names), rand() < 0.5 ? pick(fns) : undefined, rand() < 0.3 ? pick(scopes) : undefined);
    else if (r < 0.55 && handles.length) pick(handles).off();
    else h.fire(pick(names), i, 'x', 3);
    log.push(['state', names.map((n) => [h.hasEvent(n), h._callbacks.get(n)?.length ?? -1].join(':')).join(' '),
      handles.map((e) => +e.removed).join('')]);
  }
  return log;
}
for (let s = 1; s <= 400; s++) {
  const a = run(U, s), b = run(L, s);
  if (!same(a.length, b.length, `script ${s} log length`)) continue;
  for (let i = 0; i < a.length; i++) if (!same(a[i], b[i], `script ${s} entry ${i}`)) break;
}
// Tags.
function tagsRun(side, s) {
  reseed(s);
  const log = [];
  const t = new side.Tags('parent');
  t.on('add', (tag, p) => log.push(['add', tag, p]));
  t.on('remove', (tag, p) => log.push(['remove', tag, p]));
  t.on('change', (p) => log.push(['change', p]));
  const pool = ['x', 'y', 'z', 'w', 'toString', 'constructor', 5, null];
  const arg = () => rand() < 0.3 ? Array.from({ length: int(3) }, () => pick(pool)) : pick(pool);
  for (let i = 0; i < 200; i++) {
    const r = rand(), args = Array.from({ length: int(3) }, arg);
    if (r < 0.35) log.push(['r', t.add(...args)]);
    else if (r < 0.6) log.push(['r', t.remove(...args)]);
    else if (r < 0.65) t.clear();
    else log.push(['has', t.has(...args)]);
    log.push(['state', t.list().join(','), t.size]);
  }
  return log;
}
for (let s = 1; s <= 300; s++) {
  const a = tagsRun(U, s), b = tagsRun(L, s);
  same(a, b, `tags script ${s}`);
}
same([U.Tags.EVENT_ADD, U.Tags.EVENT_REMOVE, U.Tags.EVENT_CHANGE], [L.Tags.EVENT_ADD, L.Tags.EVENT_REMOVE, L.Tags.EVENT_CHANGE], 'Tags statics');
report('events + tags');
