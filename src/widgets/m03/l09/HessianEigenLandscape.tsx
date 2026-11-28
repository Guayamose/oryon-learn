import RoundedArrow from './RoundedArrow';
import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import {
  Widget,
  Plot,

  Contours,
  Curve,
  Segment,
  FunctionGraph,
  Slider,
  Segmented,
  Button,
  Readout,
  Legend,
  Callout,
  RichText,
  useAnimationFrame,
  usePlot,
  useThemeTokens,
  useNarrow,
  ROLE,
  type Vec2,
} from '@/widgets/kit';
import { Scene3D, Surface, Points3D } from '@/widgets/kit/Scene3D';
import { hessFromEig, classifyEigs, quadForm, num, PlotText } from './lib';

/*
  Interactivo 2 de m03-l09: mínimo, máximo o silla.
  Pregunta: ¿cómo decide el signo de los autovalores del hessiano la forma local de una función?
  El lector edita λ₁, λ₂ y el ángulo de los autovectores de H y ve q(h) = ½ hᵀ H h como contornos (elipses, hipérbolas,
  rectas paralelas) y como superficie. Unas partículas siguen el flujo de gradiente h' = −H h (solución exacta
  h(t) = R e^{−Λt} Rᵀ h₀): en una silla escapan por la dirección del autovalor negativo, y la gráfica de la
  amplitud de cada componente (en escala logarítmica) tiene pendiente −λ/ln 10.
*/

const R0 = 0.3; // radio inicial del anillo de partículas
const BOX = 2; // el dominio es [−2, 2]²
const T_LOOP = 7;
const N_P = 16;
const TRAIL = 26;

type Preset = 'min' | 'max' | 'saddle' | 'valley' | 'weak';
const PRESETS: Record<Preset, { l: [number, number]; label: string }> = {
  min: { l: [2, 0.5], label: 'Mínimo' },
  max: { l: [-1.5, -0.6], label: 'Máximo' },
  saddle: { l: [1.5, -1], label: 'Silla' },
  valley: { l: [1.5, 0], label: 'Valle plano' },
  weak: { l: [1, -0.15], label: 'Silla débil' },
};

