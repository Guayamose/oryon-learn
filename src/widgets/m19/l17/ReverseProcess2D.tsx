import type { Locale } from '@/lib/i18n';
import { useEffect, useState } from 'react';
import { Arrow, Legend, Player, Plot, PointMark, Segmented, Widget, num, useStepper, type Vec2 } from '@/widgets/kit';
import data from './ddpm-short.json';

type Variance = 'posterior' | 'beta';
export default function ReverseProcess2D({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [variance, setVariance] = useState<Variance>('posterior'), [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const player = useStepper(data.T + 1, { interval: 180 });
  const t = data.T - player.step;
  const points = variance === 'posterior' ? data.trajectory_posterior[player.step] : data.trajectory_beta[player.step];
  const estimates = t > 0 ? (variance === 'posterior' ? data.x0_estimates_posterior[player.step] : data.x0_estimates_beta[player.step]) : null;
  const b = t > 0 ? data.beta[t] : 0;
  const appliedVariance = t <= 1 ? 0 : variance === 'beta' ? b : b * (1 - data.alpha_bar[t - 1]) / (1 - data.alpha_bar[t]);
  return <Widget locale={locale} layout="bottom" hint={en ? "Play from t = 100 down to 0 and compare both variances with the same initial noise." : "Reproduce desde t = 100 hasta 0 y compara las dos varianzas con el mismo ruido inicial."} onReset={() => { player.reset(); setVariance('posterior'); }}
    controls={<Segmented label={en ? "Reverse variance" : "Varianza inversa"} value={variance} onChange={setVariance} options={[{ value: 'posterior', label: (en ? "Posterior β̃ₜ" : 'β̃ₜ posterior') }, { value: 'beta', label: 'βₜ' }]} />}
    readouts={<><div><span style={{ color: 'var(--ink-2)' }}>{en ? "State t" : "Estado t"}</span><br /><strong>{t} / {data.T}</strong></div><div><span style={{ color: 'var(--ink-2)' }}>ᾱₜ</span><br /><strong>{num(data.alpha_bar[t], 5)}</strong></div><div><span style={{ color: 'var(--ink-2)' }}>{en ? "Variance used in the next step" : "Varianza aplicada al siguiente paso"}</span><br /><strong>{t === 0 ? (en ? "No next step" : 'No hay paso') : num(appliedVariance, 6)}</strong></div></>}
  >
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)', margin: '0 0 .5rem' }}>{en ? "Blue points are chain states. Orange points are the network’s predictions of x₀ at that step. Arrows pair eight states and predictions." : "Los puntos azules son estados de la cadena; los naranjas son las predicciones de x₀ de la red en ese paso. Las flechas muestran ocho pares."}</p>
    <div style={{ maxWidth: 520, margin: '0 auto' }}>{mounted ? <Plot x={[-4,4]} y={[-4,4]} height={350} equal xLabel="x₁" yLabel="x₂" ariaLabel={en ? "Reverse trajectories and estimates of x₀" : "Trayectorias inversas y estimación de x cero"}>
      {data.reference_test_points.map((p, i) => <PointMark key={`r${i}`} at={p as Vec2} color="var(--ink-3)" r={1.5} />)}
      {estimates && points.slice(0,8).map((p,i) => <Arrow key={`a${i}`} from={p as Vec2} to={estimates[i] as Vec2} color="var(--viz-2)" width={1} />)}
      {estimates?.map((p,i) => <PointMark key={`e${i}`} at={p as Vec2} color="var(--viz-2)" r={2} />)}
      {points.map((p,i) => <PointMark key={`p${i}`} at={p as Vec2} color="var(--viz-1)" r={2.6} />)}
    </Plot> : <div style={{ height:350 }} />}</div>
    <div style={{ margin: '.7rem 0' }}><Player locale={locale} stepper={player} label={step => `t = ${data.T - step}`} /></div>
    <Legend items={[{ label: (en ? "States xₜ" : 'Estados xₜ'), color: 'var(--viz-1)' }, { label: (en ? "Estimate x̂₀" : 'Estimación x̂₀'), color: 'var(--viz-2)' }, { label: (en ? "Held-out spiral" : 'Espiral de test reservada'), color: 'var(--ink-3)' }]} />
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', margin: '.6rem 0 0' }}>{en ? <>The widget replays 64 stored trajectories from the lab’s MLP, trained for 1,800 updates on 4,096 points. The gray reference plots 256 independent test points. Both options share the initial cloud (seed 1730) and per-step noise (1731). At t = 1 both take a deterministic last step. At t = 0 there is no further estimate. Predictions use their original coordinates, and the axes hide points outside [−4, 4]².</> : <>Se reproducen las 64 trayectorias guardadas del MLP real del laboratorio, entrenado durante 1800 actualizaciones con 4096 puntos; la referencia gris contiene 256 puntos del test independiente. Ambas opciones comparten la nube inicial (semilla 1730) y el ruido de los pasos (1731). En t = 1 el último paso es determinista para ambas; en t = 0 ya no hay una estimación adicional. Las predicciones no se recortan; los ejes ocultan puntos que salgan de [−4, 4]².</>}</p>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', margin: '.5rem 0 0' }}>{en ? <>The network estimates ε. The reverse mean uses x̂₀ = (xₜ − √(1 − ᾱₜ) ε̂)/√ᾱₜ. The short run illustrates the procedure. Sample appearance alone cannot establish how well it learned the spiral.</> : <>La red estima ε y se usa x̂₀ = (xₜ − √(1 − ᾱₜ) ε̂)/√ᾱₜ para calcular la media inversa. Esta ejecución breve sirve para inspeccionar el procedimiento; el aspecto de sus muestras no demuestra que haya aprendido bien la espiral.</>}</p>
  </Widget>;
}
