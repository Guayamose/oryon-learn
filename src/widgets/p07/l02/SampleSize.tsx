import type { Locale } from '@/lib/i18n';
import { useMemo, useState, type ChangeEvent } from 'react';
import { Widget, Segmented, Toggle, Readout, Legend, num, r2, useNarrow } from '@/widgets/kit';
import { observed } from './observed';

type Row = { n: number; values: number[]; mean: number; sd: number };
const sizes = ['2000', '10000', '50000'] as const;
type Size = typeof sizes[number];
type View = 'global' | 'detail';
const PROTOCOL = 'cifar10-train-bootstrap-clean-fid-0.1.35';
const HO_FID = 3.17;
const LESSON = { es: 'ejecución del laboratorio de esta lección', en: 'recorded run from this lesson' };

/** Formato de enteros con espacio fino de millares a partir de cinco cifras (2000, 10 000, 50 000). */
const fmtN = (n: number) => (n >= 10000 ? n.toLocaleString('en-US').replace(/,/g, ' ') : String(n));

/** Ajuste por mínimos cuadrados de FID = a + c/n sobre las medias. */
function fit(rows: Row[]) {
  const xs = rows.map((r) => 1 / r.n), ys = rows.map((r) => r.mean);
  const mx = xs.reduce((s, v) => s + v, 0) / xs.length, my = ys.reduce((s, v) => s + v, 0) / ys.length;
  let sxy = 0, sxx = 0;
  xs.forEach((x, i) => { sxy += (x - mx) * (ys[i] - my); sxx += (x - mx) ** 2; });
  const c = sxy / sxx;
  return { a: my - c * mx, c };
}

