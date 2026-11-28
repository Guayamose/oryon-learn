import type { Locale } from '@/lib/i18n';
import { useState } from 'react';
import { Widget, Segmented, Toggle, Readout, Legend, num, r2 } from '@/widgets/kit';
import { DATA, type Method } from './data';

// Datos reales: 35 configuraciones de p14-l05 (tres semillas) y la ejecución reservada a 8·10¹² FLOPs.
type Cut = '3' | '4' | '5';
// Eje vertical: pérdida reducible L − H en escala logarítmica, con H = 2.2497 nats (entropía de la fuente).
// Una ley E + k·C^(−γ) con E ≈ H es casi una recta, y las discrepancias al extrapolar se ven a escala.
const W = 440, H = 280, left = 46, right = 428, top = 24, bottom = 238;
const ENTROPY = 2.2497;
const X0 = 10.6, X1 = 13.1, LY0 = Math.log10(0.045), LY1 = Math.log10(0.25);
const X = (x: number) => r2(left + (right - left) * (x - X0) / (X1 - X0));
const Y = (y: number) => r2(bottom - (bottom - top) * (Math.log10(y - ENTROPY) - LY0) / (LY1 - LY0));
const COLOR: Record<Method, string> = { envolvente: 'var(--viz-4)', perfiles: 'var(--viz-3)', parametrico: 'var(--viz-1)' };
const NAME: Record<Method, string> = { envolvente: 'Envolvente', perfiles: 'Perfiles isoFLOP', parametrico: 'Superficie paramétrica' };
const NAME_EN: Record<Method, string> = { envolvente: 'Envelope', perfiles: 'IsoFLOP profiles', parametrico: 'Parametric surface' };
const TOL = 0.005;
const SUP: Record<number, string> = { 10: '¹⁰', 11: '¹¹', 12: '¹²', 13: '¹³' };
const budgetLabel = (b: number) => { const e = Math.floor(Math.log10(b) + 1e-9); return num(b / 10 ** e, 0) + '·10' + SUP[e]; };

const line = (ys: number[]) => DATA.x.map((x, i) => (i ? 'L' : 'M') + X(x) + ',' + Y(ys[i])).join(' ');
const area = (lo: number[], hi: number[]) =>
  DATA.x.map((x, i) => (i ? 'L' : 'M') + X(x) + ',' + Y(hi[i])).join(' ') + ' ' +
  DATA.x.slice().reverse().map((x, j) => 'L' + X(x) + ',' + Y(lo[lo.length - 1 - j])).join(' ') + ' Z';

