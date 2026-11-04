import { useEffect, useState } from 'react';
import { Legend, Plot, Polygon, Segmented, Segment, Slider, Widget, num } from '@/widgets/kit';
import data from './memorization-results.json';

type Size='16'|'64'|'256';
type Space='pixel'|'inception';
const assets=import.meta.glob('./memorization-images/**/*.png',{eager:true,query:'?url',import:'default'});
function imageUrl(path:string){const value=assets[`./${path}`];if(typeof value==='string')return value;if(value&&typeof value==='object'&&'src' in value)return String(value.src);return '';}
function getCase(size:Size){return data.cases.find(c=>c.train_count===Number(size))!;}
function threshold(size:Size,space:Space){const value=getCase(size).neighbors[space].test_ratio_p05;return value===null ? .9 : Math.round(value*1000)/1000;}
function valid(values:(number|null)[]):number[]{return values.filter((x):x is number=>x!==null&&Number.isFinite(x));}
function histogram(values:number[]){const bins=Array(10).fill(0);for(const x of values)bins[Math.min(9,Math.max(0,Math.floor(x*10)))]++;return bins.map(v=>values.length?v/values.length:0);}
export default function NearestNeighborCopyFinder(){
 const [size,setSize]=useState<Size>('16'),[space,setSpace]=useState<Space>('pixel'),[sample,setSample]=useState(0),[limit,setLimit]=useState(()=>threshold('16','pixel')),[mounted,setMounted]=useState(false);
 useEffect(()=>setMounted(true),[]);
 const item=getCase(size).items[sample],run=getCase(size),metric=run.neighbors[space],ratio=item[space].ratio,gen=valid(metric.generated_ratios),test=valid(metric.test_ratios),hg=histogram(gen),ht=histogram(test),top=Math.max(.15,...hg,...ht)*1.15,hits=gen.filter(v=>v<limit).length;
 const cards=[{label:'Muestra generada',path:item.sample},{label:'Vecino en píxeles',path:item.pixel.image},{label:'Vecino en Inception',path:item.inception.image}];
 const configure=(s:Size,m:Space)=>{setSize(s);setSpace(m);setLimit(threshold(s,m));setSample(0);};
 return <Widget layout="bottom" hint="Cambia de muestra, conjunto y espacio; ajusta el umbral y compara con test." onReset={()=>configure('16','pixel')} controls={<>
  <Segmented label="Imágenes de entrenamiento, prueba corta" value={size} onChange={v=>configure(v,space)} options={(['16','64','256'] as Size[]).map(value=>({value,label:value}))}/>
  <Segmented label="Espacio de distancias" value={space} onChange={v=>configure(size,v)} options={[{value:'pixel',label:'Píxeles'},{value:'inception',label:'Inception'}]}/>
  <Slider label="Muestra" value={sample} min={0} max={7} step={1} onChange={setSample}/>
  <Slider label="Umbral de razón d₁/d₂" value={limit} min={0} max={1} step={.001} onChange={setLimit}/>
 </>} readouts={<>
  <div><span style={{color:'var(--ink-2)'}}>Razón de esta muestra</span><br/><strong>{ratio===null?'Indefinida':num(ratio,4)}</strong></div>
  <div><span style={{color:'var(--ink-2)'}}>Candidatas bajo umbral</span><br/><strong>{hits} / {gen.length}</strong></div>
  <div><span style={{color:'var(--ink-2)'}}>P5 del test</span><br/><strong>{metric.test_ratio_p05===null?'Indefinido':num(metric.test_ratio_p05,4)}</strong></div>
  <div><span style={{color:'var(--ink-2)'}}>Recorte de componentes RGB</span><br/><strong>{num(100*run.fraction_clipped,1)} %</strong></div>
 </>}>
  <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)',margin:'0 0 .5rem'}}>La razón usa las distancias al primer y segundo vecino de entrenamiento en el espacio elegido. Un valor bajo marca una candidata, no confirma que sea una copia.</p>
  <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(100%,135px),1fr))',gap:'.65rem'}}>{cards.map(c=><div key={c.label} style={{border:'1px solid var(--line)',padding:'.6rem',borderRadius:'.5rem',minWidth:0}}><strong style={{display:'block',marginBottom:'.4rem'}}>{c.label}</strong><img src={imageUrl(c.path)} alt={`${c.label} de la muestra ${sample+1}`} style={{display:'block',width:'100%',maxWidth:160,height:'auto',imageRendering:'pixelated',border:'1px solid var(--line)'}}/></div>)}</div>
  <p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)',margin:'.6rem 0 0'}}>Esta muestra: d₁ = {num(item[space].d1,4)}, d₂ = {num(item[space].d2,4)}; vecino de entrenamiento índice {item[space].source_train_index}. {ratio===null?'La razón está excluida porque d₂ es cero.':ratio<limit?'Está bajo el umbral elegido.':'No está bajo el umbral elegido.'}</p>
  {mounted?<Plot x={[0,1]} y={[0,top]} equal={false} height={230} margin={{left:44,bottom:29,top:12,right:12}} xLabel="d₁/d₂" yLabel="fracción" ariaLabel="Histograma de razones en test y muestras generadas">
   {ht.map((h,i)=><Polygon key={`t${i}`} points={[[i/10,0],[i/10+.045,0],[i/10+.045,h],[i/10,h]]} fill="var(--viz-1)" fillOpacity={.7}/>)}
   {hg.map((h,i)=><Polygon key={`g${i}`} points={[[i/10+.05,0],[(i+1)/10,0],[(i+1)/10,h],[i/10+.05,h]]} fill="var(--viz-2)" fillOpacity={.7}/>)}
   <Segment from={[limit,0]} to={[limit,top]} color="var(--ink)" dashed width={1.5}/>
  </Plot>:<div style={{height:230}}/>}
  <div style={{marginTop:'.65rem'}}><Legend items={[{label:'Test reservado',color:'var(--viz-1)'},{label:'Generadas',color:'var(--viz-2)'},{label:'Umbral elegido',color:'var(--ink)',kind:'line'}]}/></div>
  <p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)',margin:'.6rem 0 0'}}>Ensayo real reducido: tres U-Net de ancho {run.training.width}, calendario {run.training.schedule} T = {run.training.T}, {run.training.effective_updates} actualizaciones y lotes de {run.training.microbatch}. Se usan subconjuntos anidados de {data.sizes.join(', ')} imágenes de las primeras 256 de CIFAR-10, permutación semilla 2700; hay {data.sample_count} imágenes generadas por modelo, {run.nfe} NFE y {data.test_count} ejemplos test reservados. El laboratorio completo propone 500, 5000 y 50 000 imágenes; esos entrenamientos no se han ejecutado aquí.</p>
  <p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)',margin:'.5rem 0 0'}}>Las distancias en píxeles son RMSE RGB en [0,1]; las de características usan InceptionV3W de clean-fid con RGB uint8 y bicúbico a 299. El umbral inicial es el percentil 5 de las razones test contra el mismo subconjunto, redondeado a 0,001. Los histogramas están normalizados por el número válido de cada grupo; las razones con d₂ ≈ 0 se excluyen: {metric.generated_invalid_ratios} generadas y {metric.test_invalid_ratios} test. Ocho muestras y 32 test son insuficientes para medir una tasa poblacional o descartar memorización.</p>
  <p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)',margin:'.5rem 0 0'}}>La ejecución corta recorta casi todos los componentes RGB y las muestras parecen ruido. Su FID Inception es {num(run.fid,2)} frente a 32 imágenes test; la covarianza de 8 muestras tiene rango máximo 7 en 2048 dimensiones, por lo que no permite clasificar modelos ni demostrar una transición. Procedencia y semillas: <code>memorization-results.json</code>; reproducción: <code>memorization_lab.py</code>.</p>
 </Widget>;
}
