import { useMemo, useState } from 'react';
import {
  Widget,
  Plot,
  Curve,
  PointMark,
  Label,
  Slider,
  Button,
  Readout,
  LiveTex,
  Callout,
  RichText,
  Legend,
  LineChart,
  type Vec2,
  type Mat2,
  type LegendItem,
} from '@/widgets/kit';
import { rot, mul2, diag2, tr2, allNorms2, nf, tx, deg, useMounted, useElementWidth, useAnimatedValue } from './lib';

/*
  Normas que no ven los giros.
  Pregunta: ¿qué normas de matrices dependen solo de los valores singulares, y qué significa eso?
  A = Rot(φ) diag(σ₁, σ₂) Rot(θ)ᵀ. El lector fija σ₁, σ₂ y gira la entrada (θ) y la salida (φ). Las tres normas de Schatten
  (espectral, Frobenius, nuclear) se quedan quietas; ‖A‖₁, ‖A‖∞ y el máximo de las entradas oscilan. A la izquierda, el plano
  de los valores singulares con las bolas ℓ∞, ℓ2, ℓ1 (y ℓp) que pasan por (σ₁, σ₂): su orden es el de las normas.
*/

const C_SPEC = 'var(--viz-1)';
const C_FROB = 'var(--viz-6)';
const C_NUC = 'var(--viz-5)';
const C_ONE = 'var(--viz-2)';
const C_INF = 'var(--viz-7)';
const C_MAX = 'var(--viz-8)';
const P_INF = 11;

const ballP = (p: number, radius: number, n = 200): Vec2[] =>
  Array.from({ length: n + 1 }, (_, i) => {
    const t = (2 * Math.PI * i) / n;
    const c = Math.cos(t);
    const s = Math.sin(t);
    const nn = p >= P_INF ? Math.max(Math.abs(c), Math.abs(s)) : (Math.abs(c) ** p + Math.abs(s) ** p) ** (1 / p);
    return [(radius * c) / nn, (radius * s) / nn] as Vec2;
  });

const schatten = (s1: number, s2: number, p: number) => (p >= P_INF ? Math.max(s1, s2) : (s1 ** p + s2 ** p) ** (1 / p));

/** Interactivo de m02-l16: invariancia unitaria de las normas de Schatten frente a ‖·‖₁, ‖·‖∞ y el máximo de las entradas. */
export default function NormasInvariantes() {
  const mounted = useMounted();
  return mounted ? <Inner /> : <div style={{ minHeight: 640 }} aria-busy="true" />;
}

