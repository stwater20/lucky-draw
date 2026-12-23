// 大螢幕。畫面只由 state.view 決定，因此重新整理或另開的觀眾視窗都能接回同一個畫面。
'use strict';
window.BanquetStage = function ({ get, act, audience }) {
  const $ = id => document.getElementById(id), E = window.LuckyDraw, { esc } = window.Banquet;
  const el = $('stage'), root = document.documentElement, table = $('table'), panel = $('panel'), cards = $('cards'), roll = $('roll').firstElementChild, controls = $('controls'), seats = $('seats');
  const PACE = { short: 2400, normal: 5000, long: 8500 };
  let phase = '', visible = false, started = 0, settled = 0, timers = [], awake = 0, reel = 0, current = null, audio = null;
  const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const pace = () => calm() ? 500 : PACE[get().pace] || PACE.normal;
  const later = (fn, ms) => timers.push(setTimeout(fn, ms));
  const stop = () => { timers.forEach(clearTimeout); timers = []; clearTimeout(reel); table.getAnimations({ subtree: true }).forEach(a => a.id === 'spin' && a.cancel()); };

  seats.innerHTML = Array.from({ length: 10 }, (_, i) => { const d = (i * 36 - 90) / 180 * Math.PI; return `<i style="left:${(50 + 33 * Math.cos(d)).toFixed(2)}%;top:${(50 + 33 * Math.sin(d)).toFixed(2)}%"></i>`; }).join('');

  /* ---------- 聲音 ---------- */
  function tone(freq, at, length, level, type = 'sine') {
    const o = audio.createOscillator(), g = audio.createGain();
    o.type = type; o.frequency.value = freq; g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(level, at + .006); g.gain.exponentialRampToValueAtTime(.0001, at + length);
    o.connect(g).connect(audio.destination); o.start(at); o.stop(at + length + .05);
  }
  function sound(kind) {
    if (!get().sound || audience) return;
    try {
      audio ||= new AudioContext(); if (audio.state === 'suspended') audio.resume();
      const t = audio.currentTime + .01;
      if (kind === 'tick') { tone(2100 + Math.random() * 500, t, .05, .035, 'triangle'); tone(150, t, .07, .05); }
      else for (const [f, len, v] of [[98, 3.4, .2], [147, 2.8, .13], [233, 2.4, .1], [311, 1.9, .07], [466, 1.5, .05], [699, .9, .035]]) tone(f * (1 + Math.random() * .004), t, len, v);
    } catch { /* 沒有聲音也能抽 */ }
  }

  /* ---------- 版面 ---------- */
  function fit(node, max, min, height = Infinity) {
    let size = max; node.style.fontSize = size + 'px'; node.style.overflowWrap = '';
    for (let i = 0; i < 40 && size > min && (node.scrollWidth > node.clientWidth + 1 || node.scrollHeight > height); i++) node.style.fontSize = (size *= .93) + 'px';
    if (node.scrollWidth > node.clientWidth + 1) node.style.overflowWrap = 'anywhere';
  }
  const unit = () => parseFloat(getComputedStyle(el).getPropertyValue('--px')) || el.clientWidth / 100;
  const measure = () => { const w = el.clientWidth, h = el.clientHeight; el.style.setProperty('--px', (w < 700 || w / h < 1 ? Math.min(w / 46, h / 82) : Math.min(w / 100, h / 56.25)).toFixed(3)); el.classList.toggle('tall', w < 700 || w / h < 1); };
  function layout() {
    const n = cards.children.length; if (!n) return;
    const box = $('reveal'), u = unit(), gap = u * .9, W = box.clientWidth - (el.classList.contains('tall') ? 8 : 1), H = Math.max(120, box.clientHeight - $('revealHead').offsetHeight - u * 1.6), tall = el.classList.contains('tall');
    let best = { score: -1 };
    const low = !tall && el.clientHeight < 520 && n > 8, only = tall ? (n > 4 ? 2 : 1) : low ? Math.max(2, Math.floor(W / 190)) : 0;
    cards.classList.toggle('scroll', low);
    for (let cols = only || 1; cols <= (only || n); cols++) {
      const rows = Math.ceil(n / cols), cw = (W - gap * (cols - 1)) / cols; let ch = (H - gap * (rows - 1)) / rows;
      if (tall || low) ch = Math.max(ch, 84);
      const w = Math.min(cw, tall ? W : ch * 3, W * (tall ? 1 : n === 1 ? .8 : .52)), h = Math.min(ch, w * (n === 1 ? .46 : .6)), score = Math.min(w / 4.9, h * .43) - (rows * cols - n) * 1.2;
      if (score > best.score) best = { score, cols, w, h };
    }
    cards.style.setProperty('--w', best.w + 'px'); cards.style.setProperty('--h', best.h + 'px'); cards.style.setProperty('--gap', gap + 'px'); cards.style.setProperty('--cols', best.cols);
    const size = Math.max(18, best.score);
    for (const c of cards.children) { const name = c.querySelector('.name'), dept = c.querySelector('.dept'); c.style.setProperty('--seal', Math.max(3, best.h * .035) + 'px'); fit(name, size, 13, best.h * .6); if (dept) fit(dept, Math.max(12, Math.min(size * .4, best.h * .17)), 10, best.h * .3); }
  }
  function layoutPanel() { const u = unit(), tall = el.classList.contains('tall'); panel.querySelectorAll('[data-fit]').forEach(x => { const [max, min, lines] = x.dataset.fit.split(',').map(Number); fit(x, max * u, min * u, max * u * 1.25 * (lines || 1) * (tall ? 1.4 : 1)); }); }

  /* ---------- 內容 ---------- */
  const groups = hex => hex.match(/.{8}/g).map(x => `<span>${x}</span>`).join('');
  const title = p => `${p.name}${p.item ? '　' + p.item : ''}`;
  function bar(s, prize) {
    const joined = s.people.filter(p => !p.off).length, total = s.prizes.reduce((a, p) => a + p.qty, 0), given = s.prizes.reduce((a, p) => a + E.filled(s.draws, p.id), 0);
    $('bar').innerHTML = `<b>${esc(s.name || '尾牙抽獎')}</b><span>參加 ${joined} 人</span>${prize ? `<span>這次可抽 ${E.eligible(s.people, s.draws, prize, s.options).length} 人</span>` : ''}<span>已送出 ${given}／${total} 份</span>`;
  }
  function drawPanel(s, v) {
    if (v.mode === 'open') {
      panel.innerHTML = `<h2 data-fit="4.6,3">開獎前先封存</h2><p class="say"><span>種子已經鎖在封存碼裡，請拍照留存。</span><span>結束後公布種子，每個人都能重算。</span></p>
        <dl><dt>封存碼</dt><dd class="hex">${groups(s.commit)}</dd><dt>名單指紋　<small>${s.people.length} 人</small></dt><dd class="hex dim">${groups(E.fingerprint(s.people))}</dd></dl>
        <div class="shout"><label for="shout">現場數字</label>${audience ? `<output id="shout">${esc(s.audience) || '等台下喊'}</output>` : `<input id="shout" maxlength="60" autocomplete="off" placeholder="請台下喊幾個數字" value="${esc(s.audience)}">`}</div>`;
      return bar(s);
    }
    if (v.mode === 'end' || !current) {
      const given = s.prizes.reduce((a, p) => a + E.filled(s.draws, p.id), 0), done = s.prizes.length && s.prizes.every(p => !E.remaining(s, p));
      panel.innerHTML = `<h2 data-fit="6.4,3.4">${done ? '獎項全部送出' : s.closedAt ? '本場結束' : '沒有獎項可抽'}</h2><p class="item">${given ? `恭喜 ${given} 位得獎同仁` : '請先在主控台新增獎項'}</p>${s.closedAt ? `<dl><dt>紀錄碼</dt><dd class="hex">${groups(E.buildRecord(s).digest)}</dd></dl>` : ''}`;
      return bar(s);
    }
    const p = current, pool = E.eligible(s.people, s.draws, p, s.options).length, left = E.remaining(s, p), k = Math.min(p.batch, left, pool), makeup = act.makeup(p);
    panel.innerHTML = `<p class="turn">${makeup ? '補抽' : '接著抽'}</p><h2 data-fit="8.4,3.4,2">${esc(p.name)}</h2>${p.item ? `<p class="item" data-fit="4,2.2,2">${esc(p.item)}</p>` : ''}<p class="meta">${pool ? `${left === p.qty ? `共 ${p.qty} 份` : `還有 ${left} 份`}，這次抽 ${k} 位` : '沒有符合資格的人可以抽'}</p>${p.sponsor ? `<p class="sponsor">${esc(p.sponsor)}</p>` : ''}`;
    bar(s, p);
  }
  function fillCards(s, d) {
    const byId = new Map(s.people.map(p => [p.id, p])), names = new Map();
    for (const p of s.people) names.set(p.name, (names.get(p.name) || 0) + 1);
    const tag = audience ? 'div' : 'button', wait = Math.min(150, 1900 / d.winners.length);
    const makeup = act.isMakeup(d);
    $('revealHead').innerHTML = `<span>${makeup ? '補抽　' : ''}${esc(d.prize.name)}</span>${d.prize.item ? ` ${esc(d.prize.item)}` : ''}`;
    cards.innerHTML = d.winners.map((id, i) => {
      const p = byId.get(id), gone = d.absent.some(a => a.id === id), more = [p.dept, (names.get(p.name) > 1 || !p.dept) && p.no].filter(Boolean).join('　');
      return `<${tag} class="card${gone ? ' gone' : ''}" data-id="${id}" ${audience ? '' : `aria-pressed="${gone}" aria-label="${esc(p.name)} ${esc(more)}${gone ? ' 未到場，改回到場' : '，標記未到場'}"`} style="animation-delay:${Math.round(i * wait)}ms"><span class="name">${esc(p.name).replace(/([．・·‧])/g, '$1<wbr>')}</span>${more ? `<span class="dept">${esc(more)}</span>` : ''}${gone ? '<span class="mark">未到場</span>' : ''}</${tag}>`;
    }).join('');
  }

  /* ---------- 狀態 ---------- */
  function set(next) { phase = next; el.dataset.phase = next; labels(); }
  function labels() {
    const s = get(), v = s.view, go = controls.querySelector('[data-stage=go]'); if (!visible || !go) return;
    const d = v.mode === 'draw' && s.draws[v.draw - 1], prize = d && s.prizes.find(p => p.id === d.prize.id), left = prize ? E.remaining(s, prize) : 0;
    go.textContent = phase === 'spin' ? '直接開獎' : v.mode === 'open' ? '開始抽獎' : v.mode === 'end' || (!current && v.mode === 'idle') ? '回主控台' : v.mode === 'idle' ? `抽 ${Math.min(current.batch, E.remaining(s, current))} 位` : left ? (act.makeup(prize) ? `補抽 ${left} 位` : `繼續抽${prize.name}`) : '下一個獎';
    for (const k of ['prev', 'next']) controls.querySelector(`[data-stage=${k}]`).disabled = phase === 'spin' || v.mode === 'open' || s.prizes.filter(p => E.remaining(s, p)).length < 2;
    const b = controls.querySelector('[data-stage=sound]'); b.setAttribute('aria-pressed', !!s.sound); b.textContent = s.sound ? '音效開' : '音效關';
  }
  function show(animate = false) {
    if (!visible) return;
    stop(); measure();
    const s = get(), v = s.view; current = act.current();
    const d = v.mode === 'draw' ? s.draws[v.draw - 1] : null;
    if (!d || d.undone) { drawPanel(s, d ? { mode: 'idle' } : v); set(v.mode === 'open' ? 'open' : !current || v.mode === 'end' ? 'end' : 'idle'); layoutPanel(); settled = performance.now(); if (v.mode === 'open' && !audience) $('shout').focus({ preventScroll: true }); return; }
    fillCards(s, d);
    if (!animate) { bar(s); el.classList.add('still'); set('reveal'); layout(); settled = performance.now(); return; }
    el.classList.remove('still'); spin(s, d);
  }
  function spin(s, d) {
    const names = new Map(s.people.map(p => [p.id, p.name])), pool = E.unpackIds(d.eligible), any = () => names.get(pool[Math.floor(Math.random() * pool.length)]), long = pace();
    set('spin'); started = performance.now();
    if (!calm()) {
      const a = table.querySelector('.susan')?.animate([{ transform: 'rotate(0)' }, { transform: `rotate(${long > 6000 ? 1800 : long > 3000 ? 1080 : 720}deg)` }], { duration: long + 500, easing: 'cubic-bezier(.3,.05,.2,1)', composite: 'add' }); if (a) a.id = 'spin';
      const step = () => {
        const p = Math.min(1, (performance.now() - started) / long); roll.textContent = any();
        const seat = seats.children[Math.floor(Math.random() * 10)]; seat.textContent = any(); if (p < .5) seats.children[Math.floor(Math.random() * 10)].textContent = any();
        sound('tick'); reel = setTimeout(step, 60 + p ** 3 * 300);
      };
      for (const i of seats.children) i.textContent = any(); step();
    }
    later(reveal, long);
  }
  function reveal() {
    const s = get(); stop(); bar(s); set('reveal'); layout(); settled = performance.now(); sound('gong');
    const d = s.draws[s.view.draw - 1], byId = new Map(s.people.map(p => [p.id, p]));
    $('live').textContent = `${title(d.prize)}得獎：${d.winners.map(i => { const p = byId.get(i); return p.name + (p.dept ? `，${p.dept}` : ''); }).join('；')}`;
  }
  function go() {
    const s = get(), v = s.view;
    if (phase === 'spin') { if (performance.now() - started > 450) reveal(); return; }
    if (performance.now() - settled < ({ reveal: 700, idle: 250 }[phase] || 0)) return;
    if (v.mode === 'open') { const x = $('shout'); act.audience(x.value); act.view({ mode: 'idle' }); }
    else if (v.mode === 'end' || (!current && v.mode === 'idle')) act.exit();
    else if (v.mode === 'idle') act.draw();
    else act.view({ mode: act.current() ? 'idle' : 'end', prize: s.draws[v.draw - 1].prize.id });
  }
  function hop(by) {
    const s = get(); if (phase === 'spin' || s.view.mode === 'open') return;
    const list = s.prizes.filter(p => E.remaining(s, p)); if (list.length < 2) return;
    const i = list.findIndex(p => p.id === current?.id); act.view({ mode: 'idle', prize: list[(i + by + list.length) % list.length].id });
  }
  const full = () => (document.fullscreenElement ? document.exitFullscreen() : root.requestFullscreen?.())?.catch?.(() => {});
  function wake(ms = 2600) { el.classList.add('awake'); clearTimeout(awake); awake = setTimeout(() => { if (!controls.contains(document.activeElement) || !document.activeElement.matches(':focus-visible')) el.classList.remove('awake'); }, ms); }

  function open() {
    if (visible) return;
    visible = true; el.hidden = false; root.classList.add('staging'); $('page').inert = true;
    if (!table.querySelector('svg')) { table.querySelector('.banquet').innerHTML = window.Banquet.build(); el.querySelector('.awning').innerHTML = window.Banquet.awning(); }
    show(); wake(5000);
  }
  function close() { stop(); visible = false; phase = ''; el.hidden = true; root.classList.remove('staging'); $('page').inert = false; if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); }

  controls.addEventListener('click', e => {
    const k = e.target.closest('[data-stage]')?.dataset.stage; if (!k) return;
    if (e.detail) e.target.closest('button').blur();
    ({ go, prev: () => hop(-1), next: () => hop(1), sound: () => { act.sound(); labels(); if (get().sound) sound('gong'); }, full, exit: act.exit })[k]();
  });
  cards.addEventListener('click', e => { const c = e.target.closest('.card'); if (!c || audience || phase !== 'reveal') return; if (e.detail) c.blur(); act.absent(get().view.draw, +c.dataset.id); });
  addEventListener('keydown', e => {
    if (!visible || document.querySelector('dialog[open]') || e.isComposing || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === 'f' || e.key === 'F') { if (e.target.id !== 'shout') { e.preventDefault(); full(); } return; }
    if (audience) return;
    const typing = e.target.id === 'shout';
    if (e.key === 'Escape') { e.preventDefault(); return act.exit(); }
    if (typing && e.key !== 'Enter' && !(e.key === ' ' && !e.target.value)) return;
    if (e.target.closest?.('#controls') && (e.key === ' ' || e.key === 'Enter')) return;
    if (e.key === 'Enter' && e.target.closest?.('.card')) return;
    if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); if (!e.repeat) go(); }
    else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); hop(e.key === 'ArrowRight' ? 1 : -1); }
    else if (e.key === 's' || e.key === 'S') { act.sound(); labels(); }
  });
  addEventListener('keyup', e => { if (visible && !audience && e.key === ' ' && e.target.closest?.('.card')) e.preventDefault(); });
  el.addEventListener('pointermove', () => wake()); el.addEventListener('focusin', e => { if (controls.contains(e.target)) wake(6000); });
  if (audience) { controls.remove(); el.addEventListener('click', full); }
  new ResizeObserver(() => { if (!visible) return; measure(); if (phase === 'reveal') layout(); else if (phase !== 'spin') layoutPanel(); }).observe(el);
  return { open, close, show, get visible() { return visible; }, get busy() { return phase === 'spin'; }, pace };
};
