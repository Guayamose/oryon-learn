import { useMemo, useState } from 'react';
import {
  Widget,
  Plot,
  FunctionGraph,
  Curve,
  PointMark,
  Segment,
  Draggable,
  Slider,
  Select,
  Toggle,
  Button,
  Readout,
  Legend,
  Callout,
  RichText,
  useAnimationFrame,
  useNarrow,
  num,
  ROLE,
  type Vec2,
} from '@/widgets/kit';
import { Rects, PlotText } from './lib';

/*
  Interactivo 2 de m03-l02: acumulación y tasa.
  Pregunta: ¿por qué la derivada del área acumulada F(x) = ∫₀ˣ f es la altura f(x)?
  El lector arrastra x (o reproduce el barrido) y ve crecer el área con signo bajo f mientras se dibuja F. La tira
  [x, x + h] tiene área F(x + h) − F(x) ≈ f(x)·h: el cociente incremental de F es la altura media de f en la tira, y
  tiende a f(x) cuando h → 0 si f es continua en x. En la recta tangente a F, la pendiente es f(x).
  Casos: f con salto (F tiene un pico y derivadas laterales distintas), f modificada en un punto (F no cambia y
  F'(2) ≠ f(2)) y f continua con un pico (F es derivable con F' = f: integrar suaviza).
*/

type FnKey = 'smooth' | 'jump' | 'point' | 'kink';

interface FnSpec {
  label: string;
  f: (x: number) => number;
  F: (x: number) => number;
  /** punto especial (salto, punto aislado o pico) */
  c?: number;
  /** límites laterales de f en c */
  left?: number;
  right?: number;
  y: [number, number];
  Y: [number, number];
}

const C = 2;
const FNS: Record<FnKey, FnSpec> = {
  smooth: {
    label: 'Suave, con signo',
    f: (x) => 1.5 * Math.cos(0.9 * x) + 0.3,
    F: (x) => (1.5 / 0.9) * Math.sin(0.9 * x) + 0.3 * x,
    y: [-1.4, 2.1],
    Y: [-0.3, 2.5],
  },
  jump: {
    label: 'Con un salto en x = 2',
    f: (x) => (x < C ? 0.4 * x + 0.2 : 0.4 * x - 1.4),
    F: (x) => (x < C ? 0.2 * x * x + 0.2 * x : 0.2 * x * x - 1.4 * x + 3.2),
    c: C,
    left: 1,
    right: -0.6,
    y: [-1, 1.4],
    Y: [-0.2, 1.5],
  },
  point: {
    label: 'Cambiada en un punto',
    f: (x) => (Math.abs(x - C) < 1e-12 ? 1.9 : 0.6 + 0.3 * Math.sin(2 * x)),
    F: (x) => 0.6 * x + 0.15 * (1 - Math.cos(2 * x)),
    c: C,
    left: 0.6 + 0.3 * Math.sin(4),
    right: 0.6 + 0.3 * Math.sin(4),
    y: [-0.3, 2.1],
    Y: [-0.2, 2.8],
  },
  kink: {
    label: 'Continua con un pico',
    f: (x) => 1.4 - 0.9 * Math.abs(x - C),
    F: (x) => (x < C ? -0.4 * x + 0.45 * x * x : 1 + 1.4 * (x - C) - 0.45 * (x - C) * (x - C)),
    c: C,
    left: 1.4,
    right: 1.4,
    y: [-0.7, 1.7],
    Y: [-0.3, 2.2],
  },
};

const NOTES: Record<FnKey, string> = {
  smooth: 'Donde $f < 0$ el área cuenta con signo negativo y $F$ baja. Los máximos de $F$ están donde $f$ cambia de signo de $+$ a $-$.',
  jump: 'En $x = 2$, $F$ tiene un pico: la pendiente salta de $f(2^-) = 1$ a $f(2^+) = -0.6$ y $F\'(2)$ no existe. A ambos lados, $F\' = f$.',
  point: 'Cambiar $f$ en un punto no cambia ninguna integral: $F$ es la misma y $F\'(2) = \\lim_{x \\to 2} f(x) \\approx 0.37$, no $f(2) = 1.9$.',
  kink: '$f$ no es derivable en 2, pero es continua, así que $F\' = f$ en todas partes: $F$ es $C^1$ y un grado más suave que $f$.',
};

