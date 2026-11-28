import type { Locale } from '@/lib/i18n';
import { useEffect, useMemo, useState } from 'react';
import { LineChart, Slider, Widget, num, type Series } from '@/widgets/kit';

const SIGMA = 0.85;
const STEP = 0.02;
const LEFT = -12;
const COUNT = 1200;
const density = (x: number, mean: number) => Math.exp(-0.5 * ((x - mean) / SIGMA) ** 2) / (SIGMA * Math.sqrt(2 * Math.PI));

function evaluate(realMean: number, fakeMean: number) {
  let js = 0;
  for (let i = 0; i < COUNT; i++) {
    const x = LEFT + (i + 0.5) * STEP;
    const p = density(x, realMean);
    const q = density(x, fakeMean);
    js += 0.5 * (p * Math.log(2 * p / (p + q)) + q * Math.log(2 * q / (p + q))) * STEP;
  }
  return { js, game: 2 * js - Math.log(4) };
}

/** Muestra el discriminador óptimo de dos gaussianas y el valor del juego ideal. */
export default function OptimalDiscriminator({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [realMean, setRealMean] = useState(-1);
  const [fakeMean, setFakeMean] = useState(1);
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const result = useMemo(() => evaluate(realMean, fakeMean), [realMean, fakeMean]);
  const series = useMemo(() => {
    const points = Array.from({ length: 401 }, (_, i) => -7 + i * 14 / 400);
    const densities: Series[] = [
      { name: (en ? "Data p" : "Datos p"), color: 'var(--viz-1)', points: points.map(x => [x, density(x, realMean)]) },
      { name: (en ? "Generator q" : "Generador q"), color: 'var(--viz-2)', points: points.map(x => [x, density(x, fakeMean)]) },
    ];
    const discriminator: Series[] = [{
      name: (en ? "Optimal D" : "D óptimo"), color: 'var(--viz-3)', points: points.map(x => {
        const p = density(x, realMean);
        const q = density(x, fakeMean);
        return [x, p / (p + q)];
      }),
    }];
    return { densities, discriminator };
  }, [realMean, fakeMean, en]);

  return <Widget locale={locale}
    hint={en ? "Separate the means and see the discriminator approach perfect classification as JSD approaches its limit." : "Separa las medias y observa cómo el discriminador clasifica casi perfectamente y la JSD se aproxima a su límite."}
    layout="bottom"
    onReset={() => { setRealMean(-1); setFakeMean(1); }}
    controls={<>
      <Slider label={en ? "Data mean" : "Media de los datos"} value={realMean} min={-3} max={3} step={0.1} onChange={setRealMean} />
      <Slider label={en ? "Generator mean" : "Media del generador"} value={fakeMean} min={-3} max={3} step={0.1} onChange={setFakeMean} />
    </>}
    readouts={<>
      <div><span style={{ color: 'var(--ink-2)' }}>{en ? "Approximate JSD" : "JSD aproximada"}</span><br /><strong>{num(result.js, 4)} nats</strong></div>
      <div><span style={{ color: 'var(--ink-2)' }}>{en ? "Game value" : "Valor del juego"}</span><br /><strong>{num(result.game, 4)} nats</strong></div>
      <div><span style={{ color: 'var(--ink-2)' }}>{en ? "JSD limit" : "Límite de la JSD"}</span><br /><strong>{num(Math.log(2), 4)} nats</strong></div>
    </>}
  >
    <div style={{ minWidth: 0 }}>
      <p style={{ margin: '0 0 0.6rem', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{en ? "Two Gaussian densities with standard deviation 0.85. Move their means independently." : "Dos densidades gaussianas con desviación 0,85. Desplaza sus medias de forma independiente."}</p>
      {mounted ? <>
        <LineChart series={series.densities} x={{ label: 'x', domain: [-7, 7] }} y={{ label: (en ? "Density" : "Densidad"), domain: [0, 0.5] }} height={210} endDots={false} hover={false} />
        <div style={{ marginTop: '0.8rem' }}>
          <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)', margin: '0 0 0.25rem' }}>D*(x) = p(x) / [p(x) + q(x)]</p>
          <LineChart series={series.discriminator} x={{ label: 'x', domain: [-7, 7] }} y={{ label: 'D*(x)', domain: [0, 1] }} height={210} endDots={false} hover={false} />
        </div>
      </> : <div style={{ minHeight: 440 }} />}
      <p style={{ margin: '0.5rem 0 0', color: 'var(--ink-2)', fontSize: 'var(--text-xs)' }}>
        {en ? "JSD uses natural logs and midpoint quadrature on [−12, 12] with step 0.02. The displayed value 2 JSD − log 4 assumes an optimized discriminator of unlimited capacity and equal weights for both classes. These Gaussian densities are positive everywhere, so JSD approaches log 2 only as separation grows without bound. Outside the union of the supports, the objective would leave D* undetermined." : "JSD se calcula con logaritmos naturales y cuadratura de puntos medios en [−12, 12], paso 0,02. El valor mostrado es 2 JSD − log 4 para un discriminador de capacidad ilimitada optimizado con pesos iguales para ambas clases. Estas gaussianas tienen densidad positiva en todo punto: al separarlas la JSD se aproxima a log 2, pero no lo alcanza a distancia finita. Fuera de la unión de soportes, D* no queda determinado por el objetivo; aquí no ocurre."}
      </p>
    </div>
  </Widget>;
}
