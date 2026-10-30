import { useMemo, useState, type CSSProperties, type ReactNode } from 'react';
import { Widget, Segmented, Slider, Toggle, Readout, Legend, RichText, Button, Callout } from '@/widgets/kit';
import { Frame, SvgText, useNarrow, useWidth, panelTitle, twoCols, scaleOf, linearTicks, logTicks, linePath, rng, f2, pctf, harmonic, simulateP, analyze, outcome, METHODS, type Method } from './lib';

/*
  Interactivo 1 de m05-l18: Benjamini-Hochberg en un gráfico.
  Pregunta: ¿qué hipótesis rechaza cada procedimiento y qué fracción de lo rechazado es falso?
  Modelo: m tests z bilaterales; una fracción π1 de las hipótesis tiene efecto μ (en errores estándar), el resto son nulas;
  los estadísticos comparten un factor común (correlación ρ). Los valores p se ordenan y se comparan con tres reglas:
  Bonferroni (α/m), Holm (α/(m + 1 − i)) y Benjamini-Hochberg (iα/m), más Benjamini-Yekutieli (iα/(m·c_m)) opcional.
  Panel izquierdo: valor p ordenado frente a su rango, con las tres reglas; los puntos rellenos son los rechazados por BH.
  Panel derecho: promedio de 300 experimentos iguales de FWER, FDR y potencia de cada procedimiento.
*/

const REPS = 300;
const P_MIN = 1e-8;
const SUP = '⁰¹²³⁴⁵⁶⁷⁸⁹';
const logLabel = (v: number) => (v >= 1 ? '1' : `10⁻${String(Math.round(-Math.log10(v))).replace(/\d/g, (c) => SUP[Number(c)])}`);
const M_LIST = [50, 100, 200, 500];
const C_NULL = 'var(--ink-3)';
const C_ALT = 'var(--viz-1)';
const C_FALSE = 'var(--viz-8)';
const COLOR: Record<Method, string> = { bonf: 'var(--viz-2)', holm: 'var(--viz-7)', bh: 'var(--viz-5)', by: 'var(--viz-3)' };
const SHORT: Record<Method, string> = { bonf: 'Bonferroni', holm: 'Holm', bh: 'BH', by: 'BY' };

