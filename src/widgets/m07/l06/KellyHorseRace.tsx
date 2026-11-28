import { useMemo, useState } from 'react';
import { Widget, Slider, Select, Button, Readout, Callout, RichText, Legend, useWidth, useNarrow, rng } from '@/widgets/kit';
import { clamp, normalize, num, px, signed, ticksBetween } from './lib';

/*
  Interactivo 4 de m07-l06: «Carrera de caballos de Kelly».
  Pregunta: ¿cómo debo repartir mi riqueza entre 4 caballos, y cuánto cuesta equivocarme de creencia?
  Probabilidades verdaderas p, cuotas del mercado r (paga 1/r_i por 1) y tres estrategias que reparten toda la riqueza:
  Kelly (b = p), una creencia b ∝ p^γ y todo al favorito. Se simulan hasta 500 carreras con 16 trayectorias de log2-riqueza.
  La pendiente media es D(p‖r) − D(p‖b) bits por carrera; el favorito en solitario se arruina en la primera derrota.
*/

const M = 16;
const NMAX = 500;
const N_HORSES = 4;
type PKey = 'source' | 'tight' | 'fav';
const PRESETS: Record<PKey, { label: string; p: number[] }> = {
  source: { label: 'p = (1/2, 1/4, 1/8, 1/8)', p: [0.5, 0.25, 0.125, 0.125] },
  tight: { label: 'Reñida: p = (0.4, 0.3, 0.2, 0.1)', p: [0.4, 0.3, 0.2, 0.1] },
  fav: { label: 'Gran favorito: p = (0.7, 0.1, 0.1, 0.1)', p: [0.7, 0.1, 0.1, 0.1] },
};

