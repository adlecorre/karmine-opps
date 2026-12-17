// Génère les décors de l'accueil en profondeur (src/assets/decor/*.svg), au trait,
// façon planche d'histoire naturelle. Déterministe (graine fixe) : relancer donne
// les mêmes fichiers. Usage : node scripts/decor.mjs src/assets/decor
import { writeFileSync, mkdirSync } from 'node:fs';

const out = process.argv[2];
mkdirSync(out, { recursive: true });

function rng(seed) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const f = (n) => +n.toFixed(1);
const W = 1200;
const H = 900;
const FONT = `font-family="JetBrains Mono, ui-monospace, Consolas, monospace"`;
const REDUCE = `@media (prefers-reduced-motion:reduce){*{animation:none!important}}`;
const svg = (style, body) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice"><style>path,circle,rect{stroke-linejoin:round;stroke-linecap:round}${style}${REDUCE}</style>${body}</svg>\n`;

/** Contour irrégulier fermé (rocher, cheminée) autour d'un centre */
function blob(r, cx, cy, rx, ry, n = 14, jitter = 0.22) {
  const pts = Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2;
    const k = 1 + (r() * 2 - 1) * jitter;
    return [cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k];
  });
  let d = `M${f((pts[0][0] + pts[n - 1][0]) / 2)} ${f((pts[0][1] + pts[n - 1][1]) / 2)}`;
  for (let i = 0; i < n; i++) {
    const p = pts[i];
    const q = pts[(i + 1) % n];
    d += `Q${f(p[0])} ${f(p[1])} ${f((p[0] + q[0]) / 2)} ${f((p[1] + q[1]) / 2)}`;
  }
  return d + 'Z';
}

/** Hachures parallèles dans un rectangle (à découper par un clipPath) */
function hatch(x0, y0, x1, y1, step, slope = 0.6) {
  let d = '';
  for (let x = x0 - (y1 - y0); x < x1; x += step)
    d += `M${f(x)} ${f(y1)}L${f(x + (y1 - y0) * slope)} ${f(y0)}`;
  return d;
}

// ---------------------------------------------------------------- Surface
{
  const r = rng(11);
  // Le banc de poissons est simulé dans la page (FishSchoolComponent)
  let bubbles = '';
  for (const cx of [70, 118, 640, 1082, 1136]) {
    for (let i = 0; i < 6; i++) {
      const rad = 2 + r() * 6;
      const x = cx + (r() - 0.5) * 26;
      const dur = 9 + r() * 7;
      bubbles += `<g class="b" style="animation-duration:${f(dur)}s;animation-delay:${f(-r() * dur)}s"><circle cx="${f(x)}" cy="880" r="${f(rad)}"/><path d="M${f(x - rad * 0.55)} ${f(880 - rad * 0.2)}A${f(rad * 0.6)} ${f(rad * 0.6)} 0 0 1 ${f(x - rad * 0.1)} ${f(880 - rad * 0.6)}" fill="none"/></g>`;
    }
  }
  const style = `.b{fill:rgb(255 255 255/.08);stroke:rgb(255 255 255/.7);stroke-width:1.1;animation:rise 12s linear infinite}@keyframes rise{0%{transform:translate(0,0);opacity:0}12%{opacity:1}100%{transform:translate(14px,-760px);opacity:0}}`;
  writeFileSync(`${out}/surface.svg`, svg(style, bubbles));
}

