import { useMemo, useState } from 'react';
import {
  Widget,
  Plot,
  Contours,
  Arrow,
  Draggable,
  Parametric,
  PointMark,
  Slider,
  Segmented,
  Toggle,
  Button,
  Readout,
  Callout,
  Legend,
  LineChart,
  RichText,
  useNarrow,
  type Vec2,
} from '@/widgets/kit';
import { ClientOnly, Dots, rugF, rugFs, rugGradS, rugDamp, estimateRug, dimMse, fnum, logTick, type EstKind } from './lib';

/*
  Interactivo 1 de m06-l22: estimar un gradiente sin derivar.
  Pregunta: ¿cómo se obtiene una dirección de descenso evaluando solo f, y qué controlan σ y la dimensión?
  Arriba, un cuenco con rugosidad de alta frecuencia. El lector arrastra x; alrededor aparecen las muestras
  x ± σu (rojas las de mayor f de cada par, azules las de menor) y el gradiente estimado ĝ (magenta) junto al
  gradiente exacto de la suavizada f_σ (gris discontinuo), cuya fórmula cerrada se conoce. La nube de puntos
  magenta son las puntas de 60 estimaciones independientes: su tamaño es la varianza. Al subir σ, la rugosidad
  se atenúa como e^{−ω²σ²/2} y ĝ deja de perseguir los baches para apuntar al fondo del cuenco.
  Abajo, el error cuadrático relativo del estimador antitético frente a la dimensión: medido y teoría (d + 1)/N.
*/

const START: Vec2 = [1.55, 1.05];
const K = 0.34; // escala de dibujo de las direcciones de descenso −ĝ
const REPS = 60;
const DIMS = [1, 2, 4, 8, 16, 32, 64, 128, 256, 512, 1024];
const LEVELS = [0.12, 0.3, 0.55, 0.85, 1.2, 1.65, 2.2, 2.85, 3.6];

const C_EST = 'var(--viz-5)';
const C_UP = 'var(--viz-8)';
const C_DOWN = 'var(--viz-1)';
const C_TRUE = 'var(--ink-2)';

