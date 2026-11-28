import { type Edge } from '@/widgets/m25/l02/lib';
import { positions } from './lib';
import { r2 } from '@/widgets/kit';

export default function Graph({edges,values,seed,highlight,locale='es'}:{edges:Edge[],values:number[],seed?:number,highlight?:Set<number>,locale?:'es'|'en'}) {
  return <svg viewBox="0 0 400 240" width="100%" height="240" role="img" aria-label={locale === 'en' ? 'Two-community graph; circle size represents node value' : 'Grafo de dos comunidades; el tamaño del círculo representa el valor del nodo'}>
    {edges.map(([u,v],i)=><line key={i} x1={r2(positions[u][0]*400)} y1={r2(positions[u][1]*400)} x2={r2(positions[v][0]*400)} y2={r2(positions[v][1]*400)} stroke="var(--line-strong)"/>)}
    {positions.map(([x,y],i)=><g key={i}>{highlight?.has(i)&&<circle cx={r2(x*400)} cy={r2(y*400)} r={r2(18+Math.max(0,values[i])*20)} fill="none" stroke="var(--ink)" strokeWidth="1.5" strokeDasharray="3 2"/>}<circle cx={r2(x*400)} cy={r2(y*400)} r={r2(13+Math.max(0,values[i])*20)} fill="var(--accent-soft)" stroke={seed===i?'var(--viz-5)':'var(--viz-1)'} strokeWidth={seed===i?3:1.5}/><text x={r2(x*400)} y={r2(y*400+4)} fill="var(--ink)" fontSize="11" textAnchor="middle">{i+1}</text></g>)}
  </svg>;
}
