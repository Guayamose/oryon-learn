import { useId, useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Toggle, Button, Readout, Callout, RichText, Legend, useWidth, useNarrow, rng } from '@/widgets/kit';
import { expectedRegret, ktBits, lapBits, log2, makeTables, mlBits, num, px } from './lib';

/*
  Interactivo 2 de m07-l07: «Aprender mientras se comprime».
  Pregunta: ¿cuánto cuesta no conocer θ, y por qué Krichevsky-Trofimov es mejor que Laplace?
  Se genera una secuencia binaria y se trazan, en función del tiempo t (escala logarítmica), los bits que el código gasta de más
  respecto al mejor modelo iid en retrospectiva (el regret) para KT y para Laplace. Abajo, el regret esperado en el horizonte n
  como función de θ, calculado exacto sumando sobre la binomial: KT es plano, Laplace tiene forma de U y explota en los extremos.
*/

const NMAX = 2000;
const T = makeTables(NMAX);
type Mode = 'bern' | 'zeros' | 'alt';

const txt = { fontFamily: 'var(--font-sans)', fontSize: 11, fill: 'var(--ink-3)', fontVariantNumeric: 'tabular-nums' as const };
const halo = { paintOrder: 'stroke' as const, stroke: 'var(--viz-surface)', strokeWidth: 3, strokeLinejoin: 'round' as const };

function niceCeil(v: number): number {
  const step = v <= 6 ? 1 : v <= 14 ? 2 : 5;
  return Math.max(step, Math.ceil(v / step) * step);
}
function yTicks(top: number): number[] {
  const step = top <= 6 ? 1 : top <= 14 ? 2 : 5;
  const t: number[] = [];
  for (let v = 0; v <= top + 1e-9; v += step) t.push(v);
  return t;
}

