// Run once after changing your photo: npx -y -p playwright node avatar.mjs (needs: npx playwright install chromium)
// One-time: sample the avatar to a 56×56 grid of brightness levels (0 = background) → avatar.json
import { chromium } from 'playwright';
import { writeFileSync } from 'node:fs';
const N = 56;
const r = await fetch('https://avatars.githubusercontent.com/wantedvikas?s=224');
const url = `data:${r.headers.get('content-type')};base64,${Buffer.from(await r.arrayBuffer()).toString('base64')}`;
const b = await chromium.launch(); const p = await b.newPage();
const px = await p.evaluate(async ([url, N]) => {
  const im = new Image(); im.src = url; await im.decode();
  const c = new OffscreenCanvas(N, N), x = c.getContext('2d'); x.drawImage(im, 0, 0, N, N);
  return [...x.getImageData(0, 0, N, N).data];
}, [url, N]);
await b.close();
const L = [], bg = new Uint8Array(N * N);
for (let i = 0; i < N * N; i++) { const [R, G, B] = px.slice(i * 4, i * 4 + 3).map((v) => v / 255);
  L[i] = 0.2126 * R + 0.7152 * G + 0.0722 * B; bg[i] = L[i] > 0.78 && Math.max(R, G, B) - Math.min(R, G, B) < 0.12 ? 1 : 0; }
// flood fill light, grey pixels from the edges = background
const seen = new Uint8Array(N * N), st = [];
for (let i = 0; i < N; i++) st.push(i, (N - 1) * N + i, i * N, i * N + N - 1);
while (st.length) { const i = st.pop(); if (seen[i] || !bg[i]) continue; seen[i] = 1; const x = i % N, y = (i / N) | 0;
  if (x) st.push(i - 1); if (x < N - 1) st.push(i + 1); if (y) st.push(i - N); if (y < N - 1) st.push(i + N); }
const fg = L.filter((_, i) => !seen[i]).sort((a, b) => a - b), lo = fg[Math.floor(fg.length * 0.03)], hi = fg[Math.floor(fg.length * 0.97)];
const lv = L.map((l, i) => (seen[i] ? 0 : 1 + Math.min(5, Math.max(0, Math.floor(((l - lo) / (hi - lo)) * 6)))));
writeFileSync('avatar.json', JSON.stringify({ n: N, rows: Array.from({ length: N }, (_, y) => lv.slice(y * N, y * N + N).join('')) }));
console.log(Array.from({ length: N }, (_, y) => lv.slice(y * N, y * N + N).map((v) => ' .:-=+#'[v]).join('')).join('\n'));
