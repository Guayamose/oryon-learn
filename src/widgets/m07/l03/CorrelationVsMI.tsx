import { useMemo, useState } from 'react';
import { Widget, Select, Slider, Toggle, Button, Readout, Callout, RichText, rng, useNarrow } from '@/widgets/kit';
import { pearson, pluginMI, ranks, r2, f2 } from './lib';

/*
  Interactivo 5 de m07-l03: información mutua frente a correlación.
  Pregunta: ¿qué ve la correlación de Pearson y qué ve la información mutua en una nube de puntos?
  Seis formas de dependencia (recta, parábola, círculo, onda, cruz, ruido puro) con ruido y tamaño de muestra ajustables.
  Se muestran r y el coeficiente de Spearman, y la información mutua estimada con casillas de igual frecuencia (6×6),
  junto con el sesgo de ese estimador (media de 6 barajados, que rompen la dependencia). Estado inicial: parábola.
*/

type Shape = 'parabola' | 'lineal' | 'circulo' | 'seno' | 'cruz' | 'ruido';
const SHAPES: { value: Shape; label: string }[] = [
  { value: 'parabola', label: 'Parábola: Y = X²' },
  { value: 'lineal', label: 'Recta: Y = X' },
  { value: 'circulo', label: 'Círculo: X² + Y² = 1' },
  { value: 'seno', label: 'Onda: Y = cos(2πX)' },
  { value: 'cruz', label: 'Cruz: Y = ±X' },
  { value: 'ruido', label: 'Independientes' },
];

const BINS = 6;
const SH = 6;

function gen(shape: Shape, n: number, sigma: number, seed: number) {
  const r = rng(seed);
  const xs: number[] = [];
  const ys: number[] = [];
  for (let i = 0; i < n; i++) {
    let x: number;
    let y: number;
    switch (shape) {
      case 'lineal':
        x = 2 * r.uniform() - 1;
        y = x;
        break;
      case 'parabola':
        x = 2 * r.uniform() - 1;
        y = 2 * x * x - 0.667;
        break;
      case 'circulo': {
        const a = 2 * Math.PI * r.uniform();
        x = Math.cos(a);
        y = Math.sin(a);
        break;
      }
      case 'seno':
        x = 2 * r.uniform() - 1;
        y = Math.cos(2 * Math.PI * x);
        break;
      case 'cruz':
        x = 2 * r.uniform() - 1;
        y = (r.uniform() < 0.5 ? -1 : 1) * x;
        break;
      default:
        x = 2 * r.uniform() - 1;
        y = 2 * r.uniform() - 1;
    }
    xs.push(x + sigma * r.normal());
    ys.push(y + sigma * r.normal());
  }
  return { xs, ys };
}

function analyse(xs: number[], ys: number[], seed: number) {
  const rx = ranks(xs);
  const ry = ranks(ys);
  const I = pluginMI(rx, ry, BINS);
  // sesgo: la misma estimación con Y barajada (dependencia rota, información mutua verdadera = 0)
  const r = rng(seed + 977);
  let base = 0;
  for (let s = 0; s < SH; s++) {
    const idx = ry.slice();
    for (let i = idx.length - 1; i > 0; i--) {
      const j = Math.floor(r.uniform() * (i + 1));
      [idx[i], idx[j]] = [idx[j], idx[i]];
    }
    base += pluginMI(rx, idx, BINS);
  }
  base /= SH;
  const sorted = (v: number[]) => v.slice().sort((a, b) => a - b);
  const sx = sorted(xs);
  const sy = sorted(ys);
  const cuts = (s: number[]) => Array.from({ length: BINS - 1 }, (_, i) => s[Math.floor(((i + 1) * s.length) / BINS)]);
  return { r: pearson(xs, ys), rho: pearson(rx, ry), I, base, cx: cuts(sx), cy: cuts(sy), xmin: sx[0], xmax: sx[sx.length - 1], ymin: sy[0], ymax: sy[sy.length - 1] };
}

const VW = 380;
const VH = 380;
const PAD = 18;

