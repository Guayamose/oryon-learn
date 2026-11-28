import { useId, useMemo, useState, type PointerEvent } from 'react';
import { Readout, Slider, Widget, num, r2, useNarrow } from '@/widgets/kit';

// Trece puntos deterministas y uno desplazable. No son datos observados.
const BASE = Array.from({ length: 13 }, (_, i) => {
  const x = -1 + i / 6;
  return { x, y: 1 + 1.2 * x + 0.25 * Math.sin(3.1 * x) + 0.2 * Math.cos(7 * x) };
});
const mean = (values: number[]) => values.reduce((a, b) => a + b, 0) / values.length;
const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));

export function calculateLeverage(xOut: number, yOut: number) {
  const points = [...BASE, { x: xOut, y: yOut }], n = points.length;
  const mx = mean(points.map(p => p.x)), my = mean(points.map(p => p.y));
  const sxx = points.reduce((s, p) => s + (p.x - mx) ** 2, 0);
  const slope = points.reduce((s, p) => s + (p.x - mx) * (p.y - my), 0) / sxx;
  const intercept = my - slope * mx;
  const residuals = points.map(p => p.y - intercept - slope * p.x);
  const leverage = points.map(p => 1 / n + (p.x - mx) ** 2 / sxx);
  const estimates = [0, 1, 2, 3].map(k => Math.sqrt(points.reduce((sum, p, i) => {
    const oneMinusH = 1 - leverage[i];
    const weight = k === 0 ? 1 : k === 1 ? n / (n - 2) : oneMinusH ** (1 - k);
    return sum + (p.x - mx) ** 2 * residuals[i] ** 2 * weight;
  }, 0) / sxx ** 2));
  return { points, slope, intercept, residuals, leverage, estimates };
}

const X0 = -1.5, X1 = 6.6, Y0 = -2, Y1 = 14;
const top = 16, bottom = 293;
const sy = (y: number) => bottom - (y - Y0) / (Y1 - Y0) * (bottom - top);
const para = { color: 'var(--ink-2)', fontSize: 'var(--text-sm)', margin: '0.55rem 0' };

