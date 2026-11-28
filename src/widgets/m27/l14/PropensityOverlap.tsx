import { useMemo, useState } from 'react';
import { Legend, Readout, Slider, Widget, fmt, r2, rng, useWidth } from '@/widgets/kit';

type Row = { x: number; t: number; y: number; e: number };

/** Ajusta una logística con intercepto y una covariable por Newton. */
function fitScore(data: { x: number; t: number }[]) {
  let a = 0, b = 0;
  for (let k = 0; k < 40; k++) {
    let g0 = 0, g1 = 0, h00 = 0, h01 = 0, h11 = 0;
    for (const { x, t } of data) {
      const p = 1 / (1 + Math.exp(-(a + b * x))), v = p * (1 - p);
      g0 += t - p; g1 += x * (t - p);
      h00 += v; h01 += v * x; h11 += v * x * x;
    }
    const d = h00 * h11 - h01 * h01;
    if (d < 1e-12) break;
    const da = (h11 * g0 - h01 * g1) / d, db = (h00 * g1 - h01 * g0) / d;
    a += da; b += db;
    if (Math.max(Math.abs(da), Math.abs(db)) < 1e-9) break;
  }
  return (x: number) => 1 / (1 + Math.exp(-(a + b * x)));
}

/** Muestra fija: X uniforme, asignación logística y efecto heterogéneo. */
export function overlapSample(strength: number): Row[] {
  const random = rng(27014);
  const original = Array.from({ length: 500 }, () => {
    const x = 4 * random.uniform() - 2;
    const u = random.uniform(), noise = random.normal();
    const p = 1 / (1 + Math.exp(-strength * x));
    const t = Number(u < p);
    return { x, t, y: 1 + 1.2 * x + t * (1 + .35 * x) + noise };
  });
  const score = fitScore(original);
  return original.map(row => ({ ...row, e: score(row.x) }));
}

/** Hájek y varianza de influencia, con el propensity ajustado tratado como fijo. */
export function overlapEstimate(data: Row[], trim: number) {
  const kept = data.filter(d => d.e >= trim && d.e <= 1 - trim);
  const group = (t: number) => {
    const rows = kept.filter(d => d.t === t).map(d => ({ w: 1 / (t ? d.e : 1 - d.e), y: d.y }));
    const sum = rows.reduce((s, r) => s + r.w, 0);
    const mean = rows.reduce((s, r) => s + r.w * r.y, 0) / sum;
    const variance = rows.reduce((s, r) => s + (r.w * (r.y - mean) / sum) ** 2, 0);
    return { rows, mean, variance };
  };
  const a = group(1), b = group(0);
  const maxWeight = Math.max(0, ...a.rows.map(r => r.w), ...b.rows.map(r => r.w));
  return { kept: kept.length, treated: a.rows.length, control: b.rows.length, maxWeight,
    effect: a.mean - b.mean, se: Math.sqrt(a.variance + b.variance) };
}