const C_KELLY = 'var(--viz-1)';
const C_BELIEF = 'var(--viz-2)';
const C_FAV = 'var(--viz-8)';
const C_MARKET = 'var(--ink-3)';
const txt = { fontFamily: 'var(--font-sans)', fontSize: 11, fill: 'var(--ink-3)', fontVariantNumeric: 'tabular-nums' as const };
const title = { font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0.1rem 0 0.1rem 0.25rem' } as const;

const log2 = (x: number) => Math.log(x) / Math.LN2;
function kl2(p: number[], b: number[]): number {
  let s = 0;
  for (let i = 0; i < p.length; i++) if (p[i] > 0) s += b[i] <= 0 ? Infinity : p[i] * log2(p[i] / b[i]);
  return s;
}

export default function KellyHorseRace({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [preset, setPreset] = useState<PKey>('source');
  const [alpha, setAlpha] = useState(0);
  const [gamma, setGamma] = useState(1.8);
  const [n, setN] = useState(500);
  const [seed, setSeed] = useState(3);
  const [wrapRef, w] = useWidth<HTMLDivElement>(560, 280);
  const narrow = useNarrow();

  const p = PRESETS[preset].p;
  const uni = p.map(() => 1 / N_HORSES);
  const r = normalize(p.map((v, i) => (1 - alpha) * uni[i] + alpha * v));
  const odds = r.map((v) => 1 / v);
  const bBelief = normalize(p.map((v) => v ** gamma));
  const favIdx = p.indexOf(Math.max(...p));
  const bFav = p.map((_, i) => (i === favIdx ? 1 : 0));
  const strategies = [
    { key: 'kelly', name: 'Kelly, $b = p$', color: C_KELLY, b: p },
    { key: 'belief', name: `Creencia, $b \\propto p^{\\gamma}$`, color: C_BELIEF, b: bBelief },
    { key: 'fav', name: 'Todo al favorito', color: C_FAV, b: bFav },
  ];
  const growth = strategies.map((s) => kl2(p, r) - kl2(p, s.b)); // bits por carrera (−∞ si arruina)

  // ---------- simulación ----------
  const outcomes = useMemo(() => {
    const g = rng(seed * 7919 + 11);
    const cum: number[] = [];
    p.reduce((s, v, i) => ((cum[i] = s + v), s + v), 0);
    return Array.from({ length: M }, () =>
      Uint8Array.from({ length: NMAX }, () => {
        const u = g.uniform();
        let k = 0;
        while (k < N_HORSES - 1 && u >= cum[k]) k++;
        return k;
      }),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seed, preset]);

  const paths = useMemo(
    () =>
      strategies.map((s) =>
        outcomes.map((xs) => {
          const lw = new Float64Array(NMAX + 1);
          for (let t = 0; t < NMAX; t++) {
            const b = s.b[xs[t]];
            lw[t + 1] = b <= 0 || lw[t] === -Infinity ? -Infinity : lw[t] + log2(b * odds[xs[t]]);
          }
          return lw;
        }),
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [outcomes, alpha, gamma],
  );

  const meanSlope = paths.map((ps) => {
    let s = 0;
    for (const lw of ps) s += lw[n];
    return s / M / n;
  });
  const ruined = paths.map((ps) => ps.filter((lw) => lw[n] === -Infinity).length);

  // ---------- panel de reparto ----------
  const padL = 40;
  const padR = 12;
  const cw = (w - padL - padR) / N_HORSES;
  const HA = narrow ? 120 : 136;
  const topA = 10;
  const botA = HA - 22;
  const yA = (v: number) => botA - v * (botA - topA);
  const bwA = Math.min(cw * 0.22, 26);
  const series = [
    { name: 'p', vals: p, color: 'var(--viz-1)' },
    { name: 'r', vals: r, color: C_MARKET },
    { name: 'b', vals: bBelief, color: C_BELIEF },
  ];

  // ---------- panel de riqueza ----------
  const H = narrow ? 250 : 330;
  const m = { l: 44, r: 12, t: 12, b: 28 };
  let hi = 4;
  let lo = -4;
  for (let k = 0; k < 2; k++)
    for (const lw of paths[k]) {
      for (let t = 0; t <= n; t += 1) {
        const v = lw[t];
        if (Number.isFinite(v)) {
          if (v > hi) hi = v;
          if (v < lo) lo = v;
        }
      }
    }
  const nice = (v: number) => (Math.abs(v) <= 10 ? 2 : Math.abs(v) <= 40 ? 10 : Math.abs(v) <= 120 ? 20 : 50);
  hi = Math.ceil((hi * 1.05) / nice(hi)) * nice(hi);
  lo = Math.floor((lo * 1.05) / nice(lo)) * nice(lo);
  const X = (t: number) => m.l + (t / n) * (w - m.l - m.r);
  const Y = (v: number) => m.t + ((hi - clamp(v, lo, hi)) / (hi - lo)) * (H - m.t - m.b);
  const stride = Math.max(1, Math.ceil(n / 250));
  const pathD = (lw: Float64Array) => {
    let d = `M${px(X(0))},${px(Y(0))}`;
    for (let t = stride; t <= n; t += stride) d += `L${px(X(t))},${px(Y(lw[t]))}`;
    if ((n % stride) !== 0) d += `L${px(X(n))},${px(Y(lw[n]))}`;
    return d;
  };
  const meanD = (ps: Float64Array[]) => {
    let d = `M${px(X(0))},${px(Y(0))}`;
    for (let t = stride; t <= n; t += stride) {
      let s = 0;
      for (const lw of ps) s += lw[t];
      d += `L${px(X(t))},${px(Y(s / M))}`;
    }
    return d;
  };
  const xticks = ticksBetween(0, n, n <= 100 ? 20 : n <= 250 ? 50 : 100);
  const yStep = (hi - lo) <= 20 ? 5 : (hi - lo) <= 60 ? 10 : (hi - lo) <= 160 ? 20 : 50;

  const note = (() => {
    const dr = kl2(p, r);
    if (dr < 0.002) return { tone: 'warn' as const, text: en ? 'The market already knows $p$: $\\KL(p\\,\\|\\,r) = 0$, so even the best strategy does not grow. Any other full-stake strategy loses wealth on average.' : 'El mercado ya conoce $p$: $\\KL(p\\,\\|\\,r) = 0$ y ni la mejor estrategia crece. Cualquier otra, apostando todo, pierde riqueza de media.' };
    if (growth[1] < -0.002) return { tone: 'warn' as const, text: en ? `Your belief is so biased that $\\KL(p\\,\\|\\,b) = ${num(kl2(p, bBelief), 3)}$ exceeds edge $\\KL(p\\,\\|\\,r) = ${num(dr, 3)}$: wealth falls by ${num(-growth[1], 3)} bits per race even though the bet favors strong horses.` : `Tu creencia está tan sesgada que $\\KL(p\\,\\|\\,b) = ${num(kl2(p, bBelief), 3)}$ supera la ventaja $\\KL(p\\,\\|\\,r) = ${num(dr, 3)}$: la riqueza decrece a ${num(-growth[1], 3)} bits por carrera aunque tu apuesta «favorezca» a los caballos buenos.` };
    if (Math.abs(gamma - 1) < 0.05) return { tone: 'good' as const, text: en ? 'With $\\gamma = 1$ your belief is the truth and matches Kelly: the two paths overlap.' : 'Con $\\gamma = 1$ tu creencia es la verdad y coincide con Kelly: las dos trayectorias se solapan.' };
    return { tone: 'info' as const, text: en ? `Kelly slope is $\\KL(p\\,\\|\\,r) = ${num(dr, 3)}$ bits per race. Your belief loses $\\KL(p\\,\\|\\,b) = ${num(kl2(p, bBelief), 3)}$, leaving ${num(growth[1], 3)}. Betting only on the favorite is ruined: ${ruined[2]} of ${M} paths have zero wealth.` : `La pendiente de Kelly es $\\KL(p\\,\\|\\,r) = ${num(dr, 3)}$ bits por carrera. Con tu creencia pierdes $\\KL(p\\,\\|\\,b) = ${num(kl2(p, bBelief), 3)}$ y te quedas en ${num(growth[1], 3)}. El favorito en solitario se arruina: ${ruined[2]} de ${M} trayectorias en riqueza 0.` };
  })();

  const reset = () => {
    setPreset('source');
    setAlpha(0);
    setGamma(1.8);
    setN(500);
    setSeed(3);
  };

  return (
    <Widget locale={locale}
      onReset={reset}
      hint={en ? 'Change the truth, market knowledge, and your belief bias. Each thin line is a race history; the thick line is the average of 16.' : 'Cambia la verdad, lo informado que está el mercado y lo sesgada que es tu creencia. Cada línea fina es una historia de carreras; la gruesa, la media de las 16.'}
      controls={
        <>
          <Select label={en ? 'True probabilities' : 'Probabilidades verdaderas'} value={preset} options={(Object.keys(PRESETS) as PKey[]).map((k) => ({ value: k, label: en ? ({ source: 'p = (1/2, 1/4, 1/8, 1/8)', tight: 'Close race: p = (0.4, 0.3, 0.2, 0.1)', fav: 'Strong favorite: p = (0.7, 0.1, 0.1, 0.1)' } as const)[k] : PRESETS[k].label }))} onChange={setPreset} />
          <Slider label={en ? 'Market knowledge $\\alpha$' : 'Lo que sabe el mercado $\\alpha$'} value={alpha} min={0} max={0.95} step={0.05} onChange={setAlpha} format={(v) => num(v, 2)} />
          <Slider label={en ? 'Your belief bias $\\gamma$' : 'Sesgo de tu creencia $\\gamma$'} value={gamma} min={0} max={4} step={0.1} onChange={setGamma} format={(v) => num(v, 1)} color={C_BELIEF} />
          <Slider label={en ? 'Races $n$' : 'Carreras $n$'} value={n} min={20} max={NMAX} step={10} onChange={setN} format={(v) => String(Math.round(v))} />
          <Button variant="primary" onClick={() => setSeed((s) => s + 1)}>
            {en ? 'New races' : 'Nuevas carreras'}
          </Button>
        </>
      }
      readouts={
        <>
          <Readout label={en ? '$\\KL(p\\,\\|\\,r)$ (edge over market)' : '$\\KL(p\\,\\|\\,r)$ (ventaja sobre el mercado)'} value={`${num(kl2(p, r), 3)} bits`} />
          <Readout label={en ? '$\\KL(p\\,\\|\\,b)$ (cost of your belief)' : '$\\KL(p\\,\\|\\,b)$ (coste de tu creencia)'} value={`${num(kl2(p, bBelief), 3)} bits`} />
          {strategies.map((s, i) => (
            <Readout
              key={s.key}
              label={en ? `${['Kelly', 'Your belief', 'Favorite'][i]}, bits/race` : `${['Kelly', 'Tu creencia', 'Favorito'][i]}, bits/carrera`}
              value={`${Number.isFinite(growth[i]) ? signed(growth[i], 3) : '−∞'} (${Number.isFinite(meanSlope[i]) ? signed(meanSlope[i], 3) : '−∞'})`}
              color={s.color}
              emphasis={i === 0}
            />
          ))}
          <Readout label={en ? 'Ruined paths (favorite)' : 'Trayectorias arruinadas (favorito)'} value={`${ruined[2]} ${en ? 'of' : 'de'} ${M}`} />
          <Callout tone={note.tone}>
            <RichText text={note.text} />
          </Callout>
        </>
      }
    >
      <div ref={wrapRef} style={{ minWidth: 0 }}>
        <div style={title}>
          <RichText text={en ? 'Allocation by horse: truth $p$, market $r$ (pays $1/r$ per 1), and your belief $b$' : 'Reparto por caballo: verdad $p$, mercado $r$ (paga $1/r$ por 1) y tu creencia $b$'} />
        </div>
        <svg width={w} height={HA} role="img" aria-label={en ? 'True, market and belief probabilities by horse' : 'Probabilidades verdaderas, del mercado y de la creencia por caballo'} style={{ display: 'block', maxWidth: '100%' }}>
          {[0, 0.5, 1].map((t) => (
            <g key={t}>
              <line x1={padL} x2={w - padR} y1={px(yA(t))} y2={px(yA(t))} stroke={t === 0 ? 'var(--viz-axis)' : 'var(--viz-grid)'} strokeWidth={t === 0 ? 1.5 : 1} />
              <text x={padL - 6} y={px(yA(t))} textAnchor="end" dominantBaseline="middle" style={txt}>
                {num(t, 1)}
              </text>
            </g>
          ))}
          {p.map((_, i) => (
            <g key={i}>
              {series.map((s, k) => {
                const x0 = cw * (i + 0.5) + padL + (k - 1) * (bwA + 2) - bwA / 2;
                const h = Math.max(0, botA - yA(s.vals[i]));
                return <rect key={s.name} x={px(x0)} y={px(yA(s.vals[i]))} width={bwA} height={px(h)} rx={2} fill={s.color} opacity={0.9} />;
              })}
              <text x={px(padL + cw * (i + 0.5))} y={HA - 8} textAnchor="middle" style={{ ...txt, fill: 'var(--ink-2)', fontWeight: i === favIdx ? 700 : 400 }}>
                {narrow ? `${i + 1}${i === favIdx ? ' (fav.)' : ''}` : (en ? `horse ${i + 1}${i === favIdx ? ' (favorite)' : ''}` : `caballo ${i + 1}${i === favIdx ? ' (favorito)' : ''}`)}
              </text>
            </g>
          ))}
        </svg>
        <Legend
          items={[
            { label: en ? 'true $p$' : '$p$ verdadera', color: 'var(--viz-1)', kind: 'area' },
            { label: en ? 'market $r$' : '$r$ mercado', color: C_MARKET, kind: 'area' },
            { label: en ? 'your belief $b$' : '$b$ tu creencia', color: C_BELIEF, kind: 'area' },
          ]}
        />

        <div style={{ ...title, marginTop: '0.5rem' }}>
          <RichText text={en ? 'Base-2 log wealth, starting at 1: 16 histories per strategy (thin) and their mean (thick)' : 'Logaritmo en base 2 de la riqueza, empezando con 1: 16 historias por estrategia (línea fina) y su media (gruesa)'} />
        </div>
        <svg width={w} height={H} role="img" aria-label={en ? 'Log-wealth paths of the three strategies' : 'Trayectorias de log-riqueza de las tres estrategias'} style={{ display: 'block', maxWidth: '100%' }}>
          {ticksBetween(lo, hi, yStep).map((v) => (
            <g key={v}>
              <line x1={m.l} x2={w - m.r} y1={px(Y(v))} y2={px(Y(v))} stroke={v === 0 ? 'var(--viz-axis)' : 'var(--viz-grid)'} strokeWidth={v === 0 ? 1.5 : 1} />
              <text x={m.l - 6} y={px(Y(v))} textAnchor="end" dominantBaseline="middle" style={txt}>
                {num(v, 0)}
              </text>
            </g>
          ))}
          {xticks.map((t) => (
            <text key={t} x={px(X(t))} y={H - m.b + 16} textAnchor="middle" style={txt}>
              {t}
            </text>
          ))}
          <text x={w - m.r} y={H - 3} textAnchor="end" style={{ ...txt, fontStyle: 'italic' }}>
            {en ? 'races' : 'carreras'}
          </text>
          <text x={m.l + 6} y={px(Y(lo) - 6)} style={{ ...txt, fill: C_FAV, fontWeight: 600 }}>
            {en ? 'wealth 0 (ruin)' : 'riqueza 0 (ruina)'}
          </text>
          {[2, 1, 0].map((k) => (
            <g key={k}>
              {paths[k].map((lw, j) => (
                <path key={j} d={pathD(lw)} fill="none" stroke={strategies[k].color} strokeWidth={1.1} opacity={k === 2 ? 0.28 : 0.3} strokeLinejoin="round" />
              ))}
            </g>
          ))}
          {/* pendientes teóricas */}
          {[0, 1].map((k) =>
            Number.isFinite(growth[k]) ? (
              <line key={k} x1={px(X(0))} y1={px(Y(0))} x2={px(X(n))} y2={px(Y(growth[k] * n))} stroke="var(--ink)" strokeWidth={1.75} strokeDasharray={k === 0 ? '7 4' : '2 4'} opacity={0.85} />
            ) : null,
          )}
          {[1, 0].map((k) => (
            <path key={k} d={meanD(paths[k])} fill="none" stroke={strategies[k].color} strokeWidth={3} strokeLinejoin="round" />
          ))}
        </svg>
        <Legend
          items={[
            { label: 'Kelly $b = p$', color: C_KELLY, kind: 'line' },
            { label: en ? 'belief $b \\propto p^{\\gamma}$' : 'creencia $b \\propto p^{\\gamma}$', color: C_BELIEF, kind: 'line' },
            { label: en ? 'all on favorite' : 'todo al favorito', color: C_FAV, kind: 'line' },
            { label: en ? 'theoretical slope $\\KL(p\\,\\|\\,r) - \\KL(p\\,\\|\\,b)$' : 'pendiente teórica $\\KL(p\\,\\|\\,r) - \\KL(p\\,\\|\\,b)$', color: 'var(--ink)', kind: 'dash' },
          ]}
        />
      </div>
    </Widget>
  );
}
