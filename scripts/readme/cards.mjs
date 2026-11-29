// Plantillas HTML de las imágenes del README. Cada función devuelve { html, width, wave? } para un idioma y un tema.
import { baseCss, esc } from './theme.mjs';
import { collectStats, fmt, floor100, loadModules, loadStages } from './data.mjs';

const COPY = {
  en: {
    tag: 'Open curriculum',
    langs: 'Español / English',
    title: 'From mathematics to building your own GPT.',
    titleLines: ['From mathematics to', 'building your own GPT.'],
    lede: 'Mathematics, artificial intelligence and quantitative finance in one open learning path, with interactive figures and code you run in your browser.',
    method: [
      ['Visual intuition', 'Explore interactive demonstrations before seeing the formula.'],
      ['Rigor', 'Definitions, theorems and proofs, without shortcuts.'],
      ['Real code', 'Python in the browser and your local GPU for real training.'],
      ['Practice', 'Exercises with immediate feedback and complete projects.'],
    ],
    stats: (s) => [
      [fmt(s.lessons, 'en'), 'lessons, in Spanish and English'],
      [fmt(floor100(s.figures), 'en') + '+', 'interactive figures'],
      [fmt(floor100(s.exercises), 'en') + '+', 'exercises with instant feedback'],
      [fmt(floor100(s.cells), 'en') + '+', 'Python cells you can run'],
      [fmt(floor100(s.papers), 'en') + '+', 'arXiv papers cited'],
      [fmt(floor100(s.hours), 'en') + '+', 'estimated hours of study'],
    ],
    statsEyebrow: 'By the numbers',
    pathEyebrow: 'Learning path',
    pathTitle: (s, n) => `${s.subjects} subjects and ${s.projects} capstone projects, in ${n} stages`,
    pathLede: 'Each stage builds on the ones before it. Every subject lists its prerequisites, so you can also jump straight to what you need.',
    lessons: (n) => `${n} lessons`,
    projectsEyebrow: 'Capstone projects',
    buildEyebrow: 'What you will build',
    buildTitle: 'By the end, you can do these on your own',
    archEyebrow: 'Under the hood',
    archTitle: 'A static site that runs everything in your browser',
    browser: 'Your browser',
    lab: 'Optional local lab',
    tiles: (s) => [
      ['Lessons', 'Astro + MDX prerendered as static pages, with KaTeX math and margin notes.'],
      ['Interactive figures', `${fmt(floor100(s.figures), 'en')}+ React islands that hydrate when they scroll into view.`],
      ['Python in the browser', 'Pyodide (CPython on WebAssembly) in a Web Worker. Packages load on demand from your imports.'],
      ['Your progress', 'Saved in your browser and exportable as a file. No account, no tracking.'],
    ],
    labSteps: (s) => [
      ['npm run lab', 'Starts a Jupyter server on 127.0.0.1 with a private token.'],
      ['PyTorch + CUDA', `Runs the ${fmt(s.localCells, 'en')} cells marked as local on your own GPU.`],
      ['Same page', 'Lessons connect to it and show the output inline.'],
    ],
    wire: 'WebSocket · token',
    social: 'lessons · interactive · open source',
  },
  es: {
    tag: 'Temario abierto',
    langs: 'Español / English',
    title: 'De las matemáticas a construir tu propio GPT.',
    titleLines: ['De las matemáticas a', 'construir tu propio GPT.'],
    lede: 'Matemáticas, inteligencia artificial y finanzas cuantitativas en un solo itinerario abierto, con interactivos y código que ejecutas en el navegador.',
    method: [
      ['Intuición visual', 'Interactivos que manipulas antes de ver la fórmula.'],
      ['Rigor', 'Definiciones, teoremas y demostraciones, sin atajos.'],
      ['Código real', 'Python en el navegador y tu GPU local para entrenar de verdad.'],
      ['Práctica', 'Ejercicios que se corrigen al momento y proyectos completos.'],
    ],
    stats: (s) => [
      [fmt(s.lessons, 'es'), 'lecciones, en español e inglés'],
      [fmt(floor100(s.figures), 'es') + '+', 'figuras interactivas'],
      [fmt(floor100(s.exercises), 'es') + '+', 'ejercicios corregidos al momento'],
      [fmt(floor100(s.cells), 'es') + '+', 'celdas de Python ejecutables'],
      [fmt(floor100(s.papers), 'es') + '+', 'papers de arXiv citados'],
      [fmt(floor100(s.hours), 'es') + '+', 'horas de estudio estimadas'],
    ],
    statsEyebrow: 'En cifras',
    pathEyebrow: 'Itinerario',
    pathTitle: (s, n) => `${s.subjects} temas y ${s.projects} proyectos finales, en ${n} etapas`,
    pathLede: 'Cada etapa se apoya en las anteriores. Cada tema declara sus requisitos, así que también puedes ir directo a lo que necesitas.',
    lessons: (n) => `${n} lecciones`,
    projectsEyebrow: 'Proyectos finales',
    buildEyebrow: 'Lo que construirás',
    buildTitle: 'Al terminar, podrás hacer sin ayuda',
    archEyebrow: 'Por dentro',
    archTitle: 'Una web estática que lo ejecuta todo en tu navegador',
    browser: 'Tu navegador',
    lab: 'Laboratorio local opcional',
    tiles: (s) => [
      ['Lecciones', 'Astro + MDX prerenderizados como páginas estáticas, con KaTeX y notas al margen.'],
      ['Figuras interactivas', `${fmt(floor100(s.figures), 'es')}+ islas de React que se hidratan al aparecer en pantalla.`],
      ['Python en el navegador', 'Pyodide (CPython en WebAssembly) en un Web Worker. Los paquetes se cargan según tus imports.'],
      ['Tu progreso', 'Se guarda en tu navegador y se exporta a un fichero. Sin cuenta y sin rastreo.'],
    ],
    labSteps: (s) => [
      ['npm run lab', 'Arranca un servidor Jupyter en 127.0.0.1 con un token privado.'],
      ['PyTorch + CUDA', `Ejecuta en tu GPU las ${fmt(s.localCells, 'es')} celdas marcadas como locales.`],
      ['La misma página', 'Las lecciones se conectan a él y muestran el resultado en línea.'],
    ],
    wire: 'WebSocket · token',
    social: 'lecciones · interactivas · open source',
  },
};

