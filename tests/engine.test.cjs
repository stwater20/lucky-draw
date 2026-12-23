const test = require('node:test'), a = require('node:assert/strict'), { createHash } = require('node:crypto'), L = require('../engine.js');
const real = s => createHash('sha256').update(s, 'utf8').digest('hex');
const AT = '2027-01-22T19:00:00+08:00', SEED = '00112233445566778899aabbccddeeff';
const crowd = (n, depts = ['業務部', '工程部', '行政部']) => Array.from({ length: n }, (_, i) => ({ id: i + 1, name: `同仁${i + 1}`, dept: depts[i % depts.length], no: `E${i + 1}`, off: false }));
const prize = (id, qty, extra) => ({ id, name: id, item: '', sponsor: '', qty, batch: qty, repeat: false, noDepts: [], ...extra });
const event = (n = 30, prizes = [prize('三獎', 3), prize('頭獎', 1)], options) => L.createEvent({ name: '測試尾牙', people: crowd(n), prizes, seed: SEED, options });
const played = () => {
  const s = event(30, [prize('三獎', 4, { batch: 2 }), prize('二獎', 2, { noDepts: ['業務部'] }), prize('加碼', 1, { repeat: true })]);
  s.audience = '８８ 6 發';
  L.draw(s, '三獎', { at: AT }); L.draw(s, '三獎', { at: AT });
  L.markAbsent(s, 2, s.draws[1].winners[0], AT); L.draw(s, '三獎', { at: AT });
  L.draw(s, '二獎', { at: AT }); L.undo(s, AT); L.draw(s, '二獎', { at: AT }); L.draw(s, '加碼', { at: AT });
  return s;
};
const recordOf = s => JSON.parse(JSON.stringify(L.buildRecord(L.close(s, AT))));

