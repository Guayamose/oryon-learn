import { useEffect, useMemo, useRef, useState } from 'react';
import { Widget, Slider, Segmented, Button, Readout, Callout, RichText, Legend, LineChart, useThemeTokens } from '@/widgets/kit';
import {
  useNarrow,
  useWidth,
  useMounted,
  makeRng,
  moons,
  gram,
  rbf,
  fitSVC,
  nystromMap,
  kmeans,
  sampleIdx,
  contourPath,
  parseColor,
  mix,
  ramp,
  pct,
  num,
  r2,
  panelTitle,
  CLS,
  type P2,
} from './lib';

/*
  Interactivo 4 de m11-l13: Nyström con pocos puntos de referencia.
  Pregunta: ¿cuántos puntos de referencia hacen falta para que un modelo lineal sobre features de Nyström reproduzca
  el SVM RBF exacto, y importa cómo se eligen?
  El lector elige m (2 a 60) y la estrategia (muestreo uniforme de los datos, con sorteo cambiable, o centros de
  k-means) y ve: los puntos de referencia sobre los datos; de fondo, el residuo ‖φ(x) − Pφ(x)‖² = k(x, x) − K̃(x, x)
  (lo que la proyección sobre el espacio de los puntos de referencia no captura); la frontera del SVM exacto
  (discontinua) y la del SVM lineal sobre las features de Nyström (continua); el mapa |K − K̃| con los datos ordenados
  por clase y posición; y el error relativo de traza frente a m para las dos estrategias.
  Descubre que el residuo es grande justo donde no hay puntos de referencia, que el muestreo uniforme deja casi
  vacías las puntas poco pobladas y que k-means llega con muchos menos puntos al mismo error.
  Datos: modelo explícito (dos lunas con ruido 0.12 y el ángulo t = π u^2.2, que concentra los puntos en un extremo;
  400 de entrenamiento y 2000 de prueba con semillas fijas). γ = 2, C = 10. Todo se calcula aquí.
*/

type Mode = 'uniforme' | 'kmeans';
type Bg = 'error' | 'clases';

const G = 2;
const CC = 10;
const XD: [number, number] = [-2.8, 2.8];
const YD: [number, number] = [-1.75, 1.75];
const M_LIST = [2, 3, 4, 6, 8, 10, 12, 16, 20, 24, 30, 40, 50, 60];
const INIT = { m: 10, mode: 'uniforme' as Mode, draw: 0, bg: 'error' as Bg };

interface Nys {
  Z: P2[];
  T: Float64Array;
  r: number;
  F: Float64Array; // n × r
}

function buildNys(X: P2[], Z: P2[]): Nys {
  const m = Z.length;
  const Kmm = gram(Z, (a, b) => rbf(a, b, G));
  const { T, r } = nystromMap(Kmm, m);
  const n = X.length;
  const F = new Float64Array(n * r);
  const kz = new Float64Array(m);
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < m; k++) kz[k] = rbf(X[i], Z[k], G);
    for (let c = 0; c < r; c++) {
      let s = 0;
      for (let k = 0; k < m; k++) s += kz[k] * T[k * r + c];
      F[i * r + c] = s;
    }
  }
  return { Z, T, r, F };
}

/** Features de Nyström de un punto. */
function feat(ny: Nys, x: P2, out: Float64Array) {
  const m = ny.Z.length;
  for (let c = 0; c < ny.r; c++) out[c] = 0;
  for (let k = 0; k < m; k++) {
    const v = rbf(x, ny.Z[k], G);
    for (let c = 0; c < ny.r; c++) out[c] += v * ny.T[k * ny.r + c];
  }
}

function traceErr(ny: Nys, n: number) {
  let s = 0;
  for (let i = 0; i < n; i++) {
    let q = 0;
    for (let c = 0; c < ny.r; c++) q += ny.F[i * ny.r + c] ** 2;
    s += 1 - q;
  }
  return Math.max(0, s / n);
}

function landmarks(X: P2[], m: number, mode: Mode, draw: number): P2[] {
  if (mode === 'kmeans') return kmeans(X, m, makeRng(7));
  return sampleIdx(X.length, m, makeRng(100 + draw)).map((i) => X[i]);
}

