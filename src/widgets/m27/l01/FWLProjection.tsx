import { useMemo, useState } from 'react';
import { Button, Legend, Player, Plot, Readout, Slider, Widget, num, r2, rng, usePlot, useStepper, useThemeTokens, type Vec3 } from '@/widgets/kit';
import { Label3D, Points3D, Scene3D, Surface } from '@/widgets/kit/Scene3D';

const N = 90;
const SEED = 2701;
const B1 = 1.8, B2 = 1.2, INTERCEPT = 1, NOISE = 0.6;
const dot = (a: number[], b: number[]) => a.reduce((sum, value, i) => sum + value * b[i], 0);
const mean = (a: number[]) => a.reduce((sum, value) => sum + value, 0) / a.length;

/** Centra y quita las proyecciones sobre vectores previamente ortogonales. */
function orthogonalUnit(values: number[], basis: number[][]): number[] {
  const m = mean(values);
  let v = values.map((value) => value - m);
  for (const b of basis) {
    const factor = dot(v, b) / dot(b, b);
    v = v.map((value, i) => value - factor * b[i]);
  }
  const norm = Math.sqrt(dot(v, v) / N);
  if (norm < 1e-12) throw new Error('La muestra no determina una dirección residual.');
  return v.map((value) => value / norm);
}

export function calculateFWL(seed: number, rho: number) {
  const random = rng(seed);
  const normals = () => Array.from({ length: N }, () => random.normal());
  const x2 = orthogonalUnit(normals(), []);
  const z = orthogonalUnit(normals(), [x2]);
  const error = orthogonalUnit(normals(), [x2, z]);
  const x1 = x2.map((value, i) => rho * value + Math.sqrt(1 - rho * rho) * z[i]);
  const y = x1.map((value, i) => INTERCEPT + B1 * value + B2 * x2[i] + NOISE * error[i]);
  const c1 = mean(x1), c2 = mean(x2), cy = mean(y);
  const xx1 = x1.map((v) => v - c1), xx2 = x2.map((v) => v - c2), yy = y.map((v) => v - cy);
  const s11 = dot(xx1, xx1), s22 = dot(xx2, xx2), s12 = dot(xx1, xx2);
  const s1y = dot(xx1, yy), s2y = dot(xx2, yy);
  const determinant = s11 * s22 - s12 * s12;
  const beta1 = (s1y * s22 - s2y * s12) / determinant;
  const beta2 = (s2y * s11 - s1y * s12) / determinant;
  const intercept = cy - beta1 * c1 - beta2 * c2;
  const fittedX = x2.map((v) => c1 + s12 / s22 * (v - c2));
  const fittedY = x2.map((v) => cy + s2y / s22 * (v - c2));
  const rx = x1.map((v, i) => v - fittedX[i]);
  const ry = y.map((v, i) => v - fittedY[i]);
  const denom = dot(rx, rx), fwl = dot(rx, ry) / denom;
  const residuals = y.map((v, i) => v - intercept - beta1 * x1[i] - beta2 * x2[i]);
  const standardError = Math.sqrt(dot(residuals, residuals) / (N - 3) / denom);
  return { x1, x2, y, rx, ry, fittedX, fittedY, beta1, beta2, intercept, fwl,
    rho: s12 / Math.sqrt(s11 * s22), residualRms: Math.sqrt(denom / N), standardError };
}
type Data = ReturnType<typeof calculateFWL>;

function ResidualChart({ data }: { data: Data }) {
  const { sx, sy } = usePlot();
  const extent = Math.max(...data.rx.map(Math.abs), 0.05);
  return <g>
    {data.rx.map((x, i) => <circle key={i} cx={r2(sx(x))} cy={r2(sy(data.ry[i]))} r={2.6} fill="var(--viz-1)" opacity={0.72} />)}
    <line x1={r2(sx(-extent))} y1={r2(sy(-data.fwl * extent))} x2={r2(sx(extent))} y2={r2(sy(data.fwl * extent))} stroke="var(--viz-2)" strokeWidth={2.4} />
  </g>;
}

function Scene({ data, alpha, english }: { data: Data; alpha: number; english: boolean }) {
  const colors = useThemeTokens();
  const points = data.x1.map((value, i) => [value - alpha * data.fittedX[i], data.x2[i],
    .5 * (data.y[i] - alpha * data.fittedY[i])] as Vec3);
  const surface = (x: number, z: number) => .5 * (data.beta1 * x + (1-alpha) * (data.intercept + data.beta2*z));
  return <Scene3D height={320} camera={[9, -12, 8]} extent={4} axes axisLabels={false} ariaLabel={english ? "Point cloud and fitted plane. Progress subtracts projections on the control." : "Nube de observaciones y plano ajustado. El progreso resta las proyecciones sobre el control."}>
    <Points3D points={points} color={colors.viz[0]} size={0.07} />
    <Surface f={surface} x={[-2.7, 2.7]} y={[-2.7, 2.7]} resolution={12} opacity={0.32} />
    <Label3D at={[4.5, 0, 0]} text={alpha === 1 ? (english ? 'x₁ residual' : 'residuo x₁') : (english ? 'transformed x₁' : 'x₁ transformada')} />
    <Label3D at={[0, 4.5, 0]} text="x₂" />
    <Label3D at={[0, 0, 4.5]} text={english ? "transformed y × 0.5" : "y transformada × 0,5"} />
  </Scene3D>;
}

