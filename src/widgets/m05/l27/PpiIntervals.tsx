import { useMemo, useState, type ReactNode } from 'react';
import { Widget, Slider, Toggle, Readout, Button, Callout, RichText, Legend } from '@/widgets/kit';
import { Frame, SvgText, useNarrow, useWidth, panelTitle, scaleOf, linePath, logTicks, f2, pctf, PhiInv, simulatePpi, ppiTheoryWidth, PPI_METHODS, type PpiMethod } from './lib';

/*
  Interactivo 4 de m05-l27: pocos datos etiquetados, muchas predicciones.
  Pregunta: ¿cuándo y cuánto estrecha PPI el intervalo de una media, y por qué no pierde validez aunque el predictor
  esté sesgado?
  Modelo (lib.ppiReplicate): Var Y = 1, el predictor explica una fracción R² de la varianza y tiene sesgo b;
  n ejemplos etiquetados y N sin etiquetar. Intervalos: clásico (solo etiquetas), ingenuo (solo predicciones), PPI
  (λ = 1) y PPI++ (λ estimado). Con «fuga», el predictor se ajustó sobre los propios etiquetados.
  Paneles: 30 intervalos de cada método (la línea vertical es θ) y la anchura teórica frente a n en escala log-log.
*/

const R = 1000;
const ROWS = 30;
export const PPI_COLOR: Record<PpiMethod, string> = {
  classic: 'var(--viz-1)',
  naive: 'var(--viz-2)',
  ppi: 'var(--viz-7)',
  ppipp: 'var(--viz-5)',
};
const NAME: Record<PpiMethod, string> = {
  classic: 'Clásico (solo etiquetas)',
  naive: 'Ingenuo (solo predicciones)',
  ppi: 'PPI',
  ppipp: 'PPI++ (λ ajustado)',
};
const MISS = 'var(--viz-8)';