// ---------------------------------------------------------------- Kelp
{
  const r = rng(23);
  let stalks = '';
  let rocks = '';
  let clips = '';
  const bases = [40, 112, 196, 1004, 1086, 1162];
  bases.forEach((x0, si) => {
    const top = 40 + r() * 300;
    const A = 9 + r() * 14;
    const lam = 55 + r() * 35;
    const ph = r() * 6;
    const at = (y) =>
      x0 + A * Math.sin((H - y) / lam + ph) * Math.min(1, (H - y) / 140);
    let d = `M${x0} ${H}`;
    for (let y = H - 6; y >= top; y -= 6) d += `L${f(at(y))} ${y}`;
    let leaves = '';
    let side = r() < 0.5 ? 1 : -1;
    for (let y = H - 40 - r() * 20; y > top + 20; y -= 30 + r() * 16) {
      const x = at(y);
      const k = 0.55 + 0.45 * ((y - top) / (H - top));
      const L = (34 + r() * 22) * k;
      const w = (10 + r() * 5) * k;
      const ang = side * (32 + r() * 22);
      leaves += `<g transform="translate(${f(x)} ${f(y)}) rotate(${f(ang)})"><path class="leaf" d="M0 0C${f(w)} ${f(-L * 0.3)} ${f(w * 0.7)} ${f(-L * 0.8)} 0 ${f(-L)}C${f(-w * 0.45)} ${f(-L * 0.75)} ${f(-w * 0.5)} ${f(-L * 0.3)} 0 0Z"/><path class="rib" d="M0 0Q${f(w * 0.18)} ${f(-L * 0.5)} 0 ${f(-L * 0.95)}"/><circle class="bulb" cx="0" cy="${f(-3 * k)}" r="${f(2.6 * k)}"/></g>`;
      side = -side;
    }
    const dur = 7 + r() * 4;
    stalks += `<g class="k" style="transform-origin:${x0}px ${H}px;animation-duration:${f(dur)}s;animation-delay:${f(-r() * dur)}s"><path class="stalk" d="${d}"/>${leaves}</g>`;
    if (si === 1 || si === 4) {
      const cx = si === 1 ? 110 : 1090;
      const id = `r${si}`;
      const shape = blob(r, cx, H - 8, 150, 52, 16, 0.18);
      clips += `<clipPath id="${id}"><path d="${shape}"/></clipPath>`;
      rocks += `<path class="rock" d="${shape}"/><path class="hatch" clip-path="url(#${id})" d="${hatch(cx - 160, H - 60, cx + 160, H, 7)}"/>`;
    }
  });
  const ink = 'rgb(160 215 210/.5)';
  const style = `.k{animation:sway 9s ease-in-out infinite alternate}@keyframes sway{from{transform:rotate(-1.8deg)}to{transform:rotate(1.8deg)}}.stalk{fill:none;stroke:${ink};stroke-width:2.2}.leaf{fill:rgb(16 78 92/.42);stroke:rgb(160 215 210/.42);stroke-width:1}.rib{fill:none;stroke:rgb(160 215 210/.28);stroke-width:.8}.bulb{fill:rgb(160 215 210/.22);stroke:rgb(160 215 210/.4);stroke-width:.8}.rock{fill:rgb(6 36 56/.75);stroke:rgb(160 215 210/.32);stroke-width:1.1}.hatch{fill:none;stroke:rgb(160 215 210/.16);stroke-width:.9}`;
  writeFileSync(
    `${out}/kelp.svg`,
    svg(style, `<defs>${clips}</defs>${stalks}${rocks}`),
  );
}

