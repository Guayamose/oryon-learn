import { useMemo, useState } from 'react';
import { Widget, Slider, Toggle, Readout, Legend, RichText, Button, Callout } from '@/widgets/kit';
import { Frame, SvgText, useNarrow, useWidth, rng, panelTitle, twoCols, scaleOf, logScaleOf, linearTicks, logTicks, linePath, pctf, f2, mixtureBound, bestRho, Z975, COL } from './lib';

/*
  Interactivo 1 de m05-l25: mirar cada día.
  Pregunta: ¿qué tasa real de falsos positivos tiene un test al 5 % si se consulta muchas veces y se para al primer p < 0.05?
  Modelo: 400 A/B tests SIN efecto. La diferencia acumulada de las dos medias, estandarizada, es un paseo aleatorio gaussiano
  S_n (n = 1..N, N = 1000), y el estadístico del test fijo en el instante n es Z_n = S_n/√n, que bajo H₀ es N(0, 1) en cada n
  concreto. El lector elige cuántas veces mira (K análisis equiespaciados) y si para en cuanto |Z| > 1.96.
  La curva de la derecha es la tasa exacta con K miradas (calculada fuera con 200 000 paseos; error de Monte Carlo ±0.002):
  sube de 0.05 a 0.31 con 42 miradas y a 0.53 si se mira tras cada una de las 1000 observaciones; con N → ∞ tiende a 1 (ley del
  logaritmo iterado). Opcionalmente se dibuja la frontera de mezcla normal, válida en cualquier momento.
*/

const N = 1000;
const M = 400;
const DRAW = 46;
const KS = [1, 2, 3, 5, 10, 20, 42, 100, 250, 1000];
/** Tasa con K miradas equiespaciadas y |Z| > 1.96 (Monte Carlo con 200 000 paseos, N = 1000). */
const THEORY = [0.05, 0.0831, 0.1073, 0.1417, 0.1934, 0.2479, 0.3066, 0.3738, 0.44, 0.5292];
const RHO = bestRho(N, 1);
const DEFAULTS = { ki: 6, stop: true, anytime: false };

