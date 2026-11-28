import { useEffect, useMemo, useRef, useState, type PointerEvent as RPointerEvent } from 'react';
import { Widget, Slider, Segmented, Readout, Callout, RichText, Legend, useThemeTokens } from '@/widgets/kit';
import {
  useNarrow,
  useWidth,
  useMounted,
  makeRng,
  moons,
  rings,
  sqd,
  sqDistMatrix,
  rbfFromD2,
  fitSVC,
  contourPath,
  parseColor,
  mix,
  cmix,
  cssRamp,
  pct,
  r2,
  fmtPow,
  panelTitle,
  TXT,
  CLS,
  type LPt,
  type P2,
} from './lib';

/*
  Interactivo 2 de m11-l13: γ y C en un SVM con kernel RBF.
  Pregunta: ¿cómo interactúan γ y C, y dónde están los buenos valores?
  El lector mueve γ y C (deslizadores logarítmicos), añade o borra puntos con clics y ve en vivo la frontera f(x) = 0,
  los márgenes f(x) = ±1 y los vectores soporte (libres y en la cota C). Debajo, la exactitud en un conjunto de
  validación aparte sobre una rejilla 9 × 11 de (log γ, log C), con la posición actual marcada; un clic en una celda
  lleva a esos valores. Descubre la diagonal de buenos valores (al bajar γ hay que subir C), el subajuste con γ y C
  pequeños (frontera casi lineal) y la memorización con γ grande (islas alrededor de cada punto).
  Datos: modelo explícito descrito en el pie (lunas con ruido gaussiano 0.25 o anillos, semillas fijas); la validación
  son 400 puntos nuevos del mismo modelo. El SVM se resuelve aquí con SMO (el de LIBSVM, tolerancia 1e−3).
*/

type Preset = 'lunas' | 'anillos';
type Brush = 'pos' | 'neg' | 'borrar';

const XD: [number, number] = [-3.3, 3.3];
const YD: [number, number] = [-2.3, 2.3];
const LG = [-2, -1.5, -1, -0.5, 0, 0.5, 1, 1.5, 2];
const LC = [-2, -1.5, -1, -0.5, 0, 0.5, 1, 1.5, 2, 2.5, 3];
const INIT = { lg: 1.5, lc: 2 };

function makeSet(p: Preset, n: number, seed: number): LPt[] {
  const g = makeRng(seed);
  if (p === 'lunas') return moons(n, 0.25, g);
  return rings(n, g).map((q) => ({ ...q, x: 0.8 * q.x, y: 0.8 * q.y }));
}

interface Fit {
  coef: Float64Array;
  b: number;
  sv: number[];
  bound: number[];
  g: number;
  X: P2[];
}

function fitAt(X: P2[], y: number[], D2: Float64Array, g: number, C: number): Fit {
  const K = rbfFromD2(D2, g);
  const m = fitSVC(K, y, C);
  const sv: number[] = [];
  const bound: number[] = [];
  m.alpha.forEach((a, i) => {
    if (a > 1e-9) (a >= C - 1e-9 ? bound : sv).push(i);
  });
  return { coef: m.coef, b: m.b, sv, bound, g, X };
}

function decide(f: Fit, x: P2) {
  let s = f.b;
  for (let i = 0; i < f.X.length; i++) if (f.coef[i] !== 0) s += f.coef[i] * Math.exp(-f.g * sqd(f.X[i], x));
  return s;
}

function accuracy(f: Fit, X: P2[], y: number[]) {
  let ok = 0;
  for (let i = 0; i < X.length; i++) if ((decide(f, X[i]) >= 0 ? 1 : -1) === y[i]) ok++;
  return X.length ? ok / X.length : NaN;
}