test('SHA-256 matches node:crypto for text, Chinese and every padding boundary', () => {
  a.equal(L.sha256(''), 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');
  for (let n = 0; n <= 200; n++) a.equal(L.sha256('a'.repeat(n)), real('a'.repeat(n)), `length ${n}`);
  for (const s of ['尾牙抽獎', '王小明\t業務部\n', '𠮷野家🍊', 'é', '中'.repeat(21), '中'.repeat(5000), 'x'.repeat(100003)]) a.equal(L.sha256(s), real(s));
});

test('tickets follow the documented encoding', () => {
  a.equal(L.ticket(SEED, '886', 3, 27), real(`LD1\n${SEED}\n3\n27\n886`));
  const got = L.pick(SEED, '', 1, [1, 2, 3, 4, 5], 2).map(x => x.id);
  const by = [1, 2, 3, 4, 5].map(i => [real(`LD1\n${SEED}\n1\n${i}\n`), i]).sort((x, y) => x[0] < y[0] ? -1 : 1).slice(0, 2).map(x => x[1]);
  a.deepEqual(got, by);
  a.deepEqual(L.pick(SEED, '', 1, [5, 3, 1, 4, 2], 2).map(x => x.id), by, 'list order must not matter');
});

test('winners are uniform over people', () => {
  const n = 25, k = 3, rounds = 6000, hits = new Array(n).fill(0), ids = hits.map((_, i) => i + 1);
  for (let r = 0; r < rounds; r++) for (const w of L.pick(real('seed' + r).slice(0, 32), '886', 1 + r % 7, ids, k)) hits[w.id - 1]++;
  const e = rounds * k / n, chi = hits.reduce((s, x) => s + (x - e) ** 2 / e, 0);
  a.ok(chi < 51.2, `chi-square ${chi.toFixed(1)} with 24 degrees of freedom`);
  a.ok(Math.max(...hits) / e < 1.15 && Math.min(...hits) / e > .85, hits.join());
});

test('each position of a batch is uniform too, and draws are independent of each other', () => {
  const ids = [1, 2, 3, 4], first = [0, 0, 0, 0]; let same = 0;
  for (let r = 0; r < 8000; r++) { const s = real('q' + r).slice(0, 32), x = L.pick(s, '', 1, ids, 1)[0].id, y = L.pick(s, '', 2, ids, 1)[0].id; first[x - 1]++; same += x === y; }
  for (const x of first) a.ok(Math.abs(x - 2000) < 160, first.join());
  a.ok(Math.abs(same - 2000) < 160, `repeat rate ${same}`);
});

test('id ranges round-trip and reject nonsense', () => {
  for (const ids of [[], [1], [1, 2, 3], [1, 3, 4, 5, 9], [7, 2, 1]]) a.deepEqual(L.unpackIds(L.packIds(ids)), [...ids].sort((x, y) => x - y));
  a.equal(L.packIds([1, 2, 3, 5, 7, 8]), '1-3,5,7-8');
  for (const bad of ['1-', 'a', '5-2', '1,,2', '1-9999999', null]) a.throws(() => L.unpackIds(bad));
});

test('past winners, departments, excluded people and quantities are respected', () => {
  const s = event(12, [prize('三獎', 5, { batch: 2 }), prize('二獎', 9, { noDepts: ['業務部', '工程部'] }), prize('加碼', 12, { repeat: true })]);
  s.people[0].off = true;
  const x = L.draw(s, '三獎', { at: AT }), y = L.draw(s, '三獎', { at: AT }), z = L.draw(s, '三獎', { at: AT });
  a.deepEqual([x, y, z].map(d => d.count), [2, 2, 1]);
  const all = [x, y, z].flatMap(d => d.winners); a.equal(new Set(all).size, 5); a.ok(!all.includes(1));
  a.throws(() => L.draw(s, '三獎', { at: AT }), { code: 'full' });
  const w = L.draw(s, '二獎', { at: AT }), rest = s.people.filter(p => p.dept === '行政部' && !all.includes(p.id)).map(p => p.id);
  a.deepEqual([...w.winners].sort((p, q) => p - q), rest); a.ok(L.remaining(s, s.prizes[1]) > 0);
  a.throws(() => L.draw(s, '二獎', { at: AT }), { code: 'empty' });
  const r = L.draw(s, '加碼', { at: AT }); a.equal(r.count, 11, 'everyone but the excluded person');
  a.throws(() => L.draw(s, '不存在', { at: AT }), { code: 'prize' });
});

test('absence frees one place, keeps the record and bars the person unless the event allows them back', () => {
  for (const back of [false, true]) {
    const s = event(6, [prize('三獎', 2), prize('頭獎', 1, { batch: 1 })], { absentBack: back }), d = L.draw(s, '三獎', { at: AT }), gone = d.winners[0];
    a.ok(L.markAbsent(s, 1, gone, AT)); a.ok(!L.markAbsent(s, 1, gone, AT)); a.ok(!L.markAbsent(s, 1, 999, AT));
    a.equal(L.remaining(s, s.prizes[0]), 1);
    a.ok(L.canReturn(s, 1, gone)); a.ok(L.cancelAbsent(s, 1, gone, AT)); a.equal(L.remaining(s, s.prizes[0]), 0); a.ok(L.markAbsent(s, 1, gone, AT));
    const again = L.draw(s, '三獎', { at: AT }); a.equal(again.count, 1); a.ok(!d.winners.includes(again.winners[0]), 'never the same prize twice');
    a.ok(!L.canReturn(s, 1, gone), 'too late once the place is filled');
    a.equal(L.eligible(s.people, s.draws, s.prizes[1], s.options).includes(gone), back);
    a.deepEqual(d.winners.length, 2); a.ok(L.verify(recordOf(s)).ok);
  }
});

test('undo returns people to the pool, never reuses a draw number and stays in the record', () => {
  const s = event(), d = L.draw(s, '三獎', { at: AT }); L.undo(s, AT);
  a.equal(L.remaining(s, s.prizes[0]), 3); a.equal(L.eligible(s.people, s.draws, s.prizes[0]).length, 30);
  const e = L.draw(s, '三獎', { at: AT }); a.equal(e.number, 2); a.notDeepEqual(e.winners, d.winners);
  L.undo(s, AT); a.equal(L.undo(s, AT), null); a.equal(s.draws.length, 2); a.equal(s.log.filter(x => x.type === 'undo').length, 2);
  a.ok(L.verify(recordOf(s)).ok);
});

test('undoing two draws in a row still verifies, because order is recorded', () => {
  const s = event(); L.draw(s, '三獎', { at: AT }); L.draw(s, '頭獎', { at: AT }); L.undo(s, AT); L.undo(s, AT); L.draw(s, '頭獎', { at: AT });
  a.ok(L.verify(recordOf(s)).ok);
});

test('a closed event refuses changes and only then reveals the seed', () => {
  const s = event(); L.draw(s, '三獎', { at: AT }); a.throws(() => L.buildRecord(s), { code: 'open' });
  const r = recordOf(s); a.equal(r.seed, SEED); a.equal(r.commitment, real(SEED));
  a.throws(() => L.draw(s, '頭獎', { at: AT }), { code: 'closed' }); a.equal(L.undo(s, AT), null); a.ok(!L.markAbsent(s, 1, s.draws[0].winners[0], AT));
});

test('an honest record passes every step', () => {
  const r = recordOf(played()), v = L.verify(r); a.ok(v.ok, JSON.stringify(v.first)); a.equal(v.checks.length, 4 + r.draws.length);
  a.ok(L.verify(recordOf(event())).ok, 'an event without draws');
});

test('tampering is found at the right step', () => {
  const cases = {
    winner: [r => { const d = r.draws[0]; d.winners[0] = L.unpackIds(d.eligible).find(i => !d.winners.includes(i)); }, /^第 1 次/],
    'winner order': [r => r.draws[0].winners.reverse(), /^第 1 次/],
    'seed only': [r => { r.seed = 'f'.repeat(32); }, /封存碼/],
    'seed and commitment': [r => { r.seed = 'f'.repeat(32); r.commitment = real(r.seed); }, /^第 1 次/],
    audience: [r => { r.audience = '887'; }, /^第 1 次/],
    'list name': [r => { r.participants[4].name = '某人'; }, /名單指紋/],
    'list removal': [r => { r.participants.pop(); }, /名單指紋/],
    'list with new fingerprint': [r => { r.participants.push({ id: 31, name: '補上', dept: '', no: '', off: false }); r.listFingerprint = L.fingerprint(r.participants); }, /^第 1 次/],
    'eligible set': [r => { const d = r.draws[0]; const quiet = L.unpackIds(d.eligible).find(i => !d.winners.includes(i)); d.eligible = L.packIds(L.unpackIds(d.eligible).filter(i => i !== quiet)); }, /^第 1 次/],
    'eligible set garbage': [r => { r.draws[1].eligible = 'x'; }, /^第 2 次/],
    'draw removed': [r => { r.draws.splice(1, 1); }, /^第 2 次/],
    'hidden undo': [r => { r.draws.find(d => d.undone).undone = null; }, /次/],
    'extra count': [r => { r.draws[0].count = 5; }, /^第 1 次/],
    absence: [r => { r.draws[1].absent[0].id = 999; }, /次/],
    time: [r => { r.draws[0].at = '2027-01-22T23:00:00+08:00'; }, /紀錄碼/],
    format: [r => { delete r.participants; }, /檔案格式/]
  };
  for (const [name, [change, where]] of Object.entries(cases)) {
    const r = recordOf(played()); change(r); r.digest = name === 'time' ? r.digest : L.digest(r);
    const v = L.verify(r); a.ok(!v.ok, name); a.match(v.first.title, where, name); a.ok(v.first.detail);
  }
  for (const junk of [null, 5, [], {}, 'x', { format: 'sectools-lucky-draw', version: 1 }]) a.ok(!L.verify(junk).ok);
});

test('CSV, TSV and pasted names', () => {
  a.deepEqual(L.parseTable('\ufeff姓名,部門\r\n"王, 小明","他說 ""好"""\r\n\r\n李四,\r\n'), [['姓名', '部門'], ['王, 小明', '他說 "好"'], ['李四', '']]);
  a.deepEqual(L.parseTable('A01\t王小明\nA02\t李四'), [['A01', '王小明'], ['A02', '李四']]);
  a.deepEqual(L.parseTable('"跨\n行",x\ny,z'), [['跨 行', 'x'], ['y', 'z']]);
  a.deepEqual(L.parseTable('王小明\r李四\r'), [['王小明'], ['李四']]);
  a.deepEqual(L.parseTable('王小明、李四，張三'), [['王小明'], ['李四'], ['張三']]);
  a.deepEqual(L.parseTable('王小明;業務部\n李四;工程部'), [['王小明', '業務部'], ['李四', '工程部']]);
  a.deepEqual(L.parseTable('5\' 6",x'), [['5\' 6"', 'x']]); a.deepEqual(L.parseTable(''), []);
});

test('columns are guessed with and without a header', () => {
  const g = t => { const { header, name, dept, no } = L.guessColumns(L.parseTable(t)); return [header, name, dept, no]; };
  a.deepEqual(g('員工編號,姓名,部門\n1,王,業務部'), [true, 1, 2, 0]);
  a.deepEqual(g('Name\tDepartment\nAmy\tSales'), [true, 0, 1, -1]);
  a.deepEqual(g('A001,王小明,業務部\nA002,李四,工程部'), [false, 1, 2, 0]);
  a.deepEqual(g('王小明\n李四'), [false, 0, -1, -1]);
  a.deepEqual(g('姓名\n王小明'), [true, 0, -1, -1]);
  const rows = L.parseTable('姓名,部門\n王小明,業務部\n,空白\n李四,'), p = L.toPeople(rows, L.guessColumns(rows), 5);
  a.deepEqual(p.map(x => [x.id, x.name, x.dept]), [[5, '王小明', '業務部'], [6, '李四', '']]);
});

test('Big5, UTF-16 and UTF-8 files decode, workbooks are refused', () => {
  a.deepEqual(L.decode(new Uint8Array([0xa4, 0xfd, 0xa4, 0x70, 0xa9, 0xfa])), { text: '王小明', encoding: 'Big5' });
  a.equal(L.decode(Buffer.from('\ufeff王小明', 'utf16le')).text.replace('\ufeff', ''), '王小明');
  a.deepEqual(L.decode(Buffer.from('王小明')), { text: '王小明', encoding: 'UTF-8' });
  a.throws(() => L.decode(new Uint8Array([0x50, 0x4b, 3, 4])), { code: 'xlsx' });
});

test('duplicates are reported by kind and nobody is dropped', () => {
  const p = [['王小明', '業務部', 'A1'], ['王小明', '工程部', 'A2'], ['李四', '行政部', ''], ['李四', '行政部', ''], ['張三', '行政部', 'A1']].map(([name, dept, no], i) => ({ id: i + 1, name, dept, no }));
  a.deepEqual(L.duplicates(p), { exact: [[3, 4]], sameName: [[1, 2]], sameNo: [[1, 5]] });
});

test('spreadsheet formulas are neutralised and quoting is correct', () => {
  a.equal(L.csvCell('=HYPERLINK("x")'), '"\'=HYPERLINK(""x"")"'); for (const s of ['+1', '-1', '@a', ' =1']) a.ok(L.csvCell(s).startsWith("'"));
  a.equal(L.csvCell('王,小明'), '"王,小明"'); a.equal(L.toCsv([['a', 'b'], [1, null]]), '\ufeffa,b\r\n1,\r\n');
});

test('results keep absent and undone rows apart', () => {
  const rows = L.results(played()), n = k => rows.filter(r => r.status === k).length; a.deepEqual([n('won'), n('absent'), n('undone')], [7, 1, 2]);
});

test('5,000 people draw and verify quickly', () => {
  const s = event(5000, [prize('普獎', 600, { batch: 60 })]), t = performance.now();
  for (let i = 0; i < 10; i++) L.draw(s, '普獎', { at: AT });
  a.ok(JSON.stringify(s).length < 1.5e6); a.ok(L.verify(recordOf(s)).ok); a.ok(performance.now() - t < 6000, `${performance.now() - t} ms`);
});
