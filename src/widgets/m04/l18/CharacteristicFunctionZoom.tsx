import { useMemo, useState } from 'react';
import { Widget, Select, Slider, Toggle, Readout, Legend, RichText } from '@/widgets/kit';
import {
  Frame,
  SvgText,
  useNarrow,
  useWidth,
  num,
  panelTitle,
  twoCols,
  scaleOf,
  linePath,
  linearTicks,
  CF_LAWS,
  cfSum,
  type CfKey,
  type Tick,
} from './lib';

/*
  Interactivo 2 de m04-l18: la parábola que gana.
  Pregunta: ¿por qué φ(t/√n)ⁿ tiende a e^{-t²/2}, y dónde se decide?
  Izquierda: Re y Im de φ(t/√n)ⁿ para la ley estandarizada elegida, frente a e^{-t²/2} y frente a φ(t) (n = 1).
  Derecha: el error |φₙ(t) − e^{-t²/2}| en doble escala logarítmica, con la pendiente 3 (ley asimétrica) o 4 (simétrica)
  que predice el desarrollo de los cumulantes. El zoom cerca de t = 0 muestra la región donde el término cuadrático domina.
*/

const OPTIONS: { value: CfKey; label: string }[] = [
  { value: 'exp', label: 'Exponencial (asimétrica)' },
  { value: 'unif', label: 'Uniforme' },
  { value: 'laplace', label: 'Laplace' },
  { value: 'bern', label: 'Bernoulli(0.05)' },
  { value: 't3', label: 't de Student (3 g. l.)' },
  { value: 'cauchy', label: 'Cauchy (sin varianza)' },
];

/** curtosis en exceso de la ley estandarizada (null si no es finita) */
const KURT: Record<CfKey, number | null> = { unif: -1.2, exp: 6, bern: (1 - 6 * 0.05 * 0.95) / (0.05 * 0.95), laplace: 3, t3: null, cauchy: null };

const gauss = (t: number) => Math.exp(-t * t / 2);
const LOGT_TICKS: Tick[] = [-1, 0, 1].map((v) => ({ v, label: v === -1 ? '0.1' : v === 0 ? '1' : '10' }));
const ERR_TICKS: Tick[] = [-8, -6, -4, -2, 0].map((v) => ({ v, label: v === 0 ? '1' : `10${'⁻'}${'⁰¹²³⁴⁵⁶⁷⁸⁹'[-v]}` }));

