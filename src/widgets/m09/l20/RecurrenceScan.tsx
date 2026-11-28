import type { Locale } from '@/lib/i18n';
import { useEffect, useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Readout, Callout, RichText, Legend, LineChart, Player, useStepper, useWidth, useNarrow, num, r2 } from '@/widgets/kit';
import { series, recSequential, recScan, recLogTrickConst } from './lib';

/*
  Interactivo 3 de m09-l20: una recurrencia como scan.
  Pregunta: ¿cómo se calcula y_t = a_t y_{t-1} + x_t en profundidad logarítmica y qué falla en el atajo logarítmico?
  Arriba, el scan de Hillis y Steele sobre pares (a, x) con (a1, x1) ∘ (a2, x2) = (a2·a1, a2·x1 + x2): en el nivel l, la
  posición i combina con la i − 2^(l−1), y tras el nivel l las 2^l primeras salidas ya son finales.
  Abajo, cálculo en vivo en float64 (este navegador) de las tres versiones con a_t = a constante y x_t positivos
  (series() de lib.ts): la recurrencia secuencial (referencia), el scan (recScan, las mismas operaciones que scan_afin de
  la lección) y el truco y_t = e^{L_t} Σ x_s e^{−L_s} (recLogTrick). Se dibuja la diferencia relativa con la
  secuencial y la predicción u·|L_t| del texto, con u = 2^−53.
*/

const U = 2 ** -53;
const FLOOR = 1e-17;

