import { useMemo, useState, type ReactElement } from 'react';
import { Widget, Slider, Segmented, ControlGroup, Readout, Callout, RichText, Legend, useWidth, r2, num } from '@/widgets/kit';
import { sketchEstimates, streamFromCounts, zipfCounts, type FreqMode } from './lib';

/*
  Interactivo 3 de m08-l24: count-min con una distribución de Zipf.
  Pregunta: ¿para qué elementos es útil un error aditivo εn?
  Un stream de N = 50 000 apariciones de U = 1000 elementos con frecuencias de Zipf pasa por un sketch de anchura w y
  profundidad d. Dispersión log-log de frecuencia estimada frente a real: los pesados quedan pegados a la diagonal y los
  raros se hunden bajo un suelo de ruido del orden de N/w. Se compara count-min, su variante conservadora y Count Sketch.
*/

const U = 1000;
const N = 50000;
const WS = [8, 16, 32, 64, 128, 256, 512, 1024];
const MODES: { value: FreqMode; label: string }[] = [
  { value: 'cm', label: 'Count-min' },
  { value: 'cu', label: 'Conservador' },
  { value: 'cs', label: 'Count Sketch' },
];
const TOP = 10;
/** etiquetas de los ejes logarítmicos: 1, 10, 100, 1000, 10 k, 100 k */
const tickLabel = (t: number) => (t < 10000 ? String(t) : `${t / 1000} k`);

