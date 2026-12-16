import { TRIP, MEMBERS, RESOLVER_URL } from './config.js?v=26';
import { createStore, isFirebase, COLLS } from './store.js?v=26';
import { SPOTS } from './spots.js?v=26';

/* ================= 常數 ================= */
const marksOf = c => Object.keys(c.marks || {}).filter(k => c.marks[k] && member(k));
const isDone = c => c.per ? MEMBERS.every(m => (c.marks || {})[m.id]) : !!c.done;
const px = (n, c = '') => `<img class="px ${c}" src="icons/${n}.png?v=2" alt="" draggable="false">`;
const CATS = {
  sight: { name: '景點', emo: px('camera'), c: 'sky' },
  food:  { name: '吃',   emo: px('bowl'), c: 'yellow' },
  cafe:  { name: '咖啡甜點', emo: px('coffee'), c: 'lav' },
  shop:  { name: '購物', emo: px('bag'), c: 'coral' },
  other: { name: '其他', emo: px('grid'), c: 'mint' },
};
const REGIONS = ['那霸', '南部', '中部', '北部', '離島'];
const DAYC = ['yellow', 'mint', 'coral', 'lav', 'sky'];
const SLOTS = ['上午', '中午', '午後', '傍晚', '晚上'];
const STAYMIN = [30, 45, 60, 90, 120, 150, 180, 240];
const WK = '日一二三四五六';
const N = TRIP.days;

const SEED = [
  ['證件與入境', '護照效期 6 個月以上', '台灣護照入境日本觀光免簽，最長停留 90 天。'],
  ['證件與入境', 'Visit Japan Web 入境登錄', '出發前每人線上填好，拿到 QR Code 截圖存手機，入境時出示。'],
  ['證件與入境', '行李別帶肉製品、新鮮蔬果', '肉乾、肉鬆等不可帶入日本；長輩藥品放原包裝。'],
  ['自駕租車', '台灣駕照正本＋日文譯本', '譯本到監理站辦，每位會開車的人都要帶正本和譯本。'],
  ['自駕租車', '租車預約', '5 人加行李，確認車型夠大；加租 ETC 卡，高速公路比較方便。'],
  ['自駕租車', '主駕駛本人信用卡', '取車時刷押金，英文姓名要和護照一致。'],
  ['自駕租車', '保險加保全險（含 NOC）', '確認免責補償與營業損失（NOC）是否都有涵蓋。'],
  ['自駕租車', '取車、還車時間與地點', '那霸機場的租車公司多半要搭接駁車，預留時間。'],
  ['預約與訂位', '每晚住宿訂好', '訂好後到「住宿」頁填入，行程頁會自動帶出每天起點與終點。'],
  ['預約與訂位', '熱門景點門票', '美麗海水族館等可以先線上買票。'],
  ['預約與訂位', '想吃的餐廳訂位', '5 人建議先訂位或避開尖峰時段。'],
  ['通訊與金錢', '上網方案（eSIM／漫遊）', '開車導航要靠網路，至少兩支手機有網路。'],
  ['通訊與金錢', '日圓現金', '小店、市場、停車場常只收現金。'],
  ['通訊與金錢', '手機架、車充、行動電源', '日本插座和台灣一樣，一般不用轉接頭。'],
  ['行李與穿著', '1 月沖繩約 15–20 度，帶薄外套', '海邊風大，洋蔥式穿搭；可能下雨，帶折傘。'],
  ['行李與穿著', '好走的鞋、長輩常備藥', ''],
];

/* ================= 狀態 ================= */
const S = { places: [], stops: [], stays: [], checklist: [], days: [] };
const loaded = new Set();
const UI = { cat: 'all', region: 'all', flag: 'all', mapBig: false, picking: null };
let store = null;
let me = localStorage.getItem('okn:me');
let code = localStorage.getItem('okn:code');

