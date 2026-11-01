import { useEffect, useState } from 'react';
import { Arrow, Legend, Player, Plot, PointMark, Segmented, Widget, num, useStepper, type Vec2 } from '@/widgets/kit';
import data from './ddpm-short.json';

type Variance = 'posterior' | 'beta';
export default function ReverseProcess2D() {
  const [variance, setVariance] = useState<Variance>('posterior'), [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const player = useStepper(data.T + 1, { interval: 180 });
  const t = data.T - player.step;
  const points = variance === 'posterior' ? data.trajectory_posterior[player.step] : data.trajectory_beta[player.step];
  const estimates = t > 0 ? (variance === 'posterior' ? data.x0_estimates_posterior[player.step] : data.x0_estimates_beta[player.step]) : null;
  const b = t > 0 ? data.beta[t] : 0;
  const appliedVariance = t <= 1 ? 0 : variance === 'beta' ? b : b * (1 - data.alpha_bar[t - 1]) / (1 - data.alpha_bar[t]);
  return <Widget layout="bottom" hint="Reproduce desde t = 100 hasta 0 y compara las dos varianzas con el mismo ruido inicial." onReset={() => { player.reset(); setVariance('posterior'); }}
    controls={<Segmented label="Varianza inversa" value={variance} onChange={setVariance} options={[{ value: 'posterior', label: 'β̃ₜ posterior' }, { value: 'beta', label: 'βₜ' }]} />}
    readouts={<><div><span style={{ color: 'var(--ink-2)' }}>Estado t</span><br /><strong>{t} / {data.T}</strong></div><div><span style={{ color: 'var(--ink-2)' }}>ᾱₜ</span><br /><strong>{num(data.alpha_bar[t], 5)}</strong></div><div><span style={{ color: 'var(--ink-2)' }}>Varianza aplicada al siguiente paso</span><br /><strong>{t === 0 ? 'No hay paso' : num(appliedVariance, 6)}</strong></div></>}
  >
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)', margin: '0 0 .5rem' }}>Los puntos azules son estados de la cadena; los naranjas son las predicciones de x₀ de la red en ese paso. Las flechas muestran ocho pares.</p>
    <div style={{ maxWidth: 520, margin: '0 auto' }}>{mounted ? <Plot x={[-4,4]} y={[-4,4]} height={350} equal xLabel="x₁" yLabel="x₂" ariaLabel="Trayectorias inversas y estimación de x cero">
      {data.reference_test_points.map((p, i) => <PointMark key={`r${i}`} at={p as Vec2} color="var(--ink-3)" r={1.5} />)}
      {estimates && points.slice(0,8).map((p,i) => <Arrow key={`a${i}`} from={p as Vec2} to={estimates[i] as Vec2} color="var(--viz-2)" width={1} />)}
      {estimates?.map((p,i) => <PointMark key={`e${i}`} at={p as Vec2} color="var(--viz-2)" r={2} />)}
      {points.map((p,i) => <PointMark key={`p${i}`} at={p as Vec2} color="var(--viz-1)" r={2.6} />)}
    </Plot> : <div style={{ height:350 }} />}</div>
    <div style={{ margin: '.7rem 0' }}><Player stepper={player} label={step => `t = ${data.T - step}`} /></div>
    <Legend items={[{ label: 'Estados xₜ', color: 'var(--viz-1)' }, { label: 'Estimación x̂₀', color: 'var(--viz-2)' }, { label: 'Espiral de test reservada', color: 'var(--ink-3)' }]} />
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', margin: '.6rem 0 0' }}>Se reproducen las 64 trayectorias guardadas del MLP real del laboratorio, entrenado durante 1800 actualizaciones con 4096 puntos; la referencia gris contiene 256 puntos del test independiente. Ambas opciones comparten la nube inicial (semilla 1730) y el ruido de los pasos (1731). En t = 1 el último paso es determinista para ambas; en t = 0 ya no hay una estimación adicional. Las predicciones no se recortan; los ejes ocultan puntos que salgan de [−4, 4]².</p>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', margin: '.5rem 0 0' }}>La red estima ε y se usa x̂₀ = (xₜ − √(1 − ᾱₜ) ε̂)/√ᾱₜ para calcular la media inversa. Esta ejecución breve sirve para inspeccionar el procedimiento; el aspecto de sus muestras no demuestra que haya aprendido bien la espiral.</p>
  </Widget>;
}
