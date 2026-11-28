import { useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Toggle, Button, Readout, Callout, RichText, Legend, useWidth, rng } from '@/widgets/kit';
import { detCost, optCost, detRatio, randRatio, optimalDist, uniformDist, expectedCost, sampleDay, num, px, E_RATIO } from './lib';

/*
  Interactivo 1 de m08-l25: el juego del alquiler de esquís.
  Pregunta: ¿cuándo conviene comprar si no sabes cuántos días vas a esquiar, y cuánto se pierde frente a quien lo sabe?
  El lector fija el precio de compra B y su estrategia (comprar el día k, o sortear el día con una distribución), y el
  adversario elige la duración D de la temporada. Arriba, el coste del algoritmo frente al óptimo min(D, B); en medio, su
  cociente para cada D, con el peor caso marcado; abajo, en modo aleatorizado, la distribución del día de compra.
  Descubre que el peor caso determinista es terminar la temporada el día de la compra, que k = B da 2 − 1/B, que la
  distribución exponencial iguala el cociente para todo D (el adversario queda indiferente) y que si el adversario ve la
  moneda la aleatoriedad no sirve de nada.
*/

const C_ALG = 'var(--viz-1)';
const C_OPT = 'var(--ink-2)';
const C_DET = 'var(--viz-2)';
const C_RAND = 'var(--viz-3)';
const C_ADV = 'var(--viz-8)';
const C_COIN = 'var(--viz-5)';

type Mode = 'det' | 'rand' | 'unif';
const txt = { fontFamily: 'var(--font-sans)', fontSize: 10.5, fill: 'var(--viz-text)', fontVariantNumeric: 'tabular-nums' as const };

