type Row={u:number;a0:number;l:number;a1:number;y:number;prob:number;pa:number};
function solve(a:number[][],b:number[]):number[]{
  const n=b.length,mat=a.map((row,i)=>[...row,b[i]]);
  for(let j=0;j<n;j++){
    let pivot=j;for(let i=j+1;i<n;i++)if(Math.abs(mat[i][j])>Math.abs(mat[pivot][j]))pivot=i;
    if(Math.abs(mat[pivot][j])<1e-12)throw new Error('Matriz singular');
    [mat[j],mat[pivot]]=[mat[pivot],mat[j]];
    const q=mat[j][j];for(let k=j;k<=n;k++)mat[j][k]/=q;
    for(let i=0;i<n;i++)if(i!==j){const z=mat[i][j];for(let k=j;k<=n;k++)mat[i][k]-=z*mat[j][k];}
  }return mat.map(row=>row[n]);
}
export function dagModel(){
  const rows:Row[]=[];
  for(const u of [0,1])for(const a0 of [0,1])for(const a1 of [0,1]){
    const l=a0^u,p1=l?.8:.2,pa=a1?p1:1-p1,prob=(u?.3:.7)*.5*pa;
    rows.push({u,a0,l,a1,y:a1+l+u,prob,pa});
  }
  const regress=(adjust:boolean)=>{
    const design=rows.map(r=>adjust?[1,r.a0,r.a1,r.l]:[1,r.a0,r.a1]),n=design[0].length;
    const gram=Array.from({length:n},(_,i)=>Array.from({length:n},(_,j)=>rows.reduce((s,r,k)=>s+r.prob*design[k][i]*design[k][j],0)));
    const rhs=Array.from({length:n},(_,i)=>rows.reduce((s,r,k)=>s+r.prob*design[k][i]*r.y,0));return solve(gram,rhs);
  };
  const crude=regress(false),adjusted=regress(true);
  const g=(a:number,b:number)=>[0,1].reduce((sum,u)=>sum+(u?.3:.7)*(b+(a^u)+u),0);
  const ipw=(a:number,b:number)=>rows.reduce((sum,r)=>sum+(r.a0===a&&r.a1===b?r.prob*r.y/(.5*r.pa):0),0);
  const natural=rows.reduce((s,r)=>s+r.prob*r.y*(r.a0?2:-2),0);
  return {truth:g(1,1)-g(0,0),noAdjust:crude[1]+crude[2],adjust:adjusted[1]+adjusted[2],weighted:ipw(1,1)-ipw(0,0),g0:g(0,0),g1:g(1,1),natural};
}

export type PathState={prob:number;l:number;belief:number;unweighted:number;stabilized:number;allOne:boolean};
const next=(l:number,a:number)=>.12+.65*l-.1*a;
const action=(l:number,a:number)=>{const p=l?.85:.15;return a?p:1-p;};
export function paths(periods:number):PathState[]{
  let current:PathState[]=[{prob:.6,l:0,belief:.4,unweighted:1,stabilized:1,allOne:true},{prob:.4,l:1,belief:.4,unweighted:1,stabilized:1,allOne:true}];
  for(let t=0;t<periods;t++){
    const result:PathState[]=[];
    for(const r of current)for(const a of [0,1]){
      const den=action(r.l,a),num=(1-r.belief)*action(0,a)+r.belief*action(1,a);
      const posterior=r.belief*action(1,a)/num,belief=(1-posterior)*next(0,a)+posterior*next(1,a);
      for(const l of [0,1]){const prob=l?next(r.l,a):1-next(r.l,a);result.push({prob:r.prob*den*prob,l,belief,unweighted:r.unweighted/den,stabilized:r.stabilized*num/den,allOne:r.allOne&&a===1});}
    }current=result;
  }return current;
}
export function alwaysRisk(periods:number){let risk=.4;for(let t=0;t<periods;t++)risk=(1-risk)*next(0,1)+risk*next(1,1);return risk;}
export function metrics(states:PathState[],kind:'unweighted'|'stabilized',cap:number|null,periods:number){
  const used=states.map(s=>cap===null?s[kind]:Math.min(s[kind],cap));
  const raw=states.reduce((z,s)=>z+s.prob*s[kind],0),mean=states.reduce((z,s,i)=>z+s.prob*used[i],0);
  const second=states.reduce((z,s,i)=>z+s.prob*used[i]**2,0),ess=mean*mean/second;
  // La segunda lectura es HT bajo el régimen siempre tratar; su tope se aplica a Wᵤ.
  const z=states.map(s=>s.allOne?s.l*(cap===null?s.unweighted:Math.min(s.unweighted,cap)):0);
  const ht=states.reduce((sum,s,i)=>sum+s.prob*z[i],0),variance=states.reduce((sum,s,i)=>sum+s.prob*z[i]**2,0)-ht*ht;
  return {rawMean:raw,mean,ess,ht,bias:ht-alwaysRisk(periods),sd:Math.sqrt(Math.max(0,variance)/400),truth:alwaysRisk(periods)};
}
