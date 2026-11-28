import { useMemo, useState } from 'react';
import { Readout, Segmented, Select, Slider, Widget, num, r2 } from '@/widgets/kit';

type Word='sol'|'luna'|'mar'|'viento'|'nube';
type Regime='desigual'|'uniforme';
type Vector=[number,number];
type Leaf={kind:'leaf';id:string;word:Word;weight:number;first:number;serial:number};
type Branch={kind:'branch';id:string;weight:number;first:number;serial:number;vector:Vector;left:Node;right:Node};
type Node=Leaf|Branch;
type Step={node:Branch;side:'izquierda'|'derecha';logit:number;probability:number};
type LeafResult={word:Word;weight:number;steps:Step[];probability:number};
type Placed={node:Node;x:number;y:number;depth:number};
const words:Word[]=['sol','luna','mar','viento','nube'];
const weights:Record<Regime,number[]>={desigual:[45,25,15,8,7],uniforme:[1,1,1,1,1]};
// Pesos didácticos para los nodos en orden de creación, no pesos entrenados.
const vectors:Vector[]=[[.7,-.3],[-.5,.8],[.3,.5],[-.6,-.4]];
const sigmoid=(x:number)=>x>=0?1/(1+Math.exp(-x)):Math.exp(x)/(1+Math.exp(x));

function buildTree(counts:number[]):Node {
  let serial=words.length;
  const queue:Node[]=words.map((word,i)=>({kind:'leaf',id:word,word,weight:counts[i],first:i,serial:i}));
  let merge=0;
  while(queue.length>1){
    queue.sort((a,b)=>a.weight-b.weight||a.first-b.first||a.serial-b.serial);
    const left=queue.shift() as Node,right=queue.shift() as Node;
    queue.push({kind:'branch',id:`n${merge+1}`,weight:left.weight+right.weight,first:Math.min(left.first,right.first),serial:serial++,vector:vectors[merge],left,right});
    merge++;
  }
  return queue[0];
}

function evaluate(root:Node,center:Vector){
  const results:LeafResult[]=[],placed:Placed[]=[],links:{parent:string;child:string}[]=[];
  let leafIndex=0,maxDepth=0;
  function walk(node:Node,depth:number,probability:number,steps:Step[]):number {
    maxDepth=Math.max(maxDepth,depth);
    if(node.kind==='leaf'){
      const x=50+65*leafIndex++;placed.push({node,x,y:24+depth*58,depth});
      results.push({word:node.word,weight:node.weight,steps,probability});return x;
    }
    const logit=node.vector[0]*center[0]+node.vector[1]*center[1];
    const leftP=sigmoid(logit),rightP=sigmoid(-logit);
    links.push({parent:node.id,child:node.left.id},{parent:node.id,child:node.right.id});
    const leftX=walk(node.left,depth+1,probability*leftP,[...steps,{node,side:'izquierda',logit,probability:leftP}]);
    const rightX=walk(node.right,depth+1,probability*rightP,[...steps,{node,side:'derecha',logit,probability:rightP}]);
    const x=(leftX+rightX)/2;placed.push({node,x,y:24+depth*58,depth});return x;
  }
  walk(root,0,1,[]);
  return {results,placed,links,maxDepth};
}