function Inner() {
  const [s1, setS1] = useState(1.4);
  const [s2, setS2] = useState(0.6);
  const [phi, setPhi] = useState(0.5);
  const [theta, setTheta, animTheta] = useAnimatedValue(0.3);
  const [p, setP] = useState(3);
  const [spinning, setSpinning] = useState(false);
  const [ref, width] = useElementWidth<HTMLDivElement>(640);
  const narrow = width < 560;

  const build = (th: number): Mat2 => mul2(mul2(rot(phi), diag2(s1, s2)), tr2(rot(th)));
  const A = build(theta);
  const N = allNorms2(A);
  const Sp = schatten(N.s1, N.s2, p);
  const pTex = p >= P_INF ? '\\infty' : p.toFixed(1);

  const series = useMemo(() => {
    const ths = Array.from({ length: 181 }, (_, i) => (i * Math.PI) / 180);
    const rows = ths.map((th) => ({ d: (th * 180) / Math.PI, n: allNorms2(mul2(mul2(rot(phi), diag2(s1, s2)), tr2(rot(th)))) }));
    return [
      { name: 'espectral', color: C_SPEC, points: rows.map((r) => [r.d, r.n.spec] as [number, number]) },
      { name: 'Frobenius', color: C_FROB, points: rows.map((r) => [r.d, r.n.frob] as [number, number]) },
      { name: 'nuclear', color: C_NUC, points: rows.map((r) => [r.d, r.n.nuc] as [number, number]) },
      { name: 'inducida ℓ₁', color: C_ONE, dashed: true, points: rows.map((r) => [r.d, r.n.one] as [number, number]) },
      { name: 'inducida ℓ∞', color: C_INF, dashed: true, points: rows.map((r) => [r.d, r.n.inf] as [number, number]) },
      { name: 'máx. |aᵢⱼ|', color: C_MAX, dashed: true, points: rows.map((r) => [r.d, r.n.maxEntry] as [number, number]) },
    ];
  }, [s1, s2, phi]);
  const yMax = Math.max(0.5, ...series.flatMap((s) => s.points.map((q) => q[1]))) * 1.08;

  const spin = () => {
    setSpinning(true);
    setTheta(0);
    animTheta(Math.PI, 3200, () => setSpinning(false));
  };

  const lim = Math.max(1.2, N.nuc * 1.18);
  const legendPlane: LegendItem[] = [
    { label: 'bola $\\ell_\\infty$ (espectral)', color: C_SPEC, kind: 'line' },
    { label: 'bola $\\ell_2$ (Frobenius)', color: C_FROB, kind: 'line' },
    { label: 'bola $\\ell_1$ (nuclear)', color: C_NUC, kind: 'line' },
    { label: `bola $\\ell_{${pTex}}$`, color: 'var(--ink-2)', kind: 'dash' },
  ];

  return (
    <Widget
      hint="Fija los valores singulares y gira la entrada ($\theta$) o la salida ($\varphi$). Pulsa «Girar la entrada» y mira qué curvas se mueven."
      onReset={() => {
        setS1(1.4);
        setS2(0.6);
        setPhi(0.5);
        setTheta(0.3);
        setP(3);
      }}
      controls={
        <>
          <Slider
            label="$\sigma_1$"
            value={s1}
            min={0.1}
            max={1.6}
            step={0.01}
            onChange={(v) => {
              setS1(v);
              setS2((q) => Math.min(q, v));
            }}
            format={(v) => v.toFixed(2)}
          />
          <Slider label="$\sigma_2$ (como mucho $\sigma_1$)" value={s2} min={0} max={1.6} step={0.01} onChange={(v) => setS2(Math.min(v, s1))} format={(v) => v.toFixed(2)} />
          <Slider label="Giro de entrada $\theta$ ($\mat{V}$)" value={theta} min={0} max={Math.PI} step={0.01} onChange={setTheta} format={(v) => `${deg(v).toFixed(0)}°`} />
          <Slider label="Giro de salida $\varphi$ ($\mat{U}$)" value={phi} min={0} max={Math.PI} step={0.01} onChange={setPhi} format={(v) => `${deg(v).toFixed(0)}°`} />
          <Slider label="Schatten $p$" value={p} min={1} max={P_INF} step={0.1} onChange={setP} format={(v) => (v >= P_INF ? '∞' : v.toFixed(1))} />
          <div>
            <Button onClick={spin} variant="primary" disabled={spinning}>
              Girar la entrada
            </Button>
          </div>
        </>
      }
      readouts={
        <>
          <LiveTex tex={`\\mat{A} = \\begin{bmatrix} ${tx(A[0][0])} & ${tx(A[0][1])} \\\\ ${tx(A[1][0])} & ${tx(A[1][1])} \\end{bmatrix}`} />
          <Readout label="$\norm{\mat{A}}_2 = \sigma_1$" value={nf(N.spec, 3)} color={C_SPEC} />
          <Readout label="$\norm{\mat{A}}_F = \sqrt{\sigma_1^2 + \sigma_2^2}$" value={nf(N.frob, 3)} color={C_FROB} />
          <Readout label="$\norm{\mat{A}}_* = \sigma_1 + \sigma_2$" value={nf(N.nuc, 3)} color={C_NUC} />
          <Readout label={`$\\norm{\\mat{A}}_{S_{${pTex}}}$`} value={nf(Sp, 3)} />
          <Readout label="$\norm{\mat{A}}_1$" value={nf(N.one, 3)} color={C_ONE} />
          <Readout label="$\norm{\mat{A}}_\infty$" value={nf(N.inf, 3)} color={C_INF} />
          <Readout label="$\max_{ij}\abs{a_{ij}}$" value={nf(N.maxEntry, 3)} color={C_MAX} />
          <Callout tone={N.s2 < 0.02 ? 'warn' : 'info'}>
            <RichText
              text={
                N.s2 < 0.02
                  ? 'Rango 1: las tres bolas pasan por un vértice común y $\\norm{\\mat{A}}_2 = \\norm{\\mat{A}}_F = \\norm{\\mat{A}}_*$. La desigualdad $\\norm{\\mat{A}}_F \\le \\sqrt{r}\\,\\norm{\\mat{A}}_2$ se cumple con igualdad.'
                  : 'Las normas de Schatten solo ven $(\\sigma_1, \\sigma_2)$: ningún giro las cambia. Las otras tres miden la matriz en una base concreta y oscilan al girarla.'
              }
            />
          </Callout>
        </>
      }
    >
      <div ref={ref} style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 0.85fr) minmax(0, 1.15fr)', gap: 14 }}>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontSize: '0.8rem', color: 'var(--ink-2)', padding: '0 4px 4px' }}>
            <RichText text="Plano de los valores singulares: bolas que pasan por $(\sigma_1, \sigma_2)$" />
          </div>
          <Plot x={[-lim, lim]} y={[-lim, lim]} height={narrow ? 300 : 300} ticks={false} grid="major" xStep={1} yStep={1} ariaLabel="Bolas l1, l2 y l-infinito en el plano de los valores singulares">
            <Curve points={ballP(P_INF, N.spec)} color={C_SPEC} width={2} />
            <Curve points={ballP(2, N.frob)} color={C_FROB} width={2} />
            <Curve points={ballP(1, N.nuc)} color={C_NUC} width={2} />
            {p > 1.05 && Math.abs(p - 2) > 0.05 && p < P_INF && <Curve points={ballP(p, Sp)} color="var(--ink-2)" width={1.3} dashed />}
            <PointMark at={[N.s1, N.s2]} r={5} color="var(--ink)" />
            <Label at={[N.s1, N.s2]} tex="(\sigma_1, \sigma_2)" offset={[42, -14]} size={12} />
            <Label at={[lim, 0]} tex="\sigma_1" offset={[-22, 4]} size={12} color="var(--ink-3)" />
            <Label at={[0, lim]} tex="\sigma_2" offset={[6, 0]} size={12} color="var(--ink-3)" />
          </Plot>
          <div style={{ padding: '6px 2px 0' }}>
            <Legend items={legendPlane} />
          </div>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontSize: '0.8rem', color: 'var(--ink-2)', padding: '0 4px 4px' }}>
            <RichText text={`Cada norma de $\\mat{A}$ al girar la entrada $\\theta$ de $0°$ a $180°$ (con $\\varphi = ${deg(phi).toFixed(0)}°$)`} />
          </div>
          <LineChart series={series} x={{ label: 'θ (grados)', domain: [0, 180], format: (v) => `${v}°` }} y={{ label: 'valor de la norma', domain: [0, yMax] }} height={narrow ? 260 : 330} marker={deg(theta)} endDots={false} />
        </div>
      </div>
    </Widget>
  );
}