/* ================= 小工具 ================= */
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const member = id => MEMBERS.find(m => m.id === id);
const mname = id => member(id)?.name || '某人';
const safeUrl = u => (/^https:\/\//i.test(u || '') ? u : '');
const dayDate = n => { const d = new Date(TRIP.start + 'T00:00:00'); d.setDate(d.getDate() + n - 1); return d; };
const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const md = d => `${d.getMonth() + 1}/${d.getDate()}`;
const mdw = d => `${md(d)}（${WK[d.getDay()]}）`;
const isoToMd = s => { if (!s) return ''; const d = new Date(s + 'T00:00:00'); return md(d); };
const place = id => S.places.find(p => p.id === id);
const stopOf = pid => S.stops.find(s => s.placeId === pid);
const byOrder = (a, b) => (a.order ?? 0) - (b.order ?? 0);
const dayStops = n => S.stops.filter(s => s.day === n && !s.meal && place(s.placeId)).sort(byOrder);   // 只有景點
const dayAll = n => S.stops.filter(s => s.day === n && (s.meal || place(s.placeId))).sort(byOrder);     // 景點＋三餐
const MEALS = { breakfast: '早餐', lunch: '午餐', dinner: '晚餐' };
const mealName = s => (place(s.placeId) || {}).name || s.text || '';
const dayMeta = n => S.days.find(d => d.id === 'd' + n) || {};
const hasLL = o => o && typeof o.lat === 'number' && typeof o.lng === 'number';
const minsLabel = m => !m ? '' : m < 60 ? `${m} 分` : `${(m / 60).toFixed(m % 60 ? 1 : 0)} 小時`;

function stayForNight(n) { // 第 n 天晚上住哪
  if (n >= N) return null;
  const d = iso(dayDate(n));
  return S.stays.find(s => s.checkin && s.checkout && s.checkin <= d && d < s.checkout) || null;
}
const inOkinawa = ll => ll && ll.lat > 24 && ll.lat < 28.5 && ll.lng > 122.5 && ll.lng < 131.5;
const cidOf = u => (String(u || '').match(/[?&]cid=(\d+)/) || [])[1];
function guessRegion(lat, lng) {
  if (lng < 127.5 || lng > 128.4 || lat < 26.0) return '離島';
  if (lat >= 26.55) return '北部';
  if (lat >= 26.3) return '中部';
  if (lat >= 26.19 && lat < 26.26 && lng < 127.73) return '那霸';
  return '南部';
}
function parseCoords(url) {
  if (!url) return null;
  const pats = [/!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/, /@(-?\d+\.\d+),(-?\d+\.\d+)/, /[?&](?:q|query|ll|destination)=(-?\d+\.\d+),\s*(-?\d+\.\d+)/];
  for (const p of pats) { const m = decodeURIComponent(url).match(p); if (m) return { lat: +m[1], lng: +m[2] }; }
  return null;
}
/* ---------- 實際道路路線（OSRM 公開服務，失敗就退回直線估算） ---------- */
const ROUTES = (() => { try { return JSON.parse(localStorage.getItem('oki-routes') || '{}'); } catch (e) { return {}; } })();
const routePending = new Set();
const rkey = (a, b) => [a, b].map(p => (+p.lat).toFixed(4) + ',' + (+p.lng).toFixed(4)).join('|');
function routeOf(a, b) {
  const k = rkey(a, b), r = ROUTES[k];
  if (r && r.g) return r;
  if (r && r.fail && Date.now() - r.fail < 600000) return null;
  if (!routePending.has(k)) {
    routePending.add(k);
    fetch(`https://router.project-osrm.org/route/v1/driving/${a.lng},${a.lat};${b.lng},${b.lat}?overview=full&geometries=geojson`)
      .then(x => x.json()).then(j => {
        const rt = j.routes && j.routes[0];
        if (!rt) throw 0;
        const g = rt.geometry.coordinates.filter((_, i, arr) => i % Math.ceil(arr.length / 300) === 0 || i === arr.length - 1).map(c => [c[1], c[0]]);
        ROUTES[k] = { g, km: Math.round(rt.distance / 100) / 10, min: Math.max(1, Math.round(rt.duration / 60)) };
        try { localStorage.setItem('oki-routes', JSON.stringify(ROUTES)); } catch (e) {}
      }).catch(() => { ROUTES[k] = { fail: Date.now() }; })
      .finally(() => { routePending.delete(k); schedule(); });
  }
  return null;
}
const kmBetween = (a, b) => { const R = 6371, r = x => x * Math.PI / 180, dLat = r(b.lat - a.lat), dLng = r(b.lng - a.lng); const h = Math.sin(dLat / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(dLng / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(h)); };
function driveMin(a, b) {
  const R = 6371, r = x => x * Math.PI / 180;
  const dLat = r(b.lat - a.lat), dLng = r(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(dLng / 2) ** 2;
  const km = 2 * R * Math.asin(Math.sqrt(h)) * 1.3;
  return Math.max(5, Math.round(km / 40 * 60 / 5) * 5);
}
const gmapUrl = p => safeUrl(p.gmap) || `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(p.name + (p.address ? ' ' + p.address : ' 沖繩'))}`;
function gEmbed(p) {
  const q = hasLL(p) && !p.name ? `${p.lat},${p.lng}` : `${p.name}${/沖|okinawa/i.test(p.name) ? '' : ' 沖縄'}`;
  const cid = cidOf(p.gmap);
  const src = cid ? `https://www.google.com/maps?cid=${cid}&output=embed&hl=zh-TW` : `https://www.google.com/maps?q=${encodeURIComponent(q)}${hasLL(p) ? `&ll=${p.lat},${p.lng}&z=15` : ''}&output=embed&hl=zh-TW`;
  return `<div class="gembed"><iframe loading="lazy" src="${esc(src)}" title="Google 地圖"></iframe><button class="gcover" data-act="gunlock"><span>點一下操作地圖</span></button><span class="lb">Google 地圖</span></div>`;
}
function fitEmbeds() {
  document.querySelectorAll('.gembed').forEach(el => {
    const w = el.clientWidth; if (!w) return;
    const s = Math.min(1, w / 420), f = el.querySelector('iframe');
    f.style.transform = `scale(${s})`; el.style.height = Math.round(420 * s * (+el.dataset.r || 0.62)) + 'px';
  });
}
window.addEventListener('resize', fitEmbeds);
const navUrl = p => !hasLL(p) && cidOf(p.gmap) ? `https://www.google.com/maps?cid=${cidOf(p.gmap)}` : `https://www.google.com/maps/dir/?api=1&destination=${hasLL(p) ? p.lat + ',' + p.lng : encodeURIComponent(p.name + ' 沖繩')}&travelmode=driving`;

function toastAct(msg, label, actName) {
  const t = $('#toast'); t.innerHTML = `<span>${esc(msg)}</span><button data-act="${actName}">${esc(label)}</button>`; t.classList.add('show', 'act');
  clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('show', 'act'), 5000);
}
function afterAdd(id, name) {
  if (!id) return;
  UI.just = id; UI.cat = UI.region = UI.flag = 'all';
  clearTimeout(afterAdd.t); afterAdd.t = setTimeout(() => { UI.just = null; schedule(); }, 6000);
  if (!location.hash.startsWith('#/pool')) location.hash = '#/pool';
  schedule();
  setTimeout(() => { toastAct(`已加入「${name}」`, '＋ 再加一個', 'quickadd'); document.querySelector('.pc.just')?.scrollIntoView({ block: 'center', behavior: 'smooth' }); }, 120);
}
function toast(msg) { $('#toast').classList.remove('act'); const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('show'), 2200); }
async function act(fn, ok) { try { await fn(); if (ok) toast(ok); } catch (e) { console.error(e); toast('存檔失敗：' + (e.code || e.message || e)); } }

const avIn = m => m.img ? `<img src="${esc(m.img)}" alt="${esc(m.short)}">` : esc(m.short);
const thoughtPreview = p => {
  const ids = thoughtIds(p); if (!ids.length) return '';
  const k = ids.includes(p.updatedBy) ? p.updatedBy : ids[0];
  const txt = String((p.thoughts || {})[k] || '').trim().replace(/\s+/g, ' ');
  return `<div class="cm pv">${avatar(k)}<span class="pt"><b>${esc(mname(k))}</b>：${esc(txt)}</span>${ids.length > 1 ? `<span class="pn">+${ids.length - 1}</span>` : ''}</div>`;
};
const avatar = id => { const m = member(id); return m ? `<span class="av" style="background:${m.color}" title="${esc(m.name)}">${avIn(m)}</span>` : ''; };
const thoughtIds = p => MEMBERS.map(m => m.id).filter(k => String((p.thoughts || {})[k] || '').trim());
const wantIds = p => Object.keys(p.wants || {}).filter(k => p.wants[k] && member(k));

/* ================= 路由 ================= */
function route() {
  const h = location.hash.replace(/^#\/?/, '');
  const [a, b] = h.split('/');
  if (a === 'day') { const n = Math.min(N, Math.max(1, +b || 1)); return { v: 'day', n }; }
  if (['pool', 'prep', 'stay'].includes(a)) return { v: a };
  return { v: 'home' };
}
const go = h => { if (location.hash === h) render(); else location.hash = h; };
window.addEventListener('hashchange', () => { closeSheet(); render(); window.scrollTo(0, 0); });

/* ================= 圖示 ================= */
const ICON = { home: px('suitcase'), pool: px('map'), day: px('calendar'), prep: px('clipboard'), stay: px('house') };

/* ================= 主畫面 ================= */
function render() {
  const app = $('#app');
  if (!me || (isFirebase && !code)) { renderGate(); return; }
  const r = route();
  const accent = r.v === 'home' ? 'yellow' : r.v === 'pool' ? 'mint' : r.v === 'day' ? DAYC[r.n - 1] : r.v === 'prep' ? 'lav' : 'sky';
  document.documentElement.style.setProperty('--accent', `var(--${accent})`);
  document.documentElement.style.setProperty('--accent-s', `var(--${accent}-s)`);
  document.querySelector('meta[name=theme-color]').content = getComputedStyle(document.documentElement).getPropertyValue('--' + accent).trim();

  const withMap = ['pool', 'day', 'stay'].includes(r.v);
  if (!app.dataset.shell) {
    app.innerHTML = `<div id="top"></div><div id="mapwrap"><div id="map"></div><div id="pickhint"></div></div><div id="body"></div><nav class="tabs" id="tabs"></nav>`;
    app.dataset.shell = '1';
    initMap();
  }
  app.classList.toggle('wide', withMap);
  $('#mapwrap').classList.toggle('hidden', !withMap);
  $('#mapwrap').classList.toggle('big', r.v === 'pool' && UI.mapBig);

  const banner = isFirebase ? '' : `<div class="banner">示範模式：資料只存在這支手機。設定 Firebase 後全家即可同步。</div>`;
  $('#top').innerHTML = banner + renderHead(r);
  const body = { home: viewHome, pool: viewPool, day: viewDay, prep: viewPrep, stay: viewStay }[r.v](r);
  $('#body').innerHTML = body;
  $('#tabs').innerHTML = renderTabs(r);
  const rk = location.hash;
  if (L.Browser.mobile && map && withMap && rk !== render.lockKey) { render.lockKey = rk; map.dragging.disable(); if (!$('#maplock')) $('#mapwrap').insertAdjacentHTML('afterbegin', '<button id="maplock" class="maplock" data-act="mapunlock">點一下移動地圖</button>'); }
  $('#pickhint').innerHTML = UI.picking ? `<div class="pickhint"><span>${px('pin','s')} 在地圖上點一下，設定「${esc(UI.picking.draft.name || '這個地點')}」的位置</span><button class="btn sm" data-act="cancelpick">取消</button></div>` : '';
  updateMap(r);
  if (r.v === 'day') initSortable(r.n);
}

function renderHead(r) {
  const meM = member(me);
  const left = `<button class="circ me" data-act="settings" style="background:${meM?.color || 'var(--card)'}" aria-label="我是誰／設定">${meM ? avIn(meM) : '?'}</button>`;
  const dates = cur => `<div class="dates">${Array.from({ length: N }, (_, i) => { const d = dayDate(i + 1); const on = cur === i + 1; return `<button class="dt ${on ? 'on' : cur ? 'dim' : ''}" data-act="go" data-v="#/day/${i + 1}"><small>${WK[d.getDay()]}</small><span>${d.getDate()}</span></button>`; }).join('')}</div>`;
  const span = `${md(dayDate(1))} → ${md(dayDate(N))}`;
  let mid = '', right = '', extra = '';
  if (r.v === 'home') { mid = `${esc(TRIP.eyebrow)}<small>${span}</small>`; right = `<button class="circ" data-act="share" aria-label="分享連結"><span class="ci">${px('link')}</span></button>`; extra = dates(0); }
  if (r.v === 'pool') { mid = `景點池<small>${S.places.length} 個景點</small>`; right = `<button class="circ" data-act="mapbig" aria-label="放大地圖">${UI.mapBig ? '⤡' : '⤢'}</button>`; }
  if (r.v === 'day') { mid = `DAY ${String(r.n).padStart(2, '0')}<small>${mdw(dayDate(r.n))}</small>`; right = `<button class="circ" data-act="dayedit" data-n="${r.n}" aria-label="編輯這天"><span class="ci">${px('pencil')}</span></button>`; extra = dates(r.n); }
  if (r.v === 'prep') { mid = `行前準備<small>${S.checklist.filter(isDone).length} / ${S.checklist.length}</small>`; right = `<button class="circ" data-act="chkform" aria-label="新增">＋</button>`; }
  if (r.v === 'stay') { mid = `住宿<small>${N - 1} 晚</small>`; right = `<button class="circ" data-act="stayform" aria-label="新增">＋</button>`; }
  return `<header class="head"><div class="hbar">${left}<div class="htitle">${mid}</div>${right}</div>${extra}</header>`;
}

function renderTabs(r) {
  const cur = r.v === 'day' ? 'day' : r.v;
  const lastDay = +(sessionStorage.getItem('okn:lastday') || 1);
  if (r.v === 'day') sessionStorage.setItem('okn:lastday', r.n);
  const t = [['home', '總覽', '#/home'], ['pool', '景點', '#/pool'], ['day', '行程', `#/day/${r.v === 'day' ? r.n : lastDay}`], ['prep', '行前', '#/prep'], ['stay', '住宿', '#/stay']];
  return t.map(([k, l, h]) => `<button class="tab ${cur === k ? 'on' : ''}" data-act="go" data-v="${h}"><span class="ic">${ICON[k]}</span><span class="lb">${l}</span></button>`).join('');
}

/* ---------- 總覽 ---------- */
function viewHome() {
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const diff = Math.round((dayDate(1) - today) / 864e5);
  let big;
  if (diff > 0) big = `<div class="n">${diff}</div><div class="l">天後<br>出發 ${px('plane','s')}</div>`;
  else if (diff > -N) big = `<div class="n">D${1 - diff}</div><div class="l">旅程中<br>玩得開心</div>`;
  else big = `<div class="n">✓</div><div class="l">旅程<br>結束了</div>`;
  const done = S.checklist.filter(isDone).length, tot = S.checklist.length;
  const sched = S.places.filter(p => stopOf(p.id)).length;
  const booked = Array.from({ length: N - 1 }, (_, i) => stayForNight(i + 1)).filter(Boolean).length;
  const days = Array.from({ length: N }, (_, i) => {
    const n = i + 1, st = dayStops(n), meta = dayMeta(n), hl = place(meta.highlight);
    const title = meta.title || (st.length ? st.slice(0, 3).map(s => place(s.placeId).name).join('・') : '');
    const night = n === N ? px('plane', 's') + ' 回家' : px('house', 's') + ' ' + esc(stayForNight(n) ? stayForNight(n).name : '住宿待定');
    const empty = !title;
    return `<button class="day ${empty ? 'empty' : ''}" style="${empty ? '' : `background:var(--${DAYC[i]}-s)`}" data-act="go" data-v="#/day/${n}">
      <div class="dn"><small>DAY</small>${String(n).padStart(2, '0')}</div>
      <div style="min-width:0"><h4>${empty ? '<span style="color:var(--muted)">還沒排景點</span>' : esc(title)}</h4><p>${mdw(dayDate(n))}${hl ? '　★ ' + esc(hl.name) : ''}　${night}</p></div>
      <span class="go">${empty ? '＋' : '›'}</span></button>`;
  }).join('');
  return `<div class="pad">
    <div class="big">${big}<div class="r">${dayDate(1).getFullYear()}<br>${md(dayDate(1))} → ${md(dayDate(N))}</div></div>
    <div class="bar"><i style="width:${tot ? done / tot * 100 : 0}%"></i><span>行前 ${tot ? Math.round(done / tot * 100) : 0}%</span></div>
    <div class="grid">
      <button class="tile" data-act="go" data-v="#/pool"><div class="n">${S.places.length}</div><div class="l">景點池</div></button>
      <button class="tile" data-act="go" data-v="#/day/1"><div class="n">${sched}<small>/${S.places.length}</small></div><div class="l">已排進行程</div></button>
      <button class="tile" data-act="go" data-v="#/prep"><div class="n">${done}<small>/${tot}</small></div><div class="l">行前清單</div></button>
    </div>
    <div class="sl">${N} 天行程 <em data-act="go" data-v="#/stay">住宿 ${booked}/${N - 1} 晚</em></div>
    ${days}
  </div>`;
}

/* ---------- 景點池 ---------- */
function filteredPlaces() {
  return S.places.filter(p =>
    (UI.cat === 'all' || p.cat === UI.cat) &&
    (UI.region === 'all' || p.region === UI.region) &&
    (UI.flag === 'all' || (UI.flag === 'elder' && p.elder) || (UI.flag === 'rain' && p.rain) || (UI.flag === 'unsched' && !stopOf(p.id)))
  ).sort((a, b) => (b.id === UI.just) - (a.id === UI.just) || wantIds(b).length - wantIds(a).length || (b.createdAt || 0) - (a.createdAt || 0));
}
function placeCard(p) {
  const c = CATS[p.cat] || CATS.other, st = stopOf(p.id), w = wantIds(p);
  const just = p.id === UI.just;
  return `<button class="pc${just ? ' just' : ''}" data-act="place" data-id="${p.id}">
    <div class="emo" style="background:var(--${c.c})">${c.emo}</div>
    <div style="min-width:0"><h4>${esc(p.name)}${just ? ' <span class="jtag">剛加入</span>' : ''}</h4><div class="m">${esc(p.region || '')}${p.region ? '・' : ''}${esc(c.name)}　${esc(mname(p.by))} 加的${hasLL(p) ? '' : `　${px('pin','s')} 未上地圖`}</div>${thoughtPreview(p)}</div>
    <div class="r">${w.length ? `<span class="avs">${w.map(avatar).join('')}</span>` : `<span class="want">${px('heart','s dim')} 0</span>`}
    ${st ? `<span class="dtag" style="background:var(--${DAYC[st.day - 1]})">Day ${st.day}</span>` : ''}</div></button>`;
}
function viewPool() {
  const list = filteredPlaces();
  const chip = (k, v, l) => `<button class="chip ${UI[k] === v ? 'on' : ''}" data-act="filter" data-k="${k}" data-v="${v}">${l}</button>`;
  return `<div class="pad">
    <button class="btn dark full" data-act="quickadd">＋ 新增景點</button>
    <div class="frows">
      <div class="crow"><span class="cl">分類</span><div class="cs">${chip('cat', 'all', '全部')}${Object.entries(CATS).map(([k, c]) => chip('cat', k, c.emo + ' ' + c.name)).join('')}</div></div>
      <div class="crow"><span class="cl">地區</span><div class="cs">${chip('region', 'all', '全區')}${REGIONS.map(r => chip('region', r, r)).join('')}</div></div>
      <div class="crow"><span class="cl">標記</span><div class="cs">${chip('flag', 'all', '不限')}${chip('flag', 'elder', '👴 長輩友善')}${chip('flag', 'rain', '☔ 雨天可')}${chip('flag', 'unsched', '還沒排')}</div></div>
    </div>
    ${list.length ? list.map(placeCard).join('') : `<div class="empty-box">${S.places.length ? '沒有符合篩選的景點' : '景點池還是空的<br>按「＋ 新增景點」打名稱就能加'}</div>`}
  </div>`;
}

/* ---------- 每日行程 ---------- */
const AIRPORT = { lat: 26.1958, lng: 127.6459, name: '那霸機場' };
const timeSpan = t => `<span class="tt">${esc(t)}</span>`;
function endpoint(kind, n) {
  if (kind === 'start') {
    if (n === 1) return { label: '那霸機場 抵達', sub: '取車後出發' + ((dayMeta(1).fl_toT || dayMeta(1).arrive) ? '・' + timeSpan(dayMeta(1).fl_toT || dayMeta(1).arrive) : ''), icon: px('plane'), pt: AIRPORT };
    const s = stayForNight(n - 1);
    return s ? { label: s.name, sub: s.outTime ? `${esc(s.outTime)} 前退房` : '從住宿出發', icon: '⌂', stay: s } : { label: '住宿待定', sub: '到住宿頁新增', icon: '⌂' };
  }
  if (n === N) return { label: '那霸機場・回家', sub: '還車後搭機' + ((dayMeta(N).fl_fromT || dayMeta(N).depart) ? '・' + timeSpan(dayMeta(N).fl_fromT || dayMeta(N).depart) + ' 起飛' : ''), icon: px('plane'), pt: AIRPORT };
  const s = stayForNight(n);
  return s ? { label: s.name, sub: s.inTime ? `${esc(s.inTime)} 起可入住` : '今晚住這', icon: '⌂', stay: s } : { label: '今晚住宿待定', sub: '到住宿頁新增', icon: '⌂' };
}
function viewDay({ n }) {
  const st = dayStops(n), meta = dayMeta(n), hl = place(meta.highlight);
  const a = endpoint('start', n), b = endpoint('end', n);
  const prevStay = n > 1 ? stayForNight(n - 1) : null, nightStay = stayForNight(n);
  let warn = '';
  if (n > 1 && n < N && prevStay && nightStay) warn = prevStay.id === nightStay.id ? `${px('house','s')} 今天連住，不用帶行李。` : `${px('suitcase','s')} 今天退房換住宿：行李全部帶上車。`;
  if (n === N) warn = `${px('suitcase','s')} 最後一天：退房、加油、還車，預留時間到機場。`;
  const all = dayAll(n);
  const pts = [a.stay || a.pt, ...all.map(s => place(s.placeId)), b.stay || b.pt];
  const drv = i => { const x = pts[i], y = pts[i + 1]; return hasLL(x) && hasLL(y) ? (() => { const r = routeOf(x, y); return r ? `<div class="drv">${px('car','s')} 約 ${r.min} 分・${r.km} 公里</div>` : `<div class="drv">${px('car','s')} 約 ${driveMin(x, y)} 分（估）</div>`; })() : `<div class="gap"></div>`; };
  const ep = (e, cls) => `<div class="stop endpoint ${cls}" ${e.stay ? `data-act="stayinfo" data-id="${e.stay.id}"` : 'data-act="go" data-v="#/stay"'}><span class="mkn">${e.icon}</span><div class="body"><h4>${esc(e.label)}</h4><div class="m">${e.sub}</div></div></div>`;
  let rows = ep(a, 'start') + drv(0);
  let lastT = '', sn = 0;
  all.forEach((s, i) => {
    if (s.meal) {
      const p = place(s.placeId), nm = mealName(s), bad = s.time && lastT && s.time < lastT; if (s.time) lastT = s.time;
      rows += `<div class="stop meal ${nm ? '' : 'e'}" data-id="${s.id}" data-act="mealedit">
        <span class="mkn mealk">${px('bowl')}</span>
        <div class="body"><span class="t">${esc(MEALS[s.meal] || '用餐')}</span><h4>${nm ? esc(nm) : '＋ 還沒決定，點一下選'}</h4>${nm ? `<div class="m">${[s.time ? timeSpan(s.time) : '', p && p.region ? esc(p.region) : ''].filter(Boolean).join('・')}</div>` : ''}${p && p.hours ? `<div class="hr">🕘 ${esc(p.hours)}</div>` : ''}${bad ? `<div class="hr warnt">${px('warn','s')} 時間跟順序對不上</div>` : ''}</div>
        <span class="handle" data-act="noop">⋮⋮</span></div>` + drv(i + 1);
      return;
    }
    sn++;
    const p = place(s.placeId), isHl = meta.highlight === p.id;
    const bad = s.time && lastT && s.time < lastT; if (s.time) lastT = s.time;
    rows += `<div class="stop" data-id="${s.id}" data-act="place" data-pid="${p.id}">
      <span class="mkn ${isHl ? 'hl' : ''}" style="background:var(--${DAYC[n - 1]})">${sn}</span>
      <div class="body"><span class="t">${esc(s.slot || '上午')}</span>${isHl ? ' <span class="t" style="background:var(--ink);color:#fff">★ 主打</span>' : ''}<h4>${esc(p.name)}</h4><div class="m">${s.time ? timeSpan(s.time) + '・' : ''}${[minsLabel(p.stay), p.region].filter(Boolean).map(esc).join('・')}${hasLL(p) ? '' : `・${px('pin','s')} 還沒放上地圖，導航照常可用`}</div>${p.hours ? `<div class="hr">🕘 ${esc(p.hours)}</div>` : ''}${bad ? `<div class="hr warnt">${px('warn','s')} 時間跟順序對不上</div>` : ''}</div>
      <span class="handle" data-act="noop">⋮⋮</span></div>` + drv(i + 1);
  });
  rows += ep(b, 'end');
  const hlBox = hl
    ? `<button class="hl" data-act="place" data-id="${hl.id}"><div><div class="tg">${px('star','s')} 本日主打</div><h3>${esc(hl.name)}</h3><div class="s">${st.length} 站${meta.title ? '・' + esc(meta.title) : ''}</div></div><span class="ring"><b style="font-family:var(--num);font-size:18px">${st.length}</b></span></button>`
    : `<button class="hl" data-act="dayedit" data-n="${n}"><div><div class="tg">${px('star','s')} 本日主打</div><h3 style="opacity:.6">${st.length ? '點這裡選本日主打' : '先從景點池加入景點'}</h3><div class="s">${meta.title ? esc(meta.title) : mdw(dayDate(n))}</div></div><span class="ring"><b style="font-family:var(--num);font-size:18px">${st.length}</b></span></button>`;
  return `<div class="pad">
    ${flightCard(n)}
    ${hlBox}
    ${warn ? `<div class="warn">${warn}</div>` : ''}
    ${meta.note ? `<div class="daynote">${esc(meta.note)}</div>` : ''}
    <div class="sl">今日行程 <em>拖曳 ⋮⋮ 調整順序</em></div>
    <div id="stoplist">${rows}</div>
    <button class="btn dark full" style="margin-top:14px" data-act="picker" data-n="${n}">＋ 從景點池加入</button>
    ${cafeNear(n)}
  </div>`;
}

/* ---------- 順路咖啡甜點 ---------- */
function cafeNear(n) {
  const meta = dayMeta(n), regs = Array.isArray(meta.regions) ? meta.regions : [];
  const stops = dayAll(n).map(s => place(s.placeId)).filter(hasLL);
  const have = new Set(dayAll(n).map(s => s.placeId));
  const head = sub => `<div class="cafebox"><h3>${px('coffee','s')} 順路咖啡甜點</h3><div class="sub">${sub}</div>`;
  if (!regs.length && !stops.length) return head('先在右上角鉛筆選今天去的地區，或先排幾個景點，這裡就會列出順路的店。') + '</div>';
  let list = S.places.filter(p => p.cat === 'cafe' && !have.has(p.id)).map(p => {
    let best = null;
    if (hasLL(p)) stops.forEach(q => { const k = kmBetween(p, q); if (!best || k < best.k) best = { k, q }; });
    return { p, best };
  });
  list = regs.length ? list.filter(x => regs.includes(x.p.region)) : list.filter(x => x.best && x.best.k <= 10);
  list.sort((a, b) => (a.best ? a.best.k : 999) - (b.best ? b.best.k : 999));
  const sub = regs.length ? `今天走${regs.join('、')}，從景點池挑出這些地區的店` : '離今天景點 10 公里內，從景點池挑出的店';
  if (!list.length) return head(sub) + `<div class="cafe0">景點池裡還沒有符合的咖啡甜點，到「景點」加幾家吧。</div></div>`;
  return head(sub) + list.map(({ p, best }) => `<div class="cf" data-act="place" data-pid="${p.id}">
      <span class="ic">${px('coffee')}</span>
      <div style="min-width:0;flex:1"><b>${esc(p.name)}</b><small>${[esc(p.region || ''), best ? '距' + esc(best.q.name) + ' ' + (Math.round(best.k * 10) / 10) + ' km' : '', p.hours ? '🕘 ' + esc(p.hours) : ''].filter(Boolean).join('・')}</small></div>
      ${best ? `<span class="dist">${driveMin(p, best.q)} 分</span>` : ''}
      <button class="addm" data-act="cafeadd" data-pid="${p.id}" data-n="${n}">＋排入</button></div>`).join('') + '</div>';
}

/* ---------- 航班 ---------- */
const flightKind = n => n === 1 ? 'out' : n === N ? 'back' : null;
function flightCard(n) {
  const k = flightKind(n); if (!k) return '';
  const m = dayMeta(n), label = k === 'out' ? '去程' : '回程';
  const any = ['airline', 'no', 'from', 'fromT', 'to', 'toT', 'code', 'note'].some(f => m['fl_' + f]);
  if (!any) return `<button class="flcard empty" data-act="flight" data-n="${n}">${px('plane','s')} ${label}航班　<em>點一下填寫航班資訊</em></button>`;
  const dfl = k === 'out' ? ['桃園 TPE', '那霸 OKA'] : ['那霸 OKA', '桃園 TPE'];
  const side = (t, a, al) => `<div class="a" style="text-align:${al}"><b>${t ? esc(t) : '--:--'}</b><span>${esc(a)}</span></div>`;
  return `<button class="flcard" data-act="flight" data-n="${n}">
    <div class="ft"><span>${px('plane','s')} ${label}</span><span>${esc([m.fl_airline, m.fl_no].filter(Boolean).join(' '))}</span></div>
    <div class="fr">${side(m.fl_fromT, m.fl_from || dfl[0], 'left')}<div class="mid">→</div>${side(m.fl_toT, m.fl_to || dfl[1], 'right')}</div>
    ${m.fl_code || m.fl_note ? `<div class="fn">${[m.fl_code ? '訂位代號 ' + esc(m.fl_code) : '', m.fl_note ? esc(m.fl_note) : ''].filter(Boolean).join('・')}</div>` : ''}</button>`;
}
function openFlight(n) {
  const k = flightKind(n); if (!k) return; const m = dayMeta(n), label = k === 'out' ? '去程' : '回程';
  const dfl = k === 'out' ? ['桃園 TPE', '那霸 OKA'] : ['那霸 OKA', '桃園 TPE'];
  const fld = (name, lab, ph, type) => `<div class="f"><label>${lab}</label><input name="${name}" ${type ? `type="${type}"` : ''} value="${esc(m['fl_' + name] || '')}" placeholder="${esc(ph || '')}"></div>`;
  openSheet(`<form onsubmit="return false"><h2 style="font-size:20px;font-weight:900">${px('plane','s')} ${label}航班　${mdw(dayDate(n))}</h2>
    <div class="two">${fld('airline', '航空公司', '')}${fld('no', '班機', '')}</div>
    <div class="two">${fld('from', '出發機場', dfl[0])}${fld('fromT', '出發時間', '', 'time')}</div>
    <div class="two">${fld('to', '抵達機場', dfl[1])}${fld('toT', '抵達時間', '', 'time')}</div>
    ${fld('code', '訂位代號', '')}
    <div class="f"><label>備註（行李、報到時間…）</label><textarea name="note">${esc(m.fl_note || '')}</textarea></div>
    <div class="formacts"><button type="button" class="btn" data-act="close">取消</button><button type="button" class="btn dark" data-act="saveflight" data-n="${n}">儲存</button></div></form>`);
}
/* ---------- 三餐 ---------- */
function openMeal(id) {
  const s = S.stops.find(x => x.id === id); if (!s) return;
  const day = s.day, nm = mealName(s);
  const food = S.places.filter(p => p.cat === 'food' || p.cat === 'cafe');
  const missing = Object.entries(MEALS).filter(([k]) => !S.stops.some(x => x.day === day && x.meal === k));
  openSheet(`<h2 style="font-size:20px;font-weight:900">${esc(MEALS[s.meal] || '用餐')}　${mdw(dayDate(day))}</h2>
    <div class="f"><label>時間（選填）</label><input type="time" id="mealtime" value="${esc(s.time || '')}"></div>
    <div class="f"><label>從景點池選（點一下就選好）</label></div>
    ${food.length ? food.map(p => { const c = CATS[p.cat] || CATS.other; return `<button class="pc ${s.placeId === p.id ? 'just' : ''}" data-act="mealpick" data-id="${id}" data-pid="${p.id}"><div class="emo" style="background:var(--${c.c})">${c.emo}</div><div style="min-width:0"><h4>${esc(p.name)}</h4><div class="m">${esc(p.region || '')}${p.hours ? '・🕘 ' + esc(p.hours) : ''}</div></div></button>`; }).join('') : '<div class="empty-box">景點池還沒有「吃」或「咖啡甜點」的店</div>'}
    <div class="f" style="margin-top:12px"><label>或自己打（例如：飯店早餐）</label><input id="mealtext" value="${s.placeId ? '' : esc(s.text || '')}" placeholder="飯店早餐、便利商店…"></div>
    <div class="formacts"><button type="button" class="btn danger" data-act="mealdel" data-id="${id}" style="flex:0 0 auto">刪除這格</button><button type="button" class="btn" data-act="mealclear" data-id="${id}">清除</button><button type="button" class="btn dark" data-act="mealsave" data-id="${id}">儲存</button></div>
    ${missing.length ? `<div class="f" style="margin-top:12px"><label>補回餐格</label><div class="chips">${missing.map(([k, v]) => `<button class="chip" data-act="mealadd" data-n="${day}" data-v="${k}">＋ ${v}</button>`).join('')}</div></div>` : ''}`);
}
let mealSeeding = false;
async function seedMeals() {
  if (mealSeeding || !loaded.has('stops') || !loaded.has('days')) return;
  if (S.days.find(d => d.id === 'meta')?.mealsSeeded) return;
  mealSeeding = true;
  await store.set('days', 'meta', { mealsSeeded: true });
  const O = { breakfast: -1000, lunch: 1000, dinner: 1001 };
  await Promise.all(Array.from({ length: N }, (_, i) => i + 1).flatMap(n => Object.keys(MEALS).map(k => store.set('stops', `meal-d${n}-${k[0]}`, { day: n, meal: k, order: O[k], by: 'system' }))));
}

let flightSeeding = false;
async function seedFlights() {
  if (flightSeeding || !loaded.has('days')) return;
  if (S.days.find(d => d.id === 'meta')?.flightsSeeded) return;
  flightSeeding = true;
  await store.set('days', 'meta', { flightsSeeded: true });
  const fl = (no, from, fromT, to, toT) => ({ fl_airline: '樂桃航空 Peach', fl_no: no, fl_from: from, fl_fromT: fromT, fl_to: to, fl_toT: toT, fl_note: 'A320・Standard 票價' });
  if (!dayMeta(1).fl_no) await store.set('days', 'd1', fl('MM922', '桃園 TPE', '09:45', '那霸 OKA', '12:25'));
  if (!dayMeta(N).fl_no) await store.set('days', 'd' + N, fl('MM925', '那霸 OKA', '13:35', '桃園 TPE', '14:20'));
}

/* ---------- 行前 ---------- */
function viewPrep() {
  const done = S.checklist.filter(isDone).length, tot = S.checklist.length;
  const groups = [...new Set(S.checklist.map(c => c.group || '其他'))];
  const sorted = groups.map(g => [g, S.checklist.filter(c => (c.group || '其他') === g).sort((a, b) => (a.order ?? 0) - (b.order ?? 0))]);
  return `<div class="pad">
    <div class="big"><div class="n">${done}<span style="font-size:20px">/${tot}</span></div><div class="l">行前<br>準備進度</div><div class="r">全家共用<br>誰勾的都看得到</div></div>
    <div class="bar"><i style="width:${tot ? done / tot * 100 : 0}%"></i></div>
    ${sorted.map(([g, items]) => `<div class="sl">${esc(g)} <em>${items.filter(isDone).length}/${items.length}</em></div>` + items.map(c => `
      <div class="chk ${isDone(c) ? 'done' : ''}" data-act="chk" data-id="${c.id}">
        <span class="box ${c.per && (c.marks || {})[me] && !isDone(c) ? 'mine' : ''}">${(c.per ? (c.marks || {})[me] : c.done) ? '✓' : ''}</span>
        <div style="flex:1;min-width:0"><div class="t">${esc(c.text)}${c.per ? '<span class="pertag">每人</span>' : ''}</div>${c.detail ? `<div class="d">${esc(c.detail)}</div>` : ''}${c.per ? `<div class="pav">${MEMBERS.map(m => `<i class="${(c.marks || {})[m.id] ? '' : 'off'}" title="${esc(m.name)}">${avIn(m)}</i>`).join('')}<b>${marksOf(c).length}/${MEMBERS.length}</b></div>` : (c.done ? `<div class="by">✓ ${esc(mname(c.done.by))}・${new Date(c.done.at).getMonth() + 1}/${new Date(c.done.at).getDate()}</div>` : '')}</div>
        <button class="ed" data-act="chkform" data-id="${c.id}" aria-label="編輯"><span class="ci">${px('pencil')}</span></button>
      </div>`).join('')).join('')}
    <button class="btn full" style="margin-top:14px" data-act="chkform">＋ 新增項目</button>
  </div>`;
}

/* ---------- 住宿 ---------- */
function viewStay() {
  const nights = Array.from({ length: N - 1 }, (_, i) => stayForNight(i + 1));
  const list = [...S.stays].sort((a, b) => (a.checkin || '').localeCompare(b.checkin || ''));
  const strip = nights.map((s, i) => `<div style="flex:1;text-align:center;padding:7px 2px;border-right:${i < N - 2 ? 'var(--b)' : '0'};background:${s ? `var(--${DAYC[i]})` : 'transparent'}"><div style="font-size:10.5px;font-weight:800">${md(dayDate(i + 1))} 晚</div><div style="font-size:11.5px;font-weight:900;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${s ? esc(s.area || s.name) : '待定'}</div></div>`).join('');
  return `<div class="pad">
    <div style="display:flex;border:var(--b);border-radius:16px;overflow:hidden;background:var(--card)">${strip}</div>
    <div class="sl">住宿一覽 <em>${nights.filter(Boolean).length}/${N - 1} 晚已排</em></div>
    ${list.length ? list.map(s => {
      const nn = s.checkin && s.checkout ? Math.round((new Date(s.checkout) - new Date(s.checkin)) / 864e5) : 0;
      return `<div class="stay"><h4>${esc(s.name)}<span class="badge" style="background:${s.booked ? 'var(--mint)' : 'var(--yellow-s)'}">${s.booked ? '已訂' : '待訂'}</span></h4>
      <div class="n">${isoToMd(s.checkin)} → ${isoToMd(s.checkout)}　${nn} 晚　${esc(s.area || '')}</div>
      <ul>${s.address ? `<li>${px('pin','s')} ${esc(s.address)}</li>` : ''}${s.inTime || s.outTime ? `<li>⏰ 入住 ${esc(s.inTime || '—')}／退房 ${esc(s.outTime || '—')}</li>` : ''}${s.parking ? `<li>🅿️ ${esc(s.parking)}</li>` : ''}${s.note ? `<li>${px('chat','s')} ${esc(s.note)}</li>` : ''}${hasLL(s) ? '' : `<li style="color:#A33A26">${px('warn','s')} 還沒設定位置，地圖和車程會少這段</li>`}</ul>
      <div class="acts"><a class="btn sm" href="${esc(gmapUrl(s))}" target="_blank" rel="noopener">Google 地圖</a><a class="btn sm" href="${esc(navUrl(s))}" target="_blank" rel="noopener">🧭 導航</a><button class="btn sm" data-act="stayform" data-id="${s.id}">${px('pencil','s')} 編輯</button></div></div>`;
    }).join('') : `<div class="empty-box">還沒有住宿<br>訂好房後按「＋ 新增住宿」，每天的起點終點會自動帶出來</div>`}
    <button class="btn dark full" style="margin-top:14px" data-act="stayform">＋ 新增住宿</button>
  </div>`;
}

/* ================= 登入畫面 ================= */
function renderGate() {
  const app = $('#app'); app.dataset.shell = ''; app.className = '';
  let pick = me;
  app.innerHTML = `<div class="gate">
    <h1>${esc(TRIP.title)}<br><span>${md(dayDate(1))} → ${md(dayDate(N))}</span></h1>
    <p>${isFirebase ? '輸入家庭通關碼，選你是誰，就能一起編輯。' : '示範模式：資料只存在這支手機。選你是誰就能開始。'}</p>
    ${isFirebase ? `<div class="f"><label>家庭通關碼</label><input id="gcode" autocomplete="off" autocapitalize="off" placeholder="問耀文拿" value="${esc(code || new URLSearchParams(location.search).get('code') || '')}"></div>` : ''}
    <div class="f"><label>我是…</label><div class="members">${MEMBERS.map(m => `<button class="mem ${pick === m.id ? 'on' : ''}" data-id="${m.id}"><span class="av" style="background:${m.color}">${avIn(m)}</span>${esc(m.name)}</button>`).join('')}</div></div>
    <button class="btn dark full" id="gok" style="margin-top:22px">進入 →</button>
  </div>`;
  app.querySelectorAll('.mem').forEach(b => b.onclick = () => { pick = b.dataset.id; app.querySelectorAll('.mem').forEach(x => x.classList.toggle('on', x === b)); });
  $('#gok').onclick = async () => {
    const c = isFirebase ? $('#gcode').value.trim() : 'demo';
    if (isFirebase && !/^[\w-]{6,}$/.test(c)) return toast('通關碼至少 6 個英數字');
    if (!pick) return toast('先選你是誰');
    localStorage.setItem('okn:me', pick); me = pick;
    if (isFirebase) { localStorage.setItem('okn:code', c); code = c; }
    await boot();
  };
}

/* ================= 地圖 ================= */
let map, layer, lastFit = '';
function initMap() {
  map = L.map('map', { zoomControl: true, attributionControl: true }).setView([26.45, 127.85], 9);
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
  }).addTo(map);
  layer = L.layerGroup().addTo(map);
  if (L.Browser.mobile) map.dragging.disable();
  map.on('zoomend moveend', refreshLabels);
  map.on('click', e => {
    if (!UI.picking) return;
    const { lat, lng } = e.latlng;
    const pk = UI.picking; UI.picking = null;
    pk.draft.lat = +lat.toFixed(6); pk.draft.lng = +lng.toFixed(6);
    if (!pk.draft.region) pk.draft.region = guessRegion(lat, lng);
    render();
    (pk.kind === 'stay' ? openStayForm : openPlaceForm)(pk.id, pk.draft);
  });
}
const dot = c => L.divIcon({ className: '', html: `<div class="mk" style="background:var(--${c})"></div>`, iconSize: [12, 12], iconAnchor: [6, 6] });
const num = (t, bg, hl) => L.divIcon({ className: '', html: `<div class="mkn mm ${hl ? 'hl' : ''}" style="background:${bg}">${t}</div>`, iconSize: [22, 22], iconAnchor: [11, 11] });
/* 拉大後顯示名稱（膠囊），太擠的自動略過 */
const LABEL_ZOOM = 11;
let labelMks = [];
function refreshLabels() {
  if (!map) return;
  const show = map.getZoom() >= LABEL_ZOOM, boxes = [];
  labelMks.forEach(({ m, name }) => {
    let ok = false;
    if (show) {
      const pt = map.latLngToContainerPoint(m.getLatLng()), w = [...name].length * 12 + 22, h = 20;
      const box = { x1: pt.x + 8, x2: pt.x + 8 + w, y1: pt.y - h / 2, y2: pt.y + h / 2 };
      ok = !boxes.some(b => box.x1 < b.x2 + 3 && box.x2 > b.x1 - 3 && box.y1 < b.y2 + 2 && box.y2 > b.y1 - 2);
      if (ok) boxes.push(box);
    }
    if (ok) m.openTooltip(); else m.closeTooltip();
  });
}

