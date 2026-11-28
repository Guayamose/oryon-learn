import type { Locale } from '@/lib/i18n';
import { useMemo, useState } from 'react';
import { Widget, Plot, Draggable, InfiniteLine, PointMark, Segmented, Readout, Callout, RichText, Legend, type Vec2 } from '@/widgets/kit';
import { num, rng } from './lib';

/*
  Interactivo 5 de m12-l11: un atípico gira la primera componente.
  Modelo explícito: 40 puntos x_i = t_i a + e_i b con a = (cos 30°, sin 30°), b = (−sin 30°, cos 30°), t_i ~ N(0, 1.6²)
  y e_i ~ N(0, 0.3²), más un punto atípico que arrastras. PCA clásica: primer autovector de la covarianza de los 41
  puntos (centrados en la media). PCA robusta: se centra con la mediana por coordenadas y se resuelve con ADMM
    - por filas (outlier pursuit): min ||L||_* + lambda sum_i ||C_i||_2 con L + C = M y lambda = 0.43, o
    - por entradas (PCP): min ||L||_* + lambda ||S||_1 con L + S = M y lambda = 1/sqrt(41);
  la dirección robusta es el primer vector singular derecho de L. Distancia crítica: la menor distancia al centro, en la
  dirección actual del atípico, a la que la PC1 clásica forma 45° con el eje verdadero (bisección).
*/

const N = 40;
const TH = (30 * Math.PI) / 180;
const A: Vec2 = [Math.cos(TH), Math.sin(TH)];
const BV: Vec2 = [-Math.sin(TH), Math.cos(TH)];
const INLIERS: Vec2[] = (() => {
  const r = rng(31);
  return Array.from({ length: N }, () => {
    const t = 1.6 * r.normal();
    const e = 0.3 * r.normal();
    return [t * A[0] + e * BV[0], t * A[1] + e * BV[1]] as Vec2;
  });
})();
const INIT: Vec2 = [-6, 5];
type Mode = 'filas' | 'entradas';

/** Primer autovector de la matriz simétrica 2×2 [[a, b], [b, c]] y sus dos autovalores. */
function eigSym2(a: number, b: number, c: number): { l1: number; l2: number; v: Vec2 } {
  const m = (a + c) / 2;
  const r = Math.hypot((a - c) / 2, b);
  const l1 = m + r;
  const p: Vec2 = [b, l1 - a];
  const q: Vec2 = [l1 - c, b];
  const v = Math.hypot(...p) > Math.hypot(...q) ? p : q;
  const nv = Math.hypot(...v) || 1;
  return { l1, l2: m - r, v: Math.hypot(...v) < 1e-14 ? [1, 0] : [v[0] / nv, v[1] / nv] };
}

function classicPC1(pts: Vec2[]): { dir: Vec2; center: Vec2 } {
  const n = pts.length;
  const c: Vec2 = [pts.reduce((s, p) => s + p[0], 0) / n, pts.reduce((s, p) => s + p[1], 0) / n];
  let sxx = 0;
  let sxy = 0;
  let syy = 0;
  for (const p of pts) {
    const x = p[0] - c[0];
    const y = p[1] - c[1];
    sxx += x * x;
    sxy += x * y;
    syy += y * y;
  }
  return { dir: eigSym2(sxx / n, sxy / n, syy / n).v, center: c };
}

const angleDeg = (u: Vec2, v: Vec2) => (Math.acos(Math.min(1, Math.abs(u[0] * v[0] + u[1] * v[1]))) * 180) / Math.PI;

