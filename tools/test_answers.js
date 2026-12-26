// Checks how typed Finnish is marked (judge in www/index.html). Run: node tools/test_answers.js
const fs = require('fs'), path = require('path'), assert = require('assert');
const html = fs.readFileSync(path.join(__dirname, '..', 'www', 'index.html'), 'utf8');
const a = html.indexOf('const bare='), b = html.indexOf('\n', a), c = html.indexOf('const SAME='), d = html.indexOf('const marks=');
const { judge, why } = eval(`(()=>{${html.slice(a, b)}\n${html.slice(c, d)};return{judge,why}})()`);
const is = (r, text, ...targets) => { const j = judge(text, targets); assert.equal(j.r, r, `${text} / ${targets[0]}: got ${j.r} ${JSON.stringify(j.o)}`); return j.o; };
const S = ['Mä puhun vähän suomee.', 'Minä puhun vähän suomea.'];
is(2, 'mä puhun vähän suomee', ...S);
is(2, 'Minä puhun vähän suomea!', ...S);
is(2, 'puhun vähän suomea', ...S); // no pronoun
is(2, 'mä puhun vähän suomea', ...S); // spoken and written mixed
assert.match(why(is(1, 'mä puhun vahan suomee', ...S)), /dots/);
assert.match(why(is(1, 'Tuli on kiinni', 'Tulli on kiinni.')), /length/);
is(1, 'mä puhun vähän suomeen', ...S);
is(0, 'mä puhun suomee', ...S); // a word missing
is(0, 'mä puhun vähän englantia', ...S);
is(0, 'suomee mä puhun vähän', ...S);
is(0, '', ...S);
is(0, 'puhun', ...S);
is(2, 'Mun pitää mennä', 'Mun pitää mennä.', 'Minun pitää mennä.');
is(0, 'Mä pitää mennä', 'Mun pitää mennä.', 'Minun pitää mennä.');
is(2, 'onko', 'Onks', 'Onko');
is(0, 'en', 'ei');
console.log('ok');
