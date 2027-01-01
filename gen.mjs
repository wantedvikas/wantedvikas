// Builds the profile cards (cards/*.svg) from live GitHub data. Run: node gen.mjs  (needs the gh CLI, signed in or GH_TOKEN set)
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { crc32, deflateSync } from 'node:zlib';

const LOGIN = 'wantedvikas';
const W = 840;
const C = { bg: '#0E0507', line: '#3A1219', text: '#FFF0EC', dim: '#B58D8D', red: '#E5182B', ink: '#A50F20', soft: '#FF8A84', pale: '#FFD5CE', dark: '#5E0B17', empty: '#220B10' };
const FONT = `ui-monospace, SFMono-Regular, Menlo, Consolas, monospace`;
const SHOTS = [['fireblood', 840, 300], ['faceblood', 840, 280], ['solidblood', 410, 215], ['animablood', 410, 215]]; // picture cards, from shots/*.jpg
const PINS = ['gifblood', 'lighten', 'quietchip-hinglish-to-english', 'tiny-sd-webgpu', 'quietchip-nsfw-tiny-onnx', 'instadm', 'fundscope', 'agentlaunch'];
// Newest first; edit these lines to tell your story.
const LOG = [
  ['2027-01-01', 'feat: FireBlood, a fire and explosion studio in the browser'],
  ['2027-01-01', 'feat: FaceBlood, change the expression in a photo'],
  ['2026-12-31', 'feat: SolidBlood, an open 3D studio for the web'],
  ['2026-12-31', 'feat: AnimaBlood, an open animation studio'],
  ['2026-12-31', 'feat: GifBlood, small sharp GIFs from any video'],
  ['2026-12-31', 'feat: Lighten, an image shrinker written in Blood'],
  ['2026-12-11', 'feat: Hinglish → English translator in the browser'],
  ['2026-12-08', 'feat: 11 MB NSFW image classifier for WebGPU'],
  ['2026-12-07', 'feat: Tiny-SD text-to-image + 2x upscaling on WebGPU'],
  ['2026-12-04', 'launch: quietchip.com, 697 AI tools that run on your own chip'],
  ['2026-11-23', 'feat: instadm, comment-to-DM for Instagram reels'],
  ['2026-11-08', 'feat: fundscope, a native macOS mutual-fund app'],
  ['2026-11-05', 'feat: agentlaunch, a SaaS starter coding agents can work with'],
  ['2017-09-28', 'npm: strip-debug, removes console and debugger calls'],
  ['2014-01-20', 'css: Flat CSS3 Buttons'],
  ['2011-06-29', 'init: web developer, India'],
];

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const svg = (h, body) => `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${h}" viewBox="0 0 ${W} ${h}" font-family="${FONT}">
<style>
.t{fill:${C.text}}.d{fill:${C.dim}}.b{fill:${C.red}}.l{fill:${C.soft}}
.in{opacity:0;animation:in .5s ease forwards}@keyframes in{to{opacity:1}}
.sl{opacity:0;animation:sl .5s ease forwards}@keyframes sl{from{opacity:0;transform:translateX(-14px)}to{opacity:1;transform:none}}
.pop{opacity:0;transform-box:fill-box;transform-origin:center;animation:pop .5s cubic-bezier(.3,1.6,.5,1) forwards}@keyframes pop{from{opacity:0;transform:scale(.6)}to{opacity:1;transform:none}}
.cur{animation:blink 1s steps(1) infinite}@keyframes blink{50%{opacity:0}}
.flow{stroke-dasharray:1 2;stroke-dashoffset:1.05;animation:flow 1.1s ease-out forwards}@keyframes flow{to{stroke-dashoffset:0}}
.wave{animation:wave 7s linear infinite}@keyframes wave{to{transform:translateX(-140px)}}
.drip{transform:translateY(var(--l));animation:drip 5s ease-in-out infinite alternate}@keyframes drip{to{transform:none}}
.fall{opacity:0;transform-box:fill-box;transform-origin:top;animation:fall 5s cubic-bezier(.6,0,1,.6) 2s infinite}@keyframes fall{0%{opacity:0;transform:scale(.2)}8%{opacity:1}34%{opacity:1;transform:none}52%{opacity:1;transform:translateY(var(--h))}53%,to{opacity:0;transform:translateY(var(--h))}}
.ring{opacity:0;transform-box:fill-box;transform-origin:center;animation:ring 5s ease-out 2s infinite}@keyframes ring{0%,51%{opacity:0;transform:scale(.1)}54%{opacity:.9}80%,to{opacity:0;transform:scale(1)}}
.beat{stroke-dasharray:.05 .95;stroke-dashoffset:.05;animation:beat 4.5s linear 2.4s infinite}@keyframes beat{to{stroke-dashoffset:-.95}}
@media (prefers-reduced-motion:reduce){.in,.sl,.pop,.cur,.wave,.drip{animation:none!important;opacity:1!important;transform:none!important}.flow{animation:none;stroke-dashoffset:0}.fall,.ring,.beat{display:none}}
</style>
<rect x=".5" y=".5" width="${W - 1}" height="${h - 1}" rx="12" fill="${C.bg}" stroke="${C.line}"/>
${body}</svg>`;
// A drop of blood whose tip is at x, y
const drop = (x, y, k, fill = C.red, attrs = '') => `<path ${attrs} fill="${fill}" d="M${x} ${y}c${1 * k} ${4 * k} ${6 * k} ${7 * k} ${6 * k} ${11 * k}a${6 * k} ${6 * k} 0 0 1 -${12 * k} 0c0 -${4 * k} ${5 * k} -${7 * k} ${6 * k} -${11 * k}z"/>`;
// The surface of a liquid: waves 140 wide, one more than needed so it can slide and loop
const wave = (x, y, w, h, a) => `M${x} ${y}${'q35 -A 70 0t70 0'.replace('A', a).repeat(Math.ceil(w / 140) + 1)}V${y + h}H${x}z`;
const head = (y, label, cmd) => `${drop(33, y - 15, 1)}<text x="46" y="${y}" font-size="15" font-weight="700" class="t">${label}</text><text x="${54 + label.length * 9.2}" y="${y}" font-size="13" class="d">${esc(cmd)}</text>`;
// A number that counts up from 0: one <text> per frame, each shown for its moment with SMIL <set>.
const countUp = (v, begin, dur, attrs, fmt = (n) => n.toLocaleString('en')) => {
  const F = 14, vals = [...new Set(Array.from({ length: F + 1 }, (_, k) => Math.round(v * (1 - (1 - k / F) ** 3))))], step = dur / (vals.length - 1 || 1);
  return vals.map((n, k) => `<text ${attrs} opacity="0">${fmt(n)}<set attributeName="opacity" to="1" begin="${(begin + k * step).toFixed(2)}s"/>${k < vals.length - 1 ? `<set attributeName="opacity" to="0" begin="${(begin + (k + 1) * step).toFixed(2)}s"/>` : ''}</text>`).join('');
};
const save = (name, s) => writeFileSync(new URL(`cards/${name}.svg`, import.meta.url), s);

