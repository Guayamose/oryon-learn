export type LadderGraph = 'directo' | 'confundido';
export type LadderRung = 'asociacion' | 'intervencion' | 'contrafactual';
export type LadderAnswer = { numerator:number; denominator:number; probability:number };

/** U, Nₓ y Nᵧ son independientes; se conservan los exógenos en el contrafactual. */
export function ladderEnumerate(p:number,graph:LadderGraph) {
  if(!Number.isFinite(p)||p<0||p>1)throw Error('Probabilidad inválida');
  let obsNum=0,obsDen=0,doNum=0,cfNum=0,cfDen=0,total=0;
  const bern=(v:number,q:number)=>v?q:1-q;
  const outcome=(x:number,u:number,ny:number)=>graph==='directo' ? x^ny : (x&u)^ny;
  for(const u of [0,1])for(const nx of [0,1])for(const ny of [0,1]) {
    const weight=bern(u,p)*bern(nx,.2)*bern(ny,.1),x=u^nx,y=outcome(x,u,ny),y0=outcome(0,u,ny),y1=outcome(1,u,ny);
    total+=weight;
    if(x===1){obsDen+=weight;if(y===1)obsNum+=weight;}
    if(y1===1)doNum+=weight;
    if(x===1&&y===1){cfDen+=weight;if(y0===1)cfNum+=weight;}
  }
  const make=(numerator:number,denominator:number):LadderAnswer=>({numerator,denominator,probability:denominator>0?numerator/denominator:NaN});
  return {asociacion:make(obsNum,obsDen),intervencion:make(doNum,total),contrafactual:make(cfNum,cfDen),total};
}
