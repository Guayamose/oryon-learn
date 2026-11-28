import { useMemo, useState } from 'react';
import {
  Widget,
  Plot,
  Segment,
  InfiniteLine,
  Polygon,
  PointMark,
  Curve,
  Label,
  Slider,
  Readout,
  Callout,
  RichText,
  Legend,
  Toggle,
  Button,
  ControlGroup,
  rng,
  fmt,
  type Vec2,
} from '@/widgets/kit';
import { useMounted, useElementWidth, eigSym2, circlePts } from './lib';

/*
  Autovalores firmes, autovectores frágiles.
  Pregunta: si perturbo una simétrica con ruido de tamaño ε, ¿cuánto se mueven sus autovalores y sus autovectores?
  A = Q diag(1 + g/2, 1 − g/2) Qᵀ y 60 perturbaciones simétricas con ‖E‖₂ = ε exactamente. Los autovalores
  perturbados caen siempre dentro de las bandas de Weyl [λᵢ − ε, λᵢ + ε]; el autovector principal gira un ángulo que
  depende de ε/g: como mucho ½·arcsen(2ε/g) en 2D (cuña sombreada) y nunca más que la cota de Davis-Kahan
  sen θ ≤ 2ε/g. Con g < 2ε puede girar 90°.
*/

const PHI0 = (20 * Math.PI) / 180;
const C0 = 1;
const K = 60;
const DEF = { g: 0.8, eps: 0.12 };

function rotSym(a: number, b: number, c: number, phi: number) {
  // R(phi) [[a, b], [b, c]] R(phi)ᵀ
  const co = Math.cos(phi);
  const si = Math.sin(phi);
  const r00 = co * co * a - 2 * co * si * b + si * si * c;
  const r01 = co * si * (a - c) + (co * co - si * si) * b;
  const r11 = si * si * a + 2 * co * si * b + co * co * c;
  return { a: r00, b: r01, c: r11 };
}

/** Ángulo (en [0, π/2]) entre dos rectas por el origen de direcciones unitarias u y v. */
const lineAngle = (u: Vec2, v: Vec2) => Math.acos(Math.min(1, Math.abs(u[0] * v[0] + u[1] * v[1])));

/** Peor giro posible del autovector principal en 2D con ‖E‖₂ ≤ ε y hueco g. */
const worstAngle = (g: number, eps: number) => (2 * eps >= g ? Math.PI / 2 : 0.5 * Math.asin((2 * eps) / g));
/** Cota de Davis-Kahan (variante de Yu, Wang y Samworth): sen θ ≤ 2ε/g. */
const dkAngle = (g: number, eps: number) => (g <= 2 * eps ? Math.PI / 2 : Math.asin((2 * eps) / g));

/**
 * Interactivo de m02-l12: perturbación de una simétrica 2x2. Bandas de Weyl para los autovalores y giro de los
 * autovectores frente al hueco espectral, con el peor caso exacto y la cota de Davis-Kahan.
 */