const OUTCOMES = [
  { en: 'Train your own GPT and post-train it with LoRA, DPO or GRPO.', es: 'Entrenar tu propio GPT y post-entrenarlo con LoRA, DPO o GRPO.', projects: ['p06', 'p08'] },
  { en: 'Program AlphaZero and robots that learn through reinforcement and imitation.', es: 'Programar AlphaZero y robots que aprenden por refuerzo e imitación.', projects: ['p12', 'p09', 'p13'] },
  { en: 'Build agents with tools and RAG on local models.', es: 'Construir agentes con herramientas y RAG sobre modelos locales.', projects: ['p05', 'p10'] },
  { en: 'Create a diffusion model and look inside a transformer.', es: 'Crear un modelo de difusión y abrir un transformer por dentro.', projects: ['p07', 'p11'] },
  { en: 'Design and validate quantitative strategies without fooling yourself.', es: 'Diseñar y validar estrategias cuantitativas sin engañarte.', projects: ['p01', 'p03'] },
  { en: 'Measure causal effects and rigorously replicate a paper.', es: 'Medir efectos causales y replicar un paper con rigor.', projects: ['p02', 'p14'] },
];

const doc = (t, css, body) => `<!doctype html><html><head><meta charset="utf-8"><style>${baseCss(t)}${css}</style></head><body>${body}</body></html>`;

