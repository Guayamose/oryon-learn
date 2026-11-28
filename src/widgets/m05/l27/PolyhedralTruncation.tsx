import { useMemo, useState } from 'react';
import { Widget, Plot, Polygon, Segment, PointMark, Draggable, Label, Slider, Select, Readout, Callout, RichText, Legend, type Vec2 } from '@/widgets/kit';
import { Frame, SvgText, useNarrow, useWidth, panelTitle, twoCols, scaleOf, linePath, linearTicks, f2, ivl, logQ, normalizeUnion, selectiveCI, truncCdf, truncPdf, PhiInv, type Interval } from './lib';

/*
  Interactivo 2 de m05-l27: la selección como truncamiento.
  Pregunta: ¿por qué condicionar a la selección convierte la distribución del estadístico en una normal truncada,
  y por qué el intervalo selectivo explota cerca del borde de la región?
  Modelo: y = (x̄₁, x̄₂) ~ N(mu, Σ) con Σ = [[1, ρ], [ρ, 1]]; se reporta mu₁ solo si y cae en la región de selección
  (unión de poliedros {A y ≤ b}). Con η = e₁, c = Ση/(ηᵀΣη) = (1, ρ) y z = y − c y₁, la región cortada por la recta
  {z + c t} es el conjunto de truncamiento de y₁ (lema poliédrico). Panel derecho: densidades truncadas en los dos
  extremos del intervalo selectivo, el dato observado y los intervalos ingenuo y selectivo.
*/

type RegionKey = 'max' | 'abs' | 'signif' | 'maxsig';
interface Poly {
  A: Vec2[];
  b: number[];
}
const Z975 = PhiInv(0.975);
const REGIONS: Record<RegionKey, { label: string; polys: Poly[]; desc: string }> = {
  max: { label: 'La mayor de las dos', polys: [{ A: [[-1, 1]], b: [0] }], desc: '\\bar x_1 \\ge \\bar x_2' },
  abs: {
    label: 'La mayor en valor absoluto',
    polys: [
      { A: [[-1, 1], [-1, -1]], b: [0, 0] },
      { A: [[1, -1], [1, 1]], b: [0, 0] },
    ],
    desc: '\\abs{\\bar x_1} \\ge \\abs{\\bar x_2}',
  },
  signif: { label: 'Solo si es significativa', polys: [{ A: [[-1, 0]], b: [-Z975] }], desc: '\\bar x_1 \\ge 1.96' },
  maxsig: {
    label: 'La mayor, si es significativa',
    polys: [{ A: [[-1, 1], [-1, 0]], b: [0, -Z975] }],
    desc: '\\bar x_1 \\ge \\bar x_2,\\ \\bar x_1 \\ge 1.96',
  },
};

const BOX = 4.5;
const C_SEL = 'var(--viz-7)';
const C_NAIVE = 'var(--viz-2)';
const C_OBS = 'var(--viz-1)';

/** Recorta el cuadrado [−L, L]² con los semiplanos a·x ≤ b (Sutherland-Hodgman). L muy por fuera del dibujo
 *  para que el borde artificial del cuadrado no aparezca como si fuera un borde de la región. */
function clipPoly(P: Poly, L = 40): Vec2[] {
  let pts: Vec2[] = [
    [-L, -L],
    [L, -L],
    [L, L],
    [-L, L],
  ];
  P.A.forEach((a, k) => {
    const b = P.b[k];
    const f = (q: Vec2) => a[0] * q[0] + a[1] * q[1] - b;
    const out: Vec2[] = [];
    for (let i = 0; i < pts.length; i++) {
      const cur = pts[i];
      const prv = pts[(i + pts.length - 1) % pts.length];
      const fc = f(cur);
      const fp = f(prv);
      if (fc <= 0) {
        if (fp > 0) {
          const t = fp / (fp - fc);
          out.push([prv[0] + t * (cur[0] - prv[0]), prv[1] + t * (cur[1] - prv[1])]);
        }
        out.push(cur);
      } else if (fp <= 0) {
        const t = fp / (fp - fc);
        out.push([prv[0] + t * (cur[0] - prv[0]), prv[1] + t * (cur[1] - prv[1])]);
      }
    }
    pts = out;
  });
  return pts;
}