export default function SampleSize({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [rows, setRows] = useState<Row[]>(observed);
  const [selected, setSelected] = useState<Size>('2000');
  const [view, setView] = useState<View>('global');
  const [showFit, setShowFit] = useState(true);
  const [showHo, setShowHo] = useState(true);
  const [error, setError] = useState('');
  const [fileName, setFileName] = useState(LESSON[locale]);

  async function load(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      if (file.size > 200000) throw Error((en ? "The file is too large." : 'El archivo es demasiado grande.'));
      const result = JSON.parse(await file.text());
      if (result.protocol !== PROTOCOL || !Array.isArray(result.rows))
        throw Error((en ? "The file does not match this lesson's protocol." : 'No corresponde al protocolo de esta lección.'));
      const parsed = sizes.map((size) => {
        const row = result.rows.find((r: Row) => r.n === Number(size));
        if (!row || !Array.isArray(row.values) || row.values.length !== 5 ||
            row.values.some((v: unknown) => typeof v !== 'number' || !Number.isFinite(v) || v <= 0))
          throw Error((en ? "Each sample size must contain five positive, finite values." : 'Faltan los cinco valores positivos y finitos de cada tamaño.'));
        const values = row.values as number[];
        const mean = values.reduce((a, b) => a + b, 0) / values.length;
        const sd = Math.sqrt(values.reduce((a, b) => a + (b - mean) ** 2, 0) / (values.length - 1));
        return { n: Number(size), values, mean, sd };
      });
      setRows(parsed); setFileName(file.name); setError('');
    } catch (e) {
      setError(e instanceof Error ? e.message : (en ? "Invalid file." : 'Archivo inválido.'));
    }
    event.target.value = '';
  }

  const row = rows.find((r) => r.n === Number(selected))!;
  const model = useMemo(() => fit(rows), [rows]);

  // Vista global: ejes logarítmicos en n y en FID; c/n es una recta de pendiente -1.
  const W = narrow ? 340 : 480, H = 330;
  const L = 48, R = 14, T = 14, B = 48;
  const lx0 = Math.log10(1400), lx1 = Math.log10(72000);
  const allValues = rows.flatMap((r) => r.values);
  const ly0 = Math.log10(Math.min(0.7, Math.min(...allValues) / 1.4));
  const ly1 = Math.log10(Math.max(40, Math.max(...allValues) * 1.4));
  const px = (n: number) => r2(L + ((Math.log10(n) - lx0) / (lx1 - lx0)) * (W - L - R));
  const py = (v: number) => r2(H - B - ((Math.log10(v) - ly0) / (ly1 - ly0)) * (H - T - B));
  const yTicks = [0.3, 1, 3, 10, 30, 100].filter((v) => Math.log10(v) >= ly0 && Math.log10(v) <= ly1);
  const curve: string[] = [];
  for (let k = 0; k <= 60; k++) {
    const n = 10 ** (lx0 + ((lx1 - lx0) * k) / 60);
    const v = model.a + model.c / n;
    if (v > 0) curve.push(`${curve.length ? 'L' : 'M'}${px(n)},${py(Math.min(Math.max(v, 10 ** ly0), 10 ** ly1))}`);
  }

  // Vista de detalle: eje lineal ampliado alrededor de las cinco repeticiones.
  const low = Math.min(...row.values), high = Math.max(...row.values);
  const margin = Math.max((high - low) * 0.25, Math.abs(row.mean) * 0.001, 1e-6);
  const dMin = Math.max(0, low - margin), dMax = high + margin;
  const dy = (v: number) => r2(H - B - ((v - dMin) / (dMax - dMin)) * (H - T - B));
  const dx = (i: number) => r2(L + 30 + (i * (W - L - R - 60)) / 4);

  const reset = () => {
    setRows(observed); setSelected('2000'); setView('global'); setShowFit(true); setShowHo(true);
    setError(''); setFileName(LESSON[locale]);
  };

  return (
    <Widget locale={locale}
      hint={view === 'global'
        ? (en ? "Compare the three means and the fitted a + c/n curve. The recorded example shows a sample-size effect; uploaded values may differ." : 'Compara las tres medias y el ajuste a + c/n. El ejemplo registrado muestra un efecto del tamaño; los datos cargados pueden diferir.')
        : (en ? "Compare the spread of these five repeats with their mean. Repeating alone does not remove sample-size bias." : 'Compara la dispersión de estas cinco repeticiones con su media. Repetir por sí solo no elimina el sesgo por tamaño de muestra.')}
      onReset={reset}
      controls={<>
        <Segmented label={en ? "View" : "Vista"} value={view} onChange={setView} options={[
          { value: 'global', label: 'Log-log' }, { value: 'detail', label: (en ? "Repeats" : 'Repeticiones') }]} />
        <Segmented label={en ? "Images per resample" : "Imágenes por remuestra"} value={selected} onChange={setSelected} options={
          sizes.map((s) => ({ value: s, label: fmtN(Number(s)) }))} />
        {view === 'global' && <>
          <Toggle label={en ? "Fit a + c/n" : "Ajuste a + c/n"} checked={showFit} onChange={setShowFit} />
          <Toggle label={en ? "Ho DDPM (3.17)" : "DDPM de Ho (3.17)"} checked={showHo} onChange={setShowHo} />
        </>}
        <label style={{ display: 'grid', gap: 'var(--s-2)', fontSize: 'var(--text-sm)', minWidth: 0 }}>
          {en ? 'Load your fid_results.json' : 'Cargar tu fid_results.json'}
          <input type="file" accept=".json,application/json" onChange={load} style={{ maxWidth: '100%' }} />
        </label>
      </>}
      readouts={<>
        <Readout label={(en ? `Mean FID, n = ${fmtN(row.n)}` : `Media FID, n = ${fmtN(row.n)}`)} value={num(row.mean, 3)} emphasis color="var(--viz-2)" />
        <Readout label={en ? "Standard deviation (5 repeats)" : "Desviación (5 repeticiones)"} value={num(row.sd, 3)} />
        <Readout label="n · FID" value={fmtN(Math.round(row.n * row.mean))} />
        <Readout label={en ? "Fit intercept a" : "Intercepto ajustado a"} value={num(model.a, 3)} color="var(--viz-3)" />
      </>}
    >
      {error && <p role="alert" style={{ color: 'var(--danger-ink)', margin: 0 }}>{error}</p>}
      {view === 'global' ? (
        <>
          <Legend items={[
            { label: (en ? "Repeat" : 'Repetición'), color: 'var(--viz-1)', kind: 'dot' },
            ...(showFit ? [{ label: 'a + c/n', color: 'var(--viz-3)', kind: 'line' as const }] : []),
            ...(showHo ? [{ label: (en ? "Ho, 50,000 samples (dashed)" : 'Ho, 50 000 muestras (discontinua)'), color: 'var(--ink-3)', kind: 'dash' as const }] : []),
          ]} />
          <div style={{fontSize:'var(--text-sm)',color:'var(--ink-2)',display:'flex',alignItems:'center',gap:6}}><span aria-hidden="true" style={{width:9,height:9,borderRadius:'50%',background:'var(--viz-2)',border:'1.5px solid var(--ink)'}} />{en?'Selected size: outlined circles':'Tamaño elegido: círculos con borde'}</div>
          <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={en ? "FID versus images per resample on a log scale" : "FID frente a imágenes por remuestra en escala logarítmica"} style={{ width: '100%', display: 'block' }}>
            {yTicks.map((v) => <g key={v}>
              <line x1={L} x2={W - R} y1={py(v)} y2={py(v)} stroke="var(--grid)" />
              <text x={L - 6} y={py(v) + 4} textAnchor="end" fill="var(--ink-2)" fontSize="12">{v}</text>
            </g>)}
            {rows.map((r) => <g key={r.n}>
              <line x1={px(r.n)} x2={px(r.n)} y1={T} y2={H - B} stroke="var(--grid)" />
              <text x={px(r.n)} y={H - B + 18} textAnchor="middle" fill="var(--ink-2)" fontSize="12">{fmtN(r.n)}</text>
            </g>)}
            <line x1={L} x2={W - R} y1={H - B} y2={H - B} stroke="var(--axis)" />
            <line x1={L} x2={L} y1={T} y2={H - B} stroke="var(--axis)" />
            <text x={r2((L + W - R) / 2)} y={H - 6} textAnchor="middle" fill="var(--ink-2)" fontSize="12">{en ? 'Images per resample (log scale)' : 'Imágenes por remuestra (escala log)'}</text>
            <text x={12} y={r2((T + H - B) / 2)} textAnchor="middle" fill="var(--ink-2)" fontSize="12"
              transform={`rotate(-90 12 ${r2((T + H - B) / 2)})`}>{en?'FID (log scale)':'FID (escala log)'}</text>
            {showHo && <g>
              <line x1={L} x2={W - R} y1={py(HO_FID)} y2={py(HO_FID)} stroke="var(--ink-3)" strokeDasharray="5 4" />
              <text x={W - R - 4} y={py(HO_FID) - 6} textAnchor="end" fill="var(--ink-2)" fontSize="11">{en ? 'Ho DDPM: 3.17' : 'DDPM de Ho: 3.17'}</text>
            </g>}
            {showFit && <path d={curve.join('')} fill="none" stroke="var(--viz-3)" strokeWidth="2" />}
            {rows.map((r) => {
              const on = r.n === row.n;
              return <g key={r.n}>
                <line x1={px(r.n) - 20} x2={px(r.n) + 20} y1={py(r.mean)} y2={py(r.mean)} stroke="var(--ink)" strokeWidth="1.5" />
                {r.values.map((v, j) => <circle key={j} cx={r2(px(r.n) + (j - 2) * 5)} cy={py(v)} r={on ? 4.5 : 3.5}
                  fill={on ? 'var(--viz-2)' : 'var(--viz-1)'} stroke={on ? 'var(--ink)' : 'none'} strokeWidth={on ? 1.5 : 0} opacity={0.85} />)}
              </g>;
            })}
          </svg>
        </>
      ) : (
        <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={en ? "The five repeats at the selected size on a zoomed linear axis" : "Las cinco repeticiones del tamaño elegido con eje lineal ampliado"} style={{ width: '100%', display: 'block' }}>
          {[dMin, (dMin + dMax) / 2, dMax].map((v, i) => <g key={i}>
            <line x1={L} x2={W - R} y1={dy(v)} y2={dy(v)} stroke="var(--grid)" />
            <text x={L - 6} y={dy(v) + 4} textAnchor="end" fill="var(--ink-2)" fontSize="11">{num(v, row.n >= 50000 ? 3 : 2)}</text>
          </g>)}
          <line x1={L} x2={W - R} y1={H - B} y2={H - B} stroke="var(--axis)" />
          <line x1={L} x2={L} y1={T} y2={H - B} stroke="var(--axis)" />
          <line x1={L} x2={W - R} y1={dy(row.mean)} y2={dy(row.mean)} stroke="var(--ink)" strokeWidth="2" />
          {row.values.map((v, i) => <g key={i}>
            <line x1={dx(i)} x2={dx(i)} y1={dy(row.mean)} y2={dy(v)} stroke="var(--viz-2)" strokeWidth="1.5" />
            <circle cx={dx(i)} cy={dy(v)} r="5" fill="var(--viz-2)" />
            <text x={dx(i)} y={H - B + 18} textAnchor="middle" fill="var(--ink-2)" fontSize="12">{i + 1}</text>
          </g>)}
          <text x={r2((L + W - R) / 2)} y={H - 6} textAnchor="middle" fill="var(--ink-2)" fontSize="12">{en ? 'Repeat (linear FID axis, line shows mean)' : 'Repetición (FID en eje lineal; línea: media)'}</text>
        </svg>
      )}
      <p style={{ fontSize: 'var(--text-sm)', color: 'var(--ink-2)', margin: 0 }}>
        {en ? 'Data' : 'Datos'}: {fileName}. {en ? 'In the recorded protocol, two resamples from the same 50,000 training images have population FID zero; check the origin of uploaded data.' : 'En el protocolo registrado, dos remuestras de las mismas 50 000 imágenes de entrenamiento tienen FID poblacional cero; comprueba el origen de los datos cargados.'}
      </p>
    </Widget>
  );
}
