// 辦桌圓桌的原創 SVG：紅桌巾、玻璃轉盤、九道菜、十副碗筷與紅色塑膠椅。
(() => {
  'use strict';
  const TAU = Math.PI * 2, n = x => Math.round(x * 10) / 10;
  const at = (r, deg) => [n(r * Math.cos(deg / 360 * TAU)), n(r * Math.sin(deg / 360 * TAU))];
  const ring = (count, fn, from = 0) => Array.from({ length: count }, (_, i) => fn(from + i * 360 / count, i)).join('');
  const put = (x, y, deg, body, extra = '') => `<g transform="translate(${n(x)} ${n(y)}) rotate(${n(deg)})${extra}">${body}</g>`;
  const dot = (x, y, r, fill, more = '') => `<circle cx="${n(x)}" cy="${n(y)}" r="${r}" fill="${fill}" ${more}/>`;
  let seed = 7, uid = 0;
  const rnd = (a, b) => { seed = (seed * 16807) % 2147483647; return a + (seed / 2147483647) * (b - a); };
  const scatter = (count, radius, fn) => Array.from({ length: count }, () => { const d = rnd(0, 360), r = radius * Math.sqrt(rnd(0, 1)); return fn(...at(r, d), rnd(0, 360)); }).join('');

  const plate = (r, tone = '#3f8f7b') => `<circle r="${r}" cy="5" fill="#3a060c" opacity=".28"/><circle r="${r}" fill="#fdfcf7"/><circle r="${r - 2.6}" fill="none" stroke="${tone}" stroke-width="1.7"/>${ring(28, d => { const [x, y] = at(r - 7.4, d); return dot(x, y, 1.25, tone, 'opacity=".75"'); })}<circle r="${r - 13}" fill="#f4f0e4"/><circle r="${r - 13}" fill="none" stroke="#dcd4bf" stroke-width="1"/>`;
  const leaf = (x, y, deg, s = 1, c = '#4b8b45') => put(x, y, deg, `<path d="M0 0C5-7 13-7 18 0C13 6 5 6 0 0Z" fill="${c}"/><path d="M2 0H15" stroke="#d6e8b8" stroke-width=".8"/>`, ` scale(${s})`);
  const scallion = (x, y, deg, c = '#5d9c4c') => put(x, y, deg, `<path d="M-9 0Q0-5 10 1" fill="none" stroke="${c}" stroke-width="2.1" stroke-linecap="round"/>`);

  const dishes = {
    // 紅蟳米糕
    crab: `<circle r="62" cy="5" fill="#3a060c" opacity=".28"/><circle r="62" fill="#b57f3e"/><circle r="62" fill="none" stroke="#8a5a26" stroke-width="2"/><circle r="55" fill="none" stroke="#dcae69" stroke-width="5" stroke-dasharray="9 3"/><circle r="50" fill="#8d5a2b"/>
      ${scatter(120, 47, (x, y, d) => put(x, y, d, '<ellipse rx="3.4" ry="1.6" fill="#b67b3d"/>'))}${scatter(46, 46, (x, y, d) => put(x, y, d, '<ellipse rx="3.2" ry="1.5" fill="#d3a062"/>'))}${scatter(12, 44, (x, y) => dot(x, y, 2.4, '#4a2a17'))}
      <g stroke="#c7401c" stroke-width="5" stroke-linecap="round" stroke-linejoin="round" fill="none"><path d="M-20 4L-35-1L-42 9M-19 11L-33 13L-38 24M-15 17L-26 25L-27 36M20 4L35-1L42 9M19 11L33 13L38 24M15 17L26 25L27 36"/><path d="M-18-8L-31-18M18-8L31-18" stroke-width="7"/></g>
      <g fill="#dd5526" stroke="#b43614" stroke-width="1.2"><path d="M-30-14C-42-16-45-31-34-39C-34-32-31-30-27-29C-26-33-27-37-29-40C-17-36-17-20-30-14Z"/><path d="M30-14C42-16 45-31 34-39C34-32 31-30 27-29C26-33 27-37 29-40C17-36 17-20 30-14Z"/><path d="M0-17C15-18 27-8 26 3C25 14 12 21 0 21C-12 21-25 14-26 3C-27-8-15-18 0-17Z"/></g>
      <path d="M-15-6C-7-11 7-11 15-6M-11 5Q0 10 11 5" stroke="#f79a63" stroke-width="2.4" fill="none" stroke-linecap="round"/>${dot(-6, -14, 2, '#32130c')}${dot(6, -14, 2, '#32130c')}`,
    // 清蒸魚
    fish: `<ellipse rx="69" ry="45" cy="5" fill="#3a060c" opacity=".28"/><ellipse rx="69" ry="45" fill="#fdfcf7"/><ellipse rx="66" ry="42" fill="none" stroke="#3f6ea8" stroke-width="1.7"/><ellipse rx="57" ry="33" fill="#efe3c4"/><ellipse rx="54" ry="30" fill="#c99b55" opacity=".42"/>
      <path d="M-46 0C-34-22 6-24 30-4L51-17C47-6 47 7 52 17L30 5C6 24-34 21-46 0Z" fill="#a9b4b3" stroke="#74807f" stroke-width="1.2"/><path d="M-42 2C-30 16 4 18 28 4C4 11-28 10-42 2Z" fill="#e3e6df"/><path d="M-27-13Q-20 0-27 13" stroke="#74807f" stroke-width="1.8" fill="none"/>${dot(-35, -4, 3.4, '#fff')}${dot(-35, -4, 1.8, '#222')}
      <path d="M-13-14L-4 8M1-15L10 7M15-12L21 5" stroke="#f3eee0" stroke-width="3.2" stroke-linecap="round"/>${[[-12, -4, 20], [-2, 2, -25], [6, -6, 40], [12, 3, 5], [-6, 8, -5], [18, -2, 65], [-18, 4, 80]].map(p => scallion(...p)).join('')}${[[0, -8, 10], [9, 8, -40], [-14, 9, 30]].map(p => scallion(...p, '#d5422d')).join('')}`,
    // 蒜泥蝦
    shrimp: plate(61, '#b8393d') + ring(9, d => { const [x, y] = at(32, d); return put(x, y, d + 90, `<path d="M-13 5C-14-9 4-15 12-4" fill="none" stroke="#ee7f4d" stroke-width="10.5" stroke-linecap="round"/><path d="M-13 5C-14-9 4-15 12-4" fill="none" stroke="#fbc29c" stroke-width="9" stroke-dasharray="2 4.6"/><path d="M12-4L20-7M12-4L20 0" stroke="#d94f28" stroke-width="3.4" stroke-linecap="round"/>`); }) + `<circle r="14" fill="#f7e48d"/><circle r="14" fill="none" stroke="#e0b935" stroke-width="2.6"/>${ring(8, d => `<path d="M0 0L${at(11, d)}" stroke="#fffbe0" stroke-width="1.6"/>`)}${leaf(-14, 3, 160, .8)}${leaf(12, -8, -40, .8)}`,
    // 五味拼盤
    cold: plate(63, '#3f6ea8') + [['#e9a24c', '#f6c987'], ['#d9695a', '#f0a394'], ['#f0e6cb', '#fffaf0'], ['#7da75a', '#abcb87'], ['#8a5b3c', '#b98962']].map(([a, b], i) => ring(1, () => [0, 1, 2, 3, 4].map(j => { const d = i * 72 + 8 + j * 13, [x, y] = at(33, d); return put(x, y, d + 90, `<ellipse rx="7.6" ry="14.5" fill="${a}" stroke="#5a2b1433" stroke-width="1"/><ellipse rx="4.6" ry="11" fill="${b}"/>`); }).join(''))).join('') + ring(7, d => { const [x, y] = at(6, d); return put(x, y, d, '<ellipse cx="3" rx="7" ry="4" fill="#ea6d86" stroke="#c74a66" stroke-width=".9"/>'); }) + dot(0, 0, 3.6, '#fbe18a'),
    // 桶仔雞
    chicken: plate(62, '#3f8f7b') + [-22, 0, 22].map((y, row) => [-3, -2, -1, 0, 1, 2, 3].map(i => put(i * 9.6 + (row % 2 ? 3 : 0), y + Math.abs(i) * (row === 1 ? 0 : 1.2) * (row ? -1 : 1), 8, `<rect x="-5" y="-11.5" width="10.6" height="23" rx="4.6" fill="#f7e6bf"/><path d="M-5-7A5 4.6 0 0 1 5.6-7V-4H-5Z" fill="#d68a2c"/><path d="M-5 8V-7" stroke="#c0782a" stroke-width=".8" opacity=".6"/>`)).join('')).join('') + leaf(-10, 40, 15, .95) + leaf(6, 41, -12, .95) + leaf(-6, 37, -60, .7, '#6aa852'),
    // 佛跳牆
    urn: `<circle r="60" cy="6" fill="#3a060c" opacity=".3"/><circle r="60" fill="#2f7763"/><circle r="60" fill="none" stroke="#1d5546" stroke-width="2"/><circle r="52" fill="none" stroke="#e9c56d" stroke-width="2.4"/>${ring(20, d => put(...at(55.8, d), d + 90, '<path d="M-3 1.6L0-1.8L3 1.6" stroke="#bfe0cf" stroke-width="1.3" fill="none"/>'))}<circle r="46" fill="#1e5b4a"/><circle r="42" fill="#7a3f12"/><circle r="42" fill="#c6832c" opacity=".55"/>
      ${[[-15, -14], [17, 14]].map(([x, y]) => `${dot(x, y, 12.5, '#4b2d1c')}${dot(x, y, 10.6, '#7b5033')}<path d="M${x - 7} ${y}H${x + 7}M${x} ${y - 7}V${y + 7}" stroke="#e9d3ad" stroke-width="2.6" stroke-linecap="round"/>`).join('')}${[[16, -18], [-20, 13], [-1, 27]].map(([x, y]) => `<ellipse cx="${x}" cy="${y}" rx="8" ry="6.8" fill="#fdf3dc"/><ellipse cx="${x - 2}" cy="${y - 2}" rx="3" ry="2" fill="#fff"/>`).join('')}${dot(0, 1, 7.6, '#d9903d')}${dot(0, 1, 4.6, '#f2bd72')}${dot(28, -1, 4.4, '#a3271f')}${dot(-31, -3, 4.4, '#a3271f')}<path d="M-6-31Q2-36 9-30" stroke="#f0ddb1" stroke-width="5" stroke-linecap="round" fill="none"/>`,
    // 炸芋丸
    balls: plate(58, '#b8393d') + [[0, 0], ...[0, 60, 120, 180, 240, 300].map(d => at(23, d + 12))].map(([x, y]) => `${dot(x, y + 2, 12.8, '#8b4a14')}${dot(x, y, 12.6, '#dc9738')}${dot(x - 2, y - 3, 8.6, '#edb75c')}<path d="M${n(x - 7)} ${n(y - 5)}Q${n(x - 3)} ${n(y - 10)} ${n(x + 3)} ${n(y - 9)}" stroke="#fff0c6" stroke-width="2" stroke-linecap="round" fill="none"/>`).join('') + leaf(32, 26, 30, .8) + leaf(-40, 24, 120, .8),
    // 水果盤
    fruit: plate(63, '#3f8f7b') + ring(5, d => put(...at(30, d), d + 90, '<path d="M-17 9A19 19 0 0 0 17 9L0-19Z" fill="#fbf3df"/><path d="M-17 9A19 19 0 0 0 17 9L15.6 6A17 17 0 0 1-15.6 6Z" fill="#3c8a47"/><path d="M-14 4.6A16 16 0 0 0 14 4.6L0-17Z" fill="#e6404d"/><path d="M-5 0v3M5 0v3M0-8v3" stroke="#3a1015" stroke-width="2" stroke-linecap="round"/>')) + ring(5, d => put(...at(36, d), d, `<circle r="10.4" fill="#ef8f24"/><circle r="8.6" fill="#fcc364"/>${ring(6, e => `<path d="M0 0L${at(7.4, e)}" stroke="#ef8f24" stroke-width="1.5"/>`)}`), 36) + scatter(9, 11, (x, y) => dot(x, y, 5, '#7b3f7f') + dot(x - 1.4, y - 1.6, 1.5, '#d3a9d6'))
  };
  const soup = `<circle r="83" cy="6" fill="#3a060c" opacity=".28"/><circle r="83" fill="#fdfcf7"/><circle r="80" fill="none" stroke="#b8393d" stroke-width="2"/>${ring(24, d => put(...at(73.5, d), d + 90, '<path d="M-5 2.6Q0-4.6 5 2.6" fill="none" stroke="#b8393d" stroke-width="1.8" stroke-linecap="round"/>'))}<circle r="66" fill="#e6dcc3"/><circle r="63" fill="#e7b75a"/><circle r="63" fill="#f4d78c" opacity=".55"/>
    ${[[-30, -20], [28, -26], [6, 33]].map(([x, y], i) => put(x, y, i * 25, `${dot(0, 0, 17, '#4b2d1c')}${dot(0, 0, 15, '#80563a')}<path d="M-9 0H9M-4.5-7.8L4.5 7.8M4.5-7.8L-4.5 7.8" stroke="#f0dcb8" stroke-width="3" stroke-linecap="round"/>`)).join('')}${[[-36, 18], [38, 12]].map(([x, y], i) => put(x, y, 30 + i * 70, `${dot(0, 0, 12, '#e9a320')}${dot(0, 0, 10, '#f9d25c')}${ring(8, d => dot(...at(7, d), 2, '#e4a51f'))}${dot(0, 0, 3.6, '#f7edcf')}`)).join('')}${[[-4, -44], [-8, 6], [44, -12], [-14, 44]].map(([x, y]) => put(x, y, x * 2, '<ellipse rx="7.4" ry="5.4" fill="#a62a20"/><path d="M-4-1Q0-3 4-1" stroke="#dc7462" stroke-width="1.4" fill="none"/>')).join('')}${[[14, -4, 20], [-48, -4, 80], [22, 48, -30], [-18, -50, 150], [2, 12, 60]].map(p => leaf(...p, .85)).join('')}`;

  function build({ seats = 10 } = {}) {
    seed = 7; const u = ++uid;
    const order = ['urn', 'fish', 'shrimp', 'crab', 'balls', 'cold', 'chicken', 'fruit'];
    const scallop = (() => { const c = 40, r = 414, out = [`M${at(r, 0)}`]; for (let i = 1; i <= c; i++) out.push(`Q${at(r + 13, (i - .5) * 360 / c)} ${at(r, i * 360 / c)}`); return out.join('') + 'Z'; })();
    const stools = ring(seats, d => put(...at(452, d), d, '<circle r="54" cy="7" fill="#1e0307" opacity=".42"/><circle r="53" fill="#c42a22"/><circle r="53" fill="none" stroke="#e85a48" stroke-width="3"/><circle r="40" fill="none" stroke="#9c1b17" stroke-width="2"/><circle r="6" fill="#5f0d0c"/>'), 18);
    const places = ring(seats, d => put(...at(332, d), d + 90, `<circle r="35" cy="4" fill="#3a060c" opacity=".24"/><circle r="35" fill="#fdfcf7"/><circle r="32" fill="none" stroke="#3f8f7b" stroke-width="1.6"/><circle r="22" cy="1" fill="#e9e3d3"/><circle r="21" fill="#fffef9"/><circle r="15.5" fill="#f1ebdc"/><path d="M46-29V30M51.5-29V30" stroke="#e6c27a" stroke-width="3.1" stroke-linecap="round"/><path d="M46-29V-15M51.5-29V-15" stroke="#7b1620" stroke-width="3.1" stroke-linecap="round"/><circle cx="-49" cy="-16" r="13" fill="#fdfcf7" stroke="#d8d2c0" stroke-width="1"/><circle cx="-49" cy="-16" r="9.6" fill="#c67b2b"/>`));
    const layer = (name, body) => `<svg class="${name}" viewBox="-520 -520 1040 1040" aria-hidden="true" focusable="false">${body}</svg>`;
    return layer('cloth', `<defs><radialGradient id="cloth${u}" cx=".42" cy=".36" r=".72"><stop offset="0" stop-color="#d23a40"/><stop offset=".55" stop-color="#b01f2d"/><stop offset="1" stop-color="#7d0f1d"/></radialGradient></defs>
      <g>${stools}</g><circle r="418" cy="16" fill="#1e0307" opacity=".45"/><path d="${scallop}" fill="url(#cloth${u})"/>
      <g stroke="#5d0914" stroke-width="7" opacity=".16">${ring(40, d => `<path d="M${at(384, d)}L${at(416, d)}"/>`)}</g><g stroke="#ff8d83" stroke-width="3" opacity=".22">${ring(40, d => `<path d="M${at(386, d)}L${at(420, d)}"/>`, 4.5)}</g>
      <circle r="381" fill="none" stroke="#e9c56d" stroke-width="2.4"/><circle r="374" fill="none" stroke="#e9c56d" stroke-width="5" stroke-dasharray="2 11" stroke-linecap="round"/>
      ${places}<circle r="278" cy="9" fill="#3a060c" opacity=".34"/>`) +
      layer('susan', `<defs><radialGradient id="glass${u}" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#cfe9de"/><stop offset=".62" stop-color="#9dcfbd" stop-opacity=".97"/><stop offset="1" stop-color="#5f9f8a" stop-opacity=".95"/></radialGradient></defs><circle r="276" fill="url(#glass${u})"/><circle r="273" fill="none" stroke="#d8f3e8" stroke-width="5" opacity=".8"/><circle r="266" fill="none" stroke="#2f7763" stroke-width="1.8" opacity=".9"/>${soup}${order.map((k, i) => put(...at(185, i * 45), i * 45 + 90, dishes[k], ' scale(1.1)')).join('')}`) +
      layer('shine', '<g fill="none" stroke="#fff" stroke-width="8" stroke-linecap="round" opacity=".55"><path d="M-196-172A262 262 0 0 1-30-259"/><path d="M-222-138A262 262 0 0 0-233-114"/></g>');
  }
  // 遮雨棚的紅白藍帆布垂邊。
  function awning() {
    const u = ++uid, w = 60, c = ['#c52b2f', '#f6f0e2', '#2b5c9c', '#f6f0e2'];
    return `<svg width="100%" height="100%" aria-hidden="true" focusable="false"><defs><pattern id="tent${u}" width="${w * 4}" height="66" patternUnits="userSpaceOnUse">${c.map((f, i) => `<path d="M${i * w} 0h${w}v36a${w / 2} 23 0 0 1-${w} 0Z" fill="${f}"/><path d="M${i * w} 36a${w / 2} 23 0 0 0 ${w} 0" fill="none" stroke="#2b050a" stroke-opacity=".28" stroke-width="2.4"/>`).join('')}</pattern><linearGradient id="fold${u}" x2="0" y2="1"><stop offset="0" stop-color="#25040a" stop-opacity=".62"/><stop offset="1" stop-color="#25040a" stop-opacity="0"/></linearGradient></defs><rect width="100%" height="62" fill="url(#tent${u})"/><rect width="100%" height="36" fill="url(#fold${u})"/></svg>`;
  }
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
  window.Banquet = { build, awning, esc };
})();
