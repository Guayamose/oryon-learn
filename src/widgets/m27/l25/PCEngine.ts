import { rng } from '@/widgets/kit';

export type PCGraph = boolean[][];
export type PCEvent = { graph: PCGraph; kind: 'start' | 'test' | 'collider' | 'meek' | 'done' | 'conflict';
  text: string; pair?: [number, number]; p?: number; condition?: number[]; removed?: boolean; separators: string[] };
const names = ['A', 'B', 'C', 'D', 'E'];
const key = (a: number, b: number) => `${Math.min(a,b)},${Math.max(a,b)}`;
const copy = (g: PCGraph) => g.map(row => [...row]);
const adj = (g: PCGraph, a: number, b: number) => g[a][b] || g[b][a];
const undir = (g: PCGraph, a: number, b: number) => g[a][b] && g[b][a];
const dir = (g: PCGraph, a: number, b: number) => g[a][b] && !g[b][a];

export function pcData(n: number, seed = 2725): number[][] {
  const random = rng(seed);
  return Array.from({ length: n }, () => {
    const [ea, eb, ec, ed, ee] = Array.from({ length: 5 }, () => random.normal());
    const a = ea, c = ec, b = .9*a + .8*c + eb, d = .8*b + ed, e = .7*c + .8*d + ee;
    return [a,b,c,d,e];
  });
}

// Inversa de una matriz pequeña mediante eliminación de Gauss-Jordan.
function inverse(matrix: number[][]) {
  const n = matrix.length;
  const a = matrix.map((row, i) => [...row, ...Array.from({ length: n }, (_, j) => Number(i === j))]);
  for (let j=0; j<n; j++) {
    let pivot = j;
    for (let i=j+1; i<n; i++) if (Math.abs(a[i][j]) > Math.abs(a[pivot][j])) pivot = i;
    if (Math.abs(a[pivot][j]) < 1e-12) throw new Error('Matriz singular en Fisher Z');
    [a[j], a[pivot]] = [a[pivot], a[j]];
    const scale = a[j][j];
    for (let k=0; k<2*n; k++) a[j][k] /= scale;
    for (let i=0; i<n; i++) if (i !== j) {
      const factor = a[i][j];
      for (let k=0; k<2*n; k++) a[i][k] -= factor*a[j][k];
    }
  }
  return a.map(row => row.slice(n));
}

// Aproximación numérica de erfc para x >= 0; se contrasta con SciPy.
function erfc(x: number) {
  const t = 1/(1+.5*x);
  return t * Math.exp(-x*x - 1.26551223 + t*(1.00002368 + t*(.37409196 + t*(.09678418 + t*(-.18628806 + t*(.27886807 + t*(-1.13520398 + t*(1.48851587 + t*(-.82215223 + t*.17087277)))))))));
}

export function fisher(data: number[][], x: number, y: number, s: number[]) {
  const cols = [x,y,...s], n = data.length;
  if (n <= s.length+3) throw new Error('Grados de libertad insuficientes');
  const mean = cols.map(j => data.reduce((v,row) => v+row[j], 0)/n);
  const cov = cols.map((a,i) => cols.map((b,j) => data.reduce((v,row) => v+(row[a]-mean[i])*(row[b]-mean[j]),0)));
  const corr = cov.map((row,i) => row.map((v,j) => v/Math.sqrt(cov[i][i]*cov[j][j])));
  const inv = inverse(corr);
  const r = -inv[0][1]/Math.sqrt(inv[0][0]*inv[1][1]);
  if (!Number.isFinite(r) || Math.abs(r) >= 1) throw new Error('Correlación parcial degenerada');
  const z = Math.sqrt(n-s.length-3)*Math.atanh(r);
  return { p: erfc(Math.abs(z)/Math.SQRT2), r };
}

function subsets(items: number[], size: number): number[][] {
  if (!size) return [[]];
  if (items.length < size) return [];
  const out: number[][] = [];
  items.forEach((v,i) => { for (const rest of subsets(items.slice(i+1),size-1)) out.push([v,...rest]); });
  return out;
}

function path(g: PCGraph, start: number, end: number) {
  const seen = new Set([start]), todo = [start];
  while (todo.length) {
    const u = todo.pop()!;
    for (let v=0; v<5; v++) if (dir(g,u,v) && !seen.has(v)) {
      if (v===end) return true;
      seen.add(v); todo.push(v);
    }
  }
  return false;
}

