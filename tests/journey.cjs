const { chromium } = require('playwright'), a = require('node:assert/strict'), fs = require('node:fs/promises'), L = require('../engine.js');
const URL_ = process.env.TEST_URL || 'http://127.0.0.1:8080/';
(async () => {
  const b = await chromium.launch({ channel: process.env.PW_CHANNEL || undefined }), errs = [];
  const open = async (options = {}) => {
    const c = await b.newContext({ viewport: { width: 1280, height: 860 }, locale: 'zh-TW', timezoneId: 'Asia/Taipei', reducedMotion: 'reduce', acceptDownloads: true, ...options });
    c.setDefaultTimeout(8000);
    c.on('page', p => { p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() === 'error' && errs.push(m.text())); p.on('request', r => { if (/^http/.test(r.url()) && new URL(r.url()).origin !== new URL(URL_).origin) errs.push('external ' + r.url()); }); });
    const p = await c.newPage(); await p.goto(URL_); return p;
  };
  const state = p => p.evaluate(() => JSON.parse(localStorage.getItem('sectools-lucky-draw')));
  const save = async (p, click) => { const w = p.waitForEvent('download'); await click(); const d = await w; return { name: d.suggestedFilename(), text: await fs.readFile(await d.path(), 'utf8'), path: await d.path() }; };
  const phase = (p, x) => p.waitForSelector(`#stage[data-phase=${x}]`);
  const press = async (p, key, next) => { await p.waitForTimeout(720); await p.keyboard.press(key); if (next) await phase(p, next); };
  const importText = async (p, text) => { await p.click('#importPeople'); await p.fill('#paste', text); };
  const addPrize = async (p, name, item, qty, batch) => { if (!await p.isVisible('#dialog #form')) await p.click('#addPrize'); await p.fill('[name=name]', name); await p.fill('[name=item]', item); await p.fill('[name=qty]', String(qty)); await p.fill('[name=batch]', String(batch)); await p.click('#form .primary'); };

  async function wholeEvent() {
    const p = await open();
    a.ok(await p.isVisible('#isDemo')); a.match(await p.innerText('#peopleCount'), /48 人/);
    // 換成自己的名單：重複、同名、HTML、公式開頭
    await p.click('#mine');
    const evil = '<img src=x onerror=alert(1)>', rows = Array.from({ length: 24 }, (_, i) => `同仁${i + 1}\t${['業務部', '工程部'][i % 2]}\tE${i + 1}`);
    await p.fill('#paste', ['姓名\t部門\t工號', ...rows, '同仁1\t業務部\tE1', '同仁2\t行政部\tE99', `${evil}\t業務部\tE50`, '=1+1\t工程部\tE51'].join('\n'));
    a.match(await p.innerText('#map .warn'), /完全相同：同仁1/); a.match(await p.innerText('#map .warn'), /同仁2/);
    await p.check('#dedupe'); await p.click('#use');
    a.match(await p.innerText('#peopleCount'), /^27 人參加$/); a.equal((await state(p)).people.length, 27);
    await p.fill('#search', 'onerror'); a.equal(await p.locator('.person').count(), 1); a.equal(await p.innerText('.person b'), evil); a.equal(await p.locator('#peopleList img').count(), 0); await p.fill('#search', '');
    await p.fill('#search', 'E99'); await p.click('[data-person]'); await p.fill('#search', ''); a.match(await p.innerText('#peopleCount'), /26 人參加，1 人不參加/);
    await p.click('#addPerson'); await p.click('#form .primary'); a.match(await p.innerText('.error'), /請填姓名/); await p.fill('[name=name]', '臨時補上'); await p.fill('[name=dept]', '行政部'); await p.click('#form .primary');
    // 獎項：清空範例、驗證、排序
    await p.click('#mine'); await p.fill('[name=qty]', '0'); await p.click('#form .primary'); a.match(await p.innerText('.error'), /名稱/);
    await p.fill('[name=name]', '頭獎'); await p.click('#form .primary'); a.match(await p.innerText('.error'), /1 到 999/);
    await addPrize(p, '頭獎', '雙人沙發', 1, 1); await addPrize(p, '三獎', '無線吸塵器', 4, 2);
    a.ok(await p.isHidden('#demo')); a.match(await p.innerText('#prizeCount'), /2 項 5 份/);
    await p.focus('.prize:nth-child(2) [data-grip]'); await p.keyboard.press('ArrowUp'); a.deepEqual((await state(p)).prizes.map(x => x.name), ['三獎', '頭獎']);
    const h = await p.locator('.prize:nth-child(1) [data-grip]').boundingBox(), t = await p.locator('.prize:nth-child(2)').boundingBox();
    await p.mouse.move(h.x + 9, h.y + 20); await p.mouse.down(); await p.mouse.move(h.x + 9, t.y + t.height - 8, { steps: 6 }); await p.mouse.up(); a.deepEqual((await state(p)).prizes.map(x => x.name), ['頭獎', '三獎']);
    await p.focus('.prize:nth-child(2) [data-grip]'); await p.keyboard.press('ArrowUp');
    // 大螢幕：封存、現場數字、開獎
    await p.click('#openStage'); await phase(p, 'open'); const sealed = (await p.innerText('#panel .hex')).replace(/\s/g, ''); a.equal(sealed, (await state(p)).commit); a.ok(!(await p.innerText('body')).includes((await state(p)).seed));
    await p.fill('#shout', ' 8  27 61 '); await p.keyboard.press('Enter'); await phase(p, 'idle'); a.match(await p.innerText('#panel'), /三獎[\s\S]*共 4 份，這次抽 2 位/);
    await press(p, 'Space', 'reveal'); let s = await state(p); a.equal(s.audience, '8 27 61'); a.equal(s.draws[0].winners.length, 2); a.equal(await p.locator('.card').count(), 2);
    a.match(await p.textContent('#live'), /三獎　無線吸塵器得獎：/);
    // 活動進行中重新整理，結果不能變
    await p.reload(); a.deepEqual((await state(p)).draws, s.draws); a.equal(await p.locator('.draw li').count(), 2); a.ok(await p.isDisabled('#importPeople')); a.ok(await p.isDisabled('#audience'));
    await p.click('#openStage'); await phase(p, 'reveal'); a.deepEqual(await p.locator('.card').evaluateAll(x => x.map(c => +c.dataset.id)), s.draws[0].winners);
    // 未到場：可取消，再標記，抽第二輪和補抽
    await p.click('.card >> nth=0'); await p.waitForSelector('.card.gone'); await p.click('.card >> nth=0'); await p.waitForSelector('.card.gone', { state: 'detached' }); await p.click('.card >> nth=0'); await p.waitForSelector('.card.gone');
    await press(p, 'Space', 'idle'); a.match(await p.innerText('#panel'), /還有 3 份，這次抽 2 位/); await press(p, 'Space', 'reveal'); await press(p, 'Space', 'idle'); a.match(await p.innerText('#panel'), /補抽[\s\S]*還有 1 份，這次抽 1 位/); await press(p, 'Space', 'reveal'); a.match(await p.innerText('#revealHead'), /補抽/);
    s = await state(p); a.equal(new Set(s.draws.flatMap(d => d.winners)).size, 5); await press(p, 'Space', 'idle'); a.match(await p.innerText('#panel'), /頭獎/); await press(p, 'Space', 'reveal'); await press(p, 'Space', 'end'); a.match(await p.innerText('#panel'), /全部送出[\s\S]*恭喜 5 位/);
    await p.keyboard.press('Escape'); if (await p.isVisible('#stage')) await p.keyboard.press('Escape'); await p.waitForSelector('#stage', { state: 'hidden' });
    // 撤銷要確認，重抽用新的次序
    await p.click('[data-undo]'); await p.click('#cancel'); a.ok(!(await state(p)).draws[3].undone); await p.click('[data-undo]'); await p.click('#confirm'); a.ok((await state(p)).draws[3].undone); await p.click('#drawHere'); s = await state(p); a.equal(s.draws[4].number, 5); a.equal(await p.locator('.draw.undone').count(), 1);
    // 匯出
    const csv = await save(p, () => p.click('#csv')); a.ok(csv.text.startsWith('\ufeff獎項,獎品,姓名')); a.equal(csv.text.trim().split('\r\n').length, 1 + 2 + 2 + 1 + 1 + 1); a.match(csv.text, /未到場/); a.match(csv.text, /已撤銷/);
    await p.click('[data-proof=close]'); a.match(await p.innerText('#modal'), /不能再抽/); const file = await save(p, () => p.click('#confirm')), record = JSON.parse(file.text);
    a.match(file.name, /抽獎紀錄.*\.json$/); const v = L.verify(record); a.ok(v.ok, JSON.stringify(v.first)); a.equal(record.commitment, sealed); a.equal(record.audience, '8 27 61'); a.ok(await p.isDisabled('#drawHere'));
    // 核對畫面：正確、被改過、不是紀錄檔
    const bad = structuredClone(record); bad.draws[0].winners[0] = 1 + bad.draws[0].winners[0] % 20; bad.digest = L.digest(bad);
    await p.click('#openVerify');
    for (const [text, want] of [[file.text, /重算結果全部相同/], [JSON.stringify(bad), /對不起來[\s\S]*第 1 次/], ['{"a":1}', /不是這個工具匯出/], ['oops', /不是這個工具匯出/]]) { await p.setInputFiles('#record', { name: 'r.json', mimeType: 'application/json', buffer: Buffer.from(text) }); await p.waitForFunction(r => new RegExp(r).test(document.querySelector('#verdict').innerText), want.source); }
    await p.click('#close');
    // 下一場：得獎人排除、獎項抽完要重建、封存碼換新
    await p.click('[data-proof=nextEvent]'); await p.click('#confirm'); s = await state(p); a.notEqual(s.commit, sealed); a.equal(s.draws.length, 0); a.equal(s.people.filter(x => x.off).length, 1 + 5); a.equal(s.prizes.length, 0);
    await p.click('#openSettings'); await p.click('#wipe'); await p.click('#confirm'); a.ok(await p.isVisible('#isDemo')); a.match(await p.innerText('#peopleCount'), /48 人/);
    await p.context().close();
  }

  async function filesAndCrowd() {
    const p = await open(); await p.click('#importPeople');
    await p.setInputFiles('#file', { name: 'big5.csv', mimeType: 'text/csv', buffer: Buffer.from([0xa9, 0x6d, 0xa6, 0x57, 0x0d, 0x0a, 0xa4, 0xfd, 0xa4, 0x70, 0xa9, 0xfa, 0x0d, 0x0a]) }); await p.waitForSelector('#use'); a.match(await p.innerText('#fileNote'), /Big5/); a.match(await p.innerText('#map tbody'), /王小明/);
    await p.setInputFiles('#file', { name: 'x.xlsx', mimeType: 'application/zip', buffer: Buffer.from([0x50, 0x4b, 3, 4]) }); await p.waitForFunction(() => /另存成 CSV/.test(document.querySelector('#fileNote').innerText)); a.equal(await p.locator('#use').count(), 0);
    const names = Array.from({ length: 5000 }, (_, i) => `員工${i + 1},部門${i % 40},N${i + 1}`).join('\n');
    await p.setInputFiles('#file', { name: 'all.csv', mimeType: 'text/csv', buffer: Buffer.from('姓名,部門,工號\n' + names) }); await p.waitForFunction(() => /5000 人/.test(document.querySelector('#use')?.innerText)); await p.click('#use');
    const took = await p.evaluate(() => { const t = performance.now(); document.getElementById('drawHere').click(); return performance.now() - t; }); a.ok(took < 1500, `draw from 5,000 took ${Math.round(took)} ms`);
    a.equal((await state(p)).draws[0].winners.length, 10); a.ok(await p.locator('.person').count() <= 40);
    await p.click('#more'); a.equal(await p.locator('.person').count(), 240); await p.reload(); a.equal((await state(p)).people.length, 5000);
    await p.context().close();
  }

  async function audienceWindow() {
    const p = await open({ reducedMotion: 'no-preference' }), s = await p.context().newPage(); await s.setViewportSize({ width: 1920, height: 1080 }); await s.goto(URL_ + '#screen'); await phase(s, 'open'); a.equal(await s.locator('#controls, #stage button').count(), 0, 'no operator controls for the audience');
    await p.waitForFunction(() => /已連線/.test(document.getElementById('openScreen').innerText));
    a.equal(await s.locator('#shout').evaluate(x => x.tagName), 'OUTPUT'); await p.fill('#audience', '66'); await p.press('#audience', 'Tab'); await s.waitForFunction(() => document.getElementById('shout').innerText === '66');
    await p.click('.prize:nth-child(3) [data-next]'); await p.click('#drawHere'); await phase(s, 'spin'); await p.click('#drawHere'); a.equal((await state(p)).draws.length, 1, 'locked while the screen is spinning');
    await phase(s, 'reveal'); a.deepEqual(await s.locator('.card').evaluateAll(x => x.map(c => +c.dataset.id)), (await state(p)).draws[0].winners);
    await s.keyboard.press('Space'); await s.click('.card >> nth=0').catch(() => {}); a.equal((await state(p)).draws.length, 1); a.equal((await state(p)).draws[0].absent.length, 0, 'the audience window never changes the event');
    await p.click('[data-absent] >> nth=0'); await s.waitForSelector('.card.gone'); await p.context().close();
  }

  async function details() {
    const p = await open(); await p.context().grantPermissions(['clipboard-read', 'clipboard-write']);
    // 編輯獎項不能弄丟其他欄位，部門排除要生效
    await p.click('.prize:nth-child(1) [data-edit]'); a.equal(await p.inputValue('[name=item]'), '超商禮券 500 元'); await p.fill('[name=qty]', '6'); await p.fill('[name=batch]', '6'); await p.click('summary'); await p.check('[name=dept][value=工程部]'); await p.click('#form .primary');
    let s = await state(p); a.equal(s.prizes[0].item, '超商禮券 500 元'); a.equal(s.prizes[0].batch, 6); a.deepEqual(s.prizes[0].noDepts, ['工程部']);
    await p.click('#drawHere'); s = await state(p); const dept = new Map(s.people.map(x => [x.id, x.dept])); a.ok(L.unpackIds(s.draws[0].eligible).every(i => dept.get(i) !== '工程部')); a.ok(s.draws[0].winners.length === 6);
    await p.click('#copy'); const text = await p.evaluate(() => navigator.clipboard.readText()); a.match(text, /普獎　超商禮券 500 元/); for (const id of s.draws[0].winners) a.ok(text.includes(s.people.find(x => x.id === id).name));
    // 彩排完清空，換新的封存碼
    await p.click('#openSettings'); await p.fill('[name=name]', '春酒'); await p.selectOption('[name=pace]', 'long'); await p.click('#form .primary'); await p.click('#openSettings'); await p.click('#reset'); await p.click('#confirm');
    const after = await state(p); a.equal(after.draws.length, 0); a.notEqual(after.seed, s.seed); a.equal(after.name, '春酒'); a.equal(after.pace, 'long'); a.deepEqual(after.prizes, s.prizes); a.equal(after.commit, L.sha256(after.seed));
    // 欄位猜錯時自己選，沒有標題列也能匯入
    await p.click('#importPeople'); await p.fill('#paste', '第一桌,甲同學\n第二桌,乙同學'); await p.selectOption('[data-col=name]', '1'); await p.selectOption('[data-col=dept]', '0'); await p.click('#use');
    a.deepEqual((await state(p)).people.map(x => [x.name, x.dept]), [['甲同學', '第一桌'], ['乙同學', '第二桌']]);
    // 存檔壞掉要能開啟
    await p.evaluate(() => localStorage.setItem('sectools-lucky-draw', '{壞掉')); await p.reload(); a.match(await p.innerText('#peopleCount'), /48 人/);
    await p.context().close();
  }

  async function phone() {
    const p = await open({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, reducedMotion: 'no-preference' });
    await p.evaluate(() => { document.documentElement.requestFullscreen = undefined; }); await p.tap('#openStage'); await phase(p, 'open'); await p.tap('[data-stage=go]'); await phase(p, 'idle'); await p.waitForTimeout(300);
    await p.tap('[data-stage=go]'); await phase(p, 'spin'); a.equal((await state(p)).draws.length, 1, 'saved before the reveal'); await p.reload(); a.equal((await state(p)).draws.length, 1); await p.evaluate(() => { document.documentElement.requestFullscreen = undefined; });
    await p.tap('#openStage'); await phase(p, 'reveal'); await p.waitForTimeout(800); await p.tap('.card >> nth=1'); await p.waitForSelector('.card.gone'); await p.waitForTimeout(800); await p.tap('[data-stage=go]'); await phase(p, 'idle'); a.match(await p.innerText('#panel'), /補抽/); await p.waitForTimeout(300);
    await p.tap('[data-stage=go]'); await phase(p, 'spin'); await p.waitForTimeout(500); await p.tap('[data-stage=go]'); await phase(p, 'reveal'); a.equal(await p.locator('.card').count(), 1);
    await p.tap('[data-stage=exit]'); await p.waitForSelector('#stage', { state: 'hidden' }); a.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await p.goto(URL_ + 'guide.html'); a.ok(await p.locator('#field-example a').getAttribute('href')); await p.context().close();
  }

  async function layouts() {
    const long = ['伊斯坦大．馬赫', 'Christine Montgomery-Lin', '歐陽上官司馬諸葛', 'Bartholomew-Alexander Featherstonehaugh', '王心', '林小美'];
    for (const [w, h] of [[1920, 1080], [1280, 720], [1024, 768], [390, 844], [844, 390]]) {
      const p = await open({ viewport: { width: w, height: h } });
      await importText(p, Array.from({ length: 60 }, (_, i) => `${long[i % 6]}${i > 5 ? i : ''}\t很長的部門名稱第${i}組`).join('\n')); await p.click('#use');
      await p.evaluate(() => { const k = 'sectools-lucky-draw', s = JSON.parse(localStorage.getItem(k)); s.prizes = [1, 2, 5, 20, 30].map((n, i) => ({ id: 'p' + i, name: `獎項${n}`, item: '一個名字很長的獎品用來測試版面', qty: n, batch: n, sponsor: '總經理加碼', repeat: true, noDepts: [] })); s.view = { mode: 'open' }; localStorage.setItem(k, JSON.stringify(s)); }); await p.reload();
      await p.evaluate(() => { document.documentElement.requestFullscreen = undefined; }); await p.click('#openStage'); await phase(p, 'open');
      const inside = sel => p.locator(sel).evaluateAll((els, [w, h]) => els.filter(e => { const r = e.getBoundingClientRect(); return r.width && (r.left < -1 || r.right > w + 1 || r.top < -1 || r.bottom > h + 1); }).map(e => e.className + e.id), [w, h]);
      a.deepEqual(await inside('#panel, #panel *, #controls button, #bar'), [], `opening ${w}x${h}`);
      for (const n of [1, 2, 5, 20, 30]) {
        await press(p, n === 1 ? 'Enter' : 'Space', 'idle'); a.deepEqual(await inside('#panel, #panel *'), [], `idle ${n} at ${w}x${h}`); await press(p, 'Space', 'reveal'); a.equal(await p.locator('.card').count(), n);
        const r = await p.evaluate(() => { const c = [...document.querySelectorAll('.card')], b = c.map(x => x.getBoundingClientRect()), hit = b.some((x, i) => b.some((y, j) => j > i && x.left < y.right - 1 && y.left < x.right - 1 && x.top < y.bottom - 1 && y.top < x.bottom - 1)); return { hit, spill: c.filter(x => { const n = x.querySelector('.name'); return n.scrollWidth > n.clientWidth + 1 || x.scrollHeight > x.clientHeight + 2; }).length, size: Math.min(...[...document.querySelectorAll('.name')].map(x => parseFloat(getComputedStyle(x).fontSize))), all: [...document.querySelectorAll('.name')].map(x => [x.textContent, x.style.fontSize, x.clientWidth, x.scrollWidth, x.scrollHeight, x.parentNode.clientHeight].join(' ')) }; });
        a.ok(!r.hit && !r.spill, `${n} cards at ${w}x${h}: ${JSON.stringify(r)}`); if (w > 1000) a.deepEqual(await inside('.card, #revealHead'), [], `${n} cards at ${w}x${h}`); if (w === 1920 && n === 20) a.ok(r.size >= 26, `smallest name ${r.size}px ${r.all.join('\n')}`);
      }
      a.equal(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true); await p.context().close();
    }
  }
  try { for (const part of process.env.ONLY ? [eval(process.env.ONLY)] : [wholeEvent, details, filesAndCrowd, audienceWindow, phone, layouts]) { await part(); console.log('ok', part.name); } a.deepEqual(errs, []); }
  finally { await b.close(); }
})().catch(e => { console.error(e); process.exit(1); });
