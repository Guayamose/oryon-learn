import type { Locale } from '@/lib/i18n';
import { useMemo, useState } from 'react';
import { Widget, Slider, Toggle, Readout, r2 } from '@/widgets/kit';
import { useWidgetLocale } from '@/widgets/kit/locale';

function separated(n: number, edges: string[], x: number, y: number, z: Set<number>) {
  const ps = Array.from({length:n},()=>[] as number[]), cs = Array.from({length:n},()=>[] as number[]);
  edges.forEach(e=>{const [a,b]=e.split('-').map(Number); ps[b].push(a);cs[a].push(b);});
  const anc = new Set(z), todo = [...z];
  while(todo.length) for(const p of ps[todo.pop()!]) if(!anc.has(p)){anc.add(p);todo.push(p);}
  const queue: [number,boolean][] = [[x,true]], seen = new Set<string>();
  while(queue.length){const [v,up]=queue.pop()!, key=v+':'+up;if(seen.has(key))continue;seen.add(key);
    if(v===y && !z.has(v))return false;
    if(up && !z.has(v)){ps[v].forEach(p=>queue.push([p,true]));cs[v].forEach(c=>queue.push([c,false]));}
    if(!up){if(!z.has(v))cs[v].forEach(c=>queue.push([c,false]));if(anc.has(v))ps[v].forEach(p=>queue.push([p,true]));}
  }
  return true;
}

/** Cuenta parámetros y enumera independencias perdidas al añadir la última arista. */
export default function ParameterCount({ locale: localeOverride }: { locale?: Locale } = {}) {
  const en = useWidgetLocale(localeOverride) === 'en';
  const [n, setN] = useState(4), [edges, setEdges] = useState<string[]>(['0-1','1-2','2-3']);
  const [last, setLast] = useState<string | null>(null);
  const current = edges.filter(e => e.split('-').every(v => Number(v) < n));
  const count = current.length + n;
  const params = Array.from({length:n},(_,j) => 2 ** current.filter(e => Number(e.split('-')[1]) === j).length).reduce((a,b)=>a+b,0);
  const lost = useMemo(() => {
    if (!last || !current.includes(last)) return [];
    const before=current.filter(e=>e!==last), out: string[]=[];
    for(let x=0;x<n;x++) for(let y=x+1;y<n;y++) {
      const rest=Array.from({length:n},(_,i)=>i).filter(i=>i!==x && i!==y);
      for(let mask=0;mask<(1<<rest.length);mask++){
        const z=new Set(rest.filter((_,i)=>mask&(1<<i)));
        if(separated(n,before,x,y,z) && !separated(n,current,x,y,z))
          out.push((x+1)+' ⟂ '+(y+1)+(z.size?' | '+[...z].map(v=>v+1).join(', '):''));
      }
    }
    return out;
  }, [n,current.join(','),last]);
  return <Widget locale={localeOverride} layout="bottom" hint={en ? 'Enable edges directed from lower to higher indices. Each additional parent doubles its child’s local table.' : 'Activa aristas orientadas del índice menor al mayor. Cada padre adicional duplica la tabla local de su hijo.'} onReset={() => {setN(4);setEdges(['0-1','1-2','2-3']);setLast(null);}} controls={<>
    <Slider label={en ? 'Number of binary variables' : 'Número de variables binarias'} value={n} min={2} max={6} step={1} onChange={v => {setN(v);setLast(null);}} />
    <div style={{display:'flex',flexWrap:'wrap',gap:'0.5rem 1rem'}}>{Array.from({length:n},(_,j)=>Array.from({length:j},(_,i)=>[i,j] as const)).flat().map(([i,j])=>{const e=`${i}-${j}`;return <Toggle key={e} label={`${i+1} → ${j+1}`} checked={current.includes(e)} onChange={v=>{setEdges(v?[...current,e]:current.filter(x=>x!==e));setLast(v?e:null);}}/>;})}</div>
  </>} readouts={<><Readout label={en ? 'Local parameters' : 'Parámetros locales'} value={String(params)} emphasis/><Readout label={en ? 'Full joint table' : 'Tabla conjunta completa'} value={String(2**n-1)}/><Readout label={en ? 'Nodes and edges' : 'Nodos y aristas'} value={`${n} ${en ? 'and' : 'y'} ${count-n}`}/></>}>
    <svg viewBox="0 0 480 130" role="img" aria-label={en ? 'Binary-variable graph' : 'Grafo de variables binarias'} style={{width:'100%',maxHeight:150}}>
      <defs><marker id="count-arrow" markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto"><path d="M0,0 L7,3.5 L0,7 Z" fill="var(--ink-3)"/></marker></defs>
      {current.map(e=>{const [a,b]=e.split('-').map(Number), x1=35+a*410/(n-1), x2=35+b*410/(n-1), h=Math.min(76,18+(b-a)*14); return <path key={e} d={'M '+r2(x1+12)+' 98 Q '+r2((x1+x2)/2)+' '+r2(98-2*h)+' '+r2(x2-12)+' 98'} fill="none" stroke="var(--viz-1)" strokeWidth="1.8" markerEnd="url(#count-arrow)"/>;})}
      {Array.from({length:n},(_,i)=>{const x=35+i*410/(n-1);return <g key={i}><circle cx={r2(x)} cy="100" r="13" fill="var(--viz-surface)" stroke="var(--line-strong)"/><text x={r2(x)} y="105" textAnchor="middle" fill="var(--ink)">{i+1}</text></g>;})}
    </svg>
    <div style={{display:'flex',alignItems:'end',gap:'1rem',height:150,padding:'1rem',borderBottom:'1px solid var(--line)'}}>{[{label:en ? 'Network' : 'Red',v:params},{label:en ? 'Joint' : 'Conjunta',v:2**n-1}].map(b=><div key={b.label} style={{flex:1,display:'flex',flexDirection:'column',alignItems:'center',gap:4}}><span style={{color:'var(--ink)'}}>{b.v}</span><div style={{height:`${Math.max(3,100*b.v/(2**n-1))}px`,width:'min(4rem, 100%)',background:'var(--viz-1)',borderRadius:'4px 4px 0 0'}}/><span style={{color:'var(--ink-2)'}}>{b.label}</span></div>)}</div>
    <div style={{color:'var(--ink-2)',fontSize:'.9rem',maxHeight:'8rem',overflow:'auto'}}>{last ? <><p>{en ? 'Pairwise separations lost after adding the last edge' : 'Separaciones entre pares perdidas al añadir la última arista'}: {lost.length}.</p><p>{lost.join('; ') || (en ? 'None between pairs with disjoint evidence.' : 'Ninguna entre pares con evidencia disjunta.')}</p></> : (en ? 'Add an edge to list pairwise separations the graph no longer guarantees.' : 'Añade una arista para enumerar las separaciones entre pares que deja de garantizar el grafo.')}</div>
  </Widget>;
}
