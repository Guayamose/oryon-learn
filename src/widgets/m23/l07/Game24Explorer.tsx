import { useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Select, Toggle, Readout } from '@/widgets/kit';
import rawGraphs from './game24_graphs.json';

type Proposal={operation:string; remaining:string[]; solvable:boolean; judge:'sure'|'likely'|'impossible'|'unknown'};
type Node={values:string[]; depth:number; path:string[]; proposals:Proposal[]; input_tokens:number; output_tokens:number; judge_input_tokens:number; judge_output_tokens:number};
const graphs=rawGraphs as unknown as Node[][];
const cases=['4, 9, 10, 13','1, 3, 4, 6','3, 3, 8, 8','2, 2, 6, 6'];
const key=(path:string[])=>JSON.stringify(path);
const rank=(p:Proposal)=>({sure:3,likely:2,unknown:1,impossible:0}[p.judge]);

/** Explora propuestas registradas, validadas por aritmética exacta. */
export default function Game24Explorer(){
  const [which,setWhich]=useState('0'), [mode,setMode]=useState<'bfs'|'dfs'>('bfs');
  const [width,setWidth]=useState(3), [prune,setPrune]=useState(true);
  const result=useMemo(()=>{
    const nodes=graphs[Number(which)] ?? [];
    const lookup=new Map(nodes.map(n=>[key(n.path),n]));
    const root=nodes[0];
    if(!root) return {seen:[] as {depth:number; proposal:Proposal; path:string[]}[],calls:0,input:0,output:0,solution:null as string[] | null};
    const seen:{depth:number;proposal:Proposal;path:string[]}[]=[];
    let calls=0,input=0,output=0,solution:string[] | null=null;
    const expand=(node:Node)=>{
      calls+=1+Number(node.judge_input_tokens>0); input+=node.input_tokens+node.judge_input_tokens;output+=node.output_tokens+node.judge_output_tokens;
      const rows=node.proposals.slice(0,5).map(proposal=>({depth:node.depth+1,proposal,path:[...node.path,proposal.operation]}));
      seen.push(...rows);
      return rows.filter(x=>!prune||x.proposal.judge!=='impossible').sort((a,b)=>rank(b.proposal)-rank(a.proposal));
    };
    if(mode==='bfs'){
      let frontier=[root];
      for(let depth=0;depth<3 && frontier.length && !solution;depth++){
        const next=frontier.flatMap(expand).sort((a,b)=>rank(b.proposal)-rank(a.proposal)).slice(0,width);
        const solved=next.find(x=>x.proposal.remaining.length===1 && x.proposal.remaining[0]==='24');
        if(solved){solution=solved.path;break;}
        frontier=next.map(x=>lookup.get(key(x.path))).filter((x):x is Node=>!!x);
      }
    } else {
      const stack=[root];
      while(stack.length && !solution){
        const node=stack.pop()!;
        const children=expand(node).slice(0,width);
        const solved=children.find(x=>x.proposal.remaining.length===1 && x.proposal.remaining[0]==='24');
        if(solved){solution=solved.path;break;}
        const next=children.map(x=>lookup.get(key(x.path))).filter((x):x is Node=>!!x);
        stack.push(...next.reverse());
      }
    }
    return {seen,calls,input,output,solution};
  },[which,mode,width,prune]);
  return <Widget layout="bottom" hint="Elige el juego y el método. Se recorren propuestas y juicios previamente registrados; el comprobador exacto muestra si el juicio coincide." onReset={()=>{setWhich('0');setMode('bfs');setWidth(3);setPrune(true);}}
    controls={<><Select label="Números iniciales" value={which} onChange={setWhich} options={cases.map((label,i)=>({label,value:String(i)}))}/><Segmented label="Recorrido" value={mode} onChange={setMode} options={[{value:'bfs',label:'BFS'},{value:'dfs',label:'DFS'}]}/><Slider label="Anchura por nivel o nodo" value={width} min={1} max={5} step={1} onChange={setWidth}/><Toggle label="Podar si el modelo dice imposible" checked={prune} onChange={setPrune}/></>}
    readouts={<><Readout label="Llamadas del recorrido" value={String(result.calls)}/><Readout label="Tokens de entrada / salida" value={`${result.input} / ${result.output}`}/><Readout label="Solución encontrada" value={result.solution?'sí':'no'}/></>}>
    {!graphs.length ? <p style={{padding:'1rem',color:'var(--ink-2)'}}>Pendiente de registrar las propuestas del modelo local.</p> : <div style={{padding:'0.5rem 1rem',maxHeight:400,overflowY:'auto'}}>
      {result.seen.length===0 && <p>No se registraron operaciones válidas desde la raíz de este caso.</p>}
      {result.seen.map((item,i)=><div key={i} style={{marginLeft:`${(item.depth-1)*12}px`,padding:'0.25rem 0',borderBottom:'1px solid var(--line)',color:'var(--ink)'}}>
        <span style={{display:'inline-block',width:8,height:8,borderRadius:'50%',background:item.proposal.solvable?'var(--viz-3)':'var(--viz-8)',marginRight:8}}/>
        {item.proposal.operation} <span style={{color:'var(--ink-2)'}}>→ [{item.proposal.remaining.join(', ')}] · modelo: {({sure:'seguro',likely:'probable',impossible:'imposible',unknown:'sin juicio'} as const)[item.proposal.judge]} · comprobador: {item.proposal.solvable?'alcanzable':'imposible'}</span>
        {item.path.length>1 && <div style={{fontSize:'0.8rem',color:'var(--ink-2)',overflowWrap:'anywhere'}}>Camino previo: {item.path.slice(0,-1).join(' → ')}</div>}
      </div>)}
      {result.solution && <p>Camino: {result.solution.join(' → ')}</p>}
      <p style={{color:'var(--ink-2)',fontSize:'0.85rem'}}>Las llamadas y tokens corresponden al recorrido sobre trazas registradas; comprobar exhaustivamente la viabilidad tiene un coste adicional que no se incluye.</p>
    </div>}
  </Widget>;
}