export default function CountMinZipf({ locale = 'es' }: { locale?: 'es' | 'en' } = {}) {
  const en = locale === 'en';
  const [wi, setWi] = useState(4); // w = 128
  const [d, setD] = useState(4);
  const [s, setS] = useState(1.1);
  const [mode, setMode] = useState<FreqMode>('cm');
  const [ref, W] = useWidth<HTMLDivElement>(560, 260);
  const w = WS[wi];

  const f = useMemo(() => zipfCounts(U, s, N), [s]);
  const stream = useMemo(() => streamFromCounts(f, 31), [f]);
  const est = useMemo(() => sketchEstimates(f, stream, w, d, mode, 7), [f, stream, w, d, mode]);

  const l2 = Math.sqrt(f.reduce((a, v) => a + v * v, 0));
  const eps = mode === 'cs' ? Math.sqrt(3 / w) : Math.E / w;
  const bound = mode === 'cs' ? eps * l2 : eps * N;
  const present = f.map((v, i) => i).filter((i) => f[i] > 0);
  const errs = present.map((i) => est[i] - f[i]);
  const over = errs.filter((e) => Math.abs(e) > bound).length / present.length;
  const top = present.slice(0, TOP);
  const relTop = top.reduce((a, i) => a + Math.abs(est[i] - f[i]) / f[i], 0) / top.length;
  const tail = present.filter((i) => f[i] <= 5);
  const relTail = tail.length ? tail.reduce((a, i) => a + Math.abs(est[i] - f[i]) / f[i], 0) / tail.length : 0;
  const exact = present.filter((i) => est[i] === f[i]).length / present.length;
  const maxErr = Math.max(...errs.map(Math.abs));

  /* ------------------------------ dispersión log-log ------------------------------ */
  const H = W < 420 ? 300 : 360;
  const ml = 50;
  const mr = 12;
  const mt = 10;
  const mb = 40;
  const fmax = f[0];
  const xmax = 10 ** Math.ceil(Math.log10(fmax * 1.05));
  const ymax = Math.max(xmax, 10 ** Math.ceil(Math.log10(Math.max(...est) * 1.05)));
  const yFloor = 0.5;
  const sx = (v: number) => r2(ml + ((W - ml - mr) * Math.log10(Math.max(v, 1))) / Math.log10(xmax));
  const ly0 = Math.log10(yFloor);
  const sy = (v: number) => r2(H - mb - ((H - mb - mt) * (Math.log10(Math.max(v, yFloor)) - ly0)) / (Math.log10(ymax) - ly0));
  const ticksX = Array.from({ length: Math.log10(xmax) + 1 }, (_, i) => 10 ** i);
  const ticksY = Array.from({ length: Math.log10(ymax) + 1 }, (_, i) => 10 ** i);

  const pts: ReactElement[] = [];
  for (let i = present.length - 1; i >= 0; i--) {
    const x = present[i];
    const e = est[x];
    const isTop = x < TOP;
    const bad = Math.abs(e - f[x]) > bound;
    const below = e < yFloor;
    pts.push(
      <circle
        key={x}
        cx={sx(f[x])}
        cy={sy(e)}
        r={isTop ? 4.5 : 2.6}
        fill={below ? 'none' : isTop ? 'var(--viz-2)' : bad ? 'var(--viz-8)' : 'var(--viz-1)'}
        fillOpacity={isTop ? 0.95 : 0.5}
        stroke={below ? 'var(--viz-8)' : isTop ? 'var(--viz-surface)' : 'none'}
        strokeWidth={below ? 1.2 : 1.2}
      />,
    );
  }
  // curvas: y = x, y = x + cota (y, en Count Sketch, y = x − cota cuando es positiva)
  const xsLine = Array.from({ length: 60 }, (_, i) => 10 ** ((Math.log10(xmax) * i) / 59));
  const path = (g: (x: number) => number) =>
    xsLine
      .filter((x) => g(x) >= yFloor && g(x) <= ymax)
      .map((x, i) => `${i ? 'L' : 'M'}${sx(x)},${sy(g(x))}`)
      .join(' ');

  const message =
    mode === 'cs'
      ? `Cada fila de Count Sketch es insesgada; la mediana no tiene por qué serlo: los raros se reparten por encima y por debajo de la diagonal (los huecos rojos son estimaciones $\\le 0$). Su error se mide con $\\|f\\|_2 \\approx ${Math.round(l2)}$ en lugar de $\\|f\\|_1 = N = 50\\,000$: la ventaja es mayor cuanto más repartida está la distribución. Con $s$ grande, la mediana nota las colisiones con los pesados que el mínimo del count-min esquiva, y los raros salen peor.`
      : relTail > 1
        ? `Los pesados (naranja) tienen un error relativo medio del ${num(100 * relTop, 1)} %, pero los elementos con $f \\le 5$ se estiman con un error relativo medio del ${num(100 * relTail, 0)} %: el ruido de una celda, del orden de $N/w$, no depende de lo raro que sea el elemento.`
        : `Con esta anchura el ruido por celda ya es pequeño incluso para los raros. Reduce $w$ para ver aparecer el suelo de ruido.`;
  const messageEn = mode === 'cs'
    ? `Each Count Sketch row is unbiased; the median need not be: rare items spread above and below the diagonal (open red marks are estimates $\\le 0$). Its error uses $\\|f\\|_2 \\approx ${Math.round(l2)}$ rather than $\\|f\\|_1 = N = 50\\,000$: the more spread out the distribution, the greater the advantage. With large $s$, the median feels collisions with heavy items that the count-min minimum avoids, and rare items fare worse.`
    : relTail > 1 ? `Heavy items (orange) have mean relative error ${num(100 * relTop, 1)}%, but items with $f \\le 5$ have mean relative error ${num(100 * relTail, 0)}%: cell noise, of order $N/w$, does not depend on how rare the item is.`
      : 'At this width, noise per cell is already small even for rare items. Reduce $w$ to reveal the noise floor.';

  return (
    <Widget
      locale={locale}
      layout="bottom"
      hint={en ? 'Change width and depth and watch the noise floor for rare items. Compare the three sketches with the same memory.' : 'Cambia la anchura y la profundidad y mira el suelo de ruido de los raros. Compara los tres sketches con la misma memoria.'}
      onReset={() => {
        setWi(4);
        setD(4);
        setS(1.1);
        setMode('cm');
      }}
      controls={
        <>
          <ControlGroup title="Sketch">
            <Segmented label={en ? 'Variant' : 'Variante'} value={mode} onChange={setMode} options={MODES.map((x) => ({ ...x, label: en && x.value === 'cu' ? 'Conservative' : x.label }))} />
            <Slider label={en ? 'Width $w$' : 'Anchura $w$'} value={wi} min={0} max={WS.length - 1} step={1} onChange={(v) => setWi(v)} format={(v) => String(WS[v])} />
            <Slider label={en ? 'Depth $d$' : 'Profundidad $d$'} value={d} min={1} max={8} step={1} onChange={setD} format={(v) => String(v)} />
          </ControlGroup>
          <ControlGroup title={en ? 'Data' : 'Datos'}>
            <Slider label={en ? 'Zipf exponent $s$' : 'Exponente de Zipf $s$'} value={s} min={0.6} max={1.6} step={0.05} onChange={setS} format={(v) => v.toFixed(2)} />
          </ControlGroup>
        </>
      }
      readouts={
        <>
          <Readout label={mode === 'cs' ? (en ? 'Bound $\\sqrt{3/w}\\,\\|f\\|_2$' : 'Cota $\\sqrt{3/w}\\,\\|f\\|_2$') : (en ? 'Bound $\\varepsilon N$ with $\\varepsilon = e/w$' : 'Cota $\\varepsilon N$ con $\\varepsilon = e/w$')} value={num(bound, 0)} emphasis />
          <Readout label={en ? 'Observed items outside the bound' : 'Elementos observados fuera de la cota'} value={`${num(100 * over, 1)} %`} />
          {mode !== 'cs' && <Readout label={en ? 'Theoretical failure probability per fixed key' : 'Probabilidad teórica de fallo por clave fija'} value={`≤ ${num(100 * Math.exp(-d), 1)} %`} />}
          <Readout label={en ? 'Maximum observed error' : 'Error máximo observado'} value={num(maxErr, 0)} />
          <Readout label={en ? `Mean relative error, top ${TOP}` : `Error relativo medio, ${TOP} más frecuentes`} value={`${num(100 * relTop, 1)} %`} />
          <Readout label={en ? 'Mean relative error, items with $f \\le 5$' : 'Error relativo medio, elementos con $f \\le 5$'} value={`${num(100 * relTail, 0)} %`} />
          <Readout label={en ? 'Exact estimates' : 'Estimaciones exactas'} value={`${num(100 * exact, 0)} %`} />
          <Readout label={en ? 'Memory: sketch counters / exact counters' : 'Memoria: contadores del sketch / exactos'} value={`${w * d} / ${U}`} />
          {mode !== 'cs' && <p>{en ? 'The per-key bound assumes the theorem’s hash conditions; it does not bound the observed fraction for every realized sketch.' : 'La cota por clave supone las hipótesis de hash del teorema; no limita la fracción observada en cada realización.'}</p>}
          <Callout tone={relTail > 1 && mode !== 'cs' ? 'warn' : 'info'}>
            <RichText text={en ? messageEn : message} />
          </Callout>
        </>
      }
    >
      <div ref={ref} style={{ minWidth: 0 }}>
        <div style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-2)', fontWeight: 600, padding: '0 0.1rem 0.3rem' }}>
          <RichText text={en ? `Estimated versus true frequency: $U = ${U}$ items, $N = 50\\,000$ occurrences, ${w} × ${d} counters` : `Frecuencia estimada frente a real: $U = ${U}$ elementos, $N = 50\\,000$ apariciones, ${w} × ${d} contadores`} />
        </div>
        <svg width={W} height={H} role="img" aria-label={en ? 'Logarithmic scatter plot of estimated versus true frequencies' : 'Dispersión logarítmica de frecuencias estimadas frente a reales'} style={{ display: 'block' }}>
          {ticksX.map((t) => (
            <g key={`x${t}`}>
              <line x1={sx(t)} x2={sx(t)} y1={mt} y2={H - mb} stroke="var(--viz-grid)" strokeWidth={1} />
              <text x={sx(t)} y={H - mb + 16} textAnchor="middle" fontSize={11} fill="var(--viz-text)">
                {tickLabel(t)}
              </text>
            </g>
          ))}
          {ticksY.map((t) => (
            <g key={`y${t}`}>
              <line x1={ml} x2={W - mr} y1={sy(t)} y2={sy(t)} stroke="var(--viz-grid)" strokeWidth={1} />
              <text x={ml - 6} y={sy(t) + 4} textAnchor="end" fontSize={11} fill="var(--viz-text)">
                {tickLabel(t)}
              </text>
            </g>
          ))}
          <line x1={ml} x2={W - mr} y1={sy(yFloor)} y2={sy(yFloor)} stroke="var(--viz-axis)" strokeWidth={1} />
          <text x={r2((ml + W - mr) / 2)} y={H - 6} textAnchor="middle" fontSize={11.5} fill="var(--ink-2)">
            {en ? 'true frequency f (log scale)' : 'frecuencia real f (escala log)'}
          </text>
          <text transform={`translate(13 ${r2((mt + H - mb) / 2)}) rotate(-90)`} textAnchor="middle" fontSize={11.5} fill="var(--ink-2)">
            {en ? 'estimate (log scale)' : 'estimación (escala log)'}
          </text>
          {pts}
          <path d={path((x) => x)} fill="none" stroke="var(--ink-2)" strokeWidth={1.6} />
          <path d={path((x) => x + bound)} fill="none" stroke="var(--viz-8)" strokeWidth={1.8} strokeDasharray="6 4" />
          {mode === 'cs' && <path d={path((x) => x - bound)} fill="none" stroke="var(--viz-8)" strokeWidth={1.8} strokeDasharray="6 4" />}
        </svg>
        <div style={{ marginTop: '0.35rem' }}>
          <Legend
            items={[
              { label: en ? `top ${TOP} items` : `los ${TOP} más frecuentes`, color: 'var(--viz-2)', kind: 'dot' },
              { label: en ? 'inside the bound' : 'dentro de la cota', color: 'var(--viz-1)', kind: 'dot' },
              { label: en ? 'outside the bound' : 'fuera de la cota', color: 'var(--viz-8)', kind: 'dot' },
              { label: en ? 'exact estimate $\\hat f = f$' : 'estimación exacta $\\hat f = f$', color: 'var(--ink-2)', kind: 'line' },
              { label: mode === 'cs' ? '$f \\pm \\sqrt{3/w}\\,\\|f\\|_2$' : '$f + \\varepsilon N$', color: 'var(--viz-8)', kind: 'dash' },
            ]}
          />
        </div>
      </div>
    </Widget>
  );
}
