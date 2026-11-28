import { useEffect, useMemo, useRef, useState } from 'react';
import { Widget, Segmented, Readout, Callout, RichText, Legend, Button, Player, useStepper, useThemeTokens } from '@/widgets/kit';
import {
  useWidth,
  useNarrow,
  pct,
  r2,
  makeRng,
  sample2D,
  boundary2D,
  eta2D,
  FLIP,
  bootstrap,
  growCTree,
  ctreeP1,
  parseColor,
  mix,
  panelTitle,
  SvgText,
  Frame,
  logScaleOf,
  scaleOf,
  pathOf,
  type CTree,
} from './lib';

/*
  Interactivo 1 de m11-l15: promediar fronteras.
  Pregunta: ¿qué gana el voto de muchos árboles profundos frente a uno solo, y dónde se queda?
  Datos: modelo explícito de lib.ts (x ~ U[0, 1]², clase 1 por encima de x₂ = 0.5 + 0.22 sin(2πx₁), etiquetas
  invertidas con probabilidad 0.1, así que el error de Bayes es exactamente 10 %), 200 puntos de entrenamiento.
  Se ajustan 100 árboles CART sin podar (Gini, hojas puras) con tres reglas: bagging (bootstrap, las dos
  variables candidatas), Random Forest (bootstrap, una variable al azar por nodo) y Extra Trees (sin bootstrap,
  un corte uniforme por variable candidata, la mejor de las dos). El error es el verdadero, exacto con η conocido
  sobre una rejilla de 96 × 96 celdas (equivale a un test infinito), no una estimación con datos.
  El reproductor añade los árboles uno a uno: frontera nueva en color, las anteriores tenues, voto de fondo.
*/

type Mode = 'bag' | 'rf' | 'et';
const N = 200;
const BMAX = 100;
const G = 96;
const MODES: { value: Mode; label: string }[] = [
  { value: 'bag', label: 'Bagging' },
  { value: 'rf', label: 'Random Forest' },
  { value: 'et', label: 'Extra Trees' },
];
const MODE_COLOR: Record<Mode, string> = { bag: 'var(--viz-5)', rf: 'var(--viz-3)', et: 'var(--viz-7)' };

interface Fit {
  cls: Uint8Array[]; // clase de cada árbol en cada celda de la rejilla
  risk: number[]; // error verdadero del árbol b
  ens: number[]; // error verdadero del voto de los B primeros, B = 1..BMAX
  distinct: number[]; // filas distintas del remuestreo de cada árbol
}

function fitMode(mode: Mode, seed: number): Fit {
  const data = sample2D(N, seed);
  const g = makeRng(7919 * seed + (mode === 'bag' ? 1 : mode === 'rf' ? 2 : 3));
  const cls: Uint8Array[] = [];
  const risk: number[] = [];
  const distinct: number[] = [];
  const votes = new Uint16Array(G * G);
  const ens: number[] = [];
  const etaGrid = new Float64Array(G * G);
  const pt = [0, 0];
  for (let q = 0; q < G * G; q++) {
    const c = q % G;
    const r = Math.floor(q / G);
    etaGrid[q] = eta2D((c + 0.5) / G, 1 - (r + 0.5) / G);
  }
  const all = Array.from({ length: N }, (_, i) => i);
  for (let b = 0; b < BMAX; b++) {
    const rows = mode === 'et' ? all : Array.from(bootstrap(N, g));
    distinct.push(new Set(rows).size);
    const T: CTree = growCTree(data.X, data.y, rows, { m: mode === 'rf' ? 1 : 2, minLeaf: 1, random: mode === 'et' }, g);
    const a = new Uint8Array(G * G);
    let rk = 0;
    for (let q = 0; q < G * G; q++) {
      pt[0] = ((q % G) + 0.5) / G;
      pt[1] = 1 - (Math.floor(q / G) + 0.5) / G;
      a[q] = ctreeP1(T, pt) > 0.5 ? 1 : 0;
      rk += a[q] ? 1 - etaGrid[q] : etaGrid[q];
      votes[q] += a[q];
    }
    cls.push(a);
    risk.push(rk / (G * G));
    // voto de los b + 1 primeros; empate (solo con b + 1 par) a la clase 0, como argmax de scikit-learn
    let re = 0;
    for (let q = 0; q < G * G; q++) re += 2 * votes[q] > b + 1 ? 1 - etaGrid[q] : etaGrid[q];
    ens.push(re / (G * G));
  }
  return { cls, risk, ens, distinct };
}

