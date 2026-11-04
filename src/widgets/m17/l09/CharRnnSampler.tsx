import { useRef, useState } from 'react';
import { Button, Readout, Select, Widget, pct, r2, rng } from '@/widgets/kit';
import rawModel from './char-rnn-model.json';
import { choose, consumePrefix, distribution, transition, type CharRnnWeights } from './charRnnModel';

const model = rawModel as CharRnnWeights;
const INITIAL_PREFIX = 'en ';
const SEED = 17091;
const LIMIT = 60;
type Run = { prefix: string; text: string; state: number[]; unknown: number; count: number; finished: boolean; last: { index: number; probability: number; forced: boolean } | null };
const label = (token: string) => token === '<unk>' ? 'UNK' : token === '</s>' ? 'EOS' : token === ' ' ? '␠ espacio' : token === '\n' ? '↵ salto de línea' : token;
const visible = (text: string) => text.replace(/ /g, '␠').replace(/\n/g, '↵\n');
const initial = (prefix: string): Run => ({ prefix: prefix.normalize('NFC').toLowerCase(), text: '', ...consumePrefix(model, prefix), count: 0, finished: false, last: null });

export default function CharRnnSampler() {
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
  return <Widget layout="bottom" ariaLabel="Generador recurrente de caracteres" onReset={() => reset()}
    hint="Aplica un prefijo, muestrea o fuerza un carácter y observa cómo cambia la distribución siguiente."
    controls={<>
      <label style={{display:'grid',gap:4,fontSize:'var(--text-sm)'}}>Prefijo
        <textarea value={draft} maxLength={120} onChange={event => setDraft(event.target.value)} style={{width:'100%',boxSizing:'border-box',minHeight:58,padding:8,border:'1px solid var(--line)',borderRadius:5,background:'var(--surface)',color:'var(--ink)',font:'inherit',resize:'vertical'}}/>
      </label>
      <div style={{display:'flex',flexWrap:'wrap',gap:8}}><Button onClick={() => reset(draft)}>Aplicar prefijo</Button><Button variant="primary" disabled={stopped} onClick={() => draw(1)}>Muestrear uno</Button><Button disabled={stopped} onClick={() => draw(10)}>Muestrear diez</Button></div>
      <Select<string> label="Carácter que forzar" value={selected} onChange={setSelected} options={ordering.map(({index,probability}) => ({value:String(index),label:`${label(model.vocab[index])} · ${pct(probability,2)}`}))}/>
      <Button disabled={stopped} onClick={() => setRun(add(run, forced, true))}>Forzar carácter</Button>
    </>}
    readouts={<><Readout label="Emitidos" value={`${run.count} de ${LIMIT}`}/><Readout label="Desconocidos del prefijo" value={String(run.unknown)}/><Readout label="Estado" value={run.finished ? 'EOS' : run.count >= LIMIT ? 'Límite' : 'En curso'} emphasis/></>}>
    <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>Pesos exportados por la ejecución corta del laboratorio local sobre un fragmento de <cite>Don Quijote</cite>: 100 actualizaciones de las 800 de la configuración completa. Esta muestra diminuta no demuestra calidad lingüística. La distribución se calcula en el navegador con esos pesos.</p>
    <div aria-live="polite" style={{padding:12,background:'var(--surface-2)',border:'1px solid var(--line)',borderRadius:6,minHeight:56,whiteSpace:'pre-wrap',overflowWrap:'anywhere'}}><strong>Prefijo:</strong> {visible(run.prefix) || '∅'}<br/><strong>Generado:</strong> {run.text ? visible(run.text) : 'Todavía no hay caracteres'}</div>
    {run.last && <p aria-live="polite" style={{fontSize:'var(--text-sm)'}}>Último símbolo {run.last.forced ? 'forzado' : 'muestreado'}: <strong>{label(model.vocab[run.last.index])}</strong>. Probabilidad antes de elegirlo: {pct(run.last.probability, 2)}{run.finished ? '.' : `; probabilidad de ese símbolo después de actualizar el estado: ${pct(probabilities[run.last.index], 2)}.`}</p>}
    <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{run.finished ? 'Se emitió EOS: el recorrido terminó.' : 'Probabilidades del próximo símbolo antes de la siguiente acción.'} Se muestran las ocho más probables y también el símbolo seleccionado si no está entre ellas.</p>
    <div role="list" aria-label="Probabilidades del siguiente símbolo" style={{display:'grid',gap:7}}>
      {displayed.map(({index,probability}) => <div role="listitem" key={index} style={{display:'grid',gridTemplateColumns:'minmax(76px, 1fr) 3fr auto',alignItems:'center',gap:8,fontSize:'var(--text-sm)'}}>
        <span style={{overflowWrap:'anywhere'}}>{label(model.vocab[index])}{index === forced ? ' · elegido' : ''}</span>
        <span aria-hidden="true" style={{height:9,background:'var(--surface-2)'}}><span style={{display:'block',height:'100%',width:`${r2(100*probability/maxProbability)}%`,background:index===forced?'var(--viz-2)':'var(--viz-1)'}}/></span>
        <span>{pct(probability,2)}</span>
      </div>)}
    </div>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>Las barras se escalan respecto a la probabilidad mayor; el porcentaje se calcula sobre todo el vocabulario, incluido EOS y UNK. La probabilidad posterior corresponde a volver a emitir el mismo símbolo, no a la probabilidad de que la elección anterior fuese correcta. UNK representa cualquier carácter no conocido y se muestra como �; ␠ hace visibles los espacios. El prefijo se normaliza a NFC y minúsculas; el generador usa la semilla {SEED} del kit, distinta de la de NumPy. El límite de {LIMIT} emisiones no es EOS.</p>
  </Widget>;
}
