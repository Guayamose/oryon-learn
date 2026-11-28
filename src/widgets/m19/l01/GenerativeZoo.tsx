import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useMemo, useState } from 'react';
import { Legend, Plot, PointMark, Select, Slider, Widget, rng, type Vec2 } from '@/widgets/kit';

type Family = 'ar' | 'vae' | 'gan' | 'flow' | 'ebm' | 'score' | 'diffusion' | 'fm';
type Access = 'exacta' | 'cota' | 'sin densidad' | 'no normalizada' | 'numérica';

const FAMILIES: Record<Family, { label: string; access: Access; route: string; likelihood: string; cost: (k: number) => string }> = {
  ar: {
    label: 'Autorregresivo', access: 'exacta',
    route: 'Muestrea la primera coordenada; después muestrea la segunda condicionada por la primera.',
    likelihood: 'Producto de condicionales normalizadas. La verosimilitud es exacta si cada condicional es evaluable.',
    cost: () => '2 condicionales secuenciales en este ejemplo 2D',
  },
  vae: {
    label: 'VAE', access: 'cota',
    route: 'Muestrea un latente categórico y después la observación gaussiana condicionada. El paso desde la nube inicial es esquemático.',
    likelihood: 'La densidad marginal integra el latente; el ELBO es una cota, no su valor exacto.',
    cost: () => '1 evaluación del decodificador',
  },
  gan: {
    label: 'GAN', access: 'sin densidad',
    route: 'Transforma tres normales: el signo de la primera escoge el centro y las otras dos aportan ruido gaussiano.',
    likelihood: 'La distribución es implícita: el generador permite muestrear, pero no proporciona en general una densidad evaluable.',
    cost: () => '1 evaluación del generador',
  },
  flow: {
    label: 'Flujo normalizante', access: 'exacta',
    route: 'Un transporte monótono de cuantiles lleva la gaussiana a la mezcla. El avance interpola el mapa inicial con el final, sin aplicar capas secuenciales.',
    likelihood: 'La densidad es exacta si las transformaciones son invertibles y sus log-determinantes son calculables.',
    cost: () => '1 transformación analítica en este ejemplo',
  },
  ebm: {
    label: 'Modelo de energía', access: 'no normalizada',
    route: 'Parte de una posición inicial y aplica pasos de un muestreador que usa el gradiente de energía.',
    likelihood: 'La energía da una densidad sin normalizar; calcular la constante de normalización puede ser intratable.',
    cost: (k) => `${k} evaluaciones del gradiente de energía en esta cadena`,
  },
  score: {
    label: 'Modelo de score', access: 'sin densidad',
    route: 'Desplaza una muestra siguiendo scores estimados, por ejemplo con una cadena de Langevin.',
    likelihood: 'El score por sí solo no da directamente una densidad normalizada.',
    cost: (k) => `${k} evaluaciones de score en esta cadena`,
  },
  diffusion: {
    label: 'Difusión', access: 'cota',
    route: 'Parte de ruido y aplica pasos inversos de denoising hasta obtener una muestra.',
    likelihood: 'Un modelo de difusión discreto admite una cota variacional de la log-verosimilitud; otras formulaciones pueden evaluarla numéricamente.',
    cost: (k) => `${k} evaluaciones del denoiser con un paso por evaluación`,
  },
  fm: {
    label: 'Flow matching', access: 'numérica',
    route: 'Integra un campo de velocidad desde ruido hasta datos con un integrador numérico.',
    likelihood: 'La densidad se puede estimar integrando también el cambio de log-densidad, si se calcula la divergencia del campo.',
    cost: (k) => `${k} evaluaciones del campo con Euler`,
  },
};

const KEYS = Object.keys(FAMILIES) as Family[];
const MAP_LABELS: Record<Family, string> = { ar: 'AR', vae: 'VAE', gan: 'GAN', flow: 'Flujo', ebm: 'Energía', score: 'Score', diffusion: 'Difusión', fm: 'Flow matching' };
const ACCESS: Access[] = ['exacta', 'cota', 'no normalizada', 'sin densidad', 'numérica'];
const COSTS = ['1', '2', 'K'] as const;
function costColumn(family: Family): typeof COSTS[number] {
  return family === 'ar' ? '2' : family === 'vae' || family === 'gan' || family === 'flow' ? '1' : 'K';
}

/** Nube de referencia conocida: mezcla equiprobable N((±2,0), 0.45² I). */
function makeReference(): Vec2[] {
  const random = rng(1931);
  return Array.from({ length: 120 }, () => {
    const center = random.uniform() < 0.5 ? -2 : 2;
    return [center + random.normal(0, 0.45), random.normal(0, 0.45)];
  });
}

const S = 0.45;