function updateMap(r) {
  if (!map) return;
  layer.clearLayers();
  const pts = [];
  labelMks = [];
  const tip = (m, t) => { m.bindTooltip(esc(t), { permanent: true, direction: 'right', offset: [6, 0], className: 'maplb' }); labelMks.push({ m, name: t }); m.on('mouseover', () => m.openTooltip()); m.on('mouseout', refreshLabels); };
  if (r.v === 'pool') {
    filteredPlaces().filter(hasLL).forEach(p => {
      const m = L.marker([p.lat, p.lng], { icon: dot((CATS[p.cat] || CATS.other).c) }).addTo(layer);
      tip(m, p.name); m.on('click', () => !UI.picking && openPlace(p.id)); pts.push([p.lat, p.lng]);
    });
    S.stays.filter(hasLL).forEach(s => { tip(L.marker([s.lat, s.lng], { icon: num('⌂', 'var(--card)') }).addTo(layer), s.name); });
  }
  if (r.v === 'stay') {
    S.stays.filter(hasLL).forEach(s => { const m = L.marker([s.lat, s.lng], { icon: num('⌂', 'var(--sky)') }).addTo(layer); tip(m, s.name); pts.push([s.lat, s.lng]); });
  }
  if (r.v === 'day') {
    const n = r.n, meta = dayMeta(n), a = endpoint('start', n), b = endpoint('end', n);
    const line = [];
    if (a.pt) { tip(L.marker([a.pt.lat, a.pt.lng], { icon: num(px('plane'), 'var(--card)') }).addTo(layer), a.pt.name); line.push([a.pt.lat, a.pt.lng]); }
    if (hasLL(a.stay)) { tip(L.marker([a.stay.lat, a.stay.lng], { icon: num('⌂', 'var(--card)') }).addTo(layer), a.stay.name); line.push([a.stay.lat, a.stay.lng]); }
    let sn = 0;
    dayAll(n).forEach(s => {
      if (!s.meal) sn++;
      const p = place(s.placeId); if (!hasLL(p)) return;
      const m = L.marker([p.lat, p.lng], { icon: s.meal ? num(px('bowl'), '#FFE9B8') : num(sn, `var(--${DAYC[n - 1]})`, meta.highlight === p.id), zIndexOffset: 100 }).addTo(layer);
      tip(m, p.name); m.on('click', () => openPlace(p.id)); line.push([p.lat, p.lng]);
    });
    if (b.pt) { tip(L.marker([b.pt.lat, b.pt.lng], { icon: num(px('plane'), 'var(--lav)') }).addTo(layer), b.pt.name); line.push([b.pt.lat, b.pt.lng]); }
    if (hasLL(b.stay)) { tip(L.marker([b.stay.lat, b.stay.lng], { icon: num('⌂', 'var(--lav)') }).addTo(layer), b.stay.name); line.push([b.stay.lat, b.stay.lng]); }
    for (let i = 0; i < line.length - 1; i++) {
      const A = { lat: line[i][0], lng: line[i][1] }, B2 = { lat: line[i + 1][0], lng: line[i + 1][1] }, r2 = routeOf(A, B2);
      if (r2) L.polyline(r2.g, { color: '#1E1D1B', weight: 3.5, opacity: .85 }).addTo(layer);
      else L.polyline([line[i], line[i + 1]], { color: '#1E1D1B', weight: 2.5, dashArray: '6 7', opacity: .6 }).addTo(layer);
    }
    pts.push(...line);
  }
  refreshLabels();
  setTimeout(() => {
    map.invalidateSize();
    const key = JSON.stringify([r, UI.cat, UI.region, UI.flag, UI.mapBig, pts.length]);
    if (key !== lastFit) {
      lastFit = key;
      if (pts.length > 1) map.fitBounds(pts, { padding: [36, 36], maxZoom: 13 });
      else if (pts.length === 1) map.setView(pts[0], 12);
      else map.setView([26.45, 127.85], 9);
    }
    refreshLabels();
  }, 60);
}

