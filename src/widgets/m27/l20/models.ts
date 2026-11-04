import data from './map-data.json';

export const times = [0,1,2,3,4,5,6,7];
export type SignResult = { dates:number[]; effects:number[][]; twfe:number; average:number; forbidden:number; weights:number[][] };
export function signModel(dates:number[], early:number, growth:number):SignResult {
  const cohorts = [...dates,99], sizes = [20,20,20,20], G = 4, T = 8;
  const d = cohorts.map(g=>times.map(t=>Number(t>=g)));
  const effects = cohorts.map((g,i)=>times.map(t=>t>=g?(i===0?early:1)*(1+growth*(t-g)**2):0));
  const rowMeans=d.map(row=>row.reduce((a,b)=>a+b,0)/T);
  const columns=times.map((_,t)=>d.reduce((s,row,g)=>s+sizes[g]*row[t],0)/80);
  const grand=columns.reduce((a,b)=>a+b,0)/T;
  const residual=d.map((row,g)=>row.map((v,t)=>v-rowMeans[g]-columns[t]+grand));
  const denom=residual.reduce((s,row,g)=>s+row.reduce((v,r,t)=>v+sizes[g]*r*d[g][t],0),0);
  const weights=residual.map((row,g)=>row.map((v,t)=>sizes[g]*v*d[g][t]/denom));
  const twfe=weights.reduce((s,row,g)=>s+row.reduce((v,w,t)=>v+w*effects[g][t],0),0);
  const count=d.reduce((s,row,g)=>s+row.reduce((v,z)=>v+sizes[g]*z,0),0);
  const average=d.reduce((s,row,g)=>s+row.reduce((v,z,t)=>v+sizes[g]*z*effects[g][t],0),0)/count;
  const [first,second]=dates, mean=(a:number[])=>a.reduce((x,y)=>x+y,0)/a.length;
  const pre=times.filter(t=>t>=first&&t<second),post=times.filter(t=>t>=second);
  const forbidden=mean(post.map(t=>effects[1][t]))-(mean(post.map(t=>effects[0][t]))-mean(pre.map(t=>effects[0][t])));
  return {dates,effects,twfe,average,forbidden,weights};
}

export type Control='never'|'notyet';
export type Cell = { g:number;t:number;estimate:number;se:number;truth:number;coeff:number[][] };
export const groups=data.cohorts;
export function mapCells(mode:Control):Cell[] {
  const means=data.outcomes.map(group=>times.map(t=>group.reduce((s,row)=>s+row[t],0)/group.length));
  const cells:Cell[]=[];
  for(let h=0;h<3;h++) for(const t of times.filter(v=>v>=groups[h])) {
    const coeff=groups.map(()=>times.map(()=>0)), base=groups[h]-1;
    coeff[h][t]++;coeff[h][base]--;
    const controls=groups.map((g,j)=>({g,j})).filter(q=>mode==='never'?q.g===99:q.g>t);
    const n=controls.reduce((s,q)=>s+data.sizes[q.j],0);
    for(const q of controls){const share=data.sizes[q.j]/n;coeff[q.j][t]-=share;coeff[q.j][base]+=share;}
    const estimate=coeff.reduce((s,row,g)=>s+row.reduce((v,c,j)=>v+c*means[g][j],0),0);
    const cell:Cell={g:groups[h],t,estimate,se:0,truth:data.true_effects[h][t],coeff};
    cell.se=aggregateSE([cell],[1]);cells.push(cell);
  }
  return cells;
}
// La misma unidad contribuye a todas las celdas; sumar scores antes de calcular varianzas.
export function aggregateSE(cells:Cell[],weights:number[]):number {
  const coefficients=groups.map((_,h)=>times.map((_,t)=>cells.reduce((s,c,k)=>s+weights[k]*c.coeff[h][t],0)));
  const variance=data.outcomes.reduce((total,rows,h)=>{
    const scores=rows.map(row=>row.reduce((s,y,t)=>s+coefficients[h][t]*y,0));
    const mean=scores.reduce((s,v)=>s+v,0)/scores.length;
    return total+scores.reduce((s,v)=>s+(v-mean)**2,0)/(scores.length-1)/scores.length;
  },0);
  return Math.sqrt(Math.max(0,variance));
}
export type Aggregation='dynamic'|'cohort'|'calendar'|'global';
export function aggregationWeights(cells:Cell[],mode:Aggregation,value:number):number[]{
  const raw=cells.map(c=>{
    const belongs=mode==='global'||(mode==='dynamic'&&c.t-c.g===value)||(mode==='cohort'&&c.g===value)||(mode==='calendar'&&c.t===value);
    return belongs?data.sizes[groups.indexOf(c.g)]:0;
  });
  const total=raw.reduce((a,b)=>a+b,0);
  return raw.map(v=>total?v/total:0);
}
