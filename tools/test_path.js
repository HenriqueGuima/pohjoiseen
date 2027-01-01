// Checks the learning path rules in www/index.html. Run: node tools/test_path.js
const fs = require('fs'), path = require('path'), assert = require('assert');
const www = path.join(__dirname, '..', 'www');
const html = fs.readFileSync(path.join(www, 'index.html'), 'utf8');
const code = html.slice(html.indexOf('<script>{') + 8, html.lastIndexOf('}</script>'));

const el = () => ({ remove() {}, setAttribute() {}, removeAttribute() {}, dataset: {}, style: { setProperty() {} }, classList: { toggle() {}, contains() {} }, contains() {}, querySelector() {}, getBoundingClientRect: () => ({}) });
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

(0, eval)(code + ';globalThis.T={session,rate,settle,merge,answer,check,act,here,L,V,achievements,fresh,monthGain,analyse,formText,formTable,uses,allSaved,practiseSaved,pic,get PIC(){return PIC},get VB(){return VB},get GL(){return GL},fiNum,inWords,get LRN(){return LRN},graph,growth,activeDays,openTask,get YK(){return YK},lesson,study,grammar,dueNow,get GT(){return GT},lessons,sameNumber,goal,get SETS(){return SETS},get C(){return C},byId,get ui(){return ui},get st(){return st},get D(){return D}}}');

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

  // Words and numbers: meet, recognise, produce, use. Only producing on a later day counts as learned.
  st.cards = {}; st.days = {};
  const words = T.SETS.find(s => s.k === 'v'), nums = T.SETS.find(s => s.k === 'n'), w0 = words.ids[0], n0 = nums.ids[0];
  const right = () => { while (T.ui.i < T.ui.q.length) { const [id, k] = T.ui.q[T.ui.i]; k === 'vmeet' ? T.act.next() : ['nsay', 'say', 'hear'].includes(k) ? T.rate(2) : (T.ui.res = { r: 2, o: [] }, T.settle(2)); } };
  T.study(words.id);
  const steps = k => T.ui.q.filter(q => q[1] === k).length;
  assert.deepEqual(['vmeet', 'vpick', 'vtype', 'vuse'].map(steps), [5, 5, 5, 5]);
  T.ui.q.filter(q => q[1] === 'vpick').forEach(q => assert(q[2].includes(q[0]) && new Set(q[2]).size === 4));
  right();
  assert.equal(st.cards[w0].b, 0, 'the first round does not count yet');
  assert.deepEqual(st.days[Object.keys(st.days)[0]].v, [15, 15]);
  assert.equal(T.dueNow().length, 0);
  now += 24 * 36e5;
  assert.deepEqual(T.dueNow().map(q => q[1]), Array(5).fill('vtype'));
  T.act.review(); right();
  assert.equal(st.cards[w0].b, 1, 'typed from memory a day later');
  T.study(words.id); assert.equal(steps('vmeet'), words.ids.length - 5, 'then the rest of the set');
  // Older items that are due join a new set, labelled in the round, when repeated and in the list at the end.
  st.cards[w0].due = now - 1; T.study(nums.id);
  const old = T.ui.q.findIndex(q => q[4]); assert.equal(T.ui.q[old][0], w0); assert.equal(T.ui.q.filter(q => q[4]).length, 1);
  T.ui.i = old; assert(T.V.practise().includes('From before'));
  T.ui.res = { r: 0, o: [] }; T.settle(0); assert.equal(T.ui.q.at(-1)[4], 1);
  T.ui.i = 0; assert(!T.V.practise().includes('From before'));
  T.ui.i = T.ui.q.length; assert.equal(T.V.practise().split('From before').length, 2);
  T.study(nums.id); assert.deepEqual(['vmeet', 'vpick', 'nsay', 'nhear'].map(steps), [5, 5, 5, 5]);
  st.cards[n0] = { b: 2, t: now, due: now - 1 }; T.ui.q = [[n0, 'nhear']]; T.ui.i = 0; T.ui.res = { r: 0, o: [] }; T.settle(0);
  assert.equal(st.cards[n0].b, 1); assert.deepEqual(T.ui.q[1], [n0, 'nhear', null, 1], 'a miss comes back once');
  T.ui.res = { r: 0, o: [] }; T.settle(0); assert.equal(T.ui.q.length, 2);
  // A missed grammar drill and an early right answer.
  st.cards['g1-0'] = { b: 1, t: now, due: now + 9e8 }; T.ui.q = [['g1-0', 'drill']]; T.ui.i = 0; T.ui.res = { r: 2, o: [] }; T.settle(2);
  assert.equal(st.cards['g1-0'].b, 1, 'early practice changes nothing for drills either');
  delete st.cards['g1-0']; T.ui.q = [['g1-0', 'drill']]; T.ui.i = 0; T.ui.res = { r: 2, o: [] }; T.settle(2);
  assert.equal(st.cards['g1-0'].b, 0, 'a first right answer waits for a later day');
  // Two phones: the larger count wins.
  st.days = { '2026-01-01': { v: [5, 2] } }; T.merge({ days: { '2026-01-01': { v: [3, 3], n: [1, 1] } } });
  assert.deepEqual(st.days['2026-01-01'], { v: [5, 3], n: [1, 1] });
  // The data: every word in a set has an example with one marked word, and every number reads back.
  const seen = new Set();
  T.SETS.forEach(s => { assert(s.k === 'y' || s.ch >= 1 && s.ch <= 12 && T.C[s.ch - 1].lv === s.lv, s.id); s.ids.forEach(id => { assert(!seen.has(id), id); seen.add(id); const x = T.byId[id];
    if (s.k !== 'n') { assert(x.x && x.po && x.en, id); [x.x.sp, x.x.wr].forEach(t => assert.equal(t.split('*').length, 3, t)); assert(T.goal(id, 'vuse')[0]); }
    else assert(T.sameNumber(x, x.d), id); }); });
  assert(T.sameNumber({ d: '2:30' }, '14.30') && T.sameNumber({ d: '3,50 €' }, '3.50') && !T.sameNumber({ d: '2:30' }, '3:30'));
  assert(T.C.every(c => T.lessons(c).some(l => l.set)), 'every chapter opens a set');
  // Grammar: guess, rule, then six exercises; later rounds skip the first two.
  st.cards = {}; T.grammar(16);
  assert.deepEqual(T.ui.q.map(q => q[1]), ['guess', 'rule', ...Array(6).fill('drill')]);
  T.act.skip(); T.act.skip(); right(); assert.equal(st.cards['g16-0'].b, 0);
  T.grammar(16); assert.equal(T.ui.q.length, 6);
  assert.deepEqual(T.GT.map(c => c.i), T.GT.map((_, i) => i + 1));
  [...T.GT.map(c => c.g.t), ...T.C.map(c => c.p.t)].forEach(t => assert(!/[áâãàéêíóôõúç]|^(O|Os|As|Um|Uma) /i.test(t), 'titles are in English: ' + t));
  T.GT.forEach(c => { assert(c.cat && c.drills.length === 6 && T.C[(c.ch || c.i) - 1].lv === c.lv, c.g.t); assert(c.g.x.split('*').length % 2, c.g.t);
    c.drills.forEach(d => assert(d.q.split('___').length === 2 && d.a.length && d.en, d.q)); });
  st.cards = {}; st.days = {};

  // Achievements: the first look only takes note, a new tier shows once, and days needn't be in a row.
  assert.deepEqual(T.fresh(), []);
  T.D.s.slice(0, 10).forEach(s => st.cards[s.id] = { b: 1, t: now, due: now });
  assert.deepEqual(T.fresh().map(x => [x.id, x.tier]), [['say', 1]]); assert.deepEqual(T.fresh(), []);
  st.days = Object.fromEntries(['2026-01-01', '2026-01-02', '2026-01-20', '2026-02-01', '2026-02-02'].map((d, i) => [d, { s: [5, 4], k: [i * 3, 0] }]));
  assert.deepEqual(T.fresh().map(x => x.id), ['days', 'back']);
  T.achievements().forEach(a => assert(a.steps.every((s, i) => !i || s > a.steps[i - 1]), a.id));
  assert(!/undefined|NaN/.test(T.V.stats()), 'charts with data');
  st.cards = {}; st.days = {};

  // Verbs: the words around a form decide what it is.
  const an = (line, i) => { const a = T.analyse(line, i); return a && T.VB.v[a.v].w + ' ' + a.c; };
  assert.equal(an('En voi puhua nyt.', 1), 'voida n'); assert.equal(an('Voi on jääkaapissa.', 0), null); assert.equal(an('Voi ei! Unohdin lompakkoni!', 0), null);
  assert.equal(an('Miten nyt voi yhtäkkii sataa?', 4), 'sataa f'); assert.equal(an('Syksyllä sataa paljon.', 1), 'sataa p3');
  assert.equal(an('Avaa suu, kiitos.', 0), 'avata k2'); assert.equal(an('Voitsä kertoo mulle, mitä tapahtu?', 1), 'kertoa F'); assert.equal(an('Mä en nukkunu hyvin.', 2), 'nukkua pt');
  assert.equal(an('Se riippuu säästä.', 2), null); assert.equal(an('Kuuluuko sähkö vuokraan?', 2), null);
  assert.equal(an('Ota kengät pois.', 0), 'ottaa k2'); assert.equal(an('Se ei vastaa puhelimeen.', 2), 'vastata n');
  // Every tappable word has a meaning, every verb an explanation and a table, and saving works like a card that syncs.
  const text = [...T.D.s.map(s => s.sp), ...T.D.w.filter(w => w.x).map(w => w.x.sp), ...T.C.flatMap(c => c.lines.map(l => l.sp))].map(t => t.replace(/\*/g, ''));
  const key = w => w.toLowerCase().replace(/[^\p{L}\p{N}-]/gu, ''), forms = new Set(T.D.w.flatMap(w => [w.w, ...(w.x ? [w.x.sp, w.x.wr].map(t => t.match(/\*(.+)\*/)[1]) : [])]).map(key)), none = new Set();
  text.forEach(t => t.split(' ').forEach((w, i) => { const a = T.analyse(t, i); if (a) { const x = T.formText(a) + T.formTable(a.v); assert(!/undefined|NaN/.test(x) && T.formText(a).length > 6, t + ' ' + w + ' ' + T.formText(a)); } else if (key(w) && !T.GL[key(w)] && !T.VB.gl[key(w)] && !forms.has(key(w))) none.add(key(w)); }));
  assert.deepEqual([...none], []);
  // Every picture belongs to a sentence or word that exists, and every drawing is used.
  Object.entries(T.PIC.of).forEach(([id, n]) => { assert(T.byId[id], id); n.split(' ').forEach(x => assert(T.PIC.art[x], x)); });
  assert.deepEqual(Object.keys(T.PIC.art).filter(n => !Object.values(T.PIC.of).some(v => v.split(' ').includes(n))), []);
  assert(!Object.values(T.PIC.art).some(b => /<script|\son\w+=|href="(?!#)/i.test(b)));
  // YKI tasks: every word can be tapped, answers are marked, drafts and results are kept.
  const parts = t => [t.t, t.x, t.task, t.model, t.intro, ...(t.ln || []).map(x => x[1]), ...(t.q || []).flatMap(q => [q[0], ...q[1], q[2]]), ...(t.it || []).flatMap(x => t.k === 's' ? [x[0], x[2]] : [x[0], x[1], x[3]])].filter(Boolean).flatMap(x => x.split(/\n+/));
  T.YK.forEach(t => parts(t).forEach(p => p.split(' ').forEach((w, i) => { const a = T.analyse(p, i), k = key(w); if (a) assert(T.formText(a).length > 6 && !/undefined/.test(T.formText(a)), p + ' / ' + w + ' ' + a.c); else if (k && !/^[\d-]+$/.test(k) && !T.GL[k] && !T.VB.gl[k] && !forms.has(k)) none.add(k); })));
  assert.deepEqual([...none], []);
  T.YK.forEach(t => { if (t.q) t.q.forEach(q => assert(q[1].length === new Set(q[1]).size && q[2], q[0])); else assert(t.ck.length >= 4 && t.ck.length <= 5, t.id);
    T.openTask(t.id); assert(!/undefined|NaN/.test(T.V.yt()), t.id); ['prep', 'line', 'talk', 'rev', 'end'].forEach(p => { if ('sdto'.includes(t.k) && (p !== 'line' || t.k === 'd')) { T.ui.ph = p; T.ui.sec = 60; T.ui.till = Date.now() + 9000; assert(!/undefined|NaN/.test(T.V.yt()), t.id + p); } }); });
  T.openTask('r1'); T.act.ycheck(); assert(!T.ui.done, 'answer everything first');
  T.ui.ans = { 0: 0, 1: 0, 2: 1, 3: 0, 4: 2 }; T.act.ycheck(); assert.equal(T.ui.right, 3); assert.equal(st.cards['yk-r1'].b, 3); assert(T.V.yt().includes('3 of 5 right'));
  assert.deepEqual(st.days[Object.keys(st.days).at(-1)].r, [5, 3]);
  T.openTask('w1'); T.ui.text = 'Moi Veera, mä muutin uuteen asuntoon.'; T.act.ymodel(); assert(T.ui.done && T.V.yt().includes('A model answer')); T.ui.ticks = [true, false, true]; T.act.yfin(); assert.equal(st.cards['yk-w1'].b, 2);
  assert.deepEqual([T.ui.v, T.ui.k], ['learn', 'y']); assert(!/undefined|NaN/.test(T.V.learn()));
  st.days = {};
  st.cards = {}; delete st.gone; st.cards['sv-' + w0] = { b: 1, t: now, due: now + 9e9 }; st.cards['sv-' + a.id] = { b: 1, t: now + 1, due: now + 9e9 };
  assert.deepEqual(T.allSaved(), [a.id, w0]); assert.equal(T.dueNow().length, 0); T.practiseSaved(); assert.equal(T.ui.q.length, 4);
  T.merge({ cards: { ['sv-' + w0]: { b: 0, t: now + 5, due: 0 } } }); assert.deepEqual(T.allSaved(), [a.id], 'removed on another phone');
  st.cards = {}; delete st.gone; st.days = {};

  // A finished chapter is celebrated once, with its numbers, and its postcard opens again from Progress.
  const c1 = T.C[0]; T.lessons(c1).forEach(l => l.ids ? l.ids.forEach(id => st.cards[id] = { b: 0, t: now, due: now + 9e9 }) : ['mix', 'turn'].includes(l.k) || l.set || l.gr || (st.cards['les-1-' + l.k] = { b: 1, t: now, due: now + 9e9 }));
  const last = () => { T.lesson(c1, T.lessons(c1).find(l => l.k === 'turn')); T.ui.i = T.ui.q.length; return T.V.practise(); };
  const party = last(); assert(party.includes('Chapter 1 finished') && party.includes('Terveisiä Helsingistä!') && !/undefined|NaN/.test(party));
  assert(party.includes(`data-up="${c1.s.length}"`) && st.cards['les-1-done']);
  T.act.onward(); assert(!T.V.practise().includes('Chapter 1 finished')); assert(!last().includes('Chapter 1 finished'), 'only once');
  T.C.forEach(c => { T.ui.c = c.i; assert(!/undefined|NaN/.test(T.V.fin()), c.t); });
  st.cards = {}; st.days = {};

  assert(!/<canvas|OffscreenCanvas|createElement\('canvas/.test(html + fs.readFileSync(path.join(www, 'vendor.js'), 'utf8')), 'a canvas turned the screen white on his phone');

  // The phone writes numbers as digits; they count as the words he was meant to say.
  [[1, 'yks', 'yksi'], [25, 'kakskytviis', 'kaksikymmentäviisi'], [38, 'kolkytkaheksan', 'kolmekymmentäkahdeksan'], [17, 'seittemäntoista', 'seitsemäntoista'], [100, 'sata', 'sata'], [450, 'neljäsataaviiskyt', 'neljäsataaviisikymmentä'], [2000, 'kakstuhatta', 'kaksituhatta']]
    .forEach(([n, sp, wr]) => assert.deepEqual([T.fiNum(n, 0), T.fiNum(n)], [sp, wr]));
  T.LRN.n.filter(s => ['ten', 'teens', 'tens', 'between', 'hundreds'].includes(s.id)).forEach(s => s.i.forEach(x => { assert.equal(T.fiNum(+x.d), x.wr); assert.equal(T.fiNum(+x.d, 0), x.sp); }));
  const hears = (id, kind, ...heard) => { T.ui.q = [[id, kind]]; T.ui.i = 0; T.ui.v = 'practise'; T.ui.lis = true; T.ui.said = null; window.nativeHeard('', heard); return T.ui.said.r; };
  const sid = t => T.D.s.find(s => s.sp === t).id;
  assert.equal(hears(sid('Yks kahvi, kiitos.'), 'say', '1 kahvi kiitos'), 2); assert.equal(hears(sid('Yks kahvi, kiitos.'), 'say', '2 kahvia kiitos'), 0);
  assert.equal(hears(sid('Mulla on kolme kissaa.'), 'say', 'mulla on 3 kissaa'), 2);
  assert.equal(hears('n-ten-1', 'nsay', '1'), 2); assert.equal(hears('n-ten-1', 'nsay', 'yks'), 2); assert.equal(hears('n-ten-1', 'nsay', 'yksi'), 2); assert.equal(hears('n-ten-1', 'nsay', '2'), 0);
  assert.equal(hears('n-clock-1', 'nsay', 'puoli 3'), 2); assert.equal(hears('n-clock-1', 'nsay', '2.30'), 2); assert.equal(hears('n-clock-1', 'nsay', 'puoli 2'), 0);
  assert.equal(hears('n-prices-2', 'nsay', '3,50 €'), 2); assert.equal(hears('n-thousands-1', 'nsay', '1 200'), 2); assert.equal(hears('n-between-1', 'nsay', '25'), 2);
  T.D.s.concat(T.D.w.filter(w => w.x).map(w => w.x)).forEach(s => { const t = s.sp.replace(/\*/g, ''); if (/(^| )(yks|kaks|kolme|neljä|viis|kuus|kymmenen)( |$)/i.test(t)) { const d = t.replace(/(^| )(yks|kaks|kolme|neljä|viis|kuus|kymmenen)(?= |$)/gi, (_, a, w) => a + { yks: 1, kaks: 2, kolme: 3, neljä: 4, viis: 5, kuus: 6, kymmenen: 10 }[w.toLowerCase()]); assert.equal(T.inWords(d, [t]).toLowerCase().replace(/[.,?!]/g, ''), t.toLowerCase().replace(/[.,?!]/g, ''), t); } });

  // The chart's daily totals: learning and reviews are kept from now on, and don't count as practice.
  st.cards = { [w0]: { b: 0, t: now, due: now - 1 }, [n0]: { b: 1, t: now, due: now + 9e8 } }; st.days = { '2026-01-01': { k: [3, 0], v: [2, 2] } };
  T.ui.q = [[w0, 'vtype']]; T.ui.i = 0; T.ui.res = { r: 0, o: [] }; T.settle(0);
  const today = st.days[Object.keys(st.days).at(-1)]; assert.deepEqual(today.k, [1, 1]); assert.equal(today.d.length, 2);
  const g = T.graph(); assert.deepEqual(g.rows[0].slice(1), [3, undefined, undefined]); assert.deepEqual(g.rows[1].slice(1, 3), [1, 1]);
  assert(T.growth().includes('start later')); st.days = { a: { k: [1, 1], d: [2, 0] } }; assert.equal(T.activeDays().length, 0, 'opening the app is not practice');
  st.cards = {}; st.days = {};

  // Level check: one slip in a level is forgiven, two are not.
  const ans = ok => { const [id, o] = T.ui.q[T.ui.i]; T.answer(o ? (ok ? o.indexOf(T.D.s.find(s => s.id === id).en) : 'no') : ok ? 'yes' : 'no'); };
  T.check(); ans(false); ans(true); ans(true); assert(!T.ui.done);
  ans(true); ans(false); ans(false); assert.equal(T.ui.done, 2);
  T.check(); for (let i = 0; i < 18; i++) ans(i % 3 !== 0); assert.equal(T.ui.done, 6);

  for (const v of ['route', 'stats', 'words', 'practise', 'learn', 'ach', 'saved']) { T.ui.q = null; assert(!/undefined|NaN/.test(T.V[v]()), v); }
  console.log('ok');
})().catch(e => { console.error(e); process.exit(1); });