// The name as blood vessels: the middle line of each letter, 110 tall (add a letter here to change the name)
const LETTER = {
  V: [84, 'M0 0L40 110L80 0'],
  I: [22, 'M4 0V110'],
  K: [84, 'M0 0V110M72 0L2 66M28 43L76 110'],
  A: [96, 'M0 110L41 0L82 110M17 72H65'],
  S: [76, 'M70 20C62 4 50 -1 37 -1C14 -1 2 12 2 28C2 50 20 51 37 55C56 59 74 64 74 84C74 102 58 111 38 111C20 111 6 104 0 90'],
};
const vessels = (word, x, y, gap) => [...word].map((ch, n) => {
  const [w, d] = LETTER[ch], at = `transform="translate(${x} ${y})"`, t = `style="animation-delay:${(0.2 + n * 0.22).toFixed(2)}s" pathLength="1"`; x += w + gap;
  return `<g fill="none" stroke-linecap="round" stroke-linejoin="round" ${at}><path d="${d}" stroke="#3F0A12" stroke-width="27"/><path d="${d}" stroke="#1C070B" stroke-width="21"/>
<path class="flow" ${t} d="${d}" stroke="url(#blood)" stroke-width="22"/><path class="flow" ${t} d="${d}" stroke="#FF6B66" stroke-opacity=".55" stroke-width="9" transform="translate(-2.5 -2.5)"/><path class="flow" ${t} d="${d}" stroke="#FFE3DE" stroke-opacity=".85" stroke-width="2.5" transform="translate(-5 -5)"/></g>`;
}).join('');

