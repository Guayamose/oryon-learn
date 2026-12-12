import { useMemo, useState } from 'react';
import { Readout, Slider, Widget, num, pct, r2, useNarrow } from '@/widgets/kit';
import { useWidgetLocale } from '@/widgets/kit/locale';
import type { Locale } from '@/lib/i18n';

// Dos secuencias de juguete fijas: no son datos de un corpus ni series aleatorias.
const TRAIN = [1,-1,1,1,-1,-1,1,-1,-1,1,1,1,-1,1,-1,-1,1,1,-1,1,-1,1,1,-1,-1,1,-1,1,1,-1,-1,1];
const VALID = [-1,1,-1,-1,1,1,-1,1,1,-1,1,-1,1,-1,-1,1,1,1,-1,-1,1,-1,1,1,-1,1,-1,-1,1,1,-1,1];
type Params = { w: number; u: number; b: number; v: number; c: number };
const sigmoid = (x: number) => x >= 0 ? 1 / (1 + Math.exp(-x)) : Math.exp(x) / (1 + Math.exp(x));
function forward(x: number[], p: Params): number[] {
  const h = [0];
  for (const value of x) h.push(Math.tanh(p.w * value + p.u * h[h.length - 1] + p.b));
  return h;
}
function metric(x: number[], delay: number, p: Params) {
  const h = forward(x, p);
  let correct = 0, loss = 0, count = 0;
  for (let t = delay; t < x.length; t++) {
    const z = p.v * h[t + 1] + p.c, target = (x[t - delay] + 1) / 2;
    loss += Math.max(z, 0) - z * target + Math.log1p(Math.exp(-Math.abs(z)));
    correct += Number((z >= 0) === (target === 1));
    count++;
  }
  return { loss: loss / count, accuracy: correct / count, count };
}
function experiment(delay: number, interval: number, horizon: number, epochs: number) {
  const p: Params = { w: .4, u: .3, b: 0, v: .6, c: 0 };
  const history = [metric(VALID, delay, p)];
  let transitions = 0, updates = 0;
  for (let epoch = 0; epoch < epochs; epoch++) {
    for (let start = 0; start < TRAIN.length; start += interval) {
      const end = Math.min(start + interval, TRAIN.length);
      // Se recalcula el prefijo con parámetros actuales; no se arrastra un grafo entre actualizaciones.
      const h = forward(TRAIN.slice(0, end), p);
      let dw = 0, du = 0, db = 0, dv = 0, dc = 0, count = 0;
      for (let t = Math.max(start, delay); t < end; t++) {
        const target = (TRAIN[t - delay] + 1) / 2;
        const error = sigmoid(p.v * h[t + 1] + p.c) - target;
        dv += error * h[t + 1]; dc += error; count++;
        let dh = error * p.v;
        for (let j = t; j >= Math.max(0, t - horizon + 1); j--) {
          const dz = dh * (1 - h[j + 1] ** 2);
          dw += dz * TRAIN[j]; du += dz * h[j]; db += dz;
          dh = dz * p.u; transitions++;
        }
      }
      if (!count) continue;
      const grads = [dw, du, db, dv, dc].map(value => value / count);
      const factor = Math.min(1, 3 / Math.max(1e-12, Math.hypot(...grads)));
      const keys: (keyof Params)[] = ['w', 'u', 'b', 'v', 'c'];
      keys.forEach((key, i) => { p[key] -= .1 * grads[i] * factor; });
      updates++;
    }
    history.push(metric(VALID, delay, p));
  }
  return { p, history, transitions, updates, train: metric(TRAIN, delay, p) };
}

