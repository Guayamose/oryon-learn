import { useRef, useState, type PointerEvent } from 'react';
import { Legend, Player, Readout, Slider, Widget, num, r2, useStepper } from '@/widgets/kit';

type Vec = [number, number];
const X: Vec = [1, 0.6], Y: Vec = [1.4, 2];
const dot = (u: Vec, v: Vec) => u[0] * v[0] + u[1] * v[1];
const scale = (u: Vec, k: number): Vec => [u[0] * k, u[1] * k];
const sub = (u: Vec, v: Vec): Vec => [u[0] - v[0], u[1] - v[1]];
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const p = { color: 'var(--ink-2)', fontSize: 'var(--text-sm)', margin: '0.6rem 0' };

/** T = R diag(d1,d2) Rᵀ, con ejes principales girados θ. */
function apply(u: Vec, theta: number, d1: number, d2: number): Vec {
  const c = Math.cos(theta), s = Math.sin(theta);
  const z1 = c * u[0] + s * u[1], z2 = -s * u[0] + c * u[1];
  return [c * d1 * z1 - s * d2 * z2, s * d1 * z1 + c * d2 * z2];
}

export function whiteningGeometry(a: number, b: number, degrees: number, progress: number) {
  const theta = degrees * Math.PI / 180;
  const d1 = 1 - progress + progress / a, d2 = 1 - progress + progress / b;
  const tx = apply(X, theta, d1, d2), ty = apply(Y, theta, d1, d2);
  const beta = dot(tx, ty) / dot(tx, tx);
  const originalFit = scale(X, beta), transformedFit = scale(tx, beta);
  const originalResidual = sub(Y, originalFit), transformedResidual = sub(ty, transformedFit);
  const glsX = apply(X, theta, 1 / a, 1 / b), glsY = apply(Y, theta, 1 / a, 1 / b);
  return { tx, ty, beta, originalFit, transformedFit, originalResidual, transformedResidual,
    betaOls: dot(X, Y) / dot(X, X), betaGls: dot(glsX, glsY) / dot(glsX, glsX),
    metricOrthogonality: dot(tx, transformedResidual), euclideanResidual: dot(X, originalResidual),
    axis1: a * d1, axis2: b * d2 };
}

function Projection({ x, y, fit, title, alpha, english }: { x: Vec; y: Vec; fit: Vec; title: string; alpha: string; english: boolean }) {
  const cx = 180, cy = 150, sc = 24;
  const px = (v: Vec) => r2(cx + sc * v[0]), py = (v: Vec) => r2(cy - sc * v[1]);
  const unit = scale(x, 5.3 / Math.sqrt(dot(x, x)));
  const minus = scale(unit, -1);
  return <div>
    <strong style={{ fontSize: 'var(--text-sm)' }}>{title}</strong>
    <svg viewBox="0 0 360 300" role="img" aria-label={`${title}, ${alpha}`} style={{ width: '100%', maxWidth: 360, height: 'auto', display: 'block', margin: 'auto' }}>
      <line x1="45" x2="315" y1={cy} y2={cy} stroke="var(--axis)" />
      <line x1={cx} x2={cx} y1="18" y2="282" stroke="var(--axis)" />
      <line x1={px(minus)} y1={py(minus)} x2={px(unit)} y2={py(unit)} stroke="var(--viz-2)" strokeWidth="2.5" />
      <line x1={px(fit)} y1={py(fit)} x2={px(y)} y2={py(y)} stroke="var(--viz-3)" strokeWidth="2" strokeDasharray="5 4" />
      <circle cx={px(y)} cy={py(y)} r="5" fill="var(--viz-1)" />
      <circle cx={px(fit)} cy={py(fit)} r="5" fill="var(--viz-2)" />
      <text x={r2(px(y) + 9)} y={r2(py(y) - 8)} fontSize="12" fill="var(--ink)">y</text>
      <text x={r2(px(fit) + 9)} y={r2(py(fit) + 15)} fontSize="12" fill="var(--ink)">{english ? 'fit' : 'ajuste'}</text>
      <text x="315" y="170" textAnchor="end" fontSize="11" fill="var(--ink-2)">{english ? 'observation 1' : 'observación 1'}</text>
      <text x="187" y="26" fontSize="11" fill="var(--ink-2)">obs. 2</text>
    </svg>
  </div>;
}

