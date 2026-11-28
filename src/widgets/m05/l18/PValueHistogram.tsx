import type { Locale } from '@/lib/i18n';
import { useWidgetLocale } from '@/widgets/kit/locale';
import { useMemo, useState, type ReactNode } from 'react';
import { Widget, Slider, Toggle, Readout, Legend, RichText, Button, Callout } from '@/widgets/kit';
import { Frame, SvgText, useNarrow, useWidth, panelTitle, twoCols, scaleOf, linearTicks, linePath, rng, f2, pctf, muForPower, altCdf, lfdrTheory, tailFdrTheory, simulateMixture, type Tick } from './lib';

/*
  Interactivo 2 de m05-l18: el histograma de mil valores p.
  Pregunta: ¿qué cuenta el histograma de los valores p de un cribado masivo sobre la proporción de nulas π0 y sobre cada hallazgo?
  Modelo: m = 1000 valores p; una fracción π0 son nulos (uniformes en [0, 1]) y el resto son alternativos de un test z bilateral
  cuyo efecto μ se fija por la potencia a nivel 0.05. El estimador de Storey es π̂0(λ) = #{p > λ}/(m(1 − λ)): la parte plana del
  histograma, a la derecha de λ, solo contiene nulas (casi). El FDR local de una barra es la proporción esperada de nulas en
  ella; el FDR de la lista «todo p ≤ t» es la media del FDR local de lo que contiene.
  Panel izquierdo: histograma de 20 barras (opcionalmente coloreado por verdad). Panel derecho: FDR local y FDR de cola.
*/

const M = 1000;
const NB = 20;
const W = 1 / NB;
const C_NULL = 'var(--ink-3)';
const C_ALT = 'var(--viz-1)';
const C_LFDR = 'var(--viz-8)';
const C_TAIL = 'var(--viz-5)';
const C_EST = 'var(--viz-4)';

