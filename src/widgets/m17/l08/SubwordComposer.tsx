import { useId, useMemo, useState } from 'react';
import { Readout, Slider, Widget, num, r2, rng } from '@/widgets/kit';
import { useWidgetLocale } from '@/widgets/kit/locale';
import type { Locale } from '@/lib/i18n';

const candidates = ['seguridad','ciberseguro','ciberataque','bicicleta','universidad','perro'];
const dim = 4, seed = 17080;

export function grams(word: string) {
  const letters = Array.from(`<${word.normalize('NFC').toLowerCase()}>`), result: string[] = [];
  for (let n = 3; n <= 6; n++) for (let i = 0; i + n <= letters.length; i++) result.push(letters.slice(i,i+n).join(''));
  return result;
}
export function bucket(gram: string, buckets: number) { return Array.from(gram).reduce((sum,c) => sum + (c.codePointAt(0) ?? 0), 0) % buckets; }
function bucketVector(index: number) { const random = rng(seed + index); return Array.from({length:dim}, () => random.normal()); }
export function vector(word: string, buckets: number) {
  const result = Array(dim).fill(0) as number[];
  for (const gram of grams(word)) { const v=bucketVector(bucket(gram,buckets)); for(let j=0;j<dim;j++) result[j]+=v[j]; }
  return result;
}
export function cosine(a:number[],b:number[]) {
  const dot=a.reduce((sum,v,i)=>sum+v*b[i],0), an=Math.hypot(...a), bn=Math.hypot(...b);
  return an>1e-12 && bn>1e-12 ? dot/(an*bn) : null;
}

