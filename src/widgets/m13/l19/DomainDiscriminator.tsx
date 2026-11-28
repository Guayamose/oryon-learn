import type { Locale } from '@/lib/i18n';
import { useMemo, useState } from 'react';
import { Widget, Plot, Draggable, InfiniteLine, FunctionGraph, Parametric, PointMark, HeatmapImage, Segmented, Readout, Callout, RichText, Legend, num, pct, r2, useNarrow, useWidth, useThemeTokens, type Vec2 } from '@/widgets/kit';
import { normals } from './lib';

/*
  Interactivo 3 de m13-l19: medir la divergencia con un discriminador.
  Datos: 1200 puntos de origen x ~ N(0, I) y 1200 de destino x ~ N(m_T, I) (ruido fijo, m_T se arrastra).
  Etiquetas deterministas y = 1[x2 > 0.35 (x1^2 - 1)] en los dos dominios, o giradas 40° en destino (cambio de concepto).
  H = semiplanos (180 direcciones, umbral exacto por barrido). Todo se mide sobre estas muestras:
    h_S = ERM 0-1 en origen;  h* = argmin_H R_S + R_T (con etiquetas de destino: oráculo);  lambda* = R_S(h*) + R_T(h*).
  Discriminador de dominio:
    lineal: sup sobre semiplanos A de |P_T(A) - P_S(A)|, que da d_H = 2 sup;
    doble cuña (H delta H): A = {u1 > t1} xor {u2 > t2} con 24 direcciones por recta y 21 umbrales por cuantiles,
      más la región exacta {h_S != h*}, que también está en H delta H.
  El error equilibrado del mejor discriminador es eps = (1 - d/2)/2, es decir, d = 2 (1 - 2 eps).
*/

const N = 1200;
const ZS = normals(31, 2 * N);
const ZT = normals(37, 2 * N);
const A = 0.35;
const ROT = (40 * Math.PI) / 180;
const label = (x1: number, x2: number, rotated: boolean) => {
  if (rotated) {
    const u = Math.cos(ROT) * x1 + Math.sin(ROT) * x2;
    const v = -Math.sin(ROT) * x1 + Math.cos(ROT) * x2;
    return v > A * (u * u - 1) ? 1 : 0;
  }
  return x2 > A * (x1 * x1 - 1) ? 1 : 0;
};
const NANG = 180;
const ANG = Array.from({ length: NANG }, (_, k) => (k * Math.PI) / NANG);

/** Semiplano: predice 1 si s * (cos t x1 + sin t x2 - b) > 0. */
interface Half {
  t: number;
  b: number;
  s: 1 | -1;
}
const predict = (h: Half, x1: number, x2: number) => (h.s * (Math.cos(h.t) * x1 + Math.sin(h.t) * x2 - h.b) > 0 ? 1 : 0);

/**
 * Barrido exacto sobre umbrales en una dirección: minimiza sum_d c_d * (errores en el dominio d) con
 * pesos por punto. Devuelve el mejor (coste, umbral, orientación).
 */
function sweep(proj: number[], cost1: number[], cost0: number[], order?: number[]): { c: number; b: number; s: 1 | -1 } {
  // predecir 1 si u > b: coste = sum_{u<=b} cost1 + sum_{u>b} cost0
  const idx = order ?? proj.map((_, i) => i).sort((a, b) => proj[a] - proj[b]);
  let tot0 = 0;
  let tot1 = 0;
  for (let i = 0; i < proj.length; i++) {
    tot0 += cost0[i];
    tot1 += cost1[i];
  }
  let left1 = 0;
  let left0 = 0;
  let best = { c: tot0, b: proj[idx[0]] - 1, s: 1 as 1 | -1 };
  if (tot1 < best.c) best = { c: tot1, b: proj[idx[0]] - 1, s: -1 };
  for (let k = 0; k < idx.length; k++) {
    left1 += cost1[idx[k]];
    left0 += cost0[idx[k]];
    if (k < idx.length - 1 && proj[idx[k + 1]] === proj[idx[k]]) continue;
    const b = k < idx.length - 1 ? 0.5 * (proj[idx[k]] + proj[idx[k + 1]]) : proj[idx[k]] + 1;
    const cUp = left1 + (tot0 - left0);
    const cDown = left0 + (tot1 - left1);
    if (cUp < best.c) best = { c: cUp, b, s: 1 };
    if (cDown < best.c) best = { c: cDown, b, s: -1 };
  }
  return best;
}