/** Cabecera: firma, titular y la onda de partículas de Oryon Flow. */
export function hero(locale, t, theme) {
  const c = COPY[locale];
  const s = collectStats();
  const css = `
#frame { width: 1280px; height: 640px; }
.wave { left: 380px; top: -20px; right: -40px; bottom: 60px; -webkit-mask-image: linear-gradient(90deg, transparent 0%, #000 34%); mask-image: linear-gradient(90deg, transparent 0%, #000 34%); }
.top { position: absolute; left: 64px; right: 64px; top: 52px; display: flex; align-items: center; justify-content: space-between; }
.top img { height: 30px; }
.pill { display: inline-flex; gap: 10px; align-items: center; padding: 8px 14px; border: 1px solid var(--line-strong); border-radius: 999px; background: color-mix(in srgb, var(--bg) 70%, transparent); backdrop-filter: blur(6px); }
.pill .dot { width: 7px; height: 7px; border-radius: 50%; background: var(--brand); box-shadow: 0 0 0 4px color-mix(in srgb, var(--brand) 22%, transparent); }
.copy { position: absolute; left: 64px; top: 152px; width: 900px; }
.copy h1.display { font-size: 76px; margin: 20px 0 26px; }
.copy p.lede { font-size: 20px; line-height: 1.5; color: var(--ink-2); margin: 0; width: 610px; }
.method { position: absolute; left: 0; right: 0; bottom: 0; display: grid; grid-template-columns: repeat(4, 1fr); border-top: 1px solid var(--line); background: color-mix(in srgb, var(--bg) 82%, transparent); backdrop-filter: blur(4px); }
.method div { padding: 20px 28px 22px 64px; border-right: 1px solid var(--line); }
.method div + div { padding-left: 28px; }
.method div:last-child { border-right: 0; }
.method b { display: block; font-family: 'Inter Tight'; font-weight: 550; font-size: 16px; letter-spacing: -0.01em; margin: 6px 0 4px; }
.method span { font-size: 13.5px; line-height: 1.45; color: var(--ink-3); }
`;
  const body = `<div id="frame">
  <div class="wave" data-wave></div>
  <div class="top"><img src="${t.logo}" alt=""><span class="pill eyebrow"><span class="dot"></span>${fmt(s.lessons, locale)} ${locale === 'en' ? 'lessons' : 'lecciones'} · ES / EN</span></div>
  <div class="copy">
    <p class="eyebrow blue">${esc(c.tag)} · v1.0</p>
    <h1 class="display">${c.titleLines.map(esc).join('<br>')}</h1>
    <p class="lede">${esc(c.lede)}</p>
  </div>
  <div class="method">${c.method.map(([h, p], i) => `<div><span class="eyebrow">${String(i + 1).padStart(2, '0')}</span><b>${esc(h)}</b><span>${esc(p)}</span></div>`).join('')}</div>
</div>`;
  return { html: doc(t, css, body), wave: { seed: 11, time: 9.2, waveY: -0.01, density: 250, theme } };
}

/** Franja de cifras reales del temario. */
export function stats(locale, t) {
  const c = COPY[locale];
  const s = collectStats();
  const css = `
#frame { width: 1280px; padding: 30px 0 34px; border-top: 1px solid var(--line); border-bottom: 1px solid var(--line); }
.head { padding: 0 48px 22px; }
.grid { display: grid; grid-template-columns: repeat(6, 1fr); }
.cell { padding: 4px 22px 2px 48px; border-left: 1px solid var(--line); }
.cell + .cell { padding-left: 22px; }
.cell:first-child { border-left: 0; }
.num { font-family: 'Inter Tight'; font-weight: 450; font-size: 46px; letter-spacing: -0.045em; line-height: 1; }
.num.blue { color: var(--brand); }
.lab { margin-top: 10px; font-size: 14px; line-height: 1.4; color: var(--ink-2); }
`;
  const body = `<div id="frame"><p class="eyebrow head">${esc(c.statsEyebrow)}</p><div class="grid">${c
    .stats(s)
    .map(([n, l], i) => `<div class="cell"><div class="num${i === 0 ? ' blue' : ''}">${esc(n)}</div><div class="lab">${esc(l)}</div></div>`)
    .join('')}</div></div>`;
  return { html: doc(t, css, body) };
}