export default function NystromLandmarks({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [ref, w] = useWidth<HTMLDivElement>(620, 260);
  const tokens = useThemeTokens();
  const mounted = useMounted();
  const [m, setM] = useState(INIT.m);
  const [mode, setMode] = useState<Mode>(INIT.mode);
  const [draw, setDraw] = useState(INIT.draw);
  const [bg, setBg] = useState<Bg>(INIT.bg);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const matRef = useRef<HTMLCanvasElement>(null);

  // datos, SVM exacto y prueba (fijos)
  const base = useMemo(() => {
    const tr = moons(400, 0.12, makeRng(5), 2.2);
    const te = moons(2000, 0.12, makeRng(6), 2.2);
    const X = tr.map((p) => [p.x, p.y] as P2);
    const y = tr.map((p) => p.c as number);
    const Xt = te.map((p) => [p.x, p.y] as P2);
    const yt = te.map((p) => p.c as number);
    const n = X.length;
    const K = gram(X, (a, b) => rbf(a, b, G));
    const ex = fitSVC(K, y, CC);
    const fEx = (x: P2) => {
      let s = ex.b;
      for (let i = 0; i < n; i++) if (ex.coef[i] !== 0) s += ex.coef[i] * rbf(X[i], x, G);
      return s;
    };
    const pEx = Xt.map((x) => (fEx(x) >= 0 ? 1 : -1));
    const accEx = pEx.filter((v, i) => v === yt[i]).length / yt.length;
    // orden para el mapa |K − K̃|: por clase y, dentro de cada clase, por la coordenada x
    const order = Array.from({ length: n }, (_, i) => i).sort((a, b) => y[a] - y[b] || X[a][0] - X[b][0]);
    let kF = 0;
    for (let i = 0; i < K.length; i++) kF += K[i] * K[i];
    return { X, y, Xt, yt, n, K, ex, fEx, pEx, accEx, order, kF: Math.sqrt(kF) };
  }, []);

  // curvas de error de traza frente a m (uniforme: media de 3 sorteos)
  const curves = useMemo(() => {
    const uni: [number, number][] = [];
    const km: [number, number][] = [];
    for (const mm of M_LIST) {
      let s = 0;
      for (let d = 0; d < 3; d++) s += traceErr(buildNys(base.X, landmarks(base.X, mm, 'uniforme', d)), base.n);
      uni.push([mm, Math.max(1e-6, s / 3)]);
      km.push([mm, Math.max(1e-6, traceErr(buildNys(base.X, landmarks(base.X, mm, 'kmeans', 0)), base.n))]);
    }
    return { uni, km };
  }, [base]);

  const ny = useMemo(() => buildNys(base.X, landmarks(base.X, m, mode, draw)), [base, m, mode, draw]);

  // SVM lineal sobre las features (equivalente a SVM con la matriz K̃ = F Fᵀ)
  const lin = useMemo(() => {
    const { n } = base;
    const r = ny.r;
    const Kt = new Float64Array(n * n);
    let err = 0;
    for (let i = 0; i < n; i++)
      for (let j = i; j < n; j++) {
        let s = 0;
        for (let c = 0; c < r; c++) s += ny.F[i * r + c] * ny.F[j * r + c];
        Kt[i * n + j] = s;
        Kt[j * n + i] = s;
        const d = base.K[i * n + j] - s;
        err += (i === j ? 1 : 2) * d * d;
      }
    const mod = fitSVC(Kt, base.y, CC);
    const wv = new Float64Array(r);
    for (let i = 0; i < n; i++) if (mod.coef[i] !== 0) for (let c = 0; c < r; c++) wv[c] += mod.coef[i] * ny.F[i * r + c];
    const buf = new Float64Array(r);
    const f = (x: P2) => {
      feat(ny, x, buf);
      let s = mod.b;
      for (let c = 0; c < r; c++) s += wv[c] * buf[c];
      return s;
    };
    let acc = 0;
    let agree = 0;
    base.Xt.forEach((x, q) => {
      const p = f(x) >= 0 ? 1 : -1;
      if (p === base.yt[q]) acc++;
      if (p === base.pEx[q]) agree++;
    });
    return { f, Kt, frob: Math.sqrt(err) / base.kF, acc: acc / base.Xt.length, agree: agree / base.Xt.length };
  }, [base, ny]);
  const tErr = traceErr(ny, base.n);

  // geometría
  const W = Math.max(240, w);
  const H = r2(Math.min(narrow ? 250 : 330, (W * (YD[1] - YD[0])) / (XD[1] - XD[0])));
  const sx = (x: number) => r2(((x - XD[0]) / (XD[1] - XD[0])) * W);
  const sy = (v: number) => r2(((YD[1] - v) / (YD[1] - YD[0])) * H);
  const cols = Math.max(30, Math.round(W / 5));
  const rows = Math.max(20, Math.round(H / 5));
  const dx = (XD[1] - XD[0]) / cols;
  const dy = (YD[1] - YD[0]) / rows;

  const exField = useMemo(() => {
    const F = new Float64Array((cols + 1) * (rows + 1));
    for (let r = 0; r <= rows; r++) for (let c = 0; c <= cols; c++) F[r * (cols + 1) + c] = base.fEx([XD[0] + c * dx, YD[0] + r * dy]);
    return F;
  }, [base, cols, rows, dx, dy]);

  const nyField = useMemo(() => {
    const F = new Float64Array((cols + 1) * (rows + 1));
    const R = new Float64Array((cols + 1) * (rows + 1));
    const buf = new Float64Array(ny.r);
    for (let r = 0; r <= rows; r++)
      for (let c = 0; c <= cols; c++) {
        const x: P2 = [XD[0] + c * dx, YD[0] + r * dy];
        F[r * (cols + 1) + c] = lin.f(x);
        feat(ny, x, buf);
        let q = 0;
        for (let k = 0; k < ny.r; k++) q += buf[k] * buf[k];
        R[r * (cols + 1) + c] = Math.max(0, 1 - q);
      }
    return { F, R };
  }, [lin, ny, cols, rows, dx, dy]);

  // fondo
  useEffect(() => {
    const cv = canvasRef.current;
    if (!cv) return;
    cv.width = cols;
    cv.height = rows;
    const ctx = cv.getContext('2d');
    if (!ctx) return;
    const img = ctx.createImageData(cols, rows);
    const surf = parseColor(tokens.surface);
    // rampa neutra (gris) para que los puntos azules y naranjas se lean encima
    const ink3 = parseColor(tokens.ink3);
    const rampCols = [surf, mix(ink3, surf, 0.22), mix(ink3, surf, 0.5)];
    const cp = parseColor(tokens.viz[1]);
    const cn = parseColor(tokens.viz[0]);
    const W1 = cols + 1;
    for (let r = 0; r < rows; r++)
      for (let c = 0; c < cols; c++) {
        const rr = rows - 1 - r;
        const avg = (A: Float64Array) => (A[rr * W1 + c] + A[rr * W1 + c + 1] + A[(rr + 1) * W1 + c] + A[(rr + 1) * W1 + c + 1]) / 4;
        const col = bg === 'error' ? ramp(rampCols, avg(nyField.R)) : mix(avg(nyField.F) >= 0 ? cp : cn, surf, 0.2);
        const q = 4 * (r * cols + c);
        img.data[q] = col[0];
        img.data[q + 1] = col[1];
        img.data[q + 2] = col[2];
        img.data[q + 3] = 255;
      }
    ctx.putImageData(img, 0, 0);
  }, [nyField, bg, tokens, cols, rows]);

  // mapa |K − K̃| (bloques de 5 × 5 puntos)
  const B = 80;
  useEffect(() => {
    const cv = matRef.current;
    if (!cv) return;
    cv.width = B;
    cv.height = B;
    const ctx = cv.getContext('2d');
    if (!ctx) return;
    const img = ctx.createImageData(B, B);
    const surf = parseColor(tokens.surface);
    const seq = tokens.seq.map(parseColor);
    const rampCols = [surf, mix(seq[0], surf, 0.6), seq[1], seq[3]];
    const { n, order, K } = base;
    const per = n / B;
    for (let a = 0; a < B; a++)
      for (let b2 = 0; b2 < B; b2++) {
        let s = 0;
        let cnt = 0;
        for (let i = Math.floor(a * per); i < Math.floor((a + 1) * per); i++)
          for (let j = Math.floor(b2 * per); j < Math.floor((b2 + 1) * per); j++) {
            const ii = order[i];
            const jj = order[j];
            s += Math.abs(K[ii * n + jj] - lin.Kt[ii * n + jj]);
            cnt++;
          }
        const col = ramp(rampCols, Math.min(1, s / Math.max(1, cnt) / 0.5));
        const q = 4 * (a * B + b2);
        img.data[q] = col[0];
        img.data[q + 1] = col[1];
        img.data[q + 2] = col[2];
        img.data[q + 3] = 255;
      }
    ctx.putImageData(img, 0, 0);
  }, [lin, base, tokens]);

  const paths = useMemo(
    () => ({
      ex: contourPath(exField, cols, rows, XD[0], YD[0], dx, dy, 0, sx, sy),
      ny: contourPath(nyField.F, cols, rows, XD[0], YD[0], dx, dy, 0, sx, sy),
    }),
    [exField, nyField, W, H], // eslint-disable-line react-hooks/exhaustive-deps
  );

  const twoCol = !narrow && W >= 560;
  const MS = twoCol ? 200 : Math.min(W, 240);

  const msg = (() => {
    if (lin.agree >= 0.995) return (en ? `With ${m} landmarks the Nyström boundary agrees with the exact boundary on ${pct(lin.agree, 1)} of test points.` : `Con ${m} puntos de referencia la frontera de Nyström coincide con la exacta en el ${pct(lin.agree, 1)} de los puntos de prueba.`);
    if (mode === 'uniforme') return (en ? `Uniform sampling: landmarks follow data density and leave sparsely populated tips uncovered (gray background). Agreement with exact: ${pct(lin.agree, 1)}.` : `Muestreo uniforme: los puntos de referencia siguen la densidad de los datos y dejan las puntas poco pobladas sin cubrir (fondo gris). Coincidencia con el exacto: ${pct(lin.agree, 1)}.`);
    return (en ? `Agreement with exact SVM: ${pct(lin.agree, 1)}. Increase $m$ until the background lightens where data exist.` : `Coincidencia con el SVM exacto: ${pct(lin.agree, 1)}. Sube $m$ hasta que el fondo se aclare donde hay datos.`);
  })();

  return (
    <Widget
      onReset={() => {
        setM(INIT.m);
        setMode(INIT.mode);
        setDraw(INIT.draw);
        setBg(INIT.bg);
      }}
      hint={en ? "Change $m$ and switch between uniform sampling and k-means. Watch the background: gray marks what landmarks do not see." : "Mueve $m$ y cambia entre muestreo uniforme y k-means. Fíjate en el fondo: el gris es lo que los puntos de referencia no ven."}
      controls={
        <>
          <Slider label={en ? "Landmarks $m$" : "Puntos de referencia $m$"} value={m} min={2} max={60} step={1} onChange={setM} />
          <Segmented
            label={en ? "Selection method" : "Cómo se eligen"}
            value={mode}
            onChange={setMode}
            options={[
              { value: 'uniforme', label: en ? "Uniform" : "Uniforme" },
              { value: 'kmeans', label: 'k-means' },
            ]}
          />
          <Button onClick={() => setDraw(draw + 1)} disabled={mode !== 'uniforme'}>
            {en ? 'Another uniform draw' : 'Otro sorteo uniforme'}
          </Button>
          <Segmented
            label={en ? "Background" : "Fondo"}
            value={bg}
            onChange={setBg}
            options={[
              { value: 'error', label: en ? "Residual" : "Residuo" },
              { value: 'clases', label: en ? "Classes (Nyström)" : "Clases (Nyström)" },
            ]}
          />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Relative trace error $\\tr(\\mat{K} - \\tilde{\\mat{K}})/\\tr \\mat{K}$" : "Error relativo de traza $\\tr(\\mat{K} - \\tilde{\\mat{K}})/\\tr \\mat{K}$"} value={pct(tErr, 1)} emphasis />
          <Readout label={en ? "Relative Frobenius error" : "Error relativo de Frobenius"} value={pct(lin.frob, 1)} />
          <Readout label={en ? "Test accuracy: exact and Nyström" : "Exactitud de prueba: exacto y Nyström"} value={`${pct(base.accEx, 1)} ${en ? 'and' : 'y'} ${pct(lin.acc, 1)}`} />
          <Readout label={en ? "Agreement with exact SVM" : "Coincidencia con el SVM exacto"} value={pct(lin.agree, 1)} color="var(--viz-5)" />
          <Readout label={en ? "Exact support vectors; rank of $\\mat{K}_{mm}$" : "Vectores soporte del exacto; rango de $\\mat{K}_{mm}$"} value={`${base.ex.nSV}; ${ny.r}`} />
          <Callout tone={lin.agree >= 0.995 ? 'good' : 'info'}>
            <RichText text={msg} />
          </Callout>
        </>
      }
    >
      <div ref={ref} style={{ minWidth: 0, width: '100%' }}>
        <div style={panelTitle}>
          <RichText text={bg === 'error' ? (en ? 'Background: residual $k(\\vb{x}, \\vb{x}) - \\tilde K(\\vb{x}, \\vb{x})$, from 0 (background color) to 1 (gray)' : 'Fondo: residuo $k(\\vb{x}, \\vb{x}) - \\tilde K(\\vb{x}, \\vb{x})$, de 0 (color del fondo) a 1 (gris)') : (en ? 'Background: class predicted by the Nyström model' : 'Fondo: clase que predice el modelo de Nyström')} />
        </div>
        <div style={{ position: 'relative', width: '100%', height: H }}>
          <canvas ref={canvasRef} aria-hidden="true" style={{ position: 'absolute', inset: 0, width: W, height: H, borderRadius: 6 }} />
          <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} style={{ position: 'absolute', inset: 0, display: 'block' }} role="img" aria-label={en ? "Data, landmarks and exact and Nyström SVM boundaries" : "Datos, puntos de referencia y fronteras del SVM exacto y del de Nyström"}>
            {base.X.map((p, i) => (
              <circle key={i} cx={sx(p[0])} cy={sy(p[1])} r={2.4} fill={base.y[i] > 0 ? CLS.pos : CLS.neg} opacity={0.85} />
            ))}
            {mounted && <path d={paths.ex} stroke="var(--ink)" strokeWidth={1.6} strokeDasharray="5 3.5" fill="none" />}
            {mounted && <path d={paths.ny} stroke="var(--viz-5)" strokeWidth={2.4} fill="none" />}
            {ny.Z.map((z, k) => {
              const cx = sx(z[0]);
              const cy = sy(z[1]);
              const s = 6;
              return <path key={k} d={`M${cx} ${r2(cy - s)}L${r2(cx + s)} ${cy}L${cx} ${r2(cy + s)}L${r2(cx - s)} ${cy}Z`} fill="var(--viz-surface)" stroke="var(--ink)" strokeWidth={1.6} />;
            })}
          </svg>
        </div>
        <Legend
          items={[
            { label: en ? "class +1" : "clase +1", color: CLS.pos, kind: 'dot' },
            { label: en ? "class −1" : "clase −1", color: CLS.neg, kind: 'dot' },
            { label: en ? "landmark (diamond)" : "punto de referencia (rombo)", color: 'var(--ink)', kind: 'dot' },
            { label: en ? "exact SVM boundary" : "frontera del SVM exacto", color: 'var(--ink)', kind: 'dash' },
            { label: en ? "Nyström + linear SVM boundary" : "frontera de Nyström + SVM lineal", color: 'var(--viz-5)', kind: 'line' },
          ]}
        />
        <div style={{ display: 'grid', gridTemplateColumns: twoCol ? `${MS}px minmax(0, 1fr)` : 'minmax(0, 1fr)', gap: '0.5rem 1.25rem', marginTop: '0.5rem', alignItems: 'start' }}>
          <div style={{ minWidth: 0 }}>
            <div style={panelTitle}>
              <RichText text={en ? "$|\\mat{K} - \\tilde{\\mat{K}}|$, data ordered by class and $x_1$ (0 to 0.5 or more)" : "$|\\mat{K} - \\tilde{\\mat{K}}|$, datos ordenados por clase y por $x_1$ (0 a 0.5 o más)"} />
            </div>
            <canvas ref={matRef} aria-label={en ? "Heatmap of approximate Gram matrix error" : "Mapa de calor del error de la matriz de Gram aproximada"} role="img" style={{ width: MS, height: MS, imageRendering: 'pixelated', borderRadius: 4, display: 'block' }} />
          </div>
          <div style={{ minWidth: 0 }}>
            <div style={panelTitle}>
              <RichText text={en ? "Relative trace error versus $m$ (log scale); uniform: mean of 3 draws" : "Error relativo de traza frente a $m$ (escala logarítmica); uniforme: media de 3 sorteos"} />
            </div>
            <LineChart
              height={narrow ? 170 : 200}
              marker={m}
              endDots={false}
              x={{ label: 'm', domain: [2, 60] }}
              y={{ label: 'error', log: true, format: (v) => `${num(100 * v, v < 0.01 ? 1 : 0)} %` }}
              series={[
                { name: en ? 'uniform' : 'uniforme', points: curves.uni, color: 'var(--viz-1)' },
                { name: 'k-means', points: curves.km, color: 'var(--viz-5)' },
              ]}
            />
          </div>
        </div>
      </div>
    </Widget>
  );
}
