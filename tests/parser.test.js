// Run with: node tests/parser.test.js
// Checks the parser on the export formats WhatsApp produces, and runs the
// stats over the demo chat. No dependencies.
const assert = require('assert');
const P = require('../js/parser.js');
const S = require('../js/stats.js');
const D = require('../js/demo.js');
const L = '‎';
let passed = 0;
function test(name, fn) { fn(); passed++; console.log('ok -', name); }

test('Android, US English, 12-hour clock, multi-line, media, deleted, edited', () => {
  const r = P.parse([
    '12/31/23, 11:58 PM - Messages and calls are end-to-end encrypted. Tap to learn more.',
    '12/31/23, 11:59 PM - Marco: happy new year almost!!',
    '1/1/24, 12:00 AM - Giulia: HAPPY NEW YEAR',
    '1/1/24, 12:01 AM - ‪+44 7700 900123‬: <Media omitted>',
    '1/1/24, 12:02 AM - Marco: line one', 'line two',
    '1/1/24, 12:05 AM - Giulia: This message was deleted',
    '1/1/24, 12:06 AM - Marco: fixed it <This message was edited>'
  ].join('\n'), { fileName: 'WhatsApp Chat with The Squad.txt' });
  assert.strictEqual(r.dateOrder, 'mdy');
  assert.strictEqual(r.clock12, true);
  assert.strictEqual(r.groupName, 'The Squad');
  assert.deepStrictEqual(r.members, ['Marco', 'Giulia', '+44 7700 900123']);
  assert.strictEqual(r.messages.length, 6);
  assert.strictEqual(r.messages[3].text, 'line one\nline two');
  assert.strictEqual(r.messages[2].type, 'media');
  assert.strictEqual(r.messages[4].type, 'deleted');
  assert.ok(r.messages[5].edited);
  assert.strictEqual(new Date(r.messages[1].t).getUTCHours(), 0);
});

test('Android, Italian, 24-hour clock, system lines skipped', () => {
  const r = P.parse([
    '31/12/23, 23:58 - I messaggi e le chiamate sono crittografati end-to-end.',
    '31/12/23, 23:59 - Marco: auguri raga',
    '01/01/24, 00:01 - Luca: <Media omessi>',
    '01/01/24, 00:02 - Luca: Questo messaggio è stato eliminato',
    '01/01/24, 00:03 - Marco ha aggiunto Sofia',
    '13/01/24, 15:15 - Sofia: ciao a tutti'
  ].join('\n'), { fileName: 'Chat WhatsApp con Classe 4B.txt' });
  assert.strictEqual(r.dateOrder, 'dmy');
  assert.strictEqual(r.groupName, 'Classe 4B');
  assert.deepStrictEqual(r.members, ['Marco', 'Luca', 'Sofia']);
  assert.deepStrictEqual(r.messages.map(m => m.type), ['text', 'media', 'deleted', 'text']);
});

test('iPhone, group notices from the group name are not a member', () => {
  const r = P.parse([
    `${L}[31/12/2023, 23:58:01] The Squad: ${L}Messages and calls are end-to-end encrypted.`,
    `${L}[31/12/2023, 23:58:01] The Squad: ${L}Marco created group “The Squad”`,
    '[31/12/2023, 23:59:12] Marco: happy new year',
    `${L}[01/01/2024, 00:00:03] Giulia: ${L}image omitted`,
    `${L}[01/01/2024, 00:00:09] Giulia: ${L}sticker omitted`,
    `${L}[01/01/2024, 00:03:00] Marco: ${L}<attached: 00000012-AUDIO-2024-01-01-00-03-00.opus>`,
    `${L}[01/01/2024, 00:04:00] Marco: ${L}Missed voice call`,
    `${L}[01/01/2024, 00:06:00] The Squad: ${L}Luca left`
  ].join('\n'));
  assert.deepStrictEqual(r.members, ['Marco', 'Giulia']);
  assert.strictEqual(r.groupName, 'The Squad');
  assert.deepStrictEqual(r.messages.map(m => m.sub || m.type), ['text', 'photo', 'sticker', 'audio']);
});

