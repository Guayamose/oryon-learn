export type Edge=[string,string];
export type Graph={nodes:string[];directed:Edge[];bidirected:Edge[]};
export type Expr={kind:'base';vars:string[]}|{kind:'sum';vars:string[];value:Expr}|{kind:'product';values:Expr[]}|{kind:'ratio';numerator:Expr;denominator:Expr};
export type Frame={line:number;depth:number;graph:Graph;y:string[];x:string[];kernel:Expr;action:string;output?:Expr};
export type Failure={graph:Graph;district:string[]};
export type IDResult={expression:Expr|null;failure:Failure|null;frames:Frame[]};

const set=(values:string[])=>new Set(values);
const inOrder=(order:string[],values:Iterable<string>)=>{const s=set([...values]);return order.filter(v=>s.has(v));};
const minus=(a:string[],b:string[])=>{const s=set(b);return a.filter(v=>!s.has(v));};
const intersection=(a:string[],b:string[])=>{const s=set(b);return a.filter(v=>s.has(v));};
const equal=(a:string[],b:string[])=>a.length===b.length&&a.every(v=>b.includes(v));
const sum=(vars:string[],value:Expr):Expr=>vars.length?{kind:'sum',vars,value}:value;
const product=(values:Expr[]):Expr=>values.length===1?values[0]:{kind:'product',values};

export function induced(g:Graph,nodes:string[]):Graph {
  const keep=set(nodes);
  return {nodes:g.nodes.filter(v=>keep.has(v)),directed:g.directed.filter(([a,b])=>keep.has(a)&&keep.has(b)),bidirected:g.bidirected.filter(([a,b])=>keep.has(a)&&keep.has(b))};
}

export function ancestors(g:Graph,targets:string[],cutIncoming:string[]=[]):string[] {
  const found=set(targets),cut=set(cutIncoming);
  let changed=true;
  while(changed) {
    changed=false;
    for(const [a,b] of g.directed) if(found.has(b)&&!cut.has(b)&&!found.has(a)){found.add(a);changed=true;}
  }
  return inOrder(g.nodes,found);
}

export function districts(g:Graph):string[][] {
  const remaining=set(g.nodes),result:string[][]=[];
  while(remaining.size) {
    const first=remaining.values().next().value as string,queue=[first],component:string[]=[];
    remaining.delete(first);
    while(queue.length) {
      const v=queue.shift()!;component.push(v);
      for(const [a,b] of g.bidirected) {
        const next=a===v?b:b===v?a:null;
        if(next&&remaining.has(next)){remaining.delete(next);queue.push(next);}
      }
    }
    result.push(inOrder(g.nodes,component));
  }
  return result;
}

/** Factor de cadena de un núcleo, con condicionantes externos conservados. */
function factors(kernel:Expr,order:string[],keep:string[]):Expr {
  return product(order.filter(v=>keep.includes(v)).map(v=>{
    const i=order.indexOf(v),following=order.slice(i+1);
    return {kind:'ratio',numerator:sum(following,kernel),denominator:sum([v,...following],kernel)} as Expr;
  }));
}

/** ID de Shpitser y Pearl: las tramas registran llamadas y retornos reales. */
export function identify(g:Graph,y0:string[],x0:string[]):IDResult {
  const frames:Frame[]=[];
  function call(graph:Graph,y:string[],x:string[],kernel:Expr,depth:number):{expression:Expr|null;failure:Failure|null} {
    const V=graph.nodes;
    const frame=(line:number,action:string,output?:Expr)=>frames.push({line,depth,graph,y:[...y],x:[...x],kernel,action,output});
    if(x.length===0) {
      const out=sum(minus(V,y),kernel);
      frame(1,'Sin intervención: marginaliza las variables restantes.',out);
      return {expression:out,failure:null};
    }
    const an=ancestors(graph,y);
    if(an.length<V.length) {
      const reduced=induced(graph,an),p=sum(minus(V,an),kernel);
      frame(2,'Descarta los no ancestros de Y y marginaliza el núcleo.',p);
      return call(reduced,y,intersection(x,an),p,depth+1);
    }
    const anBarX=ancestors(graph,y,x),w=minus(minus(V,x),anBarX);
    if(w.length) {
      const enlarged=inOrder(V,[...x,...w]);
      frame(3,'Añade intervenciones auxiliares que no pueden afectar a Y tras fijar X.');
      return call(graph,y,enlarged,kernel,depth+1);
    }
    const components=districts(induced(graph,minus(V,x)));
    if(components.length>1) {
      frame(4,'Descompone G sin X en distritos y llama a ID para cada uno.');
      const answers:Expr[]=[];
      for(const s of components) {
        const next=call(graph,s,minus(V,s),kernel,depth+1);
        if(next.failure)return next;
        answers.push(next.expression!);
      }
      const out=sum(minus(V,[...x,...y]),product(answers));
      frame(4,'Multiplica las respuestas de los distritos y suma las variables internas.',out);
      return {expression:out,failure:null};
    }
    const s=components[0],full=districts(graph);
    if(full.length===1) {
      frame(5,'Fallo: el grafo completo es un único distrito; se devuelven G y S.');
      return {expression:null,failure:{graph,district:s}};
    }
    if(full.some(c=>equal(c,s))) {
      const out=sum(minus(s,y),factors(kernel,V,s));
      frame(6,'El distrito S ya es un distrito de G: usa sus factores de cadena.',out);
      return {expression:out,failure:null};
    }
    const larger=full.find(c=>s.every(v=>c.includes(v)));
    if(!larger)throw Error('No existe un distrito contenedor');
    const nextKernel=factors(kernel,V,larger);
    frame(7,'S está dentro de un distrito mayor: construye su núcleo y recurre.',nextKernel);
    return call(induced(graph,larger),y,intersection(x,larger),nextKernel,depth+1);
  }
  const kernel:Expr={kind:'base',vars:[...g.nodes]};
  const result=call(g,inOrder(g.nodes,y0),inOrder(g.nodes,x0),kernel,0);
  return {...result,frames};
}

/** Notación explícita de sumas, productos y cocientes del núcleo observado. */
export function renderExpression(expr:Expr):string {
  if(expr.kind==='base')return 'P('+expr.vars.join(', ')+')';
  if(expr.kind==='sum')return 'Σ_{'+expr.vars.join(', ')+'} ['+renderExpression(expr.value)+']';
  if(expr.kind==='product')return expr.values.map(v=>'('+renderExpression(v)+')').join(' · ');
  return '['+renderExpression(expr.numerator)+'] / ['+renderExpression(expr.denominator)+']';
}