export default function PeekingInflation({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [ki, setKi] = useState(DEFAULTS.ki);
  const [stop, setStop] = useState(DEFAULTS.stop);
  const [anytime, setAnytime] = useState(DEFAULTS.anytime);
  const [seed, setSeed] = useState(0);
  const [refA, wA] = useWidth<HTMLDivElement>(560, 260);
  const [refB, wB] = useWidth<HTMLDivElement>(360, 240);
  const K = KS[ki];

  /* 400 paseos aleatorios (sumas acumuladas) */
  const S = useMemo(() => {
    const r = rng(25001 + 97 * seed);
    const s = new Float32Array(M * N);
    for (let m = 0; m < M; m++) {
      let acc = 0;
      for (let n = 0; n < N; n++) {
        acc += r.normal();
        s[m * N + n] = acc;
      }
    }
    return s;
  }, [seed]);

  const bound = useMemo(() => {
    const u = new Float64Array(N);
    for (let n = 1; n <= N; n++) u[n - 1] = mixtureBound(n, 1, RHO);
    return u;
  }, []);

  const looks = useMemo(() => Array.from({ length: K }, (_, j) => Math.round(((j + 1) * N) / K)), [K]);

  const sim = useMemo(() => {
    const first = new Int32Array(M).fill(-1); // primera mirada con |Z| > 1.96 (índice n)
    let rejStop = 0;
    let rejFinal = 0;
    let early = 0;
    let rejMix = 0;
    for (let m = 0; m < M; m++) {
      for (const n of looks) {
        const z = S[m * N + n - 1] / Math.sqrt(n);
        if (Math.abs(z) > Z975) {
          first[m] = n;
          break;
        }
      }
      if (first[m] > 0) {
        rejStop++;
        if (first[m] < N) early++;
      }
      if (Math.abs(S[m * N + N - 1] / Math.sqrt(N)) > Z975) rejFinal++;
      for (let n = 1; n <= N; n++) {
        if (Math.abs(S[m * N + n - 1]) >= bound[n - 1]) {
          rejMix++;
          break;
        }
      }
    }
    return { first, rateStop: rejStop / M, rateFinal: rejFinal / M, early, rejStop, rateMix: rejMix / M };
  }, [S, looks, bound]);

  const rate = stop ? sim.rateStop : sim.rateFinal;
  const mcErr = Math.sqrt((rate * (1 - rate)) / M);

  /* panel A: trayectorias de Z_n */
  const mA = { l: 34, r: 10, t: 12, b: 34 };
  const hA = narrow ? 270 : 330;
  const sxA = scaleOf(0, N, mA.l, wA - mA.r);
  const syA = scaleOf(-4.2, 4.2, hA - mA.b, mA.t);
  const xsDraw = useMemo(() => {
    const xs: number[] = [];
    for (let n = 1; n <= N; n += n < 40 ? 1 : 4) xs.push(n);
    if (xs[xs.length - 1] !== N) xs.push(N);
    return xs;
  }, []);

  const paths = useMemo(() => {
    const out: { pre: string; post: string; hit: [number, number] | null }[] = [];
    for (let m = 0; m < DRAW; m++) {
      const f = sim.first[m];
      const pre: number[] = [];
      const preY: number[] = [];
      const post: number[] = [];
      const postY: number[] = [];
      for (const n of xsDraw) {
        const z = S[m * N + n - 1] / Math.sqrt(n);
        if (stop && f > 0 && n > f) {
          post.push(n);
          postY.push(z);
        } else {
          pre.push(n);
          preY.push(z);
        }
      }
      if (stop && f > 0) {
        // la trayectoria se corta exactamente en la mirada que rechaza
        const zf = S[m * N + f - 1] / Math.sqrt(f);
        pre.push(f);
        preY.push(zf);
        post.unshift(f);
        postY.unshift(zf);
      }
      out.push({
        pre: linePath(pre, preY, sxA, syA),
        post: post.length > 1 ? linePath(post, postY, sxA, syA) : '',
        hit: f > 0 ? [f, S[m * N + f - 1] / Math.sqrt(f)] : null,
      });
    }
    return out;
  }, [S, sim.first, xsDraw, sxA, syA, stop]);

  const boundPath = useMemo(() => {
    const xs: number[] = [];
    const up: number[] = [];
    const lo: number[] = [];
    for (let n = 3; n <= N; n += n < 60 ? 1 : 5) {
      xs.push(n);
      up.push(bound[n - 1] / Math.sqrt(n));
      lo.push(-bound[n - 1] / Math.sqrt(n));
    }
    return { up: linePath(xs, up, sxA, syA), lo: linePath(xs, lo, sxA, syA) };
  }, [bound, sxA, syA]);

  /* panel B: tasa frente a número de miradas */
  const mB = { l: 40, r: 12, t: 12, b: 34 };
  const hB = narrow ? 220 : 330;
  const sxB = logScaleOf(0.8, 1300, mB.l, wB - mB.r);
  const syB = scaleOf(0, 0.6, hB - mB.b, mB.t);
  const yTicksB = linearTicks(0, 0.6, 6).map((t) => ({ ...t, label: `${Math.round(t.v * 100)} %` }));

  const verdict = en
    ? !stop
      ? { tone: 'good' as const, text: `**Only the final analysis counts.** Looking without acting costs nothing: the rate is nominal, ${pctf(sim.rateFinal, 1)} in this simulation. The issue is **stopping** based on what is seen.` }
      : K === 1
        ? { tone: 'good' as const, text: 'With one final look, the test has its nominal size of 5 %.' }
        : { tone: 'warn' as const, text: `With **${K} looks** and stopping at the first $p < 0.05$, the actual rate is **${pctf(THEORY[ki], 1)}**, ${f2(THEORY[ki] / 0.05, 1)} times nominal. ${pctf(sim.early / Math.max(1, sim.rejStop), 0)} of rejections in this simulation occur early; many paths would have returned to the band.` }
    : !stop
    ? { tone: 'good' as const, text: `**Solo cuenta el análisis final.** Mirar sin actuar no cuesta nada: la tasa es la nominal, ${pctf(sim.rateFinal, 1)} en esta simulación. El problema no es mirar, es **parar** según lo que se ve.` }
    : K === 1
      ? { tone: 'good' as const, text: 'Con una sola mirada al final, el test tiene su tamaño nominal del 5 %.' }
      : { tone: 'warn' as const, text: `Con **${K} miradas** y parada al primer $p < 0.05$, la tasa real es **${pctf(THEORY[ki], 1)}**, ${f2(THEORY[ki] / 0.05, 1)} veces la nominal. El ${pctf(sim.early / Math.max(1, sim.rejStop), 0)} de los rechazos de esta simulación ocurren antes del final; muchas de esas trayectorias habrían vuelto a la banda.` };

  return (
    <Widget
      layout="bottom"
      onReset={() => {
        setKi(DEFAULTS.ki);
        setStop(DEFAULTS.stop);
        setAnytime(DEFAULTS.anytime);
        setSeed(0);
      }}
      hint={en ? 'Increase the number of looks: each is another chance for the random walk to leave the $\\pm 1.96$ band. Disable stopping: with the same paths, the rate returns to 5 %.' : 'Sube el número de miradas: cada mirada es otra oportunidad de que el paseo aleatorio salga de la banda $\\pm 1.96$. Desactiva la parada: con las mismas trayectorias, la tasa vuelve al 5 %.'}
      controls={
        <>
          <Slider label={en ? 'Number of equally spaced looks $K$' : 'Número de miradas $K$ (equiespaciadas)'} value={ki} min={0} max={KS.length - 1} step={1} onChange={(v) => setKi(Math.round(v))} format={(v) => String(KS[Math.round(v)])} />
          <Toggle label={en ? 'Stop as soon as $p < 0.05$' : 'Parar en cuanto $p < 0.05$'} checked={stop} onChange={setStop} color={COL.bad} />
          <Toggle label={en ? 'Anytime-valid boundary (normal mixture)' : 'Frontera válida en cualquier momento (mezcla normal)'} checked={anytime} onChange={setAnytime} color={COL.bound} />
          <Button onClick={() => setSeed((s) => s + 1)}>{en ? 'Another 400 experiments' : 'Otros 400 experimentos'}</Button>
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'False positives in 400 A/B tests with no effect' : 'Falsos positivos en 400 A/B tests sin efecto'} value={`${pctf(rate, 1)} ± ${pctf(1.96 * mcErr, 1)}`} emphasis={stop && K > 1} />
          <Readout label={en ? (stop ? `Exact rate with ${K} ${K === 1 ? 'look' : 'looks'}` : 'Exact rate (final analysis only)') : (stop ? `Tasa exacta con ${K} ${K === 1 ? 'mirada' : 'miradas'}` : 'Tasa exacta (solo el análisis final)')} value={pctf(stop ? THEORY[ki] : 0.05, 1)} />
          {anytime && <Readout label={en ? 'Mixture boundary, looking after every observation' : 'Frontera de mezcla, mirando tras cada observación'} value={pctf(sim.rateMix, 1)} emphasis />}
          {anytime && <Readout label={en ? 'Final z-scale threshold ($n = N$)' : 'Umbral en escala z al final ($n = N$)'} value={`${f2(bound[N - 1] / Math.sqrt(N), 2)} ${en ? 'versus' : 'frente a'} 1.96`} />}
          <Callout tone={verdict.tone}>
            <RichText text={verdict.text} />
          </Callout>
        </>
      }
    >
      <div style={twoCols(narrow, 1.55)}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? `$Z_n$ statistic for ${DRAW} of 400 experiments (under $H_0$)` : `Estadístico $Z_n$ de ${DRAW} de los 400 experimentos (bajo $H_0$)`} />
          </div>
          <div ref={refA} style={{ minWidth: 0 }}>
            <Frame
              width={wA}
              height={hA}
              m={mA}
              sx={sxA}
              sy={syA}
              xTicks={linearTicks(0, N, narrow ? 4 : 5)}
              yTicks={[-4, -2, 0, 2, 4].map((v) => ({ v, label: v < 0 ? `−${-v}` : String(v) }))}
              xLabel={en ? 'observations n (N = 1000 planned)' : 'observaciones n (N = 1000 previstas)'}
              ariaLabel={en ? 'Z-statistic paths for experiments without effect and rejection band' : 'Trayectorias del estadístico z de experimentos sin efecto y la banda de rechazo'}
              overlay={
                <SvgText x={wA - mA.r - 4} y={syA(Z975) - 5} anchor="end" color={COL.bad} size={10.5}>
                  {'p < 0.05'}
                </SvgText>
              }
            >
              <rect x={mA.l} y={syA(4.2)} width={wA - mA.l - mA.r} height={syA(Z975) - syA(4.2)} fill={COL.bad} opacity={0.07} />
              <rect x={mA.l} y={syA(-Z975)} width={wA - mA.l - mA.r} height={syA(-4.2) - syA(-Z975)} fill={COL.bad} opacity={0.07} />
              <line x1={mA.l} x2={wA - mA.r} y1={syA(Z975)} y2={syA(Z975)} stroke={COL.bad} strokeWidth={1.3} strokeDasharray="5 3" />
              <line x1={mA.l} x2={wA - mA.r} y1={syA(-Z975)} y2={syA(-Z975)} stroke={COL.bad} strokeWidth={1.3} strokeDasharray="5 3" />
              {K <= 100 &&
                looks.map((n) => <line key={n} x1={sxA(n)} x2={sxA(n)} y1={hA - mA.b} y2={hA - mA.b - 6} stroke="var(--ink-3)" strokeWidth={1} />)}
              {paths.map((p, i) =>
                p.hit && stop ? (
                  <g key={i}>
                    <path d={p.post} fill="none" stroke="var(--ink-3)" strokeWidth={0.9} opacity={0.25} strokeDasharray="2 2" />
                    <path d={p.pre} fill="none" stroke={COL.bad} strokeWidth={1.5} opacity={0.85} />
                  </g>
                ) : (
                  <path key={i} d={p.pre} fill="none" stroke={COL.path} strokeWidth={1} opacity={0.32} />
                ),
              )}
              {stop &&
                paths.map((p, i) => (p.hit ? <circle key={`h${i}`} cx={sxA(p.hit[0])} cy={syA(p.hit[1])} r={3.6} fill={COL.bad} stroke="var(--viz-surface)" strokeWidth={1.2} /> : null))}
              {anytime && (
                <>
                  <path d={boundPath.up} fill="none" stroke={COL.bound} strokeWidth={2.4} />
                  <path d={boundPath.lo} fill="none" stroke={COL.bound} strokeWidth={2.4} />
                </>
              )}
            </Frame>
          </div>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? 'Actual false-positive rate by number of looks' : 'Tasa real de falsos positivos según el número de miradas'} />
          </div>
          <div ref={refB} style={{ minWidth: 0 }}>
            <Frame
              width={wB}
              height={hB}
              m={mB}
              sx={sxB}
              sy={syB}
              xTicks={logTicks(1, 1000, !narrow)}
              yTicks={yTicksB}
              xLabel={en ? 'looks K (log scale)' : 'miradas K (escala logarítmica)'}
              ariaLabel={en ? 'False-positive rate by number of looks' : 'Tasa de falsos positivos en función del número de miradas'}
              overlay={
                <SvgText x={mB.l + 6} y={syB(0.05) - 6} color="var(--ink-2)" size={10.5}>
                  nominal 5 %
                </SvgText>
              }
            >
              <line x1={mB.l} x2={wB - mB.r} y1={syB(0.05)} y2={syB(0.05)} stroke="var(--ink-2)" strokeWidth={1.2} strokeDasharray="5 3" />
              <path d={linePath(KS, THEORY, sxB, syB)} fill="none" stroke={COL.bad} strokeWidth={2} />
              {KS.map((k, i) => (
                <circle key={k} cx={sxB(k)} cy={syB(THEORY[i])} r={i === ki && stop ? 5 : 3} fill={i === ki && stop ? COL.bad : 'var(--viz-surface)'} stroke={COL.bad} strokeWidth={1.6} />
              ))}
              {stop && (
                <g>
                  <line x1={sxB(K)} x2={sxB(K)} y1={syB(Math.min(0.6, rate + 1.96 * mcErr))} y2={syB(Math.max(0, rate - 1.96 * mcErr))} stroke={COL.path} strokeWidth={2} />
                  <rect x={sxB(K) - 4} y={syB(rate) - 4} width={8} height={8} fill={COL.path} />
                </g>
              )}
              {anytime && <rect x={sxB(1000) - 4} y={syB(sim.rateMix) - 4} width={8} height={8} fill={COL.bound} transform={`rotate(45 ${sxB(1000)} ${syB(sim.rateMix)})`} />}
            </Frame>
          </div>
        </div>
      </div>
      <div style={{ marginTop: '0.3rem' }}>
        <Legend
          items={[
            { label: en ? 'no rejection' : 'sin rechazo', color: COL.path, kind: 'line' },
            { label: en ? 'rejects at a look (and stops)' : 'rechaza en una mirada (y para)', color: COL.bad, kind: 'line' },
            { label: en ? 'what would happen without stopping' : 'lo que habría pasado sin parar', color: 'var(--ink-3)', kind: 'dash' },
            { label: en ? 'current simulation (95 % CI)' : 'simulación actual (IC al 95 %)', color: COL.path, kind: 'dot' },
            ...(anytime ? [{ label: en ? 'mixture boundary (anytime-valid)' : 'frontera de mezcla (válida siempre)', color: COL.bound, kind: 'line' as const }] : []),
          ]}
        />
      </div>
    </Widget>
  );
}