// ---------------------------------------------------------------- Épave et méduses
{
  const r = rng(37);
  // Silhouette d'un trois-mâts couché dans la vase, mâts brisés, voile en
  // lambeaux : une ombre dans le brouillard plutôt qu'un dessin détaillé
  const top = `M-330 -38L-318 -52L-296 -50L-286 -36L120 -34L132 -62L246 -70L262 -92L300 -96`;
  const hull = `${top}L306 -62L296 10C270 62 160 88 10 92C-140 92 -250 62 -312 8Z`;
  const breach = `M40 -30L62 0L48 26L74 52L58 88L120 84L110 50L132 24L114 -4L128 -32Z`;
  let ribs = '';
  for (let x = 52; x <= 124; x += 13) ribs += `M${x} -40L${x - 3} 96`;
  let ports = '';
  for (let x = -250; x <= 10; x += 36)
    ports += `<rect x="${x}" y="-18" width="12" height="9"/>`;
  const masts = [
    'M-216 -36L-218 -196L-212 -186L-208 -204L-204 -36Z',
    'M-30 -34L-12 -320L-6 -306L-2 -332L-18 -34Z',
    'M180 -66L182 -150L188 -142L192 -158L192 -66Z',
    'M-318 -46L-450 -92L-446 -98L-312 -56Z',
  ].join('');
  const spars = 'M-100 -250L80 -268M-214 -160L-150 -58';
  const sail = `M-92 -251L70 -267L64 -200L50 -214L40 -178L22 -196L6 -148L-12 -176L-30 -138L-48 -170L-70 -150L-82 -192Z`;
  const rigging = `M-6 -326L-326 -42M-6 -326Q120 -190 290 -94M-212 -200Q-300 -120 -446 -96M-4 -318L-210 -196M80 -268Q150 -150 124 -36M-100 -250Q-160 -150 -200 -40`;
  const wreck = `<g mask="url(#haze)"><g transform="translate(830 704) rotate(-7) scale(1.08)"><path class="rig" d="${rigging}"/><path class="sail" d="${sail}"/><path class="spar" d="${spars}"/><path class="ship" d="${masts}"/><path class="ship" d="${hull}"/><path class="rim" d="${top}"/><path class="breach" d="${breach}"/><clipPath id="br"><path d="${breach}"/></clipPath><path class="ribs" clip-path="url(#br)" d="${ribs}"/><g class="port">${ports}</g></g></g>`;
  let dots = '';
  for (let i = 0; i < 120; i++)
    dots += `<circle cx="${f(r() * 1200)}" cy="${f(790 + r() * 110)}" r="${f(0.6 + r() * 0.9)}"/>`;
  const sand = `<path class="sand" d="M-10 814Q160 772 360 792T740 762T1060 748T1300 772V900H-10Z"/><g class="grain">${dots}</g>`;
  // À gauche de l'épave, à moitié enfouis : une ancre, un tronçon de mât,
  // des rochers
  const anchor = `<g transform="translate(260 806) rotate(-82) scale(.85)"><path class="ship" d="M-5 0L-5 -150L5 -150L5 0ZM-58 -128L58 -136L58 -128L-58 -120ZM-74 -44L-92 -36L-70 -70ZM74 -44L92 -36L70 -70Z"/><path class="spar" style="stroke-width:11" d="M-74 -44Q-70 8 0 8Q70 8 74 -44"/><circle class="spar" cx="0" cy="-164" r="13"/></g>`;
  const debris = `${anchor}<path class="ship" d="M-20 836L280 804L285 814L273 817L283 826L-20 852Z"/><path class="ship" d="${blob(r, 330, 806, 60, 26, 12, 0.2)}"/><path class="ship" d="${blob(r, 54, 808, 46, 22, 12, 0.2)}"/>`;
  const defs = `<linearGradient id="hz" x1="0" y1="380" x2="0" y2="740" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#fff" stop-opacity=".2"/><stop offset="1" stop-color="#fff"/></linearGradient><mask id="haze"><rect width="${W}" height="${H}" fill="url(#hz)"/></mask>`;
  // Méduses
  function jelly(x, y, s, delay) {
    let rim = 'M-40 0';
    for (let i = 0; i < 8; i++) rim += `Q${-35 + i * 10} 7 ${-30 + i * 10} 0`;
    let tent = '';
    for (let i = 0; i < 8; i++) {
      const tx = -34 + i * 9.7;
      const len = 110 + r() * 70;
      let d = `M${f(tx)} 2`;
      for (let yy = 22; yy < len; yy += 20)
        d += `Q${f(tx + (yy % 40 ? 7 : -7))} ${yy - 10} ${f(tx + (r() - 0.5) * 4)} ${yy}`;
      tent += d;
    }
    let arms = '';
    for (const ax of [-8, 0, 9]) {
      let d = `M${ax} 0`;
      for (let yy = 8; yy < 90; yy += 8)
        d += `L${f(ax + (yy % 16 ? 4 : -4))} ${yy}`;
      arms += d;
    }
    const glow = [-28, -10, 10, 28]
      .map((gx) => `<circle cx="${gx}" cy="2" r="1.8"/>`)
      .join('');
    return `<g transform="translate(${x} ${y}) scale(${s})"><g class="jelly" style="animation-delay:${delay}s"><g class="bell"><path class="dome" d="M-40 0C-40 -46 40 -46 40 0"/><path class="dome" d="${rim}"/><path class="thin" d="M-30 -2C-30 -33 30 -33 30 -2"/></g><g class="tent"><path class="thin" d="${tent}"/><path class="line" d="${arms}"/></g><g class="spark">${glow}</g></g></g>`;
  }
  const jellies =
    jelly(190, 250, 1, 0) +
    jelly(470, 520, 0.62, -5) +
    jelly(1010, 190, 0.78, -9);
  const c = 'rgb(169 224 239';
  const style = `.ship{fill:rgb(2 13 26/.92)}.rim{fill:none;stroke:rgb(150 205 235/.22);stroke-width:1.5}.breach{fill:rgb(9 38 62)}.ribs{fill:none;stroke:rgb(2 13 26);stroke-width:6}.port{fill:rgb(9 34 56)}.spar{fill:none;stroke:rgb(2 13 26/.92);stroke-width:6;stroke-linecap:round}.sail{fill:rgb(2 13 26/.5)}.rig{fill:none;stroke:rgb(2 13 26/.8);stroke-width:1.4}.sand{fill:rgb(3 17 31/.95)}.grain{fill:${c}/.16)}.line{fill:none;stroke:${c}/.3);stroke-width:1.1}.thin{fill:none;stroke:${c}/.22);stroke-width:.8}.dome{fill:rgb(120 200 235/.08);stroke:rgb(190 235 255/.5);stroke-width:1.1}.spark{fill:rgb(180 245 255/.9)}.jelly{animation:drift 16s ease-in-out infinite alternate}@keyframes drift{to{transform:translateY(-70px)}}.bell{transform-box:fill-box;transform-origin:50% 100%;animation:pulse 3.2s ease-in-out infinite}@keyframes pulse{50%{transform:scale(1.07,.88)}}.tent{transform-box:fill-box;transform-origin:50% 0;animation:trail 3.2s ease-in-out infinite}@keyframes trail{50%{transform:skewX(4deg) scaleY(1.04)}}`;
  writeFileSync(
    `${out}/wreck.svg`,
    svg(style, `<defs>${defs}</defs>${wreck}${debris}${sand}${jellies}`),
  );
}

