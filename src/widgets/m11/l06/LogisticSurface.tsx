import { useCallback, useMemo, useState } from 'react';
import { Line as DreiLine } from '@react-three/drei';
import {
  Widget,
  Slider,
  Segmented,
  Button,
  Readout,
  Callout,
  RichText,
  Legend,
  LineChart,
  ControlGroup,
  useThemeTokens,
  useNarrow,
  num,
  type Vec3,
} from '@/widgets/kit';
import { Scene3D, Surface, Points3D, Label3D } from '@/widgets/kit/Scene3D';
import { gaussianData, nll2, fitLogistic2, sigmoid, type Pt } from './lib';

/*
  Interactivo 1 de m11-l06: la sigmoide sobre el plano.
  Pregunta: ¿qué hacen w₁, w₂ y b con la superficie P(Y = 1 | x) = σ(w₁x₁ + w₂x₂ + b)?
  La dirección de w gira la superficie, su norma la endurece (pendiente máxima ‖w‖/4 sobre la frontera) y b la desplaza.
  Los puntos están a altura y ∈ {0, 1}; cada segmento vertical une el punto con la superficie y mide |y − p|.
  Debajo, la log-verosimilitud negativa media a lo largo del rayo s·(w, b): con datos solapados tiene un mínimo
  finito; con datos separables (si la frontera actual los separa) decrece sin fin y el MLE no existe.
  Datos: modelo explícito de dos gaussianas N(μₖ, I), μ₁ = (1, 0.5), μ₀ = (−1, −0.5), cuya posterior exacta es
  σ(2x₁ + x₂); los separables quitan los puntos a menos de 0.35 de esa frontera. El MLE se calcula aquí por Newton.
*/

const ZS = 2; // escala vertical: p = 1 se dibuja a altura 2
const EXT = 3;
const N = 40;
const INIT = { w1: 0.8, w2: -0.6, b: 0.4 };

/** Segmento de la recta w·x + b = 0 dentro del cuadrado [−EXT, EXT]². */
function boundary(w: Pt, b: number): [Pt, Pt] | null {
  const pts: Pt[] = [];
  const E = EXT;
  if (Math.abs(w[1]) > 1e-9) {
    for (const x of [-E, E]) {
      const y = -(w[0] * x + b) / w[1];
      if (y >= -E && y <= E) pts.push([x, y]);
    }
  }
  if (Math.abs(w[0]) > 1e-9) {
    for (const y of [-E, E]) {
      const x = -(w[1] * y + b) / w[0];
      if (x > -E && x < E) pts.push([x, y]);
    }
  }
  return pts.length >= 2 ? [pts[0], pts[1]] : null;
}

