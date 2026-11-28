import { useCallback, useMemo, useState } from 'react';
import {
  Widget,
  Plot,
  Draggable,
  PointMark,
  Segment,
  Curve,
  Contours,
  HeatmapImage,
  Label,
  Slider,
  Readout,
  Callout,
  RichText,
  Legend,
  Segmented,
  ControlGroup,
  useThemeTokens,
  usePlot,
  fmt,
  type Vec2,
  type Vec3,
} from '@/widgets/kit';
import { useMounted, useElementWidth, compress, planeBasis, symFromEig3, ramp, circlePts, unit3, deg, dot3, type Mat3 } from './lib';

/*
  Courant-Fischer con planos de R³.
  Pregunta: ¿por qué λ₂ es «el mejor mínimo» sobre planos (y «el peor máximo»)?
  Cada punto del disco es un plano S = n⊥ que pasa por el origen (n en el hemisferio superior, proyectado en
  vertical). El mapa de calor muestra min_{x∈S} R(x) (modo máx-mín) o max_{x∈S} R(x) (modo mín-máx). El lector
  arrastra n buscando el máximo del mínimo (o el mínimo del máximo) y descubre que vale exactamente λ₂ y se alcanza
  en n = q₃ (o n = q₁). La gráfica de la derecha recorre R sobre la circunferencia unidad del plano elegido: su
  mínimo μ₂ y su máximo μ₁ siempre cumplen λ₃ ≤ μ₂ ≤ λ₂ ≤ μ₁ ≤ λ₁ (entrelazado de Cauchy).
*/

// autovectores fijos (base ortonormal genérica): rotación Rz(35°)·Ry(40°)·Rx(20°)
const Q: [Vec3, Vec3, Vec3] = (() => {
  const [al, be, ga] = [35, 40, 20].map((d) => (d * Math.PI) / 180);
  const Rz = [
    [Math.cos(al), -Math.sin(al), 0],
    [Math.sin(al), Math.cos(al), 0],
    [0, 0, 1],
  ];
  const Ry = [
    [Math.cos(be), 0, Math.sin(be)],
    [0, 1, 0],
    [-Math.sin(be), 0, Math.cos(be)],
  ];
  const Rx = [
    [1, 0, 0],
    [0, Math.cos(ga), -Math.sin(ga)],
    [0, Math.sin(ga), Math.cos(ga)],
  ];
  const mm = (A: number[][], B: number[][]) => A.map((r) => B[0].map((_, j) => r.reduce((s, v, k) => s + v * B[k][j], 0)));
  const M = mm(mm(Rz, Ry), Rx);
  return [0, 1, 2].map((j) => [M[0][j], M[1][j], M[2][j]] as Vec3) as [Vec3, Vec3, Vec3];
})();

/** Tapa con el color de la superficie todo lo que queda fuera del disco unidad (curvas de nivel incluidas). */
function DiskMask() {
  const { sx, sy, xDomain, yDomain } = usePlot();
  const r = sx(1) - sx(0);
  const cx = sx(0);
  const cy = sy(0);
  const d =
    `M${sx(xDomain[0]) - 2},${sy(yDomain[1]) - 2}H${sx(xDomain[1]) + 2}V${sy(yDomain[0]) + 2}H${sx(xDomain[0]) - 2}Z` +
    `M${cx - r},${cy}a${r},${r} 0 1,0 ${2 * r},0a${r},${r} 0 1,0 ${-2 * r},0Z`;
  return <path d={d} fill="var(--viz-surface)" fillRule="evenodd" />;
}

type Mode = 'maxmin' | 'minmax';
const DEF = { l1: 3, l2: 1, l3: -1, n: [0.05, 0.1] as Vec2 };

/** Normal del hemisferio superior para un punto del disco. */
const normalOf = (p: Vec2): Vec3 => [p[0], p[1], Math.sqrt(Math.max(0, 1 - p[0] * p[0] - p[1] * p[1]))];
/** Punto del disco de una dirección (se toma el representante del hemisferio superior). */
const diskOf = (v: Vec3): Vec2 => (v[2] >= 0 ? [v[0], v[1]] : [-v[0], -v[1]]);

/**
 * Interactivo de m02-l12: el teorema min-max de Courant-Fischer para k = 2 en R³, con el entrelazado de Cauchy de la
 * compresión de A a cada plano.
 */