/** Lema poliédrico en 2D: conjunto de valores t = y₁ para los que z + c t está en la región. */
function truncationSet(polys: Poly[], z: Vec2, c: Vec2): Interval[] {
  const out: Interval[] = [];
  for (const P of polys) {
    let lo = -Infinity;
    let hi = Infinity;
    let ok = true;
    P.A.forEach((a, k) => {
      const ac = a[0] * c[0] + a[1] * c[1];
      const rhs = P.b[k] - (a[0] * z[0] + a[1] * z[1]);
      if (Math.abs(ac) < 1e-12) {
        if (rhs < 0) ok = false;
      } else if (ac > 0) hi = Math.min(hi, rhs / ac);
      else lo = Math.max(lo, rhs / ac);
    });
    if (ok && hi > lo) out.push([lo, hi]);
  }
  return normalizeUnion(out);
}

const inSet = (t: number, S: Interval[]) => S.some(([a, b]) => t >= a && t <= b);

export default function PolyhedralTruncation({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const regionNames: Record<RegionKey, string> = { max: 'Larger of the two', abs: 'Largest absolute value', signif: 'Only if significant', maxsig: 'Largest if significant' };
  const narrow = useNarrow();
  const [region, setRegion] = useState<RegionKey>('max');
  const [rho, setRho] = useState(0);
  const [y, setY] = useState<Vec2>([1.9, 1.3]);
  const [refB, wB] = useWidth<HTMLDivElement>(360, 260);

  const polys = REGIONS[region].polys;
  const c: Vec2 = [1, rho];
  const z: Vec2 = [0, y[1] - rho * y[0]];
  const S = useMemo(() => truncationSet(polys, z, c), [polys, z[1], rho]); // eslint-disable-line react-hooks/exhaustive-deps
  const selected = inSet(y[0], S);
  const ci = useMemo(() => (selected ? selectiveCI(y[0], 1, S) : null), [selected, y[0], S]); // eslint-disable-line react-hooks/exhaustive-deps
  const naive: Interval = [y[0] - Z975, y[0] + Z975];
  const pNaive = 2 * Math.exp(logQ(Math.abs(y[0])));
  const F0 = selected ? truncCdf(y[0], 0, 1, S) : NaN;
  const pSel = selected ? Math.min(1, 2 * Math.min(F0, 1 - F0)) : NaN;

  const reset = () => {
    setRegion('max');
    setRho(0);
    setY([1.9, 1.3]);
  };

  /* recta de condicionamiento dentro del cuadro */
  const lineAt = (t: number): Vec2 => [z[0] + c[0] * t, z[1] + c[1] * t];
  const segs = S.map(([a, b]) => [lineAt(Math.max(a, -8)), lineAt(Math.min(b, 8))] as [Vec2, Vec2]);

  /* panel derecho */
  const T0 = -4;
  const T1 = 6;
  const hB = narrow ? 210 : 240;
  const mB = { l: 12, r: 12, t: 14, b: 34 };
  const sxB = scaleOf(T0, T1, mB.l, wB - mB.r);
  const curves = useMemo(() => {
    if (!ci) return null;
    const xs: number[] = [];
    const dl: number[] = [];
    const du: number[] = [];
    for (let i = 0; i <= 320; i++) {
      const t = T0 + ((T1 - T0) * i) / 320;
      xs.push(t);
      dl.push(truncPdf(t, ci[0], 1, S));
      du.push(truncPdf(t, ci[1], 1, S));
    }
    const ymax = Math.max(0.45, ...dl.filter(Number.isFinite), ...du.filter(Number.isFinite));
    return { xs, dl, du, ymax: Math.min(ymax, 3) };
  }, [ci, S]);
  const ymax = curves ? curves.ymax * 1.08 : 1;
  const syB = scaleOf(0, ymax, hB - mB.b, mB.t);

  const sxI = sxB;
  const barY = [16, 36];
  const clampT = (v: number) => Math.max(T0, Math.min(T1, v));
  const width = ci ? ci[1] - ci[0] : NaN;
  const gapToEdge = selected ? Math.min(...S.map(([a, b]) => Math.min(Math.abs(y[0] - a), Math.abs(b - y[0])))) : NaN;

  return (
    <Widget
      locale={locale}
      layout="bottom"
      onReset={reset}
      hint={en ? "Drag the observed point $(\\bar x_1, \\bar x_2)$. The dashed line fixes everything except $\\bar x_1$; its segment inside the region is the truncation. Move the point toward the boundary and inspect the selective interval." : "Arrastra el dato observado $(\\bar x_1, \\bar x_2)$. La recta discontinua fija todo lo que no es $\\bar x_1$; su tramo dentro de la región es el truncamiento. Acerca el punto al borde y mira el intervalo selectivo."}
      controls={
        <>
          <Select label={en ? "Selection rule: report $\\mu_1$ if…" : "Regla de selección: se reporta $\\mu_1$ si…"} value={region} options={(Object.keys(REGIONS) as RegionKey[]).map((k) => ({ value: k, label: en ? regionNames[k] : REGIONS[k].label }))} onChange={setRegion} />
          <Slider label={en ? "Correlation $\\rho$ between the two means" : "Correlación $\\rho$ entre las dos medias"} value={rho} min={-0.8} max={0.8} step={0.05} onChange={setRho} format={(v) => f2(v, 2)} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Truncation set for $\\bar x_1$" : "Conjunto de truncamiento de $\\bar x_1$"} value={selected ? S.map(([a, b]) => ivl(a, b)).join(' ∪ ') : (en ? 'not selected' : 'sin selección')} />
          <Readout label={en ? "Naive 95% interval" : "Intervalo ingenuo 95 %"} value={ivl(naive[0], naive[1])} color={C_NAIVE} />
          <Readout label={en ? "Selective 95% interval" : "Intervalo selectivo 95 %"} value={ci ? ivl(ci[0], ci[1]) : (en ? 'not applicable' : 'no aplica')} color={C_SEL} emphasis />
          <Readout label={en ? "p-value for $\\mu_1 = 0$: naive | selective" : "Valor p de $\\mu_1 = 0$: ingenuo | selectivo"} value={selected ? `${f2(pNaive, 4)} | ${f2(pSel, 4)}` : f2(pNaive, 4)} />
          <Callout tone={!selected ? 'info' : width > 8 ? 'warn' : 'good'}>
            <RichText
              text={
                en ? (!selected
                  ? 'With this observation $\\mu_1$ would not be reported: there is no selection to condition on. Move the point into the shaded region.'
                  : width > 8
                    ? `The point is ${f2(gapToEdge, 2)} from the boundary: almost any very negative $\\mu_1$ explains landing just inside, and the selective interval has width ${f2(width, 1)}.`
                    : `At ${f2(gapToEdge, 2)} from the boundary truncation has little effect: the selective interval (${f2(width, 2)}) resembles the naive interval (3.92).`) : !selected
                  ? 'Con este dato no se reportaría $\\mu_1$: no hay selección a la que condicionar. Lleva el punto a la región sombreada.'
                  : width > 8
                    ? `El dato está a ${f2(gapToEdge, 2)} del borde: casi cualquier $\\mu_1$ muy negativo explica haber caído justo dentro, y el intervalo selectivo mide ${f2(width, 1)}.`
                    : `A ${f2(gapToEdge, 2)} del borde la truncación apenas pesa: el intervalo selectivo (${f2(width, 2)}) se parece al ingenuo (3.92).`
              }
            />
          </Callout>
        </>
      }
    >
      <div style={twoCols(narrow, 1)}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? `Selection region $${REGIONS[region].desc}$ and line $\\vb{z} + \\vb{c}\\,t$` : `Región de selección $${REGIONS[region].desc}$ y recta $\\vb{z} + \\vb{c}\\,t$`} />
          </div>
          <Plot x={[-BOX, BOX]} y={[-BOX, BOX]} height={narrow ? 300 : 340} grid="major" xStep={1} yStep={1} ticks ariaLabel={en ? "Plane of both means with selection region, observed point and conditioning line" : "Plano de las dos medias con la región de selección, el dato observado y la recta de condicionamiento"}>
            {polys.map((P, i) => (
              <Polygon key={i} points={clipPoly(P)} fill={C_SEL} fillOpacity={0.13} stroke={C_SEL} width={1.2} />
            ))}
            <Segment from={lineAt(-12)} to={lineAt(12)} color="var(--ink-2)" width={1.3} dashed />
            {segs.map(([a, b], i) => (
              <Segment key={i} from={a} to={b} color={C_SEL} width={4} opacity={0.75} />
            ))}
            <PointMark at={z} color="var(--ink-2)" r={4} hollow />
            <Label at={z} tex="\vb{z}" offset={[8, 4]} color="var(--ink-2)" />
            <Draggable
              value={y}
              onChange={(p) => setY([Math.max(-BOX + 0.2, Math.min(BOX - 0.2, p[0])), Math.max(-BOX + 0.2, Math.min(BOX - 0.2, p[1]))])}
              color={C_OBS}
              r={7}
              label="\vb{y}"
              labelOffset={[10, -14]}
              name={en ? "observed point (mean 1, mean 2)" : "dato observado (media 1, media 2)"}
            />
          </Plot>
          <div style={{ marginTop: '0.3rem' }}>
            <Legend
              items={[
                { label: en ? '$\\mu_1$ is reported' : 'se reporta $\\mu_1$', color: C_SEL, kind: 'area' },
                { label: en ? 'truncation along the line' : 'truncamiento sobre la recta', color: C_SEL, kind: 'line' },
                { label: en ? '$\\vb{z} = \\vb{y} - \\vb{c}\\,\\bar x_1$, fixed by conditioning' : '$\\vb{z} = \\vb{y} - \\vb{c}\\,\\bar x_1$, fijo al condicionar', color: 'var(--ink-2)', kind: 'dot' },
              ]}
            />
          </div>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? "Conditional density of $\\bar x_1$ at the selective interval endpoints" : "Densidad de $\\bar x_1$ condicionada, en los extremos del intervalo selectivo"} />
          </div>
          <div ref={refB} style={{ minWidth: 0 }}>
            <Frame width={wB} height={hB} m={mB} sx={sxB} sy={syB} xTicks={linearTicks(T0, T1, 5)} yTicks={[]} yAxis={false} xLabel={en ? "x̄₁ value" : "valor de x̄₁"} ariaLabel={en ? "Truncated normal densities at selective interval endpoints and the observed point" : "Densidades de la normal truncada en los extremos del intervalo selectivo y el dato observado"}>
              {S.map(([a, b], i) => (
                <rect key={i} x={sxB(clampT(a))} y={mB.t} width={Math.max(0, sxB(clampT(b)) - sxB(clampT(a)))} height={hB - mB.b - mB.t} fill={C_SEL} fillOpacity={0.08} />
              ))}
              {curves && (
                <>
                  <path d={linePath(curves.xs, curves.dl, sxB, syB)} fill="none" stroke={C_SEL} strokeWidth={2.2} strokeDasharray="5 3" />
                  <path d={linePath(curves.xs, curves.du, sxB, syB)} fill="none" stroke={C_SEL} strokeWidth={2.2} />
                </>
              )}
              <line x1={sxB(y[0])} x2={sxB(y[0])} y1={mB.t} y2={hB - mB.b} stroke={C_OBS} strokeWidth={2} />
            </Frame>
          </div>
          {ci && (
            <div style={{ ...panelTitle, fontWeight: 400 }}>
              <RichText text={en ? `Dashed: $\\mu_1 = ${f2(ci[0], 2)}$, leaves $2.5\\,\\%$ above $\\bar x_1$. Solid: $\\mu_1 = ${f2(ci[1], 2)}$, leaves $2.5\\,\\%$ below.` : `Discontinua: $\\mu_1 = ${f2(ci[0], 2)}$, deja $2.5\\,\\%$ por encima de $\\bar x_1$. Continua: $\\mu_1 = ${f2(ci[1], 2)}$, deja $2.5\\,\\%$ por debajo.`} />
            </div>
          )}
          <svg viewBox={`0 0 ${wB} 50`} width={wB} height={50} role="img" aria-label={en ? "Naive and selective intervals" : "Intervalos ingenuo y selectivo"} style={{ display: 'block', maxWidth: '100%' }}>
            <line x1={sxI(0)} x2={sxI(0)} y1={4} y2={46} stroke="var(--ink-3)" strokeWidth={1} strokeDasharray="2 3" />
            <line x1={sxI(clampT(naive[0]))} x2={sxI(clampT(naive[1]))} y1={barY[0]} y2={barY[0]} stroke={C_NAIVE} strokeWidth={4} />
            <SvgText x={mB.l} y={barY[0] - 5} color={C_NAIVE} size={10.5}>
              {en ? 'naive' : 'ingenuo'}
            </SvgText>
            {ci && (
              <>
                <line x1={sxI(clampT(ci[0]))} x2={sxI(clampT(ci[1]))} y1={barY[1]} y2={barY[1]} stroke={C_SEL} strokeWidth={4} />
                {ci[0] < T0 && <path d={`M${sxI(T0)},${barY[1]} l7,-5 l0,10 z`} fill={C_SEL} />}
                {ci[1] > T1 && <path d={`M${sxI(T1)},${barY[1]} l-7,-5 l0,10 z`} fill={C_SEL} />}
                <SvgText x={mB.l + 10} y={barY[1] + 13} color={C_SEL} size={10.5}>
                  {en ? 'selective' : 'selectivo'}
                </SvgText>
              </>
            )}
            <circle cx={sxI(y[0])} cy={barY[0]} r={3.5} fill={C_OBS} />
            {ci && <circle cx={sxI(y[0])} cy={barY[1]} r={3.5} fill={C_OBS} />}
          </svg>
        </div>
      </div>
    </Widget>
  );
}
