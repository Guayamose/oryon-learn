import { useMemo, useState } from 'react';
import {
  Widget,
  Plot,
  FunctionGraph,
  Segment,
  PointMark,
  Draggable,
  Slider,
  Segmented,
  Toggle,
  Readout,
  Callout,
  RichText,
  Legend,
  Player,
  useStepper,
  ROLE,
} from '@/widgets/kit';
import { nsPoly, CUBIC, MUON, num, sci, px, svgText, useElementWidth, useNarrow, type Coeffs } from './lib';

/*
  Interactivo 2 de m02-l25: llevar todos los valores singulares a 1.
  Pregunta: ¿cómo puede una iteración que solo multiplica matrices aproximar UVᵀ, y qué decide si converge?
  Un polinomio impar p(X) = aX + b(XXᵀ)X + c(XXᵀ)²X actúa sobre cada valor singular como σ ↦ p(σ). A la izquierda,
  la gráfica de p con la diagonal y la escalera (cobweb) de un σ de prueba arrastrable; a la derecha, la evolución
  de diez valores singulares, de un gradiente típico, en escala logarítmica. El lector compara la cúbica clásica con
  la quíntica de Muon, ajusta sus propios coeficientes y descubre por qué hay que normalizar antes.
*/

type PolyKey = 'cubic' | 'muon' | 'custom';
const POLYS: { value: PolyKey; label: string }[] = [
  { value: 'cubic', label: 'Cúbica' },
  { value: 'muon', label: 'Quíntica (Muon)' },
  { value: 'custom', label: 'A medida' },
];
const K = 12;
const NS = 10;
const RATIO = 0.5;
const DEF = { poly: 'cubic' as PolyKey, normalize: true, scale: 1, probe: 0.06, custom: [3, -3.2, 1.2] as Coeffs };

/** color del valor singular i (0 = el mayor): de azul a naranja */
const colorOf = (i: number) => `color-mix(in oklab, var(--viz-1) ${Math.round(100 - (i / (NS - 1)) * 100)}%, var(--viz-2))`;

/** Mayor σ₀ tal que todo σ en (0, σ₀] sigue en (0, 3) durante 40 iteraciones (borde de la cuenca útil). */
function basinEdge(c: Coeffs): number {
  let last = 0;
  for (let i = 1; i <= 3000; i++) {
    let s = (i / 3000) * 3;
    let ok = true;
    for (let it = 0; it < 40; it++) {
      s = nsPoly(c, s);
      if (!(s > 0 && s < 3)) {
        ok = false;
        break;
      }
    }
    if (!ok) break;
    last = (i / 3000) * 3;
  }
  return last;
}