export default function SkiRentalGame({ locale = 'es' }: { locale?: 'es' | 'en' } = {}) {
  const en = locale === 'en';
  const [B, setB] = useState(10);
  const [mode, setMode] = useState<Mode>('det');
  const [k, setK] = useState(10);
  const [D, setD] = useState(10);
  const [adaptive, setAdaptive] = useState(false);
  const [coin, setCoin] = useState<number | null>(null);
  const [seed, setSeed] = useState(7);
  const [ref, W] = useWidth<HTMLDivElement>(560, 280);

  const Dmax = 3 * B;
  const p = useMemo(() => (mode === 'rand' ? optimalDist(B) : mode === 'unif' ? uniformDist(B) : null), [mode, B]);
  const cost = (d: number) => (p ? expectedCost(p, d, B) : detCost(k, d, B));
  const Ds = useMemo(() => Array.from({ length: Dmax }, (_, i) => i + 1), [Dmax]);
  const curve = Ds.map((d) => cost(d));
  const ratios = Ds.map((d, i) => curve[i] / optCost(d, B));
  let worstI = 0;
  ratios.forEach((r, i) => {
    if (r > ratios[worstI] + 1e-9) worstI = i;
  });
  const worst = ratios[worstI];
  const Dw = Ds[worstI];

  // con moneda sorteada y adversario adaptativo, la temporada termina el día de la compra
  const effD = p && coin !== null && adaptive ? coin : D;
  const algNow = p && coin !== null ? detCost(coin, effD, B) : cost(effD);
  const optNow = optCost(effD, B);

  // ---------- geometría ----------
  const mL = 34;
  const mR = 10;
  const iw = W - mL - mR;
  const xs = (d: number) => mL + (d / Dmax) * iw;
  const h1 = W < 420 ? 160 : 240;
  const y1max = Math.max(...curve, 2 * B) * 1.08;
  const ys1 = (v: number) => 20 + h1 - (v / y1max) * h1;
  const h2 = W < 420 ? 96 : 130;
  const top2 = 20 + h1 + 46;
  const rMax = Math.max(2.2, Math.min(6, worst * 1.08));
  const ys2 = (r: number) => top2 + h2 - ((Math.min(r, rMax) - 1) / (rMax - 1)) * h2;
  const h3 = p ? 62 : 0;
  const top3 = top2 + h2 + 32;
  const pMax = p ? Math.max(...p) * 1.15 : 1;
  const ys3 = (v: number) => top3 + h3 - (v / pMax) * h3;
  const H = top3 + (p ? h3 + 26 : -6);

  const path = (pts: [number, number][]) => pts.map(([a, b], i) => `${i ? 'L' : 'M'} ${px(a)} ${px(b)}`).join(' ');
  const xTicks = [0, B, 2 * B, 3 * B];

  const status = (() => {
    if (en) {
      if (p && coin !== null && adaptive) return { tone: 'warn' as const, text: `The adversary sees you drew day ${coin} and ends the season that day: you pay ${coin - 1 + B} versus ${optCost(coin, B)}, a ratio of ${num((coin - 1 + B) / optCost(coin, B), 2)}. Randomization cannot protect against an adversary who sees the coin.` };
      if (mode === 'rand') return { tone: 'good' as const, text: `Expected cost is exactly $${num(randRatio(B), 3)}\\cdot\\mathrm{OPT}$ for every $D$: the ratio curve is flat. The adversary is indifferent about when to stop and cannot do better.` };
      if (mode === 'unif') return { tone: 'warn' as const, text: `Uniform randomization is insufficient: at $D = 1$ the expected ratio is ${num(ratios[0], 2)}, the same $2 - 1/B$ as the best deterministic strategy. Buying early as often as late is costly in short seasons.` };
      if (k === B) return { tone: 'good' as const, text: `Buying on day $B$ guarantees $2 - 1/B = ${num(detRatio(B), 2)}$. The worst case is the season ending exactly on the purchase day.` };
      if (k < B) return { tone: 'warn' as const, text: `You buy too early: if the season ends on day ${k}, you pay ${k - 1 + B} and the optimum is ${k}. Ratio ${num((k - 1 + B) / k, 2)}.` };
      return { tone: 'warn' as const, text: `You buy too late: if the season ends on day ${k}, you pay ${k - 1 + B} and the optimum only ${B}. Ratio ${num((k - 1 + B) / B, 2)}.` };
    }
    if (p && coin !== null && adaptive)
      return { tone: 'warn' as const, text: `El adversario ve que has sorteado el día ${coin} y termina la temporada ese mismo día: pagas ${coin - 1 + B} frente a ${optCost(coin, B)}, un cociente de ${num((coin - 1 + B) / optCost(coin, B), 2)}. Contra quien ve la moneda, sortear no protege.` };
    if (mode === 'rand') return { tone: 'good' as const, text: `El coste esperado es exactamente $${num(randRatio(B), 3)}\\cdot\\mathrm{OPT}$ para todo $D$: la curva de cocientes es plana. Al adversario le da igual cuándo terminar, y por eso no puede hacerlo mejor.` };
    if (mode === 'unif') return { tone: 'warn' as const, text: `Sortear de forma uniforme no basta: con $D = 1$ el cociente esperado es ${num(ratios[0], 2)}, el mismo $2 - 1/B$ del mejor determinista. Comprar pronto con la misma probabilidad que tarde se paga en las temporadas cortas.` };
    if (k === B) return { tone: 'good' as const, text: `Comprar el día $B$ garantiza $2 - 1/B = ${num(detRatio(B), 2)}$. El peor caso es que la temporada acabe justo el día de la compra.` };
    if (k < B) return { tone: 'warn' as const, text: `Compras demasiado pronto: si la temporada termina el día ${k}, pagas ${k - 1 + B} y el óptimo ${k}. Cociente ${num((k - 1 + B) / k, 2)}.` };
    return { tone: 'warn' as const, text: `Compras demasiado tarde: si la temporada termina el día ${k}, pagas ${k - 1 + B} y el óptimo solo ${B}. Cociente ${num((k - 1 + B) / B, 2)}.` };
  })();

  const reset = () => {
    setB(10);
    setMode('det');
    setK(10);
    setD(10);
    setAdaptive(false);
    setCoin(null);
  };

  return (
    <Widget
      locale={locale}
      onReset={reset}
      hint={en ? 'Choose the purchase day and press “Adversary” to see the worst season end. Then switch to the randomized strategy, draw the day and let the adversary see the coin.' : 'Elige el día de compra y pulsa «Adversario» para ver el peor final de temporada. Después cambia a la estrategia aleatorizada, sortea el día y deja que el adversario vea la moneda.'}
      controls={
        <>
          <Slider label={en ? 'Purchase price $B$' : 'Precio de compra $B$'} value={B} min={2} max={20} step={1} onChange={(v) => { setB(v); setK(Math.min(v, k)); setD(Math.min(D, 3 * v)); setCoin(null); }} format={(v) => String(v)} />
          <Segmented label={en ? 'Strategy' : 'Estrategia'} value={mode} options={[{ value: 'det', label: en ? 'Deterministic' : 'Determinista' }, { value: 'rand', label: en ? 'Optimal randomized' : 'Aleatoria óptima' }, { value: 'unif', label: en ? 'Uniform' : 'Uniforme' }]} onChange={(v) => { setMode(v); setCoin(null); }} />
          {mode === 'det' ? (
            <Slider label={en ? 'Purchase day $k$' : 'Día de compra $k$'} value={k} min={1} max={2 * B} step={1} onChange={setK} format={(v) => String(v)} color={C_ALG} />
          ) : (
            <>
              <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                <Button variant="primary" onClick={() => { const s = seed + 1; setSeed(s); setCoin(sampleDay(p!, rng(s * 7919).uniform())); }}>{en ? 'Draw the day' : 'Sortear el día'}</Button>
                {coin !== null && <Button onClick={() => setCoin(null)}>{en ? 'Forget' : 'Olvidar'}</Button>}
              </div>
              <Toggle label={en ? 'Adversary sees the coin' : 'El adversario ve la moneda'} checked={adaptive} onChange={setAdaptive} color={C_ADV} />
            </>
          )}
          <Slider label={en ? 'Season length $D$' : 'Duración de la temporada $D$'} value={D} min={1} max={Dmax} step={1} onChange={setD} format={(v) => `${v} ${en ? 'days' : 'días'}`} disabled={!!(p && coin !== null && adaptive)} />
          <Button onClick={() => setD(Dw)}>{en ? 'Adversary: worst ending' : 'Adversario: peor final'}</Button>
        </>
      }
      readouts={
        <>
          <Readout label={en ? (p ? (coin === null ? 'Expected cost' : `Cost buying on day ${coin}`) : 'Algorithm cost') : (p ? (coin === null ? 'Coste esperado' : `Coste comprando el día ${coin}`) : 'Coste del algoritmo')} value={num(algNow, 2)} color={C_ALG} emphasis />
          <Readout label={en ? 'Optimum $\\min(D, B)$' : 'Óptimo $\\min(D, B)$'} value={String(optNow)} color={C_OPT} />
          <Readout label={en ? 'Ratio' : 'Cociente'} value={num(algNow / optNow, 3)} emphasis />
          <Readout label={en ? (p ? 'Worst expected ratio' : 'Worst ratio') : (p ? 'Peor cociente esperado' : 'Peor cociente')} value={`${num(worst, 3)} (D = ${Dw})`} color={C_ADV} />
          <Readout label={en ? 'Best deterministic' : 'Mejor determinista'} value={num(detRatio(B), 3)} color={C_DET} />
          <Readout label={en ? 'Best randomized' : 'Mejor aleatorizada'} value={num(randRatio(B), 3)} color={C_RAND} />
          <Readout label={en ? 'Limit $e/(e - 1)$' : 'Límite $e/(e - 1)$'} value={num(E_RATIO, 3)} />
          <Callout tone={status.tone}>
            <RichText text={status.text} />
          </Callout>
        </>
      }
    >
      <div ref={ref} style={{ minWidth: 0 }}>
        <svg width={W} height={H} role="img" aria-label={en ? 'Algorithm and optimum cost by season length, their ratio and purchase-day distribution' : 'Coste del algoritmo y del óptimo según la duración de la temporada, su cociente y la distribución del día de compra'} style={{ display: 'block', maxWidth: '100%' }}>
          {/* ---- panel 1: costes ---- */}
          <text x={mL} y={12} style={{ ...txt, fontWeight: 600, fill: 'var(--ink-2)' }}>
            {en ? (p ? 'Expected cost and optimum versus D' : 'Algorithm cost and optimum versus D') : (p ? 'Coste esperado y óptimo según D' : 'Coste del algoritmo y óptimo según D')}
          </text>
          {[0, Math.round(y1max / 2 / 5) * 5, Math.floor(y1max / 5) * 5].filter((v, i, a) => a.indexOf(v) === i && v < y1max).map((v) => (
            <g key={v}>
              <line x1={mL} x2={W - mR} y1={px(ys1(v))} y2={px(ys1(v))} stroke="var(--viz-grid)" />
              <text x={mL - 5} y={px(ys1(v) + 3.5)} textAnchor="end" style={txt}>{v}</text>
            </g>
          ))}
          {xTicks.map((d) => (
            <text key={d} x={px(xs(d))} y={px(20 + h1 + 14)} textAnchor="middle" style={txt}>
              {d === 0 ? '0' : d === B ? 'B' : `${d / B}B`}
            </text>
          ))}
          <line x1={px(xs(effD))} x2={px(xs(effD))} y1={20} y2={px(20 + h1)} stroke="var(--line-strong)" strokeDasharray="3 3" />
          {/* referencia: c · OPT */}
          <path d={path(Ds.map((d) => [xs(d), ys1(detRatio(B) * optCost(d, B))]))} fill="none" stroke={C_DET} strokeWidth={1.2} strokeDasharray="5 4" opacity={0.85} />
          {p && <path d={path(Ds.map((d) => [xs(d), ys1(randRatio(B) * optCost(d, B))]))} fill="none" stroke={C_RAND} strokeWidth={1.2} strokeDasharray="2 3" />}
          <path d={path([[xs(0), ys1(0)], ...Ds.map((d) => [xs(d), ys1(optCost(d, B))] as [number, number])])} fill="none" stroke={C_OPT} strokeWidth={2} />
          {/* coste en cada duración entera D: el salto determinista va de D = k − 1 (alquiler) a D = k (compra) */}
          <path
            d={path([[xs(0), ys1(0)], ...Ds.map((d, i) => [xs(d), ys1(curve[i])] as [number, number])])}
            fill="none"
            stroke={C_ALG}
            strokeWidth={2.6}
            strokeLinejoin="round"
          />
          <circle cx={px(xs(effD))} cy={px(ys1(algNow))} r={5} fill={C_ALG} stroke="var(--viz-surface)" strokeWidth={1.5} />
          <circle cx={px(xs(effD))} cy={px(ys1(optNow))} r={4} fill={C_OPT} stroke="var(--viz-surface)" strokeWidth={1.5} />

          {/* ---- panel 2: cociente ---- */}
          <text x={mL} y={px(top2 - 8)} style={{ ...txt, fontWeight: 600, fill: 'var(--ink-2)' }}>
            {en ? (p ? 'Expected ratio E[ALG] / OPT' : 'Ratio ALG / OPT') : (p ? 'Cociente esperado E[ALG] / OPT' : 'Cociente ALG / OPT')}
          </text>
          {[1, 2, rMax > 3 ? 3 : null].filter((v): v is number => v !== null).map((v) => (
            <g key={v}>
              <line x1={mL} x2={W - mR} y1={px(ys2(v))} y2={px(ys2(v))} stroke="var(--viz-grid)" />
              <text x={mL - 5} y={px(ys2(v) + 3.5)} textAnchor="end" style={txt}>{v}</text>
            </g>
          ))}
          <line x1={mL} x2={W - mR} y1={px(ys2(detRatio(B)))} y2={px(ys2(detRatio(B)))} stroke={C_DET} strokeWidth={1.2} strokeDasharray="5 4" />
          <line x1={mL} x2={W - mR} y1={px(ys2(randRatio(B)))} y2={px(ys2(randRatio(B)))} stroke={C_RAND} strokeWidth={1.2} strokeDasharray="2 3" />
          <line x1={px(xs(effD))} x2={px(xs(effD))} y1={top2} y2={px(top2 + h2)} stroke="var(--line-strong)" strokeDasharray="3 3" />
          <path d={path(Ds.map((d, i) => [xs(d), ys2(ratios[i])]))} fill="none" stroke={C_ALG} strokeWidth={2.2} strokeLinejoin="round" />
          <circle cx={px(xs(Dw))} cy={px(ys2(worst))} r={6} fill="none" stroke={C_ADV} strokeWidth={2} />
          <text x={px(Math.min(W - mR - 4, Math.max(mL + 4, xs(Dw))))} y={px(Math.max(top2 + 2, ys2(worst) - 10))} textAnchor={xs(Dw) > W - 90 ? 'end' : xs(Dw) < mL + 60 ? 'start' : 'middle'} style={{ ...txt, fill: C_ADV, fontWeight: 600 }}>
            {en ? 'worst' : 'peor'}: {num(worst, 2)}
          </text>
          {worst > rMax && (
            <text x={px(xs(Dw) + 8)} y={px(top2 + 10)} style={{ ...txt, fill: C_ADV }}>↑</text>
          )}

          {/* ---- panel 3: distribución del día de compra ---- */}
          {p && (
            <g>
              <text x={mL} y={px(top3 - 8)} style={{ ...txt, fontWeight: 600, fill: 'var(--ink-2)' }}>
                {en ? 'Probability of buying each day' : 'Probabilidad de comprar cada día'}
              </text>
              <line x1={mL} x2={W - mR} y1={px(top3 + h3)} y2={px(top3 + h3)} stroke="var(--viz-axis)" />
              {p.map((v, j) => {
                const bw = Math.max(2, (iw / Dmax) * 0.72);
                const cx = xs(j + 1);
                const sel = coin === j + 1;
                return <rect key={j} x={px(cx - bw / 2)} y={px(ys3(v))} width={px(bw)} height={px(top3 + h3 - ys3(v))} rx={1.5} fill={sel ? C_COIN : mode === 'rand' ? C_RAND : 'var(--ink-3)'} opacity={sel ? 1 : 0.75} />;
              })}
              {coin !== null && (
                <text x={px(xs(coin))} y={px(ys3(p[coin - 1]) - 6)} textAnchor="middle" style={{ ...txt, fill: C_COIN, fontWeight: 700 }}>
                  {en ? 'day' : 'día'} {coin}
                </text>
              )}
              {xTicks.slice(0, 2).map((d) => (
                <text key={d} x={px(xs(d))} y={px(top3 + h3 + 14)} textAnchor="middle" style={txt}>
                  {d === 0 ? '0' : 'B'}
                </text>
              ))}
            </g>
          )}
        </svg>
        <div style={{ marginTop: '0.35rem' }}>
          <Legend
            items={[
              { label: en ? (p ? 'expected cost' : 'algorithm cost') : (p ? 'coste esperado' : 'coste del algoritmo'), color: C_ALG, kind: 'line' },
              { label: en ? 'offline optimum' : 'óptimo offline', color: C_OPT, kind: 'line' },
              { label: '$(2 - 1/B)\\cdot\\mathrm{OPT}$', color: C_DET, kind: 'dash' },
              { label: en ? '$c_B\\cdot\\mathrm{OPT}$, optimal randomized' : '$c_B\\cdot\\mathrm{OPT}$, aleatorizada óptima', color: C_RAND, kind: 'dash' as const },
            ]}
          />
        </div>
      </div>
    </Widget>
  );
}