// origen: fijo
const XS: Vec2[] = Array.from({ length: N }, (_, i) => [ZS[2 * i], ZS[2 * i + 1]]);
const YS = XS.map((x) => label(x[0], x[1], false));
const H_S: Half = (() => {
  let best: Half = { t: 0, b: 0, s: 1 };
  let bc = Infinity;
  for (const t of ANG) {
    const proj = XS.map((x) => Math.cos(t) * x[0] + Math.sin(t) * x[1]);
    const r = sweep(
      proj,
      YS.map((y) => (y === 1 ? 1 : 0)),
      YS.map((y) => (y === 0 ? 1 : 0)),
    );
    if (r.c < bc) {
      bc = r.c;
      best = { t, b: r.b, s: r.s };
    }
  }
  return best;
})();

const err = (h: Half, X: Vec2[], Y: number[]) => X.reduce((a, x, i) => a + (predict(h, x[0], x[1]) !== Y[i] ? 1 : 0), 0) / X.length;

const KW = 24;
const NB = 20;
function wedgeSup(XT: Vec2[]): { d: number; k1: number; k2: number; t1: number; t2: number; sign: number } {
  const all = [...XS, ...XT];
  const bins: Int16Array[] = [];
  const edges: number[][] = [];
  for (let k = 0; k < KW; k++) {
    const t = (k * Math.PI) / KW;
    const p = all.map((x) => Math.cos(t) * x[0] + Math.sin(t) * x[1]);
    const s = [...p].sort((a, b) => a - b);
    const e = Array.from({ length: NB - 1 }, (_, j) => s[Math.floor(((j + 1) * s.length) / NB)]);
    edges.push(e);
    const bi = new Int16Array(p.length);
    for (let i = 0; i < p.length; i++) {
      let lo = 0;
      while (lo < e.length && p[i] >= e[lo]) lo++;
      bi[i] = lo;
    }
    bins.push(bi);
  }
  let best = { d: 0, k1: 0, k2: 0, t1: 0, t2: 0, sign: 1 };
  const Hm = new Float64Array(NB * NB);
  const Sm = new Float64Array((NB + 1) * (NB + 1));
  for (let k1 = 0; k1 < KW; k1++)
    for (let k2 = k1; k2 < KW; k2++) {
      Hm.fill(0);
      const b1 = bins[k1];
      const b2 = bins[k2];
      for (let i = 0; i < all.length; i++) Hm[b1[i] * NB + b2[i]] += i < N ? -1 / N : 1 / N;
      // S(a, b) = suma de H[i][j] con i >= a, j >= b
      Sm.fill(0);
      for (let a = NB - 1; a >= 0; a--)
        for (let b = NB - 1; b >= 0; b--) Sm[a * (NB + 1) + b] = Hm[a * NB + b] + Sm[(a + 1) * (NB + 1) + b] + Sm[a * (NB + 1) + b + 1] - Sm[(a + 1) * (NB + 1) + b + 1];
      for (let a = 0; a <= NB; a++)
        for (let b = 0; b <= NB; b++) {
          const v = Sm[a * (NB + 1)] + Sm[b] - 2 * Sm[a * (NB + 1) + b];
          if (Math.abs(v) > best.d) best = { d: Math.abs(v), k1, k2, t1: a, t2: b, sign: Math.sign(v) };
        }
    }
  const th = (k: number, a: number) => (a === 0 ? -1e9 : a === NB ? 1e9 : edges[k][a - 1]);
  return { ...best, d: 2 * best.d, t1: th(best.k1, best.t1), t2: th(best.k2, best.t2) };
}