export default function LogisticSurface({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const t = useThemeTokens();
  const narrow = useNarrow();
  const [mode, setMode] = useState<'solapados' | 'separables'>('solapados');
  const [w1, setW1] = useState(INIT.w1);
  const [w2, setW2] = useState(INIT.w2);
  const [b, setB] = useState(INIT.b);

  const data = useMemo(() => gaussianData(mode === 'solapados' ? 11 : 23, N, mode === 'separables'), [mode]);
  const mle = useMemo(() => fitLogistic2(data.X, data.y), [data]);

  const w: Pt = [w1, w2];
  const f = useCallback((x: number, y: number) => ZS * sigmoid(w1 * x + w2 * y + b), [w1, w2, b]);
  const loss = nll2(data.X, data.y, w, b);
  const lossMle = mle ? nll2(data.X, data.y, mle.w, mle.b) : 0;
  const nw = Math.hypot(w1, w2);
  let correct = 0;
  let minMargin = Infinity;
  data.X.forEach((p, i) => {
    const z = w1 * p[0] + w2 * p[1] + b;
    const s = data.y[i] === 1 ? 1 : -1;
    if (s * z > 0) correct++;
    minMargin = Math.min(minMargin, s * z);
  });
  const separatesAll = minMargin > 0;

  const ray = useMemo(() => {
    const pts: [number, number][] = [];
    for (let k = 0; k <= 80; k++) {
      const s = (k / 80) * 4;
      pts.push([s, nll2(data.X, data.y, [s * w1, s * w2], s * b)]);
    }
    return pts;
  }, [data, w1, w2, b]);

  const seg = boundary(w, b);
  const pos = data.X.map((p, i) => [p[0], p[1], ZS * data.y[i]] as Vec3);
  const ones = pos.filter((_, i) => data.y[i] === 1);
  const zeros = pos.filter((_, i) => data.y[i] === 0);
  const c1 = t.viz[1];
  const c0 = t.viz[0];

  const setParams = (a: number, c: number, d: number) => {
    setW1(Math.round(a * 100) / 100);
    setW2(Math.round(c * 100) / 100);
    setB(Math.round(d * 100) / 100);
  };

  const status = separatesAll
    ? mode === 'separables'
      ? { tone: 'warn' as const, text: (en ? 'The boundary separates all points: multiplying $(\\vb{w}, b)$ by $s > 1$ always lowers loss (see the curve). The infimum is 0 and is not attained.' : 'La frontera separa todos los puntos: multiplicar $(\\vb{w}, b)$ por $s > 1$ siempre baja la pérdida (mira la curva). El ínfimo es 0 y no se alcanza.') }
      : { tone: 'info' as const, text: (en ? 'The boundary classifies every point correctly.' : 'La frontera clasifica bien todos los puntos.') }
    : mle && Math.abs(loss - lossMle) < 2e-4
      ? { tone: 'good' as const, text: (en ? 'You are at maximum likelihood: the curve minimum is at $s = 1$.' : 'Estás en el máximo de verosimilitud: el mínimo de la curva cae en $s = 1$.') }
      : null;

  return (
    <Widget
      onReset={() => {
        setMode('solapados');
        setParams(INIT.w1, INIT.w2, INIT.b);
      }}
      hint={en ? "Move $w_1$, $w_2$ and $b$ and drag to rotate the scene. Press “Maximum likelihood” and then switch to separable data." : "Mueve $w_1$, $w_2$ y $b$ y gira la escena arrastrando. Pulsa «Máxima verosimilitud» y después cambia a datos separables."}
      controls={
        <>
          <Segmented
            label={en ? "Data" : "Datos"}
            value={mode}
            options={[
              { value: 'solapados', label: en ? 'Overlapping' : 'Solapados' },
              { value: 'separables', label: 'Separables' },
            ]}
            onChange={setMode}
          />
          <ControlGroup title={en ? "Parameters" : "Parámetros"}>
            <Slider label="$w_1$" value={w1} min={-6} max={6} step={0.05} color="var(--viz-2)" onChange={setW1} />
            <Slider label="$w_2$" value={w2} min={-6} max={6} step={0.05} color="var(--viz-3)" onChange={setW2} />
            <Slider label="$b$" value={b} min={-4} max={4} step={0.05} color="var(--ink-3)" onChange={setB} />
          </ControlGroup>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}>
            <Button variant="primary" disabled={!mle} onClick={() => mle && setParams(mle.w[0], mle.w[1], mle.b)}>
              {en ? 'Maximum likelihood' : 'Máxima verosimilitud'}
            </Button>
            <Button onClick={() => setParams(2, 1, 0)}>{en ? 'True posterior' : 'Posterior verdadera'}</Button>
          </div>
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Mean loss $\\hat{R}(\\vb{w}, b)$" : "Pérdida media $\\hat{R}(\\vb{w}, b)$"} value={num(loss, 4)} emphasis />
          <Readout label={en ? "Possible minimum" : "Mínimo posible"} value={mle ? num(lossMle, 4) : (en ? '0 (infimum, not attained)' : '0 (ínfimo, no se alcanza)')} />
          <Readout label={en ? "Correct at threshold 0.5" : "Aciertos con umbral 0.5"} value={`${correct} / ${N}`} />
          <Readout label={en ? "$\\norm{\\vb{w}}$ and maximum slope $\\norm{\\vb{w}}/4$" : "$\\norm{\\vb{w}}$ y pendiente máxima $\\norm{\\vb{w}}/4$"} value={`${num(nw, 2)} ${en ? 'and' : 'y'} ${num(nw / 4, 2)}`} />
          {status && (
            <Callout tone={status.tone}>
              <RichText text={status.text} />
            </Callout>
          )}
        </>
      }
    >
      <div style={{ padding: '0 2px 6px' }}>
        <Legend
          items={[
            { label: '$y = 1$', color: 'var(--viz-2)', kind: 'dot' },
            { label: '$y = 0$', color: 'var(--viz-1)', kind: 'dot' },
            { label: (en ? 'boundary $p = 0.5$' : 'frontera $p = 0.5$'), color: 'var(--viz-5)', kind: 'line' },
            { label: '$\\abs{y_i - p_i}$', color: 'var(--ink-2)', kind: 'line' },
          ]}
        />
      </div>
      <Scene3D height={narrow ? 320 : 380} extent={EXT} axisLabels={false} camera={narrow ? [6.6, -7.4, 6.2] : [5.8, -6.6, 5.2]} ariaLabel={en ? "Sigmoid probability surface over the plane with two class points at heights 0 and 1" : "Superficie de probabilidad sigmoide sobre el plano, con los puntos de las dos clases a altura 0 y 1"}>
        <Surface f={f} x={[-EXT, EXT]} y={[-EXT, EXT]} resolution={56} opacity={0.72} colors={[t.seq[0], t.seq[2], t.seq[4]]} />
        {seg && (
          <>
            <DreiLine points={[[seg[0][0], seg[0][1], ZS * 0.5 + 0.01], [seg[1][0], seg[1][1], ZS * 0.5 + 0.01]]} color={t.viz[4]} lineWidth={3} />
            <DreiLine points={[[seg[0][0], seg[0][1], 0.01], [seg[1][0], seg[1][1], 0.01]]} color={t.viz[4]} lineWidth={1.6} dashed dashSize={0.12} gapSize={0.08} />
          </>
        )}
        {pos.map((p, i) => (
          <DreiLine key={i} points={[p, [p[0], p[1], f(p[0], p[1])]]} color={t.ink2} lineWidth={1} transparent opacity={0.6} />
        ))}
        <Points3D points={ones} color={c1} size={0.075} />
        <Points3D points={zeros} color={c0} size={0.075} />
        <Label3D at={[EXT + 0.35, 0, 0]} tex="x_1" color={t.ink2} />
        <Label3D at={[0, EXT + 0.35, 0]} tex="x_2" color={t.ink2} />
        <Label3D at={[-EXT, -EXT, ZS + 0.25]} tex="p = 1" color={t.ink2} />
      </Scene3D>
      <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0.6rem 0 0.1rem 0.25rem' }}>
        <RichText text={en ? "Mean loss along the ray $s\\cdot(\\vb{w}, b)$: $s = 1$ is the current position" : "Pérdida media a lo largo del rayo $s\\cdot(\\vb{w}, b)$: $s = 1$ es la posición actual"} />
      </div>
      <LineChart
        height={narrow ? 170 : 190}
        marker={1}
        endDots={false}
        series={[{ name: (en ? 'mean loss' : 'pérdida media'), points: ray, color: 'var(--viz-5)' }]}
        x={{ label: (en ? 'scale factor s' : 'factor de escala s'), domain: [0, 4] }}
        y={{ label: (en ? 'mean loss' : 'pérdida media') }}
      />
    </Widget>
  );
}
