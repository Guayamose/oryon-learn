import type { Locale } from '@/lib/i18n';
import { useWidgetLocale } from '@/widgets/kit/locale';
import { useMemo, useState } from 'react';
import { Widget, Slider, Readout, Legend, RichText, Callout } from '@/widgets/kit';
import { Frame, SvgText, useNarrow, useWidth, panelTitle, twoCols, scaleOf, linearTicks, logTicks, linePath, f2, pctf, fwerEquicorr, logNoneEquicorr, effectiveTestsLog, type Tick } from './lib';

/*
  Interactivo 4 de m05-l18: la probabilidad de al menos un falso positivo.
  Pregunta: con m tests y todas las hipótesis nulas ciertas, ¿cuánto vale P(V ≥ 1) y qué le hace la dependencia?
  Modelo: m tests z bilaterales con estadísticos equicorrelacionados (correlación ρ por un factor común). El FWER sin
  corregir es P(algún |Z_i| > z_{1−α/2}); con Bonferroni, el nivel por test es α/m. Para ρ > 0 se calcula exactamente
  condicionando al factor común (cuadratura), y con ρ = 0 es 1 − (1 − α)^m.
  Panel izquierdo: FWER frente a m (eje logarítmico). Panel derecho: número efectivo de tests independientes m_ef con el
  mismo FWER, que satura cuando la correlación es alta.
*/

const ALPHAS = [0.001, 0.005, 0.01, 0.025, 0.05, 0.1, 0.2];
const MS = [1, 2, 3, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10000];
const M_MIN = 1;
const M_MAX = 10000;
const C_FREE = 'var(--viz-1)';
const C_BONF = 'var(--viz-3)';
const C_UNION = 'var(--viz-4)';
const C_REF = 'var(--ink-3)';

