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

export default function SkipgramPairFactory({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const tr = (es: string, en: string) => locale === 'en' ? en : es;
  const globalsEn: Record<string, string> = {};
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

  return <Widget locale={locale} layout="bottom" ariaLabel={tr("Generación de pares skip-gram en una frase", "Skip-gram pair generation in a sentence")} onReset={reset}
    hint={tr("Reproduce los centros, cambia la ventana y observa qué parejas sobreviven al submuestreo.", "Play through center tokens, change the window and see which pairs survive subsampling.")}
    controls={<>
      <Slider label={tr("Radio máximo W", "Maximum radius W")} min={1} max={4} step={1} value={radius} onChange={value => restart(() => setRadius(value))} />
      <Toggle label={tr("Radio dinámico sorteado para cada centro", "Dynamic radius sampled for each center")} checked={dynamic} onChange={value => restart(() => setDynamic(value))} />
      <Toggle label={tr("Submuestrear antes de construir ventanas", "Subsample before building windows")} checked={subsample} onChange={value => restart(() => setSubsample(value))} />
      {subsample && <Slider label={tr("Umbral t de conservación", "Retention threshold t")} min={0.01} max={0.3} step={0.01} value={threshold} onChange={value => restart(() => setThreshold(value))} format={value => num(value, 2)} />}
      <Slider label={tr("Semilla", "Seed")} min={1} max={999} step={1} value={seed} onChange={value => restart(() => setSeed(value))} />
    </>}
    readouts={<>
      <Readout label={tr("Tokens conservados", "Retained tokens")} value={`${num(example.kept.length, 0)} / ${num(TEXT.length, 0)}`} />
      <Readout label={tr("Pares procesados", "Processed pairs")} value={`${num(shown.length, 0)} / ${num(example.pairs.length, 0)}`} />
      <Readout label={tr("Pares con el o y", "Pairs with el or y")} value={shown.length ? pct(involvingFunction / shown.length, 1) : tr("Sin pares", "No pairs")} />
    </>}>
    <p style={{ fontSize: 'var(--text-sm)', color: 'var(--ink-2)' }}>{tr("Frase fija: ", "Fixed sentence: ")}<strong>{TEXT.join(' ')}</strong>{tr(". Es un experimento de juguete, no una medición del entrenamiento de Word2Vec.", ". This is a toy experiment, not a measurement of Word2Vec training.")}</p>
    <div aria-label={tr("Frase con centro y contextos actuales", "Sentence with current center and contexts")} style={{ display: 'flex', flexWrap: 'wrap', gap: 5, margin: '10px 0' }}>{TEXT.map((word, index) => {
      const isCenter = current?.original === index, isContext = activeContexts.has(index), removed = !keptOriginal.has(index);
      return <span key={index} style={{ border: `2px solid ${isCenter ? 'var(--viz-1)' : isContext ? 'var(--viz-2)' : 'var(--line)'}`, borderRadius: 4, padding: '3px 6px', color: 'var(--ink)', background: 'var(--surface)', opacity: removed ? 0.45 : 1, textDecoration: removed ? 'line-through' : 'none', fontSize: 'var(--text-sm)' }}>
        <span style={{ display: 'block', color: 'var(--ink-2)', fontSize: 'var(--text-xs)' }}>{index + 1}{isCenter ? tr(" · centro", " · center") : isContext ? tr(" · contexto", " · context") : removed ? tr(" · descartado", " · discarded") : ''}</span>{word}
      </span>;
    })}</div>
    <Player locale={locale} stepper={stepper} label={() => current ? (locale === 'en' ? `Center ${step + 1} of ${example.kept.length}` : `Centro ${step + 1} de ${example.kept.length}`) : tr("Sin centros", "No centers")} />
    <p aria-live="polite" style={{ fontSize: 'var(--text-sm)' }}>{current ? <><strong>{tr("Centro:", "Center:")}</strong> {current.word}{tr(", posición original ", ", original position ")}{current.original + 1}{tr("; radio ", "; radius ")}{example.radii[step]}. <strong>{tr("Pares:", "Pairs:")}</strong> {currentPairs.length ? currentPairs.map(pair => `(${current.word}, ${example.kept[pair.context].word})`).join(', ') : tr("ninguno", "none")}.</> : tr("No queda ningún token: no se generan pares.", "No tokens remain: no pairs are generated.")}</p>
    <p style={{ fontSize: 'var(--text-sm)', fontWeight: 600, marginBottom: 5 }}>{tr("Histograma de distancia de los pares procesados", "Distance histogram of processed pairs")}</p>
    <div style={{ display: 'grid', gap: 5 }}>{histogram.map((count, index) => <div key={index} style={{ display: 'grid', gridTemplateColumns: '75px 1fr 35px', gap: 6, alignItems: 'center', fontSize: 'var(--text-sm)' }}>
      <span>{tr("Distancia ", "Distance ")}{index + 1}</span><span aria-hidden="true" style={{ height: 11, background: 'var(--surface-2)' }}><span style={{ display: 'block', height: '100%', width: `${r2(shown.length ? 100 * count / shown.length : 0)}%`, background: 'var(--viz-1)' }} /></span><span>{num(count, 0)}</span>
    </div>)}</div>
    <p style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-2)' }}>{tr("La distancia se mide en la secuencia superviviente, no en las posiciones originales. Cada par dirigido aporta una unidad. Un par cuenta en «con el o y» si al menos uno de sus extremos es «el» o «y»; esta lista es fija solo para el ejemplo. Las barras usan como denominador todos los pares procesados.", "Distance is measured in the surviving sequence, not original positions. Each directed pair contributes one count. A pair counts as «with el or y» if at least one endpoint is «el» or «y»; this list is fixed only for the example. Bars use all processed pairs as denominator.")}</p>
    <div style={{ overflowX: 'auto' }}><table style={{ width: '100%', minWidth: 295, borderCollapse: 'collapse', fontSize: 'var(--text-sm)' }}>
      <caption style={{ textAlign: 'left', fontWeight: 600 }}>{tr("Frecuencias y conservación teórica", "Frequencies and theoretical retention")}</caption>
      <thead><tr><th scope="col" style={{ textAlign: 'left' }}>Token</th><th scope="col">{tr("Recuento", "Count")}</th><th scope="col">{tr("Frecuencia", "Frequency")}</th><th scope="col">{tr("P(conservar)", "P(retain)")}</th></tr></thead>
      <tbody>{TYPES.map((word, i) => <tr key={word} style={{ borderTop: '1px solid var(--line)' }}><th scope="row" style={{ textAlign: 'left', padding: '5px 0' }}>{word}</th><td style={{ textAlign: 'center' }}>{COUNTS[i]}</td><td style={{ textAlign: 'center' }}>{pct(COUNTS[i] / TEXT.length, 1)}</td><td style={{ textAlign: 'center' }}>{pct(example.keepProbabilities[i], 1)}</td></tr>)}</tbody>
    </table></div>
    <p style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-2)' }}>{tr("La tabla muestra frecuencias de esta frase antes del descarte. La fórmula del artículo conserva con probabilidad min(1, √(t/f)); la implementación C original usa otra fórmula. La tabla presenta esa probabilidad teórica incluso si el submuestreo está desactivado. La semilla determina sorteos reproducibles; ventana y descarte usan dos flujos seudaleatorios separados, derivados de la misma semilla. Las tasas esperadas no tienen por qué coincidir con esta muestra pequeña.", "The table shows sentence frequencies before discarding. The paper’s formula retains with probability min(1, √(t/f)); the original C implementation uses a different formula. The table presents that theoretical probability even when subsampling is disabled. The seed determines reproducible draws; window and discard use separate pseudorandom streams derived from the same seed. Expected rates need not match this small sample.")}</p>
  </Widget>;
}
