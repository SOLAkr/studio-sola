// STUDIO SOLA — 포트폴리오 영상 조회수 갱신 (GitHub Actions가 하루 한 번 실행)
// data/portfolio.js 에 있는 유튜브 영상들의 조회수와 업로드 날짜를 YouTube Data API로 받아 data/views.json 에 저장합니다.
// 필요한 것: 저장소 Secret "YT_API_KEY" (YouTube Data API v3 키)
import fs from 'node:fs';
import vm from 'node:vm';

const KEY = process.env.YT_API_KEY;
if (!KEY) { console.error('YT_API_KEY secret is missing'); process.exit(1); }

// read window.PORTFOLIO from the site data file
const ctx = { window: {} };
vm.runInNewContext(fs.readFileSync('data/portfolio.js', 'utf8'), ctx);
const data = ctx.window.PORTFOLIO || {};

function ytId(url) {
  if (!url) return null;
  try {
    const u = new URL(url);
    if (/youtu\.be$/.test(u.hostname)) return u.pathname.slice(1).split('/')[0] || null;
    if (u.searchParams.get('v')) return u.searchParams.get('v');
    const m = u.pathname.match(/\/(shorts|embed|live)\/([^/?#]+)/);
    return m ? m[2] : null;
  } catch (e) { return null; }
}
const ids = [...new Set([...(data.channels || []), ...(data.categories || [])]
  .flatMap((it) => (it.videos || []).map((v) => ytId(v.url))).filter(Boolean))];
console.log('videos:', ids.length);

const views = {};
const published = {};   // upload dates, used by the popup's 최신순 sort
for (let i = 0; i < ids.length; i += 50) {           // the API takes up to 50 ids per call (1 quota unit each call)
  const batch = ids.slice(i, i + 50);
  const res = await fetch('https://www.googleapis.com/youtube/v3/videos?part=statistics,snippet&id=' + batch.join(',') + '&key=' + encodeURIComponent(KEY));
  if (!res.ok) { console.error('YouTube API error', res.status, await res.text()); process.exit(1); }
  const j = await res.json();
  for (const it of j.items || []) {
    const n = Number(it.statistics && it.statistics.viewCount);
    if (Number.isFinite(n)) views[it.id] = n;
    if (it.snippet && it.snippet.publishedAt) published[it.id] = it.snippet.publishedAt;
  }
}

const file = 'data/views.json';
let prev = {};
try { const j = JSON.parse(fs.readFileSync(file, 'utf8')); prev = { views: j.views || {}, published: j.published || {} }; } catch (e) {}
if (JSON.stringify(prev) === JSON.stringify({ views, published })) { console.log('no change'); process.exit(0); }
fs.writeFileSync(file, JSON.stringify({ updated: new Date().toISOString(), views, published }, null, 2) + '\n');
console.log('updated', Object.keys(views).length, 'videos');