export default function PValueHistogram({ locale: localeOverride }: { locale?: Locale } = {}) {
  const en = useWidgetLocale(localeOverride) === 'en';
  const narrow = useNarrow();
  const [pi0, setPi0] = useState(0.8);
  const [power, setPower] = useState(0.5);
  const [lam, setLam] = useState(0.5);
  const [bin, setBin] = useState(1);
  const [seed, setSeed] = useState(2);
  const [truth, setTruth] = useState(true);
  const [refA, wA] = useWidth<HTMLDivElement>(430, 260);
  const [refB, wB] = useWidth<HTMLDivElement>(300, 240);

  const mu = useMemo(() => muForPower(power, 0.05), [power]);
  const sim = useMemo(() => simulateMixture(rng(seed * 13 + 5), M, pi0, mu), [pi0, mu, seed]);

  const st = useMemo(() => {
    const cnt = new Float64Array(NB);
    const cntAlt = new Float64Array(NB);
    let above = 0;
    for (let i = 0; i < M; i++) {
      const p = sim.p[i];
      const b = Math.min(NB - 1, Math.floor(p / W));
      cnt[b]++;
      if (sim.alt[i]) cntAlt[b]++;
      if (p > lam) above++;
    }
    const pi0hat = Math.min(1, above / (M * (1 - lam)));
    return { cnt, cntAlt, pi0hat };
  }, [sim, lam]);

  const m1 = Math.round((1 - pi0) * M);
  const pi0true = 1 - m1 / M;
  const t = bin * W;
  const sel = bin - 1;
  /* lista de rechazos: todo p ≤ t */
  let R = 0;
  let Valt = 0;
  for (let b = 0; b <= sel; b++) {
    R += st.cnt[b];
    Valt += st.cnt[b] - st.cntAlt[b];
  }
  const expectedFlat = st.pi0hat * M * W;
  const lfdrEmp = (b: number) => (st.cnt[b] > 0 ? Math.min(1, expectedFlat / st.cnt[b]) : 1);
  const lfdrBinTheory = (b: number) => {
    const nullMass = pi0true * W;
    const altMass = (1 - pi0true) * (altCdf((b + 1) * W, mu) - altCdf(b * W, mu));
    return nullMass / (nullMass + altMass);
  };
  const fdrEst = R > 0 ? Math.min(1, (st.pi0hat * M * t) / R) : 0;
  const fdrReal = R > 0 ? Valt / R : 0;
  const fdrTheory = tailFdrTheory(t, pi0true, mu);

  /* panel izquierdo: histograma */
  const hA = narrow ? 250 : 300;
  const mA = { l: 40, r: 12, t: 16, b: 38 };
  const sxA = scaleOf(0, 1, mA.l, wA - mA.r);
  let top = expectedFlat * 1.4;
  for (let b = 0; b < NB; b++) top = Math.max(top, st.cnt[b]);
  const yMax = top * 1.1;
  const syA = scaleOf(0, yMax, hA - mA.b, mA.t);
  const bars: ReactNode[] = [];
  for (let b = 0; b < NB; b++) {
    const x0 = sxA(b * W) + 1;
    const wd = Math.max(1, sxA((b + 1) * W) - sxA(b * W) - 2);
    const inList = b <= sel;
    const nulls = st.cnt[b] - st.cntAlt[b];
    if (truth) {
      bars.push(<rect key={`n${b}`} x={x0} y={syA(nulls)} width={wd} height={Math.max(0, syA(0) - syA(nulls))} fill={C_NULL} fillOpacity={inList ? 0.85 : 0.4} />);
      bars.push(<rect key={`a${b}`} x={x0} y={syA(st.cnt[b])} width={wd} height={Math.max(0, syA(nulls) - syA(st.cnt[b]))} fill={C_ALT} fillOpacity={inList ? 0.95 : 0.5} />);
    } else {
      bars.push(<rect key={`u${b}`} x={x0} y={syA(st.cnt[b])} width={wd} height={Math.max(0, syA(0) - syA(st.cnt[b]))} fill="var(--ink-2)" fillOpacity={inList ? 0.7 : 0.3} />);
    }
    if (b === sel) bars.push(<rect key={`s${b}`} x={x0} y={syA(st.cnt[b])} width={wd} height={Math.max(0, syA(0) - syA(st.cnt[b]))} fill="none" stroke="var(--ink)" strokeWidth={2} />);
    bars.push(<rect key={`h${b}`} x={sxA(b * W)} y={mA.t} width={sxA((b + 1) * W) - sxA(b * W)} height={hA - mA.b - mA.t} fill="transparent" style={{ cursor: 'pointer' }} onClick={() => setBin(b + 1)} />);
  }

  /* panel derecho: FDR local y FDR de cola */
  const hB = narrow ? 250 : 300;
  const mB = { l: 40, r: 12, t: 16, b: 38 };
  const sxB = scaleOf(0, 1, mB.l, wB - mB.r);
  const syB = scaleOf(0, 1, hB - mB.b, mB.t);
  const curves = useMemo(() => {
    const N = 160;
    const xs: number[] = [];
    const lf: number[] = [];
    const tl: number[] = [];
    for (let i = 0; i < N; i++) {
      const p = 0.0015 + (0.9985 * i) / (N - 1);
      xs.push(p);
      lf.push(lfdrTheory(p, pi0true, mu));
      tl.push(tailFdrTheory(p, pi0true, mu));
    }
    return { xs, lf, tl };
  }, [pi0true, mu]);
  const yTicksB: Tick[] = [0, 0.25, 0.5, 0.75, 1].map((v) => ({ v, label: `${Math.round(v * 100)} %` }));

  const reset = () => {
    setPi0(0.8);
    setPower(0.5);
    setLam(0.5);
    setBin(1);
    setSeed(2);
    setTruth(true);
  };

  const lMarg = lfdrEmp(sel);
  const message =
    R === 0
      ? 'No hay ningún valor p en la lista: sube el umbral.'
      : sel === 0
        ? `Con solo la primera barra, la lista y su barra coinciden: ${R} rechazos y ${pctf(fdrTheory, 0)} de nulas entre ellos. Mueve el umbral hacia la derecha: la lista crece, pero cada barra que entra es peor que la anterior.`
        : `La lista «todo $p \\le ${f2(t, 2)}$» tiene ${R} rechazos y un FDR de cola del ${pctf(fdrTheory, 0)}, pero la última barra que ha entrado, la marginal, tiene un FDR local del ${pctf(lfdrBinTheory(sel), 0)}: el hallazgo promedio es mejor que el último que entra.`;

  return (
    <Widget locale={localeOverride}
      layout="bottom"
      onReset={reset}
      hint={en ? "The flat part on the right (gray bars) contains only nulls: its height is $\\hat\\pi_0 \\cdot m/20$ (yellow line). Everything above it on the left is signal. Select a bar to see its local FDR and the FDR of the list ending there. Lower power or raise $\\pi_0$ and watch the signal sink." : "La parte plana a la derecha (barras grises) solo tiene nulas: su altura es $\\hat\\pi_0 \\cdot m/20$ (línea amarilla). Todo lo que sobresale por encima en la izquierda es señal. Pulsa una barra para ver su FDR local y el de la lista que acaba en ella. Baja la potencia o sube $\\pi_0$ y observa cómo se hunde la señal."}
      controls={
        <>
          <Slider label={en ? "Proportion of nulls $\\pi_0$" : "Proporción de nulas $\\pi_0$"} value={pi0} min={0.4} max={1} step={0.05} onChange={setPi0} format={(v) => f2(v, 2)} />
          <Slider label={en ? "Power of each alternative (at level 0.05)" : "Potencia de cada alternativa (a nivel 0.05)"} value={power} min={0.1} max={0.95} step={0.05} onChange={setPower} format={(v) => pctf(v, 0)} />
          <Slider label={en ? "Storey threshold $\\lambda$" : "Umbral $\\lambda$ de Storey"} value={lam} min={0.1} max={0.9} step={0.05} onChange={setLam} format={(v) => f2(v, 2)} />
          <Slider label={en ? "Selected bar (list threshold $t$)" : "Barra seleccionada (umbral $t$ de la lista)"} value={bin} min={1} max={NB} step={1} onChange={(v) => setBin(Math.round(v))} format={(v) => `p ≤ ${f2(Math.round(v) * W, 2)}`} />
          <Toggle label={en ? "Show truth (nulls and alternatives)" : "Mostrar la verdad (nulas y alternativas)"} checked={truth} onChange={setTruth} color={C_ALT} />
          <div>
            <Button onClick={() => setSeed((s) => s + 1)}>{en ? "New thousand p-values" : "Nuevos mil valores p"}</Button>
          </div>
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Storey $\\hat\\pi_0(\\lambda)$ | true $\\pi_0$" : "$\\hat\\pi_0(\\lambda)$ de Storey | $\\pi_0$ real"} value={`${f2(st.pi0hat, 3)} | ${f2(pi0true, 2)}`} emphasis color={C_EST} />
          <Readout label={en ? `Bar ${f2(sel * W, 2)} to ${f2(bin * W, 2)}: observed | expected if all null` : `Barra ${f2(sel * W, 2)} a ${f2(bin * W, 2)}: observados | esperados si fueran todas nulas`} value={`${st.cnt[sel]} | ${f2(expectedFlat, 1)}`} />
          <Readout label={en ? "Local FDR of the bar (estimated | theoretical)" : "FDR local de la barra (estimado | teórico)"} value={`${pctf(lMarg, 0)} | ${pctf(lfdrBinTheory(sel), 0)}`} emphasis color={C_LFDR} />
          <Readout label={en ? `List “$p \\le ${f2(t, 2)}$”: rejections` : `Lista «$p \\le ${f2(t, 2)}$»: rechazos`} value={String(R)} />
          <Readout label={en ? "List FDR (estimated | realized | theoretical)" : "FDR de la lista (estimado | realizado | teórico)"} value={`${pctf(fdrEst, 0)} | ${pctf(fdrReal, 0)} | ${pctf(fdrTheory, 0)}`} emphasis color={C_TAIL} />
          <Callout tone={lfdrBinTheory(sel) > 0.5 ? 'warn' : 'info'}>
            <RichText text={en ? (R === 0 ? "There are no p-values in the list: increase the threshold." : sel === 0 ? `With only the first bar, the list and the bar coincide: ${R} rejections and ${pctf(fdrTheory, 0)} nulls among them. Move the threshold to the right: the list grows, but each bar added is worse than the last.` : `The list “all $p \\le ${f2(t, 2)}$” has ${R} rejections and a tail FDR of ${pctf(fdrTheory, 0)}, but the last bar added, the marginal bar, has a local FDR of ${pctf(lfdrBinTheory(sel), 0)}: the average finding is better than the last one included.`) : message} />
          </Callout>
        </>
      }
    >
      <div style={twoCols(narrow, 1.25)}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? `Histogram of $m = ${M}$ p-values (${m1} alternatives)` : `Histograma de $m = ${M}$ valores p (${m1} alternativos)`} />
          </div>
          <div ref={refA} style={{ minWidth: 0 }}>
            <Frame width={wA} height={hA} m={mA} sx={sxA} sy={syA} xTicks={linearTicks(0, 1, 5)} yTicks={linearTicks(0, yMax, 4)} xLabel={en ? "p-value" : "valor p"} ariaLabel={en ? "Histogram of one thousand p-values with flat-part height estimated by Storey" : "Histograma de mil valores p con la altura de la parte plana estimada por Storey"}>
              <rect x={sxA(lam)} y={mA.t} width={Math.max(0, sxA(1) - sxA(lam))} height={hA - mA.b - mA.t} fill={C_EST} fillOpacity={0.12} />
              {bars}
              <line x1={mA.l} x2={wA - mA.r} y1={syA(pi0true * M * W)} y2={syA(pi0true * M * W)} stroke="var(--ink)" strokeWidth={1.2} strokeDasharray="2 3" />
              <line x1={mA.l} x2={wA - mA.r} y1={syA(expectedFlat)} y2={syA(expectedFlat)} stroke={C_EST} strokeWidth={2.4} strokeDasharray="6 3" />
              <SvgText x={wA - mA.r - 4} y={syA(expectedFlat) - 6} anchor="end" color={C_EST} size={10.5}>
                {`π̂0·m/20 = ${f2(expectedFlat, 1)}`}
              </SvgText>
              <SvgText x={sxA(lam) + 5} y={hA - mA.b - 6} color="var(--ink-2)" size={10.5}>{en ? "bars estimating π0" : "\n                barras que estiman π0\n              "}</SvgText>
            </Frame>
          </div>
          <div style={{ marginTop: '0.3rem' }}>
            <Legend
              items={
                truth
                  ? [
                      { label: (en ? "alternatives" : 'alternativos'), color: C_ALT, kind: 'area' },
                      { label: (en ? "nulls" : 'nulos'), color: C_NULL, kind: 'area' },
                      { label: (en ? "Storey estimate" : 'estimación de Storey'), color: C_EST, kind: 'dash' },
                      { label: (en ? "true height $\\pi_0 m/20$" : 'altura real $\\pi_0 m/20$'), color: 'var(--ink)', kind: 'dash' },
                    ]
                  : [
                      { label: (en ? "all that is observed" : 'lo único que se observa'), color: 'var(--ink-2)', kind: 'area' },
                      { label: (en ? "Storey estimate" : 'estimación de Storey'), color: C_EST, kind: 'dash' },
                    ]
              }
            />
          </div>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? "Probability of being null: for one bar (local FDR) and the list up to $t$ (tail FDR)" : "Probabilidad de ser nula: de una barra (FDR local) y de la lista hasta $t$ (FDR de cola)"} />
          </div>
          <div ref={refB} style={{ minWidth: 0 }}>
            <Frame width={wB} height={hB} m={mB} sx={sxB} sy={syB} xTicks={linearTicks(0, 1, 5)} yTicks={yTicksB} xLabel={en ? "p-value" : "valor p"} ariaLabel={en ? "Theoretical local and tail FDR versus p-value, with estimates by bar" : "FDR local y FDR de cola teóricos frente al valor p, con las estimaciones por barras"}>
              <path d={linePath(curves.xs, curves.lf, sxB, syB)} fill="none" stroke={C_LFDR} strokeWidth={2.6} />
              <path d={linePath(curves.xs, curves.tl, sxB, syB)} fill="none" stroke={C_TAIL} strokeWidth={2.6} />
              <line x1={sxB(t)} x2={sxB(t)} y1={mB.t} y2={hB - mB.b} stroke="var(--ink)" strokeWidth={1} strokeDasharray="3 3" opacity={0.7} />
              {Array.from({ length: NB }, (_, b) => (
                <circle key={b} cx={sxB((b + 0.5) * W)} cy={syB(lfdrEmp(b))} r={b === sel ? 5 : 3.2} fill={b === sel ? C_LFDR : 'var(--viz-surface)'} stroke={C_LFDR} strokeWidth={1.4} />
              ))}
              <circle cx={sxB(t)} cy={syB(fdrTheory)} r={5} fill={C_TAIL} stroke="var(--viz-surface)" strokeWidth={1.5} />
              <SvgText x={sxB(t) + (t > 0.7 ? -8 : 8)} y={Math.max(mB.t + 24, syB(fdrTheory) + 16)} anchor={t > 0.7 ? 'end' : 'start'} color={C_TAIL} size={10.5}>
                {en ? `list: ${pctf(fdrTheory, 0)}` : `lista: ${pctf(fdrTheory, 0)}`}
              </SvgText>
            </Frame>
          </div>
          <div style={{ marginTop: '0.3rem' }}>
            <Legend
              items={[
                { label: (en ? "local FDR $\\mathrm{fdr}(p)$" : 'FDR local $\\mathrm{fdr}(p)$'), color: C_LFDR, kind: 'line' },
                { label: (en ? "tail FDR $\\mathrm{Fdr}(t)$" : 'FDR de cola $\\mathrm{Fdr}(t)$'), color: C_TAIL, kind: 'line' },
                { label: (en ? "estimated by bar" : 'estimado por barras'), color: C_LFDR, kind: 'dot' },
              ]}
            />
          </div>
        </div>
      </div>
    </Widget>
  );
}