test('iPhone one-to-one chat keeps the other person', () => {
  const r = P.parse([
    `[05/02/24, 10:00:00] Marco: ${L}I messaggi e le chiamate sono crittografati end-to-end.`,
    '[05/02/24, 10:00:05] Marco: ciao',
    '[05/02/24, 10:01:00] Io: ehi'
  ].join('\n'));
  assert.deepStrictEqual(r.members, ['Marco', 'Io']);
  assert.strictEqual(r.messages.length, 2);
});

test('group renames: English, Italian, "You", names with colons', () => {
  const r = P.parse([
    '03/11/25, 18:02 - Marco created group "Compiti 4B"',
    '03/11/25, 18:03 - Marco: ciao',
    '12/01/26, 10:00 - Giulia changed the subject from "Compiti 4B" to "Ex compiti"',
    '02/05/26, 12:00 - You changed the group name to "CALCETTO: GIOVEDÌ"',
    '09/09/26, 20:00 - Marco ha cambiato l\'oggetto da "CALCETTO: GIOVEDÌ" a "Crew"',
    '01/11/26, 20:00 - Hai cambiato il nome del gruppo in "The Crew"',
    '01/11/26, 20:01 - Giulia: top'
  ].join('\n'));
  assert.deepStrictEqual(r.members, ['Marco', 'Giulia']);
  assert.deepStrictEqual(r.events.map(e => e.type + ':' + e.by + ':' + e.to), [
    'created:Marco:Compiti 4B', 'rename:Giulia:Ex compiti', 'rename:You:CALCETTO: GIOVEDÌ', 'rename:Marco:Crew', 'rename:You:The Crew']);
  assert.strictEqual(r.groupName, 'The Crew');
  const st = S.compute(r, { year: 2026 });
  assert.deepStrictEqual(st.names.items.map(i => i.name), ['Compiti 4B', 'Ex compiti', 'CALCETTO: GIOVEDÌ', 'Crew', 'The Crew']);
  assert.strictEqual(st.names.changes, 4);
});

test('every "omitted" media placeholder counts as media, never as a word', () => {
  const lines = [];
  const kinds = ['image omitted', 'sticker\u00a0omitted', 'video note omitted', '<View once message omitted>', 'immagine omessa',
    'sticker omesso', 'videomessaggio omesso', 'GIF omessa', 'event omitted', '<Media omessi>'];
  for (let i = 0; i < 40; i++) {
    const who = i % 2 ? 'Marco' : 'Giulia';
    lines.push(`[0${1 + (i % 9)}/03/2026, 1${i % 10}:0${i % 10}:00] ${who}: ${L}${kinds[i % kinds.length]}`);
    lines.push(`[0${1 + (i % 9)}/03/2026, 1${i % 10}:0${i % 10}:30] ${who}: raga stasera pizza`);
  }
  const r = P.parse(lines.join('\n'));
  assert.strictEqual(r.messages.filter(m => m.type === 'media').length, 40);
  const st = S.compute(r, { year: 2026 });
  assert.ok(!st.topWords.some(w => /omitted|omess/.test(w.w)), 'placeholder leaked into words');
  assert.ok(!st.signature.some(x => /omitted|omess/.test(x.w)), 'placeholder leaked into signature words');
  assert.strictEqual(P.classify('that part got omitted from the movie because it was too long and boring honestly lol').type, 'text');
});

test('ambiguous dates are read in chronological order', () => {
  const r = P.parse(['01/02/24, 10:00 - A: one', '02/02/24, 10:00 - B: two', '03/02/24, 10:00 - A: three'].join('\n'));
  assert.strictEqual(r.messages.length, 3);
  assert.ok(r.messages[0].t < r.messages[2].t);
});

test('stats on the demo chat', () => {
  const d = D.build();
  const r = P.parse(d.text, { fileName: d.fileName });
  assert.strictEqual(r.groupName, 'The Crew 🛶');
  const st = S.compute(r, { year: 2026 });
  assert.ok(st.total > 5000);
  assert.strictEqual(st.yappers[0].m.short, 'Marco');
  assert.strictEqual(st.voids[0].m.short, 'Luca');
  assert.strictEqual(st.comedians[0].m.short, 'Giulia');
  assert.strictEqual(st.monologue.m.short, 'Marco');
  assert.ok(st.signature.length >= 5);
  assert.ok(S.isLaughTok('ahahahah') && S.isLaughTok('lmaooo') && !S.isLaughTok('aha'));
});

console.log(`\n${passed} tests passed`);
