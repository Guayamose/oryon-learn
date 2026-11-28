import { useMemo, useState } from 'react';
import { Widget, Slider, Toggle, Button, Readout, Legend, RichText } from '@/widgets/kit';
import { Frame, SvgText, useNarrow, useWidth, panelTitle, twoCols, scaleOf, linePath, linearTicks, sci, COL, rng, klBern, binomLogTail, type Tick } from './lib';

/*
  Interactivo 4 de m04-l19: el exponente de las grandes desviaciones.
  Pregunta: ¿converge −(1/n) ln P(media ≥ a) a I(a), y con qué rapidez?
  Medias de Bernoulli(p). Izquierda: el exponente exacto (suma de la binomial en escala logarítmica), el valor límite
  I(a) = KL(a ‖ p), la corrección de Bahadur-Rao y las estimaciones de una simulación de 3000 trayectorias, que se
  quedan sin aciertos cuando la cola baja de 1/3000. Derecha: I(a) frente a su aproximación parabólica (el TCL).
*/

const N = 600;
const M = 3000;
const STEP = 5;
const CP = Array.from({ length: N / STEP }, (_, i) => (i + 1) * STEP);

/** trayectorias de sumas parciales de Bernoulli(p), guardadas en los puntos de control */
function simulate(p: number, seed: number): Uint16Array {
  const out = new Uint16Array(M * CP.length);
  const r = rng(seed * 7919 + 13);
  for (let m = 0; m < M; m++) {
    let s = 0;
    let c = 0;
    for (let n = 1; n <= N; n++) {
      if (r.uniform() < p) s++;
      if (n % STEP === 0) out[m * CP.length + c++] = s;
    }
  }
  return out;
}

