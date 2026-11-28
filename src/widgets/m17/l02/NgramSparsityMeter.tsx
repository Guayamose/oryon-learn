import { useMemo, useState } from 'react';
import { Readout, Segmented, Slider, Widget, num, r2 } from '@/widgets/kit';

// Copiados de la primera celda actual de m17-l02, no del texto completo.
const TRAIN = 'En un lugar de la Mancha, de cuyo nombre no quiero acordarme';
const TEST = 'Hechas, pues, estas prevenciones, no quiso aguardar más tiempo';
type Level = 'caracter' | 'palabra';
type Result = { n:number; unseen:number; events:number; oov:number; trainPpl:number; testPpl:number };

function tokenize(text:string, level:Level):string[] {
  const normalized = text.normalize('NFC').toLowerCase();
  if (level === 'caracter') return Array.from(normalized);
  // Equivalente al patrón Unicode de la celda: letras, números y guion bajo.
  return normalized.match(/[\p{L}\p{N}_]+(?:['’][\p{L}\p{N}_]+)*|[^\p{L}\p{N}_\p{White_Space}\u001c-\u001f]/gu) ?? [];
}

function evaluate(train:string[], test:string[], level:Level, n:number):Result {
  const frequencies = new Map<string,number>();
  for (const token of train) frequencies.set(token, (frequencies.get(token) ?? 0) + 1);
  const threshold = level === 'caracter' ? 1 : 2;
  const vocab = new Set([...frequencies].filter(([, amount]) => amount >= threshold).map(([token]) => token));
  const model = new Map<string,Map<string,number>>();
  const events = (sentence:string[]) => {
    let context = Array<string>(n-1).fill('<s>');
    return [...sentence, '</s>'].map(raw => {
      const token = raw === '</s>' || vocab.has(raw) ? raw : '<unk>';
      const key = JSON.stringify(context);
      if (n > 1) context = [...context, token].slice(-(n-1));
      return {key,token};
    });
  };
  for (const {key,token} of events(train)) {
    const row = model.get(key) ?? new Map<string,number>();
    row.set(token, (row.get(token) ?? 0) + 1);
    model.set(key,row);
  }
  const score = (sentence:string[]) => {
    let zeros = 0, logp = 0;
    const rows = events(sentence);
    for (const {key,token} of rows) {
      const row = model.get(key), value = row?.get(token) ?? 0;
      if (!value || !row) { zeros++; continue; }
      const total = [...row.values()].reduce((a,b)=>a+b,0);
      logp += Math.log(value/total);
    }
    return {zeros, events:rows.length, ppl:zeros ? Infinity : Math.exp(-logp/rows.length)};
  };
  const trainResult = score(train), testResult = score(test);
  return {n,unseen:testResult.zeros,events:testResult.events,oov:test.filter(token=>!vocab.has(token)).length,trainPpl:trainResult.ppl,testPpl:testResult.ppl};
}

const shown = (x:number) => Number.isFinite(x) ? num(x,3) : '∞';
const x = (n:number) => 48 + (n-1)*63;

export default function NgramSparsityMeter({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const tr = (es: string, en: string) => locale === 'en' ? en : es;
  const globalsEn: Record<string, string> = {};
  const [level,setLevel] = useState<Level>('palabra'), [scale,setScale] = useState(100);
  const allTrain = useMemo(()=>tokenize(TRAIN,level),[level]);
  const test = useMemo(()=>tokenize(TEST,level),[level]);
  const size = Math.max(1,Math.round(Math.exp(Math.log(allTrain.length)*scale/100)));
  const results = useMemo(()=>Array.from({length:5},(_,i)=>evaluate(allTrain.slice(0,size),test,level,i+1)),[allTrain,test,level,size]);
  const top = Math.max(1,...results.flatMap(result=>[result.trainPpl,result.testPpl]).filter(Number.isFinite).map(Math.log10));
  const pctY = (value:number) => r2(150-120*value);
  const pplY = (value:number) => r2(150-120*Math.log10(value)/top);
  const reset = () => {setLevel('palabra');setScale(100);};
  return <Widget locale={locale} layout="bottom" ariaLabel={tr("Dispersión y perplejidad de n-gramas", "N-gram sparsity and perplexity")} onReset={reset}
    hint={tr("Cambia la unidad y el tamaño del prefijo para comparar los cinco órdenes.", "Change the unit and prefix size to compare the five orders.")}
    controls={<>
      <Segmented<Level> label={tr("Unidad", "Unit")} value={level} onChange={setLevel} options={[{value:'palabra',label:tr("Palabras y signos", "Words and punctuation")},{value:'caracter',label:tr("Caracteres", "Characters")}]}/>
      <Slider label={tr("Tamaño del prefijo, escala logarítmica", "Prefix size, logarithmic scale")} value={scale} min={0} max={100} step={1} onChange={setScale} format={()=>(locale === 'en' ? `${size} of ${allTrain.length} tokens` : `${size} de ${allTrain.length} tokens`)}/>
    </>}
    readouts={<><Readout label={tr("Unidades de entrenamiento", "Training units")} value={(locale === 'en' ? `${size} of ${allTrain.length}` : `${size} de ${allTrain.length}`)}/><Readout label={tr("Unidades de test", "Test units")} value={String(test.length)}/><Readout label={tr("OOV de test", "Test OOV")} value={(locale === 'en' ? `${results[0].oov} of ${test.length}` : `${results[0].oov} de ${test.length}`)}/></>}>
    <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{tr("La celda de esta lección usa dos fragmentos breves de ", "This lesson’s cell uses two short excerpts from ")}<cite>Don Quijote</cite>{tr(": entrenamiento ", ": training ")}<q>{TRAIN}</q> {tr(" y test ", " and test ")}<q>{TEST}</q>{tr(". Aquí se entrena con un prefijo del primero y se evalúa siempre sobre el segundo completo. Son muestras diminutas, no una evaluación representativa.", ". Here a prefix of the first is used for training and the entire second for evaluation. These are tiny samples, not a representative evaluation.")}</p>
    <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{tr("Se aplica NFC y minúsculas; el vocabulario se reconstruye con cada prefijo. El umbral es 1 para caracteres y 2 para palabras y signos. Los tokens fuera del vocabulario pasan a UNK y cada secuencia aporta un EOS. Cambiar el tamaño puede cambiar qué representa UNK, por lo que las perplejidades de tamaños distintos no siempre puntúan los mismos eventos.", "NFC normalization and lowercasing are applied; vocabulary is rebuilt for each prefix. The threshold is 1 for characters and 2 for words and punctuation. Out-of-vocabulary tokens become UNK and each sequence contributes an EOS. Changing size can change what UNK represents, so perplexities at different sizes do not always score the same events.")}</p>
    <div style={{display:'flex',flexWrap:'wrap',gap:12}}>
      <div style={{flex:'1 1 270px',minWidth:0}}><p style={{fontSize:'var(--text-sm)',margin:'0 0 4px'}}><strong>{tr("Fracción de eventos de test no vistos", "Fraction of unseen test events")}</strong></p>
        <svg viewBox="0 0 330 185" role="img" aria-label={tr("Fracción de eventos de test no vistos para cada orden; la tabla ofrece los valores exactos", "Fraction of unseen test events for each order; the table gives exact values")} style={{display:'block',width:'100%',height:'auto'}}>
          {[0,.5,1].map(v=><g key={v}><line x1="48" x2="300" y1={pctY(v)} y2={pctY(v)} stroke="var(--line)"/><text x="40" y={pctY(v)+4} textAnchor="end" fill="var(--ink-2)" fontSize="12">{num(v,1)}</text></g>)}
          {results.slice(1).map((v,i)=><line key={v.n} x1={x(v.n-1)} y1={pctY(results[i].unseen/results[i].events)} x2={x(v.n)} y2={pctY(v.unseen/v.events)} stroke="var(--viz-1)" strokeWidth="2"/>)}
          {results.map(v=><g key={v.n}><circle cx={x(v.n)} cy={pctY(v.unseen/v.events)} r="4" fill="var(--viz-1)"/><text x={x(v.n)} y="170" textAnchor="middle" fill="var(--ink-2)" fontSize="12">{v.n}</text></g>)}
          <text x="174" y="184" textAnchor="middle" fill="var(--ink-2)" fontSize="11">{tr("Orden n", "Order n")}</text>
        </svg>
      </div>
      <div style={{flex:'1 1 270px',minWidth:0}}><p style={{fontSize:'var(--text-sm)',margin:'0 0 4px'}}><strong>{tr("Perplejidad MLE, escala logarítmica", "MLE perplexity, log scale")}</strong></p>
        <svg viewBox="0 0 330 185" role="img" aria-label={tr("Perplejidad de entrenamiento y test; infinito se muestra por separado en el margen superior", "Training and test perplexity; infinity is shown separately at the top")} style={{display:'block',width:'100%',height:'auto'}}>
          <line x1="48" x2="300" y1="150" y2="150" stroke="var(--line)"/><line x1="48" x2="300" y1="30" y2="30" stroke="var(--line)"/>
          <text x="40" y="154" textAnchor="end" fill="var(--ink-2)" fontSize="12">1</text><text x="40" y="34" textAnchor="end" fill="var(--ink-2)" fontSize="11">{num(10**top,1)}</text>
          {(['trainPpl','testPpl'] as const).flatMap((key)=>results.slice(1).map((v,i)=>Number.isFinite(v[key])&&Number.isFinite(results[i][key])?<line key={`${key}-${v.n}`} x1={x(v.n-1)} y1={pplY(results[i][key])} x2={x(v.n)} y2={pplY(v[key])} stroke={key==='trainPpl'?'var(--viz-2)':'var(--viz-3)'} strokeWidth="2"/>:null))}
          {results.map(v=><g key={v.n}><circle cx={x(v.n)} cy={pplY(v.trainPpl)} r="4" fill="var(--viz-2)"/>{Number.isFinite(v.testPpl)?<circle cx={x(v.n)} cy={pplY(v.testPpl)} r="4" fill="var(--viz-3)"/>:<text x={x(v.n)} y="18" textAnchor="middle" fill="var(--viz-3)" fontSize="16">∞</text>}<text x={x(v.n)} y="170" textAnchor="middle" fill="var(--ink-2)" fontSize="12">{v.n}</text></g>)}
          <text x="174" y="184" textAnchor="middle" fill="var(--ink-2)" fontSize="11">{tr("Orden n", "Order n")}</text>
        </svg>
        <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}><span style={{color:'var(--viz-2)'}}>●</span> {tr(" Entrenamiento · ", " Training · ")}<span style={{color:'var(--viz-3)'}}>●</span> {tr(" Test. El símbolo ∞ se muestra fuera de la escala, no como un valor finito.", " Test. The ∞ symbol is shown outside the scale, not as a finite value.")}</p>
      </div>
    </div>
    <div style={{overflowX:'auto'}}><table style={{width:'100%',borderCollapse:'collapse',fontSize:'var(--text-sm)',textAlign:'right'}}><thead><tr><th scope="col" style={{textAlign:'left'}}>{tr("Orden", "Order")}</th><th scope="col">{tr("No vistos / eventos", "Unseen / events")}</th><th scope="col">PPL train</th><th scope="col">PPL test</th></tr></thead><tbody>{results.map(v=><tr key={v.n} style={{borderTop:'1px solid var(--line)'}}><th scope="row" style={{textAlign:'left',padding:'5px 0'}}>{v.n}</th><td>{v.unseen}/{v.events}</td><td>{shown(v.trainPpl)}</td><td>{shown(v.testPpl)}</td></tr>)}</tbody></table></div>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{tr("Las curvas se calculan con los recuentos MLE de este interactivo, según la convención de la primera celda. Un evento test sin pareja contexto-sucesor en entrenamiento tiene probabilidad cero y hace infinita la perplejidad completa. El prefijo se trata como una secuencia con un cierre; no se extrapolan estos resultados a corpus mayores.", "Curves use this interactive’s MLE counts, following the convention of the first cell. A test event with no training context-successor pair has zero probability and makes the full perplexity infinite. The prefix is treated as a sequence with one ending; these results are not extrapolated to larger corpora.")}</p>
  </Widget>;
}
