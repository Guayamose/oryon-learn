import { useMemo, useState, type CSSProperties } from 'react';
import { Widget, Slider, Readout, LiveTex, Callout, RichText, LineChart, useNarrow, num, ROLE } from '@/widgets/kit';
import { STIRLING_LOG10_ERR, STIRLING_LNGAMMA, STIRLING_N0, STIRLING_DN, STIRLING_KMAX, lnAbsStirlingTerm, supNum, powTick, texFromLog10 } from './lib';

/*
  Interactivo 2 de m03-l13: Stirling y la serie que diverge.
  Pregunta: si cada término de corrección de Stirling es tan preciso, ¿por qué no sumarlos todos?
  S_K(n) = n ln n − n + ½ ln(2πn) + Σ_{k≤K} B_{2k}/(2k(2k−1)n^{2k−1}). El lector mueve n y K.
  Izquierda: con n fijo, el error |ln S_K(n) − ln n!| frente a K, junto al primer término omitido |t_{K+1}(n)|
  (la serie es «envolvente»: el error queda por debajo del término omitido y tiene su signo). El error baja hasta
  K ≈ πn y después crece sin límite: la serie diverge para todo n. Derecha: con K fijo, el error frente a n en
  escala log-log cae como n^{−(2K+1)} (guía gris paralela): cada truncamiento es una aproximación asintótica excelente.
  Los errores se calcularon con mpmath a 90 cifras (lib.ts) porque bajan hasta 1e−29, muy por debajo de float64.
  El eje y no lleva etiqueta rotada: en el kit se pisa con marcas largas como 10⁻¹⁵ (va en el título del panel).
*/

const ROWS = STIRLING_LOG10_ERR.length;
const N_OF = (i: number) => STIRLING_N0 + STIRLING_DN * i;
const YMAX = 1e4;
const RIGHT_YMIN = 1e-32;

/** número en TeX: 3.1\cdot 10^{-4} */
function texSci(v: number): string {
  if (!Number.isFinite(v)) return '\\infty';
  const a = Math.abs(v);
  const sg = v < 0 ? '-' : '+';
  if (a >= 1e-3 && a < 1e3) return `${sg}${a.toPrecision(3)}`;
  const e = Math.floor(Math.log10(a));
  return `${sg}${(a / 10 ** e).toFixed(2)}\\cdot 10^{${e}}`;
}

const FRACS = ['\\frac{1}{12n}', '\\frac{1}{360n^3}', '\\frac{1}{1260n^5}'];
const HEAD = 'n\\ln n - n + \\tfrac12\\ln(2\\pi n)';

function seriesTex(K: number, narrow: boolean): string {
  if (K === 0) return `\\ln n! \\approx ${HEAD}`;
  if (!narrow && K <= 3) {
    let s = `\\ln n! \\approx ${HEAD}`;
    for (let k = 1; k <= K; k++) s += (k % 2 === 1 ? ' + ' : ' - ') + FRACS[k - 1];
    return s;
  }
  const tail = `\\sum_{k=1}^{${K}} \\frac{B_{2k}}{2k(2k-1)\\,n^{2k-1}}`;
  return narrow ? `\\begin{aligned}\\ln n! \\approx{}& ${HEAD}\\\\ &+ ${tail}\\end{aligned}` : `\\ln n! \\approx ${HEAD} + ${tail}`;
}

const panelTitle: CSSProperties = { fontFamily: 'var(--font-sans)', fontWeight: 600, fontSize: '0.78rem', color: 'var(--ink-2)', margin: '0 0 0.1rem 0.25rem' };