function BoundBars({ rs, half, lam, rt, locale }: { rs: number; half: number; lam: number; rt: number; locale: Locale }) {
  const en = locale === 'en';
  const [ref, width] = useWidth<HTMLDivElement>(560);
  const L = 104;
  const W = width - L - 12;
  const total = rs + half + lam;
  const xmax = Math.max(1, total, rt) * 1.02;
  const sx = (v: number) => r2((v / xmax) * W);
  const rows = [
    { y: 8, label: (en ? "bound" : 'cota') },
    { y: 44, label: (en ? "observed R_T(h_S)" : 'R_T(h_S) real') },
  ];
  return (
    <div ref={ref} style={{ width: '100%', minWidth: 0 }}>
      <svg viewBox={`0 0 ${width} 96`} width={width} height={96} style={{ display: 'block', width: '100%', height: 'auto' }} role="img" aria-label={en ? "Bound terms versus observed target error" : "Términos de la cota frente al error real en destino"}>
        {rows.map((r) => (
          <text key={r.label} x={L - 8} y={r.y + 17} fontSize={12} textAnchor="end" fill="var(--ink-2)">{r.label}</text>
        ))}
        <rect x={L} y={8} width={sx(rs)} height={24} fill="var(--viz-1)" />
        <rect x={L + sx(rs)} y={8} width={sx(half)} height={24} fill="var(--viz-2)" />
        <rect x={L + sx(rs + half)} y={8} width={sx(lam)} height={24} fill="var(--viz-7)" />
        <rect x={L} y={44} width={sx(rt)} height={24} fill="var(--viz-8)" />
        <line x1={L + sx(1)} x2={L + sx(1)} y1={2} y2={74} stroke="var(--ink-3)" strokeDasharray="3 3" />
        <text x={L + sx(1)} y={88} fontSize={11} textAnchor="middle" fill="var(--ink-3)">1</text>
        <text x={L} y={88} fontSize={11} textAnchor="middle" fill="var(--ink-3)">0</text>
      </svg>
    </div>
  );
}