export default function NewtonSchulzPolynomial({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [poly, setPoly] = useState<PolyKey>(DEF.poly);
  const [custom, setCustom] = useState<Coeffs>(DEF.custom);
  const [normalize, setNormalize] = useState(DEF.normalize);
  const [scale, setScale] = useState(DEF.scale);
  const [probe, setProbe] = useState(DEF.probe);
  const stepper = useStepper(K + 1, { interval: 650, startAtEnd: true });
  const narrow = useNarrow();
  const [ref, width] = useElementWidth<HTMLDivElement>(360);
  const k = stepper.step;

  const c: Coeffs = poly === 'cubic' ? CUBIC : poly === 'muon' ? MUON : custom;
  const edge = useMemo(() => basinEdge(c), [c[0], c[1], c[2]]); // eslint-disable-line react-hooks/exhaustive-deps

  // valores singulares iniciales de un "gradiente": decaimiento geométrico de razón 0.5
  const raw = Array.from({ length: NS }, (_, i) => scale * RATIO ** i);
  const fro = Math.sqrt(raw.reduce((s, x) => s + x * x, 0));
  const init = normalize ? raw.map((x) => x / fro) : raw;
  const traj = useMemo(() => {
    return init.map((s0) => {
      const out = [s0];
      let s = s0;
      for (let it = 0; it < K; it++) {
        s = Number.isFinite(s) && Math.abs(s) < 1e6 ? nsPoly(c, s) : s;
        out.push(s);
      }
      return out;
    });
  }, [init.join(','), c[0], c[1], c[2]]); // eslint-disable-line react-hooks/exhaustive-deps

  const now = traj.map((t) => t[k]);
  const finite = now.filter((s) => Number.isFinite(s) && Math.abs(s) < 1e6);
  const diverged = finite.length < now.length || now.some((s) => Math.abs(s) > 50);
  const negative = now.some((s) => s < 0);
  const minS = Math.min(...now);
  const maxS = Math.max(...now);
  const dist = Math.max(...now.map((s) => Math.abs(s - 1)));
  const matmuls = (c[2] === 0 ? 2 : 3) * k;
  const tooBig = init[0] > edge + 1e-9;

  // escalera del σ de prueba
  const cobweb: [number, number][] = [[probe, 0]];
  {
    let s = probe;
    for (let it = 0; it < k; it++) {
      const ns = nsPoly(c, s);
      if (!Number.isFinite(ns) || Math.abs(ns) > 4) break;
      cobweb.push([s, ns], [ns, ns]);
      s = ns;
    }
  }
  const probeNow = (() => {
    let s = probe;
    for (let it = 0; it < k; it++) s = nsPoly(c, s);
    return s;
  })();

  const status = diverged
    ? { tone: 'warn' as const, text: (en ? 'A singular value started outside the basin and the iteration explodes. Normalize before iterating.' : 'Algún valor singular empezó fuera de la cuenca y la iteración explota. Normaliza antes de iterar.') }
    : negative
      ? { tone: 'warn' as const, text: (en ? 'A singular value crossed zero: the iteration converges, but to $-1$ in that direction. The result is not $\\mat{U}\\mat{V}\\T$.' : 'Un valor singular ha cruzado el cero: la iteración converge, pero a $-1$ en esa dirección. El resultado no es $\\mat{U}\\mat{V}\\T$.') }
      : tooBig
        ? { tone: 'warn' as const, text: en ? `$\\sigma_{\\max}$ exceeds the basin boundary (${num(edge, 3)}).` : `$\\sigma_{\\max}$ supera el borde de la cuenca (${num(edge, 3)}).` }
        : poly === 'muon' && k >= 6
          ? { tone: 'info' as const, text: (en ? 'The quintic does not converge to 1: values oscillate in a band around 1. Muon accepts this in exchange for speed.' : 'La quíntica no converge a 1: los valores quedan oscilando en una banda alrededor de 1. Muon lo da por bueno a cambio de rapidez.') }
          : dist < 1e-3
            ? { tone: 'good' as const, text: (en ? 'All singular values are within $10^{-3}$ of 1: $\\mat{X}_k \\approx \\mat{U}\\mat{V}\\T$.' : 'Todos los valores singulares están a menos de $10^{-3}$ de 1: $\\mat{X}_k \\approx \\mat{U}\\mat{V}\\T$.') }
            : null;

  const reset = () => {
    setPoly(DEF.poly);
    setCustom(DEF.custom);
    setNormalize(DEF.normalize);
    setScale(DEF.scale);
    setProbe(DEF.probe);
    stepper.setPlaying(false);
    stepper.setStep(K);
  };

  // panel derecho: trayectorias en escala logarítmica
  const W = Math.max(240, width);
  const H = narrow ? 230 : 300;
  const L = 40;
  const Rm = 12;
  const T = 12;
  const B = 30;
  const lo = -3.3;
  const hi = Math.log10(4);
  const xOf = (it: number) => L + (it / K) * (W - L - Rm);
  const yOf = (s: number) => {
    const v = Math.log10(Math.min(Math.max(Math.abs(s), 10 ** lo), 10 ** hi));
    return T + ((hi - v) / (hi - lo)) * (H - T - B);
  };

  const yMax = poly === 'cubic' ? 1.6 : 1.9;
  return (
    <Widget
      onReset={reset}
      hint={en ? "Play the iterations, change the polynomial and drag the test $\\sigma$. Disable normalization and increase the scale to see what fails." : "Reproduce las iteraciones, cambia el polinomio y arrastra el $\\sigma$ de prueba. Desactiva la normalización y sube la escala para ver qué falla."}
      controls={
        <>
          <Segmented label={en ? "Polynomial" : "Polinomio"} value={poly} options={en ? POLYS.map(({ value }) => ({ value, label: value === 'cubic' ? 'Cubic' : value === 'muon' ? 'Quintic (Muon)' : 'Custom' })) : POLYS} onChange={setPoly} />
          {poly === 'custom' && (
            <>
              <Slider label={en ? "$a$ (slope at 0)" : "$a$ (pendiente en 0)"} value={custom[0]} min={1} max={4.5} step={0.05} onChange={(v) => setCustom([v, custom[1], custom[2]])} format={(v) => num(v, 2)} />
              <Slider label="$b$" value={custom[1]} min={-7} max={0} step={0.05} onChange={(v) => setCustom([custom[0], v, custom[2]])} format={(v) => num(v, 2)} />
              <Slider label="$c$" value={custom[2]} min={0} max={3.5} step={0.05} onChange={(v) => setCustom([custom[0], custom[1], v])} format={(v) => num(v, 2)} />
            </>
          )}
          <Toggle label={en ? "Normalize: $\\mat{X}_0 = \\mat{G}/\\|\\mat{G}\\|_F$" : "Normalizar: $\\mat{X}_0 = \\mat{G}/\\|\\mat{G}\\|_F$"} checked={normalize} onChange={setNormalize} />
          <Slider label={en ? "Scale of $\\mat{G}$ ($\\sigma_1$)" : "Escala de $\\mat{G}$ ($\\sigma_1$)"} value={scale} min={0.2} max={3} step={0.05} onChange={setScale} format={(v) => num(v, 2)} disabled={normalize} />
          <Player stepper={stepper} label={(s) => `k = ${s}`} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Iteration $k$" : "Iteración $k$"} value={String(k)} />
          <Readout label={en ? "$\\sigma_{\\min}$ and $\\sigma_{\\max}$ of $\\mat{X}_k$" : "$\\sigma_{\\min}$ y $\\sigma_{\\max}$ de $\\mat{X}_k$"} value={`${sci(minS, 3)},  ${sci(maxS, 3)}`} />
          <Readout label="$\max_i |\sigma_i - 1| = \|\mat{X}_k - \mat{U}\mat{V}\T\|_2$" value={diverged ? '∞' : sci(dist, 3)} emphasis />
          <Readout label={en ? "$p'(0) = a$: growth of small $\\sigma$" : "$p'(0) = a$: crecimiento de los $\\sigma$ pequeños"} value={`× ${num(c[0], 3)}`} />
          <Readout label={en ? "Useful basin boundary" : "Borde de la cuenca útil"} value={num(edge, 3)} />
          <Readout label={en ? "Matrix products so far" : "Productos de matrices hasta ahora"} value={String(matmuls)} />
          {status && (
            <Callout tone={status.tone}>
              <RichText text={status.text} />
            </Callout>
          )}
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1fr) minmax(0, 1fr)', gap: '0.75rem', alignItems: 'start' }}>
        <div style={{ minWidth: 0 }}>
          <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.2rem 0.25rem' }}>
            <RichText text={en ? "$p(\\sigma)$ and the cobweb for a test $\\sigma$" : "$p(\\sigma)$ y la escalera de un $\\sigma$ de prueba"} />
          </div>
          <Plot x={[-0.3, 2.2]} y={[-0.7, yMax]} equal={false} height={narrow ? 260 : 300} xStep={0.5} yStep={0.5} grid="major" ariaLabel={en ? "Newton–Schulz polynomial and its iteration cobweb" : "Polinomio de Newton-Schulz y su escalera de iteración"}>
            <Segment from={[0, 0]} to={[2.2, 2.2]} color="var(--ink-3)" width={1} dashed />
            <Segment from={[0, 1]} to={[2.2, 1]} color="var(--ink-3)" width={1} opacity={0.6} />
            {edge < 2.2 && <Segment from={[edge, -0.7]} to={[edge, yMax]} color={ROLE.v} width={1.25} dashed />}
            <FunctionGraph f={(s) => nsPoly(c, s)} color={ROLE.w} width={2.5} />
            {cobweb.length > 1 && cobweb.slice(1).map((pt, i) => <Segment key={i} from={cobweb[i]} to={pt} color={ROLE.u} width={1.4} opacity={0.85} />)}
            {now.map((s, i) => (Number.isFinite(s) && s > -0.7 && s < 2.2 ? <PointMark key={i} at={[s, 0]} color={colorOf(i)} r={3.5} /> : null))}
            <Draggable value={[probe, 0]} onChange={(p) => setProbe(Math.min(2.15, Math.max(0.005, p[0])))} constrain={(p) => [Math.min(2.15, Math.max(0.005, p[0])), 0]} color={ROLE.u} r={6.5} name={en ? "test sigma" : "sigma de prueba"} label="\sigma" labelOffset={[-6, 20]} />
          </Plot>
          <div style={{ font: '0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0.2rem 0.25rem' }}>
            <RichText text={en ? `$\\sigma$ test: $${num(probe, 3).replace('−', '-')} \\to ${Math.abs(probeNow) < 1e3 ? num(probeNow, 4).replace('−', '-') : '\\infty'}$ after $k = ${k}$ iterations` : `$\\sigma$ de prueba: $${num(probe, 3).replace('−', '-')} \\to ${Math.abs(probeNow) < 1e3 ? num(probeNow, 4).replace('−', '-') : '\\infty'}$ tras $k = ${k}$ iteraciones`} />
          </div>
        </div>
        <div ref={ref} style={{ minWidth: 0 }}>
          <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.2rem 0.25rem' }}>
            <RichText text={en ? "The ten $\\sigma_i$ of $\\mat{X}_k$ (log scale)" : "Los diez $\\sigma_i$ de $\\mat{X}_k$ (escala log)"} />
          </div>
          <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={en ? "Evolution of singular values across iterations" : "Evolución de los valores singulares con las iteraciones"} style={{ display: 'block', maxWidth: '100%', height: 'auto' }}>
            {[-3, -2, -1, 0].map((e) => (
              <g key={e}>
                <line x1={L} x2={W - Rm} y1={px(yOf(10 ** e))} y2={px(yOf(10 ** e))} stroke={e === 0 ? 'var(--viz-axis)' : 'var(--viz-grid)'} strokeWidth={e === 0 ? 1.5 : 1} />
                <text x={L - 6} y={px(yOf(10 ** e))} textAnchor="end" dominantBaseline="middle" style={svgText}>
                  {e === 0 ? '1' : `1e${e}`.replace('-', '−')}
                </text>
              </g>
            ))}
            {[0, 2, 4, 6, 8, 10, 12].map((it) => (
              <text key={it} x={px(xOf(it))} y={H - B + 15} textAnchor="middle" style={svgText}>
                {it}
              </text>
            ))}
            <text x={W - Rm} y={H - 2} textAnchor="end" style={svgText}>
              {en ? "iteration k" : "iteración k"}
            </text>
            <line x1={px(xOf(k))} x2={px(xOf(k))} y1={T} y2={H - B} stroke="var(--ink-3)" />
            {traj.map((t, i) => {
              const pts = t
                .slice(0, k + 1)
                .map((s, it) => `${px(xOf(it))},${px(yOf(s))}`)
                .join(' ');
              return (
                <g key={i}>
                  <polyline points={pts} fill="none" stroke={colorOf(i)} strokeWidth={1.8} strokeLinejoin="round" />
                  {t.slice(0, k + 1).map((s, it) =>
                    s < 0 ? <circle key={it} cx={px(xOf(it))} cy={px(yOf(s))} r={3} fill="var(--viz-surface)" stroke={colorOf(i)} strokeWidth={1.5} /> : null,
                  )}
                  <circle cx={px(xOf(k))} cy={px(yOf(t[k]))} r={3.5} fill={colorOf(i)} stroke="var(--viz-surface)" strokeWidth={1.2} />
                </g>
              );
            })}
          </svg>
        </div>
      </div>
      <div style={{ marginTop: '0.4rem' }}>
        <Legend
          items={[
            { label: '$p(\\sigma)$', color: ROLE.w, kind: 'line' },
            { label: 'diagonal $p(\\sigma) = \\sigma$', color: 'var(--ink-3)', kind: 'dash' },
            { label: (en ? 'basin boundary' : 'borde de la cuenca'), color: ROLE.v, kind: 'dash' },
            { label: (en ? 'test $\\sigma$ cobweb' : 'escalera del $\\sigma$ de prueba'), color: ROLE.u, kind: 'line' },
            { label: (en ? '$\\sigma_i$: largest (blue) to smallest (orange); hollow if negative' : '$\\sigma_i$: del mayor (azul) al menor (naranja); hueco si es negativo'), color: colorOf(4), kind: 'dot' },
          ]}
        />
      </div>
    </Widget>
  );
}