function Inner() {
  const [x, setX] = useState<Vec2>(START);
  const [sigma, setSigma] = useState(0.12);
  const [N, setN] = useState(8);
  const [kind, setKind] = useState<EstKind>('central');
  const [smooth, setSmooth] = useState(false);
  const [seed, setSeed] = useState(7);
  const narrow = useNarrow();

  const est = useMemo(() => estimateRug(x, sigma, N, kind, seed), [x, sigma, N, kind, seed]);
  const cloud = useMemo(() => {
    const out: Vec2[] = [];
    let ms = 0;
    const gs = rugGradS(x[0], x[1], sigma);
    for (let r = 0; r < REPS; r++) {
      const e = estimateRug(x, sigma, N, kind, 1000 + seed * 97 + r, false);
      out.push([x[0] - K * e.g[0], x[1] - K * e.g[1]]);
      ms += (e.g[0] - gs[0]) ** 2 + (e.g[1] - gs[1]) ** 2;
    }
    return { tips: out, rms: Math.sqrt(ms / REPS) };
  }, [x, sigma, N, kind, seed]);

  const fFn = useMemo(() => (smooth ? (a: number, b: number) => rugFs(a, b, sigma) : rugF), [smooth, sigma]);
  const gS = rugGradS(x[0], x[1], sigma);
  const g0 = rugGradS(x[0], x[1], 0);
  const nS = Math.hypot(...gS);
  const err = Math.hypot(est.g[0] - gS[0], est.g[1] - gS[1]) / nS;
  const bias = Math.hypot(gS[0] - g0[0], gS[1] - g0[1]);
  // coseno entre −ĝ y la dirección hacia el mínimo global (el origen)
  const toMin: Vec2 = [-x[0], -x[1]];
  const cosMin = (-(est.g[0] * toMin[0] + est.g[1] * toMin[1])) / (Math.hypot(...est.g) * Math.hypot(...toMin) || 1);
  const cosExact = (-(gS[0] * toMin[0] + gS[1] * toMin[1])) / (nS * Math.hypot(...toMin) || 1);

  const dimSeries = useMemo(() => {
    const meas: [number, number][] = DIMS.map((d, i) => [d, dimMse(d, N, 32, 500 + i)]);
    const theory: [number, number][] = DIMS.map((d) => [d, (d + 1) / N]);
    return { meas, theory };
  }, [N]);

  const damp = rugDamp(sigma);
  const status =
    sigma < 0.07
      ? { tone: 'warn' as const, text: '$\\sigma$ pequeño: $f_\\sigma \\approx f$ y el estimador persigue los baches. $-\\hat{\\vb{g}}$ apunta al fondo del bache más cercano, no al del cuenco.' }
      : sigma > 0.45
        ? { tone: 'info' as const, text: '$\\sigma$ grande: la rugosidad ha desaparecido de $f_\\sigma$ y la dirección estimada ya no salta de bache en bache al mover $\\vb{x}$, pero optimizas $f_\\sigma$, no $f$: en general su mínimo se desplaza.' }
        : null;

  const reset = () => {
    setX(START);
    setSigma(0.12);
    setN(8);
    setKind('central');
    setSmooth(false);
    setSeed(7);
  };

  const ring = (s: number) => (t: number): Vec2 => [x[0] + s * Math.cos(t), x[1] + s * Math.sin(t)];
  const ups: Vec2[] = [];
  const downs: Vec2[] = [];
  const fx = rugF(x[0], x[1]);
  for (const p of est.pts) {
    if (p.q) {
      if (p.d >= 0) {
        ups.push(p.p);
        downs.push(p.q);
      } else {
        ups.push(p.q);
        downs.push(p.p);
      }
    } else if (rugF(p.p[0], p.p[1]) >= fx) ups.push(p.p);
    else downs.push(p.p);
  }

  return (
    <Widget
      onReset={reset}
      hint="Sube $\sigma$: $-\hat{\vb{g}}$ deja de apuntar al bache más cercano y apunta hacia el fondo del cuenco. Sube $N$: la nube se encoge como $1/\sqrt{N}$."
      controls={
        <>
          <Slider label="Radio de suavizado $\sigma$" value={sigma} min={0.02} max={1} step={0.01} onChange={setSigma} format={(v) => v.toFixed(2)} color={C_EST} />
          <Slider label="Direcciones $N$" value={N} min={1} max={64} step={1} onChange={(v) => setN(Math.round(v))} format={(v) => String(Math.round(v))} />
          <Segmented
            label="Estimador"
            value={kind}
            options={[
              { value: 'central', label: 'Antitético' },
              { value: 'forward', label: 'Hacia delante' },
            ]}
            onChange={setKind}
          />
          <Toggle label="Curvas de nivel de $f_\sigma$ en lugar de $f$" checked={smooth} onChange={setSmooth} />
          <Button onClick={() => setSeed((s) => s + 1)}>Nuevas direcciones</Button>
        </>
      }
      readouts={
        <>
          <Readout label="Evaluaciones de $f$ por estimación" value={String(est.evals)} />
          <Readout label="Rugosidad que sobrevive, $e^{-\omega^2\sigma^2/2}$" value={fnum(damp, 2)} />
          <Readout label="Error de esta estimación, $\|\hat{\vb{g}} - \nabla f_\sigma\| / \|\nabla f_\sigma\|$" value={fnum(err, 2)} emphasis />
          <Readout label={`Dispersión en ${REPS} repeticiones (relativa)`} value={fnum(cloud.rms / nS, 2)} />
          <Readout label="Sesgo del suavizado, $\|\nabla f_\sigma - \nabla f\|$" value={fnum(bias, 2)} />
          <Readout label="Coseno con la dirección al mínimo: estimado / exacto" value={`${fnum(cosMin, 2)} / ${fnum(cosExact, 2)}`} />
          {status && (
            <Callout tone={status.tone}>
              <RichText text={status.text} />
            </Callout>
          )}
        </>
      }
    >
      <Plot x={[-3, 3]} y={[-2.2, 2.2]} height={narrow ? 300 : 430} grid={false} ticks={!narrow} ariaLabel="Función rugosa, muestras gaussianas y gradiente estimado">
        <g opacity={smooth ? 0.75 : 0.55}>
          <Contours f={fFn} levels={LEVELS} color={(_l: number, i: number) => (smooth || i < 3 ? 'var(--viz-1)' : 'var(--ink-3)')} width={1} resolution={narrow ? 130 : 170} />
        </g>
        <PointMark at={[0, 0]} color="var(--ink-2)" r={3.5} hollow />
        <Parametric f={ring(sigma)} color="var(--ink-3)" width={1} dashed />
        <Parametric f={ring(2 * sigma)} color="var(--ink-3)" width={1} dashed opacity={0.5} />
        <Dots pts={cloud.tips} color={C_EST} r={2.2} opacity={0.32} />
        <Dots pts={downs} color={C_DOWN} r={3.2} />
        <Dots pts={ups} color={C_UP} r={3.2} />
        <Arrow from={x} to={[x[0] - K * gS[0], x[1] - K * gS[1]]} color={C_TRUE} width={2} dashed />
        <Arrow from={x} to={[x[0] - K * est.g[0], x[1] - K * est.g[1]]} color={C_EST} width={3} label="-\hat{\vb{g}}" labelOffset={est.g[0] <= 0 ? [8, -18] : [-36, -18]} />
        <Draggable value={x} onChange={(p) => setX([Math.max(-2.8, Math.min(2.8, p[0])), Math.max(-2, Math.min(2, p[1]))])} color="var(--ink)" r={6.5} label="\vb{x}" labelOffset={[-22, 14]} name="punto x" />
      </Plot>
      <div style={{ marginTop: '0.4rem' }}>
        <Legend
          items={[
            { label: 'muestra con mayor $f$ del par', color: C_UP, kind: 'dot' },
            { label: 'muestra con menor $f$', color: C_DOWN, kind: 'dot' },
            { label: 'descenso estimado $-\\hat{\\vb{g}}$ y 60 repeticiones', color: C_EST, kind: 'arrow' },
            { label: '$-\\nabla f_\\sigma(\\vb{x})$ exacto', color: C_TRUE, kind: 'dash' },
          ]}
        />
      </div>
      <div style={{ marginTop: '0.6rem', minWidth: 0 }}>
        <div style={{ font: '600 0.8rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.2rem 0.25rem' }}>
          <RichText text={`El precio de la dimensión: error cuadrático relativo del estimador antitético con $N = ${N}$ direcciones`} />
        </div>
        <LineChart
          height={narrow ? 200 : 230}
          series={[
            { name: 'medido (32 repeticiones)', points: dimSeries.meas, color: C_EST },
            { name: 'teoría (d + 1)/N', points: dimSeries.theory, color: C_TRUE, dashed: true },
          ]}
          x={{ label: 'dimensión d', log: true, domain: [1, 1024], format: logTick }}
          y={{ label: 'E‖ĝ − ∇f‖² / ‖∇f‖²', log: true, domain: [0.02, 500], format: logTick }}
        />
      </div>
    </Widget>
  );
}

export default function GaussianSmoothingEstimator() {
  return (
    <ClientOnly minHeight={760}>
      <Inner />
    </ClientOnly>
  );
}