export default function SubwordComposer({ locale: localeOverride }: { locale?: Locale } = {}) {
  const locale = useWidgetLocale(localeOverride);
  const english = locale === 'en';
  const [word,setWord]=useState('ciberseguridad'),[buckets,setBuckets]=useState(13);
  const id=useId(), normalized=word.normalize('NFC').toLowerCase();
  const pieces=useMemo(()=>grams(normalized),[normalized]);
  const query=useMemo(()=>vector(normalized,buckets),[normalized,buckets]);
  const nonempty=Array.from(normalized).length>0 && pieces.length>0;
  const groups=new Map<number,Set<string>>();
  for(const gram of pieces) {const index=bucket(gram,buckets);if(!groups.has(index))groups.set(index,new Set());groups.get(index)?.add(gram);}
  const collisions=Array.from(groups.values()).filter(group=>group.size>1).length;
  const maxGroup=Math.max(1,...Array.from(groups.values(),group=>group.size));
  const neighbors=candidates.filter(c=>c!==normalized).map(c=>({word:c, score:cosine(query,vector(c,buckets))})).filter((item):item is {word:string;score:number}=>item.score!==null).sort((a,b)=>b.score-a.score||a.word.localeCompare(b.word));
  const reset=()=>{setWord('ciberseguridad');setBuckets(13);};
  return <Widget locale={locale} layout="bottom" ariaLabel={english ? 'Teaching model of subword composition' : 'Composición didáctica de subpalabras'} onReset={reset}
    hint={english ? 'Enter a word and change the number of buckets to inspect fragments, collisions, and cosines.' : 'Escribe una palabra y cambia el número de cubetas para inspeccionar fragmentos, colisiones y cosenos.'}
    controls={<>
      <label htmlFor={id} style={{display:'grid',gap:4,fontSize:'var(--text-sm)'}}>{english ? 'Word, up to 24 characters' : 'Palabra, hasta 24 caracteres'}<input id={id} value={word} maxLength={24} onChange={event=>setWord(event.target.value)} style={{padding:'6px 8px',background:'var(--surface)',color:'var(--ink)',border:'1px solid var(--line)',borderRadius:5,font:'inherit'}}/></label>
      <Slider label={english ? 'Number of buckets' : 'Número de cubetas'} min={3} max={40} step={1} value={buckets} onChange={setBuckets}/>
    </>}
    readouts={<><Readout label={english ? 'N-gram occurrences' : 'Apariciones de n-gramas'} value={String(nonempty?pieces.length:0)}/><Readout label={english ? 'Buckets with distinct fragments' : 'Cubetas con fragmentos distintos'} value={String(nonempty?collisions:0)}/><Readout label={english ? 'Dimension' : 'Dimensión'} value={String(dim)}/></>}>
    {!nonempty ? <p role="status">{english ? 'Enter a word that produces at least one fragment of length 3 to 6.' : 'Escribe una palabra que produzca al menos un fragmento de longitud 3 a 6.'}</p> : <>
      <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{english ? 'Normalized word: ' : 'Palabra normalizada: '}<strong>{normalized}</strong>. {english ? 'The markers < and > are added and fragments of 3 to 6 code points are extracted. Each bucket is calculated by summing code points modulo ' : 'Se añaden los marcadores < y > y se extraen fragmentos de 3 a 6 puntos de código. Cada cubeta se calcula sumando los puntos de código módulo '}{buckets}; {english ? 'each occurrence contributes its vector even if the fragment repeats.' : 'una misma aparición aporta su vector incluso si el fragmento se repite.'}</p>
      <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{english ? 'Each bar counts ' : 'Cada barra cuenta fragmentos '}<strong>{english ? 'distinct fragments' : 'distintos'}</strong> {english ? 'of the word that share a bucket. Orange bars show collisions; empty buckets have zero height. The vertical scale adjusts to the maximum shown. Change the bucket count to compare the distribution.' : 'de la palabra que comparten una cubeta. Las barras naranjas muestran colisiones; las cubetas vacías tienen altura cero. La escala vertical se ajusta al máximo indicado. Cambia el número de cubetas para comparar el reparto.'}</p>
      <svg viewBox="0 0 600 145" role="img" aria-label={english ? `Occupancy of ${buckets} buckets: ${collisions} contain more than one distinct fragment` : `Ocupación de ${buckets} cubetas: ${collisions} contienen más de un fragmento distinto`} style={{display:'block',width:'100%',maxWidth:700,height:'auto'}}>
        <line x1="35" x2="580" y1="112" y2="112" stroke="var(--line)" />
        <text x="30" y="115" textAnchor="end" fontSize="16" fill="var(--ink-2)">0</text>
        <text x="30" y="25" textAnchor="end" fontSize="16" fill="var(--ink-2)">{maxGroup}</text>
        {Array.from({length:buckets},(_,index)=>{const count=groups.get(index)?.size ?? 0, step=540/buckets, height=90*count/maxGroup, x=35+index*step;return <g key={index}>
          <title>{`${english ? 'Bucket' : 'Cubeta'} ${index}: ${count} ${english ? 'distinct fragments' : 'fragmentos distintos'}`}</title>
          {count>0&&<rect x={r2(x)} y={r2(112-height)} width={r2(Math.max(1,step-2))} height={r2(height)} fill={count>1?'var(--viz-2)':'var(--viz-1)'} />}
          {(buckets<=20||index%5===0)&&<text x={r2(x+step/2)} y="132" textAnchor="middle" fontSize="14" fill="var(--ink-2)">{index}</text>}
        </g>;})}
      </svg>
      <div style={{overflowX:'auto',maxHeight:240,overflowY:'auto'}}><table style={{width:'100%',minWidth:260,borderCollapse:'collapse',fontSize:'var(--text-sm)'}}><caption style={{textAlign:'left',fontWeight:600}}>{english ? 'Fragments and buckets' : 'Fragmentos y cubetas'}</caption><thead><tr><th scope="col" style={{textAlign:'left'}}>{english ? 'Fragment' : 'Fragmento'}</th><th scope="col">{english ? 'Bucket' : 'Cubeta'}</th><th scope="col">{english ? 'Distinct fragments in that bucket' : 'Fragmentos distintos en esa cubeta'}</th></tr></thead><tbody>{pieces.map((gram,i)=>{const index=bucket(gram,buckets);return <tr key={`${i}-${gram}`} style={{borderTop:'1px solid var(--line)'}}><th scope="row" style={{textAlign:'left',padding:'4px'}}>{gram}</th><td style={{textAlign:'center'}}>{index}</td><td style={{textAlign:'center'}}>{groups.get(index)?.size}</td></tr>;})}</tbody></table></div>
      <p style={{fontSize:'var(--text-sm)'}}>{english ? 'Composed vector' : 'Vector compuesto'}: ({query.map(value=>num(value,3)).join(', ')}).</p>
      <div style={{overflowX:'auto'}}><table style={{width:'100%',minWidth:260,borderCollapse:'collapse',fontSize:'var(--text-sm)'}}><caption style={{textAlign:'left',fontWeight:600}}>{english ? 'Candidates in the same toy model, by cosine (Spanish words)' : 'Candidatos del mismo modelo de juguete, por coseno'}</caption><thead><tr><th scope="col" style={{textAlign:'left'}}>{english ? 'Word' : 'Palabra'}</th><th scope="col">{english ? 'Cosine' : 'Coseno'}</th></tr></thead><tbody>{neighbors.map(item=><tr key={item.word} style={{borderTop:'1px solid var(--line)'}}><th scope="row" style={{textAlign:'left',padding:'4px'}}>{item.word}</th><td style={{textAlign:'center'}}>{num(item.score,3)}</td></tr>)}</tbody></table></div>
      <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{english ? 'This is a mathematical toy model: each bucket’s four components are generated from seed ' : 'Este es un modelo matemático de juguete: los cuatro componentes de cada cubeta se generan con la semilla '}{seed} {english ? 'plus the index and a pseudorandom normal draw; they have not been trained. Neighbors do not measure semantic similarity. The simple hash matches the teaching exercise and does not aim to reproduce FNV or every fastText implementation choice. Changing the bucket count can alter collisions and neighbor order; it does not guarantee worse quality.' : 'más el índice y una normal seudaleatoria; no se han entrenado. Los vecinos no miden semejanza semántica. El hash sencillo coincide con el ejercicio didáctico, no pretende reproducir FNV ni todas las decisiones de implementación de fastText. Cambiar el número de cubetas puede modificar colisiones y orden de vecinos; no garantiza que su calidad empeore.'}</p>
    </>}
  </Widget>;
}