export default function CorrelationVsMI({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [shape, setShape] = useState<Shape>('parabola');
  const [sigma, setSigma] = useState(0.1);
  const [n, setN] = useState(1500);
  const [seed, setSeed] = useState(3);
  const [grid, setGrid] = useState(false);

  const { xs, ys, a } = useMemo(() => {
    const { xs, ys } = gen(shape, n, sigma, seed);
    return { xs, ys, a: analyse(xs, ys, seed) };
  }, [shape, sigma, n, seed]);

  // escala fija para comparar formas: los datos viven en [-1.6, 1.6]
  const lim = 1.7;
  const sx = (x: number) => r2(PAD + ((x + lim) / (2 * lim)) * (VW - 2 * PAD));
  const sy = (y: number) => r2(VH - PAD - ((y + lim) / (2 * lim)) * (VH - 2 * PAD));
  const shown = Math.min(n, 700);
  const corrected = Math.max(0, a.I - a.base);
  const maxI = Math.log2(BINS);

  const msg =
    Math.abs(a.r) < 0.15 && corrected > 0.15
      ? { tone: 'warn' as const, text: en ? `Correlation is nearly zero ($r = ${f2(a.r, 2)}$), but estimated mutual information exceeds estimator bias by ${f2(corrected, 2)} bits: strong nonlinear dependence is invisible to $r$.` : `Correlación casi nula ($r = ${f2(a.r, 2)}$) pero información mutua estimada de ${f2(corrected, 2)} bits sobre el sesgo del estimador: hay una dependencia fuerte y no lineal que $r$ no ve.` }
      : Math.abs(a.r) >= 0.15
        ? { tone: 'info' as const, text: en ? `$r = ${f2(a.r, 2)}$: dependence here is largely linear and the measures agree.` : `$r = ${f2(a.r, 2)}$: aquí la dependencia es, en buena parte, lineal y las dos medidas están de acuerdo.` }
        : { tone: 'good' as const, text: en ? `Both measures are near zero: estimated mutual information above bias is ${f2(corrected, 2)} bits. Lower $n$ and see the estimator become positive even without dependence: that is its bias.` : `Ambas medidas están cerca de cero: la información mutua estimada sobre el sesgo es ${f2(corrected, 2)} bits. Baja $n$ y mira cómo el estimador sale positivo aunque no haya dependencia: ese es su sesgo.` };

  return (
    <Widget locale={locale}
      layout="bottom"
      onReset={() => {
        setShape('parabola');
        setSigma(0.1);
        setN(1500);
        setSeed(3);
        setGrid(false);
      }}
      hint={en ? 'Change the shape of the cloud. Correlation measures only linear dependence; mutual information measures any dependence (estimated here with a 6×6 equal-frequency grid).' : 'Cambia la forma de la nube. La correlación solo mide dependencia lineal; la información mutua mide cualquier dependencia (aquí, estimada con una rejilla de 6×6 casillas de igual frecuencia).'}
      controls={
        <>
          <Select label={en ? 'Dependence shape' : 'Forma de la dependencia'} value={shape} onChange={setShape} options={SHAPES.map((s, i) => ({ ...s, label: en ? ['Parabola: Y = X²', 'Line: Y = X', 'Circle: X² + Y² = 1', 'Wave: Y = cos(2πX)', 'Cross: Y = ±X', 'Independent'][i] : s.label }))} />
          <Slider label={en ? 'Noise σ' : 'Ruido σ'} value={sigma} min={0} max={1} step={0.05} onChange={setSigma} format={(v) => f2(v, 2)} />
          <Slider label={en ? 'Sample size n' : 'Tamaño de muestra n'} value={n} min={100} max={3000} step={100} onChange={setN} format={(v) => String(v)} />
          <Toggle label={en ? 'Show bins' : 'Mostrar casillas'} checked={grid} onChange={setGrid} />
          <Button onClick={() => setSeed(seed + 1)}>{en ? 'New sample' : 'Otra muestra'}</Button>
        </>
      }
      readouts={
        <>
          <Readout label="Pearson $r$" value={f2(a.r, 3)} color="var(--viz-1)" emphasis />
          <Readout label="Spearman $\rho$" value={f2(a.rho, 3)} />
          <Readout label="$\hat I$ plug-in (bits)" value={f2(a.I, 3)} color="var(--viz-5)" />
          <Readout label={en ? 'Bias (shuffling $Y$)' : 'Sesgo (barajando $Y$)'} value={f2(a.base, 3)} />
          <Readout label={en ? '$\\hat I$ minus bias' : '$\\hat I$ menos sesgo'} value={f2(corrected, 3)} color="var(--viz-5)" emphasis />
          <Callout tone={msg.tone}>
            <RichText text={msg.text} />
          </Callout>
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1fr) minmax(0, 0.7fr)', gap: '0.6rem', alignItems: 'center' }}>
        <svg viewBox={`0 0 ${VW} ${VH}`} style={{ display: 'block', width: '100%', height: 'auto', maxWidth: 460, margin: '0 auto' }} role="img" aria-label={en ? 'Sample scatter plot' : 'Nube de puntos de la muestra'}>
          <rect x={PAD} y={PAD} width={VW - 2 * PAD} height={VH - 2 * PAD} fill="none" stroke="var(--viz-axis)" strokeWidth={1} />
          {grid &&
            a.cx.map((c, i) => <line key={'gx' + i} x1={sx(c)} x2={sx(c)} y1={PAD} y2={VH - PAD} stroke="var(--ink-3)" strokeWidth={1} strokeDasharray="3 3" />)}
          {grid &&
            a.cy.map((c, i) => <line key={'gy' + i} x1={PAD} x2={VW - PAD} y1={sy(c)} y2={sy(c)} stroke="var(--ink-3)" strokeWidth={1} strokeDasharray="3 3" />)}
          {xs.slice(0, shown).map((x, i) => (
            <circle key={i} cx={sx(x)} cy={sy(ys[i])} r={2.4} fill="var(--viz-1)" opacity={0.5} />
          ))}
          <text x={VW - PAD - 6} y={VH - PAD - 8} textAnchor="end" fontSize={12} fill="var(--ink-2)" style={{ paintOrder: 'stroke', stroke: 'var(--viz-surface)', strokeWidth: 3 }}>
            X
          </text>
          <text x={PAD + 8} y={PAD + 16} fontSize={12} fill="var(--ink-2)" style={{ paintOrder: 'stroke', stroke: 'var(--viz-surface)', strokeWidth: 3 }}>
            Y
          </text>
        </svg>
        <svg viewBox="0 0 300 220" style={{ display: 'block', width: '100%', height: 'auto', maxWidth: 340, margin: '0 auto' }} role="img" aria-label={en ? 'Comparison of correlation and estimated mutual information' : 'Comparación de la correlación y la información mutua estimada'}>
          <text x={4} y={18} fontSize={12} fill="var(--ink-2)">
            {en ? 'Pearson r (−1 to 1)' : 'Pearson r (de −1 a 1)'}
          </text>
          <line x1={10} x2={290} y1={50} y2={50} stroke="var(--viz-axis)" strokeWidth={1} />
          <line x1={150} x2={150} y1={36} y2={64} stroke="var(--viz-axis)" strokeWidth={1} />
          <rect x={a.r >= 0 ? 150 : r2(150 + a.r * 140)} y={38} width={r2(Math.max(1, Math.abs(a.r) * 140))} height={24} fill="var(--viz-1)" opacity={0.88} />
          <text x={4} y={84} fontSize={11} fill="var(--viz-text)">
            −1
          </text>
          <text x={150} y={84} textAnchor="middle" fontSize={11} fill="var(--viz-text)">
            0
          </text>
          <text x={296} y={84} textAnchor="end" fontSize={11} fill="var(--viz-text)">
            1
          </text>
          <text x={4} y={124} fontSize={12} fill="var(--ink-2)">
            {en ? 'Estimated mutual information (bits)' : 'Información mutua estimada (bits)'}
          </text>
          <rect x={10} y={136} width={280} height={24} fill="var(--viz-grid)" opacity={0.5} />
          <rect x={10} y={136} width={r2((a.I / maxI) * 280)} height={24} fill="var(--viz-5)" opacity={0.88} />
          <line x1={r2(10 + (a.base / maxI) * 280)} x2={r2(10 + (a.base / maxI) * 280)} y1={130} y2={166} stroke="var(--ink)" strokeWidth={2} strokeDasharray="4 2" />
          <text x={r2(Math.max(26, 10 + (a.base / maxI) * 280))} y={182} textAnchor="middle" fontSize={11} fill="var(--ink)">
            {en ? 'bias' : 'sesgo'}
          </text>
          <text x={4} y={206} fontSize={11} fill="var(--viz-text)">
            0
          </text>
          <text x={296} y={206} textAnchor="end" fontSize={11} fill="var(--viz-text)">
            {f2(maxI, 2)} ({en ? 'maximum with' : 'máximo con'} {BINS}×{BINS} {en ? 'bins' : 'casillas'})
          </text>
        </svg>
      </div>
    </Widget>
  );
}
