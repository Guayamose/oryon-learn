import { useMemo, useState } from 'react';
import {
  Widget,
  Plot,
  Draggable,
  Curve,
  PointMark,
  Label,
  Segment,
  InfiniteLine,
  Arrow,
  Slider,
  Button,
  Readout,
  Callout,
  RichText,
  Legend,
  rng,
  type Vec2,
  type LegendItem,
} from '@/widgets/kit';
import { nf, sci, useMounted, useElementWidth } from './lib';

/*
  Rectas casi paralelas.
  Pregunta: ¿por qué un sistema 2x2 con rectas casi paralelas amplifica los errores, y cuánto?
  Las dos ecuaciones son rectas que se cortan con ángulo γ en la solución x. El lector perturba el lado derecho b dentro
  de un disco de radio ε (panel izquierdo): las rectas se desplazan y su corte recorre una elipse de semiejes ε/σ₂ y ε/σ₁,
  κ = σ₁/σ₂ = cot(γ/2) veces más larga que ancha. Las lecturas comparan el error relativo de la solución con el del dato
  y con la cota κ; dos botones colocan el peor y el mejor caso.
*/

const C1 = 'var(--viz-1)';
const C2 = 'var(--viz-8)';
const C_SOL = 'var(--viz-5)';
const N_CLOUD = 360;

// nube fija de puntos uniformes en el disco unidad
const CLOUD: Vec2[] = (() => {
  const r = rng(16);
  return Array.from({ length: N_CLOUD }, () => {
    const t = 2 * Math.PI * r.uniform();
    const rad = Math.sqrt(r.uniform());
    return [rad * Math.cos(t), rad * Math.sin(t)] as Vec2;
  });
})();