export function runPC(n: number, alpha: number): PCEvent[] {
  const data = pcData(n), graph = Array.from({length:5},(_,i) => Array.from({length:5},(_,j) => i!==j));
  const events: PCEvent[] = [], seps = new Map<string, number[]>();
  const sepText = () => [...seps].map(([k,s]) => `${k.split(',').map(Number).map(i=>names[i]).join('')} : {${s.map(i=>names[i]).join(', ')}}`);
  const push = (event: Omit<PCEvent,'graph'|'separators'>) => events.push({ ...event, graph:copy(graph), separators:sepText() });
  push({kind:'start', text:'Partimos del grafo completo, antes de realizar ningún contraste.'});
  for (let depth=0; depth<5; depth++) {
    const frozen = graph.map(row => row.map((v,i) => v ? i : -1).filter(v => v>=0));
    const pairs: [number,number][] = [];
    for (let x=0;x<5;x++) for (let y=x+1;y<5;y++) if (graph[x][y]) pairs.push([x,y]);
    if (!pairs.some(([x,y]) => Math.max(frozen[x].length-1,frozen[y].length-1)>=depth)) break;
    for (const [x,y] of pairs) {
      const candidates = [...subsets(frozen[x].filter(v=>v!==y),depth), ...subsets(frozen[y].filter(v=>v!==x),depth)];
      const unique = [...new Map(candidates.map(s => [s.join(','),s])).values()].sort((a,b) => {
        for (let i=0;i<a.length;i++) if (a[i]!==b[i]) return a[i]-b[i];
        return 0;
      });
      for (const s of unique) {
        const {p} = fisher(data,x,y,s), removed = p>alpha;
        if (removed) { graph[x][y] = graph[y][x] = false; seps.set(key(x,y),s); }
        const condition = s.length ? s.map(i=>names[i]).join(', ') : '∅';
        push({kind:'test', pair:[x,y], p, condition:s, removed,
          text:`Nivel ${depth}: ${names[x]} y ${names[y]} dado {${condition}}. ${removed ? 'No se rechaza: se elimina la arista.' : 'Se rechaza: se conserva para este contraste.'}`});
        if (removed) break;
      }
    }
  }
  const proposals = new Set<string>();
  for (let b=0;b<5;b++) for (let a=0;a<5;a++) for (let c=a+1;c<5;c++) {
    if (!adj(graph,a,b) || !adj(graph,c,b) || adj(graph,a,c)) continue;
    const separator = seps.get(key(a,c));
    if (separator && !separator.includes(b)) { proposals.add(`${a},${b}`); proposals.add(`${c},${b}`); }
  }
  const apply = (actions: Set<string>, label: 'collider'|'meek', reason: string) => {
    for (const k of actions) {
      const [a,b] = k.split(',').map(Number);
      if (actions.has(`${b},${a}`) || dir(graph,b,a) || path(graph,b,a)) {
        push({kind:'conflict', text:'Las decisiones empíricas producen orientaciones incompatibles. No se presenta el resultado como CPDAG válido.'});
        return false;
      }
    }
    for (const k of [...actions].sort()) {
      const [a,b] = k.split(',').map(Number);
      if (undir(graph,a,b)) {
        if (path(graph,b,a)) { push({kind:'conflict',text:'La orientación produciría un ciclo dirigido; se detiene la propagación.'}); return false; }
        graph[b][a]=false;
        push({kind:label, pair:[a,b],text:`${reason}: se orienta ${names[a]} → ${names[b]}.`});
      }
    }
    return true;
  };
  if (!apply(proposals,'collider','Colisionador no escudado')) return events;
  for (let iteration=0;iteration<10;iteration++) {
    const actions = new Set<string>(), reasons = new Map<string,string>();
    for (let a=0;a<5;a++) for (let b=0;b<5;b++) if (a!==b && undir(graph,a,b)) {
      let reason = '';
      if ([0,1,2,3,4].some(c=>dir(graph,c,a)&&!adj(graph,c,b))) reason='Meek R1';
      else if (path(graph,a,b)) reason='Meek R2';
      else {
        const cs = [0,1,2,3,4].filter(c=>undir(graph,a,c)&&dir(graph,c,b));
        if (cs.some((c,i)=>cs.slice(i+1).some(d=>!adj(graph,c,d)))) reason='Meek R3';
      }
      if (reason) { actions.add(`${a},${b}`); reasons.set(`${a},${b}`,reason); }
    }
    if (!actions.size) break;
    // Aplicar uno a uno mantiene visible qué regla causó cada orientación.
    for (const action of actions) {
      const [a,b]=action.split(',').map(Number);
      if (actions.has(`${b},${a}`)) { push({kind:'conflict',text:'Las reglas proponen direcciones opuestas; la muestra no produce un patrón resoluble por esta implementación.'}); return events; }
      if (!apply(new Set([action]),'meek',reasons.get(action)!)) return events;
    }
  }
  push({kind:'done',text:'Cierre de reglas alcanzado. No se han verificado la extensibilidad ni que el resultado sea un CPDAG. Las aristas sin flecha quedaron sin orientar en esta ejecución.'});
  return events;
}