export default function ExtrapolationCheck({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const names = en ? NAME_EN : NAME;
  const [method, setMethod] = useState<Method>('parametrico');
  const [cut, setCut] = useState<Cut>('5');
  const [others, setOthers] = useState(true);
  const k = Number(cut);
  const band = DATA.cuts[cut][method];
  const last = band.t.length - 1;
  const pred = band.t[last], lo = band.t5[last], hi = band.t95[last];
  const y = DATA.obs.l, err = pred - y;   // convención de la lección: predicho menos observado
  const reserved = DATA.budgets.slice(k);
  const boundary = Math.log10(DATA.budgets[k - 1]);
  const devErrors = reserved.map((b, i) => {
    const e = band.t[i] - DATA.vert[k + i].l;
    return [budgetLabel(b), (e >= 0 ? '+' : '') + num(e, 4)] as const;
  });
  return <Widget
    hint={en ? "Choose the approach and the number of budgets in the fit. Five budgets give the preregistered prediction. With three or four, the remaining budgets provide forward validation." : "Elige el enfoque y cuántos presupuestos entran en el ajuste. Con cinco tienes la predicción registrada; con tres o cuatro, los presupuestos que sobran hacen de validación hacia adelante."}
    onReset={() => { setMethod('parametrico'); setCut('5'); setOthers(true); }}
    controls={<>
      <Segmented label={en ? "Approach" : "Enfoque"} value={method} onChange={setMethod} options={[
        { value: 'envolvente', label: en ? 'Envelope' : 'Envolvente' }, { value: 'perfiles', label: (en ? "Profiles" : "Perfiles") }, { value: 'parametrico', label: (en ? "Surface" : "Superficie") }
      ]} />
      <Segmented label={en ? "Budgets in the fit" : "Presupuestos en el ajuste"} value={cut} onChange={setCut} options={[
        { value: '3', label: '3' }, { value: '4', label: '4' }, { value: '5', label: (en ? "5 (preregistered)" : "5 (registro)") }
      ]} />
      <Toggle label={en ? "Show the other approaches" : "Mostrar los otros enfoques"} checked={others} onChange={setOthers} />
    </>}
    readouts={<>
      <Readout label={k === 5 ? (en ? "Preregistered prediction" : "Predicción registrada") : (en ? "Prediction using " : "Predicción con ") + k + (en ? " budgets" : " presupuestos")} value={num(pred, 4)} color={COLOR[method]} emphasis />
      <Readout label={en ? "Predictive interval, 5th to 95th percentile" : "Intervalo predictivo 5 a 95"} value={num(lo, 4) + (en ? " to " : " a ") + num(hi, 4)} />
      <Readout label={en ? "Observed (mean of 3 seeds)" : "Observada (media de 3 semillas)"} value={num(y, 4)} color="var(--viz-2)" />
      <Readout label="Error Ŷ − Y" value={(err >= 0 ? '+' : '') + num(err, 4)} />
      <Readout label={(en ? "Criterion |Y − Ŷ| ≤ " : "Criterio |Y − Ŷ| ≤ ") + TOL} value={Math.abs(err) <= TOL ? (en ? "meets" : "cumple") : (en ? "misses" : "no cumple")} />
      <Readout label={en ? "Y within the interval" : "Y dentro del intervalo"} value={lo <= y && y <= hi ? (en ? "yes" : "sí") : (en ? "no" : "no")} />
      {devErrors.map(([label, value]) => <Readout key={label} label={(en ? "Error on held-out profile at " : "Error en el perfil reservado de ") + label} value={value} />)}
    </>}>
    <svg viewBox={'0 0 ' + W + ' ' + H} width="100%" role="img" aria-label={en ? "Loss versus compute showing development data, extrapolated prediction with bands, and the held-out run" : "Pérdida frente a presupuesto: datos de desarrollo, predicción extrapolada con bandas y ejecución reservada"} style={{ display: 'block', maxWidth: 680, margin: '0 auto' }}>
      <defs><clipPath id="p14l07-plot"><rect x={left} y={top} width={right - left} height={bottom - top} /></clipPath></defs>
      {[2.3, 2.32, 2.34, 2.37, 2.4, 2.45].map(v => <g key={v}>
        <line x1={left} y1={Y(v)} x2={right} y2={Y(v)} stroke="var(--grid)" />
        <text x={left - 6} y={Y(v) + 4} textAnchor="end" fill="var(--ink-2)" fontSize="12">{num(v, 2)}</text>
      </g>)}
      {[11, 12, 13].map(e => <g key={e}>
        <line x1={X(e)} y1={top} x2={X(e)} y2={bottom} stroke="var(--grid)" />
        <text x={X(e)} y={bottom + 17} textAnchor="middle" fill="var(--ink-2)" fontSize="12">{'10' + SUP[e]}</text>
      </g>)}
      <line x1={left} y1={bottom} x2={right} y2={bottom} stroke="var(--axis)" />
      <line x1={left} y1={top} x2={left} y2={bottom} stroke="var(--axis)" />
      <g clipPath="url(#p14l07-plot)">
        <path d={area(band.p5, band.p95)} fill={COLOR[method]} opacity="0.16" />
        <path d={area(band.m5, band.m95)} fill={COLOR[method]} opacity="0.32" />
        {others && (Object.keys(COLOR) as Method[]).filter(m => m !== method).map(m =>
          <path key={m} d={line(DATA.cuts[cut][m].mid)} fill="none" stroke={COLOR[m]} strokeWidth="1.5" strokeDasharray="5 4" />)}
        <path d={line(band.mid)} fill="none" stroke={COLOR[method]} strokeWidth="2.2" />
      </g>
      <line x1={X(boundary)} y1={top} x2={X(boundary)} y2={bottom} stroke="var(--ink-3)" strokeDasharray="3 3" />
      <text x={X(boundary) + 4} y={top + 10} fill="var(--ink-3)" fontSize="10">{en ? "end of fit" : "fin del ajuste"}</text>
      {DATA.dev.map((p, i) => <circle key={i} cx={X(p.x)} cy={Y(p.l)} r="1.8" fill="var(--ink-3)" opacity="0.55" />)}
      {DATA.vert.map((p, i) => i < k
        ? <circle key={i} cx={X(p.x)} cy={Y(p.l)} r="3.6" fill="var(--ink)" />
        : <circle key={i} cx={X(p.x)} cy={Y(p.l)} r="3.6" fill="var(--surface)" stroke="var(--ink)" strokeWidth="1.5" />)}
      {band.t.map((t, i) => {
        const x = i < last ? Math.log10(reserved[i]) : DATA.obs.x;
        return <g key={i}>
          <line x1={X(x)} y1={Y(band.t5[i])} x2={X(x)} y2={Y(band.t95[i])} stroke={COLOR[method]} strokeWidth="3" opacity="0.8" />
          <line x1={X(x) - 6} y1={Y(t)} x2={X(x) + 6} y2={Y(t)} stroke={COLOR[method]} strokeWidth="2" />
        </g>;
      })}
      <circle cx={X(DATA.obs.x)} cy={Y(y)} r="5" fill="var(--viz-2)" stroke="var(--surface)" strokeWidth="1.5" />
      <text x={(left + right) / 2} y={H - 6} textAnchor="middle" fill="var(--ink-2)" fontSize="12">{en ? "Compute budget C in FLOPs (log scale)" : "Presupuesto C en FLOPs (escala logarítmica)"}</text>
      <text x={8} y={13} fill="var(--ink-2)" fontSize="12">{en ? "Loss in nats (log scale of L − 2.2497)" : "Pérdida en nats (escala logarítmica de L − 2.2497)"}</text>
    </svg>
    <Legend items={[
      { label: names[method] + (en ? ": bootstrap median" : ": mediana del bootstrap"), color: COLOR[method] },
      { label: (en ? "Mean band (dark) and prediction band (light), 5th–95th percentiles" : "Banda de la media (oscura) y predictiva (clara), 5 a 95"), color: COLOR[method], kind: 'area' },
      ...(others ? (Object.keys(COLOR) as Method[]).filter(m => m !== method).map(m => ({ label: names[m], color: COLOR[m], kind: 'dash' as const })) : []),
      { label: (en ? "Profile minimum (filled: fitted; hollow: held out)" : "Mínimo de cada perfil (relleno: en el ajuste; hueco: reservado)"), color: 'var(--ink)', kind: 'dot' },
      { label: (en ? "Held-out run at 8·10¹² FLOPs" : "Ejecución reservada a 8·10¹² FLOPs"), color: 'var(--viz-2)', kind: 'dot' },
    ]} />
  </Widget>;
}