export default function MinMaxPlanos({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const mounted = useMounted();
  return mounted ? <Inner locale={locale} /> : <div style={{ minHeight: 600 }} aria-busy="true" />;
}

function Inner({ locale }: { locale: 'es' | 'en' }) {
  const en = locale === 'en';
  const [l1, setL1] = useState(DEF.l1);
  const [l2, setL2] = useState(DEF.l2);
  const [l3, setL3] = useState(DEF.l3);
  const [mode, setMode] = useState<Mode>('maxmin');
  const [p, setP] = useState<Vec2>(DEF.n);
  const [ref, w] = useElementWidth<HTMLDivElement>(620);
  const narrow = w < 560;
  const tk = useThemeTokens();

  const A: Mat3 = useMemo(() => symFromEig3([l1, l2, l3], Q), [l1, l2, l3]);
  const n = unit3(normalOf(p));
  const [u, v] = planeBasis(n);
  const cmp = compress(A, u, v);
  const mu1 = cmp.mu1;
  const mu2 = cmp.mu2;

  // fuera del disco se repite el valor del borde (las curvas de nivel no ven un salto artificial)
  const fieldC = useCallback(
    (x0: number, y0: number) => {
      const r = Math.hypot(x0, y0);
      const x = r > 1 ? x0 / r : x0;
      const y = r > 1 ? y0 / r : y0;
      const nn: Vec3 = [x, y, Math.sqrt(Math.max(0, 1 - x * x - y * y))];
      const [uu, vv] = planeBasis(nn);
      const c = compress(A, uu, vv);
      return mode === 'maxmin' ? c.mu2 : c.mu1;
    },
    [A, mode],
  );
  const field = useCallback((x: number, y: number) => (x * x + y * y > 1 ? NaN : fieldC(x, y)), [fieldC]);
  const lo = mode === 'maxmin' ? l3 : l2;
  const hi = mode === 'maxmin' ? l2 : l1;
  const seq = tk.seq;
  const heat = useCallback(
    (val: number) => (Number.isFinite(val) ? ramp(seq.slice(0, 6), (val - lo) / Math.max(1e-9, hi - lo)) : 'rgba(0,0,0,0)'),
    [seq, lo, hi],
  );
  const levels = useMemo(() => {
    const out: number[] = [];
    const span = hi - lo;
    if (span < 1e-6) return out;
    for (let i = 1; i < 8; i++) out.push(lo + (span * i) / 8);
    return out;
  }, [lo, hi]);

  const best = mode === 'maxmin' ? Q[2] : Q[0];
  const bestName = mode === 'maxmin' ? '\\vb{q}_3' : '\\vb{q}_1';
  const angBest = Math.acos(Math.min(1, Math.abs(dot3(n, best))));
  const value = mode === 'maxmin' ? mu2 : mu1;

  // R a lo largo de la circunferencia unidad del plano
  const curve = useMemo(
    () =>
      Array.from({ length: 181 }, (_, i) => {
        const ph = (i * Math.PI) / 180;
        const co = Math.cos(ph);
        const si = Math.sin(ph);
        return [i, cmp.a * co * co + 2 * cmp.b * co * si + cmp.c * si * si] as Vec2;
      }),
    [cmp.a, cmp.b, cmp.c],
  );
  const phMax = ((((cmp.e.phi * 180) / Math.PI) % 180) + 180) % 180;
  const phMin = (phMax + 90) % 180;
  const ylo = l3 - 0.4;
  const yhi = l1 + 0.5;

  const setSorted = (which: 1 | 2 | 3, val: number) => {
    if (which === 1) setL1(Math.max(val, l2));
    if (which === 2) setL2(Math.min(Math.max(val, l3), l1));
    if (which === 3) setL3(Math.min(val, l2));
  };

  return (
    <Widget
      locale={locale}
      layout="bottom"
      hint={en ? "Each point of the disk is a plane through the origin (its normal $\\vb{n}$ viewed from above). Drag $\\vb{n}$ to the highest map value (max-min) or lowest (min-max), using the color scale, and compare with $\\lambda_2$." : "Cada punto del disco es un plano por el origen (su normal $\\vb{n}$ vista desde arriba). Arrastra $\\vb{n}$ hasta el valor más alto del mapa (máx-mín) o el más bajo (mín-máx), guiándote por la escala de color, y compara con $\\lambda_2$."}
      onReset={() => {
        setL1(DEF.l1);
        setL2(DEF.l2);
        setL3(DEF.l3);
        setMode('maxmin');
        setP(DEF.n);
      }}
      controls={
        <>
          <Segmented
            label={en ? "Map" : "Mapa"}
            value={mode}
            onChange={setMode}
            options={[
              { value: 'maxmin', label: (en ? 'max-min: $\\min_{S} R$' : 'máx-mín: $\\min_{S} R$') },
              { value: 'minmax', label: (en ? 'min-max: $\\max_{S} R$' : 'mín-máx: $\\max_{S} R$') },
            ]}
          />
          <ControlGroup title={en ? "Matrix eigenvalues (ordered)" : "Autovalores de la matriz (ordenados)"}>
            <Slider label="$\lambda_1$" value={l1} min={-2} max={4} step={0.05} onChange={(x) => setSorted(1, x)} color="var(--viz-2)" />
            <Slider label="$\lambda_2$" value={l2} min={-2} max={4} step={0.05} onChange={(x) => setSorted(2, x)} color="var(--viz-3)" />
            <Slider label="$\lambda_3$" value={l3} min={-2} max={4} step={0.05} onChange={(x) => setSorted(3, x)} color="var(--viz-7)" />
          </ControlGroup>
        </>
      }
      readouts={
        <>
          <Readout label="$\mu_1 = \max_{\vb{x} \in S} R(\vb{x})$" value={fmt(mu1, 3)} color="var(--viz-5)" />
          <Readout label="$\mu_2 = \min_{\vb{x} \in S} R(\vb{x})$" value={fmt(mu2, 3)} color="var(--viz-1)" />
          <Readout label="$\lambda_2$" value={fmt(l2, 3)} color="var(--viz-3)" emphasis />
          <Readout label={(en ? `Angle between $\\vb{n}$ and $${bestName}$` : `Ángulo entre $\\vb{n}$ y $${bestName}$`)} value={deg(angBest)} />
          {angBest < 0.035 ? (
            <Callout tone="good">
              <RichText text={(en ? `Optimum: $S = ${bestName}^\\perp$ and ${mode === 'maxmin' ? '$\\min_S R$' : '$\\max_S R$'} $= ${fmt(value, 3).replace('−', '-')} = \\lambda_2$.` : `Óptimo: $S = ${bestName}^\\perp$ y ${mode === 'maxmin' ? '$\\min_S R$' : '$\\max_S R$'} $= ${fmt(value, 3).replace('−', '-')} = \\lambda_2$.`)} />
            </Callout>
          ) : (
            <Callout tone="info">
              <RichText text={mode === 'maxmin' ? (en ? `No plane achieves a minimum greater than $\\lambda_2$: now $\\mu_2 = ${fmt(mu2, 2).replace('−', '-')} \\le \\lambda_2$.` : `Ningún plano consigue un mínimo mayor que $\\lambda_2$: ahora $\\mu_2 = ${fmt(mu2, 2).replace('−', '-')} \\le \\lambda_2$.`) : (en ? `No plane achieves a maximum less than $\\lambda_2$: now $\\mu_1 = ${fmt(mu1, 2).replace('−', '-')} \\ge \\lambda_2$.` : `Ningún plano consigue un máximo menor que $\\lambda_2$: ahora $\\mu_1 = ${fmt(mu1, 2).replace('−', '-')} \\ge \\lambda_2$.`)} />
            </Callout>
          )}
        </>
      }
    >
      <div ref={ref} style={{ display: 'grid', gridTemplateColumns: narrow ? '1fr' : 'minmax(0, 1fr) minmax(0, 1.15fr)', gap: 16, alignItems: 'start' }}>
        <div>
          <div style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-2)', textAlign: 'center', marginBottom: 4 }}>
            <RichText text={mode === 'maxmin' ? (en ? 'Plane map: color $= \\min_{\\vb{x}\\in S} R(\\vb{x})$' : 'Mapa de planos: color $= \\min_{\\vb{x}\\in S} R(\\vb{x})$') : (en ? 'Plane map: color $= \\max_{\\vb{x}\\in S} R(\\vb{x})$' : 'Mapa de planos: color $= \\max_{\\vb{x}\\in S} R(\\vb{x})$')} />
          </div>
          {/* escala de color: la rampa secuencial se invierte en el tema oscuro, así que se muestra explícitamente */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, fontSize: 'var(--text-xs)', color: 'var(--ink-2)', marginBottom: 4 }}>
            <RichText text={mode === 'maxmin' ? '$\\lambda_3$' : '$\\lambda_2$'} />
            <span aria-hidden="true" style={{ width: 110, height: 9, borderRadius: 4, border: '1px solid var(--line-strong)', background: `linear-gradient(90deg, ${seq.slice(0, 6).join(', ')})` }} />
            <RichText text={mode === 'maxmin' ? '$\\lambda_2$' : '$\\lambda_1$'} />
          </div>
          <Plot x={[-1.08, 1.08]} y={[-1.08, 1.08]} height={narrow ? 300 : 340} grid={false} axes={false} ariaLabel={en ? "Map of planes through the origin colored by the minimum or maximum Rayleigh quotient" : "Mapa de planos por el origen coloreado por el mínimo o el máximo del cociente de Rayleigh"}>
            <HeatmapImage f={field} color={heat} resolution={narrow ? 90 : 120} />
            <Contours f={fieldC} levels={levels} color="var(--ink-3)" width={0.8} resolution={90} />
            <DiskMask />
            <Curve points={circlePts(1, 160)} color="var(--ink-2)" width={1.2} />
            {[0, 1, 2].map((i) => {
              const d = diskOf(Q[i]);
              const isBest = (mode === 'maxmin' && i === 2) || (mode === 'minmax' && i === 0);
              return (
                <g key={i}>
                  <PointMark at={d} r={isBest ? 6 : 4} color={['var(--viz-2)', 'var(--viz-3)', 'var(--viz-7)'][i]} hollow={!isBest} />
                  <Label at={d} tex={`\\vb{q}_${i + 1}`} offset={[8, -20]} size={12} />
                </g>
              );
            })}
            <Draggable
              value={p}
              onChange={setP}
              constrain={(q) => {
                const r = Math.hypot(q[0], q[1]);
                return r > 0.995 ? [(q[0] * 0.995) / r, (q[1] * 0.995) / r] : q;
              }}
              color="var(--viz-5)"
              label="\vb{n}"
              labelOffset={[10, 10]}
              name={en ? "plane normal" : "normal del plano"}
            />
          </Plot>
        </div>
        <div>
          <div style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-2)', textAlign: 'center', marginBottom: 4 }}>
            <RichText text={en ? "$R(\\vb{x})$ on the unit circle of $S = \\vb{n}^\\perp$ (angle $\\varphi$ in degrees)" : "$R(\\vb{x})$ en la circunferencia unidad de $S = \\vb{n}^\\perp$ (ángulo $\\varphi$ en grados)"} />
          </div>
          <Plot
            x={[0, 180]}
            y={[ylo, yhi]}
            equal={false}
            height={narrow ? 230 : 300}
            xStep={45}
            yStep={yhi - ylo > 5 ? 1 : 0.5}
            grid="major"
            margin={{ left: 34, bottom: 22, right: 12, top: 10 }}
            ariaLabel={en ? "Rayleigh quotient on the circle of the chosen plane" : "Cociente de Rayleigh sobre la circunferencia del plano elegido"}
          >
            <Segment from={[0, l1]} to={[180, l1]} color="var(--viz-2)" width={1.4} dashed />
            <Segment from={[0, l2]} to={[180, l2]} color="var(--viz-3)" width={2} dashed />
            <Segment from={[0, l3]} to={[180, l3]} color="var(--viz-7)" width={1.4} dashed />
            <Curve points={curve} color="var(--ink-2)" width={2.2} />
            <PointMark at={[phMax, mu1]} r={5} color="var(--viz-5)" />
            <PointMark at={[phMin, mu2]} r={5} color="var(--viz-1)" />
            <Label at={[180, l1]} tex="\lambda_1" offset={[-24, -20]} size={12} />
            <Label at={[180, l2]} tex="\lambda_2" offset={[-24, -20]} size={12} />
            <Label at={[180, l3]} tex="\lambda_3" offset={[-24, 2]} size={12} />
          </Plot>
          <div style={{ marginTop: 6 }}>
            <Legend
              items={[
                { label: (en ? '$R$ in $S$' : '$R$ en $S$'), color: 'var(--ink-2)', kind: 'line' },
                { label: (en ? '$\\mu_1$ (max in $S$)' : '$\\mu_1$ (máx en $S$)'), color: 'var(--viz-5)', kind: 'dot' },
                { label: (en ? '$\\mu_2$ (min in $S$)' : '$\\mu_2$ (mín en $S$)'), color: 'var(--viz-1)', kind: 'dot' },
                { label: '$\\lambda_1$', color: 'var(--viz-2)', kind: 'dash' },
                { label: '$\\lambda_2$', color: 'var(--viz-3)', kind: 'dash' },
                { label: '$\\lambda_3$', color: 'var(--viz-7)', kind: 'dash' },
              ]}
            />
          </div>
        </div>
      </div>
    </Widget>
  );
}
