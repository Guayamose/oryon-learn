export type NotePoint = { x: [number, number]; outer: number; iter: number };
export type NoteStage = { outer: number; rho: number; alpha: number; x: [number, number]; h: number; loss: number; gradNorm: number; iter: number; status: string };
export function noteH([a,b]: [number,number]) { return 4*Math.sinh(a*b/2)**2; }
export function noteGradH([a,b]: [number,number]): [number,number] { const v=2*Math.sinh(a*b); return [v*b,v*a]; }
export function noteBase([a,b]: [number,number]) { return .5*(2.64-1.6*(a+b)+1.05*a*a+1.69*b*b); }
export function noteAugmented(x: [number,number],alpha: number,rho: number) { const hx=noteH(x);return noteBase(x)+alpha*hx+rho*hx*hx/2; }
export function noteGradient([a,b]: [number,number],alpha: number,rho: number): [number,number] {
  const gh=noteGradH([a,b]), multiplier=alpha+rho*noteH([a,b]);
  return [1.05*a-.8+multiplier*gh[0],1.69*b-.8+multiplier*gh[1]];
}

export function noteTrajectory(initial: [number,number],rho0: number,outer=6,maxInner=100) {
  let x: [number,number]=[...initial],alpha=0,rho=rho0;
  const points: NotePoint[]=[{x:[...x],outer:-1,iter:0}],stages: NoteStage[]=[];
  for(let k=0;k<outer;k++) {
    let H=[[1,0],[0,1]], status='límite de iteraciones', iter=0;
    for(;iter<maxInner;iter++) {
      const f=noteAugmented(x,alpha,rho),g=noteGradient(x,alpha,rho);
      if (Math.hypot(...g)<1e-8) {status='gradiente pequeño';break;}
      let p=[-H[0][0]*g[0]-H[0][1]*g[1],-H[1][0]*g[0]-H[1][1]*g[1]];
      let dot=g[0]*p[0]+g[1]*p[1];
      if (!(dot<0)) {H=[[1,0],[0,1]];p=g.map(v=>-v);dot=-(g[0]**2+g[1]**2);}
      let step=1, yx: [number,number]=[...x], fn=Infinity;
      do {yx=[x[0]+step*p[0],x[1]+step*p[1]];fn=noteAugmented(yx,alpha,rho);if(Number.isFinite(fn)&&fn<=f+1e-4*step*dot) break;step*=.5;} while(step>1e-14);
      if (!(Number.isFinite(fn)&&fn<=f+1e-4*step*dot)) {status='búsqueda lineal detenida';break;}
      const newG=noteGradient(yx,alpha,rho),s=[yx[0]-x[0],yx[1]-x[1]],y=[newG[0]-g[0],newG[1]-g[1]];
      const sy=s[0]*y[0]+s[1]*y[1];
      if(sy>1e-14) {
        const Hy=[H[0][0]*y[0]+H[0][1]*y[1],H[1][0]*y[0]+H[1][1]*y[1]], yHy=y[0]*Hy[0]+y[1]*Hy[1], fct=(sy+yHy)/(sy*sy);
        H=H.map((row,i)=>row.map((v,j)=>v+fct*s[i]*s[j]-(Hy[i]*s[j]+s[i]*Hy[j])/sy));
      } else H=[[1,0],[0,1]];
      x=yx; points.push({x:[...x],outer:k,iter:iter+1});
    }
    stages.push({outer:k,rho,alpha,x:[...x],h:noteH(x),loss:noteBase(x),gradNorm:Math.hypot(...noteGradient(x,alpha,rho)),iter,status});
    alpha+=rho*noteH(x);rho*=5;
  }
  return {initial,rho0,points,stages};
}