export default function GLSWhiteningEllipse({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const english = locale === 'en';
  const [a, setA] = useState(2);
  const [b, setB] = useState(0.65);
  const [degrees, setDegrees] = useState(34);
  const player = useStepper(41, { interval: 80 });
  const drag = useRef<'a' | 'b' | null>(null);
  const progress = player.step / 40;
  const data = whiteningGeometry(a, b, degrees, progress);
  const theta = degrees * Math.PI / 180;
  const ax: Vec = [a * Math.cos(theta), a * Math.sin(theta)];
  const bx: Vec = [-b * Math.sin(theta), b * Math.cos(theta)];
  const cx = 180, cy = 150, sc = 46;
  const px = (u: Vec) => r2(cx + sc * u[0]), py = (u: Vec) => r2(cy - sc * u[1]);
  const move = (event: PointerEvent<SVGSVGElement>) => {
    if (!drag.current) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const dx = ((event.clientX - rect.left) * 360 / rect.width - cx) / sc;
    const dy = (cy - (event.clientY - rect.top) * 300 / rect.height) / sc;
    const radius = Math.round(clamp(Math.hypot(dx, dy), .5, 2.5) * 20) / 20;
    if (drag.current === 'a') setA(radius); else setB(radius);
    if (Math.hypot(dx, dy) > .15) {
      let angle = Math.atan2(dy, dx) * 180 / Math.PI - (drag.current === 'b' ? 90 : 0);
      angle = ((angle + 180) % 360 + 360) % 360 - 180;
      setDegrees(Math.round(angle));
    }
  };
  return <Widget layout="bottom" hint={english ? "Drag the ends of the grey ellipse or use the sliders; play the transformation." : "Arrastra los extremos de la elipse gris o usa los deslizadores; reproduce la transformación."}
    onReset={() => { setA(2); setB(.65); setDegrees(34); player.reset(); }}
    controls={<>
      <Slider label={english ? "Semiaxis a" : "Semieje a"} value={a} min={.5} max={2.5} step={.05} onChange={setA} format={v => num(v, 2)} />
      <Slider label={english ? "Semiaxis b" : "Semieje b"} value={b} min={.5} max={2.5} step={.05} onChange={setB} format={v => num(v, 2)} />
      <Slider label={english ? "Axis angle, degrees" : "Ángulo de los ejes, grados"} value={degrees} min={-180} max={180} step={1} onChange={setDegrees} format={v => `${v}°`} />
      <Player stepper={player} label={step => english ? `${Math.round(100 * step / 40)}% whitened` : `${Math.round(100 * step / 40)} % blanqueado`} />
    </>}
    readouts={<>
      <Readout label={english ? "OLS slope" : "Pendiente OLS"} value={num(data.betaOls, 3)} />
      <Readout label={english ? "Current slope" : "Pendiente actual"} value={num(data.beta, 3)} emphasis />
      <Readout label={english ? "Final GLS slope" : "Pendiente GLS final"} value={num(data.betaGls, 3)} />
      <Readout label={english ? "Product in current metric" : "Producto en métrica actual"} value={Math.abs(data.metricOrthogonality) < 1e-10 ? '≈ 0' : num(data.metricOrthogonality, 4)} />
      <Readout label={english ? "Original Euclidean product" : "Producto euclídeo original"} value={num(data.euclideanResidual, 3)} />
    </>}>
    <p style={p}>{english ? "The ellipse represents joint error covariance for two observations. Its semiaxes are principal standard deviations, not a confidence interval. Grey points control the original covariance; the colored ellipse shows the transformation in progress." : <> La elipse representa la covarianza conjunta de los errores de dos observaciones. Sus semiejes son desviaciones estándar principales, no un intervalo de confianza. Los puntos grises controlan la covarianza original; la elipse de color muestra la transformación en curso.</>}</p>
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 255px), 1fr))', gap: '0.6rem' }}>
      <div>
        <strong style={{ fontSize: 'var(--text-sm)' }}>{english ? 'Error covariance' : 'Covarianza de los errores'}</strong>
        <svg viewBox="0 0 360 300" role="img" aria-label={english ? "Original and transformed ellipses; grey endpoints can be dragged." : "Elipse original y elipse transformada; los extremos grises se pueden arrastrar."} style={{ width: '100%', maxWidth: 360, height: 'auto', display: 'block', margin: 'auto', touchAction: 'none' }}
          onPointerDown={event => { const target = event.target as SVGElement; const handle = target.getAttribute('data-axis'); if (handle === 'a' || handle === 'b') { drag.current = handle; event.currentTarget.setPointerCapture(event.pointerId); } }}
          onPointerMove={event => { if (event.currentTarget.hasPointerCapture(event.pointerId)) move(event); }}
          onPointerUp={event => { drag.current = null; if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId); }}
          onPointerCancel={() => { drag.current = null; }}>
          <line x1="40" x2="320" y1={cy} y2={cy} stroke="var(--axis)" />
          <line x1={cx} x2={cx} y1="15" y2="285" stroke="var(--axis)" />
          <ellipse cx={cx} cy={cy} rx={r2(a * sc)} ry={r2(b * sc)} transform={`rotate(${-degrees} ${cx} ${cy})`} fill="none" stroke="var(--ink-3)" strokeWidth="2" strokeDasharray="5 4" />
          <ellipse cx={cx} cy={cy} rx={r2(data.axis1 * sc)} ry={r2(data.axis2 * sc)} transform={`rotate(${-degrees} ${cx} ${cy})`} fill="var(--viz-1)" fillOpacity="0.12" stroke="var(--viz-1)" strokeWidth="2.5" />
          <line x1={cx} y1={cy} x2={px(ax)} y2={py(ax)} stroke="var(--ink-2)" strokeWidth="2" />
          <line x1={cx} y1={cy} x2={px(bx)} y2={py(bx)} stroke="var(--ink-2)" strokeWidth="2" />
          <circle data-axis="a" cx={px(ax)} cy={py(ax)} r="9" fill="var(--ink-2)" stroke="var(--surface)" strokeWidth="2" style={{ cursor: 'grab' }} />
          <circle data-axis="b" cx={px(bx)} cy={py(bx)} r="9" fill="var(--ink-2)" stroke="var(--surface)" strokeWidth="2" style={{ cursor: 'grab' }} />
          <text x={r2(px(ax) + 10)} y={r2(py(ax) - 8)} fontSize="12" fill="var(--ink)">a</text>
          <text x={r2(px(bx) + 10)} y={r2(py(bx) - 8)} fontSize="12" fill="var(--ink)">b</text>
        </svg>
      </div>
      <Projection english={english} x={X} y={Y} fit={data.originalFit} title={english ? "Original space" : "Espacio original"} alpha={english ? "Projection uses the transformed metric." : "La proyección usa la métrica transformada."} />
      <Projection english={english} x={data.tx} y={data.ty} fit={data.transformedFit} title={english ? "Transformed space" : "Espacio transformado"} alpha={english ? "Projection is orthogonal in this geometry." : "La proyección es ortogonal en esta geometría."} />
    </div>
    <Legend items={[{ label: english ? 'Observation y' : 'Observación y', color: 'var(--viz-1)', kind: 'dot' }, { label: english ? 'Line and fit' : 'Recta y ajuste', color: 'var(--viz-2)' }, { label: english ? 'Residual' : 'Residuo', color: 'var(--viz-3)', kind: 'dash' }]} />
    <p style={p}>{english ? "The example fixes x = (1, 0.6) and y = (1.4, 2): each coordinate is an observation and the line contains vectors βx. The transformed projection is perpendicular to its residual; back in original space the projection is usually oblique. With spherical covariance, OLS and GLS coincide." : <> El ejemplo fija x = (1, 0,6) e y = (1,4, 2): cada coordenada corresponde a una observación y la recta contiene los vectores βx. La proyección transformada es perpendicular al residuo; al volver al espacio original, la proyección suele ser oblicua. Si la covarianza es esférica, OLS y GLS coinciden.</>}</p>
    <p style={p}>{english ? "With Ω = R diag(a²,b²) Rᵀ, use T(t) = R diag(1−t+t/a, 1−t+t/b) Rᵀ. At t = 1, T = Ω⁻¹ᐟ² and TΩTᵀ = I. The displayed product is (Tx)ᵀ(Ty−βTx); at the last step it equals xᵀΩ⁻¹(y−βx). Cholesky whitening can rotate the result but gives the same GLS estimate." : <> Con Ω = R diag(a²,b²) Rᵀ, usamos T(t) = R diag(1−t+t/a, 1−t+t/b) Rᵀ. Para t = 1, T = Ω⁻¹ᐟ² y TΩTᵀ = I. El producto mostrado es (Tx)ᵀ(Ty−βTx); en el último paso equivale a xᵀΩ⁻¹(y−βx). Un blanqueado por Cholesky puede girar el resultado, pero produce la misma estimación GLS.</>}</p>
    <p style={p}>{english ? "This construction is geometric, not an empirical sample or a coverage test. GLS efficiency requires Ω to describe covariance correctly and the model assumptions to hold." : <> Esta construcción es geométrica, no una muestra empírica ni una prueba de cobertura. La eficiencia de GLS requiere que Ω describa correctamente la covarianza y que se cumplan las hipótesis del modelo.</>}</p>
  </Widget>;
}