const X0 = 0;
const X1 = 4;

export default function FtcAccumulation({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const labelsEn: Record<FnKey, string> = { smooth: 'Smooth, signed', jump: 'Jump at x = 2', point: 'Changed at one point', kink: 'Continuous with a corner' };
  const notesEn: Record<FnKey, string> = {
    smooth: 'Where $f < 0$ area counts negatively and $F$ decreases. Maxima of $F$ occur where $f$ changes sign from $+$ to $-$.',
    jump: 'At $x = 2$, $F$ has a corner: slope jumps from $f(2^-) = 1$ to $f(2^+) = -0.6$ and $F\'(2)$ does not exist. On both sides, $F\' = f$.',
    point: 'Changing $f$ at one point changes no integral: $F$ is unchanged and $F\'(2) = \\lim_{x \\to 2} f(x) \\approx 0.37$, not $f(2) = 1.9$.',
    kink: '$f$ is not differentiable at 2 but is continuous, so $F\' = f$ everywhere: $F$ is $C^1$ and one degree smoother than $f$.',
  };
  const [fn, setFn] = useState<FnKey>('smooth');
  const [x, setX] = useState(1.2);
  const [h, setH] = useState(0.4);
  const [strip, setStrip] = useState(true);
  const [playing, setPlaying] = useState(false);
  const narrow = useNarrow();
  const S = FNS[fn];

  useAnimationFrame(
    (_t, dt) => {
      const nx = x + Math.min(dt, 0.05) * 0.7;
      if (nx >= X1 - h) {
        setX(X1 - h);
        setPlaying(false);
      } else setX(nx);
    },
    playing,
  );

  const xh = Math.min(X1, x + h);
  const Fx = S.F(x);
  const fx = S.f(x);
  const quot = (S.F(xh) - Fx) / (xh - x);
  const atC = S.c !== undefined && Math.abs(x - S.c) < 1e-9;
  // pendiente de la tangente: f(x), salvo en el punto especial, donde manda el límite lateral
  const slopeR = atC ? S.right! : fx;
  const slopeL = atC ? S.left! : fx;

  const traced = useMemo(() => {
    const pts: Vec2[] = [];
    const n = 240;
    for (let i = 0; i <= n; i++) {
      const t = X0 + ((x - X0) * i) / n;
      pts.push([t, S.F(t)]);
    }
    return pts;
  }, [S, x]);

  // área con signo de [0, x] como rectángulos finos (separa la parte positiva de la negativa)
  const area = useMemo(() => {
    const pos: { x0: number; x1: number; y0: number; y1: number }[] = [];
    const neg: { x0: number; x1: number; y0: number; y1: number }[] = [];
    const n = Math.max(1, Math.round((x - X0) * 90));
    for (let i = 0; i < n; i++) {
      const a = X0 + ((x - X0) * i) / n;
      const b = X0 + ((x - X0) * (i + 1)) / n;
      const v = S.f((a + b) / 2);
      (v >= 0 ? pos : neg).push({ x0: a, x1: b, y0: 0, y1: v });
    }
    return { pos, neg };
  }, [S, x]);

  const snap = (t: number) => {
    const c = Math.min(X1, Math.max(X0, t));
    if (S.c !== undefined && Math.abs(c - S.c) < 0.05) return S.c;
    return Math.round(c * 100) / 100;
  };

  const tanLen = 0.7;
  const reset = () => {
    setFn('smooth');
    setX(1.2);
    setH(0.4);
    setStrip(true);
    setPlaying(false);
  };

  const graphF = (spec: FnSpec) => {
    if (spec.c === undefined || fn === 'kink') return <FunctionGraph f={spec.f} domain={[X0, X1]} color="var(--ink)" width={2} />;
    return (
      <>
        <FunctionGraph f={spec.f} domain={[X0, spec.c - 1e-9]} color="var(--ink)" width={2} />
        <FunctionGraph f={spec.f} domain={[spec.c + 1e-9, X1]} color="var(--ink)" width={2} />
        {fn === 'jump' && (
          <>
            <PointMark at={[spec.c, spec.left!]} color="var(--ink)" r={3.5} hollow />
            <PointMark at={[spec.c, spec.f(spec.c)]} color="var(--ink)" r={3.5} />
          </>
        )}
        {fn === 'point' && (
          <>
            <PointMark at={[spec.c, spec.left!]} color="var(--ink)" r={3.5} hollow />
            <PointMark at={[spec.c, spec.f(spec.c)]} color="var(--ink)" r={3.5} />
          </>
        )}
      </>
    );
  };

  const hTop = narrow ? 210 : 230;
  const hBot = narrow ? 210 : 230;
  const margin = { left: 30, right: 10, top: 8, bottom: 22 };

  return (
    <Widget
      locale={locale}
      onReset={reset}
      hint={en ? 'Drag $x$ or press “Sweep”. The gold strip measures $F(x + h) - F(x)$: divide by $h$ and compare with $f(x)$.' : 'Arrastra $x$ o pulsa «Recorrer». La tira dorada mide $F(x + h) - F(x)$: divídela por $h$ y compárala con $f(x)$.'}
      controls={
        <>
          <Select label={en ? 'Function $f$' : 'Función $f$'} value={fn} options={(Object.keys(FNS) as FnKey[]).map((k) => ({ value: k, label: en ? labelsEn[k] : FNS[k].label }))} onChange={(k) => { setFn(k); setPlaying(false); }} />
          <Slider label={en ? 'Strip width $h$' : 'Ancho de la tira $h$'} value={h} min={0.02} max={1} step={0.01} onChange={setH} color="var(--viz-4)" />
          <Toggle label={en ? 'Show strip $[x, x + h]$' : 'Mostrar la tira $[x, x + h]$'} checked={strip} onChange={setStrip} />
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <Button
              variant="primary"
              onClick={() => {
                if (x >= X1 - h - 1e-6) setX(X0);
                setPlaying((p) => !p);
              }}
            >
              {playing ? (en ? 'Pause' : 'Pausa') : (en ? 'Sweep' : 'Recorrer')}
            </Button>
            {S.c !== undefined && (
              <Button onClick={() => { setPlaying(false); setX(S.c!); }}>
                {en ? 'Go to x = 2' : 'Ir a x = 2'}
              </Button>
            )}
          </div>
        </>
      }
      readouts={
        <>
          <Readout label="$x$" value={num(x, 2)} />
          <Readout label="$F(x) = \int_0^x f$" value={num(Fx, 4)} color={ROLE.u} />
          <Readout label={en ? 'Height $f(x)$' : 'Altura $f(x)$'} value={num(fx, 4)} color={ROLE.w} emphasis />
          <Readout label="$\dfrac{F(x + h) - F(x)}{h}$" value={num(quot, 4)} color="var(--viz-4)" emphasis />
          {atC && fn === 'jump' && <Readout label={en ? 'One-sided slopes of $F$ at 2' : 'Pendientes laterales de $F$ en 2'} value={`${num(S.left!, 2)} ${en ? 'and' : 'y'} ${num(S.right!, 2)}`} />}
          {atC && fn === 'point' && <Readout label={en ? '$F\'(2)$ versus $f(2)$' : '$F\'(2)$ frente a $f(2)$'} value={`${num(S.left!, 3)} ≠ ${num(S.f(C), 2)}`} />}
          <Callout tone={fn === 'jump' || fn === 'point' ? 'warn' : 'info'}>
            <RichText text={en ? notesEn[fn] : NOTES[fn]} />
          </Callout>
        </>
      }
    >
      <div style={{ fontFamily: 'var(--font-sans)', fontWeight: 600, fontSize: '0.78rem', color: 'var(--ink-2)', margin: '0 0 0.1rem 0.25rem' }}>
        <RichText text={en ? 'Integrand $f$ and signed area accumulated over $[0, x]$' : 'Integrando $f$ y área con signo acumulada en $[0, x]$'} />
      </div>
      <Plot x={[X0 - 0.1, X1 + 0.1]} y={S.y} equal={false} height={hTop} grid="major" xStep={1} yStep={1} margin={margin} ariaLabel={en ? 'Graph of f with accumulated area from 0 to x' : 'Gráfica de f con el área acumulada de 0 a x'}>
        <Rects rects={area.pos} fill={ROLE.u} fillOpacity={0.28} />
        <Rects rects={area.neg} fill={ROLE.v} fillOpacity={0.28} />
        {strip && xh > x && <Rects rects={[{ x0: x, x1: xh, y0: 0, y1: (S.F(xh) - Fx) / (xh - x) }]} fill="var(--viz-4)" fillOpacity={0.35} stroke="var(--viz-4)" strokeWidth={1.5} />}
        {graphF(S)}
        <Segment from={[x, 0]} to={[x, fx]} color={ROLE.w} width={2.5} />
        <PointMark at={[x, fx]} color={ROLE.w} r={4.5} />
        <Draggable value={[x, 0]} onChange={(p) => { setPlaying(false); setX(snap(p[0])); }} constrain={(p) => [Math.min(X1, Math.max(X0, p[0])), 0]} color={ROLE.w} r={7} label="x" labelOffset={[8, 14]} name={en ? 'point x' : 'punto x'} />
      </Plot>
      <div style={{ fontFamily: 'var(--font-sans)', fontWeight: 600, fontSize: '0.78rem', color: 'var(--ink-2)', margin: '0.5rem 0 0.1rem 0.25rem' }}>
        <RichText text={en ? 'Accumulated area $F(x) = \\int_0^x f(t)\\,\\mathrm{d}t$ and its slope' : 'Área acumulada $F(x) = \\int_0^x f(t)\\,\\mathrm{d}t$ y su pendiente'} />
      </div>
      <Plot x={[X0 - 0.1, X1 + 0.1]} y={S.Y} equal={false} height={hBot} grid="major" xStep={1} yStep={1} margin={margin} ariaLabel={en ? 'Graph of F, the accumulated area' : 'Gráfica de F, el área acumulada'}>
        <FunctionGraph f={S.F} domain={[X0, X1]} color={ROLE.u} width={1.25} opacity={0.35} dashed />
        <Curve points={traced} color={ROLE.u} width={2.5} />
        {strip && xh > x && <Segment from={[x, Fx]} to={[xh, S.F(xh)]} color="var(--viz-4)" width={2} />}
        {strip && xh > x && <PointMark at={[xh, S.F(xh)]} color="var(--viz-4)" r={3.5} />}
        <Segment from={[x - tanLen / Math.sqrt(1 + slopeL * slopeL), Fx - (slopeL * tanLen) / Math.sqrt(1 + slopeL * slopeL)]} to={[x, Fx]} color={ROLE.w} width={2} dashed={atC && fn === 'jump'} />
        <Segment from={[x, Fx]} to={[x + tanLen / Math.sqrt(1 + slopeR * slopeR), Fx + (slopeR * tanLen) / Math.sqrt(1 + slopeR * slopeR)]} color={ROLE.w} width={2} dashed={atC && fn === 'jump'} />
        <PointMark at={[x, Fx]} color={ROLE.u} r={5} />
        {S.c !== undefined && fn !== 'smooth' && <PlotText at={[S.c, S.F(S.c)]} offset={[0, fn === 'jump' ? -16 : 16]} style={{ fontWeight: 400, fontSize: 11 }}>{fn === 'jump' ? (en ? 'corner' : 'pico') : 'x = 2'}</PlotText>}
      </Plot>
      <div style={{ marginTop: '0.4rem' }}>
        <Legend
          items={[
            { label: en ? 'positive area' : 'área positiva', color: ROLE.u, kind: 'area' },
            { label: en ? 'negative area' : 'área negativa', color: ROLE.v, kind: 'area' },
            { label: en ? 'height $f(x)$ and tangent of slope $f(x)$' : 'altura $f(x)$ y tangente de pendiente $f(x)$', color: ROLE.w, kind: 'line' },
            { label: en ? 'strip $[x, x + h]$ and its secant' : 'tira $[x, x + h]$ y su secante', color: 'var(--viz-4)', kind: 'area' },
          ]}
        />
      </div>
    </Widget>
  );
}
