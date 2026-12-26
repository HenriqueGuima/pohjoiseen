// Checks the learning path rules in www/index.html. Run: node tools/test_path.js
const fs = require('fs'), path = require('path'), assert = require('assert');
const www = path.join(__dirname, '..', 'www');
const html = fs.readFileSync(path.join(www, 'index.html'), 'utf8');
const code = html.slice(html.indexOf('<script>{') + 8, html.lastIndexOf('}</script>'));

const el = () => ({ setAttribute() {}, removeAttribute() {}, dataset: {}, style: { setProperty() {} }, classList: { toggle() {}, contains() {} }, contains() {}, querySelector() {}, getBoundingClientRect: () => ({}) });
globalThis.window = {};
globalThis.document = { querySelector: el, querySelectorAll: () => [], addEventListener() {} };
globalThis.localStorage = {};
globalThis.addEventListener = () => {};
globalThis.scrollTo = globalThis.scrollBy = () => {};
globalThis.innerHeight = 800;
globalThis.Audio = class { pause() {} play() { return Promise.resolve(); } };
globalThis.fetch = async f => ({ ok: true, json: async () => JSON.parse(fs.readFileSync(path.join(www, f), 'utf8')) });
let now = new Date(2026, 0, 5, 20, 0).getTime();
const RealDate = Date;
globalThis.Date = class extends RealDate { constructor(...a) { super(...(a.length ? a : [now])); } static now() { return now; } };

(0, eval)(code + ';globalThis.T={session,rate,merge,answer,check,act,here,L,V,get ui(){return ui},get st(){return st},get D(){return D}}}');

