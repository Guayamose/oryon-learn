import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useMemo, useState } from 'react';
import { Widget, Plot, FunctionGraph, Slider, Segmented, Readout, Legend, Player, useStepper, num } from '@/widgets/kit';

type Objective = 'forward' | 'reverse' | 'js' | 'w1';
type State = { mean: number; logSigma: number; loss: number };

// Cuadratura determinista sobre [-16, 16], paso 0.08. Las dos componentes de p
// tienen desviación 0.55 y medias -3 y 3. q es una única gaussiana.
const DX = 0.08;
const GRID = Array.from({ length: 401 }, (_, i) => -16 + DX * i);
const gaussian = (x: number, mean: number, sigma: number) =>
  Math.exp(-0.5 * ((x - mean) / sigma) ** 2) / (sigma * Math.sqrt(2 * Math.PI));
const target = (x: number) => 0.5 * (gaussian(x, -3, 0.55) + gaussian(x, 3, 0.55));
const P = GRID.map(target);

function lossAndGradient(mean: number, logSigma: number, objective: Objective) {
  const sigma = Math.exp(logSigma);
  let sum = 0;
  let gradMean = 0;
  let gradLog = 0;
  let cdfDifference = 0;
  let cdfGradMean = 0;
  let cdfGradLog = 0;
  for (let i = 0; i < GRID.length; i++) {
    const p = Math.max(P[i], 1e-300);
    const q = Math.max(gaussian(GRID[i], mean, sigma), 1e-300);
    const z = (GRID[i] - mean) / sigma;
    const dm = z / sigma;
    const ds = z * z - 1;
    if (objective === 'forward') {
      sum += p * Math.log(p / q) * DX;
      gradMean -= p * dm * DX;
      gradLog -= p * ds * DX;
    } else if (objective === 'reverse') {
      const ratio = Math.log(q / p);
      sum += q * ratio * DX;
      gradMean += q * dm * (ratio + 1) * DX;
      gradLog += q * ds * (ratio + 1) * DX;
    }
    else if (objective === 'js') {
      const m = (p + q) / 2;
      sum += 0.5 * (p * Math.log(p / m) + q * Math.log(q / m)) * DX;
      const factor = 0.5 * q * Math.log(q / m) * DX;
      gradMean += factor * dm;
      gradLog += factor * ds;
    } else {
      cdfDifference += (p - q) * DX;
      cdfGradMean -= q * dm * DX;
      cdfGradLog -= q * ds * DX;
      sum += Math.abs(cdfDifference) * DX;
      gradMean += Math.sign(cdfDifference) * cdfGradMean * DX;
      gradLog += Math.sign(cdfDifference) * cdfGradLog * DX;
    }
  }
  return { value: sum, gradMean, gradLog };
}

// Gradientes de la cuadratura y búsqueda de paso decreciente. Se conserva la
// trayectoria real del descenso, no un ajuste dibujado a mano. El parámetro
// logSigma garantiza σ > 0; el recorte mantiene válida la cuadratura finita.
function trajectory(objective: Objective, initialMean: number): State[] {
  let mean = initialMean;
  let logSigma = Math.log(1.2);
  let result = lossAndGradient(mean, logSigma, objective);
  let value = result.value;
  const states: State[] = [{ mean, logSigma, loss: value }];
  for (let i = 0; i < 120; i++) {
    const previous = value;
    const gm = result.gradMean;
    const gs = result.gradLog;
    let rate = 0.8;
    for (let trial = 0; trial < 12; trial++) {
      const nextMean = Math.max(-4.5, Math.min(4.5, mean - rate * gm));
      const nextLog = Math.max(Math.log(0.3), Math.min(Math.log(4), logSigma - rate * gs));
      const next = lossAndGradient(nextMean, nextLog, objective);
      if (next.value <= value) {
        mean = nextMean;
        logSigma = nextLog;
        result = next;
        value = next.value;
        break;
      }
      rate *= 0.5;
    }
    states.push({ mean, logSigma, loss: value });
    if (previous - value < 1e-9) {
      while (states.length < 121) states.push({ mean, logSigma, loss: value });
      break;
    }
  }
  return states;
}

/** Compara el ajuste de una gaussiana a una mezcla bimodal por cuatro objetivos. */
export default function DivergenceFit({ locale = 'es' }: { locale?: Locale } = {}) {
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

  const [objective, setObjective] = useState<Objective>('forward');
  const [initialMean, setInitialMean] = useState(1.8);
  const stepper = useStepper(121, { interval: 90, startAtEnd: true });
  const states = useMemo(() => trajectory(objective, initialMean), [objective, initialMean]);
  const current = states[stepper.step];
  const sigma = Math.exp(current.logSigma);
  const resetTrace = () => { stepper.setPlaying(false); stepper.setStep(0); };
  return (
    <Widget locale={locale}
      hint={tr("Cambia la divergencia y reproduce el descenso. Varía la media inicial para explorar mínimos locales.")}
      layout="bottom"
      onReset={() => { setObjective('forward'); setInitialMean(1.8); stepper.setPlaying(false); stepper.setStep(120); }}
      controls={
        <>
          <Segmented label={tr("Objetivo")} value={objective} onChange={(v) => { setObjective(v); resetTrace(); }} options={[
            { value: 'forward', label: tr("KL directa") },
            { value: 'reverse', label: tr("KL inversa") },
            { value: 'js', label: 'JS' },
            { value: 'w1', label: 'W₁' },
          ]} />
          <Slider label={tr("Media inicial de q")} min={-3} max={3} step={0.1} value={initialMean} onChange={(v) => { setInitialMean(v); resetTrace(); }} />
        </>
      }
      readouts={
        <>
          <Readout label={tr("Media de q")} value={num(current.mean, 2)} />
          <Readout label={tr("Desviación de q")} value={num(sigma, 2)} />
          <Readout label={tr("Objetivo aproximado")} value={num(current.loss, 3)} emphasis />
        </>
      }
    >
      <Legend items={[
        { label: tr("Datos p"), color: 'var(--viz-1)', kind: 'line' },
        { label: tr("Gaussiana q"), color: 'var(--viz-2)', kind: 'line' },
      ]} />
      <Plot x={[-7, 7]} y={[0, 0.85]} equal={false} height={260} xLabel="x" yLabel={tr("densidad")} ariaLabel={tr("Densidad bimodal de los datos y gaussiana ajustada")}>
        <FunctionGraph f={target} color="var(--viz-1)" width={2.5} />
        <FunctionGraph f={(x) => gaussian(x, current.mean, sigma)} color="var(--viz-2)" width={2.5} />
      </Plot>
      <div style={{ marginTop: '0.9rem' }}>
        <Player locale={locale} stepper={stepper} label={(step) => `${en ? "Step " : "Paso "}${step} / 120`} />
      </div>
      <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', margin: '0.5rem 0 0' }}>
        {"\n        "}{tr("p es una mezcla equiprobable de gaussianas con medias −3 y 3 y desviación 0.55. El descenso usa cuadratura numérica: su resultado depende de la inicialización y no certifica un óptimo global.")}{"\n      "}</p>
    </Widget>
  );
}
