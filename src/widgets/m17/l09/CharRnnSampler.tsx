import { useRef, useState } from 'react';
import { Button, Readout, Select, Widget, pct, r2, rng } from '@/widgets/kit';
import rawModel from './char-rnn-model.json';
import { choose, consumePrefix, distribution, transition, type CharRnnWeights } from './charRnnModel';
import { useWidgetLocale } from '@/widgets/kit/locale';
import type { Locale } from '@/lib/i18n';

const model = rawModel as CharRnnWeights;
const INITIAL_PREFIX = 'en ';
const SEED = 17091;
const LIMIT = 60;
type Run = { prefix: string; text: string; state: number[]; unknown: number; count: number; finished: boolean; last: { index: number; probability: number; forced: boolean } | null };
const label = (token: string, english: boolean) => token === '<unk>' ? 'UNK' : token === '</s>' ? 'EOS' : token === ' ' ? (english ? '␠ space' : '␠ espacio') : token === '\n' ? (english ? '↵ newline' : '↵ salto de línea') : token;
const visible = (text: string) => text.replace(/ /g, '␠').replace(/\n/g, '↵\n');
const initial = (prefix: string): Run => ({ prefix: prefix.normalize('NFC').toLowerCase(), text: '', ...consumePrefix(model, prefix), count: 0, finished: false, last: null });