(async () => {
  await new Promise(r => setTimeout(r, 50));
  const T = globalThis.T, ids = () => T.ui.q.map(q => q[1] + ' ' + q[0]);
  const run = r => { while (T.ui.i < T.ui.q.length) T.ui.q[T.ui.i][1] === 'meet' ? T.act.next() : T.rate(r); };

  assert(T.D.s.every(s => s.pt.split('*').length % 2), 'every * in a note is closed');

  T.act.begin();
  const first = T.ui.q[0][0];
  assert.equal(T.ui.q.length, 8, 'four new sentences, met and then said');
  run(2);
  assert.equal(T.st.cards[first].b, 0, 'saying it minutes after meeting it does not count');

  now = new Date(2026, 0, 6, 8, 0).getTime();
  T.act.start();
  assert(ids().includes('say ' + first), 'due the next morning');
  assert(ids()[0].startsWith('meet') && ids()[1].startsWith('say'), 'old and new are mixed');
  run(2);
  assert.equal(T.st.cards[first].b, 1, 'remembering it a day later counts');
  const due = T.st.cards[first].due;
  T.session(1, ''); T.ui.q = [[first, 'say']]; T.ui.i = 0; T.rate(2);
  assert.deepEqual([T.st.cards[first].b, T.st.cards[first].due], [1, due], 'early practice changes nothing');
  T.ui.q = [[first, 'say']]; T.ui.i = 0; T.rate(0);
  assert.equal(T.ui.q.length, 2, 'a missed sentence comes back in the same round');
  T.rate(2);
  assert.equal(T.st.cards[first].b, 0, 'and still has to be remembered on a later day');

  // Six due: only two new ones. A sentence skipped at an earlier level is picked up.
  const st = T.st; st.cards = {}; st.level = 1;
  T.D.s.filter(s => s.lv === 1).slice(0, 26).forEach(s => st.cards[s.id] = { b: 1, t: now, due: now - 1 });
  assert.equal(T.here(), 2);
  T.act.start();
  assert.equal(T.ui.q.length, 6 + 2 * 2);
  assert.deepEqual(T.ui.q.filter(q => q[1] === 'meet').map(q => T.D.s.find(s => s.id === q[0]).lv), [1, 2]);

  // Listening: boxes 2 and 4 only; a miss repeats as listening and keeps the sentence as said.
  const [a, b, c] = T.D.s; st.cards = {};
  [[a, 1], [b, 2], [c, 4]].forEach(([s, n]) => st.cards[s.id] = { b: n, t: now, due: now - 1 });
  T.act.start();
  const mode = s => T.ui.q.find(q => q[0] === s.id)[1];
  assert.deepEqual([mode(a), mode(b), mode(c)], ['say', 'hear', 'hear']);
  const n = T.ui.q.length;
  T.ui.i = T.ui.q.findIndex(q => q[0] === b.id);
  const shown = T.V.practise();
  assert(!shown.includes(b.en) && !shown.includes(b.po) && !shown.includes('lang="fi"'), 'the answer is hidden');
  T.rate(0);
  assert.equal(st.cards[b.id].b, 1);
  assert.deepEqual(T.ui.q[n], [b.id, 'hear', 1]);
  T.ui.i = T.ui.q.findIndex(q => q[0] === c.id); T.rate(2);
  assert.equal(st.cards[c.id].b, 5);

  // The list at the end keeps the first miss, even when the second try goes well.
  T.ui.i = n; T.rate(2);
  assert.deepEqual([T.ui.out[b.id], T.ui.out[c.id]], [0, 2]);
  T.ui.i = T.ui.q.length;
  const end = T.V.practise();
  assert(end.indexOf(c.sp) < end.indexOf('Worth another go') && end.indexOf('Worth another go') < end.indexOf(b.sp));
  assert(end.includes('data-do="again"'));

  // Leaving a round keeps it; finishing it clears it.
  st.cards = {}; T.act.begin(); T.act.next();
  const left = T.ui.q.length;
  T.act.stop();
  assert.equal(T.ui.v, 'practise');
  assert(T.V.practise().includes(`${left - 1} to go`));
  assert.equal(JSON.parse(localStorage.pohjoiseenRound).i, 1, 'kept for after a restart');
  T.act.carry();
  assert.deepEqual([T.ui.i, T.ui.q.length], [1, left]);
  run(2);
  assert.equal(localStorage.pohjoiseenRound, undefined);

  // Undo puts the card, the queue and the results back.
  st.cards = { [b.id]: { b: 1, t: 1, due: 1 } }; T.act.start();
  T.ui.i = T.ui.q.findIndex(q => q[0] === b.id); T.ui.open = true;
  const at = T.ui.i, size = T.ui.q.length;
  assert(T.V.practise().includes('In 3 days'), 'the rating says when it comes back');
  T.rate(0);
  assert.deepEqual([st.cards[b.id].b, T.ui.q.length], [0, size + 1]);
  T.act.undo();
  assert.deepEqual([st.cards[b.id].b, st.cards[b.id].due, T.ui.i, T.ui.q.length, T.ui.open, T.ui.out[b.id]], [1, 1, at, size, true, undefined]);

  // Undoing a first-ever rating sticks, even when the server or another phone still has it; rating again wins.
  st.cards = {}; T.act.start();
  const f = a.id; T.ui.q = [[f, 'say'], [b.id, 'say']]; T.ui.i = 0; T.rate(2);
  const synced = JSON.parse(JSON.stringify(st.cards)); assert(synced[f]);
  now += 1000; T.act.undo();
  assert.equal(st.gone[f], now);
  T.merge({ cards: synced });
  assert.equal(st.cards[f], undefined, 'the old rating stays away');
  const away = { b: 0, t: now, due: 0 };
  st.cards = synced; delete st.gone; T.merge({ cards: { [f]: away } });
  assert.equal(st.cards[f], undefined, 'another phone drops it too');
  now += 1000; const again = { b: 0, t: now, due: now + 1 };
  T.merge({ cards: { [f]: again } }); T.merge({ cards: { [f]: away } });
  assert.deepEqual(st.cards[f], again, 'rating it again counts');
  delete st.gone;

  // Level check: one slip in a level is forgiven, two are not.
  const ans = ok => { const [id, o] = T.ui.q[T.ui.i]; T.answer(o ? (ok ? o.indexOf(T.D.s.find(s => s.id === id).en) : 'no') : ok ? 'yes' : 'no'); };
  T.check(); ans(false); ans(true); ans(true); assert(!T.ui.done);
  ans(true); ans(false); ans(false); assert.equal(T.ui.done, 2);
  T.check(); for (let i = 0; i < 18; i++) ans(i % 3 !== 0); assert.equal(T.ui.done, 6);

  for (const v of ['route', 'stats', 'words', 'practise']) { T.ui.q = null; assert(!/undefined|NaN/.test(T.V[v]()), v); }
  console.log('ok');
})().catch(e => { console.error(e); process.exit(1); });