export default function BhStepUpPlot() {
  const narrow = useNarrow();
  const [alpha, setAlpha] = useState(0.1);
  const [pi1, setPi1] = useState(0.2);
  const [mu, setMu] = useState(3);
  const [rho, setRho] = useState(0);
  const [mIdx, setMIdx] = useState(1);
  const [seed, setSeed] = useState(5);
  const [view, setView] = useState<'log' | 'lin'>('log');
  const [showBY, setShowBY] = useState(false);
  const [refA, wA] = useWidth<HTMLDivElement>(440, 260);

  const m = M_LIST[mIdx];
  const m1 = Math.round(pi1 * m);
  const pi0 = 1 - m1 / m;

  const sim0 = useMemo(() => simulateP(rng(seed * 31 + 7), m, m1, mu, rho), [m, m1, mu, rho, seed]);
  const an0 = useMemo(() => analyze(sim0, alpha), [sim0, alpha]);

  const sims = useMemo(() => {
    const g = rng(seed * 7919 + 17);
    return Array.from({ length: REPS }, () => simulateP(g, m, m1, mu, rho));
  }, [m, m1, mu, rho, seed]);

  const batch = useMemo(() => {
    const acc = {} as Record<Method, { fwer: number; fdp: number; fdp2: number; pow: number }>;
    for (const me of METHODS) acc[me] = { fwer: 0, fdp: 0, fdp2: 0, pow: 0 };
    for (const s of sims) {
      const a = analyze(s, alpha);
      for (const me of METHODS) {
        const o = outcome(a, me);
        acc[me].fwer += o.V > 0 ? 1 : 0;
        acc[me].fdp += o.fdp;
        acc[me].fdp2 += o.fdp * o.fdp;
        acc[me].pow += m1 > 0 ? o.S / m1 : 0;
      }
    }
    const out = {} as Record<Method, { fwer: number; fdr: number; sd: number; power: number }>;
    for (const me of METHODS) {
      const mean = acc[me].fdp / REPS;
      out[me] = { fwer: acc[me].fwer / REPS, fdr: mean, sd: Math.sqrt(Math.max(0, acc[me].fdp2 / REPS - mean * mean)), power: acc[me].pow / REPS };
    }
    return out;
  }, [sims, alpha, m1]);

  const res = useMemo(() => {
    const r = {} as Record<Method, ReturnType<typeof outcome>>;
    for (const me of METHODS) r[me] = outcome(an0, me);
    return r;
  }, [an0]);

  /* panel izquierdo */
  const hA = narrow ? 270 : 320;
  const mA = { l: 44, r: 14, t: 14, b: 40 };
  const isLog = view === 'log';
  const ymax = isLog ? 1 : Math.min(1, Math.max(0.12, 3 * alpha));
  const sxA = scaleOf(0, m + 1, mA.l, wA - mA.r);
  const syLin = scaleOf(0, ymax, hA - mA.b, mA.t);
  const syLog = scaleOf(Math.log10(P_MIN), 0, hA - mA.b, mA.t);
  const syA = (v: number) => (isLog ? syLog(Math.log10(Math.max(v, P_MIN))) : syLin(v));
  const yTicksA = isLog ? logTicks(P_MIN, 1, logLabel) : linearTicks(0, ymax, 4);
  const cm = harmonic(m);
  const ranks = useMemo(() => Array.from({ length: m }, (_, i) => i + 1), [m]);
  const bhLine = ranks.map((i) => (i * alpha) / m);
  const holmLine = ranks.map((i) => alpha / (m + 1 - i));
  const byLine = ranks.map((i) => (i * alpha) / (m * cm));
  const rad = m > 200 ? 2.1 : m > 100 ? 2.8 : 3.4;
  const kBH = an0.k.bh;

  const dots: ReactNode[] = [];
  for (let i = 0; i < m; i++) {
    const p = an0.sorted[i];
    if (!isLog && p > ymax * 1.03) break;
    const isAlt = sim0.alt[an0.order[i]] === 1;
    const rej = i < kBH;
    const fill = rej ? (isAlt ? C_ALT : C_FALSE) : 'var(--viz-surface)';
    const stroke = isAlt ? C_ALT : rej ? C_FALSE : C_NULL;
    dots.push(<circle key={i} cx={sxA(i + 1)} cy={syA(p)} r={rej && !isAlt ? rad + 0.9 : rad} fill={fill} stroke={stroke} strokeWidth={1.3} />);
  }

  const reset = () => {
    setAlpha(0.1);
    setPi1(0.2);
    setMu(3);
    setRho(0);
    setMIdx(1);
    setSeed(5);
    setView('log');
    setShowBY(false);
  };

  const rBH = res.bh;
  const rB = res.bonf;
  const target = pi0 * alpha;
  const message =
    m1 === 0
      ? `Todas las hipótesis son nulas: cualquier rechazo es un falso positivo. BH rechaza algo en el ${pctf(batch.bh.fwer, 0)} de los experimentos: con independencia es el test de Simes y esa fracción vale exactamente $\\alpha$ (salvo error de Monte Carlo); con $\\rho > 0$ suele quedar por debajo.`
      : rBH.R > rB.R
        ? `BH rechaza ${rBH.R} hipótesis (${rBH.V} falsas) y Bonferroni ${rB.R}. BH gana ${rBH.R - rB.R} descubrimientos a cambio de aceptar una fracción esperada de falsos de ${pctf(target, 1)}, no de cero.`
        : `Con este efecto casi nada se distingue del ruido: BH y Bonferroni rechazan ${rBH.R} y ${rB.R}. Sube $\\mu$ o la proporción de efectos reales.`;

  const cell = (v: number, scale: number, color: string, mark?: number): ReactNode => (
    <div style={{ position: 'relative', height: 20, background: 'var(--surface-3)', borderRadius: 4, minWidth: 0 }}>
      <div style={{ position: 'absolute', inset: '0 auto 0 0', width: `${Math.min(100, (100 * v) / scale)}%`, background: color, borderRadius: 4, opacity: 0.9 }} />
      {mark !== undefined && mark <= scale && <div style={{ position: 'absolute', top: -2, bottom: -2, left: `${(100 * mark) / scale}%`, width: 2, background: 'var(--ink)', opacity: 0.75 }} />}
      <span style={{ position: 'absolute', right: 6, top: 0, lineHeight: '20px', fontSize: 11, fontVariantNumeric: 'tabular-nums', fontWeight: 600, color: 'var(--ink)', textShadow: '0 0 3px var(--viz-surface), 0 0 3px var(--viz-surface)' }}>{pctf(v, v < 0.1 ? 1 : 0)}</span>
    </div>
  );
  const fdrScale = Math.max(0.12, 2 * alpha);
  const head: CSSProperties = { fontSize: 11, fontWeight: 600, color: 'var(--ink-2)', fontFamily: 'var(--font-sans)' };

  return (
    <Widget
      layout="bottom"
      onReset={reset}
      hint="Cada punto es una hipótesis (azul: efecto real; gris: nula). Los rellenos son los rechazos de BH: llega hasta donde la nube de puntos corta por última vez la recta magenta. Sube $\alpha$ o $\mu$ y mira cómo se separan los tres procedimientos; después sube $\rho$ y observa la desviación típica del FDP."
      controls={
        <>
          <Slider label="Nivel $\alpha$" value={alpha} min={0.01} max={0.25} step={0.01} onChange={setAlpha} format={(v) => f2(v, 2)} />
          <Slider label="Proporción de efectos reales $\pi_1 = 1 - \pi_0$" value={pi1} min={0} max={0.6} step={0.05} onChange={setPi1} format={(v) => pctf(v, 0)} />
          <Slider label="Tamaño del efecto $\mu$ (en errores estándar)" value={mu} min={1} max={6} step={0.25} onChange={setMu} format={(v) => f2(v, 2)} />
          <Slider label="Correlación entre tests $\rho$" value={rho} min={0} max={0.9} step={0.1} onChange={setRho} format={(v) => f2(v, 1)} />
          <Segmented label="Número de hipótesis $m$" value={String(m)} options={M_LIST.map((v) => ({ value: String(v), label: String(v) }))} onChange={(v) => setMIdx(M_LIST.indexOf(Number(v)))} />
          <Segmented label="Eje de los valores p" value={view} options={[{ value: 'log', label: 'Logarítmico' }, { value: 'lin', label: 'Lineal ampliado' }]} onChange={(v) => setView(v as 'log' | 'lin')} />
          <Toggle label="Mostrar Benjamini-Yekutieli" checked={showBY} onChange={setShowBY} color={COLOR.by} />
          <div>
            <Button onClick={() => setSeed((s) => s + 1)}>Nuevo experimento</Button>
          </div>
        </>
      }
      readouts={
        <>
          {METHODS.map((me) => (
            <Readout key={me} label={`${SHORT[me]}: rechazos (falsos)`} value={`${res[me].R} (${res[me].V})  ·  FDP ${pctf(res[me].fdp, 1)}`} color={COLOR[me]} emphasis={me === 'bh'} />
          ))}
          <Readout label={`FDR medio de BH en ${REPS} experimentos | objetivo $\\pi_0\\alpha$`} value={`${pctf(batch.bh.fdr, 1)} | ${pctf(target, 1)}`} />
          <Readout label="Desviación típica del FDP de BH" value={pctf(batch.bh.sd, 1)} />
          <Callout tone={rBH.V > 0 && rBH.fdp > alpha ? 'warn' : 'info'}>
            <RichText text={message} />
          </Callout>
        </>
      }
    >
      <div style={twoCols(narrow, 1.35)}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={`Valores p ordenados de $m = ${m}$ hipótesis (${m1} con efecto real)`} />
          </div>
          <div ref={refA} style={{ minWidth: 0 }}>
            <Frame width={wA} height={hA} m={mA} sx={sxA} sy={syA} xTicks={linearTicks(0, m, 5)} yTicks={yTicksA} xLabel="rango i del valor p (de menor a mayor)" yLabel="valor p" ariaLabel="Valores p ordenados frente a su rango, con las rectas de Bonferroni, Holm y Benjamini-Hochberg">
              <path d={linePath(ranks, ranks.map(() => alpha / m), sxA, syA)} fill="none" stroke={COLOR.bonf} strokeWidth={2.2} />
              <path d={linePath(ranks, holmLine, sxA, syA)} fill="none" stroke={COLOR.holm} strokeWidth={2.2} />
              {showBY && <path d={linePath(ranks, byLine, sxA, syA)} fill="none" stroke={COLOR.by} strokeWidth={2.2} strokeDasharray="5 3" />}
              <path d={linePath(ranks, bhLine, sxA, syA)} fill="none" stroke={COLOR.bh} strokeWidth={2.6} />
              {kBH > 0 && <line x1={sxA(kBH + 0.5)} x2={sxA(kBH + 0.5)} y1={mA.t} y2={hA - mA.b} stroke={COLOR.bh} strokeWidth={1.2} strokeDasharray="3 3" />}
              {dots}
              {kBH > 0 && (
                <SvgText x={sxA(kBH + 0.5) + 5} y={mA.t + 12} color={COLOR.bh} size={10.5}>
                  {`BH rechaza ${kBH}`}
                </SvgText>
              )}
              <SvgText x={sxA(m) - 4} y={syA(alpha) - 6} anchor="end" color={COLOR.bh} size={10.5}>
                {`iα/m`}
              </SvgText>
              <SvgText x={wA - mA.r - 4} y={syA(alpha / m) + (isLog ? 13 : -5)} anchor="end" color={COLOR.bonf} size={10.5}>
                α/m
              </SvgText>
              <SvgText x={sxA(m * 0.86)} y={syA(holmLine[Math.floor(m * 0.86)]) - 6} anchor="end" color={COLOR.holm} size={10.5}>
                Holm
              </SvgText>
            </Frame>
          </div>
          <div style={{ marginTop: '0.3rem' }}>
            <Legend
              items={[
                { label: 'efecto real', color: C_ALT, kind: 'dot' },
                { label: 'nula', color: C_NULL, kind: 'dot' },
                { label: 'falso descubrimiento de BH', color: C_FALSE, kind: 'dot' },
                { label: 'Bonferroni', color: COLOR.bonf, kind: 'line' },
                { label: 'Holm', color: COLOR.holm, kind: 'line' },
                { label: 'BH', color: COLOR.bh, kind: 'line' },
              ]}
            />
          </div>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={`Media de ${REPS} experimentos como este (la marca vertical es el nivel $\\alpha$)`} />
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 0.9fr) repeat(3, minmax(0, 1fr))', gap: '0.45rem 0.5rem', alignItems: 'center', padding: '0.2rem 0.25rem' }}>
            <div />
            <div style={head}>FWER</div>
            <div style={head}>FDR</div>
            <div style={head}>Potencia</div>
            {METHODS.map((me) => (
              <div key={me} style={{ display: 'contents' }}>
                <div style={{ fontSize: 11.5, fontWeight: 600, color: 'var(--ink)', display: 'flex', alignItems: 'center', gap: 5, minWidth: 0 }}>
                  <span style={{ width: 10, height: 10, borderRadius: 2, background: COLOR[me], flex: '0 0 auto' }} aria-hidden="true" />
                  <span>{SHORT[me]}</span>
                </div>
                {cell(batch[me].fwer, 1, COLOR[me], alpha)}
                {cell(batch[me].fdr, fdrScale, COLOR[me], alpha)}
                {m1 > 0 ? cell(batch[me].power, 1, COLOR[me]) : <div style={{ fontSize: 11, color: 'var(--ink-3)' }}>sin efectos</div>}
              </div>
            ))}
          </div>
          <div style={{ fontSize: 11.5, color: 'var(--ink-2)', margin: '0.5rem 0.25rem 0', lineHeight: 1.45 }}>
            <RichText text={`FWER: fracción de experimentos con algún falso positivo. FDR: media de la fracción de falsos entre lo rechazado (su escala llega a ${pctf(fdrScale, 0)}). Potencia: fracción de los ${m1} efectos reales que se detecta. Los métodos de la familia FWER ($\\le \\alpha$) pagan en potencia lo que BH gasta en FDR ($\\pi_0\\alpha$).`} />
          </div>
        </div>
      </div>
    </Widget>
  );
}