/* ================= 拖曳排序 ================= */
let sortable;
function initSortable(n) {
  if (sortable) { sortable.destroy(); sortable = null; }
  const el = $('#stoplist'); if (!el || !window.Sortable) return;
  sortable = Sortable.create(el, {
    draggable: '.stop[data-id]', handle: '.handle', animation: 150, ghostClass: 'sortable-ghost',
    onEnd: () => {
      const ids = [...el.querySelectorAll('.stop[data-id]')].map(x => x.dataset.id);
      ids.forEach((id, i) => { const s = S.stops.find(x => x.id === id); if (s) s.order = i; });
      act(() => store.batchUpdate('stops', ids.map((id, i) => [id, { order: i }])));
      render();
    },
  });
}

/* ================= 底部面板 ================= */
function openSheet(html, back) {
  $('#sheet').innerHTML = `<div class="grab"></div><div class="sbar">${back ? `<button class="sback" data-act="${back.act}" data-id="${back.id || ''}">‹ ${esc(back.label)}</button>` : '<span></span>'}<button class="sx" data-act="close" aria-label="關閉">✕</button></div>` + html;
  $('#sheet').style.transform = '';
  $('#scrim').style.display = 'block';
  requestAnimationFrame(() => { $('#scrim').classList.add('show'); $('#sheet').classList.add('show'); fitEmbeds(); });
}
function closeSheet() {
  if (pickMap) { setTimeout(() => { if (pickMap && !$('#pickmap')?.isConnected) { pickMap.remove(); pickMap = null; } }, 300); }
  $('#scrim').classList.remove('show'); $('#sheet').classList.remove('show');
  setTimeout(() => { if (!$('#sheet').classList.contains('show')) $('#scrim').style.display = 'none'; }, 250);
}
$('#scrim').onclick = closeSheet;
{ // 頂端往下拉關閉
  const sh = $('#sheet'); let y0 = null, dy = 0;
  sh.addEventListener('touchstart', e => { const t = e.touches[0], top = sh.getBoundingClientRect().top; y0 = (t.clientY - top < 56 && !e.target.closest('input,button,select,textarea,a,iframe')) || (sh.scrollTop <= 0 && e.target.closest('.grab,.sbar')) ? t.clientY : null; dy = 0; }, { passive: true });
  sh.addEventListener('touchmove', e => { if (y0 == null) return; dy = Math.max(0, e.touches[0].clientY - y0); sh.style.transition = 'none'; sh.style.transform = `translate(-50%, ${dy}px)`; }, { passive: true });
  sh.addEventListener('touchend', () => { if (y0 == null) return; sh.style.transition = ''; sh.style.transform = ''; if (dy > 80) closeSheet(); y0 = null; });
}

