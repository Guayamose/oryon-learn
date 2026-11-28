import { useEffect, useMemo, useRef, useState } from 'react';
import { Widget, Segmented, Slider, Readout, Callout, RichText, Legend, useThemeTokens } from '@/widgets/kit';
import { useWidth, useNarrow, pct, r2, makeRng, sampleModel, growCART, leafAt, majority, ETA, parseColor, mix, panelTitle, SvgText, type TNode } from './lib';
import { Partition } from './ui';

/*
  Interactivo 6 de m11-l14: árboles inestables.
  Pregunta: ¿cuánto cambia un árbol si los datos cambian un poco?
  Sobre 120 puntos fijos del modelo diagonal (clase 1 con probabilidad 0.9 si x₁ + x₂ > 1 y 0.1 si no) se ajustan
  B árboles CART, cada uno sobre un remuestreo bootstrap o sobre los datos sin un 5 % de los puntos. A un lado, los
  seis primeros árboles con su corte raíz; al otro, las fronteras de todos superpuestas con transparencia sobre el
  voto medio.
  Descubre: la raíz salta de x₁ a x₂ entre remuestreos (por simetría, las dos variables son igual de informativas),
  cada árbol dibuja una escalera distinta y el voto es mucho más suave y se acerca a la diagonal: es el bagging.
  Las lecturas dan el error verdadero exacto (η conocido, rejilla 80 × 80) de cada árbol y del voto.
  Datos: modelo explícito «diag» de lib.ts con semilla fija; perturbaciones con rng(1000 + b).
  Fronteras: cada corte de un árbol se muestrea en 120 puntos y se dibuja donde las clases predichas a los dos
  lados difieren.
*/

type Mode = 'boot' | 'drop';
const NP = 120;
const G = 80;
const ROOT_COL = 'var(--viz-5)';

function perturb(n: number, mode: Mode, b: number): number[] {
  const g = makeRng(1000 + b);
  if (mode === 'boot') return Array.from({ length: n }, () => Math.floor(g.uniform() * n));
  const idx = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(g.uniform() * (i + 1));
    [idx[i], idx[j]] = [idx[j], idx[i]];
  }
  return idx.slice(0, n - Math.round(0.05 * n)).sort((a, c) => a - c);
}

/** Tramos de frontera de un árbol: partes de sus cortes con clases distintas a cada lado. */
function boundary(t: TNode[]): [number, number, number, number][] {
  const segs: [number, number, number, number][] = [];
  const S = 120;
  const eps = 1e-7;
  for (const nd of t) {
    if (nd.f === -1) continue;
    const [x0, x1, y0, y1] = nd.box;
    const lo = nd.f === 0 ? y0 : x0;
    const hi = nd.f === 0 ? y1 : x1;
    let start = -1;
    for (let s = 0; s <= S; s++) {
      // tramo s: [lo + (hi − lo)s/S, lo + (hi − lo)(s + 1)/S], evaluado en su punto medio
      const u = lo + ((hi - lo) * (s + 0.5)) / S;
      const [ax, ay, bx, by] = nd.f === 0 ? [nd.t - eps, u, nd.t + eps, u] : [u, nd.t - eps, u, nd.t + eps];
      const diff = s < S && majority(t[leafAt(t, ax, ay)]) !== majority(t[leafAt(t, bx, by)]);
      const pos = lo + ((hi - lo) * s) / S;
      if (diff && start < 0) start = pos;
      if (!diff && start >= 0) {
        segs.push(nd.f === 0 ? [nd.t, start, nd.t, pos] : [start, nd.t, pos, nd.t]);
        start = -1;
      }
    }
  }
  return segs;
}

