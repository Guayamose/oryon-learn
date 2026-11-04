import { useMemo, useState } from 'react';
import { Player, Readout, Slider, Toggle, Widget, num, pct, r2, rng, useStepper } from '@/widgets/kit';

const TEXT = ['el', 'gato', 'mira', 'el', 'gato', 'y', 'el', 'perro', 'mira', 'el', 'mar'];
const FUNCTION_WORDS = new Set(['el', 'y']);
const TYPES = Array.from(new Set(TEXT));
const COUNTS = TYPES.map(word => TEXT.filter(token => token === word).length);
type Pair = { center: number; context: number; distance: number };

function makeExample(seed: number, maxRadius: number, dynamic: boolean, subsample: boolean, threshold: number) {
  const discardRng = rng(seed), windowRng = rng(seed ^ 0x9e3779b9);
  const keepProbabilities = COUNTS.map(count => Math.min(1, Math.sqrt(threshold / (count / TEXT.length))));
  const kept = TEXT.map((word, original) => ({ word, original, keep: !subsample || discardRng.uniform() < keepProbabilities[TYPES.indexOf(word)] })).filter(item => item.keep);
  const radii = kept.map(() => dynamic ? windowRng.int(1, maxRadius) : maxRadius);
  const pairs: Pair[] = [];
  kept.forEach((_, i) => {
    for (let j = Math.max(0, i - radii[i]); j <= Math.min(kept.length - 1, i + radii[i]); j++) {
      if (i !== j) pairs.push({ center: i, context: j, distance: Math.abs(i - j) });
    }
  });
  return { kept, radii, pairs, keepProbabilities };
}