/* ---------- 景點詳情 ---------- */
function openPlace(id) {
  const p = place(id); if (!p) return;
  const c = CATS[p.cat] || CATS.other, st = stopOf(id), w = wantIds(p), mine = !!(p.wants || {})[me];
  const dayOpts = sel => Array.from({ length: N }, (_, i) => `<option value="${i + 1}" ${sel === i + 1 ? 'selected' : ''}>Day ${i + 1}　${mdw(dayDate(i + 1))}</option>`).join('');
  const slotOpts = sel => SLOTS.map(s => `<option ${sel === s ? 'selected' : ''}>${s}</option>`).join('');
  const sched = st
    ? `<div class="sched"><div class="lbl">已排進行程</div><div class="row"><select class="grow" data-chg="stopday" data-id="${st.id}" style="border:var(--b);border-radius:12px;padding:8px;background:var(--card)">${dayOpts(st.day)}</select><select data-chg="stopslot" data-id="${st.id}" style="border:var(--b);border-radius:12px;padding:8px;background:var(--card)">${slotOpts(st.slot)}</select><input type="time" data-chg="stoptime" data-id="${st.id}" value="${esc(st.time || '')}" aria-label="時間（選填）" style="border:var(--b);border-radius:12px;padding:7px 8px;background:var(--card);min-width:0"></div>
       <div class="row" style="margin-top:8px"><button class="btn sm" data-act="go" data-v="#/day/${st.day}">看 Day ${st.day} →</button><button class="btn sm" data-act="sethl" data-id="${p.id}" data-n="${st.day}">${dayMeta(st.day).highlight === p.id ? '★ 已是主打' : '☆ 設為本日主打'}</button><button class="btn sm danger" data-act="unsched" data-id="${st.id}" style="margin-left:auto">移除</button></div></div>`
    : `<div class="sched"><div class="lbl">排進行程</div><div class="row"><select class="grow" id="sday" style="border:var(--b);border-radius:12px;padding:8px;background:var(--card)">${dayOpts(+(sessionStorage.getItem('okn:lastday') || 1))}</select><select id="sslot" style="border:var(--b);border-radius:12px;padding:8px;background:var(--card)">${slotOpts('上午')}</select><input type="time" id="stime" aria-label="時間（選填）" style="border:var(--b);border-radius:12px;padding:7px 8px;background:var(--card);min-width:0"><button class="btn sm dark" data-act="sched" data-id="${p.id}">加入</button></div></div>`;
  openSheet(`
    <div class="sh"><div class="emo" style="background:var(--${c.c})">${c.emo}</div><div style="min-width:0"><h2>${esc(p.name)}</h2><p>${esc(p.region || '')}${p.region ? '・' : ''}${esc(mname(p.by))} 加的</p></div></div>
    <div class="chips" style="margin-top:10px"><span class="chip" style="background:var(--${c.c}-s)">${esc(c.name)}</span>${p.elder ? '<span class="chip">👴 長輩友善</span>' : ''}${p.rain ? '<span class="chip" style="background:var(--lav-s)">☔ 雨天可</span>' : ''}</div>
    ${gEmbed(p)}
    <a class="glink" href="${esc(gmapUrl(p))}" target="_blank" rel="noopener">看照片、評論、營業時間 ↗</a>
    ${hasLL(p) ? '' : `<div class="sched" style="background:var(--coral-s)"><div class="lbl" style="color:var(--ink)">${px('pin','s')} 還不在我們的地圖上</div>
      <div style="font-size:12px;font-weight:700;line-height:1.6">從 Google 卡片或 App 複製地址貼在下面（漢字地址最準）</div>
      <div class="row" style="margin-top:8px"><input id="resaddr" class="grow" placeholder="例如：沖縄県国頭郡恩納村真栄田1458" value="${esc(p.address || '')}" style="border:var(--b);border-radius:12px;padding:9px 10px;font-size:16px;background:var(--card);min-width:0"><button class="btn sm dark" data-act="geoaddr" data-id="${p.id}">找位置</button></div>
      <div id="resmsg" class="hint" style="font-size:11.5px;font-weight:700;margin-top:6px"></div>
      <button class="want" style="margin-top:4px;text-decoration:underline" data-act="locate" data-id="${p.id}">或自己在地圖上點</button></div>`}
    <div class="two">
      <div class="tile"><div class="l">MAPCODE</div><div class="mono">${p.mapcode ? esc(p.mapcode) : '<span style="color:var(--muted);font-size:13px">未填</span>'}</div></div>
      <div class="tile"><div class="l">停留</div><div class="n">${p.stay ? esc(minsLabel(p.stay)) : '<span style="font-size:13px;color:var(--muted)">未填</span>'}</div></div>
      <div class="tile" style="grid-column:1/-1"><div class="l">想去（${w.length}）</div><div class="avs" style="margin-top:6px">${w.length ? w.map(avatar).join('') : '<span style="font-size:12px;color:var(--muted);font-weight:700;margin-left:-5px">還沒有人按想去</span>'}</div></div>
    </div>
    ${p.hours ? `<div class="hrs">🕘 ${esc(p.hours)}</div>` : ''}
    ${p.note ? `<div class="note">${px('chat','s')} ${esc(p.note)}</div>` : ''}
    <div class="vo" id="vo"><h3>大家怎麼說 <em>${thoughtIds(p).length} 則</em></h3>${thoughtRows(p)}</div>
    ${sched}
    <div class="acts3"><a href="${esc(navUrl(p))}" target="_blank" rel="noopener" style="background:var(--ink);color:#fff">🧭 導航</a><button data-act="placeform" data-id="${p.id}">${px('pencil','s')} 編輯</button><button data-act="want" data-id="${p.id}" style="background:${mine ? 'var(--coral)' : 'var(--card)'}">${mine ? `${px('heart','s')} 想去` : `${px('heart','s dim')} 想去`}</button></div>
  `);
}

/* ---------- 大家怎麼說 ---------- */
function thoughtRows(p) {
  const th = p.thoughts || {};
  return MEMBERS.filter(m => m.id === me || String(th[m.id] || '').trim()).sort((a, b) => (a.id === me) - (b.id === me)).map(m => {
    const t = String(th[m.id] || '').trim();
    if (m.id === me) return `<div class="vr me" data-act="thinkedit" data-id="${p.id}">${avatar(m.id)}<div class="vb"><b>${esc(m.name)}（我）</b><p ${t ? '' : 'class="ph"'}>${t ? esc(t) : '寫下你想去的原因或心得…'}</p></div><span class="tg">${t ? '編輯' : '寫'}</span></div>`;
    return `<div class="vr">${avatar(m.id)}<div class="vb"><b>${esc(m.name)}</b><p>${esc(t)}</p></div></div>`;
  }).join('');
}
/* ---------- 位置欄位（景點、住宿共用） ---------- */
function locField(d) {
  return `<div class="f"><label>位置（地圖和車程用）</label>
    <div class="locbox"><span id="locstat">${hasLL(d) ? `✓ 已設定 ${d.lat.toFixed(4)}, ${d.lng.toFixed(4)}` : `${px('warn','s')} 還沒有位置`}</span></div>
    <div class="row" style="margin-top:8px"><button type="button" class="btn sm" data-act="geosearch">${px('search','s')} 用名稱搜尋</button><button type="button" class="btn sm" data-act="pickmap">${px('pin','s')} 在地圖上點</button>${hasLL(d) ? '<button type="button" class="btn sm danger" data-act="clearloc">清除</button>' : ''}</div>
    <div class="results" id="georesults"></div>
    <div class="hint">貼上含座標的 Google 地圖網址會自動抓位置；搜不到可以試日文或英文名稱，例如「美ら海水族館」。</div></div>`;
}
let draft = null; // 目前表單草稿
function readForm() {
  const f = $('#sheet form'); if (!f) return draft;
  const fd = new FormData(f);
  for (const [k, v] of fd.entries()) draft[k] = typeof v === 'string' ? v.trim() : v;
  f.querySelectorAll('input[type=checkbox]').forEach(cb => { draft[cb.name] = cb.checked; });
  return draft;
}
function setLoc(lat, lng) {
  draft.lat = +(+lat).toFixed(6); draft.lng = +(+lng).toFixed(6);
  const s = $('#locstat'); if (s) s.textContent = `✓ 已設定 ${draft.lat.toFixed(4)}, ${draft.lng.toFixed(4)}`;
  const rs = $('#sheet select[name=region]'); if (rs && !draft.regionTouched) { rs.value = guessRegion(draft.lat, draft.lng); }
}
async function geoSearch() {
  readForm();
  const q = (draft.name || '').trim(); const box = $('#georesults');
  if (!q) return toast('先填名稱');
  box.innerHTML = '<div class="hint">搜尋中…</div>';
  try {
    const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=6&countrycodes=jp&viewbox=127.0,27.2,128.6,25.8&bounded=1&accept-language=zh-TW,ja&q=${encodeURIComponent(q)}`;
    const res = await (await fetch(url)).json();
    if (!res.length) { box.innerHTML = '<div class="hint">找不到。試試日文／英文名稱，或用「在地圖上點」。</div>'; return; }
    box.innerHTML = res.map(r => `<button type="button" data-act="georesult" data-lat="${r.lat}" data-lng="${r.lon}"><b>${esc(r.name || r.display_name.split(',')[0])}</b><br><small>${esc(r.display_name)}</small></button>`).join('');
  } catch { box.innerHTML = '<div class="hint">搜尋失敗，請用「在地圖上點」。</div>'; }
}

/* ---------- 快速新增 ---------- */
const norm = t => String(t || '').toLowerCase().replace(/瀬/g, '瀨').replace(/臺/g, '台').replace(/縄/g, '繩').replace(/\s+/g, '');
const QA = { seq: 0, results: [], link: '', at: null, timer: 0 };
function parseShare(text) {
  const url = (text.match(/https?:\/\/\S+/) || [''])[0];
  let name = '';
  const m = url.match(/\/maps\/place\/([^/@?]+)/);
  if (m) name = decodeURIComponent(m[1].replace(/\+/g, ' '));
  if (!name) name = text.replace(url, '').split('\n').map(x => x.trim()).filter(Boolean)[0] || '';
  return { url, name: name.replace(/^[「『"]|[」』"]$/g, ''), ll: parseCoords(url) };
}
function photonCat(p) {
  const k = p.osm_key, v = p.osm_value;
  if (k === 'amenity' && /restaurant|fast_food|food_court|bar|pub/.test(v)) return 'food';
  if (k === 'amenity' && /cafe|ice_cream/.test(v)) return 'cafe';
  if (k === 'shop' || v === 'marketplace' || v === 'mall') return 'shop';
  if (k === 'tourism' && /hotel|guest_house|hostel/.test(v)) return 'other';
  return 'sight';
}
function inPool(r) { return S.places.find(p => norm(p.name) === norm(r.name) || (hasLL(p) && hasLL(r) && Math.abs(p.lat - r.lat) < 0.0008 && Math.abs(p.lng - r.lng) < 0.0008)); }
function openQuickAdd(at, keep) {
  QA.at = at || null; if (!keep) { QA.link = ''; QA.results = []; QA.q = ''; }
  openSheet(`<h2 style="font-size:20px;font-weight:900">${QA.at ? '在這個位置新增景點' : '新增景點'}</h2>
    ${QA.at ? `<div class="f" style="margin-top:10px"><input id="qa" autocomplete="off" enterkeyhint="done" placeholder="景點名稱" style="font-size:16px;padding:13px 14px"></div>`
      : `<div class="sfield"><svg class="sico" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5L21 21"/></svg><input id="qa" autocomplete="off" enterkeyhint="search" placeholder="景點名稱，或貼上地圖連結"><button id="qgo" class="sgo" data-act="qasearch">搜尋</button></div>`}
    ${QA.at ? `<div class="hint" style="font-size:11.5px;color:var(--muted);font-weight:700;margin:6px 2px 0">${px('pin','s')} 位置已選好，取個名字就能加入</div>` : '<div class="eg">試試：<button data-act="qaeg" data-q="美麗海">美麗海</button><button data-act="qaeg" data-q="coffee people">coffee people</button><button data-act="qaeg" data-q="拉麵">拉麵</button></div>'}
    <div id="qares"></div><div id="qag"></div>`);
  QA.gq = null;
  if (!keep) { setTimeout(() => $('#qa')?.focus(), 280); renderQA(''); }
}
function renderQA(q) {
  const box = $('#qares'); if (!box) return;
  if (QA.at) {
    box.innerHTML = q ? `<button class="btn dark full" style="margin-top:12px" data-act="qaname">＋ 加入「${esc(q)}」</button>` : '';
    return;
  }
  if (!q) { box.innerHTML = ''; updateQAGoogle(''); return; }
  const items = QA.results.map((r, i) => {
    const c = CATS[r.cat] || CATS.other, have = inPool(r);
    return `<button class="pc" data-act="${have ? 'place' : 'qaprev'}" ${have ? `data-id="${have.id}"` : `data-i="${i}"`}><div class="emo" style="background:var(--${c.c})">${c.emo}</div>
      <div style="min-width:0"><h4>${esc(r.name)}</h4><div class="m">${esc(r.sub || '')}</div></div>
      <div class="r"><span class="want" style="font-size:${have ? 11 : 20}px;color:var(--ink)">${have ? '✓ 已在景點池' : '›'}</span></div></button>`;
  }).join('');
  const loading = QA.loading ? '<div class="hint" style="font-size:11.5px;color:var(--muted);font-weight:700;margin:10px 2px 0">搜尋地圖資料中…</div>' : '';
  const short = QA.shortOnly ? '<div class="warn">這個短連結暫時解不開。請在上面打景點名稱，連結會一起存起來。</div>' : '';
  const none = !items && !QA.loading && QA.searched ? '<div class="hint" style="font-size:11.5px;color:var(--muted);font-weight:700;margin:10px 2px 0">清單裡找不到，改用下面 Google 找到的這家 ↓</div>' : '';
  box.innerHTML = short + (QA.shortOnly ? '' : (items ? `<div class="sl">找到的景點 <em>${px('pin','s')} 都已有位置</em></div>` + items : '') + loading + (items ? '' : none));
  const det = $('#gdet'); if (det && !QA.loading) { const want = !items; if (det.open !== want) { det.open = want; fitEmbeds(); } }
}
const guessCat = q => /coffee|cafe|café|咖啡|珈琲|カフェ|甜點|冰|ぜんざい|スイーツ|bakery|麵包|パン/i.test(q) ? 'cafe'
  : /麵|麺|そば|食堂|拉麵|ラーメン|燒肉|焼肉|壽司|寿司|餐|料理|居酒屋|牛排|ステーキ|漢堡|burger|taco|タコス|食/i.test(q) ? 'food'
  : /outlet|mall|市場|商店|百貨|免稅|超市|ドン|aeon|イオン|parco|shop/i.test(q) ? 'shop' : 'sight';
function updateQAGoogle(q) {
  const box = $('#qag'); if (!box || QA.at) return;
  if (q === QA.gq) return;
  QA.gq = q;
  if (!q || QA.shortOnly) { box.innerHTML = ''; return; }
  const cat = guessCat(q);
  box.innerHTML = `<details id="gdet" ${QA.results.length ? '' : 'open'}><summary class="gsum">清單裡沒有？看 Google 找到的</summary>
    ${gEmbed({ name: q })}
    <div class="hint" style="font-size:11.5px;color:var(--muted);font-weight:700;margin:6px 2px 0">不是這家？打更完整的名稱，例如加上地名「恩納」。<a href="https://www.google.com/maps/search/${encodeURIComponent(q + ' 沖縄')}" target="_blank" rel="noopener" style="color:var(--ink)">看 Google 完整搜尋結果 ↗</a></div>
    <div class="f" style="margin-top:8px"><label>分類</label><div class="toggle">${Object.entries(CATS).map(([k, c]) => `<label><input type="radio" name="qcat" value="${k}" ${k === cat ? 'checked' : ''}><span class="chip">${c.emo} ${c.name}</span></label>`).join('')}</div></div>
    <div class="f" style="margin-top:8px"><label>景點名稱（可以改成 Google 上的正式名稱）</label><input id="qgname" value="${esc(q)}"></div>
    <div class="f" style="margin-top:8px"><label>地址（選填，貼了就能放上地圖）</label><input id="qgaddr" placeholder="例如：沖縄県国頭郡恩納村真栄田1458" autocomplete="off"><div class="hint">從 Google 卡片或 App 複製地址貼上；漢字地址最準</div></div>
    <button class="btn dark full" style="margin-top:12px" data-act="qagoogle">＋ 加入景點池</button></details>`;
  $('#gdet').addEventListener('toggle', fitEmbeds);
  fitEmbeds();
}
async function runQA(text, net) {
  text = text.trim(); QA.q = text;
  QA.shortOnly = false;
  let q = text;
  if (/https?:\/\//.test(text)) {
    const sh = parseShare(text);
    QA.link = safeUrl(sh.url);
    if (!sh.name || !sh.ll) {
      const r = await resolveLink(text);
      if (r) {
        q = r.name || sh.name || '分享的地點'; $('#qa').value = q; QA.q = q;
        QA.results = [{ name: q, lat: r.lat, lng: r.lng, cat: guessCat(q), sub: '從 Google 地圖分享', region: guessRegion(r.lat, r.lng) }];
        QA.gq = null; updateQAGoogle(q); renderQA(q); return;
      }
      if (!sh.name) { QA.shortOnly = true; QA.results = []; renderQA(text); $('#qa').value = ''; return; }
    }
    q = sh.name; $('#qa').value = q;
    if (sh.ll) { QA.results = [{ name: q, lat: sh.ll.lat, lng: sh.ll.lng, cat: 'sight', sub: '從 Google 地圖連結', region: guessRegion(sh.ll.lat, sh.ll.lng) }]; }
  }
  if (QA.at) { renderQA(q); return; }
  const nq = norm(q);
  const local = !nq ? [] : SPOTS.filter(s => norm(s[0] + s[1]).includes(nq)).slice(0, 6).map(s => ({ name: s[0], cat: s[2], lat: s[3], lng: s[4], elder: !!s[5], rain: !!s[6], region: guessRegion(s[3], s[4]), sub: `${guessRegion(s[3], s[4])}・常用景點` }));
  const fromLink = QA.results.filter(r => r.sub === '從 Google 地圖連結' && norm(r.name) === nq);
  QA.results = [...fromLink, ...local];
  const my = ++QA.seq;
  if (!net) { // 打字中：只比對自己的清單，不連網、不動 Google 預覽
    QA.loading = false; QA.searched = false;
    if (QA.gq) updateQAGoogle('');
    renderQA(q); setSearchBtn(false); return;
  }
  QA.searched = true; setSearchBtn(true);
  QA.loading = q.length >= 2; renderQA(q);
  if (q.length < 2) { updateQAGoogle(''); QA.loading = false; renderQA(q); setSearchBtn(false); return; }
  const merge = list => {
    const add = list.filter(r => r.name && !QA.results.some(x => hasLL(x) && Math.abs(x.lat - r.lat) < 0.002 && Math.abs(x.lng - r.lng) < 0.002));
    QA.results = [...QA.results, ...add].slice(0, 10);
  };
  const photon = (async () => {
    try {
      const res = await (await fetch(`https://photon.komoot.io/api/?q=${encodeURIComponent(q)}&limit=6&bbox=126.8,25.8,128.6,27.3`)).json();
      if (my !== QA.seq) return;
      merge((res.features || []).map(f => {
        const p = f.properties, [lng, lat] = f.geometry.coordinates;
        return { name: p.name || q, lat, lng, cat: photonCat(p), region: guessRegion(lat, lng), sub: [guessRegion(lat, lng), p.city || p.county || '', '地圖資料'].filter(Boolean).join('・') };
      }));
      renderQA(q);
    } catch {}
  })();
  // Nominatim 中文比較準，但不能邊打邊查：停手 1 秒後才查；Google 預覽也等停手再載入
  await new Promise(r => setTimeout(r, 0));
  if (my !== QA.seq) return;
  updateQAGoogle(q);
  try {
    const res = await (await fetch(`https://nominatim.openstreetmap.org/search?format=jsonv2&limit=6&countrycodes=jp&viewbox=126.8,27.3,128.6,25.8&bounded=1&accept-language=zh-TW,ja&q=${encodeURIComponent(q)}`)).json();
    if (my !== QA.seq) return;
    merge(res.map(r => {
      const lat = +r.lat, lng = +r.lon;
      return { name: r.name || r.display_name.split(',')[0], lat, lng, cat: photonCat({ osm_key: r.category, osm_value: r.type }), region: guessRegion(lat, lng), sub: [guessRegion(lat, lng), '地圖資料'].join('・') };
    }));
  } catch {}
  await photon;
  if (my !== QA.seq) return;
  QA.loading = false; renderQA(q); setSearchBtn(false);
}
function setSearchBtn(busy) { const b = $('#qgo'); if (b) { b.textContent = busy ? '搜尋中…' : '搜尋'; b.disabled = !!busy; } }
function openQAPreview(i) {
  const r = QA.results[i]; if (!r) return;
  QA.cur = { ...r };
  const c = CATS[r.cat] || CATS.other;
  openSheet(`<div class="row" style="align-items:center"><button class="circ" data-act="qaback" aria-label="返回" style="width:32px;height:32px;flex:0 0 32px">‹</button>
      <div style="min-width:0"><h2 style="font-size:20px;font-weight:900;line-height:1.25">${esc(r.name)}</h2><div style="font-size:12px;color:var(--muted);font-weight:700">${esc(r.region || '')}　${c.emo} ${esc(c.name)}</div></div></div>
    ${gEmbed(r)}
    <div class="hint" style="font-size:11px;color:var(--muted);font-weight:700;margin:6px 2px 0">↑ Google 地圖：名稱、地址、評分；地圖可以拖曳縮放</div>
    <div class="toggle" style="margin-top:10px"><label><input type="checkbox" id="qelder" ${r.elder ? 'checked' : ''}><span class="chip">👴 長輩友善</span></label><label><input type="checkbox" id="qrain" ${r.rain ? 'checked' : ''}><span class="chip">☔ 雨天可</span></label></div>
    <button class="btn dark full" style="margin-top:12px" data-act="qaadd">＋ 加入景點池</button>
    <div class="row" style="margin-top:8px"><a class="btn grow" href="${esc(gmapUrl(r))}" target="_blank" rel="noopener">看照片評論 ↗</a><a class="btn grow" href="${esc(navUrl(r))}" target="_blank" rel="noopener">🧭 導航</a></div>`);
}
function backToQA() {
  const q = QA.q || '';
  openQuickAdd(QA.at, true);
  const inp = $('#qa'); if (inp) inp.value = q;
  renderQA(q);
}
async function quickAdd(r) {
  const data = { name: r.name, gmap: QA.link || '', cat: r.cat || 'sight', region: r.region || (hasLL(r) ? guessRegion(r.lat, r.lng) : ''), stay: 60, mapcode: '',
    elder: !!r.elder, rain: !!r.rain, note: '', address: r.address || '', lat: hasLL(r) ? r.lat : null, lng: hasLL(r) ? r.lng : null,
    by: me, createdAt: Date.now(), updatedBy: me, updatedAt: Date.now(), wants: { [me]: true } };
  QA.link = '';
  let id = null;
  await act(async () => { id = await store.add('places', data); });
  return id;
}