export default function TreeInstability({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [ref, w] = useWidth<HTMLDivElement>(640, 260);
  const tokens = useThemeTokens();
  const [B, setB] = useState(12);
  const [depth, setDepth] = useState(4);
  const [mode, setMode] = useState<Mode>('boot');
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const pts = useMemo(() => sampleModel('diag', NP, 31), []);
  const eta = ETA.diag;

  const fits = useMemo(() => {
    const trees: TNode[][] = [];
    for (let b = 0; b < B; b++) trees.push(growCART(pts, perturb(NP, mode, b), { maxDepth: depth >= 9 ? 99 : depth }));
    const votes = new Float32Array(G * G);
    const risks = trees.map(() => 0);
    let riskBag = 0;
    let disagree = 0;
    for (let r = 0; r < G; r++)
      for (let c = 0; c < G; c++) {
        const x = (c + 0.5) / G;
        const y = 1 - (r + 0.5) / G;
        const e = eta(x, y);
        let v = 0;
        trees.forEach((t, i) => {
          const cl = majority(t[leafAt(t, x, y)]);
          v += cl;
          risks[i] += cl ? 1 - e : e;
        });
        votes[r * G + c] = v;
        const f = v / B;
        riskBag += f > 0.5 ? 1 - e : e;
        if (B > 1) disagree += (2 * f * (1 - f) * B) / (B - 1);
      }
    return {
      trees,
      votes,
      segs: trees.map(boundary),
      risks: risks.map((s) => s / (G * G)),
      riskBag: riskBag / (G * G),
      disagree: disagree / (G * G),
      roots: trees.map((t) => t[0].f),
      leaves: trees.map((t) => t.filter((n) => n.f === -1).length),
    };
  }, [pts, B, depth, mode, eta]);

  const W = Math.max(240, w);
  const side = W >= 640;
  const P = r2(side ? Math.min(380, W * 0.56) : Math.min(W, 380));
  const thumbCols = side ? 3 : narrow ? 3 : 6;
  const thumbArea = side ? W - P - 16 : W;
  const thumb = r2(Math.min(side ? 112 : 96, (thumbArea - (thumbCols - 1) * 8) / thumbCols));

  useEffect(() => {
    const cv = canvasRef.current;
    if (!cv) return;
    cv.width = G;
    cv.height = G;
    const g = cv.getContext('2d');
    if (!g) return;
    const img = g.createImageData(G, G);
    const surf = parseColor(tokens.surface);
    const c0 = parseColor(tokens.viz[0]);
    const c1 = parseColor(tokens.viz[1]);
    for (let q = 0; q < G * G; q++) {
      const v = fits.votes[q] / B;
      const col = mix(v >= 0.5 ? c1 : c0, surf, 0.06 + 0.4 * Math.abs(2 * v - 1));
      img.data[4 * q] = col[0];
      img.data[4 * q + 1] = col[1];
      img.data[4 * q + 2] = col[2];
      img.data[4 * q + 3] = 255;
    }
    g.putImageData(img, 0, 0);
  }, [fits, B, tokens]);

  const n1 = fits.roots.filter((f) => f === 0).length;
  const n2 = fits.roots.filter((f) => f === 1).length;
  const meanRisk = fits.risks.reduce((a, b) => a + b, 0) / B;
  const minL = Math.min(...fits.leaves);
  const maxL = Math.max(...fits.leaves);
  const segOpacity = r2(Math.min(0.9, Math.max(0.12, 2.2 / B)));

  const reset = () => {
    setB(12);
    setDepth(4);
    setMode('boot');
  };

  const msg =
    B === 1
      ? (en ? 'With one tree there is nothing to compare: increase $B$.' : 'Con un solo árbol no hay nada que comparar: sube $B$.')
      : (en ? `The root splits on $x_1$ in ${n1} trees and $x_2$ in ${n2}. Mean true error of one tree: ${pct(meanRisk, 1)}; of the ${B}-tree vote: ${pct(fits.riskBag, 1)} (Bayes: 10%).` : `La raíz corta por $x_1$ en ${n1} árboles y por $x_2$ en ${n2}. Error verdadero medio de un árbol: ${pct(meanRisk, 1)}; del voto de los ${B}: ${pct(fits.riskBag, 1)} (Bayes: 10 %).`);

  const thumbs = (
    <div style={{ minWidth: 0 }}>
      <div style={panelTitle}>{en ? 'First trees (root split in color)' : 'Los primeros árboles (en color, el corte raíz)'}</div>
      <div style={{ display: 'grid', gridTemplateColumns: `repeat(${thumbCols}, minmax(0, ${thumb}px))`, gap: 8 }}>
        {fits.trees.slice(0, 6).map((t, i) => (
          <div key={i} style={{ minWidth: 0 }}>
            <svg viewBox={`0 0 ${thumb} ${thumb}`} width={thumb} height={thumb} role="img" aria-label={`${en ? 'Tree' : 'Árbol'} ${i + 1}`} style={{ display: 'block', maxWidth: '100%', border: '1px solid var(--viz-grid)', borderRadius: 4 }}>
              <Partition nodes={t} pts={[]} W={thumb} H={thumb} />
              {t[0].f === 0 ? (
                <line x1={r2(t[0].t * thumb)} x2={r2(t[0].t * thumb)} y1={0} y2={thumb} stroke={ROOT_COL} strokeWidth={3} />
              ) : t[0].f === 1 ? (
                <line y1={r2((1 - t[0].t) * thumb)} y2={r2((1 - t[0].t) * thumb)} x1={0} x2={thumb} stroke={ROOT_COL} strokeWidth={3} />
              ) : null}
            </svg>
            <div style={{ font: '500 0.72rem var(--font-sans)', color: 'var(--ink-2)', textAlign: 'center', marginTop: 2 }}>
              {t[0].f === -1 ? 'sin cortes' : `${t[0].f === 0 ? 'x₁' : 'x₂'} ≤ ${t[0].t.toFixed(2)}`}
            </div>
          </div>
        ))}
      </div>
    </div>
  );

  return (
    <Widget
      layout="bottom"
      onReset={reset}
      hint={en ? "Increase the number of trees and depth. Switch to “Remove 5%” to see how little it takes to change the structure." : "Sube el número de árboles y la profundidad. Cambia a «Quitar un 5 %» para ver que basta muy poco para cambiar la estructura."}
      controls={
        <>
          <Slider label={en ? "Trees $B$" : "Árboles $B$"} value={B} min={1} max={50} step={1} onChange={setB} />
          <Slider label={en ? "Maximum depth" : "Profundidad máxima"} value={depth} min={1} max={9} step={1} onChange={setDepth} format={(v) => (v >= 9 ? (en ? 'unlimited' : 'sin límite') : String(v))} />
          <Segmented
            label={en ? "Perturbation" : "Perturbación"}
            value={mode}
            onChange={setMode}
            options={[
              { value: 'boot', label: 'Bootstrap' },
              { value: 'drop', label: en ? "Remove 5%" : "Quitar un 5 %" },
            ]}
          />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Root on $x_1$ / on $x_2$" : "Raíz en $x_1$ / en $x_2$"} value={`${n1} / ${n2}`} emphasis />
          <Readout label={en ? "Leaves per tree" : "Hojas por árbol"} value={minL === maxL ? String(minL) : `${en ? 'from' : 'de'} ${minL} ${en ? 'to' : 'a'} ${maxL}`} />
          <Readout label={en ? "Mean true error of one tree" : "Error verdadero medio de un árbol"} value={pct(meanRisk, 1)} color="var(--ink-2)" />
          <Readout label={en ? "True error of the vote" : "Error verdadero del voto"} value={pct(fits.riskBag, 1)} color="var(--viz-5)" />
          <Readout label={en ? "Mean disagreement between two trees" : "Desacuerdo medio entre dos árboles"} value={B > 1 ? pct(fits.disagree, 1) : '−'} />
          <Callout tone="info">
            <RichText text={msg} />
          </Callout>
        </>
      }
    >
      <div ref={ref} style={{ display: 'grid', gridTemplateColumns: side ? `${P}px minmax(0, 1fr)` : 'minmax(0, 1fr)', gap: 16, alignItems: 'start', minWidth: 0 }}>
        {!side && thumbs}
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? `Boundaries of ${B} trees overlaid on the mean vote; dashed: Bayes boundary $x_1 + x_2 = 1$` : `Fronteras de los ${B} árboles superpuestas sobre el voto medio; discontinua: la frontera de Bayes $x_1 + x_2 = 1$`} />
          </div>
          <div style={{ position: 'relative', width: P, height: P, maxWidth: '100%' }}>
            <canvas ref={canvasRef} aria-hidden="true" style={{ position: 'absolute', inset: 0, width: P, height: P, imageRendering: 'pixelated', borderRadius: 6 }} />
            <svg viewBox={`0 0 ${P} ${P}`} width={P} height={P} style={{ position: 'absolute', inset: 0 }} role="img" aria-label={en ? "Overlaid tree boundaries" : "Fronteras superpuestas de los árboles"}>
              {fits.segs.flatMap((ss, b) =>
                ss.map((s, j) => (
                  <line key={`${b}-${j}`} x1={r2(s[0] * P)} y1={r2((1 - s[1]) * P)} x2={r2(s[2] * P)} y2={r2((1 - s[3]) * P)} stroke="var(--ink)" strokeWidth={1.6} strokeOpacity={segOpacity} strokeLinecap="square" />
                )),
              )}
              <line x1={0} y1={0} x2={P} y2={P} stroke="var(--ink)" strokeWidth={1.6} strokeDasharray="6 4" />
              {pts.map((p, i) => (
                <circle key={i} cx={r2(p.x * P)} cy={r2((1 - p.y) * P)} r={2.4} fill={p.c ? 'var(--viz-2)' : 'var(--viz-1)'} stroke="var(--viz-surface)" strokeWidth={0.8} opacity={0.8} />
              ))}
              <SvgText x={6} y={14} size={10.5}>
                {`${B} árbol${B === 1 ? '' : 'es'}, profundidad ${depth >= 9 ? 'sin límite' : depth}`}
              </SvgText>
            </svg>
          </div>
          <Legend
            items={[
              { label: en ? "class 0 (mean vote)" : "clase 0 (voto medio)", color: 'var(--viz-1)', kind: 'area' },
              { label: en ? "class 1 (mean vote)" : "clase 1 (voto medio)", color: 'var(--viz-2)', kind: 'area' },
              { label: en ? "each tree boundary" : "frontera de cada árbol", color: 'var(--ink)', kind: 'line' },
              { label: en ? "root split" : "corte raíz", color: ROOT_COL, kind: 'line' },
            ]}
          />
        </div>
        {side && (
          <div style={{ minWidth: 0 }}>
            {thumbs}
            <div style={{ font: '400 0.78rem var(--font-sans)', color: 'var(--ink-2)', marginTop: 10, lineHeight: 1.45 }}>
              El desacuerdo es la fracción del cuadrado en la que dos árboles distintos predicen clases distintas, promediada sobre todos los pares. El color de fondo es la fracción de árboles que votan cada clase.
            </div>
          </div>
        )}
      </div>
    </Widget>
  );
}