export default function SkipgramPairFactory() {
  const [seed, setSeed] = useState(42), [radius, setRadius] = useState(2);
  const [dynamic, setDynamic] = useState(false), [subsample, setSubsample] = useState(false), [threshold, setThreshold] = useState(0.1);
  const example = useMemo(() => makeExample(seed, radius, dynamic, subsample, threshold), [seed, radius, dynamic, subsample, threshold]);
  const stepper = useStepper(Math.max(1, example.kept.length), { interval: 900 });
  const step = Math.min(stepper.step, Math.max(0, example.kept.length - 1));
  const current = example.kept[step];
  const currentPairs = current ? example.pairs.filter(pair => pair.center === step) : [];
  const shown = current ? example.pairs.filter(pair => pair.center <= step) : [];
  const histogram = Array.from({ length: radius }, (_, index) => shown.filter(pair => pair.distance === index + 1).length);
  const involvingFunction = shown.filter(pair => FUNCTION_WORDS.has(example.kept[pair.center].word) || FUNCTION_WORDS.has(example.kept[pair.context].word)).length;
  const keptOriginal = new Set(example.kept.map(item => item.original));
  const activeContexts = new Set(currentPairs.map(pair => example.kept[pair.context].original));
  const reset = () => { setSeed(42); setRadius(2); setDynamic(false); setSubsample(false); setThreshold(0.1); stepper.reset(); };
  const restart = (fn: () => void) => { fn(); stepper.reset(); };

  return <Widget layout="bottom" ariaLabel="Generación de pares skip-gram en una frase" onReset={reset}
    hint="Reproduce los centros, cambia la ventana y observa qué parejas sobreviven al submuestreo."
    controls={<>
      <Slider label="Radio máximo W" min={1} max={4} step={1} value={radius} onChange={value => restart(() => setRadius(value))} />
      <Toggle label="Radio dinámico sorteado para cada centro" checked={dynamic} onChange={value => restart(() => setDynamic(value))} />
      <Toggle label="Submuestrear antes de construir ventanas" checked={subsample} onChange={value => restart(() => setSubsample(value))} />
      {subsample && <Slider label="Umbral t de conservación" min={0.01} max={0.3} step={0.01} value={threshold} onChange={value => restart(() => setThreshold(value))} format={value => num(value, 2)} />}
      <Slider label="Semilla" min={1} max={999} step={1} value={seed} onChange={value => restart(() => setSeed(value))} />
    </>}
    readouts={<>
      <Readout label="Tokens conservados" value={`${num(example.kept.length, 0)} / ${num(TEXT.length, 0)}`} />
      <Readout label="Pares procesados" value={`${num(shown.length, 0)} / ${num(example.pairs.length, 0)}`} />
      <Readout label="Pares con el o y" value={shown.length ? pct(involvingFunction / shown.length, 1) : 'Sin pares'} />
    </>}>
    <p style={{ fontSize: 'var(--text-sm)', color: 'var(--ink-2)' }}>Frase fija: <strong>{TEXT.join(' ')}</strong>. Es un experimento de juguete, no una medición del entrenamiento de Word2Vec.</p>
    <div aria-label="Frase con centro y contextos actuales" style={{ display: 'flex', flexWrap: 'wrap', gap: 5, margin: '10px 0' }}>{TEXT.map((word, index) => {
      const isCenter = current?.original === index, isContext = activeContexts.has(index), removed = !keptOriginal.has(index);
      return <span key={index} style={{ border: `2px solid ${isCenter ? 'var(--viz-1)' : isContext ? 'var(--viz-2)' : 'var(--line)'}`, borderRadius: 4, padding: '3px 6px', color: 'var(--ink)', background: 'var(--surface)', opacity: removed ? 0.45 : 1, textDecoration: removed ? 'line-through' : 'none', fontSize: 'var(--text-sm)' }}>
        <span style={{ display: 'block', color: 'var(--ink-2)', fontSize: 'var(--text-xs)' }}>{index + 1}{isCenter ? ' · centro' : isContext ? ' · contexto' : removed ? ' · descartado' : ''}</span>{word}
      </span>;
    })}</div>
    <Player stepper={stepper} label={() => current ? `Centro ${step + 1} de ${example.kept.length}` : 'Sin centros'} />
    <p aria-live="polite" style={{ fontSize: 'var(--text-sm)' }}>{current ? <><strong>Centro:</strong> {current.word}, posición original {current.original + 1}; radio {example.radii[step]}. <strong>Pares:</strong> {currentPairs.length ? currentPairs.map(pair => `(${current.word}, ${example.kept[pair.context].word})`).join(', ') : 'ninguno'}.</> : 'No queda ningún token: no se generan pares.'}</p>
    <p style={{ fontSize: 'var(--text-sm)', fontWeight: 600, marginBottom: 5 }}>Histograma de distancia de los pares procesados</p>
    <div style={{ display: 'grid', gap: 5 }}>{histogram.map((count, index) => <div key={index} style={{ display: 'grid', gridTemplateColumns: '75px 1fr 35px', gap: 6, alignItems: 'center', fontSize: 'var(--text-sm)' }}>
      <span>Distancia {index + 1}</span><span aria-hidden="true" style={{ height: 11, background: 'var(--surface-2)' }}><span style={{ display: 'block', height: '100%', width: `${r2(shown.length ? 100 * count / shown.length : 0)}%`, background: 'var(--viz-1)' }} /></span><span>{num(count, 0)}</span>
    </div>)}</div>
    <p style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-2)' }}>La distancia se mide en la secuencia superviviente, no en las posiciones originales. Cada par dirigido aporta una unidad. Un par cuenta en «con el o y» si al menos uno de sus extremos es «el» o «y»; esta lista es fija solo para el ejemplo. Las barras usan como denominador todos los pares procesados.</p>
    <div style={{ overflowX: 'auto' }}><table style={{ width: '100%', minWidth: 295, borderCollapse: 'collapse', fontSize: 'var(--text-sm)' }}>
      <caption style={{ textAlign: 'left', fontWeight: 600 }}>Frecuencias y conservación teórica</caption>
      <thead><tr><th scope="col" style={{ textAlign: 'left' }}>Token</th><th scope="col">Recuento</th><th scope="col">Frecuencia</th><th scope="col">P(conservar)</th></tr></thead>
      <tbody>{TYPES.map((word, i) => <tr key={word} style={{ borderTop: '1px solid var(--line)' }}><th scope="row" style={{ textAlign: 'left', padding: '5px 0' }}>{word}</th><td style={{ textAlign: 'center' }}>{COUNTS[i]}</td><td style={{ textAlign: 'center' }}>{pct(COUNTS[i] / TEXT.length, 1)}</td><td style={{ textAlign: 'center' }}>{pct(example.keepProbabilities[i], 1)}</td></tr>)}</tbody>
    </table></div>
    <p style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-2)' }}>La tabla muestra frecuencias de esta frase antes del descarte. La fórmula del artículo conserva con probabilidad min(1, √(t/f)); la implementación C original usa otra fórmula. La tabla presenta esa probabilidad teórica incluso si el submuestreo está desactivado. La semilla determina sorteos reproducibles; ventana y descarte usan dos flujos seudaleatorios separados, derivados de la misma semilla. Las tasas esperadas no tienen por qué coincidir con esta muestra pequeña.</p>
  </Widget>;
}