/** Itinerario: etapas con sus temas y los proyectos finales. */
export function curriculum(locale, t) {
  const c = COPY[locale];
  const s = collectStats();
  const mods = new Map(loadModules().map((m) => [m.id, m]));
  const stages = loadStages();
  const study = stages.filter((st) => st.modules.length);
  const final = stages.find((st) => !st.modules.length);
  const name = (m) => (locale === 'en' ? m.titleEn : m.title);
  const projects = [...mods.values()].filter((m) => m.id.startsWith('p'));
  const css = `
#frame { width: 1280px; padding: 56px 48px 52px; }
.intro { display: grid; grid-template-columns: 1fr 470px; gap: 48px; align-items: end; padding-bottom: 34px; }
.intro h2.title { font-size: 44px; margin-top: 14px; }
.intro p { margin: 0; font-size: 16px; line-height: 1.55; color: var(--ink-2); }
.row { display: grid; grid-template-columns: 330px 1fr; gap: 36px; padding: 24px 0; border-top: 1px solid var(--line); }
.row h3 { font-family: 'Inter Tight'; font-weight: 520; font-size: 22px; letter-spacing: -0.02em; margin: 8px 0 8px; line-height: 1.15; }
.row p { margin: 0; font-size: 13.5px; line-height: 1.5; color: var(--ink-3); }
.chips { display: flex; flex-wrap: wrap; gap: 8px; align-content: flex-start; }
.chip { display: inline-flex; align-items: baseline; gap: 10px; padding: 9px 13px; border: 1px solid var(--line-strong); border-radius: 10px; background: var(--surface); font-size: 14.5px; font-weight: 500; letter-spacing: -0.005em; }
.chip .n { font-family: 'JetBrains Mono'; font-size: 11.5px; color: var(--muted); font-weight: 500; }
.row.final { margin-top: 6px; border-top: 1px solid var(--line-strong); }
.row.final .chip { background: var(--brand-soft); border-color: color-mix(in srgb, var(--brand) 35%, transparent); }
.row.final .chip .n { color: var(--accent); }
`;
  const chip = (m) => `<span class="chip">${esc(name(m))}<span class="n">${m.lessons.length}</span></span>`;
  const rows = study
    .map(
      (st, i) => `<div class="row"><div><span class="eyebrow blue">${String(i + 1).padStart(2, '0')}</span><h3>${esc(locale === 'en' ? st.titleEn : st.title)}</h3><p>${esc(locale === 'en' ? st.taglineEn : st.tagline)}</p></div><div class="chips">${st.modules
        .map((id) => mods.get(id))
        .filter(Boolean)
        .map(chip)
        .join('')}</div></div>`,
    )
    .join('');
  const finalRow = `<div class="row final"><div><span class="eyebrow blue">${String(study.length + 1).padStart(2, '0')} · ${esc(c.projectsEyebrow)}</span><h3>${esc(locale === 'en' ? final.titleEn : final.title)}</h3><p>${esc(locale === 'en' ? final.taglineEn : final.tagline)}</p></div><div class="chips">${projects.map(chip).join('')}</div></div>`;
  const body = `<div id="frame"><div class="intro"><div><p class="eyebrow">${esc(c.pathEyebrow)}</p><h2 class="title">${esc(c.pathTitle(s, study.length))}</h2></div><p>${esc(c.pathLede)}</p></div>${rows}${finalRow}</div>`;
  return { html: doc(t, css, body) };
}

/** Lo que el lector sabrá construir, con los proyectos donde lo hace. */
export function outcomes(locale, t) {
  const c = COPY[locale];
  const mods = new Map(loadModules().map((m) => [m.id, m]));
  const css = `
#frame { width: 1280px; padding: 52px 48px 48px; }
h2.title { font-size: 40px; margin: 14px 0 32px; }
.grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 16px; }
.card { position: relative; padding: 24px 24px 22px; border: 1px solid var(--line-strong); border-radius: 16px; background: var(--surface); min-height: 210px; display: flex; flex-direction: column; overflow: hidden; }
.card::before { content: ''; position: absolute; left: 0; top: 0; right: 0; height: 3px; background: linear-gradient(90deg, var(--brand), var(--brand-light)); opacity: .9; }
.card .k { font-family: 'JetBrains Mono'; font-size: 12px; color: var(--accent); letter-spacing: .12em; }
.card h3 { font-family: 'Inter Tight'; font-weight: 500; font-size: 21px; line-height: 1.25; letter-spacing: -0.02em; margin: 12px 0 18px; }
.card ul { list-style: none; margin: auto 0 0; padding: 14px 0 0; border-top: 1px solid var(--line); display: grid; gap: 7px; }
.card li { font-size: 13.5px; color: var(--ink-2); display: flex; gap: 9px; align-items: baseline; }
.card li::before { content: ''; flex: none; width: 6px; height: 6px; border-radius: 2px; background: var(--brand); transform: translateY(-1px); }
`;
  const body = `<div id="frame"><p class="eyebrow">${esc(c.buildEyebrow)}</p><h2 class="title">${esc(c.buildTitle)}</h2><div class="grid">${OUTCOMES.map(
    (o, i) => `<div class="card"><span class="k">${String(i + 1).padStart(2, '0')}</span><h3>${esc(o[locale])}</h3><ul>${o.projects
      .map((id) => mods.get(id))
      .map((m) => `<li>${esc(locale === 'en' ? m.titleEn : m.title)}</li>`)
      .join('')}</ul></div>`,
  ).join('')}</div></div>`;
  return { html: doc(t, css, body) };
}

