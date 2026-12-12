import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useId, useMemo, useState } from 'react';
import { LineChart, Readout, Segmented, Slider, Widget, num, type Vec2 } from '@/widgets/kit';

const LENGTH = 64;
type Mode = 'parches' | 'cuantizacion';

/** Compara extracción de parches con cuantización uniforme sobre una serie explícita. */
export default function SeriesTokenization({ locale = 'es' }: { locale?: Locale } = {}) {
  const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;
  const hatchId = useId();
  const [mode, setMode] = useState<Mode>('parches');
  const [patch, setPatch] = useState(8);
  const [stride, setStride] = useState(4);
  const [bins, setBins] = useState(16);
  const [spike, setSpike] = useState(0);
  const result = useMemo(() => {
    const series = Array.from({ length: LENGTH }, (_, i) =>
      2 + 0.015 * i + Math.sin(2 * Math.PI * i / 16) + (i === 48 ? spike : 0));
    const scale = series.reduce((s, x) => s + Math.abs(x), 0) / LENGTH || 1;
    if (mode === 'parches') {
      const patches: number[][] = [];
      for (let i = 0; i + patch <= LENGTH; i += stride) patches.push(series.slice(i, i + patch));
      const sums = Array(LENGTH).fill(0), counts = Array(LENGTH).fill(0);
      patches.forEach((p, j) => p.forEach((v, k) => { sums[j * stride + k] += v; counts[j * stride + k]++; }));
      const reconstruction = sums.map((v, i) => counts[i] ? v / counts[i] : NaN);
      return { series, scale, reconstruction, count: patches.length, covered: counts.filter(Boolean).length,
        coverage: counts.map(Boolean), patchStarts: patches.map((_, i) => i * stride),
        overflow: 0, labels: patches.slice(0, 10).map((p, i) => `${i}: [${p.slice(0, 3).map((v) => num(v, 2)).join(', ')}${p.length > 3 ? ', …' : ''}]`) };
    }
    const low = -3, high = 3, step = (high - low) / (bins - 1);
    const ids = series.map((v) => Math.max(0, Math.min(bins - 1, Math.floor((v / scale - low) / step + 0.5))));
    const reconstruction = ids.map((id) => (low + step * id) * scale);
    const overflow = series.filter((v) => v / scale < low || v / scale > high).length;
    return { series, scale, reconstruction, count: ids.length, covered: LENGTH, coverage: Array(LENGTH).fill(true), patchStarts: [] as number[], overflow,
      labels: ids.slice(0, 24).map((id, i) => `${i}: ${id}`) };
  }, [mode, patch, stride, bins, spike]);
  const residuals = result.reconstruction.flatMap((v, i) => Number.isFinite(v) ? [(v - result.series[i]) ** 2] : []);
  const rmse = Math.sqrt(residuals.reduce((a, b) => a + b, 0) / residuals.length);
  const original: Vec2[] = result.series.map((y, i) => [i, y]);
  const rebuilt: Vec2[] = result.reconstruction.map((y, i) => [i, y]);
  const patchLanes = Math.ceil(patch / stride);
  const coverageY = 13 + 21 * patchLanes;
  return <Widget locale={locale} layout="bottom" hint={tr("Cambia el tamaño del parche o los niveles de cuantización y observa cobertura y error.")}
    onReset={() => { setMode('parches'); setPatch(8); setStride(4); setBins(16); setSpike(0); }}
    controls={<>
      <Segmented label={tr("Representación")} value={mode} onChange={setMode} options={[{ value: 'parches', label: tr("Parches") }, { value: 'cuantizacion', label: tr("Cuantización") }]} />
      {mode === 'parches' ? <><Slider label={tr("Longitud del parche")} value={patch} min={4} max={16} step={2} onChange={setPatch} />
        <Slider label={tr("Paso entre parches")} value={stride} min={2} max={16} step={2} onChange={setStride} /></> :
        <Slider label={tr("Centros de cuantización")} value={bins} min={8} max={128} step={8} onChange={setBins} />}
      <Slider label={tr("Salto puntual en t=48")} value={spike} min={0} max={20} step={1} onChange={setSpike} />
    </>}
    readouts={<><Readout label={tr("Observaciones")} value={String(LENGTH)} /><Readout label={tr("Tokens de datos")} value={String(result.count)} />
      <Readout label={tr("Escala media absoluta")} value={num(result.scale, 3)} /><Readout label={tr("Observaciones cubiertas")} value={`${result.covered} / ${LENGTH}`} />
      <Readout label={tr("RMSE en datos cubiertos")} value={num(rmse, 4)} />
      {mode === 'cuantizacion' && <Readout label={tr("Fuera del rango de centros")} value={String(result.overflow)} />}</>}>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("Serie determinista: xₜ=2+0,015t+sen(2πt/16), con un salto ajustable en t=48. No son predicciones ni resultados de entrenamiento. Las reconstrucciones se calculan a partir de la representación elegida.")}{""}</p>
    <LineChart series={[{ name: tr("Serie original"), points: original, color: 'var(--ink-2)' },
      { name: tr("Reconstrucción"), points: rebuilt, color: 'var(--viz-1)', dashed: true }]}
      x={{ label: tr("Índice temporal"), domain: [0, LENGTH - 1] }} height={240} hover={false} endDots={false} />
    {mode === 'parches' && <>
      <svg viewBox={`0 0 650 ${65 + 21 * patchLanes}`} width="100%" role="img" aria-label={en ? `Map of ${result.count} patches and ${result.covered} of ${LENGTH} covered observations` : `Mapa de ${result.count} parches y ${result.covered} de ${LENGTH} observaciones cubiertas`}>
        <title>{""}{tr("Intervalos de parches y cobertura")}{""}</title>
        <defs><pattern id={hatchId} width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="5" stroke="var(--ink)" strokeWidth="1"/></pattern></defs>
        {result.patchStarts.map((start, i) => <rect key={start} x={34 + 9 * start} y={8 + 21 * (i % patchLanes)}
          width={9 * patch} height="17" rx="2" fill={`var(--viz-${1 + i % 4})`} fillOpacity="0.75">
          <title>{`${en ? "Patch" : "Parche"} ${i + 1}: ${en ? "indices" : "índices"} ${start} ${en ? "to" : "a"} ${start + patch - 1}`}</title>
        </rect>)}
        {result.coverage.map((covered, i) => <g key={i}><rect x={34 + 9 * i} y={coverageY} width="9" height="9"
          fill={covered ? 'var(--viz-1)' : 'var(--viz-8)'} />{!covered && <rect x={34 + 9 * i} y={coverageY} width="9" height="9" fill={`url(#${hatchId})`} />}</g>)}
        {[0, 16, 32, 48, 64].map((tick) => <text key={tick} x={34 + 9 * tick} y={coverageY + 30} textAnchor="middle" fill="var(--ink-2)" fontSize="20">{tick}</text>)}
      </svg>
      <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{en?'Each band is a complete patch. In the lower strip, covered observations are solid and gaps are hatched; the axis marks interval boundaries. Change stride to create or remove gaps.':'Cada banda es un parche completo. En la franja inferior las observaciones cubiertas son lisas y los huecos están rayados; el eje indica los límites de los intervalos. Cambia el paso para crear o eliminar huecos.'}</p>
    </>}
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("Primeros tokens:")}{" "}{result.labels.join(' · ')}{result.count > result.labels.length ? ' · …' : ''}</p>
    {mode === 'parches' ? <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("Cada token contiene aquí un vector de valores sin proyectar. Solo se cuentan parches completos; si el paso supera la longitud, quedan huecos, que no entran en el RMSE. Los solapes se reconstruyen promediando copias idénticas. Una proyección aprendida, como en PatchTST, puede perder información adicional.")}{""}</p> :
      <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("Dividimos por la media absoluta del contexto y asignamos al centro uniforme más próximo entre −3 y 3; los valores exteriores se saturan. Descodificar multiplica el centro por la misma escala. Es una ilustración configurable del mecanismo de Chronos, no su vocabulario ni sus identificadores exactos; no se incluyen PAD ni EOS en el recuento.")}{""}</p>}
  </Widget>;
}