// Aproximación de la CDF normal; la inversión por bisección evita depender de librerías externas.
function normalCdf(x: number): number {
  const z = Math.abs(x) / Math.SQRT2;
  const t = 1 / (1 + 0.3275911 * z);
  const erf = 1 - (((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t) * Math.exp(-z * z);
  return 0.5 * (1 + (x < 0 ? -erf : erf));
}
function quantileMixture(u: number): number {
  let lo = -8;
  let hi = 8;
  for (let i = 0; i < 45; i++) {
    const mid = (lo + hi) / 2;
    const cdf = (normalCdf((mid - 2) / S) + normalCdf((mid + 2) / S)) / 2;
    if (cdf < u) lo = mid; else hi = mid;
  }
  return (lo + hi) / 2;
}

// Score de la mezcla con centros (±m, 0) y varianza isotrópica v.
function mixtureScore(x: Vec2, m: number, v: number): Vec2 {
  const posteriorMean = m * Math.tanh((m * x[0]) / v);
  return [(posteriorMean - x[0]) / v, -x[1] / v];
}

/** Procedimientos analíticos de juguete, no redes entrenadas ni resultados empíricos. */
function trajectories(family: Family, steps: number): Vec2[][] {
  const random = rng(9012);
  const total = family === 'ar' ? 2 : family === 'vae' || family === 'gan' ? 1 : steps;
  const frames: Vec2[][] = Array.from({ length: total + 1 }, () => []);
  for (let i = 0; i < 65; i++) {
    let x: Vec2 = [random.normal(), random.normal()];
    const start: Vec2 = [...x];
    frames[0].push(x);
    if (family === 'ar' || family === 'vae' || family === 'gan') {
      const center = family === 'gan' ? (start[0] < 0 ? -2 : 2) : (random.uniform() < 0.5 ? -2 : 2);
      const sample: Vec2 = family === 'gan' ? [center + S * start[1], random.normal(0, S)] : [center + random.normal(0, S), random.normal(0, S)];
      if (family === 'ar') frames[1].push([sample[0], start[1]]);
      frames[total].push(sample);
    } else if (family === 'flow') {
      const endpoint: Vec2 = [quantileMixture(normalCdf(start[0])), S * start[1]];
      for (let j = 1; j <= total; j++) {
        const t = j / total;
        frames[j].push([(1 - t) * start[0] + t * endpoint[0], (1 - t) * start[1] + t * endpoint[1]]);
      }
    } else {
      for (let j = 1; j <= total; j++) {
        if (family === 'ebm' || family === 'score') {
          // Langevin para E=-log p. Cadena corta no equilibrada, sin prometer convergencia.
          const dt = 0.025;
          const s = mixtureScore(x, 2, S * S);
          x = [x[0] + dt * s[0] + Math.sqrt(2 * dt) * random.normal(), x[1] + dt * s[1] + Math.sqrt(2 * dt) * random.normal()];
        } else if (family === 'diffusion') {
          // SDE inversa VP: beta=2, tiempo de 4 a 0, score exacto de la mezcla ruidosa.
          const dt = 4 / total;
          const t = 4 - (j - 1) * dt;
          const alpha = Math.exp(-t);
          const v = alpha * alpha * S * S + 1 - alpha * alpha;
          const s = mixtureScore(x, 2 * alpha, v);
          x = [x[0] + dt * (x[0] + 2 * s[0]) + Math.sqrt(2 * dt) * random.normal(), x[1] + dt * (x[1] + 2 * s[1]) + Math.sqrt(2 * dt) * random.normal()];
        } else {
          // Campo de flow matching exacto para X_t=(1-t)Z+tX, Z normal y X la mezcla.
          const t = (j - 1) / total;
          const v = (1 - t) ** 2 + t * t * S * S;
          const mean = 2 * Math.tanh(2 * t * x[0] / v);
          const c = (t * S * S - (1 - t)) / v;
          const velocity: Vec2 = [mean + c * (x[0] - t * mean), c * x[1]];
          x = [x[0] + velocity[0] / total, x[1] + velocity[1] / total];
        }
        frames[j].push(x);
      }
    }
  }
  return frames;
}

export default function GenerativeZoo({ locale = 'es' }: { locale?: Locale } = {}) {
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

  const [family, setFamily] = useState<Family>('ar');
  const [steps, setSteps] = useState(12);
  const [progress, setProgress] = useState(1);
  const points = useMemo(makeReference, []);
  const frames = useMemo(() => trajectories(family, steps), [family, steps]);
  const frameIndex = Math.round(progress * (frames.length - 1));
  const selected = FAMILIES[family];
  const configurable = ['ebm', 'score', 'diffusion', 'fm'].includes(family);

  return (
    <Widget locale={locale}
      hint={tr("Elige una familia y compara lo que puedes calcular y la ruta de generación. Cambia los pasos de los métodos iterativos.")}
      onReset={() => { setFamily('ar'); setSteps(12); setProgress(1); }}
      controls={<>
        <Select label={tr("Familia")} value={family} onChange={setFamily} options={KEYS.map((value) => ({ value, label: tr(FAMILIES[value].label) }))} />
        {configurable && <Slider label={tr("Pasos del ejemplo")} value={steps} min={8} max={40} step={1} onChange={setSteps} />}
        <Slider label={tr("Avance de la generación")} value={progress} min={0} max={1} step={0.01} onChange={setProgress} format={() => `${frameIndex} / ${frames.length - 1}`} />
      </>}
      readouts={<div style={{ display: 'grid', gap: '0.5rem', minWidth: 0, overflowWrap: 'anywhere', fontSize: 'var(--text-sm)' }}>
        <div><div style={{ color: 'var(--ink-2)' }}>{""}{tr("Acceso habitual")}{""}</div><strong>{tr(selected.access)}</strong></div>
        <div><div style={{ color: 'var(--ink-2)' }}>{""}{tr("Coste de la ruta ilustrada")}{""}</div><strong>{en ? tr(selected.cost(steps)).replace(" evaluaciones del gradiente de energía en esta cadena", " energy-gradient evaluations in this chain").replace(" evaluaciones de score en esta cadena", " score evaluations in this chain").replace(" evaluaciones del denoiser con un paso por evaluación", " denoiser evaluations, one step each").replace(" evaluaciones del campo con Euler", " Euler field evaluations") : selected.cost(steps)}</strong></div>
      </div>}
    >
      <div style={{ padding: '0.25rem', minWidth: 0 }}>
        <div style={{ fontWeight: 650, color: 'var(--ink)', marginBottom: '0.3rem' }}>{""}{tr("Acceso a densidad y coste del procedimiento")}{""}</div>
        <div style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', marginBottom: '0.4rem' }}>{""}{tr("Columnas: evaluaciones o etapas secuenciales en estos ejemplos")}{""}</div>
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(5.1rem, 1.2fr) repeat(3, minmax(0, 1fr))', gap: '0.3rem', alignItems: 'start' }}>
          <span style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)' }}>{""}{tr("Acceso")}{""}</span>
          {COSTS.map((cost) => <span key={cost} style={{ textAlign: 'center', color: 'var(--ink-2)', fontSize: 'var(--text-xs)' }}>{cost === 'K' ? `K = ${steps}` : cost}</span>)}
          {ACCESS.map((access) => (
            <div key={access} style={{ display: 'contents' }}>
              <span style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)' }}>{tr(access)}</span>
              {COSTS.map((cost) => <div key={cost} style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem', minWidth: 0 }}>
                {KEYS.filter((key) => FAMILIES[key].access === access && costColumn(key) === cost).map((key) => (
                  <button key={key} type="button" aria-label={tr(FAMILIES[key].label)} aria-pressed={family === key} onClick={() => setFamily(key)} style={{
                    border: `1px solid ${family === key ? 'var(--accent)' : 'var(--line-strong)'}`,
                    background: family === key ? 'var(--accent)' : 'var(--surface)',
                    color: family === key ? 'var(--on-accent)' : 'var(--ink)', borderRadius: '0.4rem',
                    padding: '0.25rem 0.2rem', cursor: 'pointer', fontSize: 'var(--text-xs)', overflowWrap: 'anywhere',
                  }}>{tr(MAP_LABELS[key])}</button>
                ))}
              </div>)}
            </div>
          ))}
        </div>
        <p style={{ color: 'var(--ink)', fontSize: 'var(--text-sm)', margin: '0.8rem 0 0.3rem' }}><strong>{""}{tr("Ruta:")}{""}</strong> {tr(selected.route)}</p>
        <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)', margin: '0 0 0.6rem' }}>{tr(selected.likelihood)}</p>
        <Legend items={[{ label: tr("Referencia"), color: 'var(--ink-3)', kind: 'dot' }, { label: tr("Procedimiento ilustrativo"), color: 'var(--viz-1)', kind: 'dot' }]} />
        <Plot x={[-4, 4]} y={[-2.5, 2.5]} equal={false} height={220} ariaLabel={tr("Mezcla de referencia de dos gaussianas en el plano")}>
          {points.map((point, i) => <PointMark key={`reference-${i}`} at={point} color="var(--ink-3)" r={1.8} />)}
          {frames[frameIndex].map((point, i) => <PointMark key={`sample-${i}`} at={point} color="var(--viz-1)" r={2.7} />)}
        </Plot>
        <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', margin: '0.4rem 0 0' }}>
          {"\n          "}{tr("AR significa autorregresivo. La referencia es la mezcla equiprobable de gaussianas con centros (±2, 0) y desviación 0.45. Los puntos azules se calculan con procedimientos analíticos ilustrativos, no con redes entrenadas. En GAN el gráfico solo muestra dos de las tres coordenadas del ruido inicial. Las cadenas de Langevin son finitas; difusión y flow matching usan Euler, así que sus resultados son aproximados. Los recuentos describen estas rutas, no tiempos ni costes universales: una evaluación puede costar mucho más que otra.")}{"\n        "}</p>
      </div>
    </Widget>
  );
}