export default function DomainDiscriminator({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const tk = useThemeTokens();
  const [mT, setMT] = useState<Vec2>([1.5, 1]);
  const [cls, setCls] = useState<'lin' | 'wedge'>('wedge');
  const [rot, setRot] = useState(false);
  const [wide, setWide] = useState(false);

  const res = useMemo(() => {
    const sc = wide ? 2 : 1;
    const XT: Vec2[] = Array.from({ length: N }, (_, i) => [mT[0] + sc * ZT[2 * i], mT[1] + sc * ZT[2 * i + 1]]);
    const YT = XT.map((x) => label(x[0], x[1], rot));
    // lambda* y divergencia lineal: una pasada por dirección
    let lam = Infinity;
    let hStar: Half = { t: 0, b: 0, s: 1 };
    let dLin = 0;
    let linBest: Half = { t: 0, b: 0, s: 1 };
    for (const t of ANG) {
      const proj = [...XS, ...XT].map((x) => Math.cos(t) * x[0] + Math.sin(t) * x[1]);
      const ys = [...YS, ...YT];
      const c1 = ys.map((y) => (y === 1 ? 1 / N : 0));
      const c0 = ys.map((y) => (y === 0 ? 1 / N : 0));
      const order = proj.map((_, i) => i).sort((a, b) => proj[a] - proj[b]);
      const r = sweep(proj, c1, c0, order);
      if (r.c < lam) {
        lam = r.c;
        hStar = { t, b: r.b, s: r.s };
      }
      // discriminador lineal: coste = errores al predecir «destino» (1) o «origen» (0)
      const d1 = proj.map((_, i) => (i < N ? 0 : 1 / N));
      const d0 = proj.map((_, i) => (i < N ? 1 / N : 0));
      const rd = sweep(proj, d1, d0, order);
      // error equilibrado = rd.c / 2; d = 2 (1 - 2 eps) = 2 (1 - rd.c)
      const dd = 2 * (1 - rd.c);
      if (dd > dLin) {
        dLin = dd;
        linBest = { t, b: rd.b, s: rd.s };
      }
    }
    const rS = err(H_S, XS, YS);
    const rT = err(H_S, XT, YT);
    const disS = XS.reduce((a, x) => a + (predict(H_S, x[0], x[1]) !== predict(hStar, x[0], x[1]) ? 1 : 0), 0) / N;
    const disT = XT.reduce((a, x) => a + (predict(H_S, x[0], x[1]) !== predict(hStar, x[0], x[1]) ? 1 : 0), 0) / N;
    const pair = Math.abs(disS - disT);
    const w = wedgeSup(XT);
    const dWedge = Math.max(w.d, dLin, 2 * pair);
    const usePair = 2 * pair > Math.max(w.d, dLin);
    return { XT, YT, lam, hStar, dLin, linBest, rS, rT, pair, w, dWedge, usePair };
  }, [mT, rot, wide]);

  const d = cls === 'lin' ? res.dLin : res.dWedge;
  const eps = (1 - d / 2) / 2;
  const bound = res.rS + d / 2 + res.lam;
  const holds = res.rT <= bound + 1e-12;

  const region = (x: number, y: number) => {
    if (cls === 'lin') return predict(res.linBest, x, y);
    if (res.usePair) return predict(H_S, x, y) !== predict(res.hStar, x, y) ? 1 : 0;
    const t1 = (res.w.k1 * Math.PI) / KW;
    const t2 = (res.w.k2 * Math.PI) / KW;
    const inA = (Math.cos(t1) * x + Math.sin(t1) * y > res.w.t1) !== (Math.cos(t2) * x + Math.sin(t2) * y > res.w.t2);
    // la región que señala «destino» es A si en ella hay más destino que origen
    return (res.w.sign > 0 ? inA : !inA) ? 1 : 0;
  };
  const lineH = (h: Half) => ({ point: [Math.cos(h.t) * h.b, Math.sin(h.t) * h.b] as Vec2, direction: [-Math.sin(h.t), Math.cos(h.t)] as Vec2 });
  const R = 4.5;

  return (
    <Widget locale={locale}
      onReset={() => {
        setMT([1.5, 1]);
        setCls('wedge');
        setRot(false);
        setWide(false);
      }}
      hint={en ? "Drag the target center. Compare the bound with the observed error and change the discriminator class." : "Arrastra el centro del destino. Compara la barra de la cota con el error real y cambia la clase del discriminador."}
      controls={
        <>
          <Segmented
            label={en ? "Discriminator class" : "Clase del discriminador"}
            value={cls}
            options={[
              { value: 'lin', label: (en ? "Linear: $\\mathcal{H}$" : 'Lineal: $\\mathcal{H}$') },
              { value: 'wedge', label: (en ? "Double wedge: $\\mathcal{H}\\Delta\\mathcal{H}$" : 'Doble cuña: $\\mathcal{H}\\Delta\\mathcal{H}$') },
            ]}
            onChange={(v) => setCls(v as 'lin' | 'wedge')}
          />
          <Segmented
            label={en ? "Target labels" : "Etiquetas en destino"}
            value={rot ? 'rot' : 'same'}
            options={[
              { value: 'same', label: (en ? "Same concept" : 'Mismo concepto') },
              { value: 'rot', label: (en ? "Concept rotated 40°" : 'Concepto girado 40°') },
            ]}
            onChange={(v) => setRot(v === 'rot')}
          />
          <Segmented
            label={en ? "Target spread" : "Dispersión del destino"}
            value={wide ? 'wide' : 'same'}
            options={[
              { value: 'same', label: '$N(m_T, \\mat{I})$' },
              { value: 'wide', label: '$N(m_T, 4\\mat{I})$' },
            ]}
            onChange={(v) => setWide(v === 'wide')}
          />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Balanced discriminator error $\\epsilon$" : "Error equilibrado del discriminador $\\epsilon$"} value={pct(eps)} />
          <Readout label={cls === 'lin' ? '$\\hat d_{\\mathcal{H}} = 2(1 - 2\\epsilon)$' : '$\\hat d_{\\mathcal{H}\\Delta\\mathcal{H}} = 2(1 - 2\\epsilon)$'} value={num(d, 3)} color="var(--viz-2)" />
          <Readout label="$R_S(h_S)$" value={pct(res.rS)} color="var(--viz-1)" />
          <Readout label="$\lambda^* = R_S(h^*) + R_T(h^*)$" value={pct(res.lam)} color="var(--viz-7)" />
          <Readout label={en ? "Bound $R_S + \\tfrac12\\hat d + \\lambda^*$" : "Cota $R_S + \\tfrac12\\hat d + \\lambda^*$"} value={pct(bound)} emphasis />
          <Readout label={en ? "Observed $R_T(h_S)$" : "$R_T(h_S)$ real"} value={pct(res.rT)} color="var(--viz-8)" emphasis />
          <Readout label="$|\epsilon_S(h_S, h^*) - \epsilon_T(h_S, h^*)|$" value={num(res.pair, 3)} />
          {!holds && (
            <Callout tone="warn">
              <RichText text={en ? "The linear proxy can violate the guarantee. $\\hat d_{\\mathcal{H}}$ underestimates the divergence $d_{\\mathcal{H}\\Delta\\mathcal{H}}$ that the theorem requires." : "Con el discriminador lineal la «cota» falla: $\\hat d_{\\mathcal{H}}$ infraestima la divergencia $d_{\\mathcal{H}\\Delta\\mathcal{H}}$ que exige el teorema."} />
            </Callout>
          )}
          {cls === 'lin' && res.dWedge - res.dLin > 0.15 && (
            <Callout tone="warn">
              <RichText text={(en ? `The linear discriminator sees $\\hat d = ${num(res.dLin, 2)}$ and the double wedge sees ${num(res.dWedge, 2)}. High error from a limited discriminator cannot rule out distribution shift.` : `El discriminador lineal ve $\\hat d = ${num(res.dLin, 2)}$, la doble cuña ${num(res.dWedge, 2)}: con poca capacidad, un error alto no prueba que no haya cambio.`)} />
            </Callout>
          )}
          {holds && bound > 1 && (
            <Callout tone="info">
              <RichText text={en ? "The bound holds and exceeds 1, so it is vacuous." : "La cota se cumple, pero pasa de 1: es vacía."} />
            </Callout>
          )}
        </>
      }
    >
      <Plot x={[-R, R]} y={[-R, R]} height={narrow ? 320 : 420} grid={false} ticks={!narrow} xStep={1} yStep={1} ariaLabel={en ? "Source and target samples with the discriminator region" : "Nubes de origen y destino con la región del discriminador"}>
        <HeatmapImage f={region} color={(v) => (v > 0.5 ? tk.viz[1] : 'rgba(0, 0, 0, 0)')} resolution={110} opacity={0.13} />
        {res.XT.slice(0, 260).map((x, i) => (
          <PointMark key={`t${i}`} at={x} r={2.2} color="var(--viz-2)" />
        ))}
        {XS.slice(0, 260).map((x, i) => (
          <PointMark key={`s${i}`} at={x} r={2.2} color="var(--viz-1)" />
        ))}
        <FunctionGraph f={(x) => A * (x * x - 1)} color="var(--ink-2)" width={1.5} dashed />
        {rot && (
          <Parametric
            f={(u) => {
              const v = A * (u * u - 1);
              return [Math.cos(ROT) * u - Math.sin(ROT) * v, Math.sin(ROT) * u + Math.cos(ROT) * v];
            }}
            t={[-6, 6]}
            color="var(--ink)"
            width={1.75}
          />
        )}
        <InfiniteLine {...lineH(H_S)} color="var(--viz-1)" width={2.5} />
        <InfiniteLine {...lineH(res.hStar)} color="var(--viz-7)" width={2} dashed />
        <Draggable value={mT} onChange={(p) => setMT([Math.max(-3, Math.min(3, p[0])), Math.max(-3, Math.min(3, p[1]))])} color="var(--viz-2)" r={7} name={en ? "target center" : "centro del destino"} />
      </Plot>
      <div style={{ marginTop: '0.4rem' }}>
        <Legend
          items={[
            { label: (en ? "source" : 'origen'), color: 'var(--viz-1)', kind: 'dot' },
            { label: (en ? "target" : 'destino'), color: 'var(--viz-2)', kind: 'dot' },
            { label: (en ? "region classified as target" : 'región que el discriminador llama «destino»'), color: 'var(--viz-2)', kind: 'area' },
            { label: '$h_S$', color: 'var(--viz-1)', kind: 'line' },
            { label: (en ? "$h^*$ (oracle)" : '$h^*$ (oráculo)'), color: 'var(--viz-7)', kind: 'dash' },
          ]}
        />
      </div>
      <div style={{ marginTop: '0.5rem' }}>
        <Legend
          items={[
            { label: '$R_S(h_S)$', color: 'var(--viz-1)', kind: 'area' },
            { label: '$\\tfrac12 \\hat d$', color: 'var(--viz-2)', kind: 'area' },
            { label: '$\\lambda^*$', color: 'var(--viz-7)', kind: 'area' },
            { label: '$R_T(h_S)$', color: 'var(--viz-8)', kind: 'area' },
          ]}
        />
        <BoundBars rs={res.rS} half={d / 2} lam={res.lam} rt={res.rT} locale={locale} />
      </div>
    </Widget>
  );
}