export default function FWLProjection({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const english = locale === 'en';
  const [rho, setRho] = useState(0.6);
  const [seed, setSeed] = useState(SEED);
  const player = useStepper(21, { interval: 120 });
  const alpha = player.step / 20;
  const data = useMemo(() => calculateFWL(seed, rho), [seed, rho]);
  const boundX = Math.max(3.5, 1.08 * Math.max(...data.rx.map(Math.abs)));
  const boundY = Math.max(7, 1.08 * Math.max(...data.ry.map(Math.abs)));
  const paragraph = { color: 'var(--ink-2)', fontSize: 'var(--text-sm)', margin: '0.55rem 0' };
  return <Widget layout="bottom" hint={english ? "Change the correlation and play the transformation; rotate the cloud with a mouse or finger." : "Mueve la correlación y reproduce la transformación; gira la nube con el ratón o el dedo."}
    onReset={() => { setRho(0.6); setSeed(SEED); player.reset(); }}
    controls={<>
      <Slider label={english ? "Sample correlation between x₁ and x₂" : "Correlación muestral entre x₁ y x₂"} value={rho} min={-0.98} max={0.98} step={0.02} onChange={setRho} format={(v) => num(v, 2)} />
      <Player stepper={player} label={(step) => english ? `${Math.round(step * 5)}% residualized` : `${Math.round(step * 5)} % residualizado`} />
      <Button onClick={() => { setSeed((value) => value + 1); player.reset(); }}>{english ? 'New sample' : 'Nueva muestra'}</Button>
    </>}
    readouts={<>
      <Readout label={english ? "Observed correlation" : "Correlación observada"} value={num(data.rho, 3)} />
      <Readout label={english ? "Residual x₁ deviation" : "Desviación de x₁ residual"} value={num(data.residualRms, 3)} />
      <Readout label={english ? "Multiple-regression slope" : "Pendiente múltiple"} value={num(data.beta1, 4)} />
      <Readout label={english ? "FWL slope" : "Pendiente FWL"} value={num(data.fwl, 4)} emphasis />
      <Readout label={english ? "Numerical difference" : "Diferencia numérica"} value={Math.abs(data.fwl - data.beta1) < 1e-10 ? '< 10⁻¹⁰' : num(Math.abs(data.fwl - data.beta1), 8)} />
      <Readout label={english ? "Classical slope standard error" : "EE clásico de la pendiente"} value={num(data.standardError, 4)} />
      <Readout label={english ? "Seed" : "Semilla"} value={String(seed)} />
    </>}>
    <p style={paragraph}>{english ? <> The plane fits the {N} points. During playback, the portions explained by the constant and x₂ are progressively subtracted from x₁ and y; the scene’s vertical scale is multiplied by 0.5 for visibility.</> : <> El plano se ajusta a los {N} puntos. Al reproducir, se resta progresivamente de x₁ y de y lo que explica la constante y x₂; la escala vertical de la escena se multiplica por 0,5 para facilitar la vista.</>}</p>
    <Scene data={data} alpha={alpha} english={english} />
    <p style={paragraph}>{english ? "The residual-plane cloud is fixed for the chosen correlation. Its line has exactly the partial slope of the multiple fit: each point is an observation after removing the projection of both variables on [1, x₂]." : <> La nube en el plano residual es fija para la correlación elegida. Su recta tiene exactamente la pendiente parcial del ajuste múltiple: cada punto representa una observación después de retirar la proyección de ambas variables sobre [1, x₂].</>}</p>
    <Plot x={[-boundX, boundX]} y={[-boundY, boundY]} equal={false} height={240} xLabel={english ? "Residual x₁" : "Residuo de x₁"} yLabel={english ? "Residual y" : "Residuo de y"} margin={{ left: 45, bottom: 36, right: 12, top: 10 }} ariaLabel={english ? "Residual scatter and FWL slope line" : "Dispersión residual y recta de pendiente FWL"}>
      <ResidualChart data={data} />
    </Plot>
    <Legend items={[{ label: english ? 'Observations' : 'Observaciones', color: 'var(--viz-1)', kind: 'dot' }, { label: english ? 'Residual line' : 'Recta residual', color: 'var(--viz-2)' }]} />
    <p style={paragraph}>{english ? "Synthetic construction: x₂, z and ε are centered, sample-orthogonalized normal vectors. Then x₁=ρx₂+√(1−ρ²)z and y=1+1.8x₁+1.2x₂+0.6ε. This fixes correlation exactly and isolates the geometry; the errors are not an iid sample." : <> Construcción sintética: x₂, z y ε son vectores normales centrados y ortogonalizados en la muestra. Después x₁=ρx₂+√(1−ρ²)z e y=1+1,8x₁+1,2x₂+0,6ε. Esta construcción fija exactamente la correlación y aísla la geometría; no es una muestra iid de errores.</>}</p>
    <p style={paragraph}>{english ? <> The animation transforms components obtained by projecting vectors of {N} observations; it does not project individual 3D points onto a plane. As |ρ| approaches 1, less residual variation remains in x₁ and the classical standard error grows. Its inferential interpretation assumes homoskedastic errors; this figure does not demonstrate coverage or causality.</> : <> La animación transforma componentes obtenidas proyectando vectores de {N} observaciones, no proyecta individualmente puntos 3D sobre un plano. Cuando |ρ| se acerca a 1 queda menos variación residual en x₁ y crece el EE clásico. La fórmula de ese EE supone errores homocedásticos para interpretación inferencial; esta figura no demuestra cobertura ni causalidad.</>}</p>
  </Widget>;
}