export default function FwerGrowth({ locale: localeOverride }: { locale?: Locale } = {}) {
  const en = useWidgetLocale(localeOverride) === 'en';
  const narrow = useNarrow();
  const [aIdx, setAIdx] = useState(4);
  const [rho, setRho] = useState(0);
  const [mIdx, setMIdx] = useState(5);
  const [refA, wA] = useWidth<HTMLDivElement>(420, 260);
  const [refB, wB] = useWidth<HTMLDivElement>(300, 240);

  const alpha = ALPHAS[aIdx];
  const m = MS[mIdx];

  const curves = useMemo(() => {
    const N = 64;
    const xs: number[] = [];
    const free: number[] = [];
    const bonf: number[] = [];
    const indep: number[] = [];
    const union: number[] = [];
    const meff: number[] = [];
    for (let i = 0; i < N; i++) {
      const mm = Math.exp(Math.log(M_MIN) + ((Math.log(M_MAX) - Math.log(M_MIN)) * i) / (N - 1));
      xs.push(mm);
      const f = fwerEquicorr(mm, alpha, rho);
      free.push(f);
      bonf.push(fwerEquicorr(mm, alpha / mm, rho));
      indep.push(1 - (1 - alpha) ** mm);
      union.push(Math.min(1, mm * alpha));
      meff.push(effectiveTestsLog(logNoneEquicorr(mm, alpha, rho), alpha));
    }
    return { xs, free, bonf, indep, union, meff };
  }, [alpha, rho]);

  const here = useMemo(() => {
    const free = fwerEquicorr(m, alpha, rho);
    const bonf = fwerEquicorr(m, alpha / m, rho);
    const sidak = fwerEquicorr(m, 1 - (1 - alpha) ** (1 / m), rho);
    return { free, bonf, sidak, indep: 1 - (1 - alpha) ** m, union: Math.min(1, m * alpha), meff: effectiveTestsLog(logNoneEquicorr(m, alpha, rho), alpha) };
  }, [m, alpha, rho]);

  const hA = narrow ? 250 : 300;
  const mA = { l: 40, r: 14, t: 16, b: 38 };
  const sxA = (() => {
    const lg = scaleOf(Math.log(M_MIN), Math.log(M_MAX), mA.l, wA - mA.r);
    return (v: number) => lg(Math.log(v));
  })();
  const syA = scaleOf(0, 1, hA - mA.b, mA.t);
  const xTicks: Tick[] = logTicks(M_MIN, M_MAX, (v) => String(v));
  const yTicks: Tick[] = [0, 0.2, 0.4, 0.6, 0.8, 1].map((v) => ({ v, label: `${Math.round(v * 100)} %` }));

  const hB = narrow ? 250 : 300;
  const mB = { l: 44, r: 14, t: 16, b: 38 };
  const sxB = (() => {
    const lg = scaleOf(Math.log(M_MIN), Math.log(M_MAX), mB.l, wB - mB.r);
    return (v: number) => lg(Math.log(v));
  })();
  const syB = (() => {
    const lg = scaleOf(Math.log(M_MIN), Math.log(M_MAX), hB - mB.b, mB.t);
    return (v: number) => lg(Math.log(Math.min(M_MAX, Math.max(M_MIN, v))));
  })();
  const meffClipped = curves.meff.map((v) => (Number.isFinite(v) ? Math.min(v, M_MAX) : M_MAX));

  const reset = () => {
    setAIdx(4);
    setRho(0);
    setMIdx(5);
  };

  const message =
    rho === 0
      ? `Con ${m} tests independientes y $\\alpha = ${alpha}$, la probabilidad de al menos un falso positivo es ${pctf(here.indep, 1)}. Bonferroni la deja en ${pctf(here.bonf, 2)}, justo por debajo de $\\alpha$.`
      : `Con correlación ${f2(rho, 2)} el FWER sin corregir baja de ${pctf(here.indep, 1)} a ${pctf(here.free, 1)}: los ${m} tests equivalen a unos ${here.meff > 9999 ? '10 000 o más' : f2(here.meff, 1)} independientes. Bonferroni ya solo gasta ${pctf(here.bonf, 2)} de los ${pctf(alpha, 1)} que podía: es conservador.`;

  return (
    <Widget locale={localeOverride}
      layout="bottom"
      onReset={reset}
      hint={en ? "With $\\alpha = 0.05$ and $m = 20$ the blue curve already reaches 64%. Increase $m$ to one thousand: a false positive is almost certain. Then increase correlation: the curve flattens and Bonferroni (aqua) no longer uses its full $\\alpha$ budget." : "Con $\\alpha = 0.05$ y $m = 20$ la curva azul ya marca el 64 %. Sube $m$ hasta mil: el falso positivo es casi seguro. Después sube la correlación: la curva se aplana y Bonferroni (aguamarina) deja de gastar todo su presupuesto $\\alpha$."}
      controls={
        <>
          <Slider label={en ? "Per-test level $\\alpha$" : "Nivel por test $\\alpha$"} value={aIdx} min={0} max={ALPHAS.length - 1} step={1} onChange={(v) => setAIdx(Math.round(v))} format={(v) => String(ALPHAS[Math.round(v)])} />
          <Slider label={en ? "Correlation between tests $\\rho$" : "Correlación entre tests $\\rho$"} value={rho} min={0} max={0.95} step={0.05} onChange={setRho} format={(v) => f2(v, 2)} />
          <Slider label={en ? "Number of tests $m$ (marker)" : "Número de tests $m$ (marcador)"} value={mIdx} min={0} max={MS.length - 1} step={1} onChange={(v) => setMIdx(Math.round(v))} format={(v) => String(MS[Math.round(v)])} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Uncorrected, independent: $1-(1-\\alpha)^m$" : "Sin corregir, independientes: $1-(1-\\alpha)^m$"} value={pctf(here.indep, 2)} />
          <Readout label={en ? "Uncorrected, with your $\\rho$" : "Sin corregir, con tu $\\rho$"} value={pctf(here.free, 2)} emphasis color={C_FREE} />
          <Readout label={en ? "Union bound $\\min(1, m\\alpha)$" : "Cota de la unión $\\min(1, m\\alpha)$"} value={pctf(here.union, 2)} color={C_UNION} />
          <Readout label={en ? "Bonferroni ($\\alpha/m$ per test)" : "Bonferroni ($\\alpha/m$ por test)"} value={pctf(here.bonf, 2)} emphasis color={C_BONF} />
          <Readout label={en ? "Šidák ($1-(1-\\alpha)^{1/m}$ per test)" : "Šidák ($1-(1-\\alpha)^{1/m}$ por test)"} value={pctf(here.sidak, 2)} />
          <Readout label={en ? "Equivalent independent tests $m_{\\mathrm{ef}}$" : "Tests independientes equivalentes $m_{\\mathrm{ef}}$"} value={here.meff > 9999 ? '≥ 10 000' : f2(here.meff, 1)} />
          <Callout tone={here.free > 0.3 ? 'warn' : 'info'}>
            <RichText text={en ? (rho === 0 ? `With ${m} independent tests and $\\alpha = ${alpha}$, the probability of at least one false positive is ${pctf(here.indep, 1)}. Bonferroni reduces it to ${pctf(here.bonf, 2)}, just below $\\alpha$.` : `With correlation ${f2(rho, 2)}, the uncorrected FWER falls from ${pctf(here.indep, 1)} to ${pctf(here.free, 1)}: the ${m} tests are equivalent to about ${here.meff > 9999 ? '10,000 or more' : f2(here.meff, 1)} independent tests. Bonferroni spends only ${pctf(here.bonf, 2)} of the ${pctf(alpha, 1)} available: it is conservative.`) : message} />
          </Callout>
        </>
      }
    >
      <div style={twoCols(narrow, 1.3)}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? "Probability of at least one false positive when all null hypotheses are true" : "Probabilidad de al menos un falso positivo, con todas las hipótesis nulas ciertas"} />
          </div>
          <div ref={refA} style={{ minWidth: 0 }}>
            <Frame width={wA} height={hA} m={mA} sx={sxA} sy={syA} xTicks={xTicks} yTicks={yTicks} xLabel={en ? "number of tests m (logarithmic scale)" : "número de tests m (escala logarítmica)"} ariaLabel={en ? "FWER versus number of tests, uncorrected and with Bonferroni, for the chosen correlation" : "FWER frente al número de tests, sin corregir y con Bonferroni, para la correlación elegida"}>
              <line x1={mA.l} x2={wA - mA.r} y1={syA(alpha)} y2={syA(alpha)} stroke="var(--ink-2)" strokeDasharray="4 3" />
              <path d={linePath(curves.xs, curves.union, sxA, syA)} fill="none" stroke={C_UNION} strokeWidth={1.8} strokeDasharray="1.5 3.5" strokeLinecap="round" />
              <path d={linePath(curves.xs, curves.indep, sxA, syA)} fill="none" stroke={C_REF} strokeWidth={1.8} strokeDasharray="6 4" />
              <path d={linePath(curves.xs, curves.bonf, sxA, syA)} fill="none" stroke={C_BONF} strokeWidth={2.6} />
              <path d={linePath(curves.xs, curves.free, sxA, syA)} fill="none" stroke={C_FREE} strokeWidth={2.8} />
              <line x1={sxA(m)} x2={sxA(m)} y1={mA.t} y2={hA - mA.b} stroke="var(--ink)" strokeWidth={1} strokeDasharray="2 3" opacity={0.6} />
              <circle cx={sxA(m)} cy={syA(here.free)} r={5.5} fill={C_FREE} stroke="var(--viz-surface)" strokeWidth={1.5} />
              <circle cx={sxA(m)} cy={syA(here.bonf)} r={5.5} fill={C_BONF} stroke="var(--viz-surface)" strokeWidth={1.5} />
              <SvgText x={wA - mA.r - 4} y={syA(alpha) - 6} anchor="end" color="var(--ink-2)" size={10.5}>
                {`α = ${alpha}`}
              </SvgText>
              <SvgText x={sxA(m) + (sxA(m) > wA - 110 ? -9 : 9)} y={Math.max(mA.t + 12, syA(here.free) - 9)} anchor={sxA(m) > wA - 110 ? 'end' : 'start'} color={C_FREE} size={11}>
                {pctf(here.free, 1)}
              </SvgText>
            </Frame>
          </div>
          <div style={{ marginTop: '0.3rem' }}>
            <Legend
              items={[
                { label: (en ? "uncorrected (your $\\rho$)" : 'sin corregir (tu $\\rho$)'), color: C_FREE, kind: 'line' },
                { label: (en ? "Bonferroni (your $\\rho$)" : 'Bonferroni (tu $\\rho$)'), color: C_BONF, kind: 'line' },
                { label: (en ? "uncorrected, independent" : 'sin corregir, independientes'), color: C_REF, kind: 'dash' },
                { label: (en ? "bound $m\\alpha$" : 'cota $m\\alpha$'), color: C_UNION, kind: 'dash' },
              ]}
            />
          </div>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? "How many independent tests are equivalent to your $m$ correlated tests" : "Cuántos tests independientes «valen» tus $m$ tests correlacionados"} />
          </div>
          <div ref={refB} style={{ minWidth: 0 }}>
            <Frame width={wB} height={hB} m={mB} sx={sxB} sy={syB} xTicks={xTicks} yTicks={logTicks(M_MIN, M_MAX, (v) => String(v))} xLabel={en ? "number of tests m" : "número de tests m"} ariaLabel={en ? "Effective number of independent tests versus number of tests for the chosen correlation" : "Número efectivo de tests independientes frente al número de tests, para la correlación elegida"}>
              <path d={linePath([M_MIN, M_MAX], [M_MIN, M_MAX], sxB, syB)} fill="none" stroke={C_REF} strokeWidth={1.8} strokeDasharray="6 4" />
              <path d={linePath(curves.xs, meffClipped, sxB, syB)} fill="none" stroke={C_FREE} strokeWidth={2.8} />
              <line x1={sxB(m)} x2={sxB(m)} y1={mB.t} y2={hB - mB.b} stroke="var(--ink)" strokeWidth={1} strokeDasharray="2 3" opacity={0.6} />
              <circle cx={sxB(m)} cy={syB(Math.min(M_MAX, here.meff))} r={5.5} fill={C_FREE} stroke="var(--viz-surface)" strokeWidth={1.5} />
              <SvgText x={sxB(m) + (sxB(m) > wB - 90 ? -9 : 9)} y={Math.min(hB - mB.b - 6, syB(Math.min(M_MAX, here.meff)) + 16)} anchor={sxB(m) > wB - 90 ? 'end' : 'start'} color={C_FREE} size={11}>
                {here.meff > 9999 ? '≥ 10 000' : `m_ef = ${f2(here.meff, 1)}`}
              </SvgText>
            </Frame>
          </div>
          <div style={{ marginTop: '0.3rem' }}>
            <Legend
              items={[
                { label: (en ? "$m_{\\mathrm{ef}}$ with your $\\rho$" : '$m_{\\mathrm{ef}}$ con tu $\\rho$'), color: C_FREE, kind: 'line' },
                { label: (en ? "independent ($m_{\\mathrm{ef}} = m$)" : 'independientes ($m_{\\mathrm{ef}} = m$)'), color: C_REF, kind: 'dash' },
              ]}
            />
          </div>
        </div>
      </div>
    </Widget>
  );
}
