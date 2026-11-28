import { useMemo, useState } from 'react';
import { Legend, Readout, Segmented, Slider, Widget, fmtCount, num, pct, r2, useNarrow } from '@/widgets/kit';

type View = 'count' | 'magnitude';

// Los coeficientes se calculan con enteros exactos antes de convertir a float.
// Hasta n=54 todos los coeficientes binomiales caben exactamente en Number.
function coefficients(n: number): number[] {
  let value = 1n;
  const values: number[] = [];
  for (let k = 0; k <= n; k++) {
    values.push(Number(value));
    if (k < n) value = value * BigInt(n - k) / BigInt(k + 1);
  }
  return values;
}

function scientific(value: number): string {
  if (value === 0) return '0';
  if (Math.abs(value) < 0.001) return value.toExponential(2);
  if (Math.abs(value) >= 10000) return value.toExponential(2);
  return num(value, 4);
}

/** Un modelo escalar reproducible: no son gradientes de una red entrenada. */
export default function PathLengthDistribution({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const tr = (es: string, en: string) => locale === 'en' ? en : es;
  const globalsEn: Record<string, string> = {};
  const narrow = useNarrow();
  const [depth, setDepth] = useState(36);
  const [removed, setRemoved] = useState(2);
  const [length, setLength] = useState(18);
  const [a, setA] = useState(0.4);
  const [view, setView] = useState<View>('count');
  const counts = useMemo(() => coefficients(depth), [depth]);
  const surviving = useMemo(() => coefficients(depth - removed), [depth, removed]);
  const magnitudes = counts.map((count, k) => count * Math.abs(a) ** k);
  const remainingMagnitudes = counts.map((_, k) => (surviving[k] ?? 0) * Math.abs(a) ** k);
  const denominator = view === 'count' ? 2 ** depth : (1 + Math.abs(a)) ** depth;
  const before = counts.map((count, k) => (view === 'count' ? count : magnitudes[k]) / denominator);
  const after = counts.map((_, k) => (view === 'count' ? surviving[k] ?? 0 : remainingMagnitudes[k]) / denominator);
  const max = Math.max(...before, 1e-12);
  const remainingCount = surviving[length] ?? 0;
  const sign = a === 0 && length > 0 ? tr("Cero", "Zero") : a < 0 && length % 2 ? tr("Negativo", "Negative") : tr("Positivo", "Positive");
  const totalBefore = (1 + a) ** depth, totalAfter = (1 + a) ** (depth - removed);
  const fraction = view === 'count' ? 2 ** (-removed) : (1 + Math.abs(a)) ** (-removed);

  const setDepthSafely = (value: number) => {
    setDepth(value);
    setRemoved(current => Math.min(current, value));
    setLength(current => Math.min(current, value));
  };
  const reset = () => { setDepth(36); setRemoved(2); setLength(18); setA(0.4); setView('count'); };
  const x0 = narrow ? 72 : 42, chartWidth = narrow ? 478 : 508, top = 14, chartHeight = 166;
  const binWidth = chartWidth / (depth + 1);

  return <Widget locale={locale} layout="bottom" hint={tr("Compara cuántas rutas hay con lo que pesan en un modelo escalar.", "Compare the number of paths with their weights in a scalar model.")} onReset={reset}
    controls={<>
      <Segmented<View> label={tr("Qué representa la altura", "What height represents")} value={view} onChange={setView} options={[
        {value:'count',label:tr("Número de rutas", "Number of paths")}, {value:'magnitude',label:tr("Magnitud absoluta", "Absolute magnitude")}]}/>
      <Slider label={tr("Bloques residuales", "Residual blocks")} min={4} max={54} step={1} value={depth} onChange={setDepthSafely}/>
      <Slider label={tr("Ramas residuales eliminadas", "Residual branches removed")} min={0} max={depth} step={1} value={removed} onChange={setRemoved}/>
      <Slider label={tr("Longitud de ruta inspeccionada", "Path length inspected")} min={0} max={depth} step={1} value={length} onChange={setLength}/>
      <Slider label={tr("Derivada escalar de cada residuo, a", "Scalar derivative of each residual, a")} min={-0.9} max={1} step={0.1} value={a} onChange={setA} format={v => num(v,1)}/>
    </>}
    readouts={<>
      <Readout label={(locale === 'en' ? `Paths of length ${length}` : `Rutas de longitud ${length}`)} value={fmtCount(counts[length])} emphasis/>
      <Readout label={tr("Rutas de esa longitud que quedan", "Paths of that length remaining")} value={fmtCount(remainingCount)}/>
      <Readout label={tr("Fracción total que queda", "Total fraction remaining")} value={pct(fraction,2)}/>
      <Readout label={tr("Signo de una ruta de esa longitud", "Sign of a path of that length")} value={sign}/>
    </>}>
    <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>
      {tr(" En cada bloque eliges la derivada del atajo, 1, o la del residuo, a. Para n bloques hay C(n,k) selecciones con k residuos.\n      Las ramas comparten el mismo cálculo: no son clasificadores independientes. El modelo usa un único valor escalar a, igual en todos los bloques. ", " At each block choose the shortcut derivative, 1, or the residual derivative, a. For n blocks there are C(n,k) choices with k residuals. Branches share computation: they are not independent classifiers. The model uses one scalar a, identical across blocks. ")}</p>
    <svg viewBox={narrow ? '0 0 570 250' : '0 0 570 222'} role="img" aria-label={(locale === 'en' ? `Path-length distribution for ${depth} blocks with ${removed} branches removed` : `Distribución por longitud de ${depth} bloques con ${removed} ramas eliminadas`)} style={{display:'block',width:'100%',height:'auto',overflow:'visible'}}>
      {[0,0.5,1].map(t => <g key={t}>
        <line x1={x0} x2={x0+chartWidth} y1={r2(top+chartHeight*(1-t))} y2={r2(top+chartHeight*(1-t))} stroke="var(--line)" />
        <text x={x0-5} y={r2(top+chartHeight*(1-t)+3)} textAnchor="end" fill="var(--ink-2)" fontSize={narrow ? 20 : 9}>{pct(t*max,1)}</text>
      </g>)}
      {before.map((value,k) => {
        const x = x0 + k*binWidth, y = top + chartHeight*(1-value/max);
        const height = chartHeight*value/max, afterHeight = chartHeight*after[k]/max;
        return <g key={k}>
          {k === length && <rect x={r2(x)} y={top} width={r2(binWidth)} height={chartHeight} fill="var(--viz-3)" opacity="0.12"/>}
          <rect x={r2(x+binWidth*0.1)} y={r2(y)} width={r2(binWidth*0.8)} height={r2(height)} fill="var(--viz-1)" opacity="0.5"/>
          <rect x={r2(x+binWidth*0.27)} y={r2(top+chartHeight-afterHeight)} width={r2(binWidth*0.46)} height={r2(afterHeight)} fill="var(--viz-2)"/>
        </g>;
      })}
      {[0,Math.floor(depth/2),depth].map(k => <text key={k} x={r2(x0+(k+0.5)*binWidth)} y={narrow ? 204 : 195} textAnchor="middle" fill="var(--ink-2)" fontSize={narrow ? 20 : 10}>{k}</text>)}
      <text x={x0+chartWidth/2} y={narrow ? 240 : 214} textAnchor="middle" fill="var(--ink-2)" fontSize={narrow ? 18 : 10}>{tr("Número de ramas residuales recorridas", "Number of residual branches traversed")}</text>
    </svg>
    <Legend items={[{label:tr("Antes de eliminar", "Before removal"),color:'var(--viz-1)'},{label:tr("Rutas restantes", "Remaining paths"),color:'var(--viz-2)'}]}/>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>
      {view === 'count'
        ? tr("La altura azul es C(n,k)/2ⁿ. La naranja es C(n−d,k)/2ⁿ, con cero si k supera n−d. Ambas usan el total inicial como denominador.", "Blue height is C(n,k)/2ⁿ. Orange is C(n−d,k)/2ⁿ, zero when k exceeds n−d. Both use the initial total as denominator.")
        : tr("La altura azul es C(n,k)|a|ᵏ/(1+|a|)ⁿ. La naranja sustituye C(n,k) por C(n−d,k) y conserva el denominador inicial. Son sumas de magnitudes, no el gradiente neto.", "Blue height is C(n,k)|a|ᵏ/(1+|a|)ⁿ. Orange replaces C(n,k) with C(n−d,k) and retains the initial denominator. These are sums of magnitudes, not the net gradient.")}
      {' '}{tr("La franja señala la longitud elegida. Las cantidades que se muestran en el gráfico son proporciones; los recuentos se muestran abreviados. ", "The band marks the selected length. Chart values are proportions; counts are abbreviated. ")}</p>
    <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit, minmax(min(100%, 210px), 1fr))',gap:8}}>
      <div style={{minWidth:0,padding:'0.6rem',border:'1px solid var(--line)',borderRadius:6}}>
        <strong style={{fontSize:'var(--text-sm)'}}>{tr("Gradiente firmado antes", "Signed gradient before")}</strong>
        <div style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>(1+a)ⁿ = {scientific(totalBefore)}</div>
      </div>
      <div style={{minWidth:0,padding:'0.6rem',border:'1px solid var(--line)',borderRadius:6}}>
        <strong style={{fontSize:'var(--text-sm)'}}>{tr("Gradiente firmado después", "Signed gradient after")}</strong>
        <div style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>(1+a)⁽ⁿ⁻ᵈ⁾ = {scientific(totalAfter)}</div>
      </div>
    </div>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>
      {tr(" En el producto escalar, el peso firmado de una ruta es aᵏ. Si a es negativo, se cancelan contribuciones de distinto signo;\n      la suma de sus magnitudes no equivale a la magnitud de su suma. Eliminar una rama fija esa elección al atajo, por eso quedan 2ⁿ⁻ᵈ rutas.\n      Una red real tiene jacobianos matriciales dependientes de la entrada y sus pesos se comparten: esta figura no mide precisión ni gradientes experimentales. ", " In the scalar product, a path's signed weight is aᵏ. If a is negative, contributions with different signs cancel; the sum of magnitudes is not the magnitude of the sum. Removing a branch fixes that choice to the shortcut, leaving 2ⁿ⁻ᵈ paths. A real network has input-dependent matrix Jacobians and shared weights: this figure does not measure accuracy or experimental gradients. ")}{' '}{tr("La interpretación como rutas se estudia en ", "The path interpretation is studied in ")}<a href="https://arxiv.org/abs/1605.06431" target="_blank" rel="noreferrer">{tr("Veit y colaboradores", "Veit and colleagues")}</a>.
    </p>
  </Widget>;
}