export default function BaggingBoundary({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [ref, w] = useWidth<HTMLDivElement>(620, 260);
  const tokens = useThemeTokens();
  const [mode, setMode] = useState<Mode>('bag');
  const [seed, setSeed] = useState(1);
  const stepper = useStepper(BMAX, { interval: 420 });
  const B = stepper.step + 1;
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const data = useMemo(() => sample2D(N, seed), [seed]);
  const fits = useMemo(() => ({ bag: fitMode('bag', seed), rf: fitMode('rf', seed), et: fitMode('et', seed) }), [seed]);
  const fit = fits[mode];

  const W = Math.max(240, w);
  const P = r2(Math.min(W, narrow ? 340 : 380));

  useEffect(() => {
    const cv = canvasRef.current;
    if (!cv) return;
    cv.width = G;
    cv.height = G;
    const ctx = cv.getContext('2d');
    if (!ctx) return;
    const img = ctx.createImageData(G, G);
    const surf = parseColor(tokens.surface);
    const c0 = parseColor(tokens.viz[0]);
    const c1 = parseColor(tokens.viz[1]);
    const ink = parseColor(tokens.ink);
    const acc = parseColor(tokens.accent);
    const votes = new Uint16Array(G * G);
    const edges = new Uint16Array(G * G);
    for (let b = 0; b < B; b++) {
      const a = fit.cls[b];
      for (let q = 0; q < G * G; q++) {
        votes[q] += a[q];
        const c = q % G;
        if ((c + 1 < G && a[q + 1] !== a[q]) || (q + G < G * G && a[q + G] !== a[q])) edges[q] += 1;
      }
    }
    const last = fit.cls[B - 1];
    for (let q = 0; q < G * G; q++) {
      const v = votes[q] / B;
      let col = mix(2 * v > 1 ? c1 : c0, surf, 0.1 + 0.45 * Math.abs(2 * v - 1));
      const e = edges[q] / B;
      if (e > 0) col = mix(ink, col, Math.min(0.55, 0.12 + 0.6 * e));
      const c = q % G;
      if (B > 1 && ((c + 1 < G && last[q + 1] !== last[q]) || (q + G < G * G && last[q + G] !== last[q]))) col = mix(acc, col, 0.85);
      img.data[4 * q] = col[0];
      img.data[4 * q + 1] = col[1];
      img.data[4 * q + 2] = col[2];
      img.data[4 * q + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
  }, [fit, B, tokens]);

  // frontera de Bayes y frontera del voto (contorno de la clase mayoritaria en la rejilla)
  const bayesPath = useMemo(() => {
    const pts: [number, number][] = [];
    for (let i = 0; i <= 120; i++) {
      const x = i / 120;
      pts.push([x * P, (1 - boundary2D(x)) * P]);
    }
    return pathOf(pts);
  }, [P]);

  const meanTree = fit.risk.slice(0, B).reduce((a, b) => a + b, 0) / B;
  const ensB = fit.ens[B - 1];
  const distinctLast = fit.distinct[B - 1];

  // panel inferior: error verdadero frente a B
  const side = !narrow && W >= 720;
  const CW = side ? r2(W - P - 20) : W;
  const H2 = side ? P + 46 : narrow ? 200 : 220;
  const mg = { l: 44, r: 12, t: 10, b: 34 };
  const sx = logScaleOf(1, BMAX, mg.l, CW - mg.r);
  const allRisk = (['bag', 'rf', 'et'] as Mode[]).flatMap((k) => [...fits[k].ens, ...fits[k].risk]);
  const yHi = Math.max(0.3, Math.ceil(Math.max(...allRisk) * 20) / 20);
  const sy = scaleOf(0.05, yHi, H2 - mg.b, mg.t);
  const yTicks = [];
  for (let v = 0.05; v <= yHi + 1e-9; v += 0.05) yTicks.push({ v: Number(v.toFixed(2)), label: `${Math.round(v * 100)} %` });
  const xTicks = [1, 2, 5, 10, 20, 50, 100].map((v) => ({ v, label: String(v) }));
  const curve = (arr: number[]) => pathOf(arr.map((v, k) => [sx(k + 1), sy(v)]));
  const meanAll = (k: Mode) => fits[k].risk.reduce((a, b) => a + b, 0) / BMAX;

  const reset = () => {
    setMode('bag');
    setSeed(1);
    stepper.reset();
  };

  const gain = meanTree - ensB;
  const msg =
    B === 1
      ? (en ? 'One unpruned tree memorizes noise and its boundary is a staircase full of islands. Press play.' : 'Un solo árbol sin podar: memoriza el ruido y su frontera es una escalera llena de islas. Pulsa reproducir.')
      : B < 15
        ? (en ? `With ${B} trees the vote already corrects islands drawn in different places: ${pct(ensB, 1)} versus ${pct(meanTree, 1)} average per tree.` : `Con ${B} árboles el voto ya corrige islas que cada árbol dibuja en sitios distintos: ${pct(ensB, 1)} frente a ${pct(meanTree, 1)} de media por árbol.`)
        : (en ? `The vote of ${B} trees reduces error from ${pct(meanTree, 1)} (mean per tree) to ${pct(ensB, 1)} and barely changes with more trees. The floor is not Bayes error (${pct(FLIP, 0)}): shared bias and correlated errors cannot be averaged away.` : `El voto de ${B} árboles baja el error de ${pct(meanTree, 1)} (media por árbol) a ${pct(ensB, 1)}, y ya casi no cambia al añadir más. El suelo no es el error de Bayes (${pct(FLIP, 0)}): lo que los árboles tienen en común (su sesgo y la parte correlacionada de sus errores) no se promedia.`);

  return (
    <Widget
      layout="bottom"
      onReset={reset}
      hint={en ? "Play to add trees one by one; the latest is highlighted. Compare the three methods and try other training data." : "Reproduce para añadir árboles uno a uno; el último en color de acento. Compara los tres métodos y prueba con otros datos de entrenamiento."}
      controls={
        <>
          <Segmented label={en ? "Method" : "Método"} value={mode} onChange={setMode} options={MODES} />
          <div style={{ minWidth: 0, flex: '1 1 260px' }}>
            <Player stepper={stepper} label={(s) => `B = ${s + 1}`} />
          </div>
          <Button onClick={() => setSeed((s) => s + 1)}>{en ? 'Other data' : 'Otros datos'}</Button>
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Trees $B$" : "Árboles $B$"} value={String(B)} />
          <Readout label={en ? "True error of the vote" : "Error verdadero del voto"} value={pct(ensB, 1)} color={MODE_COLOR[mode]} emphasis />
          <Readout label={en ? "Mean true error of one tree" : "Error verdadero medio de un árbol"} value={pct(meanTree, 1)} color="var(--ink-2)" />
          <Readout label={en ? "Voting gain" : "Ganancia del voto"} value={`${(gain * 100).toFixed(1).replace('-', '−')} ${en ? 'points' : 'puntos'}`} />
          <Readout label={en ? "Distinct rows in the last resample" : "Filas distintas en el último remuestreo"} value={mode === 'et' ? `${N} ${en ? 'of' : 'de'} ${N} (${en ? 'no bootstrap' : 'sin bootstrap'})` : `${distinctLast} ${en ? 'of' : 'de'} ${N} (${pct(distinctLast / N, 1)})`} />
          <Callout tone={B >= 15 ? 'good' : 'info'}>
            <RichText text={msg} />
          </Callout>
        </>
      }
    >
      <div ref={ref} style={{ minWidth: 0 }}>
        <div style={{ display: 'grid', gridTemplateColumns: side ? `${P}px minmax(0, 1fr)` : 'minmax(0, 1fr)', gap: 20, alignItems: 'start' }}>
        <div style={{ minWidth: 0 }}>
        <div style={panelTitle}>
          <RichText text={B === 1 ? (en ? 'One tree (background) and its boundary; dashed: Bayes boundary' : 'Un solo árbol (fondo) y su frontera; discontinua: la frontera de Bayes') : (en ? `Vote of the first ${B} trees (background), each boundary (faint) and the latest (highlighted); dashed: Bayes boundary` : `Voto de los ${B} primeros árboles (fondo), fronteras de cada árbol (tenues) y la del último (acento); discontinua: la frontera de Bayes`)} />
        </div>
        <div style={{ position: 'relative', width: P, height: P, maxWidth: '100%' }}>
          <canvas ref={canvasRef} aria-hidden="true" style={{ position: 'absolute', inset: 0, width: P, height: P, imageRendering: 'pixelated', borderRadius: 6 }} />
          <svg viewBox={`0 0 ${P} ${P}`} width={P} height={P} style={{ position: 'absolute', inset: 0 }} role="img" aria-label={en ? "Tree and vote boundaries on the unit square" : "Fronteras de los árboles y del voto sobre el cuadrado unidad"}>
            <path d={bayesPath} fill="none" stroke="var(--ink)" strokeWidth={1.8} strokeDasharray="6 4" />
            {data.y &&
              Array.from(data.y).map((c, i) => (
                <circle key={i} cx={r2(data.X[0][i] * P)} cy={r2((1 - data.X[1][i]) * P)} r={2.3} fill={c ? 'var(--viz-2)' : 'var(--viz-1)'} stroke="var(--viz-surface)" strokeWidth={0.8} opacity={0.8} />
              ))}
            <SvgText x={6} y={14} size={10.5}>
              {`${MODES.find((o) => o.value === mode)!.label}, B = ${B}`}
            </SvgText>
          </svg>
        </div>
        <Legend
          items={[
            { label: en ? "class 0" : "clase 0", color: 'var(--viz-1)', kind: 'area' },
            { label: en ? "class 1" : "clase 1", color: 'var(--viz-2)', kind: 'area' },
            { label: en ? "last tree" : "último árbol", color: 'var(--accent)', kind: 'line' },
            { label: en ? "Bayes boundary" : "frontera de Bayes", color: 'var(--ink)', kind: 'dash' },
          ]}
        />
        </div>
        <div style={{ minWidth: 0 }}>
        <div style={{ ...panelTitle, marginTop: side ? 0 : '0.6rem' }}>{en ? "True error versus number of trees (log axis)" : "Error verdadero frente al número de árboles (eje logarítmico)"}</div>
        <Frame width={CW} height={H2} m={mg} sx={sx} sy={sy} xTicks={xTicks} yTicks={yTicks} xLabel={en ? "B (trees)" : "B (árboles)"} ariaLabel={en ? "True vote error versus number of trees for all three methods" : "Error verdadero del voto frente al número de árboles para los tres métodos"}>
          <line x1={mg.l} x2={CW - mg.r} y1={sy(FLIP)} y2={sy(FLIP)} stroke="var(--ink-3)" strokeWidth={1.2} strokeDasharray="2 3" />
          <line x1={mg.l} x2={CW - mg.r} y1={sy(meanAll(mode))} y2={sy(meanAll(mode))} stroke="var(--ink-2)" strokeWidth={1.4} strokeDasharray="6 4" />
          {(['bag', 'rf', 'et'] as Mode[])
            .filter((k) => k !== mode)
            .map((k) => (
              <path key={k} d={curve(fits[k].ens)} fill="none" stroke={MODE_COLOR[k]} strokeWidth={1.4} opacity={0.4} />
            ))}
          <path d={curve(fit.ens)} fill="none" stroke={MODE_COLOR[mode]} strokeWidth={1.6} strokeDasharray="3 3" opacity={0.55} />
          <path d={curve(fit.ens.slice(0, B))} fill="none" stroke={MODE_COLOR[mode]} strokeWidth={2.4} />
          <circle cx={sx(B)} cy={sy(ensB)} r={4.5} fill="var(--viz-surface)" stroke={MODE_COLOR[mode]} strokeWidth={2} />
          <SvgText x={CW - mg.r - 4} y={sy(FLIP) - 4} anchor="end" size={10} weight={500}>
            Bayes 10 %
          </SvgText>
          <SvgText x={CW - mg.r - 4} y={sy(meanAll(mode)) - 4} anchor="end" size={10} weight={500}>
            un árbol (media de los 100)
          </SvgText>
        </Frame>
        <Legend
          items={[
            { label: 'bagging', color: MODE_COLOR.bag, kind: 'line' },
            { label: 'Random Forest (m = 1)', color: MODE_COLOR.rf, kind: 'line' },
            { label: 'Extra Trees', color: MODE_COLOR.et, kind: 'line' },
          ]}
        />
        </div>
        </div>
      </div>
    </Widget>
  );
}