export default function LargeDeviationsExponent({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const tr = (es: string, en: string) => locale === 'en' ? en : es;
  const globalsEn: Record<string, string> = {};
  const narrow = useNarrow();
  const [p, setP] = useState(0.3);
  const [a, setA] = useState(0.5);
  const [seed, setSeed] = useState(1);
  const [showMC, setShowMC] = useState(true);
  const [showBR, setShowBR] = useState(true);
  const [refA, wA] = useWidth<HTMLDivElement>(420, 240);
  const [refB, wB] = useWidth<HTMLDivElement>(320, 220);

  const aEff = Math.max(a, Math.min(0.98, p + 0.02));
  const I = klBern(aEff, p);

  const exact = useMemo(() => {
    const ex = new Float64Array(N + 1).fill(NaN);
    const br = new Float64Array(N + 1).fill(NaN);
    const lnP = new Float64Array(N + 1).fill(NaN);
    for (let n = 1; n <= N; n++) {
      const k = Math.ceil(n * aEff - 1e-9);
      const lp = binomLogTail(n, p)[k];
      lnP[n] = lp;
      ex[n] = n < 5 ? NaN : -lp / n;
      const an = k / n;
      if (n >= 5 && an < 1 && an > p) {
        const lam = Math.log((an * (1 - p)) / (p * (1 - an)));
        const sig = Math.sqrt(an * (1 - an));
        const lbr = -n * klBern(an, p) - Math.log((1 - Math.exp(-lam)) * sig * Math.sqrt(2 * Math.PI * n));
        br[n] = -lbr / n;
      }
    }
    return { ex, br, lnP };
  }, [p, aEff]);

  const sim = useMemo(() => simulate(p, seed), [p, seed]);
  const mc = useMemo(() => {
    const xs: number[] = [];
    const ys: number[] = [];
    const hits: number[] = [];
    CP.forEach((n, c) => {
      const k = Math.ceil(n * aEff - 1e-9);
      let cnt = 0;
      for (let m = 0; m < M; m++) if (sim[m * CP.length + c] >= k) cnt++;
      hits.push(cnt);
      xs.push(n);
      ys.push(cnt > 0 ? -Math.log(cnt / M) / n : NaN);
    });
    return { xs, ys, hits };
  }, [sim, aEff]);

  const nOne = useMemo(() => {
    for (let n = 1; n <= N; n++) if (exact.lnP[n] < -Math.log(M)) return n;
    return N + 1;
  }, [exact]);

  const xsAll = useMemo(() => Array.from({ length: N }, (_, i) => i + 1), []);
  const exArr = useMemo(() => Array.from(exact.ex).slice(1), [exact]);
  const brArr = useMemo(() => Array.from(exact.br).slice(1), [exact]);

  // Con a = j/100, n·a es entero exactamente cuando n es múltiplo de d = 100/mcd(j, 100). En esa subsucesión no hay
  // redondeo de n·a y el exponente es una curva suave; en el resto de n aparecen los dientes de sierra del redondeo.
  const d = useMemo(() => {
    let x = Math.round(aEff * 100);
    let y = 100;
    while (y) [x, y] = [y, x % y];
    return 100 / x;
  }, [aEff]);
  const smooth = d <= 25;
  const sub = useMemo(() => {
    const xs: number[] = [];
    const ex: number[] = [];
    const br: number[] = [];
    for (let n = d; n <= N; n += d) {
      if (n < 5) continue;
      xs.push(n);
      ex.push(exact.ex[n]);
      br.push(exact.br[n]);
    }
    return { xs, ex, br };
  }, [exact, d]);

  const ymax = Math.max(I * 2.2, exact.ex[15] * 1.08);
  const hA = narrow ? 290 : 340;
  const mA = { l: 48, r: 12, t: 22, b: 36 };
  const sxA = scaleOf(0, N, mA.l, wA - mA.r);
  const syA = scaleOf(0, ymax, hA - mA.b, mA.t);
  const xTicksA: Tick[] = linearTicks(0, N, 6);
  const yTicksA: Tick[] = linearTicks(0, ymax, 5);

  // panel B: función de tasa
  const hB = narrow ? 250 : 340;
  const mB = { l: 40, r: 12, t: 22, b: 36 };
  const aGrid = useMemo(() => Array.from({ length: 199 }, (_, i) => 0.005 + (0.99 * i) / 198), []);
  const IGrid = useMemo(() => aGrid.map((x) => klBern(x, p)), [aGrid, p]);
  const quad = useMemo(() => aGrid.map((x) => (x - p) ** 2 / (2 * p * (1 - p))), [aGrid, p]);
  const Ymax = Math.min(3.2, Math.max(klBern(0.97, p), klBern(0.03, p)) * 1.05);
  const sxB = scaleOf(0, 1, mB.l, wB - mB.r);
  const syB = scaleOf(0, Ymax, hB - mB.b, mB.t);
  const xTicksB: Tick[] = linearTicks(0, 1, 5);
  const yTicksB: Tick[] = linearTicks(0, Ymax, 4);

  const exN = exact.ex[N];
  const nSix = Math.ceil(Math.log(1e6) / I);
  const hitsN = mc.hits[mc.hits.length - 1];

  const reset = () => {
    setP(0.3);
    setA(0.5);
    setSeed(1);
    setShowMC(true);
    setShowBR(true);
  };

  return (
    <Widget
      locale={locale}
      layout="bottom"
      onReset={reset}
      hint={tr("La curva negra baja hacia la línea azul $I(a)$, pero despacio: va por encima siempre y la brecha decae como $\\ln n / (2n)$. Los puntos naranjas son una simulación (huecos: menos de 10 aciertos); cuando $\\Pr$ baja de $1/3000$ dejan de ver el suceso. Prueba $a$ cerca de $p$ y $a$ lejos.", "The black curve approaches blue $I(a)$ slowly: it stays above it, with a gap decaying like $\\ln n / (2n)$. Orange points are simulated (hollow: fewer than 10 hits); when $\\Pr$ falls below $1/3000$ they stop seeing the event. Try $a$ close to and far from $p$.")}
      controls={
        <>
          <Slider label={tr("$p$ (probabilidad de éxito)", "$p$ (success probability)")} value={p} min={0.05} max={0.9} step={0.01} onChange={(v) => setP(v)} format={(v) => v.toFixed(2)} color={COL.exact} />
          <Slider label={tr("$a$ (umbral de la media)", "$a$ (mean threshold)")} value={aEff} min={Math.min(0.97, p + 0.02)} max={0.98} step={0.01} onChange={setA} format={(v) => v.toFixed(2)} color={COL.chernoff} />
          <Toggle label={tr("Simulación de 3000 trayectorias", "Simulation of 3000 paths")} checked={showMC} onChange={setShowMC} />
          <Toggle label={tr("Corrección de Bahadur-Rao", "Bahadur–Rao correction")} checked={showBR} onChange={setShowBR} />
          <Button onClick={() => setSeed((s) => s + 1)}>{tr("Otra simulación", "Another simulation")}</Button>
        </>
      }
      readouts={
        <>
          <Readout label={tr("Función de tasa $I(a) = \\mathrm{KL}(a \\,\\|\\, p)$", "Rate function $I(a) = \\mathrm{KL}(a \\,\\|\\, p)$")} value={`${I.toFixed(4)} nats`} color={COL.chernoff} emphasis />
          <Readout label={(locale === 'en' ? `Exact exponent at $n = ${N}$` : `Exponente exacto en $n = ${N}$`)} value={`${exN.toFixed(4)}  (+${(((exN - I) / I) * 100).toFixed(1)} %)`} emphasis />
          <Readout label={(locale === 'en' ? `$\\Pr(\\bar X_{${N}} \\ge a)$ exact` : `$\\Pr(\\bar X_{${N}} \\ge a)$ exacta`)} value={sci(Math.exp(exact.lnP[N]))} />
          <Readout label={tr("Cota de Chernoff $e^{-nI(a)}$", "Chernoff bound $e^{-nI(a)}$")} value={sci(Math.exp(-N * I))} color={COL.chernoff} />
          <Readout label={tr("Aciertos de la simulación en $n = 600$", "Simulation hits at $n = 600$")} value={(locale === 'en' ? `${hitsN} of ${M}` : `${hitsN} de ${M}`)} />
          <Readout label={tr("$n$ con $e^{-nI(a)} \\le 10^{-6}$", "$n$ with $e^{-nI(a)} \\le 10^{-6}$")} value={String(nSix)} />
        </>
      }
    >
      <div style={twoCols(narrow, 1.35)}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={tr("Exponente $-\\frac{1}{n}\\ln\\Pr(\\bar X_n \\ge a)$ frente a $n$", "Exponent $-\\frac{1}{n}\\ln\\Pr(\\bar X_n \\ge a)$ versus $n$")} />
          </div>
          <div ref={refA} style={{ minWidth: 0 }}>
            <Frame width={wA} height={hA} m={mA} sx={sxA} sy={syA} xTicks={xTicksA} yTicks={yTicksA} xLabel={tr("n (número de sumandos)", "n (number of summands)")} ariaLabel={tr("Exponente exacto, límite y simulación", "Exact exponent, limit and simulation")}>
              {nOne <= N && <rect x={sxA(nOne)} y={mA.t} width={Math.max(0, wA - mA.r - sxA(nOne))} height={hA - mA.t - mA.b} fill="var(--ink-3)" opacity={0.1} />}
              <line x1={mA.l} x2={wA - mA.r} y1={syA(I)} y2={syA(I)} stroke={COL.chernoff} strokeWidth={2} strokeDasharray="7 4" />
              {smooth ? (
                <>
                  <path d={linePath(xsAll, exArr, sxA, syA)} fill="none" stroke="var(--ink-3)" strokeWidth={0.8} opacity={0.55} />
                  <path d={linePath(sub.xs, sub.ex, sxA, syA)} fill="none" stroke={COL.exact} strokeWidth={2.2} strokeLinejoin="round" />
                  {showBR && <path d={linePath(sub.xs, sub.br, sxA, syA)} fill="none" stroke={COL.tilt} strokeWidth={2.2} strokeDasharray="5 4" />}
                </>
              ) : (
                <>
                  <path d={linePath(xsAll, exArr, sxA, syA)} fill="none" stroke={COL.exact} strokeWidth={1.2} strokeLinejoin="round" />
                  {showBR && <path d={linePath(xsAll, brArr, sxA, syA)} fill="none" stroke={COL.tilt} strokeWidth={1.2} strokeDasharray="3 3" />}
                </>
              )}
              {showMC &&
                mc.xs.map((n, i) =>
                  Number.isFinite(mc.ys[i]) ? <circle key={n} cx={sxA(n)} cy={syA(mc.ys[i])} r={3} fill={mc.hits[i] >= 10 ? COL.cheb : 'var(--viz-surface)'} stroke={COL.cheb} strokeWidth={1.4} /> : null,
                )}
              <SvgText x={wA - mA.r - 4} y={syA(I) + 15} anchor="end" color={COL.chernoff}>
                {`I(a) = ${I.toFixed(3)}`}
              </SvgText>
              {nOne <= N && (
                <SvgText x={Math.min(wA - mA.r - 4, sxA(nOne) + (wA - mA.r - sxA(nOne)) / 2)} y={mA.t + 14} anchor="middle" color="var(--ink-2)" size={10.5}>
                  {sxA(nOne) < wA - mA.r - 120 ? tr("la simulación ya no ve el suceso", "simulation no longer sees the event") : ''}
                </SvgText>
              )}
            </Frame>
          </div>
          <div style={{ marginTop: '0.3rem' }}>
            <Legend
              items={[
                { label: smooth ? (locale === 'en' ? `exact exponent ($n$ multiple of ${d}, $na$ integer)` : `exponente exacto ($n$ múltiplo de ${d}, $na$ entero)`) : tr("exponente exacto", "exact exponent"), color: COL.exact, kind: 'line' },
                ...(smooth ? [{ label: tr("resto de $n$ (redondeo de $na$)", "other $n$ (rounding $na$)"), color: 'var(--ink-3)', kind: 'line' as const }] : []),
                { label: tr("$I(a)$, el límite", "$I(a)$, the limit"), color: COL.chernoff, kind: 'dash' },
                ...(showBR ? [{ label: 'Bahadur-Rao', color: COL.tilt, kind: 'dash' as const }] : []),
                ...(showMC ? [{ label: tr("simulación (hueco: menos de 10 aciertos)", "simulation (hollow: fewer than 10 hits)"), color: COL.cheb, kind: 'dot' as const }] : []),
              ]}
            />
          </div>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={tr("La función de tasa $I(a)$ y la parábola del TCL", "Rate function $I(a)$ and the CLT parabola")} />
          </div>
          <div ref={refB} style={{ minWidth: 0 }}>
            <Frame width={wB} height={hB} m={mB} sx={sxB} sy={syB} xTicks={xTicksB} yTicks={yTicksB} xLabel="a" ariaLabel={tr("Función de tasa de Bernoulli y su aproximación parabólica", "Bernoulli rate function and its parabolic approximation")}>
              <path d={linePath(aGrid, quad, sxB, syB)} fill="none" stroke="var(--ink-2)" strokeWidth={1.6} strokeDasharray="5 4" />
              <path d={linePath(aGrid, IGrid, sxB, syB)} fill="none" stroke={COL.chernoff} strokeWidth={2.6} strokeLinejoin="round" />
              <line x1={sxB(p)} x2={sxB(p)} y1={mB.t} y2={hB - mB.b} stroke="var(--ink)" strokeWidth={1} strokeDasharray="2 3" opacity={0.6} />
              <line x1={sxB(aEff)} x2={sxB(aEff)} y1={syB(0)} y2={syB(I)} stroke={COL.chernoff} strokeWidth={1.2} opacity={0.7} />
              <circle cx={sxB(aEff)} cy={syB(I)} r={5} fill={COL.chernoff} stroke="var(--viz-surface)" strokeWidth={1.5} />
              <circle cx={sxB(p)} cy={syB(0)} r={4} fill="var(--ink)" />
              <SvgText x={sxB(p) + 6} y={syB(0) - 8} color="var(--ink)">
                p
              </SvgText>
            </Frame>
          </div>
          <div style={{ marginTop: '0.3rem' }}>
            <Legend
              items={[
                { label: '$I(a) = \\mathrm{KL}(a\\,\\|\\,p)$', color: COL.chernoff, kind: 'line' },
                { label: tr("$(a-p)^2/(2p(1-p))$ (TCL)", "$(a-p)^2/(2p(1-p))$ (CLT)"), color: 'var(--ink-2)', kind: 'dash' },
              ]}
            />
          </div>
        </div>
      </div>
    </Widget>
  );
}