export default function HessianEigenLandscape({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [l1, setL1] = useState(1.5);
  const [l2, setL2] = useState(-1);
  const [phiDeg, setPhiDeg] = useState(30);
  const [t, setT] = useState(0);
  const [playing, setPlaying] = useState(true);
  const narrow = useNarrow();
  const tk = useThemeTokens();

  useEffect(() => {
    if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      setPlaying(false);
      setT(2.2);
    }
  }, []);

  useAnimationFrame((_t, dt) => {
    setT((prev) => {
      const nt = prev + Math.min(dt, 0.05);
      return nt > T_LOOP ? 0 : nt;
    });
  }, playing);

  const phi = (phiDeg * Math.PI) / 180;
  const H = useMemo(() => hessFromEig(l1, l2, phi), [l1, l2, phi]);
  const q = useMemo(() => (x: number, y: number) => 0.5 * quadForm(H, [x, y]), [H]);
  const v1: Vec2 = [Math.cos(phi), Math.sin(phi)];
  const v2: Vec2 = [-Math.sin(phi), Math.cos(phi)];
  const cls = classifyEigs(l1, l2);

  // posición de la partícula k en el instante s (flujo exacto de h' = −H h)
  const start = useMemo(() => Array.from({ length: N_P }, (_, k) => (2 * Math.PI * (k + 0.37)) / N_P), []);
  const pos = (k: number, s: number): Vec2 => {
    const h0: Vec2 = [R0 * Math.cos(start[k]), R0 * Math.sin(start[k])];
    const c1 = (h0[0] * v1[0] + h0[1] * v1[1]) * Math.exp(-l1 * s);
    const c2 = (h0[0] * v2[0] + h0[1] * v2[1]) * Math.exp(-l2 * s);
    return [c1 * v1[0] + c2 * v2[0], c1 * v1[1] + c2 * v2[1]];
  };
  const inBox = (p: Vec2) => Math.abs(p[0]) <= BOX && Math.abs(p[1]) <= BOX;
  const now = useMemo(() => start.map((_, k) => pos(k, t)), [start, t, l1, l2, phi]); // eslint-disable-line react-hooks/exhaustive-deps
  const trails = useMemo(
    () =>
      start.map((_, k) => {
        const pts: Vec2[] = [];
        for (let i = 0; i <= TRAIL; i++) {
          const s = t - (i * 0.9) / TRAIL;
          if (s < 0) break;
          const p = pos(k, s);
          if (inBox(p)) pts.push(p);
        }
        return pts;
      }),
    [start, t, l1, l2, phi], // eslint-disable-line react-hooks/exhaustive-deps
  );

  const z3 = Math.min(0.5, 0.4 / Math.max(Math.abs(l1), Math.abs(l2), 0.01)); // la superficie cabe en la escena
  const q3 = useMemo(() => (u: number, v: number) => z3 * q(u, v), [q, z3]);
  const zOff = 0; // la superficie pasa por el origen: no hace falta desplazar

  // amplitud de las dos componentes de una partícula de referencia, en log10
  const amp0 = R0 / Math.SQRT2;
  const logAmp = (l: number) => (s: number) => Math.log10(amp0) - (l * s) / Math.LN10;
  const logBox = Math.log10(BOX);

  const unstable = Math.min(l1, l2);
  const rateText =
    unstable < -0.02
      ? en ? `doubles every ${num(Math.LN2 / -unstable, 2)} time units` : `se duplica cada ${num(Math.LN2 / -unstable, 2)} unidades de tiempo`
      : l1 > 0.02 && l2 > 0.02
        ? en ? `the slowest component halves every ${num(Math.LN2 / Math.min(l1, l2), 2)}` : `la componente más lenta se reduce a la mitad cada ${num(Math.LN2 / Math.min(l1, l2), 2)}`
        : (en ? 'no movement along the flat direction' : 'sin movimiento a lo largo de la dirección plana');

  const reset = () => {
    setL1(1.5);
    setL2(-1);
    setPhiDeg(30);
    setT(0);
    setPlaying(true);
  };

  const levelsPos = [0.05, 0.2, 0.5, 1, 1.7, 2.6, 3.8, 5.2];
  const stageGrid: CSSProperties = { display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1fr) minmax(0, 1fr)', gap: '0.75rem', alignItems: 'start' };

  return (
    <Widget
      locale={locale}
      layout="bottom"
      onReset={reset}
      hint={en ? "Change the eigenvalues and angle. Each particle follows gradient descent: at a saddle they escape along the negative eigenvalue direction; at a minimum they converge, first along the direction of greatest curvature." : "Cambia los autovalores y el ángulo. Cada partícula sigue el descenso por gradiente: en una silla escapan por la dirección del autovalor negativo; en un mínimo convergen, primero por la dirección más curvada."}
      controls={
        <>
          <Segmented<Preset>
            label={en ? "Cases" : "Casos"}
            value={(Object.keys(PRESETS) as Preset[]).find((k) => PRESETS[k].l[0] === l1 && PRESETS[k].l[1] === l2) ?? ('' as Preset)}
            options={(Object.keys(PRESETS) as Preset[]).map((k) => ({ value: k, label: en ? ({ min: 'Minimum', max: 'Maximum', saddle: 'Saddle', valley: 'Flat valley', weak: 'Weak saddle' } as const)[k] : PRESETS[k].label }))}
            onChange={(k) => {
              setL1(PRESETS[k].l[0]);
              setL2(PRESETS[k].l[1]);
              setT(0);
            }}
          />
          <Slider label={en ? "Eigenvalue $\\lambda_1$" : "Autovalor $\\lambda_1$"} value={l1} min={-3} max={3} step={0.05} onChange={setL1} color={ROLE.e1} />
          <Slider label={en ? "Eigenvalue $\\lambda_2$" : "Autovalor $\\lambda_2$"} value={l2} min={-3} max={3} step={0.05} onChange={setL2} color={ROLE.e2} />
          <Slider label={en ? "Angle of $\\vb{u}_1$" : "Ángulo de $\\vb{u}_1$"} value={phiDeg} min={0} max={180} step={1} onChange={setPhiDeg} format={(v) => `${v.toFixed(0)}°`} />
          <Slider label={en ? "Time $t$" : "Tiempo $t$"} value={t} min={0} max={T_LOOP} step={0.02} onChange={(v) => { setPlaying(false); setT(v); }} format={(v) => v.toFixed(2)} />
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <Button variant="primary" onClick={() => setPlaying((p) => !p)}>{playing ? (en ? 'Pause' : 'Pausa') : (en ? 'Release particles' : 'Soltar partículas')}</Button>
            <Button onClick={() => { setT(0); setPlaying(true); }}>{en ? 'Restart' : 'Reiniciar'}</Button>
          </div>
        </>
      }
      readouts={
        <>
          <Readout label="$\lambda_1,\ \lambda_2$" value={`${num(l1, 2)},  ${num(l2, 2)}`} />
          <Readout label={en ? "$\\tr\\mat{H}$ and $\\det\\mat{H}$" : "$\\tr\\mat{H}$ y $\\det\\mat{H}$"} value={`${num(l1 + l2, 2)},  ${num(l1 * l2, 2)}`} />
          <Readout label={en ? "Escape or convergence" : "Escapa o converge"} value={rateText} emphasis />
          <Callout tone={cls.kind === 'saddle' ? 'warn' : cls.kind === 'min' || cls.kind === 'max' ? 'good' : 'info'}>
            <RichText
              text={
                cls.kind === 'flat' || cls.kind === 'zero'
                  ? cls.kind === 'zero'
                    ? (en ? 'Both eigenvalues are zero: $q$ is identically zero. For an $f$ with this Hessian at a critical point, higher-order terms decide everything (as in the monkey saddle $x^3 - 3xy^2$).' : 'Los dos autovalores son nulos: $q$ es idénticamente cero. Para una $f$ con este hessiano en un punto crítico, todo lo deciden los términos de orden superior (como en la silla de mono $x^3 - 3xy^2$).')
                    : (en ? 'One eigenvalue is zero: $q$ is unchanged along its direction. For an $f$ with this Hessian at a critical point, the Hessian cannot decide if there is a minimum; third- or fourth-order terms do (as with $y^4$ versus $-y^4$).' : 'Hay un autovalor nulo: $q$ no cambia a lo largo de su dirección. Para una $f$ con este hessiano en un punto crítico, el hessiano no decide si hay mínimo; lo harían los términos de orden 3 o 4 (como $y^4$ frente a $-y^4$).')
                  : `$\\mat{H}$ ${en ? ({ min: 'positive definite: local minimum', max: 'negative definite: local maximum', saddle: 'indefinite: saddle', flat: 'semidefinite', zero: 'zero' } as const)[cls.kind] : cls.text}.`
              }
            />
          </Callout>
        </>
      }
    >
      <div style={stageGrid}>
        <div style={{ minWidth: 0 }}>
          <Plot x={[-BOX, BOX]} y={[-BOX, BOX]} height={narrow ? 300 : 340} grid={false} axes={false} ticks={false} margin={{ left: 4, right: 4, top: 4, bottom: 4 }} ariaLabel={en ? "Quadratic form contours, eigenvectors and gradient descent particles" : "Contornos de la forma cuadrática, ejes propios y partículas de descenso por gradiente"}>
            <Contours f={q} levels={levelsPos} color="var(--viz-1)" width={1.5} resolution={110} />
            <Contours f={q} levels={levelsPos.map((v) => -v)} color="var(--viz-8)" width={1.5} resolution={110} />
            <Contours f={q} levels={[0]} color="var(--ink-2)" width={1.75} resolution={110} />
            <RoundedArrow to={[1.75 * v1[0], 1.75 * v1[1]]} color={ROLE.e1} width={2.25} label="\vb{u}_1" labelOffset={[10, -10]} />
            <RoundedArrow to={[1.75 * v2[0], 1.75 * v2[1]]} color={ROLE.e2} width={2.25} label="\vb{u}_2" labelOffset={[10, -10]} />
            {trails.map((tr, k) => (tr.length > 1 ? <Curve key={`t${k}`} points={tr} color="var(--ink)" width={1.25} opacity={0.35} /> : null))}
            <Particles pts={now} />
          </Plot>
        </div>
        <div style={{ minWidth: 0 }}>
          <Scene3D height={narrow ? 260 : 340} camera={[5.2, -6.2, 4.4]} extent={2} axes={false} ariaLabel={en ? "Quadratic form surface with gradient descent particles" : "Superficie de la forma cuadrática con las partículas de descenso"}>
            <Surface f={q3} x={[-BOX, BOX]} y={[-BOX, BOX]} resolution={56} opacity={0.93} />
            <Points3D points={now.filter(inBox).map((p) => [p[0], p[1], z3 * q(p[0], p[1]) + 0.07 + zOff] as [number, number, number])} color={tk.viz[0]} size={0.06} />
          </Scene3D>
        </div>
      </div>
      <div style={{ marginTop: '0.55rem', minWidth: 0 }}>
        <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.1rem 0.25rem' }}>
          <RichText text={en ? "$\\log_{10}$ of each particle component amplitude: slope $-\\lambda_i/\\ln 10$" : "$\\log_{10}$ de la amplitud de cada componente de una partícula: pendiente $-\\lambda_i/\\ln 10$"} />
        </div>
        <Plot x={[0, T_LOOP]} y={[-3.2, 0.6]} equal={false} height={narrow ? 130 : 150} grid={false} axes={false} ticks={false} margin={{ left: 6, right: 6, top: 6, bottom: 6 }} ariaLabel={en ? "Logarithm of component amplitudes versus time" : "Logaritmo de la amplitud de las componentes frente al tiempo"}>
          <Segment from={[0, logBox]} to={[T_LOOP, logBox]} color="var(--ink-3)" width={1} dashed />
          <PlotText at={[0, logBox]} anchor="start" offset={[4, 12]} style={{ fontWeight: 500, fontSize: 11 }}>
            {en ? 'domain boundary' : 'borde del dominio'}
          </PlotText>
          <FunctionGraph f={logAmp(l1)} color={ROLE.e1} width={2.25} domain={[0, T_LOOP]} />
          <FunctionGraph f={logAmp(l2)} color={ROLE.e2} width={2.25} domain={[0, T_LOOP]} />
          <Segment from={[t, -3.2]} to={[t, 0.6]} color="var(--ink-2)" width={1.25} />
        </Plot>
        <Legend
          items={[
            { label: en ? 'component along $\\vb{u}_1$ ($\\lambda_1$)' : 'componente en $\\vb{u}_1$ ($\\lambda_1$)', color: ROLE.e1, kind: 'line' },
            { label: en ? 'component along $\\vb{u}_2$ ($\\lambda_2$)' : 'componente en $\\vb{u}_2$ ($\\lambda_2$)', color: ROLE.e2, kind: 'line' },
            { label: en ? 'contours $q>0$' : 'curvas de nivel $q>0$', color: 'var(--viz-1)', kind: 'line' },
            { label: en ? 'contours $q<0$' : 'curvas de nivel $q<0$', color: 'var(--viz-8)', kind: 'line' },
          ]}
        />
      </div>
    </Widget>
  );
}

function Particles({ pts }: { pts: Vec2[] }) {
  const { sx, sy, xDomain, yDomain } = usePlot();
  return (
    <g>
      {pts.map((p, k) => {
        if (p[0] < xDomain[0] || p[0] > xDomain[1] || p[1] < yDomain[0] || p[1] > yDomain[1]) return null;
        return <circle key={k} cx={Math.round(sx(p[0]) * 100) / 100} cy={Math.round(sy(p[1]) * 100) / 100} r={4} fill="var(--ink)" stroke="var(--viz-surface)" strokeWidth={1.5} />;
      })}
    </g>
  );
}