export default function RecurrenceScan({ locale = 'es' }: { locale?: Locale }) {
  const tr = (es: string, en: string) => locale === 'en' ? en : es;
  const [N, setN] = useState<'8' | '16'>('8');
  const [la, setLa] = useState(-1); // a = 1 − 10^la
  const [T, setT] = useState(8000);
  const narrow = useNarrow();
  const [ref, width] = useWidth<HTMLDivElement>(620);
  const nn = Number(N);
  const levels = Math.log2(nn);
  const stepper = useStepper(levels + 1, { interval: 1100, startAtEnd: true });
  const lev = Math.min(stepper.step, levels);
  const a = 1 - 10 ** la;

  // valores del diagrama: a = 0.8 y x_t de la serie, para ver los X parciales
  const xsSmall = useMemo(() => series(nn, 3), [nn]);
  const levelVals = useMemo(() => {
    const rows: number[][] = [xsSmall.slice()];
    let A = Array(nn).fill(0.8);
    let X = xsSmall.slice();
    for (let l = 1; l <= levels; l++) {
      const k = 2 ** (l - 1);
      const A2 = A.slice();
      const X2 = X.slice();
      for (let t = k; t < nn; t++) {
        X2[t] = A[t] * X[t - k] + X[t];
        A2[t] = A[t] * A[t - k];
      }
      A = A2;
      X = X2;
      rows.push(X.slice());
    }
    return rows;
  }, [xsSmall, nn, levels]);
  const exact = useMemo(() => recSequential(Array(nn).fill(0.8), xsSmall), [nn, xsSmall]);

  // precisión
  // exp y log no dan el mismo último bit en Node y en cada navegador: se calcula solo en el cliente (sin desajuste de hidratación)
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const prec = useMemo(() => {
    if (!mounted) return { logPts: [] as [number, number][], scanPts: [] as [number, number][], predPts: [] as [number, number][], tBad: -1, maxScan: 0, lastLog: 0, tPred: 0 };
    const x = series(T, 7);
    const av = Array(T).fill(a);
    const ys = recSequential(av, x);
    const yc = recScan(av, x);
    const yl = recLogTrickConst(a, x);
    let tBad = -1;
    for (let t = 0; t < T; t++) if (!Number.isFinite(yl[t])) {
      tBad = t;
      break;
    }
    const bins = 260;
    const step = Math.max(1, Math.floor(T / bins));
    const logPts: [number, number][] = [];
    const scanPts: [number, number][] = [];
    const predPts: [number, number][] = [];
    let maxScan = 0;
    let lastLog = 0;
    for (let t0 = 0; t0 < T; t0 += step) {
      let mL = 0;
      let mS = 0;
      let alive = true;
      for (let t = t0; t < Math.min(T, t0 + step); t++) {
        const eS = Math.abs(yc[t] - ys[t]) / ys[t];
        mS = Math.max(mS, eS);
        if (tBad >= 0 && t >= tBad) {
          alive = false;
          continue;
        }
        const eL = Math.abs(yl[t] - ys[t]) / ys[t];
        mL = Math.max(mL, eL);
      }
      maxScan = Math.max(maxScan, mS);
      const tc = t0 + step / 2;
      scanPts.push([tc, Math.max(FLOOR, mS)]);
      predPts.push([tc, Math.max(FLOOR, U * Math.abs(Math.log(a)) * tc)]);
      if (alive || mL > 0) logPts.push([tc, Math.max(FLOOR, mL)]);
      if (alive) lastLog = mL;
    }
    const tPred = Math.ceil((709.78 + Math.log(1 - a)) / Math.abs(Math.log(a)));
    return { logPts, scanPts, predPts, tBad, maxScan, lastLog, tPred };
  }, [a, T, mounted]);

  // geometría del diagrama
  const Wd = Math.max(280, width);
  const left = narrow ? 30 : 64;
  const colW = (Wd - left - 12) / nn;
  const rowH = narrow ? 40 : 46;
  const H = (levels + 1) * rowH + 20;
  const cx = (i: number) => r2(left + colW * (i + 0.5));
  const cy = (l: number) => r2(16 + l * rowH);
  const showVals = colW >= 44;

  const work = (l: number) => {
    let w = 0;
    for (let j = 1; j <= l; j++) w += nn - 2 ** (j - 1);
    return w;
  };

  return (
    <Widget locale={locale}
      layout="bottom"
      onReset={() => {
        setN('8');
        setLa(-1);
        setT(8000);
        stepper.setPlaying(false);
        stepper.setStep(3);
      }}
      hint={tr("Avanza nivel a nivel: cada flecha diagonal es una combinación $(a_1, x_1) \\circ (a_2, x_2)$. Abajo, acerca $a$ a 1 o aléjalo y mira dónde se rompe el truco logarítmico.", "Advance level by level: each diagonal arrow is a combination $(a_1, x_1) \\circ (a_2, x_2)$. Below, move $a$ towards or away from 1 and see where the logarithmic trick breaks.")}
      controls={
        <>
          <Segmented
            label={tr("Longitud del diagrama", "Diagram length")}
            value={N}
            options={[
              { value: '8', label: '8' },
              { value: '16', label: '16' },
            ]}
            onChange={(v) => {
              setN(v);
              stepper.setStep(Math.log2(Number(v)));
            }}
          />
          <Player stepper={stepper} label={(l) => (l === 0 ? tr("entradas", "inputs") : `${tr('nivel', 'level')} ${l} ${tr('de', 'of')} ${levels}`)} />
          <Slider label={tr("Coeficiente $a$ (abajo)", "Coefficient $a$ (below)")} value={la} min={-2} max={-0.15} step={0.05} onChange={setLa} format={() => num(a, a > 0.99 ? 4 : 3)} />
          <Slider label={tr("Longitud $T$ (abajo)", "Length $T$ (below)")} value={T} min={1000} max={10000} step={500} onChange={setT} format={(v) => `${v}`} />
        </>
      }
      readouts={
        <>
          <Readout label={tr("Profundidad: secuencial · scan", "Depth: sequential · scan")} value={`${nn - 1} · ${levels} ${tr('niveles', 'levels')}`} emphasis />
          <Readout label={tr("Combinaciones ∘ hasta este nivel", "Combinations ∘ through this level")} value={`${work(lev)}  (${tr('secuencial', 'sequential')}: ${nn - 1})`} />
          <Readout label={tr("Salidas ya finales", "Outputs already final")} value={`${Math.min(nn, 2 ** lev)} ${tr('de', 'of')} ${nn}`} />
          <Readout label={tr("Truco logarítmico: primer t no finito", "Logarithmic trick: first non-finite t")} value={!mounted ? '…' : prec.tBad >= 0 ? `${prec.tBad}  (${tr('predicción', 'prediction')} ≈ ${prec.tPred})` : `${tr('ninguno en', 'none in')} T = ${T} (${tr('predicción', 'prediction')} ≈ ${prec.tPred})`} />
          <Readout label={tr("Error del truco justo antes", "Trick error immediately before")} value={!mounted ? '…' : prec.lastLog > 0 ? prec.lastLog.toExponential(1) : '0'} />
          <Readout label={tr("Error máximo del scan", "Maximum scan error")} value={!mounted ? '…' : prec.maxScan > 0 ? prec.maxScan.toExponential(1) : '0'} />
        </>
      }
    >
      <div ref={ref} style={{ minWidth: 0 }}>
        <svg viewBox={`0 0 ${Wd} ${H}`} width="100%" height={H} style={{ display: 'block' }} role="img" aria-label={tr("Scan de Hillis y Steele sobre pares (a, x)", "Hillis–Steele scan over (a, x) pairs")}>
          {Array.from({ length: levels + 1 }, (_, l) => (
            <text key={`lab${l}`} x={4} y={cy(l) + 4} style={{ fill: l <= lev ? 'var(--ink-2)' : 'var(--ink-3)', font: '600 10.5px var(--font-sans)' }}>
              {l === 0 ? (narrow ? 'x' : tr("entrada", "input")) : narrow ? `${l}` : `${tr('nivel', 'level')} ${l}`}
            </text>
          ))}
          {Array.from({ length: levels }, (_, li) => {
            const l = li + 1;
            const k = 2 ** (l - 1);
            const on = l <= lev;
            const cur = l === lev;
            return (
              <g key={`lv${l}`} opacity={on ? 1 : 0.25}>
                {Array.from({ length: nn }, (_, i) => (
                  <g key={i}>
                    <line x1={cx(i)} y1={cy(l - 1) + 6} x2={cx(i)} y2={cy(l) - 6} stroke="var(--ink-3)" strokeWidth={1} />
                    {i - k >= 0 && <line x1={cx(i - k)} y1={cy(l - 1) + 6} x2={cx(i)} y2={cy(l) - 6} stroke={cur ? 'var(--viz-1)' : 'var(--ink-2)'} strokeWidth={cur ? 1.8 : 1.1} />}
                  </g>
                ))}
              </g>
            );
          })}
          {Array.from({ length: levels + 1 }, (_, l) =>
            Array.from({ length: nn }, (_, i) => {
              const on = l <= lev;
              const final = i < 2 ** l;
              const fill = !on ? 'var(--viz-surface)' : final ? 'var(--viz-3)' : 'var(--viz-1)';
              return (
                <g key={`n${l}-${i}`}>
                  <circle cx={cx(i)} cy={cy(l)} r={narrow ? 4.5 : 5.5} fill={fill} fillOpacity={on ? 0.85 : 1} stroke="var(--ink-3)" strokeWidth={0.75} />
                  {showVals && on && l === lev && (
                    <text x={cx(i)} y={cy(l) + 18} textAnchor="middle" style={{ fill: final ? 'var(--ink)' : 'var(--ink-3)', font: '400 10px var(--font-sans)', fontVariantNumeric: 'tabular-nums' }}>
                      {num(levelVals[l][i], 2)}
                    </text>
                  )}
                </g>
              );
            }),
          )}
        </svg>
        <div style={{ margin: '0.1rem 0 0.4rem', font: '400 0.8rem var(--font-sans)', color: 'var(--ink-2)' }}>
          <RichText
            text={
              locale === 'en' ? (lev === 0 ? `Each node starts with its pair $(a_t, x_t)$; here $a_t = 0.8$. The sequential recurrence needs ${nn - 1} combinations, one after another.` : `After level ${lev}, node $i$ summarizes inputs $\\max(0, i - ${2 ** lev - 1}), \\dots, i$. The first ${Math.min(nn, 2 ** lev)} (aquamarine) already equal $y_i$${showVals ? `: for example, $y_{${Math.min(nn, 2 ** lev) - 1}} = ${num(exact[Math.min(nn, 2 ** lev) - 1], 2)}$` : ''}.`) : lev === 0
                ? `Cada nodo empieza con su par $(a_t, x_t)$; aquí $a_t = 0.8$. La recurrencia secuencial necesita ${nn - 1} combinaciones, una detrás de otra.`
                : `Tras el nivel ${lev}, el nodo $i$ resume las entradas $\\max(0, i - ${2 ** lev - 1}), \\dots, i$. Las ${Math.min(nn, 2 ** lev)} primeras (aguamarina) ya valen $y_i$${showVals ? `: por ejemplo, $y_{${Math.min(nn, 2 ** lev) - 1}} = ${num(exact[Math.min(nn, 2 ** lev) - 1], 2)}$` : ''}.`
            }
          />
        </div>
        <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0.3rem 0 0.1rem 0.25rem' }}>
          <RichText text={`${tr('Diferencia relativa con la recurrencia secuencial', 'Relative difference from the sequential recurrence')}, $a_t = ${num(a, a > 0.99 ? 4 : 3)}$ (${tr('los ceros se dibujan en', 'zeros plotted at')} $10^{-17}$)`} />
        </div>
        <LineChart
          height={narrow ? 220 : 260}
          x={{ label: 't', domain: [0, T] }}
          y={{ log: true, domain: [FLOOR, 1e-9] }}
          marker={prec.tBad >= 0 ? prec.tBad : undefined}
          endDots={false}
          series={[
            { name: tr("truco logarítmico", "logarithmic trick"), points: prec.logPts, color: 'var(--viz-8)' },
            { name: tr("scan de Hillis y Steele", "Hillis–Steele scan"), points: prec.scanPts, color: 'var(--viz-1)' },
            { name: tr("predicción u·|L_t|", "prediction u·|L_t|"), points: prec.predPts, color: 'var(--ink-2)', dashed: true },
          ]}
        />
        {prec.tBad >= 0 && (
          <Callout tone="warn">
            <RichText text={locale === 'en' ? `At $t = ${prec.tBad}$, $e^{-L_t}$ no longer fits in float64 (it exceeds $1.8 \\times 10^{308}$) and the trick returns $\\infty$ or NaN; the vertical line marks it. The scan only multiplies by powers $\\le 1$ and never breaks.` : `En $t = ${prec.tBad}$, $e^{-L_t}$ ya no cabe en float64 (pasa de $1.8 \\times 10^{308}$) y el truco devuelve $\\infty$ o NaN; la línea vertical lo marca. El scan solo multiplica por potencias $\\le 1$ y nunca se rompe.`} />
          </Callout>
        )}
      </div>
      <div style={{ marginTop: '0.3rem' }}>
        <Legend
          items={[
            { label: tr("salida ya final", "final output"), color: 'var(--viz-3)', kind: 'dot' },
            { label: tr("resumen parcial", "partial summary"), color: 'var(--viz-1)', kind: 'dot' },
            { label: tr("combinación del nivel actual", "combination at current level"), color: 'var(--viz-1)', kind: 'line' },
          ]}
        />
      </div>
    </Widget>
  );
}
