import type { Locale } from '@/lib/i18n';
import { useMemo, useState } from 'react';
import { Widget, Plot, Curve, PointMark, Segment, Slider, Segmented, Toggle, Button, Readout, Callout, RichText, Legend, useNarrow, rng, type Vec2 } from '@/widgets/kit';
import { equiNodes, chebNodes, baryWeights, baryEval, lebesgueAt, trueWeights, PlotText, sci, sup, texSci, type NodeKind } from './lib';

/*
  Interactivo 1 de m09-l09: el laboratorio de Runge.
  Pregunta: ¿la divergencia de la interpolación de 1/(1 + 25x²) es culpa del grado o de los nodos?
  El lector elige el grado n (n + 1 nodos) y la familia de nodos (equiespaciados, Chebyshev, aleatorios uniformes
  con semilla) y, si quiere, añade a los datos un ruido uniforme de amplitud ε. Arriba, f y el interpolante (segunda
  forma baricéntrica); abajo, en escala logarítmica, el error |f − p| y la función de Lebesgue λ(x) = Σ|ℓ_j(x)|.
  Todo sale de un modelo explícito: la función de Runge, los nodos y la fórmula baricéntrica, evaluados aquí.
  La amplificación medida ‖p_ε − p‖∞/ε nunca supera Λ_n = max λ, y con nodos equiespaciados crece como 2^n.
*/

const runge = (x: number) => 1 / (1 + 25 * x * x);
const GRID = 601;
const TS = Array.from({ length: GRID }, (_, i) => -1 + (2 * i) / (GRID - 1));

function nodesFor(kind: NodeKind, n: number, seed: number): number[] {
  if (kind === 'equi') return equiNodes(n);
  if (kind === 'cheb') return chebNodes(n);
  const r = rng(seed);
  return Array.from({ length: n + 1 }, () => 2 * r.uniform() - 1).sort((a, b) => a - b);
}

const KINDS: { value: NodeKind; label: string }[] = [
  { value: 'equi', label: 'Equiespaciados' },
  { value: 'cheb', label: 'Chebyshev' },
  { value: 'rand', label: 'Aleatorios' },
];

