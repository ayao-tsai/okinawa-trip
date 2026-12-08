// 把 Google 地圖分享短連結（maps.app.goo.gl/…）解開，回傳名稱與座標。
// 部署在 Cloudflare Workers（免費方案）。只接受 Google 地圖網址。
const ALLOW = /^(maps\.app\.goo\.gl|goo\.gl|g\.co|(www\.|maps\.)?google\.[a-z.]+)$/i;
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET, OPTIONS', 'Content-Type': 'application/json; charset=utf-8' };
const json = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: CORS });

function parse(url) {
  const d = decodeURIComponent(url);
  let m = d.match(/!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/) || d.match(/@(-?\d+\.\d+),(-?\d+\.\d+)/) || d.match(/[?&](?:q|query|ll|center|destination)=(-?\d+\.\d+),\s*(-?\d+\.\d+)/);
  const ll = m ? { lat: +m[1], lng: +m[2] } : null;
  const n = d.match(/\/maps\/place\/([^/@?]+)/) || d.match(/[?&]q=([^&]+)/);
  let name = n ? n[1].replace(/\+/g, ' ').trim() : '';
  if (/^-?\d+\.\d+,\s*-?\d+\.\d+$/.test(name)) name = '';
  return { ll, name };
}

export default {
  async fetch(req) {
    if (req.method === 'OPTIONS') return new Response(null, { headers: CORS });
    const target = new URL(req.url).searchParams.get('u') || '';
    let url;
    try { url = new URL(target); } catch { return json({ error: 'bad url' }, 400); }
    if (!ALLOW.test(url.hostname)) return json({ error: 'only google maps links' }, 400);
    let cur = url.toString();
    for (let i = 0; i < 6; i++) {
      const r = await fetch(cur, { redirect: 'manual', headers: { 'User-Agent': 'Mozilla/5.0', 'Accept-Language': 'zh-TW,ja;q=0.8' } });
      const loc = r.headers.get('Location');
      if (r.status >= 300 && r.status < 400 && loc) { cur = new URL(loc, cur).toString(); continue; }
      let { ll, name } = parse(cur);
      if (!ll && r.ok) {
        // 有些分享連結只帶 ftid，沒有座標：從頁面的預覽圖網址找中心點
        const html = await r.text();
        const m = html.match(/center=(-?\d+\.\d+)%2C(-?\d+\.\d+)/) || html.match(/\[null,null,(-?\d+\.\d+),(-?\d+\.\d+)\]/);
        if (m) ll = { lat: +m[1], lng: +m[2] };
        if (!name) { const t = html.match(/<meta content=\x22([^\x22]+)\x22 property=\x22og:title\x22/) || html.match(/property=\x22og:title\x22 content=\x22([^\x22]+)\x22/); if (t) name = t[1].split('·')[0].trim(); }
      }
      return json({ url: cur, name, lat: ll?.lat ?? null, lng: ll?.lng ?? null });
    }
    return json({ error: 'too many redirects' }, 502);
  },
};