const q = `query($login:String!){user(login:$login){name bio location createdAt
  pullRequests{totalCount} issues{totalCount}
  contributionsCollection{totalCommitContributions contributionCalendar{totalContributions weeks{contributionDays{date contributionCount contributionLevel}}}}
  repositories(first:100,ownerAffiliations:OWNER,privacy:PUBLIC,isFork:false){totalCount nodes{name description url stargazerCount primaryLanguage{name}
    languages(first:10,orderBy:{field:SIZE,direction:DESC}){edges{size node{name}}}}}}}`;
const u = JSON.parse(execFileSync('gh', ['api', 'graphql', '-f', `query=${q}`, '-F', `login=${LOGIN}`], { encoding: 'utf8' })).data.user;
const repos = u.repositories.nodes;

// 1. Header: photo redrawn as small red pixels (avatar.json: one digit per pixel, 0 = background, 1 dark … 8 bright; made once from the avatar)
// It is one PNG, not thousands of shapes, because the browser redraws the whole header on every frame.
const A = JSON.parse(readFileSync(new URL('avatar.json', import.meta.url), 'utf8'));
const ramp = ['#4A0A14', '#7A0E1C', '#AB1122', '#D9192B', '#F23C43', '#FF7670', '#FFB3AA', '#FFF0EC']; // one colour per level
const side = A.n * 6, raw = Buffer.alloc(side * (side * 4 + 1)); // 6 px a cell, the last one left clear as the gap
for (let y = 0; y < side; y++) for (let x = 0; x < side; x++) {
  const v = +A.rows[(y / 6) | 0][(x / 6) | 0];
  if (v && x % 6 < 5 && y % 6 < 5) raw.writeUInt32BE(parseInt(ramp[v - 1].slice(1) + 'FF', 16), y * (side * 4 + 1) + 1 + x * 4);
}
const chunk = (type, data) => { const b = Buffer.concat([Buffer.alloc(4), Buffer.from(type), data, Buffer.alloc(4)]); b.writeUInt32BE(data.length); b.writeUInt32BE(crc32(b.subarray(4, -4)), b.length - 4); return b; };
const ihdr = Buffer.from([0, 0, 0, 0, 0, 0, 0, 0, 8, 6, 0, 0, 0]); ihdr.writeUInt32BE(side); ihdr.writeUInt32BE(side, 4);
const png = Buffer.concat([Buffer.from('89504E470D0A1A0A', 'hex'), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
const photo = `<image class="in" x="28" y="66" width="210" height="210" href="data:image/png;base64,${png.toString('base64')}"/>`;
// Drips hang from the letters, and one falls into the pool: [x, length, seconds]
const hang = [[330, 24, 4.2], [408, 17, 5.1], [456, 30, 3.8], [532, 15, 4.6], [570, 26, 5.4], [652, 19, 4.4]];
const drips = hang.map(([x, l, t], i) => `<path class="drip" style="--l:-${l + 8}px;animation-duration:${t}s;animation-delay:${1.4 + i * 0.35}s" fill="#A50F20" d="M${x - 7} 168h14c-4 4 -4 ${l / 2} -3.5 ${l}a3.5 3.5 0 1 1 -7 0c.5 -${l / 2} .5 -${l - 4} -3.5 -${l}z"/>`).join('');
save('header', svg(310, `<defs><linearGradient id="blood" gradientUnits="userSpaceOnUse" x1="0" y1="-10" x2="0" y2="122"><stop stop-color="#F0232F"/><stop offset=".6" stop-color="#CC1226"/><stop offset="1" stop-color="#8E0B1B"/></linearGradient>
<linearGradient id="pool" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#D3152A"/><stop offset="1" stop-color="#6B0A17"/></linearGradient><radialGradient id="glow"><stop stop-color="#7A0E1C" stop-opacity=".55"/><stop offset="1" stop-color="#7A0E1C" stop-opacity="0"/></radialGradient><clipPath id="card"><rect x="1" y="1" width="${W - 2}" height="308" rx="11.5"/></clipPath></defs>
<g clip-path="url(#card)"><ellipse cx="530" cy="120" rx="420" ry="190" fill="url(#glow)"/>
${photo}${drips}${vessels('VIKAS', 290, 52, 30)}
<path class="wave" style="animation-duration:11s" d="${wave(-20, 268, W, 50, 7)}" fill="#7D0C1B"/>
${drop(734, 176, 1, '#D3152A', 'class="fall" style="--h:88px"')}<path class="wave" d="${wave(0, 276, W, 40, 5)}" fill="url(#pool)"/><ellipse class="ring" cx="734" cy="277" rx="46" ry="6" fill="none" stroke="#FF8A84" stroke-width="2"/></g>
<text x="278" y="222" font-size="15" font-weight="700" class="t in" style="animation-delay:1.3s">Tools that run on your own chip. Some in Blood.</text>
<text x="278" y="246" font-size="12" class="d in" style="animation-delay:1.5s">${esc(u.location || '')}  <tspan fill="${C.red}">·</tspan>  quietchip.com  <tspan fill="${C.red}">·</tspan>  since ${u.createdAt.slice(0, 4)}</text>`));

// 2. About as a git log
const vx = (i) => 44 + 7 * Math.sin(i * 1.25);
const vein = LOG.map((_, i) => i ? `C${vx(i - 1).toFixed(1)} ${81 + (i - 1) * 26} ${vx(i).toFixed(1)} ${55 + i * 26} ${vx(i).toFixed(1)} ${68 + i * 26}` : `M${vx(0)} 68`).join('');
const rows = LOG.map(([date, msg], i) => {
  const y = 72 + i * 26, hash = createHash('sha1').update(msg).digest('hex').slice(0, 7);
  const tag = i === 0 ? `<tspan fill="${C.soft}">(HEAD → main) </tspan>` : '';
  return `<g class="sl" style="animation-delay:${(0.2 + i * 0.12).toFixed(2)}s"><circle cx="${vx(i).toFixed(1)}" cy="${y - 4}" r="5" fill="${i === 0 ? C.red : C.bg}" stroke="${C.red}" stroke-width="2"/>
<text x="68" y="${y}" font-size="13"><tspan fill="${C.red}">${hash}</tspan>  ${tag}<tspan class="t">${esc(msg)}</tspan></text><text x="${W - 28}" y="${y}" font-size="12" text-anchor="end" class="d">${date}</text></g>`;
}).join('\n');
save('about', svg(72 + LOG.length * 26 + 6, `${head(38, 'about', 'git log --graph --oneline')}
<g fill="none" stroke-linecap="round"><path d="${vein}" stroke="${C.dark}" stroke-width="4"/><path class="beat" pathLength="1" d="${vein}" stroke="${C.soft}" stroke-width="4"/></g>${rows}`));

// 3. Stack
const STACK = ['Blood', 'TypeScript', 'JavaScript', 'Rust', 'Python', 'Swift', 'Svelte', 'Astro', 'Next.js', 'Node.js', 'WebAssembly', 'WebGPU', 'ONNX', 'CSS', 'Vercel'];
const tiles = STACK.map((s, i) => { const x = 28 + (i % 5) * 159, y = 60 + Math.floor(i / 5) * 56;
  return `<g class="pop" style="animation-delay:${(0.3 + i * 0.07).toFixed(2)}s"><rect x="${x}" y="${y}" width="148" height="44" rx="22" fill="${i ? C.empty : C.ink}" stroke="${i ? C.line : C.red}"/>${drop(x + 24, y + 13, 1, i ? C.red : C.text)}<text x="${x + 40}" y="${y + 27}" font-size="13" class="t">${esc(s)}</text></g>`; }).join('');
save('stack', svg(240, `${head(38, 'stack', 'ls ~/stack | wc -l  → ' + STACK.length)}${tiles}`));

// 4. Stats + languages
const st = [['commits', u.contributionsCollection.totalCommitContributions], ['PRs', u.pullRequests.totalCount], ['issues', u.issues.totalCount], ['stars', repos.reduce((a, r) => a + r.stargazerCount, 0)], ['repos', u.repositories.totalCount]];
const max = Math.max(...st.map(([, v]) => Math.sqrt(v)), 1);
const bars = st.map(([k, v], i) => { const h = Math.max(14, (Math.sqrt(v) / max) * 138), x = 36 + i * 76, t = 0.1 + i * 0.12;
  return `<clipPath id="v${i}"><path d="M${x + 3} 66V210a19 19 0 0 0 38 0V66z"/></clipPath><path d="M${x} 72V210a22 22 0 0 0 44 0V72" fill="${C.empty}" stroke="${C.line}" stroke-width="2"/>
<g clip-path="url(#v${i})"><g transform="translate(0 ${229 - h})"><path class="wave" style="animation-duration:${4 + i * 0.7}s" d="${wave(x - 20, 0, 90, 170, 4)}" fill="${i % 2 ? C.ink : C.red}"/><animateTransform attributeName="transform" type="translate" from="0 235" to="0 ${229 - h}" dur="1.3s" begin="${t}s" fill="freeze" calcMode="spline" keyTimes="0;1" keySplines=".2 .7 .3 1"/></g></g>
<path d="M${x + 9} 82V206" stroke="#FFD5CE" stroke-opacity=".28" stroke-width="3" stroke-linecap="round"/><path d="M${x - 4} 71h52" stroke="${C.dim}" stroke-width="4" stroke-linecap="round"/>${countUp(v, t, 1.2, `x="${x + 22}" y="58" font-size="14" font-weight="700" text-anchor="middle" class="t"`)}<text x="${x + 22}" y="254" font-size="12" text-anchor="middle" class="d">${k}</text>`; }).join('');
const lang = {};
for (const r of repos) for (const e of r.languages.edges) lang[e.node.name] = (lang[e.node.name] || 0) + e.size;
const tot = Object.values(lang).reduce((a, b) => a + b, 0) || 1;
let top = Object.entries(lang).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([n, s]) => [n, s / tot]);
const shades = [C.red, C.soft, C.ink, C.pale, C.dark];
const counts = top.map(([, p]) => Math.round(p * 100)); counts.push(Math.max(0, 100 - counts.reduce((a, b) => a + b, 0)));
let cells = '', k = 0;
counts.forEach((n, li) => { for (let j = 0; j < n && k < 100; j++, k++) cells += `<rect class="in" style="animation-delay:${(0.4 + k * 0.014).toFixed(3)}s" x="${448 + (k % 10) * 17}" y="${72 + Math.floor(k / 10) * 17}" width="14" height="14" rx="7" fill="${shades[li] || C.empty}"/>`; });
const legend = top.map(([n, p], i) => `<g class="sl" style="animation-delay:${(0.6 + i * 0.15).toFixed(2)}s"><rect x="636" y="${84 + i * 24}" width="10" height="10" rx="5" fill="${shades[i]}"/><text x="654" y="${93 + i * 24}" font-size="13" class="t">${esc(n)}</text><text x="${W - 28}" y="${93 + i * 24}" font-size="13" text-anchor="end" class="d">${(p * 100).toFixed(1)}%</text></g>`).join('');
save('stats', svg(294, `${head(38, 'stats', 'last 12 months')}<g transform="translate(0 18)">${bars}
<text x="448" y="60" font-size="13" class="d">languages · public repos</text>${cells}${legend}</g>`));

// 5. Streak: every week is one heartbeat, as tall as that week was busy, above its days
const days = u.contributionsCollection.contributionCalendar.weeks.flatMap((w) => w.contributionDays);
const lvl = { NONE: C.empty, FIRST_QUARTILE: C.dark, SECOND_QUARTILE: C.ink, THIRD_QUARTILE: C.red, FOURTH_QUARTILE: C.soft };
const weeks = u.contributionsCollection.contributionCalendar.weeks, sums = weeks.map((w) => w.contributionDays.reduce((a, d) => a + d.contributionCount, 0)), peak = Math.max(...sums, 1);
const ecg = 'M28 112H64' + sums.map((n) => { const h = Math.sqrt(n / peak) * 54; return n ? `l3 0l2.5 ${(-h).toFixed(1)}l3 ${(h * 1.35).toFixed(1)}l2.5 ${(-h * 0.35).toFixed(1)}l3 0` : 'h14'; }).join('');
let heat = '', longest = 0, run = 0;
u.contributionsCollection.contributionCalendar.weeks.forEach((w, wi) => w.contributionDays.forEach((d) => {
  heat += `<rect class="in" style="animation-delay:${(0.2 + wi * 0.045).toFixed(3)}s" x="${64 + wi * 14}" y="${146 + new Date(d.date).getUTCDay() * 14}" width="11" height="11" rx="5.5" fill="${lvl[d.contributionLevel]}"/>`;
}));
for (const d of days) { run = d.contributionCount ? run + 1 : 0; longest = Math.max(longest, run); }
let cur = 0; const rev = [...days].reverse(); if (!rev[0].contributionCount) rev.shift(); for (const d of rev) { if (!d.contributionCount) break; cur++; }
const total = u.contributionsCollection.contributionCalendar.totalContributions;
const dn = ['', 'Mon', '', 'Wed', '', 'Fri', ''].map((t, i) => t && `<text x="28" y="${156 + i * 14}" font-size="10" class="d">${t}</text>`).join('');
save('streak', svg(298, `${head(38, 'streak', 'one heartbeat a week, last 12 months')}<g fill="none" stroke-linejoin="round" stroke-linecap="round"><path class="flow" style="animation-duration:2.4s;animation-timing-function:linear" pathLength="1" d="${ecg}" stroke="${C.red}" stroke-width="2"/><path class="beat" pathLength="1" d="${ecg}" stroke="${C.pale}" stroke-width="2.5"/></g>${dn}${heat}
<text x="64" y="274" font-size="13" class="t in" style="animation-delay:2.7s"><tspan fill="${C.soft}" font-weight="700">${total.toLocaleString('en')}</tspan> contributions   <tspan fill="${C.soft}" font-weight="700">${cur}</tspan> day current streak   <tspan fill="${C.soft}" font-weight="700">${longest}</tspan> day longest</text>`));

// 6. Project cards (one SVG each so every card can link to its repo)
const wrap = (s, n) => { const out = []; let line = ''; for (const w of s.split(' ')) { if ((line + ' ' + w).trim().length > n) { out.push(line.trim()); line = w; } else line += ' ' + w; } out.push(line.trim()); return out.slice(0, 3).map((l, i, a) => (i === 2 && a.length === 3 && s.length > 3 * n ? l.slice(0, n - 1) + '…' : l)); };
SHOTS.forEach(([n, w, h]) => save(`shot-${n}`, `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><clipPath id="c"><rect width="${w}" height="${h}" rx="12"/></clipPath><image clip-path="url(#c)" width="${w}" height="${h + .25}" href="data:image/jpeg;base64,${readFileSync(new URL(`shots/${n}.jpg`, import.meta.url), 'base64')}"/><rect x=".5" y=".5" width="${w - 1}" height="${h - 1}" rx="12" fill="none" stroke="${C.line}"/></svg>`));
const byName = Object.fromEntries(repos.map((r) => [r.name, r]));
const pins = PINS.map((n) => byName[n]).filter(Boolean);
pins.forEach((r, i) => {
  const lines = wrap(r.description || '', 50).map((l, j) => `<text x="22" y="${66 + j * 19}" font-size="12.5" fill="${C.dim}">${esc(l)}</text>`).join('');
  writeFileSync(new URL(`cards/repo-${i + 1}.svg`, import.meta.url), `<svg xmlns="http://www.w3.org/2000/svg" width="410" height="150" viewBox="0 0 410 150" font-family="${FONT}">
<style>.pop{opacity:0;transform-box:fill-box;transform-origin:center;animation:pop .55s cubic-bezier(.3,1.6,.5,1) ${(0.2 + i * 0.18).toFixed(2)}s forwards}@keyframes pop{from{opacity:0;transform:scale(.7)}to{opacity:1;transform:none}}@media (prefers-reduced-motion:reduce){.pop{animation:none;opacity:1}}</style><g class="pop">
<rect x=".5" y=".5" width="409" height="149" rx="12" fill="${C.bg}" stroke="${C.line}"/>${drop(26, 23, 1)}
<text x="40" y="36" font-size="15" font-weight="700" fill="${C.text}">${esc(r.name)}</text>${lines}
<circle cx="27" cy="127" r="5" fill="${C.red}"/><text x="38" y="131" font-size="12" fill="${C.soft}">${esc(r.primaryLanguage?.name || '')}</text><text x="388" y="131" font-size="12" text-anchor="end" fill="${C.dim}">★ ${r.stargazerCount}</text></g></svg>`);
});

// 7. Footer: git push progress bar
save('push', svg(96, `<text x="28" y="40" font-size="14" class="t"><tspan fill="${C.red}">$</tspan> git push origin main</text>
<text x="28" y="66" font-size="13" class="d">Writing objects:</text>
${countUp(100, 0, 2.4, 'x="204" y="66" font-size="13" text-anchor="end" fill="' + C.soft + '"', (n) => n + '%')}
<text x="214" y="66" font-size="13" class="d">(${u.repositories.totalCount}/${u.repositories.totalCount})</text><text x="290" y="66" font-size="13" fill="${C.red}" class="in" style="animation-delay:2.5s">done.</text>
<rect x="420" y="55" width="392" height="12" rx="6" fill="${C.empty}"/><rect x="420" y="55" width="392" height="12" rx="6" fill="${C.red}"><animate attributeName="width" from="0" to="392" dur="2.4s" fill="freeze" calcMode="spline" keyTimes="0;1" keySplines=".2 .7 .3 1"/></rect>`));

console.log('cards written:', pins.length, 'repos,', total, 'contributions');
