import { useState } from 'react';
import { Widget, Toggle, Readout, Legend, useWidth, r2 } from '@/widgets/kit';

/** Distingue las relaciones sintácticas, de control y de datos en una copia. */
export default function CodeGraph({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [ast,setAst]=useState(true), [control,setControl]=useState(true), [data,setData]=useState(true);
  const [ref,width]=useWidth<HTMLDivElement>(500,240);
  const edges = [
    {kind:'AST', from:0, to:2, show:ast},
    {kind:'AST', from:0, to:3, show:ast},
    {kind:'control', from:2, to:3, show:control},
    {kind:'datos', from:1, to:2, show:data},
    {kind:'datos', from:1, to:3, show:data},
  ];
  const nodes = [{label:en ? 'function' : 'función', x:0.2,y:35},{label:en ? 'input n' : 'entrada n',x:0.8,y:35},{label:en ? 'condition' : 'condición',x:0.2,y:155},{label:'memcpy(n)',x:0.8,y:155}];
  return <Widget locale={locale} layout="bottom" hint={en ? 'Enable each layer. The dependency from n reaches the copy, but the path alone does not establish a flaw.' : 'Activa cada capa. La dependencia de n llega a la copia, pero el camino por sí solo no demuestra un fallo.'} onReset={()=>{setAst(true);setControl(true);setData(true);}}
    controls={<><Toggle label="AST" checked={ast} onChange={setAst}/><Toggle label={en ? 'Control flow' : 'Flujo de control'} checked={control} onChange={setControl}/><Toggle label={en ? 'Data dependencies' : 'Dependencias de datos'} checked={data} onChange={setData}/></>}
    readouts={<Readout label={en ? 'Visible relations' : 'Relaciones visibles'} value={String(edges.filter(e=>e.show).length)}/> }>
    <pre style={{whiteSpace:'pre-wrap',fontSize:'0.85rem',color:'var(--ink)',background:'var(--surface-2)',padding:'1rem',borderRadius:'var(--r-sm)'}}>{'void copy(char *dst, const char *src, size_t n) {\n  if (n <= CAP)\n    memcpy(dst, src, n);\n}'}</pre>
    <div ref={ref} style={{minWidth:0}}><svg width={width} height="195" role="img" aria-label={en ? 'Typed relations between function, input, condition and copy' : 'Relaciones tipadas entre función, entrada, condición y copia'}>
      <defs>{[1,2,5].map(i=><marker key={i} id={`cpg-arrow-${i}`} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M 0 0 L 10 5 L 0 10 z" fill={`var(--viz-${i})`}/></marker>)}</defs>
      {edges.filter(e=>e.show).map(e=>{const a=nodes[e.from],b=nodes[e.to], dx=(b.x-a.x)*width,dy=b.y-a.y,len=Math.hypot(dx,dy),c=e.kind==='AST'?1:e.kind==='control'?2:5; return <line key={`${e.kind}-${e.from}-${e.to}`} x1={r2(a.x*width+dx/len*29)} y1={r2(a.y+dy/len*29)} x2={r2(b.x*width-dx/len*38)} y2={r2(b.y-dy/len*38)} stroke={`var(--viz-${c})`} strokeWidth="2" markerEnd={`url(#cpg-arrow-${c})`}/>;})}
      {nodes.map(node=><g key={node.label}><rect x={r2(node.x*width-40)} y={node.y-17} width="80" height="34" rx="6" fill="var(--surface)" stroke="var(--line-strong)"/><text x={r2(node.x*width)} y={node.y+4} textAnchor="middle" fill="var(--ink)" fontSize="11">{node.label}</text></g>)}
    </svg></div>
    <Legend items={[{label:'AST',color:'var(--viz-1)',kind:'line'},{label:'Control',color:'var(--viz-2)',kind:'line'},{label:en ? 'Data' : 'Datos',color:'var(--viz-5)',kind:'line'}]} />
  </Widget>;
}
