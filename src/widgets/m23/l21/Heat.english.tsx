import {num} from '@/widgets/kit';
/** Explicit matrix with rows and columns that remain readable on narrow screens. */
export function Heat({rows,cols,values,maxima=false,scale=1}:{rows:string[],cols:string[],values:number[][],maxima?:boolean,scale?:number}){
  return <div style={{padding:'0.6rem 1rem'}}><p style={{fontSize:'0.8rem',color:'var(--ink-2)'}}>Scroll horizontally to see all columns.</p><div tabIndex={0} aria-label="Scrollable table" style={{overflowX:'auto'}}><table style={{display:'table',width:'max-content',maxWidth:'none',borderCollapse:'collapse',fontSize:'0.75rem',fontVariantNumeric:'tabular-nums',color:'var(--ink)'}}>
    <thead><tr><th scope="col">query / passage</th>{cols.map((x,i)=><th key={i} scope="col" style={{padding:'0.3rem',whiteSpace:'nowrap'}}>{x}</th>)}</tr></thead>
    <tbody>{values.map((row,i)=>{const max=Math.max(...row);return <tr key={i}><th scope="row" style={{padding:'0.3rem',whiteSpace:'nowrap'}}>{rows[i]}</th>{row.map((v,j)=><td key={j} style={{padding:'0.3rem',textAlign:'center',whiteSpace:'nowrap',background:`color-mix(in srgb, var(--viz-1) ${Math.round(Math.max(0,Math.min(0.7,Math.abs(v)*scale))*100)}%, var(--surface))`,outline:maxima&&v===max?'2px solid var(--viz-2)':undefined}}>{num(v,2)}</td>)}</tr>})}</tbody>
  </table></div></div>;
}