// ---------------------------------------------------------------- Abysses : le plancher
// Le fond de la page : deux plans de crêtes rocheuses en silhouette, à peine
// éclairées de rouge par le haut, quelques crinoïdes sur leur tige, et la vase
// du même noir que le bas de la page (#080203).
{
  const r = rng(71);
  /** Crête : ligne brisée adoucie de x=-20 à 1220 autour de y, fermée en bas */
  function ridge(y, amp, step) {
    const pts = [];
    for (let x = -20; x <= 1240; x += step * (0.6 + r() * 0.8))
      pts.push([x, y - r() ** 1.6 * amp]);
    let d = `M${f(pts[0][0])} ${f(pts[0][1])}`;
    for (let i = 1; i < pts.length; i++) {
      const [x, yy] = pts[i];
      const [px, py] = pts[i - 1];
      d += `Q${f(px + (x - px) * 0.5)} ${f(Math.min(py, yy) - r() * 10)} ${f(x)} ${f(yy)}`;
    }
    return { top: d, shape: `${d}V${H}H-20Z` };
  }
  const back = ridge(790, 120, 90);
  const front = ridge(850, 60, 70);
  function crinoid(x, y, h, lean) {
    const tx = x + lean;
    const ty = y - h;
    let arms = '';
    // Bras qui montent et se referment en coupe, comme un lys de mer
    for (let i = 0; i < 7; i++) {
      const side = (i - 3) / 3;
      const L = 18 + r() * 8;
      const ex = tx + side * 6;
      const ey = ty - L;
      arms += `M${f(tx)} ${f(ty)}C${f(tx + side * 16)} ${f(ty - L * 0.3)} ${f(tx + side * 14)} ${f(ty - L * 0.8)} ${f(ex)} ${f(ey)}`;
    }
    const dur = 6 + r() * 4;
    return `<g class="crin" style="transform-origin:${x}px ${y}px;animation-duration:${f(dur)}s;animation-delay:${f(-r() * dur)}s"><path d="M${x} ${y}Q${f(x + lean * 0.2)} ${f(y - h * 0.6)} ${f(tx)} ${f(ty)}"/><path d="${arms}"/></g>`;
  }
  const crinoids =
    crinoid(160, 838, 120, 14) +
    crinoid(214, 846, 84, -8) +
    crinoid(980, 830, 140, -18) +
    crinoid(1040, 842, 96, 6);
  let grain = '';
  for (let i = 0; i < 160; i++)
    grain += `<circle cx="${f(r() * 1200)}" cy="${f(866 + r() * 34)}" r="${f(0.5 + r() * 0.8)}"/>`;
  const style = `.back{fill:#170305}.front{fill:#0c0203}.rim{fill:none;stroke:rgb(255 59 48/.28);stroke-width:1.2}.rim2{fill:none;stroke:rgb(255 59 48/.16);stroke-width:1}.mud{fill:#080203}.grain{fill:rgb(255 90 70/.14)}.crin path{fill:none;stroke:rgb(255 70 55/.32);stroke-width:1.3;stroke-linecap:round}.crin{animation:sway 8s ease-in-out infinite alternate}@keyframes sway{from{transform:rotate(-2deg)}to{transform:rotate(2deg)}}`;
  writeFileSync(
    `${out}/abyss.svg`,
    svg(
      style,
      `<path class="back" d="${back.shape}"/><path class="rim2" d="${back.top}"/>${crinoids}<path class="front" d="${front.shape}"/><path class="rim" d="${front.top}"/><path class="mud" d="M-20 878Q300 866 600 874T1220 870V${H}H-20Z"/><g class="grain">${grain}</g>`,
    ),
  );
}

console.log('ok');