/** Arquitectura: lo que corre en el navegador y el laboratorio local opcional. */
export function architecture(locale, t) {
  const c = COPY[locale];
  const s = collectStats();
  const css = `
#frame { width: 1280px; padding: 52px 48px 52px; }
h2.title { font-size: 40px; margin: 14px 0 32px; }
.wrap { display: grid; grid-template-columns: 1fr 200px 350px; align-items: stretch; }
.box { border: 1px solid var(--line-strong); border-radius: 18px; padding: 22px; background: var(--surface-2); }
.box > .eyebrow { margin-bottom: 16px; display: flex; align-items: center; gap: 10px; }
.dots { display: inline-flex; gap: 6px; }
.dots i { width: 10px; height: 10px; border-radius: 50%; background: var(--line-strong); display: block; }
.tiles { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
.tile { background: var(--surface); border: 1px solid var(--line); border-radius: 12px; padding: 16px 18px 17px; }
.tile b { display: block; font-family: 'Inter Tight'; font-weight: 550; font-size: 17px; letter-spacing: -0.01em; margin-bottom: 6px; }
.tile span { font-size: 13.5px; line-height: 1.5; color: var(--ink-2); }
.wire { position: relative; display: flex; align-items: center; justify-content: center; }
.wire::before { content: ''; position: absolute; left: 0; right: 0; top: 50%; border-top: 2px dashed color-mix(in srgb, var(--brand) 65%, transparent); }
.wire::after { content: ''; position: absolute; right: 2px; top: calc(50% - 4px); width: 7px; height: 7px; border-top: 2px solid var(--brand); border-right: 2px solid var(--brand); transform: rotate(45deg); }
.wire span { position: relative; padding: 6px 10px; border-radius: 999px; background: var(--bg); border: 1px solid color-mix(in srgb, var(--brand) 45%, transparent); font-family: 'JetBrains Mono'; font-size: 10.5px; color: var(--accent); white-space: nowrap; }
.lab { border-style: dashed; background: transparent; }
.step { display: grid; grid-template-columns: 26px 1fr; gap: 12px; padding: 12px 0; border-top: 1px solid var(--line); }
.step:first-of-type { border-top: 0; padding-top: 0; }
.step .n { font-family: 'JetBrains Mono'; font-size: 12px; color: var(--accent); padding-top: 2px; }
.step b { display: block; font-family: 'JetBrains Mono'; font-weight: 600; font-size: 14px; margin-bottom: 4px; }
.step span { font-size: 13.5px; line-height: 1.5; color: var(--ink-2); }
`;
  const body = `<div id="frame"><p class="eyebrow">${esc(c.archEyebrow)}</p><h2 class="title">${esc(c.archTitle)}</h2>
<div class="wrap">
  <div class="box"><p class="eyebrow"><span class="dots"><i></i><i></i><i></i></span>${esc(c.browser)}</p><div class="tiles">${c
    .tiles(s)
    .map(([h, p]) => `<div class="tile"><b>${esc(h)}</b><span>${esc(p)}</span></div>`)
    .join('')}</div></div>
  <div class="wire"><span>${esc(c.wire)}</span></div>
  <div class="box lab"><p class="eyebrow">${esc(c.lab)}</p>${c
    .labSteps(s)
    .map(([h, p], i) => `<div class="step"><span class="n">${String(i + 1).padStart(2, '0')}</span><div><b>${esc(h)}</b><span>${esc(p)}</span></div></div>`)
    .join('')}</div>
</div></div>`;
  return { html: doc(t, css, body) };
}

/** Una captura real de la web en un marco de navegador, recortada a 4:3 por el lado que interesa. */
export function framed(locale, t, { img, url, position = 'top' }) {
  const css = `
#frame { width: 1040px; padding: 28px 30px 40px; background: transparent; }
.win { border-radius: 14px; border: 1px solid var(--line-strong); background: var(--surface); box-shadow: var(--shadow); overflow: hidden; }
.bar { height: 38px; display: flex; align-items: center; gap: 8px; padding: 0 16px; border-bottom: 1px solid var(--line); background: var(--surface-2); }
.bar i { width: 11px; height: 11px; border-radius: 50%; background: var(--line-strong); display: block; }
.bar .url { margin-left: 16px; flex: 1; height: 22px; border-radius: 6px; background: var(--surface-3); font-family: 'JetBrains Mono'; font-size: 11.5px; color: var(--muted); display: flex; align-items: center; padding: 0 12px; overflow: hidden; white-space: nowrap; }
.win img { display: block; width: 100%; aspect-ratio: 4 / 3; object-fit: cover; object-position: ${position}; background: var(--bg); }
`;
  const body = `<div id="frame"><div class="win"><div class="bar"><i></i><i></i><i></i><span class="url">${esc(url)}</span></div><img src="${img}"></div></div>`;
  return { html: doc(t, css, body) };
}