export default function TruncationWindowLab({ locale: localeOverride }: { locale?: Locale } = {}) {
  const locale = useWidgetLocale(localeOverride);
  const english = locale === 'en';
  const [delay, setDelay] = useState(3), [interval, setInterval] = useState(4), [horizon, setHorizon] = useState(4), [epochs, setEpochs] = useState(12);
  const narrow = useNarrow();
  const result = useMemo(() => experiment(delay, interval, horizon, epochs), [delay, interval, horizon, epochs]);
  const last = result.history[result.history.length - 1];
  const width = narrow ? 360 : 620;
  const x = (i: number) => r2(42 + (width - 65) * i / Math.max(1, epochs));
  const y = (v: number) => r2(155 - v * 130);
  const points = result.history.map((value, i) => `${x(i)},${y(value.accuracy)}`).join(' ');
  const reset = () => { setDelay(3); setInterval(4); setHorizon(4); setEpochs(12); };
  return <Widget locale={locale} layout="bottom" ariaLabel={english ? 'Truncation experiment on a delay task' : 'Experimento de truncado en una tarea de retardo'} onReset={reset}
    hint={english ? 'Train a deterministic scalar RNN while changing delay, update frequency, and gradient horizon.' : 'Entrena una RNN escalar determinista mientras cambias retardo, frecuencia de actualización y horizonte del gradiente.'}
    controls={<>
      <Slider label={english ? 'Delay L' : 'Retardo L'} min={1} max={8} step={1} value={delay} onChange={setDelay} />
      <Slider label={english ? 'Update every k₁ steps' : 'Actualizar cada k₁ pasos'} min={1} max={8} step={1} value={interval} onChange={setInterval} />
      <Slider label={english ? 'Horizon k₂ for each loss' : 'Horizonte k₂ de cada pérdida'} min={1} max={12} step={1} value={horizon} onChange={setHorizon} />
      <Slider label={english ? 'Training epochs' : 'Épocas de entrenamiento'} min={0} max={30} step={1} value={epochs} onChange={setEpochs} />
    </>}
    readouts={<>
      <Readout label={english ? 'Validation accuracy' : 'Aciertos en validación'} value={pct(last.accuracy, 1)} />
      <Readout label={english ? 'Validation loss' : 'Pérdida en validación'} value={num(last.loss, 4)} />
      <Readout label={english ? 'Updates' : 'Actualizaciones'} value={num(result.updates, 0)} />
      <Readout label={english ? 'Differentiated transitions' : 'Transiciones derivadas'} value={num(result.transitions, 0)} />
    </>}>
    <p style={{ fontSize: 'var(--text-sm)', color: 'var(--ink-2)' }}>{english ? 'An actual scalar toy RNN: hₜ=tanh(w xₜ+u hₜ₋₁+b); a sigmoid head predicts xₜ₋L. It trains on 32 fixed values and evaluates on another 32; there are ' : 'RNN escalar real de juguete: hₜ=tanh(w xₜ+u hₜ₋₁+b); una cabeza sigmoide predice xₜ₋L. Entrena con 32 valores fijos y evalúa sobre otros 32 fijos; hay '}{last.count} {english ? 'scorable targets for this delay. Every change restarts from the same initialization and recomputes training.' : 'objetivos puntuables para este retardo. Cada cambio reinicia la misma inicialización y recalcula el entrenamiento.'}</p>
    <svg viewBox={`0 0 ${width} 190`} width="100%" role="img" aria-label={english ? `Validation accuracy after each epoch, from zero to ${epochs}; final ${pct(last.accuracy, 1)}.` : `Aciertos de validación tras cada época, de cero a ${epochs}; final ${pct(last.accuracy, 1)}.`}>
      {[0, .5, 1].map(value => <g key={value}><line x1="42" x2={width - 23} y1={y(value)} y2={y(value)} stroke="var(--line)" /><text x="35" y={y(value) + 4} textAnchor="end" fill="var(--ink-2)" fontSize="11">{pct(value, 0)}</text></g>)}
      <polyline points={points} fill="none" stroke="var(--viz-1)" strokeWidth="3" />
      {result.history.map((item, i) => <circle key={i} cx={x(i)} cy={y(item.accuracy)} r="2.5" fill="var(--viz-1)" />)}
      <text x="42" y="179" fill="var(--ink-2)" fontSize="11">{english ? 'Epoch 0' : 'Época 0'}</text><text x={width - 23} y="179" textAnchor="end" fill="var(--ink-2)" fontSize="11">{epochs}</text>
    </svg>
    <p style={{ fontSize: 'var(--text-sm)', color: 'var(--ink-2)' }}>{english ? 'Training: accuracy' : 'Entrenamiento: aciertos'} {pct(result.train.accuracy, 1)}, {english ? 'loss' : 'pérdida'} {num(result.train.loss, 4)}. {english ? 'The sequences are small and fixed: accuracy can change irregularly and does not demonstrate a universal rule about horizon.' : 'Las secuencias son pequeñas y fijas: los aciertos pueden cambiar de forma irregular y no demuestran una regla universal sobre el horizonte.'}</p>
    <p style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-2)' }}>{english ? 'SGD updates with learning rate 0.1 and global clipping at 3. At each update the prefix is recomputed with current parameters; gradients from losses in the k₁ block are averaged, and each loss backpropagates at most k₂ transitions. This demonstration stores the entire prefix history to simplify recomputation; the differentiated-transition counter does not measure actual time or memory.' : 'Actualización SGD con tasa 0,1 y recorte global a 3. En cada actualización se recalcula el prefijo con los parámetros actuales; se promedian los gradientes de las pérdidas del bloque k₁ y cada pérdida retrocede como máximo k₂ transiciones. La historia completa del prefijo se guarda en esta demostración para simplificar el recálculo; el contador de transiciones derivadas no mide tiempo ni memoria real.'}</p>
  </Widget>;
}