export default function PropensityOverlap({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [strength, setStrength] = useState(1.2);
  const [trim, setTrim] = useState(0);
  const [ref, width] = useWidth<HTMLDivElement>(640, 260);
  const rows = useMemo(() => overlapSample(strength), [strength]);
  const result = useMemo(() => overlapEstimate(rows, trim), [rows, trim]);
  const bins = 20;
  const counts = [0, 1].map(t => Array.from({ length: bins }, (_, i) => rows.filter(r => r.t === t && Math.min(bins - 1, Math.floor(r.e * bins)) === i).length));
  const highest = Math.max(1, ...counts.flat());
  const left = 32, right = 12, top = 20, mid = 125, bottom = 230;
  const plotWidth = width - left - right;
  const bx = (v: number) => left + v * plotWidth;
  const fmtInterval = result.treated && result.control ? '[' + fmt(result.effect - 1.96 * result.se, 2) + ', ' + fmt(result.effect + 1.96 * result.se, 2) + ']' : (en ? 'No comparison' : 'Sin comparación');
  return <Widget locale={locale} layout="bottom" ariaLabel={en ? "Propensity score overlap and trimming" : "Solapamiento y recorte de propensity score"} hint={en ? "Increase confounding and then trim: observe retained sample size and uncertainty." : "Aumenta la confusión y después recorta: observa el tamaño retenido y la incertidumbre."}
    onReset={() => { setStrength(1.2); setTrim(0); }}
    controls={<><Slider label={en ? "Assignment strength" : "Fuerza de la asignación"} min={0} max={2.4} step={0.1} value={strength} onChange={setStrength} />
      <Slider label={en ? "Trim in each tail" : "Recorte en cada cola"} min={0} max={0.4} step={0.02} value={trim} onChange={setTrim} /></>}
    readouts={<><Readout label={en ? "Units retained" : "Unidades retenidas"} value={result.kept + ' / ' + rows.length} emphasis />
      <Readout label={en ? "Treated / controls" : "Tratados / controles"} value={result.treated + ' / ' + result.control} />
      <Readout label={en ? "Maximum IPW weight" : "Peso máximo IPW"} value={fmt(result.maxWeight, 2)} />
      <Readout label={en ? "Hájek effect" : "Efecto Hájek"} value={result.treated && result.control ? fmt(result.effect, 2) : (en ? 'No comparison' : 'Sin comparación')} />
      <Readout label={en ? "Approximate interval" : "Intervalo aproximado"} value={fmtInterval} /></>}>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{en ? "Each bar counts units in the full sample. Shaded regions lie outside the trim; the horizontal axis is the estimated propensity." : "Cada barra cuenta unidades de la muestra completa. Las zonas atenuadas quedan fuera del recorte; el eje horizontal es el propensity estimado."}</p>
    <div ref={ref} style={{ width: '100%', minWidth: 0 }}>
      <svg width="100%" height="255" viewBox={'0 0 ' + width + ' 255'} role="img" aria-label={en ? "Mirror histograms of propensity by treatment" : "Histogramas espejo de propensity por tratamiento"}>
        <rect x={left} y={top} width={r2(trim * plotWidth)} height={bottom - top} fill="var(--surface-3)" />
        <rect x={r2(bx(1 - trim))} y={top} width={r2(trim * plotWidth)} height={bottom - top} fill="var(--surface-3)" />
        {counts.map((group, t) => group.map((n, i) => {
          const h = n / highest * 88, x = bx(i / bins), w = plotWidth / bins - 1;
          return <rect key={t + '-' + i} x={r2(x)} y={r2(t ? mid - h : mid)} width={r2(w)} height={r2(h)} fill={t ? 'var(--viz-1)' : 'var(--viz-2)'} opacity={(i + .5) / bins < trim || (i + .5) / bins > 1 - trim ? .3 : .8} />;
        }))}
        <line x1={left} x2={width - right} y1={mid} y2={mid} stroke="var(--ink-2)" />
        <line x1={r2(bx(trim))} x2={r2(bx(trim))} y1={top} y2={bottom} stroke="var(--ink-2)" strokeDasharray="4 3" />
        <line x1={r2(bx(1 - trim))} x2={r2(bx(1 - trim))} y1={top} y2={bottom} stroke="var(--ink-2)" strokeDasharray="4 3" />
        {[0, .25, .5, .75, 1].map(v => <text key={v} x={r2(bx(v))} y="246" textAnchor="middle" fill="var(--ink-2)" fontSize="11">{v}</text>)}
      </svg>
    </div>
    <Legend items={[{ label: (en ? 'Treated' : 'Tratados'), color: 'var(--viz-1)', kind: 'area' }, { label: (en ? 'Controls' : 'Controles'), color: 'var(--viz-2)', kind: 'area' }]} />
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{en ? "Reproducible simulation: X is uniform from -2 to 2; T is Bernoulli with logistic probability based on strength × X; Y = 1 + 1.2X + T(1 + 0.35X) + standard normal noise. A logistic model of T on X is fitted. The interval uses 1.96 standard errors from a robust variance for weighted means, treating fitted propensity and trimming as fixed; it omits their estimation and does not guarantee coverage. Trimming changes the target population." : "Simulación reproducible: X uniforme entre -2 y 2; T es Bernoulli con probabilidad logística de fuerza × X; Y = 1 + 1,2X + T(1 + 0,35X) + ruido normal estándar. Se ajusta una logística de T sobre X. El intervalo usa 1,96 errores estándar de una varianza robusta para medias ponderadas, tratando el propensity ajustado y el recorte como fijos; omite su estimación y no garantiza cobertura. El recorte cambia la población objetivo."}</p>
  </Widget>;
}