export default function RbfGammaCGrid({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [ref, w] = useWidth<HTMLDivElement>(620, 260);
  const tokens = useThemeTokens();
  const mounted = useMounted();
  const [preset, setPreset] = useState<Preset>('lunas');
  const [pts, setPts] = useState<LPt[]>(() => makeSet('lunas', 60, 11));
  const [lg, setLg] = useState(INIT.lg);
  const [lc, setLc] = useState(INIT.lc);
  const [brush, setBrush] = useState<Brush>('pos');
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);

  const val = useMemo(() => makeSet(preset, 400, preset === 'lunas' ? 12 : 22), [preset]);
  const Xv = useMemo(() => val.map((p) => [p.x, p.y] as P2), [val]);
  const yv = useMemo(() => val.map((p) => p.c as number), [val]);

  const X = useMemo(() => pts.map((p) => [p.x, p.y] as P2), [pts]);
  const y = useMemo(() => pts.map((p) => p.c as number), [pts]);
  const D2 = useMemo(() => sqDistMatrix(X), [X]);
  const twoClasses = y.some((v) => v > 0) && y.some((v) => v < 0);

  const g = 10 ** lg;
  const C = 10 ** lc;
  const fit = useMemo(() => (twoClasses ? fitAt(X, y, D2, g, C) : null), [X, y, D2, g, C, twoClasses]);
  const accTr = fit ? accuracy(fit, X, y) : NaN;
  const accVa = fit ? accuracy(fit, Xv, yv) : NaN;

  // rejilla de exactitud de validación
  const grid = useMemo(() => {
    if (!twoClasses) return null;
    const out: number[][] = [];
    for (const c of LC) {
      const row: number[] = [];
      for (const gg of LG) row.push(accuracy(fitAt(X, y, D2, 10 ** gg, 10 ** c), Xv, yv));
      out.push(row);
    }
    return out;
  }, [X, y, D2, Xv, yv, twoClasses]);
  let best = { a: -1, i: 0, j: 0 };
  if (grid) grid.forEach((row, i) => row.forEach((a, j) => (a > best.a + 1e-12 ? (best = { a, i, j }) : null)));

  // geometría del plano
  const W = Math.max(240, w);
  const H = r2(Math.min(narrow ? 290 : 360, (W * (YD[1] - YD[0])) / (XD[1] - XD[0])));
  const sx = (x: number) => r2(((x - XD[0]) / (XD[1] - XD[0])) * W);
  const sy = (v: number) => r2(((YD[1] - v) / (YD[1] - YD[0])) * H);

  // valores de f en los vértices de una rejilla (para curvas de nivel y para el fondo)
  const field = useMemo(() => {
    if (!fit) return null;
    const cols = Math.max(30, Math.round(W / 5));
    const rows = Math.max(20, Math.round(H / 5));
    const dx = (XD[1] - XD[0]) / cols;
    const dy = (YD[1] - YD[0]) / rows;
    const F = new Float64Array((cols + 1) * (rows + 1));
    for (let r = 0; r <= rows; r++) for (let c = 0; c <= cols; c++) F[r * (cols + 1) + c] = decide(fit, [XD[0] + c * dx, YD[0] + r * dy]);
    return { F, cols, rows, dx, dy };
  }, [fit, W, H]);

  useEffect(() => {
    const cv = canvasRef.current;
    if (!cv || !field) return;
    const { F, cols, rows } = field;
    cv.width = cols;
    cv.height = rows;
    const ctx = cv.getContext('2d');
    if (!ctx) return;
    const img = ctx.createImageData(cols, rows);
    const surf = parseColor(tokens.surface);
    const cp = parseColor(tokens.viz[1]);
    const cn = parseColor(tokens.viz[0]);
    for (let r = 0; r < rows; r++)
      for (let c = 0; c < cols; c++) {
        // fila r del canvas (desde arriba) corresponde a y decreciente
        const rr = rows - 1 - r;
        const W1 = cols + 1;
        const v = (F[rr * W1 + c] + F[rr * W1 + c + 1] + F[(rr + 1) * W1 + c] + F[(rr + 1) * W1 + c + 1]) / 4;
        const t = Math.abs(v) < 1 ? 0.1 + 0.12 * Math.abs(v) : 0.3;
        const col = mix(v >= 0 ? cp : cn, surf, t);
        const q = 4 * (r * cols + c);
        img.data[q] = col[0];
        img.data[q + 1] = col[1];
        img.data[q + 2] = col[2];
        img.data[q + 3] = 255;
      }
    ctx.putImageData(img, 0, 0);
  }, [field, tokens]);

  const paths = useMemo(() => {
    if (!field) return null;
    const { F, cols, rows, dx, dy } = field;
    return {
      zero: contourPath(F, cols, rows, XD[0], YD[0], dx, dy, 0, sx, sy),
      plus: contourPath(F, cols, rows, XD[0], YD[0], dx, dy, 1, sx, sy),
      minus: contourPath(F, cols, rows, XD[0], YD[0], dx, dy, -1, sx, sy),
    };
  }, [field, W, H]); // eslint-disable-line react-hooks/exhaustive-deps

  const onBg = (e: RPointerEvent<SVGRectElement>) => {
    const rc = svgRef.current!.getBoundingClientRect();
    const px = ((e.clientX - rc.left) * W) / rc.width;
    const py = ((e.clientY - rc.top) * H) / rc.height;
    const p: P2 = [XD[0] + (px / W) * (XD[1] - XD[0]), YD[1] - (py / H) * (YD[1] - YD[0])];
    if (brush === 'borrar') {
      let bi = -1;
      let bd = Infinity;
      pts.forEach((q, i) => {
        const d = (sx(q.x) - px) ** 2 + (sy(q.y) - py) ** 2;
        if (d < bd) {
          bd = d;
          bi = i;
        }
      });
      if (bi >= 0 && bd < 14 * 14) setPts(pts.filter((_, i) => i !== bi));
      return;
    }
    setPts([...pts, { x: p[0], y: p[1], c: brush === 'pos' ? 1 : -1 }]);
  };

  const loadPreset = (p: Preset) => {
    setPreset(p);
    setPts(makeSet(p, 60, p === 'lunas' ? 11 : 21));
  };
  const reset = () => {
    loadPreset('lunas');
    setLg(INIT.lg);
    setLc(INIT.lc);
    setBrush('pos');
  };

  // mapa de calor de la rejilla
  const HW = Math.max(240, Math.min(W, 520));
  const hm = { l: 46, r: 10, t: 18, b: 34 };
  const HH = narrow ? 230 : 250;
  const cw = (HW - hm.l - hm.r) / LG.length;
  const ch = (HH - hm.t - hm.b) / LC.length;
  const hx = (v: number) => r2(hm.l + ((v - LG[0]) / (LG[LG.length - 1] - LG[0])) * (HW - hm.l - hm.r - cw) + cw / 2);
  const hy = (v: number) => r2(HH - hm.b - ((v - LC[0]) / (LC[LC.length - 1] - LC[0])) * (HH - hm.t - hm.b - ch) - ch / 2);
  const accLo = 0.5;
  const cellColor = (a: number) => cssRamp([cmix('var(--seq-100)', 'var(--viz-surface)', 0.4), 'var(--seq-200)', 'var(--seq-400)', 'var(--seq-600)'], (a - accLo) / (1 - accLo));
  const darkText = (a: number) => (a - accLo) / (1 - accLo) > 0.55;

  const regime = (() => {
    if (!fit) return { tone: 'warn' as const, text: (en ? 'Points from both classes are required.' : 'Hacen falta puntos de las dos clases.') };
    const nsv = fit.sv.length + fit.bound.length;
    if (accTr > 0.985 && accVa < (grid ? best.a : 1) - 0.05 && lg > 0.6)
      return { tone: 'warn' as const, text: (en ? `Memorization: large $\\gamma$ makes each point an island. Training ${pct(accTr, 0)}, validation ${pct(accVa, 0)}, ${nsv} of ${X.length} points are support vectors.` : `Memorización: $\\gamma$ grande hace de cada punto una isla. Entrenamiento ${pct(accTr, 0)}, validación ${pct(accVa, 0)}, ${nsv} de ${X.length} puntos son vectores soporte.`) };
    if (lg <= -0.9 && accVa < (grid ? best.a : 1) - 0.03)
      return { tone: 'info' as const, text: (en ? `Underfitting: with small $\\gamma$ the kernel is nearly constant at the data scale and the boundary resembles a linear SVM with $\\tilde C = 2\\gamma C = ${(2 * g * C).toPrecision(2)}$.` : `Subajuste: con $\\gamma$ pequeño el kernel es casi constante a la escala de los datos y la frontera es casi la de un SVM lineal con $\\tilde C = 2\\gamma C = ${(2 * g * C).toPrecision(2)}$.`) };
    if (grid && accVa >= best.a - 0.015) return { tone: 'good' as const, text: (en ? `On the diagonal of good values: validation ${pct(accVa, 1)} (grid maximum ${pct(best.a, 1)}).` : `En la diagonal de buenos valores: validación ${pct(accVa, 1)} (el máximo de la rejilla es ${pct(best.a, 1)}).`) };
    return { tone: 'info' as const, text: (en ? `Validation ${pct(accVa, 1)}; grid maximum ${pct(best.a, 1)}.` : `Validación ${pct(accVa, 1)}; el máximo de la rejilla es ${pct(best.a, 1)}.`) };
  })();

  return (
    <Widget
      onReset={reset}
      hint={en ? "Move $\\gamma$ and $C$, or click a grid cell. Click to add points (or erase them) and observe which cells change." : "Mueve $\\gamma$ y $C$, o haz clic en una celda de la rejilla. Añade puntos con clics (o bórralos) y observa qué celdas cambian."}
      controls={
        <>
          <Slider label={en ? "$\\gamma$ (log scale)" : "$\\gamma$ (escala logarítmica)"} value={lg} min={-2} max={2} step={0.05} onChange={setLg} format={fmtPow} color="var(--viz-5)" />
          <Slider label={en ? "$C$ (log scale)" : "$C$ (escala logarítmica)"} value={lc} min={-2} max={3} step={0.05} onChange={setLc} format={fmtPow} color="var(--viz-7)" />
          <Segmented
            label={en ? "On click" : "Al hacer clic"}
            value={brush}
            onChange={setBrush}
            options={[
              { value: 'pos', label: en ? "Class +1" : "Clase +1" },
              { value: 'neg', label: en ? "Class −1" : "Clase −1" },
              { value: 'borrar', label: en ? "Erase" : "Borrar" },
            ]}
          />
          <Segmented
            label={en ? "Data" : "Datos"}
            value={preset}
            onChange={loadPreset}
            options={[
              { value: 'lunas', label: en ? "Moons" : "Lunas" },
              { value: 'anillos', label: en ? "Rings" : "Anillos" },
            ]}
          />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Support vectors: free and at bound $C$" : "Vectores soporte: libres y en la cota $C$"} value={fit ? `${fit.sv.length} ${en ? 'and' : 'y'} ${fit.bound.length} (${en ? 'of' : 'de'} ${X.length})` : '−'} />
          <Readout label={en ? "Training accuracy" : "Exactitud de entrenamiento"} value={fit ? pct(accTr, 1) : '−'} color="var(--ink-2)" />
          <Readout label={en ? "Validation accuracy" : "Exactitud de validación"} value={fit ? pct(accVa, 1) : '−'} color="var(--viz-5)" emphasis />
          <Readout label={en ? "Best cell $(\\gamma, C)$" : "Mejor celda $(\\gamma, C)$"} value={grid ? `(${fmtPow(LG[best.j])}, ${fmtPow(LC[best.i])})` : '−'} />
          <Readout label={en ? "Its validation accuracy" : "Su exactitud de validación"} value={grid ? pct(best.a, 1) : '−'} />
          <Callout tone={regime.tone}>
            <RichText text={regime.text} />
          </Callout>
        </>
      }
    >
      <div style={panelTitle}>
        <RichText text={en ? `Boundary $f(\\vb{x}) = 0$ and margins $f(\\vb{x}) = \\pm 1$ of the RBF-kernel SVM, $\\gamma = ${fmtPow(lg)}$, $C = ${fmtPow(lc)}$` : `Frontera $f(\\vb{x}) = 0$ y márgenes $f(\\vb{x}) = \\pm 1$ del SVM con kernel RBF, $\\gamma = ${fmtPow(lg)}$, $C = ${fmtPow(lc)}$`} />
      </div>
      <div ref={ref} style={{ position: 'relative', minWidth: 0, width: '100%', height: H, touchAction: 'none' }}>
        <canvas ref={canvasRef} aria-hidden="true" style={{ position: 'absolute', inset: 0, width: W, height: H, imageRendering: 'auto', borderRadius: 6 }} />
        <svg ref={svgRef} viewBox={`0 0 ${W} ${H}`} width={W} height={H} style={{ position: 'absolute', inset: 0, display: 'block' }} role="img" aria-label={en ? "RBF-kernel SVM decision boundary and support vectors" : "Frontera de decisión del SVM con kernel RBF y sus vectores soporte"}>
          <rect x={0} y={0} width={W} height={H} fill="transparent" onPointerDown={onBg} style={{ cursor: brush === 'borrar' ? 'not-allowed' : 'crosshair' }} />
          {mounted && paths && (
            <g pointerEvents="none">
              <path d={paths.plus} stroke="var(--ink-2)" strokeWidth={1.2} strokeDasharray="4 3" fill="none" />
              <path d={paths.minus} stroke="var(--ink-2)" strokeWidth={1.2} strokeDasharray="4 3" fill="none" />
              <path d={paths.zero} stroke="var(--ink)" strokeWidth={2} fill="none" />
            </g>
          )}
          {pts.map((p, i) => (
            <circle key={i} cx={sx(p.x)} cy={sy(p.y)} r={4.2} fill={p.c > 0 ? CLS.pos : CLS.neg} stroke="var(--viz-surface)" strokeWidth={1.3} pointerEvents="none" />
          ))}
          {mounted &&
            fit &&
            fit.sv.map((i) => <circle key={`s${i}`} cx={sx(pts[i].x)} cy={sy(pts[i].y)} r={7.5} fill="none" stroke="var(--ink)" strokeWidth={1.4} pointerEvents="none" />)}
          {mounted &&
            fit &&
            fit.bound.map((i) => (
              <circle key={`b${i}`} cx={sx(pts[i].x)} cy={sy(pts[i].y)} r={7.5} fill="none" stroke="var(--ink)" strokeWidth={1.4} strokeDasharray="2.5 2" pointerEvents="none" />
            ))}
        </svg>
      </div>
      <Legend
        items={[
          { label: en ? "class +1" : "clase +1", color: CLS.pos, kind: 'dot' },
          { label: en ? "class −1" : "clase −1", color: CLS.neg, kind: 'dot' },
          { label: '$f = 0$', color: 'var(--ink)', kind: 'line' },
          { label: '$f = \\pm 1$', color: 'var(--ink-2)', kind: 'dash' },
          { label: en ? "support vector: solid ring if free, dashed at bound $C$" : "vector soporte: anillo continuo libre, discontinuo en la cota $C$", color: 'var(--ink)', kind: 'dot' },
        ]}
      />
      <div style={{ marginTop: '0.5rem' }}>
        <div style={panelTitle}>
          <RichText text={en ? "Accuracy on 400 validation points for each $(\\gamma, C)$; the circle marks the current position" : "Exactitud en 400 puntos de validación para cada $(\\gamma, C)$; el círculo es la posición actual"} />
        </div>
        {grid && (
          <svg viewBox={`0 0 ${HW} ${HH}`} width={HW} height={HH} style={{ display: 'block', maxWidth: '100%' }} role="img" aria-label={en ? "Validation accuracy heatmap over the gamma and C grid" : "Mapa de calor de la exactitud de validación sobre la rejilla de gamma y C"}>
            {grid.map((row, i) =>
              row.map((a, j) => {
                const x0 = r2(hx(LG[j]) - cw / 2);
                const y0 = r2(hy(LC[i]) - ch / 2);
                const isBest = i === best.i && j === best.j;
                return (
                  <g
                    key={`${i}-${j}`}
                    style={{ cursor: 'pointer' }}
                    onClick={() => {
                      setLg(LG[j]);
                      setLc(LC[i]);
                    }}
                  >
                    <rect x={x0} y={y0} width={r2(cw - 1)} height={r2(ch - 1)} fill={cellColor(a)} stroke={isBest ? 'var(--ink)' : 'none'} strokeWidth={isBest ? 1.5 : 0} rx={2} />
                    {cw > 34 && (
                      <text x={r2(x0 + cw / 2)} y={r2(y0 + ch / 2 + 3.5)} textAnchor="middle" style={{ ...TXT, fontSize: 9.5, fill: darkText(a) ? 'var(--viz-surface)' : 'var(--ink)', pointerEvents: 'none' }}>
                        {Math.round(a * 100)}
                      </text>
                    )}
                  </g>
                );
              }),
            )}
            {LG.filter((_, k) => k % 2 === 0).map((v) => (
              <text key={`gx${v}`} x={hx(v)} y={HH - hm.b + 14} textAnchor="middle" style={TXT}>
                {fmtPow(v)}
              </text>
            ))}
            {LC.filter((_, k) => k % 2 === 0).map((v) => (
              <text key={`gy${v}`} x={hm.l - 6} y={r2(hy(v) + 3.5)} textAnchor="end" style={TXT}>
                {fmtPow(v)}
              </text>
            ))}
            <text x={r2((hm.l + HW - hm.r) / 2)} y={HH - 4} textAnchor="middle" style={{ ...TXT, fill: 'var(--ink-2)' }}>
              γ
            </text>
            <text x={r2(hm.l - 6)} y={11} textAnchor="end" style={{ ...TXT, fill: 'var(--ink-2)' }}>
              C
            </text>
            <circle cx={hx(lg)} cy={hy(lc)} r={7} fill="none" stroke="var(--viz-5)" strokeWidth={2.5} />
            <circle cx={hx(lg)} cy={hy(lc)} r={2.5} fill="var(--viz-5)" />
          </svg>
        )}
      </div>
    </Widget>
  );
}
