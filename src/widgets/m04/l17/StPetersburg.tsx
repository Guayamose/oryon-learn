import { useMemo, useState } from 'react';
import { Widget, Select, Segmented, Slider, Toggle, Button, Readout, Legend, RichText } from '@/widgets/kit';
import { Frame, SvgText, useNarrow, useWidth, num, pct, panelTitle, twoCols, scaleOf, linePath, logTicks, linearTicks, simulateSP, spCheckpoints, quantileSorted, type Tick } from './lib';

/*
  Interactivo 3 de m04-l17: la paradoja de San Petersburgo.
  Pregunta: si el premio es 2^K con P(K = k) = 2^-k, ¿a qué precio es justo jugar? E[2^K] = ∞, pero ¿qué se ve?
  Izquierda: la ganancia media acumulada de varios jugadores; no se estabiliza y crece como log₂ n. Con una banca
  limitada a 2^M el premio es min(2^K, 2^M), la esperanza vale M + 1 y la ley fuerte vuelve a funcionar.
  Derecha: cuánto aporta a la suma cada nivel k (nº de partidas de nivel k por 2^k, entre n): cada nivel hasta log₂ n
  aporta ≈ 1 por partida, y los niveles altos aportan a golpes, de uno en uno.
*/

const KDISP = 24;
const GAMES = ['1000', '10000', '100000'] as const;
type GamesKey = (typeof GAMES)[number];
const CAPS = [
  { value: 'inf', label: 'Sin límite (banca infinita)' },
  { value: '10', label: 'Banca de 2¹⁰ = 1 024' },
  { value: '20', label: 'Banca de 2²⁰ ≈ 10⁶' },
  { value: '30', label: 'Banca de 2³⁰ ≈ 10⁹' },
];