/** Interactivo de m02-l16: sensibilidad de Ax = b con rectas casi paralelas; la nube de soluciones es una elipse κ veces alargada. */
export default function RectasCasiParalelas({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const mounted = useMounted();
  return mounted ? <Inner locale={locale} /> : <div style={{ minHeight: 600 }} aria-busy="true" />;
}

function Inner({ locale }: { locale: 'es' | 'en' }) {
  const en = locale === 'en';
  const [gammaDeg, setGammaDeg] = useState(20);
  const [eps, setEps] = useState(0.15);
  const [x0, setX0] = useState<Vec2>([0.9, 0.7]);
  const [db, setDb] = useState<Vec2>([0.1, -0.1]);
  const [ref, width] = useElementWidth<HTMLDivElement>(640);
  const narrow = width < 560;

  const g = (gammaDeg * Math.PI) / 180;
  const s = Math.sin(g / 2);
  const c = Math.cos(g / 2);
  // filas de A: normales unitarias de las dos rectas (direcciones a ∓γ/2 de la horizontal)
  const n1: Vec2 = [s, c];
  const n2: Vec2 = [-s, c];
  const d1: Vec2 = [c, -s];
  const d2: Vec2 = [c, s];
  const sig1 = Math.SQRT2 * c;
  const sig2 = Math.SQRT2 * s;
  const kappa = c / s;
  const solve = (b: Vec2): Vec2 => [(b[0] - b[1]) / (2 * s), (b[0] + b[1]) / (2 * c)];
  const b0: Vec2 = [n1[0] * x0[0] + n1[1] * x0[1], n2[0] * x0[0] + n2[1] * x0[1]];
  const dbC = clampDisc(db, eps);
  const b1: Vec2 = [b0[0] + dbC[0], b0[1] + dbC[1]];
  const x1 = solve(b1);
  const dx: Vec2 = [x1[0] - x0[0], x1[1] - x0[1]];
  const relB = Math.hypot(...dbC) / Math.hypot(...b0);
  const relX = Math.hypot(...dx) / Math.hypot(...x0);
  const amp = relB > 0 ? relX / relB : 0;

  const cloud = useMemo(() => CLOUD.map((q) => solve([b0[0] + eps * q[0], b0[1] + eps * q[1]])), [gammaDeg, eps, x0[0], x0[1]]); // eslint-disable-line react-hooks/exhaustive-deps
  const ellipse: Vec2[] = Array.from({ length: 121 }, (_, i) => {
    const t = (2 * Math.PI * i) / 120;
    const e = solve([b0[0] + eps * Math.cos(t), b0[1] + eps * Math.sin(t)]);
    return e;
  });
  const discPts: Vec2[] = Array.from({ length: 121 }, (_, i) => [eps * Math.cos((2 * Math.PI * i) / 120), eps * Math.sin((2 * Math.PI * i) / 120)]);

  const worst = () => {
    // b a lo largo de u₁ = (1, 1)/√2 y δb a lo largo de u₂ = (1, −1)/√2
    setX0([0, 1]);
    setDb([eps / Math.SQRT2, -eps / Math.SQRT2]);
  };
  const best = () => {
    // b a lo largo de u₂ y δb a lo largo de u₁
    setX0([1, 0]);
    setDb([eps / Math.SQRT2, eps / Math.SQRT2]);
  };

  const legend: LegendItem[] = [
    { label: (en ? 'equation 1: $\\tilde{\\vb{a}}_1\\T\\vb{x} = b_1$' : 'ecuación 1: $\\tilde{\\vb{a}}_1\\T\\vb{x} = b_1$'), color: C1, kind: 'line' },
    { label: (en ? 'equation 2: $\\tilde{\\vb{a}}_2\\T\\vb{x} = b_2$' : 'ecuación 2: $\\tilde{\\vb{a}}_2\\T\\vb{x} = b_2$'), color: C2, kind: 'line' },
    { label: (en ? 'with $\\vb{b} + \\delta\\vb{b}$' : 'con $\\vb{b} + \\delta\\vb{b}$'), color: 'var(--ink-3)', kind: 'dash' },
    { label: (en ? 'possible solutions' : 'soluciones posibles'), color: C_SOL, kind: 'dot' },
  ];

  const domX: [number, number] = narrow ? [-1.9, 1.9] : [-2.3, 2.3];
  const tone = kappa > 20 ? 'warn' : 'info';

  return (
    <Widget
      locale={locale}
      hint={en ? "Drag the perturbation $\\delta\\vb{b}$ within the data disk and the solution $\\vb{x}$ in the line plane. Close the angle between the lines and watch the cloud stretch." : "Arrastra la perturbación $\\delta\\vb{b}$ dentro del disco de datos y la solución $\\vb{x}$ en el plano de las rectas. Cierra el ángulo entre las rectas y mira cómo se estira la nube."}
      onReset={() => {
        setGammaDeg(20);
        setEps(0.15);
        setX0([0.9, 0.7]);
        setDb([0.1, -0.1]);
      }}
      controls={
        <>
          <Slider label={en ? "Angle between lines $\\gamma$" : "Ángulo entre rectas $\\gamma$"} value={gammaDeg} min={1.5} max={90} step={0.5} onChange={setGammaDeg} format={(v) => `${v.toFixed(1)}°`} />
          <Slider label={en ? "Disk radius $\\varepsilon$" : "Radio del disco $\\varepsilon$"} value={eps} min={0.02} max={0.3} step={0.005} onChange={setEps} format={(v) => v.toFixed(3)} />
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <Button onClick={worst} variant="primary">
              {en ? 'Worst case' : 'Peor caso'}
            </Button>
            <Button onClick={best}>{en ? 'Best case' : 'Mejor caso'}</Button>
          </div>
        </>
      }
      readouts={
        <>
          <Readout label="$\kappa(\mat{A}) = \sigma_1/\sigma_2 = \cot(\gamma/2)$" value={sci(kappa, 2)} color={C_SOL} emphasis />
          <Readout label="$\sigma_1,\ \sigma_2$" value={`${nf(sig1, 3)}, ${nf(sig2, 3)}`} />
          <Readout label={en ? "relative data error $\\norm{\\delta\\vb{b}}/\\norm{\\vb{b}}$" : "error relativo del dato $\\norm{\\delta\\vb{b}}/\\norm{\\vb{b}}$"} value={sci(relB, 2)} />
          <Readout label={en ? "relative solution error $\\norm{\\delta\\vb{x}}/\\norm{\\vb{x}}$" : "error relativo de la solución $\\norm{\\delta\\vb{x}}/\\norm{\\vb{x}}$"} value={sci(relX, 2)} />
          <Readout label={en ? "amplification (ratio of the two)" : "amplificación (cociente de los dos)"} value={nf(amp, 2)} emphasis />
          <Readout label={en ? "theoretical bound $\\kappa$" : "cota teórica $\\kappa$"} value={nf(kappa, 2)} />
          <Callout tone={tone}>
            <RichText
              text={
                amp > 0.97 * kappa
                  ? (en ? 'Worst case: $\\vb{b}$ points along $\\vb{u}_1$ (the direction stretched most by $\\mat{A}$) and $\\delta\\vb{b}$ along $\\vb{u}_2$ (the least stretched). The $\\kappa$ bound is attained with equality.' : 'Peor caso: $\\vb{b}$ apunta según $\\vb{u}_1$ (la dirección que $\\mat{A}$ más estira) y $\\delta\\vb{b}$ según $\\vb{u}_2$ (la que menos). La cota $\\kappa$ se alcanza con igualdad.')
                  : kappa > 20
                    ? (en ? 'Nearly parallel lines: moving one slightly shifts their intersection far along them. The ellipse measures $\\varepsilon/\\sigma_2$ by $\\varepsilon/\\sigma_1$.' : 'Rectas casi paralelas: desplazar una recta un poco mueve el corte mucho a lo largo de ellas. La elipse mide $\\varepsilon/\\sigma_2$ por $\\varepsilon/\\sigma_1$.')
                    : (en ? 'The solution cloud is the image of the disk under $\\mat{A}\\inv$: an ellipse with semiaxes $\\varepsilon/\\sigma_2$ and $\\varepsilon/\\sigma_1$, with ratio $\\kappa$.' : 'La nube de soluciones es la imagen del disco por $\\mat{A}\\inv$: una elipse con semiejes $\\varepsilon/\\sigma_2$ y $\\varepsilon/\\sigma_1$, cociente $\\kappa$.')
              }
            />
          </Callout>
        </>
      }
    >
      <div ref={ref}>
        <div style={{ padding: '0 2px 6px' }}>
          <Legend items={legend} />
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 0.42fr) minmax(0, 1fr)', gap: 12, alignItems: 'start' }}>
          <div style={{ minWidth: 0, maxWidth: narrow ? 260 : undefined, margin: narrow ? '0 auto' : undefined, width: '100%' }}>
            <div style={{ fontSize: '0.8rem', color: 'var(--ink-2)', padding: '0 4px 4px' }}>
              <RichText text={en ? "Data: perturbation $\\delta\\vb{b}$ within the disk of radius $\\varepsilon$" : "Datos: perturbación $\\delta\\vb{b}$ en el disco de radio $\\varepsilon$"} />
            </div>
            <Plot x={[-1.3 * eps, 1.3 * eps]} y={[-1.3 * eps, 1.3 * eps]} height={narrow ? 220 : 240} ticks={false} grid={false} ariaLabel={en ? "Right-hand-side perturbation disk" : "Disco de perturbaciones del lado derecho"}>
              {CLOUD.map((q, i) => (
                <PointMark key={i} at={[eps * q[0], eps * q[1]]} r={1.6} color={C_SOL} />
              ))}
              <Curve points={discPts} color="var(--ink-2)" width={1.5} />
              <Arrow to={dbC} color="var(--ink)" width={2} />
              <Draggable value={dbC} onChange={(v) => setDb(clampDisc(v, eps))} color="var(--ink)" r={6} name={en ? "perturbation delta b" : "perturbación delta b"} />
              <Label at={dbC} tex="\delta\vb{b}" offset={[dbC[0] >= 0 ? 14 : -36, dbC[1] >= 0 ? -26 : 8]} size={13} />
            </Plot>
          </div>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: '0.8rem', color: 'var(--ink-2)', padding: '0 4px 4px' }}>
              <RichText text={en ? "Solutions: intersection of the lines" : "Soluciones: el corte de las rectas"} />
            </div>
            <Plot x={domX} y={[-0.9, 1.9]} height={narrow ? 300 : 360} ticks={false} grid="major" xStep={1} yStep={1} ariaLabel={en ? "The system's two lines and the solution cloud" : "Las dos rectas del sistema y la nube de soluciones"}>
              {cloud.map((q, i) => (
                <PointMark key={i} at={q} r={1.6} color={C_SOL} />
              ))}
              <Curve points={ellipse} color={C_SOL} width={1.4} />
              <InfiniteLine point={x0} direction={d1} color={C1} width={2} />
              <InfiniteLine point={x0} direction={d2} color={C2} width={2} />
              <InfiniteLine point={[x0[0] + (dbC[0] * n1[0]), x0[1] + (dbC[0] * n1[1])]} direction={d1} color={C1} width={1.3} dashed />
              <InfiniteLine point={[x0[0] + (dbC[1] * n2[0]), x0[1] + (dbC[1] * n2[1])]} direction={d2} color={C2} width={1.3} dashed />
              <Segment from={x0} to={x1} color="var(--ink)" width={1.6} />
              <PointMark at={x1} r={5} color={C_SOL} />
              <Label at={x1} tex="\vb{x} + \delta\vb{x}" offset={[x1[0] >= x0[0] ? 8 : -70, -26]} size={13} />
              <Draggable value={x0} onChange={(v) => setX0([clampV(v[0], domX[0] + 0.3, domX[1] - 0.3), clampV(v[1], -0.7, 1.7)])} color="var(--ink)" r={6} name={en ? "solution x" : "solución x"} />
              <Label at={x0} tex="\vb{x}" offset={[-14, 16]} size={13} />
            </Plot>
          </div>
        </div>
      </div>
    </Widget>
  );
}

function clampDisc(v: Vec2, r: number): Vec2 {
  const n = Math.hypot(v[0], v[1]);
  return n > r ? [(v[0] * r) / n, (v[1] * r) / n] : v;
}
const clampV = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));