/* ---------- 解開 Google 地圖分享連結 ---------- */
async function resolveLink(text) {
  const url = (String(text).match(/https?:\/\/\S+/) || [''])[0];
  if (!url) return null;
  const direct = parseCoords(url), sh = parseShare(text);
  if (direct && inOkinawa(direct)) return { lat: direct.lat, lng: direct.lng, name: sh.name, url };
  if (!RESOLVER_URL) return null;
  try {
    const r = await (await fetch(`${RESOLVER_URL}?u=${encodeURIComponent(url)}`)).json();
    // 只相信「網址裡本來就有」的座標，而且要在沖繩附近（頁面猜的中心點會跑到東南亞）
    const ll = parseCoords(r.url || '');
    if (ll && inOkinawa(ll)) return { lat: ll.lat, lng: ll.lng, name: r.name || sh.name, url };
  } catch {}
  return null;
}

/* ---------- 地址 → 座標（國土地理院，找不到再用開放地圖） ---------- */
const T2J = { '繩': '縄', '縣': '県', '國': '国', '榮': '栄', '瀨': '瀬', '濱': '浜', '讀': '読', '邊': '辺', '與': '与', '傳': '伝', '戶': '戸', '黑': '黒', '廣': '広', '澤': '沢', '龜': '亀', '藝': '芸', '驛': '駅', '號': '号', '鄉': '郷', '區': '区', '條': '条', '圓': '円', '島': '島', '轉': '転', '惠': '恵', '會': '会', '學': '学', '來': '来', '濟': '済', '滿': '満', '豐': '豊', '實': '実', '關': '関', '舊': '旧', '廳': '庁', '齋': '斎', '樂': '楽', '藏': '蔵' };
async function geocodeAddr(addr) {
  let a = String(addr || '').replace(/〒?\s*\d{3}-?\d{4}/g, '').replace(/日本|Japan/gi, '').trim();
  if (!a) return null;
  if (/[\u3040-\u9fff]/.test(a)) {
    const ja = [...a].map(ch => T2J[ch] || ch).join('').replace(/\s+/g, '');
    try {
      const r = await (await fetch('https://msearch.gsi.go.jp/address-search/AddressSearch?q=' + encodeURIComponent(ja))).json();
      const hit = (r || []).map(x => ({ lng: x.geometry.coordinates[0], lat: x.geometry.coordinates[1], label: x.properties.title })).find(inOkinawa);
      if (hit) return hit;
    } catch {}
  }
  try {
    const r = await (await fetch(`https://nominatim.openstreetmap.org/search?format=jsonv2&limit=3&countrycodes=jp&accept-language=zh-TW,ja&q=${encodeURIComponent(a)}`)).json();
    const hit = (r || []).map(x => ({ lat: +x.lat, lng: +x.lon, label: x.display_name.split(',').slice(0, 2).join(' ') })).find(inOkinawa);
    if (hit) return hit;
  } catch {}
  return null;
}

/* ---------- 在地圖上點出位置 ---------- */
let pickMap = null;
function openLocate(id, found) {
  const p = place(id); if (!p) return;
  QA.locId = id; QA.loc = hasLL(p) ? { lat: p.lat, lng: p.lng } : null;
  openSheet(`<h2 style="font-size:19px;font-weight:900;line-height:1.3">${found ? '位置對嗎？' : `${hasLL(p) ? '調整' : '點出'}「${esc(p.name)}」的位置`}</h2>
    <div class="hint" style="font-size:11.5px;color:var(--muted);font-weight:700;margin:4px 2px 0">${found ? `依地址找到「${esc(found)}」。跟 Google 的紅色圖釘不同的話，在下面地圖點一下修正` : '對照 Google 的紅色圖釘和地址，在下面地圖點同一個地方（可以放大）'}</div>
    ${gEmbed(p).replace('class="gembed"', 'class="gembed" data-r="0.62"')}
    <div id="pickmap" style="height:230px;border:var(--b);border-radius:18px;overflow:hidden;margin-top:10px"></div>
    <div class="pickhint" id="locok" style="${QA.loc ? '' : 'display:none'}"><span id="loctxt">${QA.loc ? `✓ 位置已設定（${guessRegion(QA.loc.lat, QA.loc.lng)}）` : ''}</span></div>
    <div class="row" style="margin-top:10px">${found ? '<button class="btn grow" data-act="close">沒錯</button><button class="btn dark grow" data-act="locsave">儲存修正</button>' : '<button class="btn grow" data-act="close">之後再設</button><button class="btn dark grow" data-act="locsave">完成</button>'}</div>`);
  setTimeout(() => {
    if (pickMap) { pickMap.remove(); pickMap = null; }
    const el = $('#pickmap'); if (!el) return;
    pickMap = L.map(el, { attributionControl: false }).setView(QA.loc ? [QA.loc.lat, QA.loc.lng] : [26.45, 127.85], QA.loc ? 15 : 9);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19 }).addTo(pickMap);
    const c = CATS[p.cat] || CATS.other;
    let mk = QA.loc ? L.marker([QA.loc.lat, QA.loc.lng], { icon: num(c.emo, `var(--${c.c})`) }).addTo(pickMap) : null;
    pickMap.on('click', e => {
      QA.loc = { lat: +e.latlng.lat.toFixed(6), lng: +e.latlng.lng.toFixed(6) };
      if (mk) mk.setLatLng(e.latlng); else mk = L.marker(e.latlng, { icon: num(c.emo, `var(--${c.c})`) }).addTo(pickMap);
      $('#locok').style.display = ''; $('#loctxt').textContent = `✓ 位置已設定（${guessRegion(QA.loc.lat, QA.loc.lng)}）`;
    });
    pickMap.invalidateSize();
  }, 300);
}

