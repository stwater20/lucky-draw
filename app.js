// 主控台：名單、獎項、結果、公正紀錄。所有步驟先存進 localStorage，再更新畫面。
(() => {
  'use strict';
  const L = window.LuckyDraw, { esc, build, awning } = window.Banquet, $ = id => document.getElementById(id);
  const KEY = 'sectools-lucky-draw', audience = location.hash === '#screen', now = () => new Date().toISOString();
  const PAGE = 40;
  let state, shown = PAGE, remote = false, lockUntil = 0, printCache = {};

  /* ---------- 範例與儲存 ---------- */
  function sample() {
    const depts = ['業務部', '工程部', '客服中心', '行政部', '倉儲課', '設計組'];
    const names = '林雅筑 陳柏翰 黃淑芬 張家豪 李宜庭 王俊傑 吳佩珊 劉冠廷 蔡欣怡 楊宗翰 許美玲 鄭凱文 謝佳蓉 郭建宏 洪詩涵 邱志明 曾怡君 廖振宇 賴思妤 徐國華 周郁婷 葉信宏 蘇曉雯 莊文彬 呂靜宜 江承恩 何嘉玲 蕭育誠 羅婉婷 高偉哲 潘秀琴 簡士傑 朱庭萱 鍾明哲 彭惠如 游家銘 詹孟潔 胡志豪 施雅雯 沈冠宇 余佩芸 盧建志 梁詩婷 趙柏勳 陳柏翰 伊斯坦大.馬赫 Christine Montgomery-Lin 王心'.split(' ');
    names.splice(-4, 4, '伊斯坦大．馬赫', 'Christine Montgomery-Lin', '王心');
    return names.map((name, i) => ({ id: i + 1, name, dept: depts[(i * 5 + (i > 40 ? 1 : 0)) % 6], no: 'D' + String(101 + i), off: false }));
  }
  const prize = (name, item, qty, batch, more) => ({ id: 'p' + Math.random().toString(36).slice(2, 9), name, item, qty, batch, sponsor: '', repeat: false, noDepts: [], ...more });
  const samplePrizes = () => [prize('普獎', '超商禮券 500 元', 10, 10), prize('五獎', '不鏽鋼保溫壺', 5, 5), prize('四獎', '藍牙喇叭', 3, 3), prize('三獎', '無線吸塵器', 3, 3), prize('二獎', '空氣清淨機', 2, 1, { sponsor: '福委會提供' }), prize('頭獎', '雙人沙發', 1, 1), prize('加碼獎', '紅包 6,600 元', 1, 1, { sponsor: '總經理加碼', repeat: true })];
  function fresh(extra) { return { ...L.createEvent({ seed: L.newSeed(), ...extra }), pace: extra.pace || 'normal', sound: !!extra.sound, view: { mode: 'open' }, demoPeople: !!extra.demoPeople, demoPrizes: !!extra.demoPrizes }; }
  const demo = () => fresh({ name: '示範公司尾牙', people: sample(), prizes: samplePrizes(), demoPeople: true, demoPrizes: true });
  function load() { try { const s = JSON.parse(localStorage.getItem(KEY)); if (s?.v === 1 && Array.isArray(s.people) && Array.isArray(s.prizes) && Array.isArray(s.draws) && s.seed) return s; } catch { /* 改用範例 */ } return null; }
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(state)); $('saved').textContent = '每一步都存在這個瀏覽器，重新整理會接著上次的進度。'; $('alert').hidden = true; }
    catch { $('alert').textContent = '這個瀏覽器目前無法儲存資料，重新整理會遺失結果。請離開無痕模式、清出空間，或先下載 CSV。'; $('alert').hidden = false; }
  }

  /* ---------- 共用計算 ---------- */
  const locked = () => !!state.startedAt;
  const total = () => state.prizes.reduce((a, p) => a + p.qty, 0);
  const active = (id, seq = Infinity) => state.draws.filter(d => d.prize.id === id && d.seq < seq && !(d.undone && d.undone.seq < seq)).reduce((a, d) => a + d.winners.length, 0);
  const makeup = p => L.remaining(state, p) > 0 && active(p.id) >= p.qty;
  const isMakeup = d => active(d.prize.id, d.seq) >= d.prize.qty;
  function current() {
    if (state.closedAt) return null;
    const open = state.prizes.filter(p => L.remaining(state, p)), at = state.prizes.findIndex(p => p.id === state.view.prize);
    return open.find(p => p.id === state.view.prize) || open.find(p => state.prizes.indexOf(p) > at) || open[0] || null;
  }
  const print = () => { const key = state.people; if (printCache.key !== key || printCache.dirty) printCache = { key, value: L.fingerprint(key) }; return printCache.value; };
  const time = iso => new Date(iso).toLocaleTimeString('zh-TW', { hour: '2-digit', minute: '2-digit', hour12: false });
  const busy = () => stage.visible ? stage.busy : performance.now() < lockUntil;
  const label = p => p.item ? `${p.name}　${p.item}` : p.name;

  /* ---------- 操作 ---------- */
  function commit(redraw = true) { save(); if (redraw) render(); }
  const act = {
    current, makeup, isMakeup,
    view(v) { state.view = { mode: v.mode, prize: v.prize ?? state.view.prize, draw: v.draw }; if (v.mode === 'idle' && !current()) state.view.mode = 'end'; commit(); stage.show(); },
    audience(text) { if (!locked()) state.audience = L.cleanAudience(text); },
    draw() {
      const p = current(); if (!p || busy()) return;
      let d; try { d = L.draw(state, p.id, { at: now() }); } catch (e) { return toast(e.message); }
      state.view = { mode: 'draw', prize: p.id, draw: d.number };
      if (remote) lockUntil = performance.now() + stage.pace() + 700;
      commit(); stage.show(true);
      if (!stage.visible && !remote) toast(`${d.prize.name}抽出 ${d.winners.length} 位`);
    },
    absent(number, id) {
      const d = state.draws[number - 1]; if (!d) return;
      const gone = d.absent.some(a => a.id === id), person = state.people.find(p => p.id === id);
      if (gone ? L.cancelAbsent(state, number, id, now()) : L.markAbsent(state, number, id, now())) { lockUntil = 0; commit(); stage.show(); }
      else toast(gone ? `${person.name}之後已經有其他抽獎，不能再改回到場。` : '這一場已經結束，不能再改。');
    },
    sound() { state.sound = !state.sound; commit(false); },
    exit() { stage.close(); $('openStage').focus(); render(); }
  };

  /* ---------- 主控台畫面 ---------- */
  function render() {
    if (audience) return;
    const p = current(), joined = state.people.filter(x => !x.off).length, given = state.prizes.reduce((a, x) => a + L.filled(state.draws, x.id), 0), pool = p ? L.eligible(state.people, state.draws, p, state.options).length : 0;
    $('eventName').textContent = state.name || '尚未命名的活動'; $('isDemo').hidden = !(state.demoPeople || state.demoPrizes);
    $('nextTitle').textContent = p ? p.name : state.closedAt ? '本場已結束' : state.prizes.length ? '獎項全部抽完' : '還沒有獎項';
    $('nextItem').textContent = p ? p.item : ''; $('nextItem').hidden = !p?.item;
    const k = p ? Math.min(p.batch, L.remaining(state, p), pool) : 0;
    $('nextInfo').textContent = p ? pool ? `${makeup(p) ? `補抽 ${k} 位` : `${p.qty} 份，還有 ${L.remaining(state, p)} 份`}・可抽 ${pool} 人` : '沒有符合資格的人，請檢查名單或這個獎項的限制。' : state.closedAt ? `送出 ${given} 份。請下載紀錄檔保存。` : state.prizes.length ? `送出 ${given} 份。可以加開獎項，或結束本場。` : '先新增第一個獎項。';
    $('drawHere').textContent = k ? `直接抽 ${k} 位` : '直接抽'; $('drawHere').disabled = !k;
    $('openScreen').textContent = remote ? '觀眾視窗已連線，在這裡按「直接抽」就會同步開獎' : '有外接投影機？另開觀眾視窗，這裡當主控台';
    $('demo').hidden = !(state.demoPeople || state.demoPrizes);
    $('demoText').textContent = state.demoPeople ? '現在是虛構的名單和獎項，可以直接試抽。' : '名單換好了，獎項還是範例。';
    $('mine').textContent = state.demoPeople ? '換成我的名單 →' : '清空範例獎項 →';
    renderPrizes(p); renderPeople(); renderDraws(); renderProof();
  }
  function renderPrizes(p) {
    $('prizeCount').textContent = state.prizes.length ? `${state.prizes.length} 項 ${total()} 份` : '';
    $('prizeList').innerHTML = state.prizes.map((x, i) => {
      const done = L.filled(state.draws, x.id), left = L.remaining(state, x), tips = [x.sponsor, x.qty > 1 && `每次抽 ${x.batch} 位`, x.repeat && '得過獎也能抽', x.noDepts.length && `${x.noDepts.join('、')}不參加`].filter(Boolean);
      return `<li class="prize${x.id === p?.id ? ' now' : ''}${left ? '' : ' done'}" data-id="${x.id}"><button class="grip" data-grip aria-label="移動${esc(x.name)}，第 ${i + 1} 項，按上下鍵調整"><svg viewBox="0 0 24 24"><path d="M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01"/></svg></button>
        <button class="entry" data-next ${left && !state.closedAt ? '' : 'disabled'}><b>${esc(x.name)}</b>${x.item ? `<span>${esc(x.item)}</span>` : ''}${tips.length ? `<small>${esc(tips.join('・'))}</small>` : ''}</button>
        <span class="count">${left ? `<b>${done}</b> / ${x.qty}` : '<b>抽完</b>'}${x.id === p?.id ? '<em>下一個</em>' : ''}</span><button class="line small" data-edit aria-label="編輯${esc(x.name)}">編輯</button></li>`;
    }).join('') || '<li class="empty">還沒有獎項。先加一個，例如「三獎，3 份」。</li>';
  }
  function renderPeople() {
    const won = new Map(); for (const r of L.results(state)) if (r.status === 'won') won.set(r.person.id, r.prize.name);
    const q = $('search').value.trim().toLowerCase(), f = $('filter').value, joined = state.people.filter(x => !x.off).length;
    const list = state.people.filter(p => (!q || `${p.name}\n${p.dept}\n${p.no}`.toLowerCase().includes(q)) && (f === 'all' || (f === 'off' ? p.off : f === 'won' ? won.has(p.id) : !p.off && !won.has(p.id))));
    $('peopleCount').textContent = `${joined} 人參加${joined < state.people.length ? `，${state.people.length - joined} 人不參加` : ''}`;
    $('peopleList').innerHTML = list.slice(0, shown).map(p => `<li class="person${p.off ? ' off' : ''}"><span class="who"><b>${esc(p.name)}</b><small>${esc([p.dept, p.no].filter(Boolean).join('・'))}</small></span>${won.has(p.id) ? `<span class="tag red">${esc(won.get(p.id))}</span>` : ''}<button role="switch" aria-checked="${!p.off}" aria-label="${esc(p.name)}參加抽獎" data-person="${p.id}" ${locked() ? 'disabled' : ''}></button></li>`).join('') || `<li class="empty">${state.people.length ? '沒有符合的人' : '還沒有名單。從 Excel 複製姓名貼上就可以。'}</li>`;
    $('more').hidden = list.length <= shown; $('more').textContent = `再顯示 ${Math.min(200, list.length - shown)} 位，還有 ${list.length - shown} 位`;
    const d = L.duplicates(state.people), tell = [d.exact.length && `${d.exact.length} 組資料完全相同`, d.sameName.length && `${d.sameName.length} 組同名不同人`, d.sameNo.length && `${d.sameNo.length} 組工號重複`].filter(Boolean);
    $('dupes').hidden = !tell.length; $('dupes').innerHTML = tell.length ? `<span>${tell.join('、')}</span><button class="plain" id="seeDupes">查看</button>` : '';
    $('importPeople').disabled = $('addPerson').disabled = locked();
    $('peopleNote').textContent = locked() ? '已經抽過獎，名單鎖定。要換人請先結束本場，再開下一場。' : '關掉開關的人不會被抽到，例如主管或已離職同仁。';
  }
  function renderDraws() {
    const last = L.latest(state), byId = new Map(state.people.map(p => [p.id, p])), n = L.results(state).filter(r => r.status === 'won').length;
    $('resultCount').textContent = n ? `${n} 位` : ''; $('copy').disabled = $('csv').disabled = !state.draws.length;
    $('draws').innerHTML = [...state.draws].reverse().map(d => `<article class="draw${d.undone ? ' undone' : ''}"><header><h3>${esc(label(d.prize))}</h3><small>第 ${d.number} 次・${time(d.at)}${isMakeup(d) ? '・補抽' : ''}${d.undone ? `・${time(d.undone.at)} 撤銷` : ''}</small>${d === last && !state.closedAt ? '<button class="plain danger" data-undo>撤銷這次</button>' : ''}</header>
      <ul>${d.winners.map(id => { const p = byId.get(id), gone = d.absent.some(a => a.id === id), can = !state.closedAt && !d.undone && (!gone || L.canReturn(state, d.number, id)); return `<li class="${gone ? 'gone' : ''}"><span><b>${esc(p.name)}</b><small>${esc(p.dept)}</small></span>${gone && !can ? '<em>未到場</em>' : can ? `<button class="line small" data-absent="${id}" data-number="${d.number}" aria-label="${esc(p.name)}${gone ? '改回到場' : '未到場'}">${gone ? '改回到場' : '未到場'}</button>` : ''}</li>`; }).join('')}</ul></article>`).join('') || '<p class="empty">抽完會列在這裡。得獎人不在場時按「未到場」，名額會空出來補抽。</p>';
  }
  function renderProof() {
    const hex = x => x.match(/.{8}/g).join(' ');
    $('commit').textContent = hex(state.commit); $('print').textContent = hex(print());
    $('proofState').textContent = state.closedAt ? '已結束' : locked() ? '已鎖定' : '開獎前';
    $('proofLead').textContent = state.closedAt ? '種子已經寫進紀錄檔。任何人都能用「核對紀錄」重算每一次抽獎。' : '開獎前請大家拍下封存碼。結束後公布種子，每個人都能重算結果有沒有被改過。';
    $('audience').value = state.audience; $('audience').disabled = locked();
    $('audienceNote').textContent = locked() ? state.audience ? '第一次抽獎後已鎖定。' : '第一次抽獎前沒有填，已鎖定。' : '由台下決定，主辦人就無法事先試出結果。第一次抽獎後鎖定。';
    $('proofButtons').innerHTML = state.closedAt ? '<button class="primary" data-proof="record">下載紀錄檔</button><button class="line" data-proof="nextEvent">用這份名單開下一場</button>' : `<button class="line" data-proof="close" ${locked() ? '' : 'disabled'}>結束本場，公布種子</button>`;
  }

  /* ---------- 對話框 ---------- */
  const dialog = $('dialog');
  let onClose = null;
  function openDialog(title, body, wide = false) { $('heading').textContent = title; $('modal').innerHTML = body; dialog.classList.toggle('wide', wide); if (!dialog.open) dialog.showModal(); dialog.scrollTop = 0; return $('modal'); }
  const closeDialog = () => dialog.close();
  dialog.addEventListener('close', () => { $('modal').innerHTML = ''; const f = onClose; onClose = null; f?.(false); });
  dialog.addEventListener('click', e => { if (e.target === dialog) closeDialog(); });
  $('close').onclick = closeDialog;
  function ask(title, text, ok, danger = false, extra = '') {
    return new Promise(resolve => {
      const m = openDialog(title, `<p>${esc(text)}</p>${extra}<div class="btns end"><button class="line" id="cancel">取消</button><button class="primary${danger ? ' red' : ''}" id="confirm">${esc(ok)}</button></div>`);
      onClose = resolve; $('cancel').onclick = closeDialog;
      $('confirm').onclick = () => { const v = Object.fromEntries([...m.querySelectorAll('input[name]')].map(i => [i.name, i.checked])); onClose = null; closeDialog(); resolve({ ...v, ok: true }); };
      $('cancel').focus();
    });
  }
  let toastTimer;
  function toast(text) { const t = $('toast'); t.textContent = text; t.hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.hidden = true; }, 3800); }
  function download(name, text, type) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); }
  const fileName = kind => `${(state.name || '尾牙抽獎').replace(/[\\/:*?"<>|\s]+/g, '-')}-${kind}-${new Date().toLocaleDateString('sv-SE')}`;
  async function copyText(text, done) { try { await navigator.clipboard.writeText(text); toast(done); } catch { openDialog('請手動複製', `<textarea rows="8" readonly aria-label="要複製的內容">${esc(text)}</textarea>`).firstElementChild.select(); } }

  /* ---------- 匯入名單 ---------- */
  function importDialog() {
    const m = openDialog('匯入名單', `<div class="drop" id="drop"><label for="paste">貼上名單</label><textarea id="paste" rows="7" spellcheck="false" placeholder="從 Excel 直接複製貼上，或一行一個姓名&#10;王小明&#9;業務部&#9;A001"></textarea><p>也可以把檔案拖進來，或 <label class="link" for="file">選擇 CSV、TSV、TXT 檔</label><input id="file" class="sr" type="file" accept=".csv,.tsv,.txt,text/csv,text/plain"></p></div><p id="fileNote" class="notice" role="status"></p><div id="map"></div>`, true);
    let rows = [], map, people = [];
    const names = i => rows[0] && map.header && rows[0][i] ? rows[0][i] : `第 ${i + 1} 欄`;
    function draw() {
      const box = $('map'); if (!rows.length) { box.innerHTML = ''; return; }
      const width = Math.max(...rows.map(r => r.length)), options = (sel, none) => (none ? `<option value="-1">${none}</option>` : '') + Array.from({ length: width }, (_, i) => `<option value="${i}" ${i === sel ? 'selected' : ''}>${esc(names(i))}</option>`).join('');
      const base = state.demoPeople ? [] : state.people; people = L.toPeople(rows, map);
      const d = L.duplicates(people), group = (list, text) => list.length ? `<li>${text}：${list.slice(0, 4).map(g => esc(people[g[0] - 1].name) + (g.length > 2 ? `（${g.length} 筆）` : '')).join('、')}${list.length > 4 ? ` 等 ${list.length} 組` : ''}</li>` : '';
      const dupes = group(d.exact, '姓名、部門、工號完全相同') + group(d.sameName, '同名，但部門或工號不同，會當成不同人') + group(d.sameNo.map(g => g), '不同姓名用了同一個工號');
      box.innerHTML = `<div class="fields three"><label>姓名<select data-col="name">${options(map.name)}</select></label><label>部門<select data-col="dept">${options(map.dept, '沒有')}</select></label><label>工號<select data-col="no">${options(map.no, '沒有')}</select></label></div>
        <label class="check"><input type="checkbox" id="header" ${map.header ? 'checked' : ''}>第一列是欄位名稱</label>
        <table><thead><tr><th>姓名</th><th>部門</th><th>工號</th></tr></thead><tbody>${people.slice(0, 5).map(p => `<tr><td>${esc(p.name)}</td><td>${esc(p.dept)}</td><td>${esc(p.no)}</td></tr>`).join('')}</tbody></table>
        <p class="notice">${people.length > 5 ? `先列前 5 位，共 ${people.length} 位。` : `共 ${people.length} 位。`}${rows.length - (map.header ? 1 : 0) > people.length ? `略過 ${rows.length - (map.header ? 1 : 0) - people.length} 列沒有姓名的資料。` : ''}</p>
        ${dupes ? `<div class="warn"><b>有重複的資料</b><ul>${dupes}</ul>${d.exact.length ? '<label class="check"><input type="checkbox" id="dedupe">完全相同的只留一筆</label>' : ''}</div>` : ''}
        ${base.length ? `<label class="check"><input type="checkbox" id="append">接在目前 ${base.length} 人後面，不取代</label>` : ''}
        ${people.length > 5000 ? '<p class="warn">超過 5,000 人。抽獎仍可進行，畫面可能變慢。</p>' : ''}
        <div class="btns end"><button class="primary" id="use" ${people.length ? '' : 'disabled'}>使用這 ${people.length} 人</button></div>`;
      box.querySelectorAll('[data-col]').forEach(s => { s.onchange = () => { map[s.dataset.col] = +s.value; for (const k of ['name', 'dept', 'no']) if (k !== s.dataset.col && map[k] === +s.value && k !== 'name') map[k] = -1; draw(); }; });
      $('header').onchange = e => { map.header = e.target.checked; draw(); };
      $('use').onclick = () => {
        let list = people;
        if ($('dedupe')?.checked) { const drop = new Set(d.exact.flatMap(g => g.slice(1))); list = list.filter(p => !drop.has(p.id)); }
        const before = $('append')?.checked ? base : [];
        state.people = [...before, ...list].map((p, i) => ({ ...p, id: i + 1 })); state.demoPeople = false; if (state.name === '示範公司尾牙') state.name = '';
        shown = PAGE; $('search').value = ''; $('filter').value = 'all'; closeDialog(); commit(); toast(`名單共 ${state.people.length} 人`);
      };
    }
    const take = text => { rows = L.parseTable(text); map = L.guessColumns(rows); draw(); };
    async function read(file) {
      try { const { text, encoding } = L.decode(await file.arrayBuffer()); $('paste').value = ''; $('fileNote').textContent = `已讀取 ${file.name}（${encoding}）`; take(text); if (!rows.length) $('fileNote').textContent = `${file.name} 裡沒有資料。`; }
      catch (e) { rows = []; draw(); $('fileNote').textContent = e.code === 'xlsx' ? e.message : '讀不出這個檔案，請改用 CSV 或直接貼上。'; }
    }
    $('paste').oninput = e => { $('fileNote').textContent = ''; take(e.target.value); };
    $('file').onchange = e => e.target.files[0] && read(e.target.files[0]);
    const drop = $('drop'); drop.ondragover = e => { e.preventDefault(); drop.classList.add('over'); }; drop.ondragleave = () => drop.classList.remove('over'); drop.ondrop = e => { e.preventDefault(); drop.classList.remove('over'); if (e.dataTransfer.files[0]) read(e.dataTransfer.files[0]); };
    $('paste').focus(); return m;
  }
  function personDialog() {
    openDialog('加一位', `<form id="form" novalidate><label>姓名<input name="name" maxlength="80" required autocomplete="off"></label><div class="fields"><label>部門<input name="dept" maxlength="40" autocomplete="off" list="depts"></label><label>工號<input name="no" maxlength="40" autocomplete="off"></label></div><datalist id="depts">${[...new Set(state.people.map(p => p.dept))].filter(Boolean).slice(0, 60).map(d => `<option value="${esc(d)}">`).join('')}</datalist><p class="error" role="alert"></p><div class="btns end"><button class="primary">加入名單</button></div></form>`);
    $('form').onsubmit = e => {
      e.preventDefault(); const f = e.target, name = L.clean(f.elements.name.value); if (!name) { f.querySelector('.error').textContent = '請填姓名。'; return f.elements.name.focus(); }
      state.people = [...state.people, { id: state.people.reduce((m, p) => Math.max(m, p.id), 0) + 1, name, dept: L.clean(f.elements.dept.value, 40), no: L.clean(f.elements.no.value, 40), off: false }]; closeDialog(); commit(); toast(`已加入 ${name}`);
    };
    $('form').elements.name.focus();
  }

  /* ---------- 獎項 ---------- */
  function prizeDialog(id) {
    const x = state.prizes.find(p => p.id === id), p = x || prize('', '', 1, 1), given = x ? L.filled(state.draws, x.id) : 0, touched = x && state.draws.some(d => d.prize.id === x.id), depts = [...new Set([...state.people.map(q => q.dept), ...p.noDepts])].filter(Boolean).sort((a, b) => a.localeCompare(b, 'zh-TW'));
    openDialog(x ? '編輯獎項' : '新增獎項', `<form id="form" novalidate><div class="fields"><label>獎項<input name="name" maxlength="20" value="${esc(p.name)}" placeholder="三獎" required autocomplete="off"></label><label>獎品（可不填）<input name="item" maxlength="40" value="${esc(p.item)}" placeholder="無線吸塵器" autocomplete="off"></label></div>
      <div class="fields"><label>份數<input name="qty" type="number" inputmode="numeric" min="${Math.max(1, given)}" max="999" value="${p.qty}"></label><label>一次抽幾位<input name="batch" type="number" inputmode="numeric" min="1" max="60" value="${p.batch}"></label></div>
      <label>贊助或加碼（可不填）<input name="sponsor" maxlength="30" value="${esc(p.sponsor)}" placeholder="總經理加碼" autocomplete="off"></label>
      <label class="check"><input type="checkbox" name="repeat" ${p.repeat ? 'checked' : ''}>得過其他獎的人也能抽</label>
      ${depts.length ? `<details ${p.noDepts.length ? 'open' : ''}><summary>不參加這個獎的部門</summary><div class="depts">${depts.map(d => `<label class="check"><input type="checkbox" name="dept" value="${esc(d)}" ${p.noDepts.includes(d) ? 'checked' : ''}>${esc(d)}</label>`).join('')}</div></details>` : ''}
      <p class="error" role="alert"></p><div class="btns end">${x ? `<button type="button" class="plain danger" id="remove" ${touched ? 'disabled title="已經抽過的獎項不能刪除"' : ''}>刪除</button>` : ''}<button class="primary">${x ? '儲存' : '加入獎項'}</button></div></form>`);
    const f = $('form'), bad = (name, text) => { f.querySelector('.error').textContent = text; f.elements[name].focus(); };
    f.onsubmit = e => {
      e.preventDefault(); const v = n => f.elements.namedItem(n).value, name = L.clean(v('name'), 20), qty = Number(v('qty')), batch = Number(v('batch'));
      if (!name) return bad('name', '請填獎項名稱。');
      if (!Number.isInteger(qty) || qty < 1 || qty > 999) return bad('qty', '份數請填 1 到 999 的整數。');
      if (qty < given) return bad('qty', `已經送出 ${given} 份，份數不能比這個少。`);
      if (!Number.isInteger(batch) || batch < 1 || batch > 60) return bad('batch', '一次最多抽 60 位，請填 1 到 60。');
      Object.assign(p, { name, item: L.clean(v('item'), 40), qty, batch: Math.min(batch, qty), sponsor: L.clean(v('sponsor'), 30), repeat: f.elements.repeat.checked, noDepts: [...f.querySelectorAll('[name=dept]:checked')].map(i => i.value) });
      if (!x) { state.prizes.push(p); if (state.view.mode === 'end') state.view = { mode: 'idle', prize: p.id }; }
      closeDialog(); commit();
    };
    if (x) $('remove').onclick = () => { state.prizes = state.prizes.filter(q => q !== x); closeDialog(); commit(); };
    if (!x) f.elements.name.focus();
  }
  function move(id, to) { const i = state.prizes.findIndex(p => p.id === id); to = Math.max(0, Math.min(state.prizes.length - 1, to)); if (i === to) return false; state.prizes.splice(to, 0, ...state.prizes.splice(i, 1)); return true; }
  const list = $('prizeList');
  list.addEventListener('click', e => {
    const id = e.target.closest('.prize')?.dataset.id; if (!id) return;
    if (e.target.closest('[data-edit]')) prizeDialog(id);
    else if (e.target.closest('[data-next]')) { if (busy()) return; act.view({ mode: state.startedAt || state.view.mode !== 'open' ? 'idle' : 'open', prize: id }); list.querySelector(`[data-id="${id}"] [data-next]`)?.focus(); }
  });
  list.addEventListener('keydown', e => {
    const grip = e.target.closest('[data-grip]'); if (!grip || !['ArrowUp', 'ArrowDown'].includes(e.key)) return;
    e.preventDefault(); const id = grip.closest('.prize').dataset.id, i = state.prizes.findIndex(p => p.id === id);
    if (move(id, i + (e.key === 'ArrowUp' ? -1 : 1))) { commit(); list.querySelector(`[data-id="${id}"] [data-grip]`).focus(); $('live').textContent = `移到第 ${state.prizes.findIndex(p => p.id === id) + 1} 項`; }
  });
  list.addEventListener('pointerdown', e => {
    const grip = e.target.closest('[data-grip]'); if (!grip || e.button) return;
    e.preventDefault(); const row = grip.closest('.prize'); grip.setPointerCapture(e.pointerId); row.classList.add('drag');
    const shift = ev => {
      const rows = [...list.children], over = rows.find(r => { const b = r.getBoundingClientRect(); return ev.clientY >= b.top && ev.clientY <= b.bottom; });
      if (over && over !== row) { const b = over.getBoundingClientRect(), down = rows.indexOf(over) > rows.indexOf(row); if (down ? ev.clientY > b.top + b.height * .4 : ev.clientY < b.top + b.height * .6) over[down ? 'after' : 'before'](row); }
    };
    const end = () => { grip.removeEventListener('pointermove', shift); row.classList.remove('drag'); const order = [...list.children].map(r => r.dataset.id); state.prizes.sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id)); commit(); };
    grip.addEventListener('pointermove', shift); grip.addEventListener('lostpointercapture', end, { once: true });
  });

  /* ---------- 核對與設定 ---------- */
  function verifyDialog() {
    openDialog('核對紀錄', `<p>選一份抽獎紀錄檔（.json），這裡會用公布的種子重算每一次抽獎。檔案不會上傳。</p><div class="btns"><label class="primary button" for="record">選擇紀錄檔</label><input id="record" class="sr" type="file" accept=".json,application/json">${state.closedAt ? '<button class="line" id="thisOne">核對這一場</button>' : ''}</div><div id="verdict" role="status"></div>`, true);
    const report = r => {
      const v = L.verify(r), hex = x => esc(String(x || '').match(/.{1,8}/g)?.join(' ') || '');
      $('verdict').innerHTML = `<div class="verdict ${v.ok ? 'ok' : 'bad'}"><b>${v.ok ? '重算結果全部相同' : '對不起來'}</b><p>${v.ok ? `${esc(r.event?.name || '未命名活動')}，${r.participants.length} 人、${r.draws.length} 次抽獎。請再比對下面的封存碼和名單指紋，要和開獎前拍的照片一樣。` : `${esc(v.first.title)}：${esc(v.first.detail)}`}</p></div>
        ${v.ok ? `<dl><dt>封存碼</dt><dd><code>${hex(r.commitment)}</code></dd><dt>名單指紋</dt><dd><code>${hex(r.listFingerprint)}</code></dd><dt>現場數字</dt><dd>${esc(r.audience) || '沒有填'}</dd><dt>種子</dt><dd><code>${hex(r.seed)}</code></dd></dl>` : ''}
        <ol class="checks">${v.checks.map(c => `<li class="${c.ok ? '' : 'bad'}"><b>${esc(c.title)}</b><span>${esc(c.detail)}</span></li>`).join('')}</ol>`;
    };
    $('record').onchange = async e => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; let r = null; try { r = JSON.parse(await f.text()); } catch { /* verify 會回報格式錯誤 */ } report(r); };
    if ($('thisOne')) $('thisOne').onclick = () => report(L.buildRecord(state));
  }
  function settingsDialog() {
    openDialog('活動設定', `<form id="form"><label>活動名稱<input name="name" maxlength="40" value="${esc(state.name)}" placeholder="例如：2027 尾牙" autocomplete="off"></label>
      <label>開獎動畫<select name="pace">${[['short', '短，約 2 秒'], ['normal', '標準，約 5 秒'], ['long', '長，約 8 秒']].map(([v, t]) => `<option value="${v}" ${state.pace === v ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
      <label class="check"><input type="checkbox" name="sound" ${state.sound ? 'checked' : ''}>播放轉盤聲和鑼聲</label>
      <label class="check"><input type="checkbox" name="absentBack" ${state.options.absentBack ? 'checked' : ''} ${locked() ? 'disabled' : ''}>標記未到場的人，後面的獎項還能抽</label>${locked() ? '<p class="notice">抽過獎後，未到場規則不能再改。</p>' : ''}
      <div class="btns end"><button class="primary">儲存</button></div></form><hr><h3>重新開始</h3><p>彩排完按「清空抽獎結果」，名單和獎項會留著，封存碼會換新。</p><div class="btns"><button class="line" id="reset" ${state.draws.length || state.closedAt ? '' : 'disabled'}>清空抽獎結果</button><button class="line danger" id="wipe">刪除全部資料</button></div>`);
    $('form').onsubmit = e => { e.preventDefault(); const f = e.target.elements; state.name = L.clean(f.name.value, 40); state.pace = f.pace.value; state.sound = f.sound.checked; if (!locked()) state.options.absentBack = f.absentBack.checked; closeDialog(); commit(); };
    $('reset').onclick = async () => { if (await ask('清空抽獎結果？', `${state.draws.length} 次抽獎的結果會刪除，無法復原。名單和獎項會保留，並產生新的封存碼。`, '清空結果', true)) restart(state.people, state.prizes); };
    $('wipe').onclick = async () => { if (await ask('刪除全部資料？', '名單、獎項和得獎結果都會從這個瀏覽器刪除，無法復原。刪除後會回到範例。', '全部刪除', true)) { localStorage.removeItem(KEY); state = demo(); shown = PAGE; commit(); toast('已刪除，畫面上是範例資料'); } };
  }
  function restart(people, prizes) {
    state = fresh({ name: state.name, people, prizes, options: state.options, pace: state.pace, sound: state.sound, demoPeople: state.demoPeople, demoPrizes: state.demoPrizes }); lockUntil = 0; commit(); stage.show();
  }
  const saveRecord = () => download(fileName('抽獎紀錄') + '.json', JSON.stringify(L.buildRecord(state), null, 1), 'application/json');
  $('proofButtons').onclick = async e => {
    const k = e.target.closest('[data-proof]')?.dataset.proof;
    if (k === 'close') {
      const left = state.prizes.reduce((a, p) => a + L.remaining(state, p), 0);
      if (await ask('結束本場？', `${left ? `還有 ${left} 份獎品沒抽。` : ''}結束後會公布種子並下載紀錄檔，這一場不能再抽，也不能再改結果。`, '結束並下載紀錄')) { L.close(state, now()); state.view = { mode: 'end' }; commit(); stage.show(); saveRecord(); }
    } else if (k === 'record') saveRecord();
    else if (k === 'nextEvent') {
      const rest = state.prizes.map(p => ({ ...p, qty: L.remaining(state, p) })).filter(p => p.qty).map(p => ({ ...p, batch: Math.min(p.batch, p.qty) }));
      const r = await ask('開下一場？', `會產生新的封存碼，${rest.length ? `並留下還沒抽完的 ${rest.length} 個獎項` : '獎項要重新新增'}。目前這一場的紀錄會從畫面清掉，請先確認已經下載紀錄檔。`, '開下一場', false, '<label class="check"><input type="checkbox" name="skip" checked>這一場的得獎人不再參加</label>');
      if (r) { const won = new Set(r.skip ? L.results(state).filter(x => x.status === 'won').map(x => x.person.id) : []); restart(state.people.map(p => ({ ...p, off: p.off || won.has(p.id) })), rest); }
    }
  };

  /* ---------- 其他事件 ---------- */
  $('openStage').onclick = () => { if (state.closedAt) state.view = { mode: 'end' }; stage.open(); document.documentElement.requestFullscreen?.().catch(() => {}); };
  $('drawHere').onclick = () => act.draw();
  $('openScreen').onclick = () => { if (!window.open(location.pathname + '#screen', 'banquet-screen', 'popup,width=1280,height=720')) toast('瀏覽器擋住了新視窗，請允許這個網站開啟視窗。'); };
  $('mine').onclick = async () => { if (state.demoPeople) { if (locked()) { if (!await ask('清空試抽結果？', '試抽的結果會刪除，接著匯入你的名單。', '清空並匯入')) return; restart(state.people, state.prizes); } importDialog(); } else { state.prizes = state.prizes.filter(p => state.draws.some(d => d.prize.id === p.id)); state.demoPrizes = false; commit(); prizeDialog(); } };
  $('importPeople').onclick = importDialog; $('addPerson').onclick = personDialog; $('addPrize').onclick = () => prizeDialog(); $('openVerify').onclick = verifyDialog; $('openSettings').onclick = settingsDialog;
  $('search').oninput = $('filter').onchange = () => { shown = PAGE; renderPeople(); }; $('more').onclick = () => { shown += 200; renderPeople(); };
  $('peopleList').onclick = e => { const id = +e.target.closest('[data-person]')?.dataset.person; if (!id || locked()) return; const p = state.people.find(x => x.id === id); p.off = !p.off; printCache.dirty = true; commit(); $('peopleList').querySelector(`[data-person="${id}"]`)?.focus(); };
  $('dupes').onclick = e => {
    if (e.target.id !== 'seeDupes') return;
    const d = L.duplicates(state.people), by = new Map(state.people.map(p => [p.id, p])), block = (t, g) => g.length ? `<h3>${t}</h3><ul class="plainlist">${g.slice(0, 60).map(x => `<li>${x.map(i => { const p = by.get(i); return esc([p.name, p.dept, p.no].filter(Boolean).join('・')); }).join('<br>')}</li>`).join('')}</ul>` : '';
    openDialog('重複的資料', `<p>每一筆都會有一次抽獎機會。不該重複的，請在名單把多的那筆關掉。</p>${block('姓名、部門、工號完全相同', d.exact)}${block('同名，但部門或工號不同', d.sameName)}${block('不同姓名用了同一個工號', d.sameNo)}`);
  };
  $('draws').onclick = async e => {
    const a = e.target.closest('[data-absent]'); if (a) return act.absent(+a.dataset.number, +a.dataset.absent);
    if (e.target.closest('[data-undo]')) { const d = L.latest(state); if (await ask(`撤銷第 ${d.number} 次抽獎？`, `${d.winners.length} 位得獎人會回到可抽名單。這次撤銷會留在紀錄裡，重抽會用新的次序計算。`, '撤銷', true)) { L.undo(state, now()); state.view = { mode: 'idle', prize: d.prize.id }; lockUntil = 0; commit(); stage.show(); } }
  };
  $('audience').onchange = e => { act.audience(e.target.value); commit(); };
  $('proof').addEventListener('click', e => { const k = e.target.dataset.copy; if (k) copyText(k === 'commit' ? state.commit : print(), '已複製'); });
  const word = { won: '得獎', absent: '未到場', undone: '已撤銷' };
  $('csv').onclick = () => download(fileName('得獎名單') + '.csv', L.toCsv([['獎項', '獎品', '姓名', '部門', '工號', '狀態', '抽獎次序', '時間', '贊助'], ...L.results(state).map(r => [r.prize.name, r.prize.item, r.person.name, r.person.dept, r.person.no, word[r.status], r.number, new Date(r.at).toLocaleString('sv-SE'), r.prize.sponsor])]), 'text/csv;charset=utf-8');
  $('copy').onclick = () => {
    const by = new Map(); for (const r of L.results(state)) if (r.status === 'won') { const k = label(r.prize); (by.get(k) || by.set(k, []).get(k)).push(r.person.name + (r.person.dept ? `（${r.person.dept}）` : '')); }
    copyText([state.name, ...[...by].map(([k, v]) => `${k}：${v.join('、')}`)].filter(Boolean).join('\n'), '已複製得獎名單');
  };

  /* ---------- 啟動與視窗同步 ---------- */
  state = load() || demo();
  const channel = 'BroadcastChannel' in window ? new BroadcastChannel(KEY) : null;
  const stage = window.BanquetStage({ get: () => state, act, audience });
  if (audience) {
    document.title = '觀眾視窗｜尾牙抽獎'; stage.open();
    const hint = document.createElement('p'); hint.id = 'hint'; hint.textContent = '把這個視窗拖到投影機，點一下切成全螢幕'; $('stage').append(hint); setTimeout(() => hint.remove(), 9000);
    channel?.postMessage('screen'); if (channel) channel.onmessage = e => { if (e.data === 'ping') channel.postMessage('screen'); }; addEventListener('pagehide', () => channel?.postMessage('bye'));
  } else {
    document.querySelector('#banner .banquet').innerHTML = build(); document.querySelector('#banner .awning').innerHTML = awning();
    save(); render();
    if (channel) { channel.onmessage = e => { if (e.data === 'screen' || e.data === 'bye') { remote = e.data === 'screen'; render(); } }; channel.postMessage('ping'); }
  }
  addEventListener('storage', e => {
    if (e.key !== KEY) return;
    const next = load(); if (!next) return;
    const was = state; state = next; printCache = {};
    const isNew = state.view.mode === 'draw' && state.draws.length > was.draws.length && state.seed === was.seed;
    if (audience) stage.show(isNew); else { render(); if (!stage.busy) stage.show(); }
  });
})();