export default function SensibilidadEspectral({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const mounted = useMounted();
  return mounted ? <Inner locale={locale} /> : <div style={{ minHeight: 640 }} aria-busy="true" />;
}

function Inner({ locale }: { locale: 'es' | 'en' }) {
  const en = locale === 'en';
  const [g, setG] = useState(DEF.g);
  const [eps, setEps] = useState(DEF.eps);
  const [seed, setSeed] = useState(7);
  const [worst, setWorst] = useState(true);
  const [ref, w] = useElementWidth<HTMLDivElement>(680);
  const narrow = w < 600;

  const l1 = C0 + g / 2;
  const l2 = C0 - g / 2;
  const q1: Vec2 = [Math.cos(PHI0), Math.sin(PHI0)];
  const q2: Vec2 = [-q1[1], q1[0]];

  // perturbaciones de norma ε: E = ε R(ψ) diag(1, σ) R(ψ)ᵀ con σ ∈ [−1, 1]
  const shapes = useMemo(() => {
    const r = rng(seed);
    return Array.from({ length: K }, () => ({ psi: r.uniform() * Math.PI, sigma: -1 + 2 * r.uniform(), sgn: r.uniform() < 0.5 ? -1 : 1 }));
  }, [seed]);

  const samples = useMemo(() => {
    const base = rotSym(l1, 0, l2, PHI0);
    const out = shapes.map(({ psi, sigma, sgn }) => {
      const E = rotSym(sgn * eps, 0, sgn * eps * sigma, psi);
      const ee = eigSym2(base.a + E.a, base.b + E.b, base.c + E.c);
      return { l1: ee.l1, l2: ee.l2, q1: ee.q1, worst: false };
    });
    if (worst) {
      // peor caso en la base propia: E = [[−a, b], [b, a]]
      const aa = 2 * eps >= g ? eps : (2 * eps * eps) / Math.max(g, 1e-12);
      const bb = 2 * eps >= g ? 0 : eps * Math.sqrt(Math.max(0, 1 - ((2 * eps) / g) ** 2));
      const E = rotSym(-aa, bb, aa, PHI0);
      const ee = eigSym2(base.a + E.a, base.b + E.b, base.c + E.c);
      out.push({ l1: ee.l1, l2: ee.l2, q1: ee.q1, worst: true });
    }
    return out;
  }, [shapes, eps, g, l1, l2, worst]);

  const maxShift = Math.max(...samples.map((s) => Math.max(Math.abs(s.l1 - l1), Math.abs(s.l2 - l2))));
  const angles = samples.map((s) => lineAngle(s.q1, q1));
  const maxAng = Math.max(...angles);
  const wa = worstAngle(g, eps);
  const dk = dkAngle(g, eps);

  // cuña del peor caso alrededor de ±q1
  const wedge = (half: number, sign: 1 | -1): Vec2[] => {
    const pts: Vec2[] = [[0, 0]];
    const base = PHI0 + (sign < 0 ? Math.PI : 0);
    const h = Math.min(half, Math.PI / 2);
    for (let i = 0; i <= 40; i++) {
      const t = base - h + (2 * h * i) / 40;
      pts.push([1.15 * Math.cos(t), 1.15 * Math.sin(t)]);
    }
    return pts;
  };
  const dkEdge = (sign: 1 | -1, side: 1 | -1): Vec2 => {
    const t = PHI0 + side * Math.min(dk, Math.PI / 2);
    return [sign * 1.22 * Math.cos(t), sign * 1.22 * Math.sin(t)];
  };

  // curvas ángulo frente al hueco
  const gs = useMemo(() => Array.from({ length: 200 }, (_, i) => 0.01 + (2 * i) / 199), []);
  const curveWorst = gs.map((gg) => [gg, (worstAngle(gg, eps) * 180) / Math.PI] as Vec2);
  const curveDK = gs.map((gg) => [gg, (dkAngle(gg, eps) * 180) / Math.PI] as Vec2);

  const jitter = (i: number) => ((i * 0.6180339887) % 1) * 0.3 - 0.15;
  const xr: [number, number] = [-0.75, 2.75];

  return (
    <Widget
      locale={locale}
      layout="bottom"
      hint={en ? "Lower the gap $g$ with fixed $\\varepsilon$: eigenvalues stay within their bands, but eigenvectors fan out. Press “New perturbations” for another sample." : "Baja el hueco $g$ con $\\varepsilon$ fijo: los autovalores siguen dentro de sus bandas, pero los autovectores se abren en abanico. Pulsa «Nuevas perturbaciones» para otra muestra."}
      onReset={() => {
        setG(DEF.g);
        setEps(DEF.eps);
        setSeed(7);
        setWorst(true);
      }}
      controls={
        <>
          <ControlGroup title={en ? "Matrix and noise" : "Matriz y ruido"}>
            <Slider label={en ? "Spectral gap $g = \\lambda_1 - \\lambda_2$" : "Hueco espectral $g = \\lambda_1 - \\lambda_2$"} value={g} min={0} max={2} step={0.01} onChange={setG} />
            <Slider label={en ? "Noise size $\\varepsilon = \\norm{\\mat{E}}_2$" : "Tamaño del ruido $\\varepsilon = \\norm{\\mat{E}}_2$"} value={eps} min={0} max={0.6} step={0.005} onChange={setEps} color="var(--viz-8)" format={(v) => v.toFixed(3)} />
          </ControlGroup>
          <ControlGroup title={en ? "Samples" : "Muestras"}>
            <Toggle label={en ? "Include the worst-case perturbation" : "Incluir la perturbación del peor caso"} checked={worst} onChange={setWorst} />
            <Button onClick={() => setSeed((s) => s + 1)}>{en ? "New perturbations" : "Nuevas perturbaciones"}</Button>
          </ControlGroup>
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Max. observed $\\abs{\\hat\\lambda_i - \\lambda_i}$" : "Máx. $\\abs{\\hat\\lambda_i - \\lambda_i}$ observado"} value={fmt(maxShift, 3)} />
          <Readout label={en ? "Weyl bound $\\varepsilon$" : "Cota de Weyl $\\varepsilon$"} value={fmt(eps, 3)} emphasis />
          <Readout label={en ? "Max. observed rotation of $\\hat{\\vb{q}}_1$" : "Máx. giro de $\\hat{\\vb{q}}_1$ observado"} value={`${fmt((maxAng * 180) / Math.PI, 1)}°`} color="var(--viz-2)" />
          <Readout label={en ? "Exact worst case $\\tfrac12\\arcsin(2\\varepsilon/g)$" : "Peor caso exacto $\\tfrac12\\arcsin(2\\varepsilon/g)$"} value={`${fmt((wa * 180) / Math.PI, 1)}°`} />
          <Readout label="Davis-Kahan: $\arcsin(2\varepsilon/g)$" value={`${fmt((dk * 180) / Math.PI, 1)}°`} />
          {2 * eps >= g ? (
            <Callout tone="warn">
              <RichText text={en ? "$g \\le 2\\varepsilon$: noise can swap eigenvalues, and the principal eigenvector can end up in any direction." : "$g \\le 2\\varepsilon$: el ruido puede intercambiar los autovalores, y el autovector principal puede acabar en cualquier dirección."} />
            </Callout>
          ) : (
            <Callout tone="info">
              <RichText text={(en ? `Eigenvalues move by at most $\\varepsilon$, whatever $g$. Eigenvectors rotate on the order of $\\varepsilon/g = ${fmt(eps / Math.max(g, 1e-9), 2)}$ radians.` : `Autovalores: se mueven como mucho $\\varepsilon$, sea cual sea $g$. Autovectores: giran del orden de $\\varepsilon/g = ${fmt(eps / Math.max(g, 1e-9), 2)}$ radianes.`)} />
            </Callout>
          )}
        </>
      }
    >
      <div ref={ref} style={{ display: 'grid', gridTemplateColumns: narrow ? '1fr' : 'minmax(0, 1.2fr) minmax(0, 1fr)', gap: 16, alignItems: 'start' }}>
        <div>
          <div style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-2)', textAlign: 'center', marginBottom: 2 }}>
            <RichText text={en ? "Eigenvalues of $\\mat{A} + \\mat{E}$ and Weyl bands $[\\lambda_i - \\varepsilon, \\lambda_i + \\varepsilon]$" : "Autovalores de $\\mat{A} + \\mat{E}$ y bandas de Weyl $[\\lambda_i - \\varepsilon, \\lambda_i + \\varepsilon]$"} />
          </div>
          <Plot x={xr} y={[-0.32, 1.02]} equal={false} height={150} grid={false} axes={false} margin={{ left: 10, right: 10, bottom: 4, top: 6 }} ariaLabel={en ? "Perturbed eigenvalues within Weyl bands" : "Autovalores perturbados dentro de las bandas de Weyl"}>
            <Segment from={[xr[0], -0.02]} to={[xr[1], -0.02]} color="var(--viz-axis)" width={1} />
            {[-0.5, 0, 0.5, 1, 1.5, 2, 2.5].map((t) => (
              <g key={t}>
                <Segment from={[t, -0.02]} to={[t, -0.07]} color="var(--viz-axis)" width={1} />
                <Label at={[t, -0.07]} text={fmt(t, t % 1 === 0 ? 0 : 1)} offset={[-8, 2]} size={11} color="var(--ink-3)" />
              </g>
            ))}
            <Polygon points={[[l1 - eps, 0.55], [l1 + eps, 0.55], [l1 + eps, 0.97], [l1 - eps, 0.97]]} fill="var(--viz-2)" fillOpacity={0.16} />
            <Polygon points={[[l2 - eps, 0.06], [l2 + eps, 0.06], [l2 + eps, 0.48], [l2 - eps, 0.48]]} fill="var(--viz-3)" fillOpacity={0.16} />
            <Segment from={[l1, 0.55]} to={[l1, 0.97]} color="var(--viz-2)" width={2} />
            <Segment from={[l2, 0.06]} to={[l2, 0.48]} color="var(--viz-3)" width={2} />
            {samples.map((s, i) => (
              <g key={i}>
                <PointMark at={[s.l1, 0.76 + jitter(i) * 0.9]} r={s.worst ? 4.5 : 2.6} color="var(--viz-2)" hollow={s.worst} />
                <PointMark at={[s.l2, 0.27 + jitter(i) * 0.9]} r={s.worst ? 4.5 : 2.6} color="var(--viz-3)" hollow={s.worst} />
              </g>
            ))}
            <Label at={[l1 + eps, 0.76]} tex="\lambda_1" offset={[6, -9]} size={12} />
            <Label at={[l2 + eps, 0.27]} tex="\lambda_2" offset={[6, -9]} size={12} />
          </Plot>
          <div style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-2)', textAlign: 'center', margin: '10px 0 2px' }}>
            <RichText text={en ? "Maximum rotation of $\\hat{\\vb{q}}_1$ (degrees) versus gap $g$, at the current $\\varepsilon$" : "Giro máximo de $\\hat{\\vb{q}}_1$ (grados) según el hueco $g$, con el $\\varepsilon$ actual"} />
          </div>
          <Plot x={[0, 2]} y={[0, 95]} equal={false} height={narrow ? 170 : 186} xStep={0.5} yStep={30} grid="major" margin={{ left: 30, right: 10, bottom: 22, top: 6 }} ariaLabel={en ? "Maximum angle versus spectral gap" : "Ángulo máximo frente al hueco espectral"}>
            <Curve points={curveDK} color="var(--ink-3)" width={1.8} dashed />
            <Curve points={curveWorst} color="var(--viz-2)" width={2.2} />
            <Segment from={[g, 0]} to={[g, 95]} color="var(--ink-3)" width={1} />
            <PointMark at={[g, (maxAng * 180) / Math.PI]} r={5} color="var(--viz-2)" />
          </Plot>
          <div style={{ marginTop: 4 }}>
            <Legend
              items={[
                { label: (en ? 'exact worst case' : 'peor caso exacto'), color: 'var(--viz-2)', kind: 'line' },
                { label: (en ? 'Davis-Kahan bound' : 'cota de Davis-Kahan'), color: 'var(--ink-3)', kind: 'dash' },
                { label: (en ? 'maximum observed' : 'máximo observado'), color: 'var(--viz-2)', kind: 'dot' },
              ]}
            />
          </div>
        </div>
        <div>
          <div style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-2)', textAlign: 'center', marginBottom: 2 }}>
            <RichText text={en ? "Principal eigenvector: exact $\\vb{q}_1$ and perturbed $\\hat{\\vb{q}}_1$" : "Autovector principal: exacto $\\vb{q}_1$ y perturbados $\\hat{\\vb{q}}_1$"} />
          </div>
          <Plot x={[-1.3, 1.3]} y={[-1.3, 1.3]} height={narrow ? 280 : 330} grid="major" ticks={false} ariaLabel={en ? "Directions of the perturbed principal eigenvector" : "Direcciones del autovector principal perturbado"}>
            <Curve points={circlePts(1, 140)} color="var(--ink-3)" width={1} dashed />
            <Polygon points={wedge(wa, 1)} fill="var(--viz-2)" fillOpacity={0.12} />
            <Polygon points={wedge(wa, -1)} fill="var(--viz-2)" fillOpacity={0.12} />
            {dk < Math.PI / 2 && (
              <>
                <Segment from={[0, 0]} to={dkEdge(1, 1)} color="var(--ink-3)" width={1.2} dashed />
                <Segment from={[0, 0]} to={dkEdge(1, -1)} color="var(--ink-3)" width={1.2} dashed />
                <Segment from={[0, 0]} to={dkEdge(-1, 1)} color="var(--ink-3)" width={1.2} dashed />
                <Segment from={[0, 0]} to={dkEdge(-1, -1)} color="var(--ink-3)" width={1.2} dashed />
              </>
            )}
            <InfiniteLine point={[0, 0]} direction={q2} color="var(--viz-3)" width={1.2} opacity={0.6} />
            {samples.map((s, i) => (
              <Segment key={i} from={[-s.q1[0], -s.q1[1]]} to={s.q1} color="var(--viz-2)" width={s.worst ? 2 : 1} opacity={s.worst ? 0.95 : 0.35} dashed={s.worst} />
            ))}
            <Segment from={[-q1[0] * 1.18, -q1[1] * 1.18]} to={[q1[0] * 1.18, q1[1] * 1.18]} color="var(--ink)" width={2.4} />
            <Label at={[q1[0] * 1.18, q1[1] * 1.18]} tex="\vb{q}_1" offset={[-26, -22]} size={13} />
            <Label at={[q2[0] * 1.05, q2[1] * 1.05]} tex="\vb{q}_2" offset={[6, -6]} size={12} />
          </Plot>
          <div style={{ marginTop: 4 }}>
            <Legend
              items={[
                { label: (en ? 'exact $\\vb{q}_1$' : '$\\vb{q}_1$ exacto'), color: 'var(--ink)', kind: 'line' },
                { label: (en ? '$\\hat{\\vb{q}}_1$ with noise' : '$\\hat{\\vb{q}}_1$ con ruido'), color: 'var(--viz-2)', kind: 'line' },
                { label: (en ? 'worst-case wedge' : 'cuña del peor caso'), color: 'var(--viz-2)', kind: 'area' },
                { label: 'Davis-Kahan', color: 'var(--ink-3)', kind: 'dash' },
              ]}
            />
          </div>
        </div>
      </div>
    </Widget>
  );
}