/** Escaparate: capturas reales de la web en marcos de navegador. */
export function showcase(locale, t, shots) {
  const labels = {
    en: ['Read', 'Lessons with margin notes, KaTeX and figures inside the text', 'Manipulate', 'Interactive figures you drag, sweep and reset', 'Run', 'Python cells executed in your browser with Pyodide', 'Practice', 'Guided proofs and exercises with feedback per option', 'Navigate', 'The concept map: every prerequisite, one click away'],
    es: ['Lee', 'Lecciones con notas al margen, KaTeX y figuras dentro del texto', 'Manipula', 'Interactivos que arrastras, recorres y restableces', 'Ejecuta', 'Celdas de Python que se ejecutan en tu navegador con Pyodide', 'Practica', 'Demostraciones guiadas y ejercicios con nota por opción', 'Navega', 'El mapa de conceptos: cada requisito a un clic'],
  }[locale];
  const css = `
#frame { width: 1280px; padding: 48px; }
.bento { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 22px; align-items: start; }
.shot { display: flex; flex-direction: column; gap: 12px; min-width: 0; }
.win { border-radius: 14px; border: 1px solid var(--line-strong); background: var(--surface); box-shadow: var(--shadow); overflow: hidden; }
.bar { height: 34px; display: flex; align-items: center; gap: 7px; padding: 0 14px; border-bottom: 1px solid var(--line); background: var(--surface-2); }
.bar i { width: 10px; height: 10px; border-radius: 50%; background: var(--line-strong); display: block; }
.bar .url { margin-left: 14px; flex: 1; height: 20px; border-radius: 6px; background: var(--surface-3); font-family: 'JetBrains Mono'; font-size: 10.5px; color: var(--muted); display: flex; align-items: center; padding: 0 10px; overflow: hidden; white-space: nowrap; }
.win img { display: block; width: 100%; }
.cap { display: flex; gap: 12px; align-items: baseline; padding: 0 4px; }
.cap b { font-family: 'Inter Tight'; font-weight: 550; font-size: 17px; letter-spacing: -0.01em; }
.cap span { font-size: 13.5px; color: var(--ink-3); }
.a { grid-row: span 2; }
.wide { grid-column: span 2; }
`;
  const card = (cls, img, url, h, p) => `<div class="shot ${cls}"><div class="win"><div class="bar"><i></i><i></i><i></i><span class="url">${esc(url)}</span></div><img src="${img}"></div><div class="cap"><b>${esc(h)}</b><span>${esc(p)}</span></div></div>`;
  const body = `<div id="frame"><div class="bento">
${card('a', shots.lesson, shots.lessonUrl, labels[0], labels[1])}
${card('', shots.code, shots.codeUrl, labels[4], labels[5])}
${card('', shots.exercise, shots.exerciseUrl, labels[6], labels[7])}
${card('wide', shots.map, shots.mapUrl, labels[8], labels[9])}
</div></div>`;
  return { html: doc(t, css, body) };
}

/** Imagen para compartir el repositorio (1280×640, la que muestra GitHub en redes). */
export function social(locale, t, theme) {
  const c = COPY[locale];
  const s = collectStats();
  const css = `
#frame { width: 1280px; height: 640px; }
.wave { left: 300px; top: 40px; right: -60px; bottom: -40px; -webkit-mask-image: linear-gradient(90deg, transparent 0%, #000 40%); mask-image: linear-gradient(90deg, transparent 0%, #000 40%); }
.logo { position: absolute; left: 80px; top: 76px; height: 36px; }
.copy { position: absolute; left: 80px; top: 214px; width: 1000px; }
h1.display { font-size: 84px; line-height: 1.02; }
.foot { position: absolute; left: 80px; right: 80px; bottom: 70px; display: flex; justify-content: space-between; align-items: center; }
.foot .big { font-family: 'Inter Tight'; font-size: 22px; font-weight: 450; color: var(--ink-2); letter-spacing: -0.01em; }
.foot .big b { color: var(--ink); font-weight: 550; }
`;
  const body = `<div id="frame"><div class="wave" data-wave></div><img class="logo" src="${t.logo}" alt="">
<div class="copy"><h1 class="display">${c.titleLines.map(esc).join('<br>')}</h1></div>
<div class="foot"><span class="big"><b>${fmt(s.lessons, locale)}</b> ${esc(c.social)}</span><span class="eyebrow">ES / EN</span></div></div>`;
  return { html: doc(t, css, body), wave: { seed: 11, time: 9.2, waveY: 0.0, density: 270, particleScale: 1.05, theme } };
}