export default function HuffmanSoftmaxTree({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const tr = (es: string, en: string) => locale === 'en' ? en : es;
  const globalsEn: Record<string, string> = {};
  const [regime,setRegime]=useState<Regime>('desigual'),[word,setWord]=useState<Word>('nube');
  const [x,setX]=useState(1),[y,setY]=useState(.5);
  const tree=useMemo(()=>buildTree(weights[regime]),[regime]);
  const data=useMemo(()=>evaluate(tree,[x,y]),[tree,x,y]);
  const selected=data.results.find(result=>result.word===word) as LeafResult;
  const pathEdges=new Set(selected.steps.map((step,i)=>`${step.node.id}|${i+1<selected.steps.length?selected.steps[i+1].node.id:word}`));
  const total=data.results.reduce((sum,result)=>sum+result.probability,0);
  const average=data.results.reduce((sum,result)=>sum+result.weight*result.steps.length,0)/tree.weight;
  const positions=new Map(data.placed.map(position=>[position.node.id,position]));
  const reset=()=>{setRegime('desigual');setWord('nube');setX(1);setY(.5);};
  return <Widget locale={locale} layout="bottom" ariaLabel={tr("Árbol de Huffman y softmax jerárquico", "Huffman tree and hierarchical softmax")} onReset={reset}
    hint={tr("Selecciona una hoja, cambia el vector central y compara dos conjuntos de frecuencias de juguete.", "Select a leaf, change the center vector and compare two sets of toy frequencies.")}
    controls={<>
      <Segmented<Regime> label={tr("Frecuencias de construcción", "Construction frequencies")} value={regime} onChange={setRegime} options={[{value:'desigual',label:tr("Desiguales", "Unequal")},{value:'uniforme',label:tr("Uniformes", "Uniform")}]}/>
      <Select<Word> label={tr("Palabra objetivo", "Target word")} value={word} onChange={setWord} options={words.map(value=>({value,label:value}))}/>
      <Slider label={tr("Vector central, componente x", "Center vector, x component")} min={-2} max={2} step={.25} value={x} onChange={setX} format={value=>num(value,2)}/>
      <Slider label={tr("Vector central, componente y", "Center vector, y component")} min={-2} max={2} step={.25} value={y} onChange={setY} format={value=>num(value,2)}/>
    </>}
    readouts={<><Readout label={tr("Longitud del camino", "Path length")} value={String(selected.steps.length)} emphasis/><Readout label="log₂ V, V = 5" value={num(Math.log2(words.length),3)}/><Readout label={tr("Probabilidad de la hoja", "Leaf probability")} value={num(selected.probability,5)}/><Readout label={tr("Suma de probabilidades", "Sum of probabilities")} value={num(total,5)}/><Readout label={tr("Longitud media ponderada", "Weighted average length")} value={num(average,3)}/></>}>
    <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{tr("Frecuencias de juguete: ", "Toy frequencies: ")}{words.map((item,i)=>`${item} ${weights[regime][i]}`).join(' · ')}{tr(". En cada unión se extraen los dos pesos menores; en empate gana el subárbol cuya primera hoja aparezca antes en el orden sol, luna, mar, viento, nube. El primero va a la izquierda. Los pesos no son probabilidades predichas. Pulsa una hoja o utiliza el selector para cambiar de camino.", ". Each merge takes the two lowest weights; ties favor the subtree whose first leaf appears earlier in the order sol, luna, mar, viento, nube. The first goes left. The weights are not predicted probabilities. Click a leaf or use the selector to change paths.")}</p>
    <svg viewBox={`0 0 360 ${55+data.maxDepth*58}`} role="group" aria-label={(locale === 'en' ? `Huffman tree; highlighted path to ${word}, length ${selected.steps.length}` : `Árbol de Huffman; camino resaltado hacia ${word}, de longitud ${selected.steps.length}`)} style={{display:'block',width:'100%',height:'auto',maxWidth:620}}>
      {data.links.map(edge=>{const a=positions.get(edge.parent) as Placed,b=positions.get(edge.child) as Placed,active=pathEdges.has(`${edge.parent}|${edge.child}`);return <line key={`${edge.parent}-${edge.child}`} x1={r2(a.x)} y1={a.y+12} x2={r2(b.x)} y2={b.y-12} stroke={active?'var(--viz-2)':'var(--line)'} strokeWidth={active?3:1.5}/>;})}
      {data.placed.map(({node,x:cx,y:cy})=>{
        const active=node.id===word||selected.steps.some(step=>step.node.id===node.id);
        if(node.kind==='leaf') return <g key={node.id} role="button" tabIndex={0} aria-label={(locale === 'en' ? `Select ${node.word}` : `Seleccionar ${node.word}`)} aria-pressed={node.word===word} onClick={()=>setWord(node.word)} onKeyDown={event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();setWord(node.word);}}} style={{cursor:'pointer'}}>
          <circle cx={r2(cx)} cy={cy} r={15} fill="var(--surface)" stroke={active?'var(--viz-2)':'var(--ink-2)'} strokeWidth={active?2.5:1}/>
          <text x={r2(cx)} y={cy+4} textAnchor="middle" fill="var(--ink)" fontSize="10">{node.word}</text>
          <text x={r2(cx)} y={cy+27} textAnchor="middle" fill="var(--ink-2)" fontSize="10">{node.weight}</text>
        </g>;
        return <g key={node.id}><circle cx={r2(cx)} cy={cy} r={13} fill="var(--surface)" stroke={active?'var(--viz-2)':'var(--ink-2)'} strokeWidth={active?2.5:1}/><text x={r2(cx)} y={cy+4} textAnchor="middle" fill="var(--ink)" fontSize="10">{node.id}</text></g>;
      })}
    </svg>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{tr("Los nodos internos n1 a n4 se numeran en el orden de las uniones. Sus vectores de juguete son ", "Internal nodes n1 to n4 are numbered in merge order. Their toy vectors are ")}{vectors.map((vector,i)=>`n${i+1}=(${num(vector[0],1)}, ${num(vector[1],1)})`).join(' · ')}{tr(". El vector central es (", ". The center vector is (")}{num(x,2)}, {num(y,2)}{tr("); s = a_n · v. La rama izquierda usa σ(s) y la derecha σ(−s).", "); s = a_n · v. The left branch uses σ(s) and the right σ(−s).")}</p>
    <div style={{overflowX:'auto'}}><table style={{width:'100%',borderCollapse:'collapse',fontSize:'var(--text-sm)',textAlign:'right'}}><caption style={{textAlign:'left',fontWeight:600}}>{tr("Camino hacia ", "Path to ")}{word}</caption><thead><tr><th scope="col" style={{textAlign:'left'}}>{tr("Nodo", "Node")}</th><th scope="col">Logit s</th><th scope="col">{tr("Rama", "Branch")}</th><th scope="col">{tr("Probabilidad", "Probability")}</th></tr></thead><tbody>{selected.steps.map(step=><tr key={step.node.id} style={{borderTop:'1px solid var(--line)'}}><th scope="row" style={{textAlign:'left',padding:'5px 0'}}>{step.node.id}</th><td>{num(step.logit,3)}</td><td>{tr(step.side, step.side === 'izquierda' ? 'left' : 'right')}</td><td>{num(step.probability,5)}</td></tr>)}</tbody></table></div>
    <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{tr("Producto del camino: ", "Path product: ")}{selected.steps.map(step=>num(step.probability,5)).join(' × ')} ≈ {num(selected.probability,5)}{tr(". El cálculo conserva precisión completa, aunque aquí se redondeen los factores.", ". The calculation retains full precision even though factors are rounded here.")}</p>
    <div style={{overflowX:'auto'}}><table style={{width:'100%',borderCollapse:'collapse',fontSize:'var(--text-sm)',textAlign:'right'}}><caption style={{textAlign:'left',fontWeight:600}}>{tr("Todas las hojas", "All leaves")}</caption><thead><tr><th scope="col" style={{textAlign:'left'}}>{tr("Palabra", "Word")}</th><th scope="col">{tr("Frecuencia", "Frequency")}</th><th scope="col">{tr("Pasos", "Steps")}</th><th scope="col">P(hoja)</th></tr></thead><tbody>{data.results.map(result=><tr key={result.word} style={{borderTop:'1px solid var(--line)'}}><th scope="row" style={{textAlign:'left',padding:'5px 0'}}>{result.word}</th><td>{result.weight}</td><td>{result.steps.length}</td><td>{num(result.probability,5)}</td></tr>)}</tbody></table></div>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{tr("Cada bifurcación reparte toda su masa entre dos ramas, por eso las probabilidades de todas las hojas suman uno. Huffman minimiza la longitud media ponderada para estas frecuencias; la longitud de una hoja no está garantizada por log₂ V en un árbol arbitrario. Los vectores y logits son un modelo explícito sin entrenamiento, no resultados medidos.", "Each split distributes all its mass between two branches, so all leaf probabilities sum to one. Huffman minimizes weighted average length for these frequencies; leaf length is not guaranteed by log₂ V in an arbitrary tree. Vectors and logits are an explicit untrained model, not measured results.")}</p>
  </Widget>;
}