export default function CharacteristicFunctionZoom({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const tr = (es: string, en: string) => locale === 'en' ? en : es;
  const globalsEn: Record<string, string> = {"Exponencial (asimétrica)":"Exponential (skewed)","Uniforme":"Uniform","t de Student (3 g. l.)":"Student's t (3 d.f.)","Cauchy (sin varianza)":"Cauchy (no variance)"};
  const narrow = useNarrow();
  const [key, setKey] = useState<CfKey>('exp');
  const [ln, setLn] = useState(1.2); // log10 n
  const [lz, setLz] = useState(0.6); // log10 tmax
  const [showIm, setShowIm] = useState(true);
  const [showOne, setShowOne] = useState(true);
  const [refA, wA] = useWidth<HTMLDivElement>(430, 240);
  const [refB, wB] = useWidth<HTMLDivElement>(320, 220);

  const law = CF_LAWS[key];
  const n = Math.max(1, Math.round(10 ** ln));
  const tmax = 10 ** lz;
  const gamma = law.skew ?? 0;
  const kurt = KURT[key];
  const hasTheory = key !== 'cauchy';
  // t3: φ(s) = 1 − s²/2 + |s|³/3 + O(s⁴), un término cúbico real (no viene de la asimetría, sino de E|X|³ = ∞)
  const order = key === 't3' || Math.abs(gamma) > 0.05 ? 3 : 4;
  const c3 = key === 't3' ? 1 / 3 : Math.abs(gamma) / 6;

  /* ---------- panel A ---------- */
  const M = 400;
  const ts = useMemo(() => Array.from({ length: M + 1 }, (_, i) => (tmax * i) / M), [tmax]);
  const cur = useMemo(() => ts.map((t) => cfSum(law, n, t)), [ts, law, n]);
  const one = useMemo(() => ts.map((t) => cfSum(law, 1, t)), [ts, law]);
  const re = cur.map((c) => c[0]);
  const im = cur.map((c) => c[1]);
  const re1 = one.map((c) => c[0]);
  const tgt = ts.map(gauss);

  const hA = narrow ? 270 : 320;
  const mA = { l: 44, r: 10, t: 22, b: 36 };
  const sxA = scaleOf(0, tmax, mA.l, wA - mA.r);
  const syA = scaleOf(-1.05, 1.05, hA - mA.b, mA.t);

  /* ---------- umbral: mayor t con error < 0.01 ---------- */
  const tStar = useMemo(() => {
    let last = 0;
    for (let t = 0.01; t <= 60; t *= 1.02) {
      const c = cfSum(law, n, t);
      const e = Math.hypot(c[0] - gauss(t), c[1]);
      if (e > 0.01) return t;
      last = t;
    }
    return last;
  }, [law, n]);

  /* ---------- panel B: error en log-log ---------- */
  const hB = narrow ? 250 : 320;
  const mB = { l: 52, r: 10, t: 22, b: 36 };
  const sxB = scaleOf(-1.5, 1.2, mB.l, wB - mB.r);
  const syB = scaleOf(-8, 0.4, hB - mB.b, mB.t);
  const K = 160;
  const lt = useMemo(() => Array.from({ length: K + 1 }, (_, i) => -1.5 + (2.7 * i) / K), []);
  const errN = useMemo(
    () =>
      lt.map((x) => {
        const t = 10 ** x;
        const c = cfSum(law, n, t);
        return Math.log10(Math.max(Math.hypot(c[0] - gauss(t), c[1]), 1e-12));
      }),
    [lt, law, n],
  );
  const err1 = useMemo(
    () =>
      lt.map((x) => {
        const t = 10 ** x;
        const c = cfSum(law, 1, t);
        return Math.log10(Math.max(Math.hypot(c[0] - gauss(t), c[1]), 1e-12));
      }),
    [lt, law],
  );
  const theory = useMemo(() => {
    if (!hasTheory) return null;
    return lt.map((x) => {
      const t = 10 ** x;
      const v = order === 3 ? (c3 * t ** 3) / Math.sqrt(n) : (Math.abs(kurt ?? 0) * t ** 4) / (24 * n);
      return Math.log10(Math.max(gauss(t) * v, 1e-12));
    });
  }, [lt, hasTheory, order, c3, kurt, n]);

  const predAt1 = hasTheory ? gauss(1) * (order === 3 ? c3 / Math.sqrt(n) : Math.abs(kurt ?? 0) / (24 * n)) : null;
  const c1 = cfSum(law, n, 1);
  const meas1 = Math.hypot(c1[0] - gauss(1), c1[1]);

  const reset = () => {
    setKey('exp');
    setLn(1.2);
    setLz(0.6);
    setShowIm(true);
    setShowOne(true);
  };

  return (
    <Widget
      locale={locale}
      layout="bottom"
      onReset={reset}
      hint={tr("Sube $n$ y reduce el rango de $t$. Cerca de $t = 0$ ya la observación suelta (gris) copia a la parábola; lejos de $0$ hace falta $n$ grande. Prueba Cauchy y Bernoulli.", "Increase $n$ and narrow the range of $t$. Near $t = 0$ even one observation (gray) follows the parabola; farther from $0$, large $n$ is needed. Try Cauchy and Bernoulli.")}
      controls={
        <>
          <Select label={tr("Ley de $X_i$ (estandarizada)", "Law of $X_i$ (standardized)")} value={key} options={OPTIONS.map((option) => ({ ...option, label: tr(option.label, globalsEn[option.label] ?? option.label) }))} onChange={(v) => setKey(v)} />
          <Slider label="$n$" value={ln} min={0} max={4} step={0.02} onChange={setLn} format={() => String(n)} />
          <Slider label={tr("Zoom: rango de $t$", "Zoom: range of $t$")} value={lz} min={-1} max={1} step={0.02} onChange={setLz} format={() => `[0, ${num(tmax, tmax < 1 ? 2 : 1)}]`} />
          <Toggle label={tr("Parte imaginaria", "Imaginary part")} checked={showIm} onChange={setShowIm} />
          <Toggle label={tr("$\\varphi(t)$ con $n = 1$", "$\\varphi(t)$ with $n = 1$")} checked={showOne} onChange={setShowOne} />
        </>
      }
      readouts={
        <>
          <Readout label="$n$" value={String(n)} />
          <Readout label={tr("Asimetría $\\gamma$", "Skewness $\\gamma$")} value={law.skew === null ? tr("no existe", "undefined") : num(gamma, 2)} />
          <Readout label={tr("Curtosis en exceso", "Excess kurtosis")} value={kurt === null ? tr("no existe", "undefined") : num(kurt, 2)} />
          <Readout label={tr("Mayor $t$ con $|\\varphi_n(t) - e^{-t^2/2}| < 0.01$", "Largest $t$ with $|\\varphi_n(t) - e^{-t^2/2}| < 0.01$")} value={tStar >= 59 ? '> 60' : num(tStar, 2)} emphasis />
          <Readout label={tr("Error en $t = 1$ (medido)", "Error at $t = 1$ (measured)")} value={num(meas1, 5)} />
          <Readout label={key === 't3' ? tr("Predicción $e^{-1/2}/(3\\sqrt{n})$", "Prediction $e^{-1/2}/(3\\sqrt{n})$") : order === 3 ? tr("Predicción $e^{-1/2}|\\gamma|/(6\\sqrt{n})$", "Prediction $e^{-1/2}|\\gamma|/(6\\sqrt{n})$") : tr("Predicción $e^{-1/2}|\\kappa_4|/(24n)$", "Prediction $e^{-1/2}|\\kappa_4|/(24n)$")} value={predAt1 === null ? '-' : num(predAt1, 5)} />
        </>
      }
    >
      <div style={twoCols(narrow)}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={(locale === 'en' ? `$\\varphi_n(t) = \\varphi(t/\\sqrt{n})^n$ (with $n = ${n}$) versus $e^{-t^2/2}$` : `$\\varphi_n(t) = \\varphi(t/\\sqrt{n})^n$ (con $n = ${n}$) frente a $e^{-t^2/2}$`)} />
          </div>
          <div ref={refA} style={{ minWidth: 0 }}>
            <Frame width={wA} height={hA} m={mA} sx={sxA} sy={syA} xTicks={linearTicks(0, tmax, 5)} yTicks={linearTicks(-1, 1, 4)} xLabel="t" ariaLabel={(locale === 'en' ? `Characteristic function of the standardized sum of ${n} variables` : `Función característica de la suma estandarizada de ${n} variables`)}>
              <line x1={sxA(0)} x2={sxA(tmax)} y1={syA(0)} y2={syA(0)} stroke="var(--ink-3)" strokeWidth={1} />
              {showOne && n > 1 && <path d={linePath(ts, re1, sxA, syA)} fill="none" stroke="var(--ink-3)" strokeWidth={1.5} strokeOpacity={0.9} />}
              {tStar < tmax && <line x1={sxA(tStar)} x2={sxA(tStar)} y1={mA.t} y2={hA - mA.b} stroke="var(--viz-3)" strokeWidth={1.4} strokeDasharray="3 3" />}
              <path d={linePath(ts, tgt, sxA, syA)} fill="none" stroke="var(--ink)" strokeWidth={2.4} strokeDasharray="7 4" />
              {showIm && <path d={linePath(ts, im, sxA, syA)} fill="none" stroke="var(--viz-7)" strokeWidth={1.9} />}
              <path d={linePath(ts, re, sxA, syA)} fill="none" stroke="var(--viz-1)" strokeWidth={2.4} strokeLinejoin="round" />
              {tStar < tmax && (
                <SvgText x={sxA(tStar) + 4} y={mA.t + 14} color="var(--viz-3)">
                  error 0.01
                </SvgText>
              )}
            </Frame>
          </div>
          <div style={{ marginTop: '0.3rem' }}>
            <Legend
              items={[
                { label: '$\\operatorname{Re}\\varphi_n(t)$', color: 'var(--viz-1)', kind: 'line' },
                ...(showIm ? [{ label: '$\\operatorname{Im}\\varphi_n(t)$', color: 'var(--viz-7)', kind: 'line' as const }] : []),
                { label: '$e^{-t^2/2}$', color: 'var(--ink)', kind: 'dash' },
                ...(showOne && n > 1 ? [{ label: tr("$\\varphi(t)$, una observación", "$\\varphi(t)$, one observation"), color: 'var(--ink-3)', kind: 'line' as const }] : []),
                ...(tStar < tmax ? [{ label: tr("último $t$ con error < 0.01", "last $t$ with error < 0.01"), color: 'var(--viz-3)', kind: 'dash' as const }] : []),
              ]}
            />
          </div>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={tr("Error $|\\varphi_n(t) - e^{-t^2/2}|$ en doble escala logarítmica", "Error $|\\varphi_n(t) - e^{-t^2/2}|$ on a log-log scale")} />
          </div>
          <div ref={refB} style={{ minWidth: 0 }}>
            <Frame width={wB} height={hB} m={mB} sx={sxB} sy={syB} xTicks={LOGT_TICKS} yTicks={ERR_TICKS} xLabel={tr("t (escala logarítmica)", "t (logarithmic scale)")} ariaLabel={tr("Error de la función característica en escala logarítmica", "Characteristic-function error on a logarithmic scale")}>
              {n > 1 && <path d={linePath(lt, err1, sxB, syB)} fill="none" stroke="var(--ink-3)" strokeWidth={1.5} />}
              {theory && <path d={linePath(lt, theory, sxB, syB)} fill="none" stroke="var(--viz-2)" strokeWidth={1.8} strokeDasharray="5 4" />}
              <path d={linePath(lt, errN, sxB, syB)} fill="none" stroke="var(--viz-1)" strokeWidth={2.4} strokeLinejoin="round" />
              {hasTheory && (
                <SvgText x={mB.l + 8} y={mB.t + 14} color="var(--viz-2)">
                  {key === 't3' ? tr("pendiente 3: término |t|³/3", "slope 3: |t|³/3 term") : (locale === 'en' ? `slope ${order} near t = 0` : `pendiente ${order} cerca de t = 0`)}
                </SvgText>
              )}
              {!hasTheory && (
                <SvgText x={mB.l + 8} y={mB.t + 14} color="var(--ink-2)">
                  {tr(" no hay límite: el error no baja ", " no limit: error does not decrease ")}</SvgText>
              )}
            </Frame>
          </div>
          <div style={{ marginTop: '0.3rem' }}>
            <Legend
              items={[
                { label: (locale === 'en' ? `error with $n = ${n}$` : `error con $n = ${n}$`), color: 'var(--viz-1)', kind: 'line' },
                ...(n > 1 ? [{ label: tr("error con $n = 1$", "error with $n = 1$"), color: 'var(--ink-3)', kind: 'line' as const }] : []),
                ...(theory ? [{ label: tr("primer término del desarrollo", "first term of the expansion"), color: 'var(--viz-2)', kind: 'dash' as const }] : []),
              ]}
            />
          </div>
        </div>
      </div>
    </Widget>
  );
}