export default function CharRnnSampler({ locale: localeOverride }: { locale?: Locale } = {}) {
  const locale = useWidgetLocale(localeOverride);
  const english = locale === 'en';
  const [draft, setDraft] = useState(INITIAL_PREFIX);
  const [run, setRun] = useState<Run>(() => initial(INITIAL_PREFIX));
  const [selected, setSelected] = useState('0');
  const generator = useRef(rng(SEED));
  const probabilities = distribution(model, run.state);
  const ordering = probabilities.map((probability, index) => ({ index, probability })).sort((a, b) => b.probability - a.probability || a.index - b.index);
  const forced = Number(selected);
  const displayed = ordering.slice(0, 8);
  if (!displayed.some(entry => entry.index === forced)) displayed.push({ index: forced, probability: probabilities[forced] });
  const maxProbability = ordering[0].probability;
  const reset = (prefix = INITIAL_PREFIX) => { generator.current = rng(SEED); setDraft(prefix); setRun(initial(prefix)); setSelected('0'); };
  const add = (current: Run, index: number, forced: boolean): Run => {
    const last = { index, probability: distribution(model, current.state)[index], forced };
    if (index === model.eos_index) return { ...current, finished: true, last };
    return { ...current, state: transition(model, current.state, index), count: current.count + 1, last,
      text: current.text + (index === 0 ? '�' : model.vocab[index]) };
  };
  const draw = (count: number) => {
    let next = run;
    for (let i = 0; i < count && !next.finished && next.count < LIMIT; i++) {
      next = add(next, choose(distribution(model, next.state), generator.current.uniform()), false);
    }
    setRun(next);
  };
  const stopped = run.finished || run.count >= LIMIT;
  return <Widget locale={locale} layout="bottom" ariaLabel={english ? 'Recurrent character generator' : 'Generador recurrente de caracteres'} onReset={() => reset()}
    hint={english ? 'Apply a prefix, sample or force a character, and observe how the next distribution changes.' : 'Aplica un prefijo, muestrea o fuerza un carácter y observa cómo cambia la distribución siguiente.'}
    controls={<>
      <label style={{display:'grid',gap:4,fontSize:'var(--text-sm)'}}>{english ? 'Prefix' : 'Prefijo'}
        <textarea value={draft} maxLength={120} onChange={event => setDraft(event.target.value)} style={{width:'100%',boxSizing:'border-box',minHeight:58,padding:8,border:'1px solid var(--line)',borderRadius:5,background:'var(--surface)',color:'var(--ink)',font:'inherit',resize:'vertical'}}/>
      </label>
      <div style={{display:'flex',flexWrap:'wrap',gap:8}}><Button onClick={() => reset(draft)}>{english ? 'Apply prefix' : 'Aplicar prefijo'}</Button><Button variant="primary" disabled={stopped} onClick={() => draw(1)}>{english ? 'Sample one' : 'Muestrear uno'}</Button><Button disabled={stopped} onClick={() => draw(10)}>{english ? 'Sample ten' : 'Muestrear diez'}</Button></div>
      <Select<string> label={english ? 'Character to force' : 'Carácter que forzar'} value={selected} onChange={setSelected} options={ordering.map(({index,probability}) => ({value:String(index),label:`${label(model.vocab[index], english)} · ${pct(probability,2)}`}))}/>
      <Button disabled={stopped} onClick={() => setRun(add(run, forced, true))}>{english ? 'Force character' : 'Forzar carácter'}</Button>
    </>}
    readouts={<><Readout label={english ? 'Emitted' : 'Emitidos'} value={`${run.count} ${english ? 'of' : 'de'} ${LIMIT}`}/><Readout label={english ? 'Unknown prefix characters' : 'Desconocidos del prefijo'} value={String(run.unknown)}/><Readout label={english ? 'Status' : 'Estado'} value={run.finished ? 'EOS' : run.count >= LIMIT ? (english ? 'Limit' : 'Límite') : (english ? 'Running' : 'En curso')} emphasis/></>}>
    <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{english ? 'Weights exported by the short local lab run on an excerpt of ' : 'Pesos exportados por la ejecución corta del laboratorio local sobre un fragmento de '}<cite>Don Quijote</cite>: {english ? '100 updates out of 800 in the full configuration. This tiny sample does not demonstrate linguistic quality. The distribution is computed in the browser using those weights.' : '100 actualizaciones de las 800 de la configuración completa. Esta muestra diminuta no demuestra calidad lingüística. La distribución se calcula en el navegador con esos pesos.'}</p>
    <div aria-live="polite" style={{padding:12,background:'var(--surface-2)',border:'1px solid var(--line)',borderRadius:6,minHeight:56,whiteSpace:'pre-wrap',overflowWrap:'anywhere'}}><strong>{english ? 'Prefix:' : 'Prefijo:'}</strong> {visible(run.prefix) || '∅'}<br/><strong>{english ? 'Generated:' : 'Generado:'}</strong> {run.text ? visible(run.text) : (english ? 'No characters yet' : 'Todavía no hay caracteres')}</div>
    {run.last && <p aria-live="polite" style={{fontSize:'var(--text-sm)'}}>{english ? 'Last symbol' : 'Último símbolo'} {run.last.forced ? (english ? 'forced' : 'forzado') : (english ? 'sampled' : 'muestreado')}: <strong>{label(model.vocab[run.last.index], english)}</strong>. {english ? 'Probability before selection' : 'Probabilidad antes de elegirlo'}: {pct(run.last.probability, 2)}{run.finished ? '.' : `; ${english ? 'probability of that symbol after updating the state' : 'probabilidad de ese símbolo después de actualizar el estado'}: ${pct(probabilities[run.last.index], 2)}.`}</p>}
    <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{run.finished ? (english ? 'EOS was emitted: the run ended.' : 'Se emitió EOS: el recorrido terminó.') : (english ? 'Next-symbol probabilities before the next action.' : 'Probabilidades del próximo símbolo antes de la siguiente acción.')} {english ? 'The eight most likely are shown, as well as the selected symbol if it is not among them.' : 'Se muestran las ocho más probables y también el símbolo seleccionado si no está entre ellas.'}</p>
    <div role="list" aria-label={english ? 'Next-symbol probabilities' : 'Probabilidades del siguiente símbolo'} style={{display:'grid',gap:7}}>
      {displayed.map(({index,probability}) => <div role="listitem" key={index} style={{display:'grid',gridTemplateColumns:'minmax(76px, 1fr) 3fr auto',alignItems:'center',gap:8,fontSize:'var(--text-sm)'}}>
        <span style={{overflowWrap:'anywhere'}}>{label(model.vocab[index], english)}{index === forced ? (english ? ' · selected' : ' · elegido') : ''}</span>
        <span aria-hidden="true" style={{height:9,background:'var(--surface-2)'}}><span style={{display:'block',height:'100%',width:`${r2(100*probability/maxProbability)}%`,background:index===forced?'var(--viz-2)':'var(--viz-1)'}}/></span>
        <span>{pct(probability,2)}</span>
      </div>)}
    </div>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{english ? 'Bars are scaled relative to the highest probability; percentages use the whole vocabulary, including EOS and UNK. The later probability concerns emitting the same symbol again, not whether the previous choice was correct. UNK represents any unknown character and is shown as �; ␠ makes spaces visible. The prefix is normalized to NFC and lowercase; the generator uses kit seed ' : 'Las barras se escalan respecto a la probabilidad mayor; el porcentaje se calcula sobre todo el vocabulario, incluido EOS y UNK. La probabilidad posterior corresponde a volver a emitir el mismo símbolo, no a la probabilidad de que la elección anterior fuese correcta. UNK representa cualquier carácter no conocido y se muestra como �; ␠ hace visibles los espacios. El prefijo se normaliza a NFC y minúsculas; el generador usa la semilla '}{SEED} {english ? 'which differs from NumPy’s. The limit of ' : 'del kit, distinta de la de NumPy. El límite de '}{LIMIT} {english ? 'emissions is not EOS.' : 'emisiones no es EOS.'}</p>
  </Widget>;
}