export default function LeverageHCWeights({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const english = locale === 'en';
  const clipId = useId();
  const narrow = useNarrow();
  const width = narrow ? 360 : 640, left = narrow ? 40 : 52, right = width - 20;
  const sx = (v: number) => left + (v - X0) / (X1 - X0) * (right - left);
  const [x, setX] = useState(4);
  const [y, setY] = useState(12);
  const data = useMemo(() => calculateLeverage(x, y), [x, y]);
  const last = data.points.length - 1;
  const h = data.leverage[last], e = data.residuals[last];
  const maxError = Math.max(...data.estimates) * 1.16;
  const move = (event: PointerEvent<SVGSVGElement>) => {
    if (event.buttons !== 1) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const px = (event.clientX - rect.left) / rect.width * width;
    const py = (event.clientY - rect.top) / rect.height * 330;
    setX(Math.round(clamp(X0 + (px - left) / (right - left) * (X1 - X0), 1.2, 6) * 20) / 20);
    setY(Math.round(clamp(Y0 + (bottom - py) / (bottom - top) * (Y1 - Y0), 4, 12) * 10) / 10);
  };
  return <Widget layout="bottom" hint={english ? "Drag the highlighted point or use the controls to move it." : "Arrastra el punto destacado o usa los controles para moverlo."}
    onReset={() => { setX(4); setY(12); }}
    controls={<>
      <Slider label={english ? "Point horizontal position" : "Posición horizontal del punto"} value={x} min={1.2} max={6} step={0.05} onChange={setX} format={v => num(v, 2)} />
      <Slider label={english ? "Point vertical position" : "Posición vertical del punto"} value={y} min={4} max={12} step={0.1} onChange={setY} format={v => num(v, 1)} />
    </>}
    readouts={<>
      <Readout label={english ? "Leverage hᵢᵢ" : "Apalancamiento hᵢᵢ"} value={num(h, 3)} emphasis />
      <Readout label={english ? "Point residual" : "Residuo del punto"} value={num(e, 3)} />
      <Readout label={english ? "OLS slope" : "Pendiente OLS"} value={num(data.slope, 3)} />
      <Readout label="Factor HC2" value={num(1 / (1 - h), 2)} />
      <Readout label="Factor HC3" value={num(1 / (1 - h) ** 2, 2)} />
    </>}>
    <p style={para}>{english ? "The line is refitted to all 14 points whenever you move the highlighted point. The dotted line is its vertical residual." : <> La recta se reajusta con los 14 puntos cada vez que mueves el punto destacado. La línea punteada es su residuo vertical.</>}</p>
    <svg viewBox={`0 0 ${width} 330`} preserveAspectRatio="none" role="img" aria-label={english ? "Synthetic scatterplot and OLS line. Drag the highlighted point or use the controls to move it." : "Nube sintética y recta OLS. El punto destacado se mueve arrastrándolo o con los controles."} style={{ width: '100%', height: 260, touchAction: 'none', display: 'block' }}
      onPointerDown={event => { const rect = event.currentTarget.getBoundingClientRect(); const px = (event.clientX - rect.left) / rect.width * width; const py = (event.clientY - rect.top) / rect.height * 330; if (Math.abs(px - sx(x)) <= 16 && Math.abs(py - sy(y)) <= 16) { event.currentTarget.setPointerCapture(event.pointerId); move(event); } }} onPointerMove={event => { if (event.currentTarget.hasPointerCapture(event.pointerId)) move(event); }}>
      <defs><clipPath id={clipId}><rect x={left} y={top} width={right - left} height={bottom - top} /></clipPath></defs>
      <line x1={left} y1={bottom} x2={right} y2={bottom} stroke="var(--border)" />
      <line x1={left} y1={top} x2={left} y2={bottom} stroke="var(--border)" />
      {[-1, 0, 2, 4, 6].map(t => <g key={t}><line x1={r2(sx(t))} x2={r2(sx(t))} y1={bottom} y2={bottom + 4} stroke="var(--ink-2)" /><text x={r2(sx(t))} y={bottom + 19} textAnchor="middle" fill="var(--ink-2)" fontSize="12">{t}</text></g>)}
      {[0, 4, 8, 12].map(t => <g key={t}><line x1={left - 4} x2={left} y1={r2(sy(t))} y2={r2(sy(t))} stroke="var(--ink-2)" /><text x={left - 9} y={r2(sy(t) + 4)} textAnchor="end" fill="var(--ink-2)" fontSize="12">{t}</text></g>)}
      <text x={right} y="326" textAnchor="end" fill="var(--ink-2)" fontSize="12">x</text>
      <text x="18" y="20" fill="var(--ink-2)" fontSize="12">y</text>
      <line x1={r2(sx(X0))} y1={r2(sy(data.intercept + data.slope * X0))} x2={r2(sx(X1))} y2={r2(sy(data.intercept + data.slope * X1))} stroke="var(--viz-2)" strokeWidth="2.5" clipPath={`url(#${clipId})`} />
      {data.points.slice(0, -1).map((p, i) => <circle key={i} cx={r2(sx(p.x))} cy={r2(sy(p.y))} r="4" fill="var(--viz-1)" />)}
      <line x1={r2(sx(x))} x2={r2(sx(x))} y1={r2(sy(y))} y2={r2(sy(y - e))} stroke="var(--viz-3)" strokeWidth="2" strokeDasharray="5 4" />
      <circle cx={r2(sx(x))} cy={r2(sy(y))} r="8" fill="var(--viz-3)" stroke="var(--surface)" strokeWidth="2" />
    </svg>
    <p style={para}>{english ? "Slope standard errors: each bar uses all residuals and all leverage values, not just those of the highlighted point." : <> Errores estándar de la pendiente: cada barra usa todos los residuos y todos los apalancamientos, no solo los del punto destacado.</>}</p>
    <div role="img" aria-label={english ? `Slope standard errors: ${data.estimates.map((v, i) => `HC${i} ${num(v, 3)}`).join(', ')}` : `Errores estándar de la pendiente: ${data.estimates.map((v, i) => `HC${i} ${num(v, 3)}`).join(', ')}`}>
      {data.estimates.map((value, i) => <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 8, margin: '9px 0', fontSize: 'var(--text-sm)' }}>
        <span style={{ width: 33, color: 'var(--ink-2)' }}>HC{i}</span>
        <div style={{ width: '65%', height: 21 }}><div style={{ width: `${100 * value / maxError}%`, height: '100%', borderRadius: 3, background: `var(--viz-${i + 1})` }} /></div>
        <span>{num(value, 3)}</span>
      </div>)}
    </div>
    <p style={para}>{english ? "Deterministic synthetic model: xᵢ = −1 + i/6 for i = 0,…,12 and yᵢ = 1 + 1.2xᵢ + 0.25 sin(3.1xᵢ) + 0.2 cos(7xᵢ). You control the fourteenth point. No real sample is shown." : <> Modelo sintético determinista: xᵢ = −1 + i/6 para i = 0,…,12 e yᵢ = 1 + 1,2xᵢ + 0,25 sen(3,1xᵢ) + 0,2 cos(7xᵢ). El decimocuarto punto es el que controlas. No se representa una muestra real.</>}</p>
    <p style={para}>{english ? "HC0 uses eᵢ²; HC1 multiplies it by n/(n−2); HC2 and HC3 divide it by 1−hᵢᵢ and (1−hᵢᵢ)², respectively. With homoskedastic errors and fixed design, E[eᵢ² | X] = σ²(1−hᵢᵢ). These corrections can become very unstable as hᵢᵢ approaches 1." : <> HC0 usa eᵢ²; HC1 lo multiplica por n/(n−2); HC2 y HC3 lo dividen por 1−hᵢᵢ y por (1−hᵢᵢ)², respectivamente. Con errores homocedásticos y diseño fijo, E[eᵢ² | X] = σ²(1−hᵢᵢ). Al acercarse hᵢᵢ a 1 estos ajustes pueden ser muy inestables.</>}</p>
    <p style={para}>{english ? "Greater leverage does not guarantee a smaller residual for every displacement, and HC2 or HC3 do not guarantee corrected bias or coverage in a particular sample. The bars compare uncertainty estimators; they are not the true error." : <> Más apalancamiento no garantiza un residuo menor para cualquier desplazamiento, y HC2 o HC3 no garantizan corregir el sesgo ni la cobertura en una muestra concreta. Las barras comparan estimadores de incertidumbre, no son el error verdadero.</>}</p>
  </Widget>;
}
