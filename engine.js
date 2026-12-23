// 抽獎的純邏輯：雜湊、名單解析、抽獎、撤銷、紀錄與核對。瀏覽器與 Node 共用，不碰畫面和網路。
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.LuckyDraw = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /* ---------- SHA-256 ---------- */
  const K = new Uint32Array(64), INIT = new Uint32Array(8), W = new Uint32Array(64);
  (() => {
    const frac = x => ((x - Math.floor(x)) * 4294967296) >>> 0;
    let count = 0;
    for (let n = 2; count < 64; n++) {
      let prime = true;
      for (let f = 2; f * f <= n; f++) if (n % f === 0) { prime = false; break; }
      if (!prime) continue;
      if (count < 8) INIT[count] = frac(Math.sqrt(n));
      K[count++] = frac(Math.cbrt(n));
    }
  })();
  const encoder = new TextEncoder();

  function sha256(text) {
    const src = encoder.encode(text), size = ((src.length + 72) >> 6) << 6;
    const data = new Uint8Array(size), view = new DataView(data.buffer);
    data.set(src);
    data[src.length] = 0x80;
    view.setUint32(size - 8, Math.floor(src.length / 536870912));
    view.setUint32(size - 4, (src.length << 3) >>> 0);
    const h = new Uint32Array(INIT);
    for (let at = 0; at < size; at += 64) {
      for (let i = 0; i < 16; i++) W[i] = view.getUint32(at + i * 4);
      for (let i = 16; i < 64; i++) {
        const x = W[i - 15], y = W[i - 2];
        const s0 = ((x >>> 7) | (x << 25)) ^ ((x >>> 18) | (x << 14)) ^ (x >>> 3);
        const s1 = ((y >>> 17) | (y << 15)) ^ ((y >>> 19) | (y << 13)) ^ (y >>> 10);
        W[i] = (W[i - 16] + s0 + W[i - 7] + s1) | 0;
      }
      let [a, b, c, d, e, f, g, z] = h;
      for (let i = 0; i < 64; i++) {
        const S1 = ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7));
        const t1 = (z + S1 + ((e & f) ^ (~e & g)) + K[i] + W[i]) | 0;
        const S0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10));
        const t2 = (S0 + ((a & b) ^ (a & c) ^ (b & c))) | 0;
        z = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;
      }
      h[0] += a; h[1] += b; h[2] += c; h[3] += d; h[4] += e; h[5] += f; h[6] += g; h[7] += z;
    }
    let out = '';
    for (const word of h) out += word.toString(16).padStart(8, '0');
    return out;
  }

  /* ---------- 文字與名單 ---------- */
  const clean = (value, max = 80) => [...String(value ?? '').normalize('NFC')
    .replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029\ufeff]+/g, ' ').replace(/\s+/g, ' ').trim()].slice(0, max).join('');

  function decode(bytes) {
    const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    if (b[0] === 0x50 && b[1] === 0x4b && b[2] === 3) throw fault('xlsx', '這是 Excel 活頁簿。請先在 Excel 另存成 CSV，再匯入一次。');
    if (b[0] === 0xd0 && b[1] === 0xcf) throw fault('xlsx', '這是舊版 Excel 檔。請先在 Excel 另存成 CSV，再匯入一次。');
    if (b[0] === 0xff && b[1] === 0xfe) return { text: new TextDecoder('utf-16le').decode(b), encoding: 'UTF-16' };
    if (b[0] === 0xfe && b[1] === 0xff) return { text: new TextDecoder('utf-16be').decode(b), encoding: 'UTF-16' };
    try { return { text: new TextDecoder('utf-8', { fatal: true }).decode(b), encoding: 'UTF-8' }; }
    catch { return { text: new TextDecoder('big5').decode(b), encoding: 'Big5' }; }
  }

  function parseTable(input) {
    const text = String(input).replace(/^\ufeff/, '');
    const score = { '\t': 0, ',': 0, ';': 0 };
    let quoted = false, lines = 0;
    for (let i = 0; i < text.length && lines < 12; i++) {
      const c = text[i];
      if (c === '"') quoted = !quoted;
      else if (!quoted && c === '\n') lines++;
      else if (!quoted && c in score) score[c]++;
    }
    const sep = score['\t'] ? '\t' : score[','] >= score[';'] ? ',' : ';';
    const rows = [];
    let row = [], cell = '', open = false, fresh = true;
    const endCell = () => { row.push(clean(cell)); cell = ''; fresh = true; };
    const endRow = () => { endCell(); if (row.some(Boolean)) rows.push(row); row = []; };
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (open) {
        if (c !== '"') cell += c;
        else if (text[i + 1] === '"') { cell += '"'; i++; }
        else open = false;
      } else if (c === '"' && fresh) { open = true; fresh = false; }
      else if (c === sep) endCell();
      else if (c === '\n') endRow();
      else if (c === '\r') { if (text[i + 1] !== '\n') endRow(); }
      else { cell += c; if (c !== ' ') fresh = false; }
    }
    if (cell || row.length) endRow();
    // 一整行用頓號或逗號隔開的姓名，視為一人一格。
    if (rows.length === 1) {
      const names = rows[0].flatMap(x => x.split(/[、，]/)).map(x => clean(x)).filter(Boolean);
      const wide = rows[0].some(x => /[、，]/.test(x)) || (sep === ',' && names.length > 3);
      if (wide && names.length > 1) return names.map(x => [x]);
    }
    return rows;
  }

  const HEAD = {
    name: /^(員工|同仁|中文)?(姓名|名字|名稱)$|^(full ?|employee ?)?name$/i,
    dept: /^(所屬)?(部門|單位|組別|處室|部門名稱|公司|桌次|桌號)$|^(dept|department|team|unit|table)\.?$/i,
    no: /^(員工)?(編號|工號|代號|員編|序號|識別碼|分機)$|^員工代碼$|^(employee ?)?(id|no|number|code)\.?$/i
  };
  function guessColumns(rows) {
    const width = rows.reduce((m, r) => Math.max(m, r.length), 0), first = rows[0] || [];
    const map = { header: false, name: -1, dept: -1, no: -1 };
    for (const key of ['name', 'dept', 'no']) map[key] = first.findIndex(x => HEAD[key].test(x));
    if (map.name >= 0 || (map.dept >= 0 && map.no >= 0)) map.header = true;
    else map.dept = map.no = -1;
    const body = rows.slice(map.header ? 1 : 0, 60), used = new Set([map.name, map.dept, map.no]);
    const stats = Array.from({ length: width }, (_, i) => {
      const v = body.map(r => r[i] || '').filter(Boolean), n = v.length || 1;
      return { i, code: v.filter(x => /^[A-Za-z]{0,4}[-_]?\d+$/.test(x)).length / n, unique: new Set(v).size / n,
        unit: v.filter(x => /(部|處|組|室|課|科|中心|廠|店|隊|團|桌|公司)$/.test(x)).length / n, fill: v.length };
    });
    const pick = (key, test) => {
      if (map[key] >= 0) return;
      const hit = stats.filter(s => s.fill && !used.has(s.i)).filter(test)[0];
      if (hit) { map[key] = hit.i; used.add(hit.i); }
    };
    if (!map.header) { pick('no', s => width > 1 && s.code > .8); pick('dept', s => width > 1 && s.unit > .5); }
    pick('name', () => true);
    if (!map.header) pick('dept', s => s.unique < .7 && s.code < .5 && body.length > 3);
    return map;
  }
  function toPeople(rows, map, startId = 1) {
    let id = startId;
    const people = [];
    for (const r of rows.slice(map.header ? 1 : 0)) {
      const name = clean(r[map.name]);
      if (name) people.push({ id: id++, name, dept: map.dept >= 0 ? clean(r[map.dept], 40) : '', no: map.no >= 0 ? clean(r[map.no], 40) : '', off: false });
    }
    return people;
  }
  function duplicates(people) {
    const group = key => {
      const seen = new Map();
      for (const p of people) { const k = key(p); if (k) (seen.get(k) || seen.set(k, []).get(k)).push(p.id); }
      return [...seen.values()].filter(x => x.length > 1);
    };
    const same = group(p => p.name), byId = new Map(people.map(p => [p.id, p]));
    const exact = group(p => JSON.stringify([p.name, p.dept, p.no]));
    return { exact, sameName: same.filter(g => new Set(g.map(i => JSON.stringify([byId.get(i).dept, byId.get(i).no]))).size > 1),
      sameNo: group(p => p.no).filter(g => new Set(g.map(i => byId.get(i).name)).size > 1) };
  }
  const fingerprint = people => sha256(people.map(p => [p.id, p.name, p.dept, p.no, p.off ? 1 : 0].join('\t')).join('\n'));

  /* ---------- 抽獎 ---------- */
  const fault = (code, message) => Object.assign(new Error(message), { code });
  const ticket = (seed, audience, number, id) => sha256(`LD1\n${seed}\n${number}\n${id}\n${audience}`);
  function pick(seed, audience, number, ids, count) {
    return ids.map(id => ({ id, t: ticket(seed, audience, number, id) }))
      .sort((a, b) => a.t < b.t ? -1 : a.t > b.t ? 1 : a.id - b.id).slice(0, count);
  }
  function packIds(ids) {
    const s = [...ids].sort((a, b) => a - b), out = [];
    for (let i = 0; i < s.length; i++) { const from = s[i]; while (s[i + 1] === s[i] + 1) i++; out.push(from === s[i] ? `${from}` : `${from}-${s[i]}`); }
    return out.join(',');
  }
  function unpackIds(text) {
    if (text === '') return [];
    if (typeof text !== 'string' || !/^\d{1,7}(-\d{1,7})?(,\d{1,7}(-\d{1,7})?)*$/.test(text)) throw fault('format', '可抽名單的格式不正確');
    const out = [];
    for (const part of text.split(',')) {
      const [a, b = a] = part.split('-').map(Number);
      if (b < a || out.length + b - a > 100000) throw fault('format', '可抽名單的格式不正確');
      for (let i = a; i <= b; i++) out.push(i);
    }
    return out;
  }
  const activeAt = (draw, seq) => draw.seq < seq && !(draw.undone && draw.undone.seq < seq);
  function eligible(people, draws, rule, options = {}, seq = Infinity) {
    const won = new Set(), away = new Set(), same = new Set(), barred = new Set(rule.noDepts || []);
    for (const d of draws) if (activeAt(d, seq)) {
      const gone = new Set(d.absent.filter(a => a.seq < seq).map(a => a.id));
      for (const id of d.winners) { (gone.has(id) ? away : won).add(id); if (d.prize.id === rule.id) same.add(id); }
    }
    return people.filter(p => !p.off && !barred.has(p.dept) && !same.has(p.id) && (rule.repeat || !won.has(p.id)) && (options.absentBack || !away.has(p.id))).map(p => p.id);
  }
  function filled(draws, prizeId, seq = Infinity) {
    let n = 0;
    for (const d of draws) if (d.prize.id === prizeId && activeAt(d, seq)) n += d.winners.length - d.absent.filter(a => a.seq < seq).length;
    return n;
  }
  const remaining = (state, prize) => Math.max(0, prize.qty - filled(state.draws, prize.id));
  const latest = state => state.draws.findLast(d => !d.undone) || null;
  const cleanAudience = text => clean(text, 60);

  function newSeed(random) {
    const b = new Uint8Array(16);
    (random || globalThis.crypto).getRandomValues(b);
    return [...b].map(x => x.toString(16).padStart(2, '0')).join('');
  }
  function createEvent({ name = '', people = [], prizes = [], seed, options = {} }) {
    return { v: 1, name: clean(name, 40), people, prizes, options: { absentBack: !!options.absentBack }, seed, commit: sha256(seed), audience: '', draws: [], log: [], seq: 0, startedAt: null, closedAt: null };
  }
  const note = (state, type, at, extra) => { const seq = ++state.seq; state.log.push({ seq, type, at, ...extra }); return seq; };

  function draw(state, prizeId, { count, at }) {
    if (state.closedAt) throw fault('closed', '這一場已經結束，不能再抽。');
    const prize = state.prizes.find(p => p.id === prizeId);
    if (!prize) throw fault('prize', '找不到這個獎項。');
    const left = remaining(state, prize);
    if (!left) throw fault('full', '這個獎項已經抽完。');
    const pool = eligible(state.people, state.draws, prize, state.options);
    if (!pool.length) throw fault('empty', '沒有符合資格的人可以抽。');
    const k = Math.min(count || prize.batch, left, pool.length), number = state.draws.length + 1;
    if (!state.startedAt) { state.startedAt = at; state.audience = cleanAudience(state.audience); }
    const seq = note(state, 'draw', at, { number });
    const record = { number, seq, at, prize: { id: prize.id, name: prize.name, item: prize.item || '', sponsor: prize.sponsor || '', qty: prize.qty, repeat: !!prize.repeat, noDepts: [...prize.noDepts || []] },
      count: k, eligible: packIds(pool), winners: pick(state.seed, state.audience, number, pool, k).map(x => x.id), absent: [], undone: null };
    state.draws.push(record);
    return record;
  }
  function markAbsent(state, number, id, at) {
    const d = state.draws[number - 1];
    if (state.closedAt || !d || d.undone || !d.winners.includes(id) || d.absent.some(a => a.id === id)) return false;
    d.absent.push({ id, seq: note(state, 'absent', at, { number, id }), at });
    return true;
  }
  // 名額還沒補出去、也沒有後續抽獎時才能取消，否則後面的可抽名單會對不起來。
  function canReturn(state, number, id) {
    const d = state.draws[number - 1], a = d?.absent.find(x => x.id === id);
    return !!a && !state.closedAt && !d.undone && !state.draws.some(x => x.seq > a.seq);
  }
  function cancelAbsent(state, number, id, at) {
    if (!canReturn(state, number, id)) return false;
    const d = state.draws[number - 1];
    d.absent = d.absent.filter(a => a.id !== id);
    note(state, 'return', at, { number, id });
    return true;
  }
  function undo(state, at) {
    const d = latest(state);
    if (!d || state.closedAt) return null;
    d.undone = { seq: note(state, 'undo', at, { number: d.number }), at };
    return d;
  }
  function close(state, at) { if (!state.closedAt) { note(state, 'close', at); state.closedAt = at; } return state; }

  /* ---------- 紀錄與核對 ---------- */
  function buildRecord(state) {
    if (!state.closedAt) throw fault('open', '結束本場後才能匯出含種子的紀錄。');
    const record = { format: 'sectools-lucky-draw', version: 1, event: { name: state.name, startedAt: state.startedAt, closedAt: state.closedAt }, commitment: state.commit, seed: state.seed, audience: state.audience,
      options: { absentBack: !!state.options.absentBack }, listFingerprint: fingerprint(state.people),
      participants: state.people.map(p => ({ id: p.id, name: p.name, dept: p.dept, no: p.no, off: !!p.off })), draws: structuredClone(state.draws), log: structuredClone(state.log) };
    record.digest = digest(record);
    return record;
  }
  function digest(record) { const { digest: _, ...rest } = record; return sha256(JSON.stringify(rest)); }

  function verify(record) {
    const checks = [];
    const step = (title, ok, detail) => { checks.push({ title, ok, detail }); if (!ok) throw checks; };
    const result = ok => ({ ok, checks, first: checks.find(c => !c.ok) || null });
    try {
      const r = record, list = r && r.participants, draws = r && r.draws;
      const shaped = r && r.format === 'sectools-lucky-draw' && r.version === 1 && /^[0-9a-f]{32}$/.test(r.seed) && typeof r.audience === 'string' && Array.isArray(list) && Array.isArray(draws) && r.options && typeof r.options === 'object' &&
        list.every(p => p && Number.isInteger(p.id) && ['name', 'dept', 'no'].every(k => typeof p[k] === 'string')) &&
        draws.every(d => d && Number.isInteger(d.seq) && Array.isArray(d.winners) && Array.isArray(d.absent) && d.absent.every(a => a && Number.isInteger(a.id) && Number.isInteger(a.seq)) && (d.undone === null || Number.isInteger(d.undone?.seq)) &&
          d.prize && typeof d.prize.id === 'string' && Number.isInteger(d.prize.qty) && Array.isArray(d.prize.noDepts) && typeof d.eligible === 'string');
      step('檔案格式', !!shaped, shaped ? '是這個工具匯出的抽獎紀錄' : '不是這個工具匯出的抽獎紀錄，或內容已經缺損');
      step('封存碼', sha256(r.seed) === r.commitment, sha256(r.seed) === r.commitment ? '由種子算出的結果和開獎前公布的一致' : '種子算出來的封存碼和紀錄上的不同，種子或封存碼被改過');
      const ids = new Set(list.map(p => p.id)), print = fingerprint(list);
      step('名單指紋', ids.size === list.length && print === r.listFingerprint, ids.size !== list.length ? '名單裡有重複的編號' : print === r.listFingerprint ? `${list.length} 人的內容和順序都沒有變動` : '名單內容和紀錄上的指紋不同，有人被新增、刪除或改過');
      const names = new Map(list.map(p => [p.id, p.name])), who = a => a.map(i => names.get(i) ?? `編號 ${i}`).join('、') || '無';
      let last = 0;
      draws.forEach((d, i) => {
        const title = `第 ${i + 1} 次　${d.prize.name}`;
        if (d.number !== i + 1 || d.seq <= last) step(title, false, '抽獎次序不連續，可能少了一筆');
        last = d.seq;
        const should = eligible(list, draws, d.prize, r.options, d.seq);
        let pool; try { pool = unpackIds(d.eligible); } catch { pool = null; }
        const samePool = !!pool && pool.length === should.length && packIds(pool) === packIds(should);
        if (!samePool) step(title, false, `可抽名單應為 ${should.length} 人，紀錄寫的內容不同`);
        const left = d.prize.qty - filled(draws, d.prize.id, d.seq);
        if (!(Number.isInteger(d.count) && d.count > 0 && d.count <= left && d.count <= should.length)) step(title, false, `這次抽 ${d.count} 位，超過當時剩下的名額`);
        const expect = pick(r.seed, r.audience, d.number, should, d.count).map(x => x.id);
        const same = expect.length === d.winners.length && expect.every((x, n) => x === d.winners[n]);
        if (!same) step(title, false, `重算的得獎人是 ${who(expect)}，紀錄寫的是 ${who(d.winners)}`);
        if (!d.absent.every(a => d.winners.includes(a.id) && a.seq > d.seq)) step(title, false, '未到場的人不在這次的得獎名單裡');
        step(title, true, `${should.length} 人抽 ${d.count} 位，重算結果相同${d.absent.length ? `，${d.absent.length} 位未到場` : ''}${d.undone ? '，這次後來被撤銷' : ''}`);
      });
      step('紀錄碼', digest(r) === r.digest, digest(r) === r.digest ? '檔案內容和結束時相同' : '抽獎結果都對，但時間、贊助或其他欄位在匯出後改過');
      return result(true);
    } catch (e) {
      if (e === checks) return result(false);
      checks.push({ title: '檔案格式', ok: false, detail: '紀錄內容缺損，無法重算' });
      return result(false);
    }
  }

  /* ---------- 匯出 ---------- */
  const csvCell = value => {
    let s = String(value ?? '');
    if (/^[\s]*[=+\-@\t\r]/.test(s)) s = "'" + s;
    return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const toCsv = rows => '\ufeff' + rows.map(r => r.map(csvCell).join(',')).join('\r\n') + '\r\n';
  function results(state) {
    const byId = new Map(state.people.map(p => [p.id, p])), out = [];
    for (const d of state.draws) for (const id of d.winners) {
      const p = byId.get(id), gone = d.absent.some(a => a.id === id);
      out.push({ number: d.number, at: d.at, prize: d.prize, person: p, status: d.undone ? 'undone' : gone ? 'absent' : 'won' });
    }
    return out;
  }

  return { sha256, clean, cleanAudience, decode, parseTable, guessColumns, toPeople, duplicates, fingerprint, ticket, pick, packIds, unpackIds, eligible, filled, remaining, latest,
    newSeed, createEvent, draw, markAbsent, canReturn, cancelAbsent, undo, close, buildRecord, digest, verify, csvCell, toCsv, results };
});