export default function StPetersburg({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const tr = (es: string, en: string) => locale === 'en' ? en : es;
  const globalsEn: Record<string, string> = {"Sin límite (banca infinita)":"Unlimited (infinite bankroll)","Banca de 2¹⁰ = 1 024":"Bankroll 2¹⁰ = 1,024","Banca de 2²⁰ ≈ 10⁶":"Bankroll 2²⁰ ≈ 10⁶","Banca de 2³⁰ ≈ 10⁹":"Bankroll 2³⁰ ≈ 10⁹"};
  const narrow = useNarrow();
  const [players, setPlayers] = useState(12);
  const [gkey, setGkey] = useState<GamesKey>('10000');
  const [capKey, setCapKey] = useState('inf');
  const [seed, setSeed] = useState(4);
  const [showMed, setShowMed] = useState(true);
  const [ci, setCi] = useState(-1); // -1: el último punto de control
  const [refA, wA] = useWidth<HTMLDivElement>(420, 240);
  const [refB, wB] = useWidth<HTMLDivElement>(320, 220);

  const N = Number(gkey);
  const cap = capKey === 'inf' ? Infinity : Number(capKey);
  const pay = (k: number) => 2 ** Math.min(k, cap);
  const cps = useMemo(() => spCheckpoints(N), [N]);
  const ks = useMemo(() => simulateSP(players, N, seed), [players, N, seed]);
  const C = cps.length;
  const idx = ci < 0 || ci >= C ? C - 1 : ci;
  const n = cps[idx];
  const logN = Math.log10(N);

  // medias acumuladas de cada jugador en los puntos de control, y mayor premio hasta n
  const stats = useMemo(() => {
    const means: Float64Array[] = [];
    const maxPay: Float64Array[] = [];
    for (const k of ks) {
      const m = new Float64Array(C);
      const mx = new Float64Array(C);
      let sum = 0;
      let best = 0;
      let c = 0;
      for (let i = 1; i <= N; i++) {
        const v = 2 ** Math.min(k[i - 1], cap);
        sum += v;
        if (v > best) best = v;
        if (i === cps[c]) {
          m[c] = sum / i;
          mx[c] = best;
          c++;
        }
      }
      means.push(m);
      maxPay.push(mx);
    }
    const med = cps.map((_, c) => quantileSorted(means.map((m) => m[c]).sort((a, b) => a - b), 0.5));
    return { means, maxPay, med };
  }, [ks, cap, cps, N]);

  // aporte de cada nivel k del jugador resaltado hasta n
  const levels = useMemo(() => {
    // suma de premios por nivel; los niveles k ≥ KDISP se acumulan en la última barra con su premio real
    const tot = new Float64Array(KDISP + 1);
    const k0 = ks[0];
    for (let i = 0; i < n; i++) tot[Math.min(KDISP, k0[i])] += pay(k0[i]);
    return Array.from({ length: KDISP }, (_, j) => tot[j + 1] / n);
  }, [ks, n, cap]); // eslint-disable-line react-hooks/exhaustive-deps

  const mean0 = stats.means[0][idx];
  const best0 = stats.maxPay[0][idx];
  const share0 = best0 / (mean0 * n);
  const logn = Math.log2(n);
  const expected = Number.isFinite(cap) ? cap + 1 : null;

  /* ---------- panel A ---------- */
  const hA = narrow ? 280 : 330;
  const mA = { l: 40, r: 10, t: 22, b: 36 };
  const ymax = expected ? Math.max(8, Math.ceil((expected * 1.6) / 5) * 5) : 40;
  const xs = cps.map(Math.log10);
  const sxA = scaleOf(0, logN, mA.l, wA - mA.r);
  const syA = scaleOf(0, ymax, hA - mA.b, mA.t);
  const xTicks: Tick[] = logTicks(0, logN, true);
  const ref = useMemo(() => {
    const t = Array.from({ length: 121 }, (_, i) => (logN * i) / 120);
    return { x: t, y: t.map((v) => v * Math.log2(10)) };
  }, [logN]);

  /* ---------- panel B ---------- */
  const hB = narrow ? 250 : 330;
  const mB = { l: 40, r: 10, t: 22, b: 36 };
  const BY = 4;
  const sxB = scaleOf(0.4, KDISP + 0.6, mB.l, wB - mB.r);
  const syB = scaleOf(0, BY, hB - mB.b, mB.t);
  const barW = Math.max(3, (sxB(1) - sxB(0)) * 0.68);
  const xTicksB: Tick[] = Array.from({ length: KDISP }, (_, j) => ({ v: j + 1, label: (j + 1) % (narrow ? 4 : 2) === 0 ? String(j + 1) : undefined, minor: (j + 1) % 2 !== 0 }));

  const reset = () => {
    setPlayers(12);
    setGkey('10000');
    setCapKey('inf');
    setSeed(4);
    setShowMed(true);
    setCi(-1);
  };

  return (
    <Widget
      locale={locale}
      layout="bottom"
      onReset={reset}
      hint={tr("Sin límite, la media no se estabiliza: sube como $\\log_2 n$ y da saltos. Limita la banca y verás cómo cada jugador converge por fin a $M + 1$. Mueve $n$ para ver quién aporta a la suma.", "Without a limit, the mean does not stabilize: it rises like $\\log_2 n$ with jumps. Limit the bankroll and each player eventually converges to $M + 1$. Move $n$ to see contributions to the sum.")}
      controls={
        <>
          <Slider label={tr("Jugadores", "Players")} value={players} min={1} max={30} step={1} onChange={setPlayers} format={(v) => String(v)} />
          <Segmented label={tr("Partidas por jugador", "Games per player")} value={gkey} options={GAMES.map((g) => ({ value: g, label: g === '1000' ? '10³' : g === '10000' ? '10⁴' : '10⁵' }))} onChange={(v) => { setGkey(v); setCi(-1); }} />
          <Select label={tr("Banca", "Bankroll")} value={capKey} options={CAPS.map((option) => ({ ...option, label: tr(option.label, globalsEn[option.label] ?? option.label) }))} onChange={setCapKey} />
          <Slider label="$n$" value={idx} min={0} max={C - 1} step={1} onChange={setCi} format={() => String(n)} />
          <Toggle label={tr("Mediana de los jugadores", "Median across players")} checked={showMed} onChange={setShowMed} />
          <Button onClick={() => setSeed((s) => s + 1)}>{tr("Jugar otra vez", "Play again")}</Button>
        </>
      }
      readouts={
        <>
          <Readout label={tr("Ganancia media del jugador resaltado", "Highlighted player's mean winnings")} value={num(mean0, 2)} emphasis />
          <Readout label="$\log_2 n$" value={num(logn, 2)} />
          <Readout label={tr("Mediana de los jugadores", "Median across players")} value={num(stats.med[idx], 2)} />
          <Readout label={expected ? tr("Esperanza con banca $2^M$: $M + 1$", "Expectation with bankroll $2^M$: $M + 1$") : tr("Esperanza $\\E[2^K]$", "Expectation $\\E[2^K]$")} value={expected ? String(expected) : '∞'} />
          <Readout label={tr("Mayor premio del jugador resaltado", "Highlighted player's largest prize")} value={num(best0, 0)} />
          <Readout label={tr("Peso de ese premio en la suma", "Share of that prize in the sum")} value={pct(share0, 1)} />
        </>
      }
    >
      <div style={twoCols(narrow, 1.3)}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={tr("Ganancia media acumulada por partida, $S_n / n$, de cada jugador", "Running mean winnings per game, $S_n / n$, for each player")} />
          </div>
          <div ref={refA} style={{ minWidth: 0 }}>
            <Frame width={wA} height={hA} m={mA} sx={sxA} sy={syA} xTicks={xTicks} yTicks={linearTicks(0, ymax, 5)} xLabel={tr("n (escala logarítmica)", "n (logarithmic scale)")} yLabel={tr("ganancia media", "mean winnings")} ariaLabel={tr("Ganancia media acumulada de varios jugadores de San Petersburgo", "Running mean winnings of several St. Petersburg players")}>
              {stats.means.slice(1).map((m, i) => (
                <path key={i} d={linePath(xs, m, sxA, syA)} fill="none" stroke="var(--viz-1)" strokeOpacity={0.38} strokeWidth={1.1} strokeLinejoin="round" />
              ))}
              {showMed && <path d={linePath(xs, stats.med, sxA, syA)} fill="none" stroke="var(--viz-1)" strokeWidth={2.6} strokeLinejoin="round" />}
              <path d={linePath(ref.x, ref.y, sxA, syA)} fill="none" stroke="var(--ink-2)" strokeWidth={1.8} strokeDasharray="6 4" />
              {expected && <line x1={mA.l} x2={wA - mA.r} y1={syA(expected)} y2={syA(expected)} stroke="var(--ink)" strokeWidth={1.6} />}
              <path d={linePath(xs, stats.means[0], sxA, syA)} fill="none" stroke="var(--viz-2)" strokeWidth={2.2} strokeLinejoin="round" />
              <line x1={sxA(xs[idx])} x2={sxA(xs[idx])} y1={mA.t} y2={hA - mA.b} stroke="var(--ink)" strokeWidth={1.25} strokeOpacity={0.7} />
              <circle cx={sxA(xs[idx])} cy={Math.max(mA.t - 6, syA(Math.min(mean0, ymax * 1.05)))} r={4.5} fill="var(--viz-2)" stroke="var(--viz-surface)" strokeWidth={1.5} />
              {expected && (
                <SvgText x={mA.l + 8} y={syA(expected) - 6} color="var(--ink)">
                  {(locale === 'en' ? `expectation M + 1 = ${expected}` : `esperanza M + 1 = ${expected}`)}
                </SvgText>
              )}
            </Frame>
          </div>
          <div style={{ marginTop: '0.3rem' }}>
            <Legend
              items={[
                { label: tr("jugador resaltado", "highlighted player"), color: 'var(--viz-2)', kind: 'line' },
                { label: tr("otros jugadores", "other players"), color: 'var(--viz-1)', kind: 'line' },
                ...(showMed ? [{ label: tr("mediana (trazo grueso)", "median (thick line)"), color: 'var(--viz-1)', kind: 'line' as const }] : []),
                { label: '$\\log_2 n$', color: 'var(--ink-2)', kind: 'dash' },
                ...(expected ? [{ label: '$M + 1$', color: 'var(--ink)', kind: 'line' as const }] : []),
              ]}
            />
          </div>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={(locale === 'en' ? `Contribution to the sum by each level $k$ (highlighted player, $n = ${n}$): number of games with $K = k$ times prize, divided by $n$` : `Qué aporta a la suma cada nivel $k$ (jugador resaltado, $n = ${n}$): nº de partidas con $K = k$ por el premio, entre $n$`)} />
          </div>
          <div ref={refB} style={{ minWidth: 0 }}>
            <Frame width={wB} height={hB} m={mB} sx={sxB} sy={syB} xTicks={xTicksB} yTicks={linearTicks(0, BY, 4)} xLabel={tr("nivel k (lanzamientos hasta la primera cara)", "level k (tosses until first heads)")} ariaLabel={tr("Aporte de cada nivel de premio a la suma de ganancias", "Contribution of each prize level to total winnings")}>
              <line x1={mB.l} x2={wB - mB.r} y1={syB(1)} y2={syB(1)} stroke="var(--ink-2)" strokeWidth={1.5} strokeDasharray="5 4" />
              {levels.map((v, j) => {
                if (v <= 0) return null;
                const k = j + 1;
                const inside = 2 ** k <= n;
                const top = Math.min(v, BY);
                return (
                  <g key={k}>
                    <rect x={sxB(k) - barW / 2} y={syB(top)} width={barW} height={Math.max(1.5, syB(0) - syB(top))} fill={inside ? 'var(--viz-1)' : 'var(--viz-8)'} fillOpacity={0.85} rx={1.5} />
                    {v > BY && (
                      <SvgText x={sxB(k)} y={mB.t + 11} anchor="middle" color="var(--viz-8)" size={10.5}>
                        {`×${num(v, v >= 100 ? 0 : 1)}`}
                      </SvgText>
                    )}
                  </g>
                );
              })}
              <SvgText x={mB.l + 6} y={syB(1) - 6} color="var(--ink-2)" size={10.5}>
                {tr("1 por nivel", "1 per level")}
              </SvgText>
            </Frame>
          </div>
          <div style={{ marginTop: '0.3rem' }}>
            <Legend
              items={[
                { label: tr("$2^k \\le n$: aporta $\\approx 1$", "$2^k \\le n$: contributes $\\approx 1$"), color: 'var(--viz-1)', kind: 'area' },
                { label: tr("$2^k > n$: llega a golpes", "$2^k > n$: arrives in jumps"), color: 'var(--viz-8)', kind: 'area' },
              ]}
            />
          </div>
        </div>
      </div>
    </Widget>
  );
}