/* ---------- 景點表單 ---------- */
function openPlaceForm(id, d) {
  const p = id ? place(id) : null;
  draft = d || { ...(p || { cat: 'sight', stay: 60 }) };
  draft._kind = 'place'; draft._id = id || null;
  openSheet(`<form onsubmit="return false">
    <h2 style="font-size:20px;font-weight:900">${p ? '編輯景點' : '新增景點'}</h2>
    <div class="f"><label>名稱 *</label><input name="name" value="${esc(draft.name || '')}" placeholder="例如：美麗海水族館" required></div>
    <div class="f"><label>Google 地圖連結（選填）</label><input name="gmap" value="${esc(draft.gmap || '')}" placeholder="在 Google 地圖按「分享」複製貼上" inputmode="url" data-chg="gmaplink"></div>
    ${locField(draft)}
    <div class="f"><label>分類</label><div class="toggle">${Object.entries(CATS).map(([k, c]) => `<label><input type="radio" name="cat" value="${k}" ${draft.cat === k ? 'checked' : ''}><span class="chip">${c.emo} ${c.name}</span></label>`).join('')}</div></div>
    <div class="f2"><div class="f"><label>地區</label><select name="region" data-chg="regiontouch">${REGIONS.map(r => `<option ${draft.region === r ? 'selected' : ''}>${r}</option>`).join('')}</select></div>
      <div class="f"><label>停留時間</label><select name="stay">${STAYMIN.map(m => `<option value="${m}" ${+draft.stay === m ? 'selected' : ''}>${minsLabel(m)}</option>`).join('')}</select></div></div>
    <div class="f"><label>Mapcode（選填，租車導航用）</label><input name="mapcode" value="${esc(draft.mapcode || '')}" placeholder="例如 553 075 797*88" inputmode="numeric"></div>
    <div class="f"><label>標籤</label><div class="toggle"><label><input type="checkbox" name="elder" ${draft.elder ? 'checked' : ''}><span class="chip">👴 長輩友善</span></label><label><input type="checkbox" name="rain" ${draft.rain ? 'checked' : ''}><span class="chip">☔ 雨天可</span></label></div></div>
    <div class="f"><label>營業資訊（選填）</label><input name="hours" value="${esc(draft.hours || '')}" placeholder="例如：9:00–18:00・週三公休"></div>
    <div class="f"><label>備註</label><textarea name="note" placeholder="門票、要注意的事…">${esc(draft.note || '')}</textarea></div>
    <div class="formacts">${p ? '<button type="button" class="btn danger" data-act="delplace" style="flex:0 0 auto">刪除</button>' : ''}<button type="button" class="btn" data-act="${p ? 'place' : 'close'}" data-id="${p ? p.id : ''}">取消</button><button type="button" class="btn dark" data-act="saveplace">儲存</button></div>
  </form>`, p ? { act: 'place', id: p.id, label: '回景點' } : null);
}
async function savePlace() {
  readForm();
  if (!draft.name) return toast('名稱要填');
  const data = {
    name: draft.name, gmap: safeUrl(draft.gmap), cat: draft.cat || 'other', region: draft.region || '',
    stay: +draft.stay || 0, mapcode: draft.mapcode || '', hours: (draft.hours || '').trim(), elder: !!draft.elder, rain: !!draft.rain, note: draft.note || '',
    lat: hasLL(draft) ? draft.lat : null, lng: hasLL(draft) ? draft.lng : null, updatedBy: me, updatedAt: Date.now(),
  };
  const id = draft._id;
  if (id) await act(() => store.update('places', id, data), '已更新');
  else await act(() => store.add('places', { ...data, by: me, createdAt: Date.now(), wants: { [me]: true } }), '已加入景點池');
  closeSheet();
}

/* ---------- 住宿表單 ---------- */
function openStayForm(id, d) {
  const s = id ? S.stays.find(x => x.id === id) : null;
  const dates = Array.from({ length: N }, (_, i) => iso(dayDate(i + 1)));
  draft = d || { ...(s || { checkin: dates[0], checkout: dates[1], inTime: '15:00', outTime: '11:00' }) };
  draft._kind = 'stay'; draft._id = id || null;
  const opt = (v, arr) => arr.map(x => `<option value="${x}" ${v === x ? 'selected' : ''}>${mdw(new Date(x + 'T00:00:00'))}</option>`).join('');
  openSheet(`<form onsubmit="return false">
    <h2 style="font-size:20px;font-weight:900">${s ? '編輯住宿' : '新增住宿'}</h2>
    <div class="f"><label>住宿名稱 *</label><input name="name" value="${esc(draft.name || '')}" placeholder="飯店或民宿名稱"></div>
    <div class="f2"><div class="f"><label>入住日</label><select name="checkin">${opt(draft.checkin, dates.slice(0, -1))}</select></div><div class="f"><label>退房日</label><select name="checkout">${opt(draft.checkout, dates.slice(1))}</select></div></div>
    <div class="f2"><div class="f"><label>地區</label><select name="area">${REGIONS.map(r => `<option ${draft.area === r ? 'selected' : ''}>${r}</option>`).join('')}</select></div>
      <div class="f"><label>狀態</label><div class="toggle"><label><input type="checkbox" name="booked" ${draft.booked ? 'checked' : ''}><span class="chip">✓ 已訂好</span></label></div></div></div>
    <div class="f"><label>Google 地圖連結（選填）</label><input name="gmap" value="${esc(draft.gmap || '')}" inputmode="url" data-chg="gmaplink"></div>
    ${locField(draft)}
    <div class="f"><label>地址</label><input name="address" value="${esc(draft.address || '')}"></div>
    <div class="f2"><div class="f"><label>入住時間</label><input name="inTime" value="${esc(draft.inTime || '')}" placeholder="15:00"></div><div class="f"><label>退房時間</label><input name="outTime" value="${esc(draft.outTime || '')}" placeholder="11:00"></div></div>
    <div class="f"><label>停車</label><input name="parking" value="${esc(draft.parking || '')}" placeholder="免費／一晚 ¥1,000／要預約"></div>
    <div class="f"><label>備註</label><textarea name="note">${esc(draft.note || '')}</textarea></div>
    <div class="formacts">${s ? '<button type="button" class="btn danger" data-act="delstay" style="flex:0 0 auto">刪除</button>' : ''}<button type="button" class="btn" data-act="close">取消</button><button type="button" class="btn dark" data-act="savestay">儲存</button></div>
  </form>`);
}
async function saveStay() {
  readForm();
  if (!draft.name) return toast('名稱要填');
  if (draft.checkout <= draft.checkin) return toast('退房日要在入住日之後');
  const data = { name: draft.name, checkin: draft.checkin, checkout: draft.checkout, area: draft.area || '', booked: !!draft.booked, gmap: safeUrl(draft.gmap),
    address: draft.address || '', inTime: draft.inTime || '', outTime: draft.outTime || '', parking: draft.parking || '', note: draft.note || '',
    lat: hasLL(draft) ? draft.lat : null, lng: hasLL(draft) ? draft.lng : null, updatedBy: me, updatedAt: Date.now() };
  if (draft._id) await act(() => store.update('stays', draft._id, data), '已更新');
  else await act(() => store.add('stays', { ...data, by: me, createdAt: Date.now() }), '已新增住宿');
  closeSheet();
}

/* ---------- 其他面板 ---------- */
function openStayInfo(id) {
  const s = S.stays.find(x => x.id === id); if (!s) return;
  openSheet(`<div class="sh"><div class="emo" style="background:var(--sky)">${px('house')}</div><div><h2>${esc(s.name)}</h2><p>${isoToMd(s.checkin)} → ${isoToMd(s.checkout)}　${esc(s.area || '')}</p></div></div>
    <ul style="list-style:none;margin-top:12px;font-size:13px;line-height:1.8">${s.address ? `<li>${px('pin','s')} ${esc(s.address)}</li>` : ''}<li>⏰ 入住 ${esc(s.inTime || '—')}／退房 ${esc(s.outTime || '—')}</li>${s.parking ? `<li>🅿️ ${esc(s.parking)}</li>` : ''}</ul>
    ${s.note ? `<div class="note">${px('chat','s')} ${esc(s.note)}</div>` : ''}
    <div class="acts3"><a href="${esc(navUrl(s))}" target="_blank" rel="noopener" style="background:var(--ink);color:#fff">🧭 導航</a><a href="${esc(gmapUrl(s))}" target="_blank" rel="noopener">Google 地圖</a><button data-act="stayform" data-id="${s.id}">${px('pencil','s')} 編輯</button></div>`);
}
function openDayEdit(n) {
  const m = dayMeta(n), st = dayStops(n);
  openSheet(`<form onsubmit="return false"><h2 style="font-size:20px;font-weight:900">Day ${n}　${mdw(dayDate(n))}</h2>
    <div class="f"><label>這天的標題</label><input name="title" value="${esc(m.title || '')}" placeholder="例如：西海岸北上・美麗海"></div>
    <div class="f"><label>本日主打</label><select name="highlight"><option value="">（不設定）</option>${st.map(s => { const p = place(s.placeId); return `<option value="${p.id}" ${m.highlight === p.id ? 'selected' : ''}>${esc(p.name)}</option>`; }).join('')}</select>${st.length ? '' : '<div class="hint">先把景點加進這天，才能選主打。</div>'}</div>
    <div class="f"><label>今天會去的地區（選填）</label><div class="toggle">${REGIONS.map(r => `<label><input type="checkbox" name="reg" value="${r}" ${(m.regions || []).includes(r) ? 'checked' : ''}><span class="chip">${r}</span></label>`).join('')}</div><div style="font-size:11.5px;color:var(--muted);font-weight:700;margin-top:4px">不選就依今天的景點自動判斷，用來列出順路的咖啡甜點。</div></div>
    <div class="f"><label>這天的備註</label><textarea name="note" placeholder="集合時間、提醒…">${esc(m.note || '')}</textarea></div>
    <div class="formacts"><button type="button" class="btn" data-act="close">取消</button><button type="button" class="btn dark" data-act="saveday" data-n="${n}">儲存</button></div></form>`);
}
function openPicker(n) {
  const lastSlot = dayStops(n).slice(-1)[0]?.slot || '上午';
  const list = [...S.places].sort((a, b) => (!!stopOf(a.id) - !!stopOf(b.id)) || wantIds(b).length - wantIds(a).length);
  openSheet(`<h2 style="font-size:20px;font-weight:900">加入 Day ${n}</h2>
    <div class="f"><label>時段</label><div class="toggle">${SLOTS.map(s => `<label><input type="radio" name="pslot" value="${s}" ${s === lastSlot ? 'checked' : ''}><span class="chip">${s}</span></label>`).join('')}</div></div>
    <div class="f"><label>點景點就會加入（已排在別天的會移過來）</label></div>
    ${list.length ? list.map(p => { const st = stopOf(p.id), c = CATS[p.cat] || CATS.other, here = st && st.day === n;
      return `<button class="pc" ${here ? 'disabled style="opacity:.45"' : ''} data-act="pickadd" data-id="${p.id}" data-n="${n}"><div class="emo" style="background:var(--${c.c})">${c.emo}</div><div style="min-width:0"><h4>${esc(p.name)}</h4><div class="m">${esc(p.region || '')}　${px('heart','s')} ${wantIds(p).length}</div></div><div class="r">${st ? `<span class="dtag" style="background:var(--${DAYC[st.day - 1]})">${here ? '已在這天' : 'Day ' + st.day}</span>` : '<span class="want">＋</span>'}</div></button>`; }).join('')
      : `<div class="empty-box">景點池是空的，先到「景點」頁新增吧</div>`}`);
}
function openChkForm(id) {
  const c = id ? S.checklist.find(x => x.id === id) : null;
  const groups = [...new Set(S.checklist.map(x => x.group).filter(Boolean))];
  openSheet(`<form onsubmit="return false"><h2 style="font-size:20px;font-weight:900">${c ? '編輯項目' : '新增項目'}</h2>
    <div class="f"><label>項目 *</label><input name="text" value="${esc(c?.text || '')}"></div>
    <div class="f"><label>說明</label><textarea name="detail">${esc(c?.detail || '')}</textarea></div>
    <label class="perrow"><input type="checkbox" name="per" ${c?.per ? 'checked' : ''}><span><b>每人各一份</b><small>勾起來：每個人各勾各的（例如護照）。不勾：全家共用一個勾。</small></span></label>
    <div class="f"><label>分類</label><input name="group" list="glist" value="${esc(c?.group || groups[0] || '其他')}"><datalist id="glist">${groups.map(g => `<option value="${esc(g)}">`).join('')}</datalist></div>
    <div class="formacts">${c ? `<button type="button" class="btn danger" data-act="delchk" data-id="${c.id}" style="flex:0 0 auto">刪除</button>` : ''}<button type="button" class="btn" data-act="close">取消</button><button type="button" class="btn dark" data-act="savechk" data-id="${c?.id || ''}">儲存</button></div></form>`);
}
function openSettings() {
  const share = location.origin + location.pathname + (isFirebase && code ? `?code=${encodeURIComponent(code)}` : '');
  openSheet(`<h2 style="font-size:20px;font-weight:900">我是…</h2>
    <div class="members">${MEMBERS.map(m => `<button class="mem ${me === m.id ? 'on' : ''}" data-act="setme" data-id="${m.id}"><span class="av" style="background:${m.color}">${avIn(m)}</span>${esc(m.name)}</button>`).join('')}</div>
    <div class="sched" style="margin-top:16px"><div class="lbl">${isFirebase ? '全家同步中' : '示範模式'}</div><div style="font-size:12.5px;line-height:1.6;font-weight:700">${isFirebase ? `家庭通關碼：<span class="mono" style="font-size:13px">${esc(code)}</span><br>把下面的連結傳給家人，打開就會自動帶入通關碼。` : '資料只存在這支手機。設定 Firebase 後全家才會同步。'}</div>
      ${isFirebase ? `<button class="btn sm" style="margin-top:8px" data-act="copy" data-v="${esc(share)}">複製分享連結</button>` : ''}</div>
    <div class="row" style="margin-top:14px"><button class="btn sm" data-act="export">⤓ 匯出備份</button>${isFirebase ? '<button class="btn sm danger" data-act="logout" style="margin-left:auto">換通關碼</button>' : ''}</div>`);
}

