// Run once after changing your photo: node avatar.mjs [N] [photo.png|webp with a transparent background]
// (uses Playwright's Chromium only to decode the image; the photo itself is not committed)
// Writes avatar.json: N×N digits, 0 = background, 1 dark … 8 bright (histogram-equalised so the face keeps its detail).
import { chromium } from 'playwright';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
const N = Number(process.argv[2] || 80), LEVELS = 8;
const file = process.argv[3] || (existsSync('photo.webp') ? 'photo.webp' : '');
let url;
if (file) url = `data:image/${file.split('.').pop()};base64,${readFileSync(file).toString('base64')}`;
else { const r = await fetch('https://avatars.githubusercontent.com/wantedvikas?s=460'); url = `data:${r.headers.get('content-type')};base64,${Buffer.from(await r.arrayBuffer()).toString('base64')}`; }
const b = await chromium.launch(); const p = await b.newPage();
const px = await p.evaluate(async ([url, N]) => {
  const im = new Image(); im.src = url; await im.decode();
  const c = new OffscreenCanvas(N, N), x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; const s = Math.min(im.width, im.height), top = Math.round((im.height - s) * 0.08); x.drawImage(im, 0, top, s, s, 0, 0, N, N);
  return [...x.getImageData(0, 0, N, N).data];
}, [url, N]);
await b.close();
const L = [], bg = new Uint8Array(N * N);
for (let i = 0; i < N * N; i++) { const [R, G, B] = px.slice(i * 4, i * 4 + 3).map((v) => v / 255);
  L[i] = 0.2126 * R + 0.7152 * G + 0.0722 * B; bg[i] = file ? px[i * 4 + 3] < 128 : L[i] > 0.86 && Math.max(R, G, B) - Math.min(R, G, B) < 0.08 ? 1 : 0; }
// background = the near-white area touching the edges (the light-grey shirt is darker than 0.86, so it stays)
const seen = new Uint8Array(N * N), st = [];
for (let i = 0; i < N; i++) st.push(i, (N - 1) * N + i, i * N, i * N + N - 1);
while (st.length) { const i = st.pop(); if (seen[i] || !bg[i]) continue; seen[i] = 1; const x = i % N, y = (i / N) | 0;
  if (x) st.push(i - 1); if (x < N - 1) st.push(i + 1); if (y) st.push(i - N); if (y < N - 1) st.push(i + N); }
const fg = L.filter((_, i) => !seen[i]).sort((a, b) => a - b);
const rank = (l) => { let lo = 0, hi = fg.length; while (lo < hi) { const m = (lo + hi) >> 1; fg[m] < l ? (lo = m + 1) : (hi = m); } return lo / fg.length; };
const lv = L.map((l, i) => (seen[i] ? 0 : 1 + Math.min(LEVELS - 1, Math.floor(Math.pow(rank(l), 0.6) * LEVELS))));
writeFileSync('avatar.json', JSON.stringify({ n: N, levels: LEVELS, rows: Array.from({ length: N }, (_, y) => lv.slice(y * N, y * N + N).join('')) }));
console.log('avatar.json', N, 'x', N, 'background', seen.reduce((a, b) => a + b, 0), 'of', N * N);