function median(xs: number[]): number {
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

/** ADMM para L + C = M (M de n×2) con norma nuclear más penalización por filas (l2) o por entradas (l1). */
function robust(pts: Vec2[], mode: Mode) {
  const n = pts.length;
  const c: Vec2 = [median(pts.map((p) => p[0])), median(pts.map((p) => p[1]))];
  const M = pts.map((p) => [p[0] - c[0], p[1] - c[1]]);
  const lam = mode === 'filas' ? 0.43 : 1 / Math.sqrt(n);
  let l1 = 0;
  for (const r of M) l1 += Math.abs(r[0]) + Math.abs(r[1]);
  const mu = (n * 2) / (4 * l1);
  let C = M.map(() => [0, 0]);
  let Y = M.map(() => [0, 0]);
  let L = M.map(() => [0, 0]);
  const nM = Math.sqrt(M.reduce((s, r) => s + r[0] * r[0] + r[1] * r[1], 0));
  for (let it = 0; it < 2000; it++) {
    // L = SVT_{1/mu}(M - C + Y/mu) = Q P con P = sum_j max(s_j - t, 0)/s_j v_j v_j^T
    const Q = M.map((r, i) => [r[0] - C[i][0] + Y[i][0] / mu, r[1] - C[i][1] + Y[i][1] / mu]);
    let a = 0;
    let b = 0;
    let d = 0;
    for (const r of Q) {
      a += r[0] * r[0];
      b += r[0] * r[1];
      d += r[1] * r[1];
    }
    const e = eigSym2(a, b, d);
    const v1 = e.v;
    const v2: Vec2 = [-v1[1], v1[0]];
    const t = 1 / mu;
    const s1 = Math.sqrt(Math.max(0, e.l1));
    const s2 = Math.sqrt(Math.max(0, e.l2));
    const c1 = s1 > t ? (s1 - t) / s1 : 0;
    const c2 = s2 > t ? (s2 - t) / s2 : 0;
    const P = [
      [c1 * v1[0] * v1[0] + c2 * v2[0] * v2[0], c1 * v1[0] * v1[1] + c2 * v2[0] * v2[1]],
      [c1 * v1[1] * v1[0] + c2 * v2[1] * v2[0], c1 * v1[1] * v1[1] + c2 * v2[1] * v2[1]],
    ];
    L = Q.map((r) => [r[0] * P[0][0] + r[1] * P[1][0], r[0] * P[0][1] + r[1] * P[1][1]]);
    const T = M.map((r, i) => [r[0] - L[i][0] + Y[i][0] / mu, r[1] - L[i][1] + Y[i][1] / mu]);
    const k = lam / mu;
    C = T.map((r) => {
      if (mode === 'filas') {
        const nr = Math.hypot(r[0], r[1]);
        const f = nr > k ? (nr - k) / nr : 0;
        return [f * r[0], f * r[1]];
      }
      return r.map((x) => (x > k ? x - k : x < -k ? x + k : 0));
    });
    let res = 0;
    Y = Y.map((y, i) => {
      const r0 = M[i][0] - L[i][0] - C[i][0];
      const r1 = M[i][1] - L[i][1] - C[i][1];
      res += r0 * r0 + r1 * r1;
      return [y[0] + mu * r0, y[1] + mu * r1];
    });
    if (Math.sqrt(res) <= 1e-7 * nM) break;
  }
  let a = 0;
  let b = 0;
  let d = 0;
  for (const r of L) {
    a += r[0] * r[0];
    b += r[0] * r[1];
    d += r[1] * r[1];
  }
  const flagged = C.map((r) => Math.hypot(r[0], r[1]) > 1e-6);
  return { dir: eigSym2(a, b, d).v, center: c, flagged };
}

/** PC1 de los 40 puntos limpios: la referencia con la que se miden los giros. */
const CLEAN = classicPC1(INLIERS);

function criticalDistance(dirOut: Vec2): number | null {
  const c = CLEAN.center;
  const ang = (R: number) => angleDeg(classicPC1([...INLIERS, [c[0] + R * dirOut[0], c[1] + R * dirOut[1]]]).dir, CLEAN.dir);
  if (ang(400) < 45) return null;
  let lo = 0;
  let hi = 400;
  for (let i = 0; i < 50; i++) {
    const m = (lo + hi) / 2;
    if (ang(m) >= 45) hi = m;
    else lo = m;
  }
  return hi;
}

export default function OutlierRotatesPC1({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [p, setP] = useState<Vec2>(INIT);
  const [mode, setMode] = useState<Mode>('filas');
  const pts = useMemo(() => [...INLIERS, p], [p]);
  const cl = useMemo(() => classicPC1(pts), [pts]);
  const rb = useMemo(() => robust(pts, mode), [pts, mode]);
  const cIn = CLEAN.center;
  const dist = Math.hypot(p[0] - cIn[0], p[1] - cIn[1]);
  const dOut: Vec2 = dist > 1e-9 ? [(p[0] - cIn[0]) / dist, (p[1] - cIn[1]) / dist] : [BV[0], BV[1]];
  const crit = useMemo(() => criticalDistance(dOut), [dOut[0], dOut[1]]); // eslint-disable-line react-hooks/exhaustive-deps
  const aC = angleDeg(cl.dir, CLEAN.dir);
  const aR = angleDeg(rb.dir, CLEAN.dir);
  const rb0 = useMemo(() => robust(INLIERS, mode), [mode]);
  const bias = angleDeg(rb0.dir, CLEAN.dir);
  const nFlag = rb.flagged.filter(Boolean).length;

  let msg: string;
  let tone: 'info' | 'good' | 'warn' = 'info';
  if (aC >= 45) {
    msg = (en ? `The outlier dominates. Classical PC1 has rotated ${num(aC, 1)}° toward it. The robust direction rotated ${num(aR, 1)}°.` : `El atípico domina: la PC1 clásica se ha girado ${num(aC, 1)}° y ya apunta hacia él. La robusta, ${num(aR, 1)}°.`);
    tone = 'warn';
  } else if (aC > 5) {
    msg = (en ? `One point out of ${N + 1} rotates classical PC1 by ${num(aC, 1)}°. ${crit === null ? "" : `At ${num(crit, 1)} units from the center in this direction, it would turn by 45°.`}` : `Un solo punto de ${N + 1} gira la PC1 clásica ${num(aC, 1)}°. ${crit === null ? '' : `A ${num(crit, 1)} unidades del centro en esta dirección la haría girar 45°.`}`);
    tone = 'warn';
  } else {
    msg = (en ? `Classical PC1 barely changes (${num(aC, 1)}°). The point is close to the cloud or along its main axis. Move it away in a perpendicular direction.` : `La PC1 clásica apenas se mueve (${num(aC, 1)}°): el punto está cerca de la nube o en la dirección de su eje. Aléjalo en perpendicular.`);
  }
  if (mode === 'entradas' && bias > 2)
    msg += (en ? ` The entrywise estimate shifts by ${num(bias, 1)}° even without the outlier. The entrywise $\\ell_1$ norm is not rotation invariant and every row has noise here.` : ` La versión por entradas se desvía ${num(bias, 1)}° incluso sin atípico: la norma $\\ell_1$ por entradas no es invariante por rotaciones y aquí todas las filas tienen ruido.`);

  return (
    <Widget locale={locale}
      onReset={() => {
        setP(INIT);
        setMode('filas');
      }}
      hint={en ? "Drag the red point away from the cloud, perpendicular to its main axis, and compare the two lines. Then switch to the entrywise version." : "Arrastra el punto rojo lejos de la nube, en perpendicular a su eje, y compara las dos rectas. Después cambia a la versión por entradas."}
      controls={
        <Segmented
          label={en ? "Robust PCA" : "PCA robusta"}
          value={mode}
          options={[
            { value: 'filas', label: (en ? "rowwise ($\\ell_{2,1}$)" : 'por filas ($\\ell_{2,1}$)') },
            { value: 'entradas', label: (en ? "entrywise ($\\ell_1$, PCP)" : 'por entradas ($\\ell_1$, PCP)') },
          ]}
          onChange={(v) => setMode(v as Mode)}
        />
      }
      readouts={
        <>
          <Readout label={en ? "Classical PC1 rotation" : "Giro de la PC1 clásica"} value={`${num(aC, 1)}°`} color="var(--viz-2)" emphasis />
          <Readout label={en ? "Robust direction rotation" : "Giro de la dirección robusta"} value={`${num(aR, 1)}°`} color="var(--viz-3)" emphasis />
          <Readout label={en ? "Outlier distance from center" : "Distancia del atípico al centro"} value={num(dist, 2)} />
          <Readout label={en ? "Distance for 45° rotation (in that direction)" : "Distancia para girar 45° (en esa dirección)"} value={crit === null ? (en ? "never" : 'nunca') : num(crit, 2)} />
          <Readout label={en ? "Rows with nonzero outlier term" : "Filas con parte atípica no nula"} value={String(nFlag)} />
          <Callout tone={tone}>
            <RichText text={msg} />
          </Callout>
        </>
      }
    >
      <Plot x={[-12, 12]} y={[-9, 9]} grid="major" ariaLabel={en ? "Point cloud with a draggable outlier and principal directions" : "Nube de puntos con un atípico arrastrable y las direcciones principales"}>
        <InfiniteLine point={cIn} direction={CLEAN.dir} color="var(--ink-2)" width={1.25} dashed />
        <InfiniteLine point={cl.center} direction={cl.dir} color="var(--viz-2)" width={2.5} />
        <InfiniteLine point={rb.center} direction={rb.dir} color="var(--viz-3)" width={2.5} />
        {INLIERS.map((q, i) => (
          <PointMark key={i} at={q} r={3.2} color={rb.flagged[i] ? 'var(--viz-7)' : 'var(--viz-1)'} />
        ))}
        <Draggable value={p} onChange={setP} color="var(--viz-8)" r={8} name={en ? "Outlier point" : "Punto atípico"} />
      </Plot>
      <Legend
        items={[
          { label: (en ? "PC1 without the outlier (rotation reference)" : 'PC1 de la nube sin el atípico (referencia de los giros)'), color: 'var(--ink-2)', kind: 'dash' },
          { label: (en ? "classical PC1" : 'PC1 clásica'), color: 'var(--viz-2)', kind: 'line' },
          { label: (en ? "robust PCA principal direction" : 'dirección principal de la PCA robusta'), color: 'var(--viz-3)', kind: 'line' },
          { label: (en ? "outlier (drag it)" : 'atípico (arrástralo)'), color: 'var(--viz-8)', kind: 'dot' },
          { label: (en ? "point with a nonzero outlier term" : 'punto con parte atípica no nula'), color: 'var(--viz-7)', kind: 'dot' },
        ]}
      />
    </Widget>
  );
}