/* ================= 事件 ================= */
document.addEventListener('click', async e => {
  const el = e.target.closest('[data-act]'); if (!el || el.disabled) return;
  const a = el.dataset.act, id = el.dataset.id, n = +el.dataset.n;
  if (a === 'noop') return;
  if (el.tagName !== 'A') e.preventDefault();
  switch (a) {
    case 'go': closeSheet(); go(el.dataset.v); break;
    case 'close': closeSheet(); break;
    case 'settings': openSettings(); break;
    case 'share': case 'copy': {
      const url = el.dataset.v || location.origin + location.pathname;
      if (navigator.share && a === 'share') navigator.share({ title: TRIP.title, url }).catch(() => {});
      else { try { await navigator.clipboard.writeText(url); toast('已複製連結'); } catch { toast(url); } }
      break;
    }
    case 'setme': me = id; localStorage.setItem('okn:me', id); closeSheet(); render(); toast(`你現在是 ${mname(id)}`); break;
    case 'logout': localStorage.removeItem('okn:code'); location.href = location.pathname; break;
    case 'export': {
      const blob = new Blob([JSON.stringify(S, null, 2)], { type: 'application/json' });
      const u = URL.createObjectURL(blob); const l = document.createElement('a'); l.href = u; l.download = `okinawa-backup-${iso(new Date())}.json`; l.click(); setTimeout(() => URL.revokeObjectURL(u), 1000); break;
    }
    case 'mapbig': UI.mapBig = !UI.mapBig; render(); break;
    case 'filter': UI[el.dataset.k] = el.dataset.v; render(); break;
    case 'place': openPlace(el.dataset.pid || id); break;
    case 'placeform': openPlaceForm(id); break;
    case 'flight': openFlight(n); break;
    case 'cafeadd': { e.stopPropagation(); const pid = el.dataset.pid; await act(() => store.add('stops', { placeId: pid, day: n, slot: '午後', order: dayAll(n).length, by: me }), `已排進 Day ${n}`); break; }
    case 'saveflight': {
      const f = new FormData($('#sheet form')), d = {};
      ['airline', 'no', 'from', 'fromT', 'to', 'toT', 'code', 'note'].forEach(k => { d['fl_' + k] = (f.get(k) || '').trim(); });
      await act(() => store.set('days', 'd' + n, d), '已儲存航班'); closeSheet(); break;
    }
    case 'mealedit': openMeal(id); break;
    case 'mealpick': { const t = $('#mealtime')?.value || ''; await act(() => store.update('stops', id, { placeId: el.dataset.pid, text: null, time: t || null }), '已選好'); closeSheet(); break; }
    case 'mealsave': { const t = $('#mealtime')?.value || '', tx = ($('#mealtext')?.value || '').trim(); const cur = S.stops.find(x => x.id === id);
      await act(() => store.update('stops', id, tx ? { placeId: null, text: tx, time: t || null } : { time: t || null }), '已儲存'); closeSheet(); break; }
    case 'mealclear': await act(() => store.update('stops', id, { placeId: null, text: null, time: null }), '已清除'); closeSheet(); break;
    case 'mealdel': await act(() => store.remove('stops', id), '已刪除這格'); closeSheet(); break;
    case 'mealadd': await act(() => store.set('stops', `meal-d${n}-${el.dataset.v[0]}`, { day: n, meal: el.dataset.v, order: dayAll(n).length, by: me }), '已補回'); closeSheet(); break;
    case 'thinkedit': {
      const p = place(id); if (!p || el.classList.contains('editing')) break;
      el.classList.add('editing'); el.removeAttribute('data-act');
      el.innerHTML = `<div class="vh">${avatar(me)}<b>${esc(mname(me))}（我）</b></div><textarea id="thinkta" rows="3" maxlength="400" placeholder="寫下你想去的原因或心得…">${esc((p.thoughts || {})[me] || '')}</textarea><div class="rowb"><button class="btn" data-act="thinkcancel" data-id="${id}">取消</button><button class="btn dark" data-act="thinksave" data-id="${id}">儲存</button></div>`;
      const ta = $('#thinkta'); ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length); break;
    }
    case 'thinkcancel': openPlace(id); break;
    case 'thinksave': {
      const t = ($('#thinkta')?.value || '').trim();
      await act(() => store.update('places', id, { ['thoughts.' + me]: t || null, updatedBy: me, updatedAt: Date.now() }), t ? '已存好' : '已清除');
      openPlace(id); break;
    }
    case 'quickadd': openQuickAdd(); break;
    case 'qaeg': { const i = $('#qa'); if (!i) break; i.value = el.dataset.q; await runQA(el.dataset.q, true); break; }
    case 'qasearch': { clearTimeout(QA.timer); const v = $('#qa')?.value || ''; if (!v.trim()) { toast('先打景點名稱'); $('#qa')?.focus(); break; } $('#qa')?.blur(); await runQA(v, true); break; }
    case 'qaprev': openQAPreview(+el.dataset.i); break;
    case 'qagoogle': {
      const name = $('#qgname')?.value.trim() || QA.gq || $('#qa')?.value.trim(); if (!name) break;
      const cat = document.querySelector('input[name=qcat]:checked')?.value || 'sight';
      const addr = $('#qgaddr')?.value.trim() || '';
      let g = null;
      if (addr) { el.textContent = '找位置中…'; g = await geocodeAddr(addr); if (!g) toast('地址找不到位置，先加入；之後可以在景點裡再試'); }
      const nid = await quickAdd(g ? { name, cat, lat: g.lat, lng: g.lng, region: guessRegion(g.lat, g.lng), address: addr } : { name, cat, address: addr });
      closeSheet(); afterAdd(nid, name);
      if (nid && g) setTimeout(() => openLocate(nid, g.label), 350);
      break;
    }
    case 'gunlock': el.remove(); break;
    case 'mapunlock': map.dragging.enable(); el.remove(); break;
    case 'locate': openLocate(id); break;
    case 'geoaddr': {
      const v = $('#resaddr')?.value.trim(); const msg = $('#resmsg');
      if (!v) return toast('先貼上地址');
      if (msg) msg.textContent = '找位置中…';
      const g = await geocodeAddr(v);
      if (!g) { if (msg) msg.textContent = '這個地址找不到位置。試試漢字地址，或用下面的「自己在地圖上點」'; break; }
      await act(() => store.update('places', id, { lat: g.lat, lng: g.lng, region: guessRegion(g.lat, g.lng), address: v, updatedBy: me, updatedAt: Date.now() }));
      openLocate(id, g.label); break;
    }
    case 'resolve': {
      const v = $('#reslink')?.value.trim(); const msg = $('#resmsg');
      if (!v) return toast('先貼上連結');
      if (msg) msg.textContent = '解析中…';
      const r = await resolveLink(v);
      if (!r) {
        const link = safeUrl((v.match(/https?:\/\/\S+/) || [''])[0]);
        if (link && !place(id)?.gmap) await act(() => store.update('places', id, { gmap: link, updatedBy: me, updatedAt: Date.now() }));
        if (msg) msg.textContent = '連結已存起來（Google 預覽和導航會用它），但這種連結沒有座標。要放上我們的地圖，請用下面的「自己在地圖上點」';
        break;
      }
      const p = place(id);
      await act(() => store.update('places', id, { lat: r.lat, lng: r.lng, region: guessRegion(r.lat, r.lng), gmap: safeUrl(p?.gmap) || safeUrl(r.url), updatedBy: me, updatedAt: Date.now() }), `✓ 抓到位置：${guessRegion(r.lat, r.lng)}`);
      openPlace(id); break;
    }
    case 'locsave': {
      if (!QA.loc) return toast('先在地圖上點一下位置');
      const { lat, lng } = QA.loc, pid = QA.locId;
      await act(() => store.update('places', pid, { lat, lng, region: guessRegion(lat, lng), updatedBy: me, updatedAt: Date.now() }), '已設定位置');
      closeSheet(); break;
    }
    case 'qaback': backToQA(); break;
    case 'qaadd': {
      const r = QA.cur; if (!r) break;
      r.elder = !!$('#qelder')?.checked; r.rain = !!$('#qrain')?.checked;
      const nid = await quickAdd(r); closeSheet(); afterAdd(nid, r.name); break;
    }
    case 'qaname': {
      const name = $('#qa')?.value.trim(); if (!name) return toast('先打名稱');
      const nid = await quickAdd(QA.at ? { name, lat: QA.at.lat, lng: QA.at.lng } : { name });
      closeSheet(); afterAdd(nid, name);
      break;
    }
    case 'saveplace': await savePlace(); break;
    case 'delplace': {
      if (!confirm('確定刪除這個景點？排進行程的也會一起移除。')) break;
      const st = stopOf(draft._id); if (st) await act(() => store.remove('stops', st.id));
      await act(() => store.remove('places', draft._id), '已刪除'); closeSheet(); break;
    }
    case 'want': { const p = place(id); const on = !(p.wants || {})[me]; await act(() => store.update('places', id, { ['wants.' + me]: on ? true : null })); openPlace(id); break; }
    case 'sched': {
      const day = +$('#sday').value, slot = $('#sslot').value, time = $('#stime')?.value || '';
      await act(() => store.add('stops', { placeId: id, day, slot, ...(time ? { time } : {}), order: dayAll(day).length, by: me }), `已排進 Day ${day}`); openPlace(id); break;
    }
    case 'unsched': await act(() => store.remove('stops', id), '已從行程移除'); closeSheet(); break;
    case 'sethl': { const cur = dayMeta(n).highlight; await act(() => store.set('days', 'd' + n, { highlight: cur === id ? '' : id }), cur === id ? '已取消主打' : '已設為本日主打'); openPlace(id); break; }
    case 'picker': openPicker(n); break;
    case 'pickadd': {
      const slot = document.querySelector('input[name=pslot]:checked')?.value || '上午';
      const st = stopOf(id); const order = dayAll(n).length;
      if (st) await act(() => store.update('stops', st.id, { day: n, slot, order }), '已移到這天');
      else await act(() => store.add('stops', { placeId: id, day: n, slot, order, by: me }), '已加入');
      openPicker(n); break;
    }
    case 'dayedit': openDayEdit(n); break;
    case 'saveday': {
      const f = new FormData($('#sheet form'));
      await act(() => store.set('days', 'd' + n, { title: f.get('title').trim(), highlight: f.get('highlight'), regions: f.getAll('reg'), note: f.get('note').trim() }), '已儲存'); closeSheet(); break;
    }
    case 'chk': {
      const c = S.checklist.find(x => x.id === id);
      if (c.per) await act(() => store.update('checklist', id, { ['marks.' + me]: (c.marks || {})[me] ? null : Date.now() }));
      else await act(() => store.update('checklist', id, { done: c.done ? null : { by: me, at: Date.now() } })); break;
    }
    case 'chkform': openChkForm(id); break;
    case 'savechk': {
      const f = new FormData($('#sheet form')); const text = f.get('text').trim(); if (!text) return toast('項目要填');
      const data = { text, detail: f.get('detail').trim(), group: f.get('group').trim() || '其他', per: f.get('per') ? true : null };
      if (id) await act(() => store.update('checklist', id, data), '已更新');
      else await act(() => store.add('checklist', { ...data, per: !!data.per, order: S.checklist.length + 1, done: null, by: me }), '已新增');
      closeSheet(); break;
    }
    case 'delchk': if (confirm('刪除這個項目？')) { await act(() => store.remove('checklist', id), '已刪除'); closeSheet(); } break;
    case 'stayform': openStayForm(id); break;
    case 'stayinfo': openStayInfo(id); break;
    case 'savestay': await saveStay(); break;
    case 'delstay': if (confirm('刪除這間住宿？')) { await act(() => store.remove('stays', draft._id), '已刪除'); closeSheet(); } break;
    case 'geosearch': await geoSearch(); break;
    case 'georesult': setLoc(el.dataset.lat, el.dataset.lng); $('#georesults').innerHTML = ''; toast('已設定位置'); break;
    case 'clearloc': readForm(); draft.lat = draft.lng = null; (draft._kind === 'stay' ? openStayForm : openPlaceForm)(draft._id, draft); break;
    case 'cancelpick': { const pk = UI.picking; UI.picking = null; render(); if (pk) (pk.kind === 'stay' ? openStayForm : openPlaceForm)(pk.id, pk.draft); break; }
    case 'pickmap': {
      readForm(); UI.picking = { kind: draft._kind, id: draft._id, draft };
      closeSheet();
      const r = route();
      if (!['pool', 'day', 'stay'].includes(r.v)) go(draft._kind === 'stay' ? '#/stay' : '#/pool');
      render(); $('#map').scrollIntoView({ behavior: 'smooth', block: 'center' }); break;
    }
  }
});
document.addEventListener('change', async e => {
  const el = e.target.closest('[data-chg]'); if (!el) return;
  const k = el.dataset.chg;
  if (k === 'gmaplink') { const ll = parseCoords(el.value); if (ll) { setLoc(ll.lat, ll.lng); toast('已從連結抓到位置'); } }
  if (k === 'regiontouch') draft.regionTouched = true;
  if (k === 'stopday') { const day = +el.value; await act(() => store.update('stops', el.dataset.id, { day, order: dayAll(day).length }), `已移到 Day ${day}`); }
  if (k === 'stoptime') await act(() => store.update('stops', el.dataset.id, { time: el.value || null }), el.value ? '已更新時間' : '已清除時間');
  if (k === 'stopslot') await act(() => store.update('stops', el.dataset.id, { slot: el.value }), '已更新時段');
});
document.addEventListener('keydown', async e => {
  if (e.target.id !== 'qa' || e.key !== 'Enter') return;
  e.preventDefault();
  if (QA.at) { $('[data-act=qaname]')?.click(); return; }
  clearTimeout(QA.timer); e.target.blur(); await runQA(e.target.value, true);
});
document.addEventListener('input', e => {
  if (e.target.id === 'qa') { clearTimeout(QA.timer); const v = e.target.value, isUrl = /https?:\/\//.test(v); QA.timer = setTimeout(() => runQA(v, isUrl), isUrl ? 0 : 120); return; } if (e.target.name === 'gmap') { const ll = parseCoords(e.target.value); if (ll && draft) setLoc(ll.lat, ll.lng); } });

/* ================= 啟動 ================= */
let rerender = 0;
function schedule() { clearTimeout(rerender); rerender = setTimeout(render, 16); }

async function seedIfNeeded() {
  if (!loaded.has('checklist') || !loaded.has('days')) return;
  if (S.checklist.length || S.days.find(d => d.id === 'meta')?.seeded) return;
  await store.set('days', 'meta', { seeded: true });
  await Promise.all(SEED.map(([group, text, detail], i) => store.set('checklist', 'seed' + String(i).padStart(2, '0'), { group, text, detail, order: i, done: null, by: 'system' })));
}

async function boot() {
  try { store = await createStore(isFirebase ? code : 'demo'); }
  catch (e) { console.error(e); renderGate(); toast('連線失敗：' + (e.code || e.message)); return; }
  render();
  COLLS.forEach(c => store.subscribe(c, list => { S[c] = list; loaded.add(c); seedIfNeeded(); seedMeals(); seedFlights(); schedule(); },
    err => { toast(err.code === 'permission-denied' ? '沒有權限：請確認通關碼與 Firebase 規則' : '同步錯誤：' + err.code); }));
}

(function start() {
  const qc = new URLSearchParams(location.search).get('code');
  if (qc && isFirebase && !code) { /* 帶入分享連結的通關碼，等使用者選身分 */ }
  if (!me || (isFirebase && !code)) renderGate(); else boot();
})();