export default function RungePlayground({ locale = 'es' }: { locale?: Locale }) {
  const tr = (es: string, en: string) => locale === 'en' ? en : es;
  const [kind, setKind] = useState<NodeKind>('equi');
  const [n, setN] = useState(12);
  const [noisy, setNoisy] = useState(false);
  const [le, setLe] = useState(-6);
  const [seed, setSeed] = useState(7);
  const narrow = useNarrow();
  const eps = noisy ? 10 ** le : 0;

  const r = useMemo(() => {
    const x = nodesFor(kind, n, seed);
    const w = baryWeights(x, kind === 'rand' ? undefined : kind);
    const wt = trueWeights(x);
    const f = x.map(runge);
    const g = rng(1000 + seed);
    const fe = f.map((v) => v + eps * (2 * g.uniform() - 1));
    let maxErr = 0;
    let maxErrNoisy = 0;
    let maxDiff = 0;
    let Lam = 0;
    const p: Vec2[] = [];
    const errPts: Vec2[] = [];
    const lebPts: Vec2[] = [];
    for (const t of TS) {
      const pc = baryEval(x, w, f, t);
      const pe = eps > 0 ? baryEval(x, w, fe, t) : pc;
      const e = Math.abs(runge(t) - pe);
      const lam = lebesgueAt(x, wt, t);
      maxErr = Math.max(maxErr, Math.abs(runge(t) - pc));
      maxErrNoisy = Math.max(maxErrNoisy, e);
      maxDiff = Math.max(maxDiff, Math.abs(pe - pc));
      Lam = Math.max(Lam, lam);
      p.push([t, Math.max(-5, Math.min(5, pe))]);
      errPts.push([t, Math.log10(Math.max(e, 1e-17))]);
      lebPts.push([t, Math.log10(lam)]);
    }
    return { x, fe, p, errPts, lebPts, maxErr, maxErrNoisy, amp: eps > 0 ? maxDiff / eps : NaN, Lam };
  }, [kind, n, eps, seed]);

  const top = Math.max(2, Math.ceil(Math.max(...r.lebPts.map((q) => q[1]), ...r.errPts.map((q) => q[1]))) + 1);
  // suelo: unas décadas por debajo del error típico (en los nodos el error es 0 y la curva baja hasta el suelo)
  const sortedErr = r.errPts.map((q) => q[1]).sort((a, b) => a - b);
  const median = sortedErr[Math.floor(sortedErr.length / 2)];
  const bottom = Math.max(-17, Math.min(-4, Math.floor(median) - 4, noisy ? le - 2 : 0));
  const tickStep = top - bottom > 20 ? 4 : 2;
  const xl = -1.34;
  const ticks: number[] = [];
  for (let k = Math.ceil(bottom / tickStep) * tickStep; k <= top; k += tickStep) ticks.push(k);

  const blown = r.maxErrNoisy > 1;
  const status = (() => {
    if (locale === 'en') {
      if (kind === 'cheb') return { tone: 'good' as const, text: `With Chebyshev nodes $\\Lambda_n = ${r.Lam.toFixed(2)}$: it grows as $\\tfrac{2}{\\pi}\\log n$, and for this function error tends to decrease as degree rises, though not necessarily at every step.` };
      if (kind === 'equi' && blown) return { tone: 'warn' as const, text: `Equally spaced nodes: $\\Lambda_n \\approx ${texSci(r.Lam, 2)}$. The interpolant oscillates near the ends and increasing degree worsens error.` };
      if (kind === 'rand') return { tone: 'warn' as const, text: 'Uniform random nodes: large gaps near the ends inflate the Lebesgue function. Try another sample.' };
      return null;
    }
    if (kind === 'cheb') return { tone: 'good' as const, text: `Con nodos de Chebyshev $\\Lambda_n = ${r.Lam.toFixed(2)}$: crece como $\\tfrac{2}{\\pi}\\log n$, y para esta función el error tiende a bajar al subir el grado, aunque no necesariamente en cada paso.` };
    if (kind === 'equi' && blown) return { tone: 'warn' as const, text: `Nodos equiespaciados: $\\Lambda_n \\approx ${texSci(r.Lam, 2)}$. El interpolante oscila cerca de los extremos y subir el grado empeora el error.` };
    if (kind === 'rand') return { tone: 'warn' as const, text: 'Nodos aleatorios uniformes: los huecos grandes cerca de los extremos disparan la función de Lebesgue. Prueba otra muestra.' };
    return null;
  })();

  return (
    <Widget locale={locale}
      onReset={() => {
        setKind('equi');
        setN(12);
        setNoisy(false);
        setLe(-6);
        setSeed(7);
      }}
      hint={tr("Sube el grado con nodos equiespaciados y luego cambia a Chebyshev. Activa el ruido: la amplificación medida nunca pasa de $\\Lambda_n$.", "Increase degree with equally spaced nodes, then switch to Chebyshev. Enable noise: measured amplification never exceeds $\\Lambda_n$.")}
      controls={
        <>
          <Segmented label={tr("Nodos", "Nodes")} value={kind} options={KINDS.map((o) => ({ ...o, label: locale === 'en' ? ({ equi: 'Equally spaced', cheb: 'Chebyshev', rand: 'Random' })[o.value] : o.label }))} onChange={setKind} />
          <Slider label={tr("Grado $n$ ($n + 1$ nodos)", "Degree $n$ ($n + 1$ nodes)")} value={n} min={2} max={40} step={1} onChange={(v) => setN(Math.round(v))} format={(v) => String(Math.round(v))} />
          <Toggle label={tr("Ruido en los datos", "Noise in data")} checked={noisy} onChange={setNoisy} />
          <Slider label={tr("Amplitud del ruido $\\varepsilon$", "Noise amplitude $\\varepsilon$")} value={le} min={-12} max={-2} step={1} onChange={setLe} format={(v) => `1e${Math.round(v)}`.replace('-', '−')} disabled={!noisy} color="var(--viz-8)" />
          {kind === 'rand' && (
            <Button onClick={() => setSeed((s) => s + 1)}>{tr("Otra muestra de nodos", "Another node sample")}</Button>
          )}
        </>
      }
      readouts={
        <>
          <Readout label={tr("Constante de Lebesgue $\\Lambda_n$", "Lebesgue constant $\\Lambda_n$")} value={sci(r.Lam, 3)} color="var(--viz-7)" emphasis />
          <Readout label={tr("Error $\\|f - p\\|_\\infty$ sin ruido", "Error $\\|f - p\\|_\\infty$ without noise")} value={sci(r.maxErr, 2)} />
          {noisy && <Readout label={tr("Error con ruido $\\|f - p_\\varepsilon\\|_\\infty$", "Error with noise $\\|f - p_\\varepsilon\\|_\\infty$")} value={sci(r.maxErrNoisy, 2)} color="var(--viz-8)" />}
          {noisy && <Readout label={tr("Amplificación medida $\\|p_\\varepsilon - p\\|_\\infty / \\varepsilon$", "Measured amplification $\\|p_\\varepsilon - p\\|_\\infty / \\varepsilon$")} value={sci(r.amp, 3)} emphasis />}
          {status && (
            <Callout tone={status.tone}>
              <RichText text={status.text} />
            </Callout>
          )}
        </>
      }
    >
      <Plot x={[xl, 1.05]} y={[-0.75, 1.65]} equal={false} height={narrow ? 230 : 290} grid={false} axes={false} ticks={false} margin={{ left: 4, right: 8, top: 6, bottom: 4 }} ariaLabel={tr("Función de Runge y su interpolante polinómico", "Runge function and its polynomial interpolant")}>
        {[-0.5, 0, 0.5, 1, 1.5].map((v) => (
          <g key={v}>
            <Segment from={[-1.05, v]} to={[1.05, v]} color={v === 0 ? 'var(--viz-axis)' : 'var(--viz-grid)'} width={v === 0 ? 1.25 : 1} />
            <PlotText at={[-1.07, v]} anchor="end" style={{ fontWeight: 400, fontSize: 11, fill: 'var(--viz-text)' }}>
              {String(v).replace('-', '−')}
            </PlotText>
          </g>
        ))}
        {[-1, -0.5, 0.5, 1].map((v) => (
          <PlotText key={`x${v}`} at={[v, -0.66]} style={{ fontWeight: 400, fontSize: 11, fill: 'var(--viz-text)' }}>
            {String(v).replace('-', '−')}
          </PlotText>
        ))}
        <Curve points={TS.map((t) => [t, runge(t)] as Vec2)} color="var(--ink-2)" width={1.75} dashed />
        <Curve points={r.p} color="var(--viz-1)" width={2.25} />
        {r.x.map((xj, j) => (
          <PointMark key={j} at={[xj, r.fe[j]]} color="var(--viz-1)" r={narrow ? 3 : 3.5} />
        ))}
      </Plot>
      <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0.5rem 0 0.1rem 0.25rem' }}>
        <RichText text={tr("Escala logarítmica: error $|f(x) - p(x)|$ y función de Lebesgue $\\lambda(x) = \\sum_j |\\ell_j(x)|$", "Log scale: error $|f(x) - p(x)|$ and Lebesgue function $\\lambda(x) = \\sum_j |\\ell_j(x)|$")} />
      </div>
      <Plot x={[xl, 1.05]} y={[bottom - 0.09 * (top - bottom), top + 0.05 * (top - bottom)]} equal={false} height={narrow ? 180 : 210} grid={false} axes={false} ticks={false} margin={{ left: 4, right: 8, top: 6, bottom: 4 }} ariaLabel={tr("Error y función de Lebesgue en escala logarítmica", "Error and Lebesgue function on a log scale")}>
        {ticks.map((k) => (
          <g key={k}>
            <Segment from={[-1.05, k]} to={[1.05, k]} color="var(--viz-grid)" width={1} />
            <PlotText at={[-1.07, k]} anchor="end" style={{ fontWeight: 400, fontSize: 11, fill: 'var(--viz-text)' }}>
              {`10${sup(k)}`}
            </PlotText>
          </g>
        ))}
        {[-1, -0.5, 0, 0.5, 1].map((v) => (
          <PlotText key={v} at={[v, bottom - 0.05 * (top - bottom)]} style={{ fontWeight: 400, fontSize: 11, fill: 'var(--viz-text)' }}>
            {String(v).replace('-', '−')}
          </PlotText>
        ))}
        {noisy && <Segment from={[-1.05, le]} to={[1.05, le]} color="var(--viz-8)" width={1.25} dashed opacity={0.8} />}
        <Curve points={r.lebPts} color="var(--viz-7)" width={2} />
        <Curve points={r.errPts.map(([x, y]) => [x, Math.max(bottom, y)] as Vec2)} color="var(--viz-8)" width={1.5} />
      </Plot>
      <div style={{ marginTop: '0.4rem' }}>
        <Legend
          items={[
            { label: '$f(x) = 1/(1 + 25x^2)$', color: 'var(--ink-2)', kind: 'dash' },
            { label: tr("interpolante $p$ y nodos", "interpolant $p$ and nodes"), color: 'var(--viz-1)', kind: 'line' },
            { label: 'error $|f - p|$', color: 'var(--viz-8)', kind: 'line' },
            { label: tr('función de Lebesgue $\\lambda(x)$', 'Lebesgue function $\\lambda(x)$'), color: 'var(--viz-7)', kind: 'line' },
            ...(noisy ? [{ label: tr('amplitud del ruido $\\varepsilon$', 'noise amplitude $\\varepsilon$'), color: 'var(--viz-8)', kind: 'dash' as const }] : []),
          ]}
        />
      </div>
    </Widget>
  );
}