export default function KtLaplaceRegret({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const clipId = 'ktl' + useId().replace(/:/g, '');
  const [theta, setTheta] = useState(0.03);
  const [n, setN] = useState(500);
  const [mode, setMode] = useState<Mode>('bern');
  const [seed, setSeed] = useState(5);
  const [theory, setTheory] = useState(true);
  const [wrapRef, w] = useWidth<HTMLDivElement>(560, 280);
  const narrow = useNarrow();

  const unif = useMemo(() => {
    const r = rng(seed * 104729 + 7);
    return Array.from({ length: NMAX }, () => r.uniform());
  }, [seed]);

  const seq = useMemo(() => {
    const x = new Uint8Array(NMAX);
    for (let t = 0; t < NMAX; t++) x[t] = mode === 'zeros' ? 0 : mode === 'alt' ? t % 2 : unif[t] < theta ? 1 : 0;
    return x;
  }, [mode, theta, unif]);

  // regret de cada código respecto al mejor θ en retrospectiva, para t = 1..n
  const path = useMemo(() => {
    const kt = new Float64Array(NMAX + 1);
    const lp = new Float64Array(NMAX + 1);
    const kt0 = new Float64Array(NMAX + 1);
    const lp0 = new Float64Array(NMAX + 1);
    const ml = new Float64Array(NMAX + 1);
    const known = new Float64Array(NMAX + 1);
    let k = 0;
    const th = mode === 'zeros' ? 0 : mode === 'alt' ? 0.5 : theta;
    for (let t = 1; t <= NMAX; t++) {
      k += seq[t - 1];
      kt0[t] = ktBits(T, t, k);
      lp0[t] = lapBits(T, t, k);
      ml[t] = mlBits(t, k);
      kt[t] = kt0[t] - ml[t];
      lp[t] = lp0[t] - ml[t];
      const px1 = seq[t - 1] ? th : 1 - th;
      known[t] = known[t - 1] - (px1 > 0 ? log2(px1) : 0);
    }
    return { kt, lp, kt0, lp0, ml, known };
  }, [seq, mode, theta]);

  // regret esperado en el horizonte n, función de θ (exacto)
  const curves = useMemo(() => {
    const pts = Array.from({ length: 101 }, (_, i) => i / 100);
    return { pts, kt: pts.map((th) => expectedRegret(T, n, th, 'kt')), lp: pts.map((th) => expectedRegret(T, n, th, 'lap')) };
  }, [n]);

  const ones = (() => {
    let k = 0;
    for (let t = 0; t < n; t++) k += seq[t];
    return k;
  })();

  const regKT = path.kt[n];
  const regLP = path.lp[n];
  const thEff = mode === 'zeros' ? 0 : mode === 'alt' ? 0.5 : theta;
  const half = 0.5 * log2(n);

  // ---------- geometría ----------
  const ml = 38;
  const mr = 12;
  const mt = 10;
  const HA = narrow ? 240 : 300;
  const HB = narrow ? 190 : 210;
  const mb = 30;
  const XA = (t: number) => px(ml + (Math.log10(t) / Math.log10(n)) * (w - ml - mr));
  let topA = 0;
  for (let t = 1; t <= n; t++) topA = Math.max(topA, path.kt[t], path.lp[t]);
  topA = niceCeil(Math.max(topA, half + 1, 3) * 1.02);
  const YA = (v: number) => px(mt + (1 - v / topA) * (HA - mt - mb));
  const tickT: number[] = [];
  for (let e = 0; 10 ** e <= n; e++) tickT.push(10 ** e);
  const lineA = (arr: Float64Array) => {
    let d = '';
    for (let t = 1; t <= n; t += 1) d += `${t === 1 ? 'M' : 'L'}${XA(t)},${YA(arr[t])}`;
    return d;
  };
  const curveFn = (f: (t: number) => number) => {
    let d = '';
    for (let i = 0; i <= 80; i++) {
      const t = 10 ** ((i / 80) * Math.log10(n));
      d += `${i === 0 ? 'M' : 'L'}${XA(t)},${YA(f(t))}`;
    }
    return d;
  };

  const topB = niceCeil(Math.max(Math.max(...curves.lp), Math.max(...curves.kt), half + 1) * 1.04);
  const XB = (th: number) => px(ml + th * (w - ml - mr));
  const YB = (v: number) => px(mt + (1 - v / topB) * (HB - mt - mb));
  const pathB = (ys: number[]) => ys.map((v, i) => `${i === 0 ? 'M' : 'L'}${XB(curves.pts[i])},${YB(v)}`).join('');
  const ktAt = expectedRegret(T, n, thEff, 'kt');
  const lpAt = expectedRegret(T, n, thEff, 'lap');

  const reset = () => {
    setTheta(0.03);
    setN(500);
    setMode('bern');
    setSeed(5);
    setTheory(true);
  };

  const note = (() => {
    if (mode === 'alt')
      return { tone: 'warn' as const, text: en ? 'The sequence $0101\\ldots$ is perfectly predictable, but regret is measured against iid models, whose best choice is $\\theta = 1/2$: 1 bit per symbol. KT achieves this with almost no loss; a model using the previous symbol would cost nearly 0. Regret depends on the comparison class.' : 'La secuencia $0101\\ldots$ es perfectamente predecible, pero el regret se mide frente a la clase de modelos iid, y entre esos el mejor es $\\theta = 1/2$: 1 bit por símbolo. KT lo logra casi sin pérdida; un modelo con contexto del símbolo anterior costaría casi 0. El regret depende de la clase con que se compara.' };
    if (thEff < 0.06 || thEff > 0.94)
      return { tone: 'info' as const, text: en ? `Near the edge, Laplace assigns mass to an almost impossible event and pays ${num(regLP, 1)} extra bits (on all zeros it reaches $\\log_2(n+1) = ${num(log2(n + 1), 1)}$). KT pays ${num(regKT, 1)} and never exceeds $\\tfrac12\\log_2 n + 1 = ${num(half + 1, 1)}$.` : `Cerca del extremo, Laplace regala masa a lo que casi nunca ocurre y paga ${num(regLP, 1)} bits de más (en la secuencia de ceros llegaría a $\\log_2(n+1) = ${num(log2(n + 1), 1)}$). KT paga ${num(regKT, 1)} y nunca pasa de $\\tfrac12\\log_2 n + 1 = ${num(half + 1, 1)}$.` };
    if (Math.abs(thEff - 0.5) < 0.12)
      return { tone: 'info' as const, text: en ? `At the center Laplace wins: it pays ${num(regLP, 1)} bits and KT ${num(regKT, 1)}. At $\\theta = 1/2$ the gap tends to $\\log_2(\\pi/2) = 0.65$ bits: KT's premium for boundedness at the edges.` : `En el centro Laplace gana: paga ${num(regLP, 1)} bits y KT ${num(regKT, 1)}. En $\\theta = 1/2$ la diferencia tiende a $\\log_2(\\pi/2) = 0.65$ bits: es la prima que KT paga por estar acotado en los extremos.` };
    return { tone: 'info' as const, text: en ? `Both grow as $\\tfrac12\\log_2 n$ (here $\\tfrac12\\log_2 n = ${num(half, 1)}$): the cost of estimating a parameter. Move $\\theta$ toward 0 to see Laplace separate.` : `Los dos crecen como $\\tfrac12\\log_2 n$ (aquí $\\tfrac12\\log_2 n = ${num(half, 1)}$): es el precio de estimar un parámetro. Acerca $\\theta$ a 0 y verás separarse a Laplace.` };
  })();

  return (
    <Widget locale={locale}
      onReset={reset}
      hint={en ? 'Move $\\theta$ toward $1/2$ and see Laplace take the lead; choose Zeros and compare with the bounds. The lower vertical line marks your $\\theta$.' : 'Mueve $\\theta$ hacia $1/2$ y mira cómo Laplace pasa a ganar; elige «Ceros» y compara con las cotas. La línea vertical de abajo marca tu $\\theta$.'}
      controls={
        <>
          <Segmented
            label={en ? 'Sequence' : 'Secuencia'}
            value={mode}
            onChange={setMode}
            options={[
              { value: 'bern', label: en ? 'Random' : 'Azar' },
              { value: 'zeros', label: en ? 'Zeros' : 'Ceros' },
              { value: 'alt', label: '0101…' },
            ]}
          />
          <Slider label={en ? 'Bias $\\theta$' : 'Sesgo $\\theta$'} value={theta} min={0} max={1} step={0.01} onChange={setTheta} disabled={mode !== 'bern'} format={(v) => num(v, 2)} />
          <Slider label={en ? 'Length $n$' : 'Longitud $n$'} value={n} min={20} max={NMAX} step={10} onChange={setN} format={(v) => String(Math.round(v))} />
          <Toggle label={en ? 'Theoretical bounds' : 'Cotas teóricas'} checked={theory} onChange={setTheory} />
          <Button onClick={() => setSeed(seed + 1)} disabled={mode !== 'bern'}>
            {en ? 'New sequence' : 'Nueva secuencia'}
          </Button>
        </>
      }
      readouts={
        <>
          <Readout label={en ? `Ones among $n = ${n}$ symbols` : `Unos en los $n = ${n}$ símbolos`} value={String(ones)} />
          <Readout label={en ? 'Bits with KT' : 'Bits con KT'} value={num(path.kt0[n], 1)} color="var(--viz-1)" />
          <Readout label={en ? 'Bits with Laplace' : 'Bits con Laplace'} value={num(path.lp0[n], 1)} color="var(--viz-2)" />
          <Readout label={en ? 'Bits with known $\\theta$' : 'Bits con $\\theta$ conocido'} value={num(path.known[n], 1)} />
          <Readout label={en ? 'Best hindsight $\\theta$, $n\\,h_2(k/n)$' : 'Mejor $\\theta$ en retrospectiva, $n\\,h_2(k/n)$'} value={num(path.ml[n], 1)} />
          <Readout label="Regret KT" value={num(regKT, 2)} color="var(--viz-1)" emphasis />
          <Readout label="Regret Laplace" value={num(regLP, 2)} color="var(--viz-2)" emphasis />
          <Readout label="$\tfrac12\log_2 n$" value={num(half, 2)} />
          <Callout tone={note.tone}>
            <RichText text={note.text} />
          </Callout>
        </>
      }
    >
      <div ref={wrapRef} style={{ minWidth: 0 }}>
        <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.1rem 0.25rem' }}>
          <RichText text={en ? 'Sequence regret: extra bits relative to the best hindsight $\\theta$' : 'Regret de una secuencia: bits gastados de más frente al mejor $\\theta$ en retrospectiva'} />
        </div>
        <svg width={w} height={HA} role="img" aria-label={en ? 'Cumulative regret of KT and Laplace codes over time' : 'Regret acumulado de los códigos KT y Laplace en función del tiempo'} style={{ display: 'block', maxWidth: '100%' }}>
          {yTicks(topA).map((v) => (
            <g key={v}>
              <line x1={ml} x2={w - mr} y1={YA(v)} y2={YA(v)} stroke="var(--viz-grid)" strokeWidth={1} />
              <text x={ml - 6} y={YA(v)} textAnchor="end" dominantBaseline="middle" style={txt}>
                {v}
              </text>
            </g>
          ))}
          {tickT.map((t) => (
            <g key={t}>
              <line x1={XA(t)} x2={XA(t)} y1={mt} y2={HA - mb} stroke="var(--viz-grid)" strokeWidth={1} />
              <text x={XA(t)} y={HA - mb + 15} textAnchor="middle" style={txt}>
                {t}
              </text>
            </g>
          ))}
          <text x={w - mr} y={HA - 4} textAnchor="end" style={{ ...txt, fontStyle: 'italic' }}>
            {en ? 't (log scale)' : 't (escala logarítmica)'}
          </text>
          <clipPath id={clipId}>
            <rect x={ml} y={mt} width={w - ml - mr} height={HA - mt - mb} />
          </clipPath>
          {theory && (
            <g clipPath={`url(#${clipId})`}>
              <path d={curveFn((t) => 0.5 * log2(t) + 1)} fill="none" stroke="var(--ink-2)" strokeWidth={1.75} strokeDasharray="7 5" />
              <path d={curveFn((t) => log2(t + 1))} fill="none" stroke="var(--ink-3)" strokeWidth={1.5} strokeDasharray="2 4" />
            </g>
          )}
          <path d={lineA(path.lp)} fill="none" stroke="var(--viz-2)" strokeWidth={2.4} strokeLinejoin="round" />
          <path d={lineA(path.kt)} fill="none" stroke="var(--viz-1)" strokeWidth={2.4} strokeLinejoin="round" />
          <circle cx={XA(n)} cy={YA(regLP)} r={4} fill="var(--viz-2)" stroke="var(--viz-surface)" strokeWidth={1.5} />
          <circle cx={XA(n)} cy={YA(regKT)} r={4} fill="var(--viz-1)" stroke="var(--viz-surface)" strokeWidth={1.5} />
        </svg>
        <Legend
          items={[
            { label: 'KT', color: 'var(--viz-1)', kind: 'line' },
            { label: 'Laplace', color: 'var(--viz-2)', kind: 'line' },
            ...(theory
              ? [
                  { label: en ? 'KT bound: $\\tfrac12\\log_2 t + 1$' : 'cota de KT: $\\tfrac12\\log_2 t + 1$', color: 'var(--ink-2)', kind: 'dash' as const },
                  { label: '$\\log_2(t+1)$', color: 'var(--ink-3)', kind: 'dash' as const },
                ]
              : []),
          ]}
        />

        <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0.9rem 0 0.1rem 0.25rem' }}>
          <RichText text={en ? `Expected regret at horizon $n = ${n}$ versus true bias $\\theta$` : `Regret esperado en el horizonte $n = ${n}$, según el sesgo verdadero $\\theta$`} />
        </div>
        <svg width={w} height={HB} role="img" aria-label={en ? 'Expected regret of KT and Laplace versus theta' : 'Regret esperado de KT y Laplace en función de theta'} style={{ display: 'block', maxWidth: '100%' }}>
          {yTicks(topB).map((v) => (
            <g key={v}>
              <line x1={ml} x2={w - mr} y1={YB(v)} y2={YB(v)} stroke="var(--viz-grid)" strokeWidth={1} />
              <text x={ml - 6} y={YB(v)} textAnchor="end" dominantBaseline="middle" style={txt}>
                {v}
              </text>
            </g>
          ))}
          {[0, 0.25, 0.5, 0.75, 1].map((th) => (
            <text key={th} x={XB(th)} y={HB - mb + 15} textAnchor={th === 0 ? 'start' : th === 1 ? 'end' : 'middle'} style={txt}>
              {th}
            </text>
          ))}
          <text x={w - mr} y={HB - 4} textAnchor="end" style={{ ...txt, fontStyle: 'italic' }}>
            {en ? 'true bias θ' : 'sesgo verdadero θ'}
          </text>
          {theory && <line x1={ml} x2={w - mr} y1={YB(half + 1)} y2={YB(half + 1)} stroke="var(--ink-2)" strokeWidth={1.75} strokeDasharray="7 5" />}
          {theory && (
            <text x={XB(0.5)} y={YB(half + 1) - 6} textAnchor="middle" style={{ ...txt, fill: 'var(--ink-2)', fontWeight: 600, ...halo }}>
              ½ log₂ n + 1
            </text>
          )}
          <path d={pathB(curves.lp)} fill="none" stroke="var(--viz-2)" strokeWidth={2.4} strokeLinejoin="round" />
          <path d={pathB(curves.kt)} fill="none" stroke="var(--viz-1)" strokeWidth={2.4} strokeLinejoin="round" />
          <line x1={XB(thEff)} x2={XB(thEff)} y1={mt} y2={HB - mb} stroke="var(--ink)" strokeWidth={1.25} strokeDasharray="3 3" />
          <circle cx={XB(thEff)} cy={YB(lpAt)} r={4} fill="var(--viz-2)" stroke="var(--viz-surface)" strokeWidth={1.5} />
          <circle cx={XB(thEff)} cy={YB(ktAt)} r={4} fill="var(--viz-1)" stroke="var(--viz-surface)" strokeWidth={1.5} />
        </svg>
      </div>
    </Widget>
  );
}