export default function PpiIntervals({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const name: Record<PpiMethod, string> = en ? { classic: 'Classic (labels only)', naive: 'Naive (predictions only)', ppi: 'PPI', ppipp: 'PPI++ (fitted λ)' } : NAME;
  const narrow = useNarrow();
  const [ln, setLn] = useState(2); // log10 n
  const [lN, setLN] = useState(4); // log10 N
  const [q, setQ] = useState(0.8);
  const [bias, setBias] = useState(0.2);
  const [leak, setLeak] = useState(false);
  const [pp, setPp] = useState(false);
  const [seed, setSeed] = useState(3);
  const [ref, W] = useWidth<HTMLDivElement>(680, 280);
  const [refC, wC] = useWidth<HTMLDivElement>(320, 260);

  const n = Math.round(10 ** ln);
  const Nu = Math.round(10 ** lN);
  const sim = useMemo(() => simulatePpi(seed * 31337 + 1, { n, N: Nu, q, bias, leak }, R), [seed, n, Nu, q, bias, leak]);
  const theo = ppiTheoryWidth(n, Nu, q);
  const methods: PpiMethod[] = pp ? PPI_METHODS : ['classic', 'naive', 'ppi'];
  const z = PhiInv(0.975);
  const nEff = 1 / (q / Nu + (1 - q) / n);

  const cols = narrow ? 2 : methods.length;
  const gap = 10;
  const pw = Math.floor((W - gap * (cols - 1)) / cols);
  const D = Math.max(0.15, (1.6 * z) / Math.sqrt(n), Math.abs(bias) * 1.5 + 0.05);
  const mF = { l: 6, r: 6, t: 4, b: 24 };

  const reset = () => {
    setLn(2);
    setLN(4);
    setQ(0.8);
    setBias(0.2);
    setLeak(false);
    setPp(false);
    setSeed(3);
  };

  const panels: ReactNode[] = methods.map((k) => {
    const sx = scaleOf(-D, D, mF.l, pw - mF.r);
    const rows = sim.reps.slice(0, ROWS);
    const misses = rows.filter((r) => Math.abs(r.est[k]) > z * r.se[k]).length;
    const tk = Number((D * 0.6).toPrecision(1));
    return (
      <div key={k} style={{ minWidth: 0 }}>
        <div style={{ ...panelTitle, color: PPI_COLOR[k], marginBottom: 0 }}>{name[k]}</div>
        <div style={{ ...panelTitle, fontWeight: 400, marginTop: 0 }}>{en ? `${misses} of ${ROWS} miss` : `${misses} de ${ROWS} fallan`}</div>
        <Frame
          width={pw}
          height={ROWS * 8 + 12 + mF.t + mF.b}
          m={mF}
          sx={sx}
          sy={(v) => v}
          xTicks={[-tk, 0, tk].map((v) => ({ v, label: v === 0 ? 'θ' : f2(v, String(tk).length > 3 ? 2 : 1) }))}
          yTicks={[]}
          yAxis={false}
          ariaLabel={en ? `${name[k]} intervals over ${ROWS} repetitions` : `Intervalos del método ${name[k]} en ${ROWS} repeticiones`}
        >
          <line x1={sx(0)} x2={sx(0)} y1={mF.t} y2={mF.t + ROWS * 8 + 12} stroke="var(--ink-2)" strokeWidth={1.4} />
          {rows.map((r, i) => {
            const lo = r.est[k] - z * r.se[k];
            const hi = r.est[k] + z * r.se[k];
            const ok = lo <= 0 && 0 <= hi;
            const c = ok ? PPI_COLOR[k] : MISS;
            const y = mF.t + 6 + i * 8;
            const a = Math.max(-D, lo);
            const b = Math.min(D, hi);
            return (
              <g key={i}>
                {b > a && <line x1={sx(a)} x2={sx(b)} y1={y} y2={y} stroke={c} strokeWidth={ok ? 2.2 : 2.8} opacity={ok ? 0.8 : 1} />}
                {Math.abs(r.est[k]) < D && <circle cx={sx(r.est[k])} cy={y} r={1.9} fill="var(--viz-surface)" stroke={c} strokeWidth={1.2} />}
              </g>
            );
          })}
        </Frame>
      </div>
    );
  });

  /* anchura frente a n (teórica, sin fuga) */
  const hC = narrow ? 220 : 250;
  const mC = { l: 44, r: 12, t: 12, b: 38 };
  const ns = useMemo(() => Array.from({ length: 80 }, (_, i) => 10 ** (1.3 + (2 * i) / 79)), []);
  const curves = useMemo(() => {
    const out: Record<PpiMethod, number[]> = { classic: [], naive: [], ppi: [], ppipp: [] };
    for (const nn of ns) {
      const t = ppiTheoryWidth(nn, Nu, q);
      for (const k of PPI_METHODS) out[k].push(Math.log10(t[k]));
    }
    return out;
  }, [ns, Nu, q]);
  const yLo = Math.log10(Math.max(1e-3, Math.min(0.01, theo.naive * 0.8)));
  const yHi = Math.log10(1.2);
  const sxC = scaleOf(1.3, 3.3, mC.l, wC - mC.r);
  const syC = scaleOf(yLo, yHi, hC - mC.b, mC.t);
  const xT = logTicks(20, 2000).map((t) => ({ ...t, v: Math.log10(t.v) }));
  const yT = logTicks(10 ** yLo, 10 ** yHi).map((t) => ({ ...t, v: Math.log10(t.v), label: t.minor ? undefined : t.label }));

  const cov = sim.coverage;
  const msgEn = leak
    ? `With leakage, the predictor already “knows” the labeled data: the rectifier barely sees its bias or error, and PPI covers only ${pctf(cov.ppi, 0)}. Fit the predictor on data separate from the correction data.`
    : Math.abs(bias) > 0.02 && cov.naive < 0.9
      ? `The naive interval is very narrow and centered at θ + b: its coverage is ${pctf(cov.naive, 0)}. PPI corrects bias with the rectifier and covers ${pctf(cov.ppi, 0)}, with width ${f2(sim.meanWidth.ppi / sim.meanWidth.classic, 2)} times the classic interval.`
      : `PPI is equivalent to about ${Math.round(nEff)} labeled examples instead of ${n}: its width is ${f2(sim.meanWidth.ppi / sim.meanWidth.classic, 2)} times the classic interval.`;
  const msg = leak
    ? `Con fuga, el predictor ya «se sabe» los datos etiquetados: el rectificador apenas ve su sesgo ni su error, y PPI cubre solo el ${pctf(cov.ppi, 0)}. Hay que ajustar el predictor con datos distintos de los que lo corrigen.`
    : Math.abs(bias) > 0.02 && cov.naive < 0.9
      ? `El intervalo ingenuo es estrechísimo y está centrado en θ + b: cubre el ${pctf(cov.naive, 0)}. PPI corrige el sesgo con el rectificador y cubre el ${pctf(cov.ppi, 0)}, con una anchura ${f2(sim.meanWidth.ppi / sim.meanWidth.classic, 2)} veces la del clásico.`
      : `PPI equivale a tener unos ${Math.round(nEff)} ejemplos etiquetados en lugar de ${n}: su anchura es ${f2(sim.meanWidth.ppi / sim.meanWidth.classic, 2)} veces la del clásico.`;

  return (
    <Widget
      locale={locale}
      layout="bottom"
      onReset={reset}
      hint={en ? 'Each row is an independent experiment; the vertical line is the true mean θ. Increase predictor bias, reduce its quality, change $n$ and $N$, and enable leakage.' : 'Cada fila es un experimento independiente; la línea vertical es la media verdadera θ. Sube el sesgo del predictor, baja su calidad, cambia $n$ y $N$, y activa la fuga.'}
      controls={
        <>
          <Slider label={en ? "Labeled $n$" : "Etiquetados $n$"} value={ln} min={1.3} max={3.3} step={0.01} onChange={setLn} format={() => String(n)} />
          <Slider label={en ? "Unlabeled $N$" : "Sin etiquetar $N$"} value={lN} min={2.7} max={5} step={0.01} onChange={setLN} format={() => Nu.toLocaleString(en ? 'en-US' : 'es-ES')} />
          <Slider label={en ? "Predictor quality $R^2$" : "Calidad del predictor $R^2$"} value={q} min={0} max={0.95} step={0.01} onChange={setQ} format={(v) => f2(v, 2)} />
          <Slider label={en ? "Predictor bias $b$ (in $Y$ standard deviations)" : "Sesgo del predictor $b$ (en d. t. de $Y$)"} value={bias} min={-0.5} max={0.5} step={0.01} onChange={setBias} format={(v) => f2(v, 2)} />
          <Toggle label={en ? "Leakage: predictor fitted on labeled data" : "Fuga: predictor ajustado con los etiquetados"} checked={leak} onChange={setLeak} color={MISS} />
          <Toggle label={en ? "Show PPI++" : "Mostrar PPI++"} checked={pp} onChange={setPp} color={PPI_COLOR.ppipp} />
          <div>
            <Button onClick={() => setSeed((s) => s + 1)}>{en ? `Another ${R} experiments` : `Otros ${R} experimentos`}</Button>
          </div>
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Coverage: classic | naive" : "Cobertura clásico | ingenuo"} value={`${pctf(cov.classic, 1)} | ${pctf(cov.naive, 1)}`} />
          <Readout label={pp ? (en ? 'Coverage PPI | PPI++' : 'Cobertura PPI | PPI++') : (en ? 'PPI coverage' : 'Cobertura PPI')} value={pp ? `${pctf(cov.ppi, 1)} | ${pctf(cov.ppipp, 1)}` : pctf(cov.ppi, 1)} emphasis color={PPI_COLOR.ppi} />
          <Readout label={en ? "Mean width: classic | PPI" : "Anchura media clásico | PPI"} value={`${f2(sim.meanWidth.classic, 3)} | ${f2(sim.meanWidth.ppi, 3)}`} />
          <Readout label={en ? '$n$ effective for PPI $= 1/\\Var(\\hat\\theta^{\\mathrm{PP}})$' : '$n$ efectivo de PPI $= 1/\\Var(\\hat\\theta^{\\mathrm{PP}})$'} value={leak ? (en ? 'invalid' : 'no válido') : String(Math.round(nEff))} />
          <Callout tone={leak || cov.ppi < 0.93 ? 'warn' : 'good'}>
            <RichText text={en ? msgEn : msg} />
          </Callout>
        </>
      }
    >
      <div ref={ref} style={{ minWidth: 0 }}>
        <div style={{ display: 'grid', gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`, gap: `0.4rem ${gap}px` }}>{panels}</div>
        <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1.2fr) minmax(0, 1fr)', gap: '0.6rem 1.1rem', marginTop: '0.6rem', alignItems: 'start' }}>
          <div style={{ minWidth: 0 }}>
            <div style={panelTitle}>
              <RichText text={en ? `Theoretical interval width versus $n$, with $N = ${Nu.toLocaleString('en-US')}$ and $R^2 = ${f2(q, 2)}$` : `Anchura teórica del intervalo frente a $n$, con $N = ${Nu.toLocaleString('es-ES')}$ y $R^2 = ${f2(q, 2)}$`} />
            </div>
            <div ref={refC} style={{ minWidth: 0 }}>
              <Frame width={wC} height={hC} m={mC} sx={sxC} sy={syC} xTicks={xT} yTicks={yT} xLabel={en ? 'labeled n (log scale)' : 'etiquetados n (escala log)'} ariaLabel={en ? 'Theoretical width of classic, naive, PPI and PPI++ intervals versus labeled count' : 'Anchura teórica de los intervalos clásico, ingenuo, PPI y PPI++ frente al número de etiquetados'}>
                {methods.map((k) => (
                  <path key={k} d={linePath(ns.map(Math.log10), curves[k], sxC, syC)} fill="none" stroke={PPI_COLOR[k]} strokeWidth={k === 'ppi' ? 2.8 : 2} strokeDasharray={k === 'naive' ? '5 3' : undefined} />
                ))}
                <line x1={sxC(ln)} x2={sxC(ln)} y1={mC.t} y2={hC - mC.b} stroke="var(--ink-2)" strokeWidth={1} strokeDasharray="3 3" />
                <SvgText x={sxC(ln) + 4} y={mC.t + 12} color="var(--ink-2)" size={10.5}>{`n = ${n}`}</SvgText>
              </Frame>
            </div>
          </div>
          <div style={{ minWidth: 0, paddingTop: narrow ? 0 : '1.4rem' }}>
            <Legend items={methods.map((k) => ({ label: name[k], color: PPI_COLOR[k], kind: k === 'naive' ? ('dash' as const) : ('line' as const) }))} />
            <div style={{ ...panelTitle, fontWeight: 400, marginTop: '0.5rem' }}>
              <RichText
                text={en ? `Variances: classic $1/n$; naive $R^2/N$ (but centered at $\\theta + b$); PPI $R^2/N + (1 - R^2)/n$. With $N \\gg n$, PPI behaves like a classic interval with $n/(1 - R^2)$ labels. The chart excludes leakage: under leakage these formulas no longer hold.` : `Varianzas: clásico $1/n$; ingenuo $R^2/N$ (pero centrado en $\\theta + b$); PPI $R^2/N + (1 - R^2)/n$. Con $N \\gg n$, PPI se comporta como un clásico con $n/(1 - R^2)$ etiquetas. La gráfica no incluye la fuga: con ella las fórmulas dejan de valer.`}
              />
            </div>
          </div>
        </div>
      </div>
    </Widget>
  );
}