export default function StirlingSeries({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [row, setRow] = useState(2); // n = 1
  const [K, setK] = useState(1);
  const narrow = useNarrow();
  const n = N_OF(row);
  const errRow = STIRLING_LOG10_ERR[row];

  // Panel izquierdo: dominios adaptados a n para que la curva en V ocupe la gráfica.
  const left = useMemo(() => {
    const err: [number, number][] = [];
    const env: [number, number][] = [];
    let lastK = 0;
    let minLog = 0;
    for (let k = 0; k <= STIRLING_KMAX; k++) {
      const l = errRow[k];
      if (l > Math.log10(YMAX)) break;
      err.push([k, 10 ** l]);
      lastK = k;
      minLog = Math.min(minLog, l);
    }
    for (let k = 0; k <= STIRLING_KMAX; k++) {
      const l = lnAbsStirlingTerm(k + 1, n) / Math.LN10;
      if (l > Math.log10(YMAX)) break;
      env.push([k, 10 ** l]);
      minLog = Math.min(minLog, l);
    }
    const ymin = 10 ** Math.max(-34, Math.floor(minLog) - 1);
    const kEnd = Math.min(STIRLING_KMAX, lastK + 2);
    return { err, env, ymin, kEnd };
  }, [row]); // eslint-disable-line react-hooks/exhaustive-deps

  // Panel derecho: error con K fijo frente a n, el error óptimo y una guía de pendiente −(2K+1).
  const right = useMemo(() => {
    const cur: [number, number][] = [];
    const best: [number, number][] = [];
    for (let i = 0; i < ROWS; i++) {
      const e = 10 ** STIRLING_LOG10_ERR[i][K];
      if (e <= YMAX) cur.push([N_OF(i), Math.max(RIGHT_YMIN, e)]);
      best.push([N_OF(i), Math.max(RIGHT_YMIN, 10 ** Math.min(...STIRLING_LOG10_ERR[i]))]);
    }
    // guía C·n^{−(2K+1)} que pasa 30 veces por encima del error en n = 10
    const lEnd = STIRLING_LOG10_ERR[ROWS - 1][K] + Math.log10(30);
    const nEnd = N_OF(ROWS - 1);
    const guide: [number, number][] = [];
    for (let i = 0; i < ROWS; i++) {
      const v = 10 ** (lEnd - (2 * K + 1) * Math.log10(N_OF(i) / nEnd));
      if (v <= YMAX && v >= RIGHT_YMIN) guide.push([N_OF(i), v]);
    }
    return { cur, best, guide };
  }, [K]);

  let kOpt = 0;
  for (let k = 1; k <= STIRLING_KMAX; k++) if (errRow[k] < errRow[kOpt]) kOpt = k;
  const lErr = errRow[K];
  const lnFact = STIRLING_LNGAMMA[row];
  // el resto R_K = ln n! − S_K tiene signo (−1)^K (comprobado en la tabla), así que ln S_K = ln n! − (−1)^K 10^{lErr}
  const lnS = lnFact - (K % 2 === 0 ? 1 : -1) * 10 ** lErr;
  const fmtBig = (l: number) => (l < Math.log(1e5) && l > Math.log(1e-3) ? num(Math.exp(l), 6) : texFromLog10(l / Math.LN10, 6));
  const nextTerm = lnAbsStirlingTerm(K + 1, n) / Math.LN10;
  const relErr = lErr < -3 ? (K % 2 === 0 ? -1 : 1) * 10 ** lErr : Math.expm1(lnS - lnFact);

  const status =
    K < kOpt
      ? {
          tone: 'info' as const,
          text:
            K >= 1 && nextTerm < lnAbsStirlingTerm(K, n) / Math.LN10
              ? `Antes del truncamiento óptimo: los términos todavía decrecen, $|t_{${K + 1}}| = ${texFromLog10(nextTerm, 1)} < |t_{${K}}| = ${texFromLog10(lnAbsStirlingTerm(K, n) / Math.LN10, 1)}$, y añadir el siguiente mejora.`
              : `Antes del truncamiento óptimo: añadir el término $t_{${K + 1}}$, de tamaño $${texFromLog10(nextTerm, 1)}$, todavía mejora la aproximación.`,
        }
      : K === kOpt
        ? { tone: 'good' as const, text: `Truncamiento óptimo para $n = ${num(n, 2)}$: $K^* = ${kOpt}$, cerca de $\\pi n \\approx ${num(Math.PI * n, 1)}$. Se corta justo antes del término más pequeño y el error es del orden de $e^{-2\\pi n}/(\\pi\\sqrt n) \\approx ${texFromLog10((-2 * Math.PI * n) / Math.LN10 - Math.log10(Math.PI * Math.sqrt(n)), 1)}$.` }
        : { tone: 'warn' as const, text: `Más allá de $K^* = ${kOpt}$ los términos crecen como $(2k)!/(2\\pi n)^{2k}$: cada término nuevo empeora la aproximación y la serie completa diverge para todo $n$.` };

  const englishStatus = K < kOpt
    ? K >= 1 && nextTerm < lnAbsStirlingTerm(K, n) / Math.LN10
      ? `Before optimal truncation: terms still decrease, $|t_{${K + 1}}| = ${texFromLog10(nextTerm, 1)} < |t_{${K}}| = ${texFromLog10(lnAbsStirlingTerm(K, n) / Math.LN10, 1)}$, and adding the next improves the approximation.`
      : `Before optimal truncation: adding term $t_{${K + 1}}$, of size $${texFromLog10(nextTerm, 1)}$, still improves the approximation.`
    : K === kOpt
      ? `Optimal truncation for $n = ${num(n, 2)}$: $K^* = ${kOpt}$, near $\\pi n \\approx ${num(Math.PI * n, 1)}$. Truncate just before the smallest term; the error is of order $e^{-2\\pi n}/(\\pi\\sqrt n) \\approx ${texFromLog10((-2 * Math.PI * n) / Math.LN10 - Math.log10(Math.PI * Math.sqrt(n)), 1)}$.`
      : `Beyond $K^* = ${kOpt}$, terms grow as $(2k)!/(2\\pi n)^{2k}$: each new term worsens the approximation and the full series diverges for every $n$.`;

  const twoCols = narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1fr) minmax(0, 1fr)';

  return (
    <Widget
      locale={locale}
      layout="bottom"
      onReset={() => {
        setRow(2);
        setK(1);
      }}
      hint={en ? "With $n = 1$, add terms one by one. Where does improvement stop? Repeat for $n = 3$ and $n = 10$." : "Con $n = 1$, añade términos uno a uno. ¿Dónde deja de mejorar? Repite con $n = 3$ y $n = 10$."}
      controls={
        <div style={{ gridColumn: '1 / -1', minWidth: 0 }}>
          <div style={{ display: 'grid', gridTemplateColumns: twoCols, gap: '0.5rem 1.5rem' }}>
            <div style={{ minWidth: 0 }}>
              <Slider label={en ? "Argument $n$ of $n! = \\Gamma(n+1)$" : "Argumento $n$ de $n! = \\Gamma(n+1)$"} value={row} min={0} max={ROWS - 1} step={1} onChange={(v) => setRow(Math.round(v))} format={(v) => num(N_OF(v), 2)} color={ROLE.u} />
            </div>
            <div style={{ minWidth: 0 }}>
              <Slider label={en ? "Correction terms $K$" : "Términos de corrección $K$"} value={K} min={0} max={STIRLING_KMAX} step={1} onChange={(v) => setK(Math.round(v))} format={(v) => String(Math.round(v))} color={ROLE.model} />
            </div>
          </div>
          <div style={{ overflowX: 'auto', overflowY: 'hidden', marginTop: '0.35rem' }}>
            <LiveTex tex={seriesTex(K, narrow)} />
          </div>
        </div>
      }
      readouts={
        <div style={{ width: '100%', minWidth: 0, display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
          <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'repeat(3, minmax(0, 1fr))', gap: '0.3rem 1.75rem' }}>
            <Readout label="$n! = \Gamma(n + 1)$" value={fmtBig(lnFact)} tex color={ROLE.u} />
            <Readout label={`Stirling $S_{${K}}(n)$`} value={fmtBig(lnS)} tex color={ROLE.model} />
            <Readout label={en ? "Error $|\\ln S_K - \\ln n!|$" : "Error $|\\ln S_K - \\ln n!|$"} value={texFromLog10(lErr, 2)} tex emphasis />
            <Readout label={`${en ? 'Omitted term' : 'Término omitido'} $|t_{${K + 1}}|$`} value={texFromLog10(nextTerm, 2)} tex color="var(--ink-3)" />
            <Readout label={en ? "Optimal $K^*$ for this $n$" : "Óptimo $K^*$ para este $n$"} value={String(kOpt)} color={ROLE.e2} />
            <Readout label={en ? "Smallest attainable error" : "Error mínimo alcanzable"} value={texFromLog10(errRow[kOpt], 1)} tex color={ROLE.e2} />
          </div>
          <Callout tone={status.tone}>
            <RichText text={en ? englishStatus : status.text} />
          </Callout>
        </div>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: twoCols, gap: narrow ? '1.1rem' : '1.25rem' }}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? `Error with fixed $n = ${num(n, 2)}$, more terms: $K \\to \\infty$` : `Error con $n = ${num(n, 2)}$ fijo, más términos: $K \\to \\infty$`} />
          </div>
          <LineChart
            height={narrow ? 220 : 260}
            series={[
              { name: en ? 'error after K terms' : 'error tras K términos', points: left.err, color: ROLE.model },
              { name: en ? 'first omitted term' : 'primer término omitido', points: left.env, color: 'var(--ink-3)', dashed: true },
            ]}
            x={{ label: en ? 'K (correction terms)' : 'K (términos de corrección)', domain: [0, Math.max(left.kEnd, K)] }}
            y={{ log: true, domain: [left.ymin, YMAX], format: powTick }}
            marker={K}
            endDots={false}
          />
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? `Error with fixed $K = ${K}$, increasing $n$: $n \\to \\infty$` : `Error con $K = ${K}$ fijo, $n$ creciente: $n \\to \\infty$`} />
          </div>
          <LineChart
            height={narrow ? 220 : 260}
            series={[
              { name: `${en ? 'error with' : 'error con'} K = ${K}`, points: right.cur, color: ROLE.model },
              { name: `${en ? 'slope' : 'pendiente'} n${supNum(String(-(2 * K + 1)))}`, points: right.guide, color: 'var(--ink-3)', dashed: true },
              { name: en ? 'error with optimal K' : 'error con K óptimo', points: right.best, color: ROLE.e2, dashed: true },
            ]}
            x={{ label: 'n', domain: [0.5, 10], log: true }}
            y={{ log: true, domain: [RIGHT_YMIN, YMAX], format: powTick }}
            marker={n}
            endDots={false}
          />
        </div>
      </div>
      <div style={{ marginTop: '0.45rem', fontFamily: 'var(--font-sans)', fontSize: '0.8rem', color: 'var(--ink-2)' }}>
        <RichText text={en ? `Relative error of $n!$ with $K = ${K}$: $${texSci(relErr)}$. Errors were calculated to 90 digits: in float64 they could not go below $10^{-16}$.` : `Error relativo de $n!$ con $K = ${K}$: $${texSci(relErr)}$. Los errores se calcularon con 90 cifras: en float64 no bajarían de $10^{-16}$.`} />
      </div>
    </Widget>
  );
}
