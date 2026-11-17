export type Slice={tau:number;values:number[];boundary:number|null};
/** Differences finites in x=log S; low S/high S boundary approximation. */
export function solveFD(kind:'digital'|'put',american:boolean,n:number,m:number,T:number,halfSteps:number){
 const K=100,r=.05,sigma=.2,xmin=Math.log(25),xmax=Math.log(300),dx=(xmax-xmin)/n,dt=T/m;
 const S=Array.from({length:n+1},(_,i)=>Math.exp(xmin+i*dx));
 const intrinsic=S.map(s=>kind==='put'?Math.max(K-s,0):Number(s>K));
 let v=intrinsic.slice(),tau=0,maxResidual=0;const slices:Slice[]=[];
 const lower=.5*sigma*sigma/(dx*dx)-(r-.5*sigma*sigma)/(2*dx),middle=-sigma*sigma/(dx*dx)-r,upper=.5*sigma*sigma/(dx*dx)+(r-.5*sigma*sigma)/(2*dx);
 const boundary=(t:number)=>kind==='digital'?[0,Math.exp(-r*t)]:[american?K-S[0]:Math.max(K*Math.exp(-r*t)-S[0],0),0];
 const record=()=>{const hits=S.map((s,i)=>({s,i})).filter(({s,i})=>s<K&&intrinsic[i]>1e-8&&v[i]-intrinsic[i]<1e-7);slices.push({tau,values:v.slice(),boundary:hits.length?hits[hits.length-1].s:null});};record();
 function advance(h:number,theta:number){
  const nextT=tau+h,[left,right]=boundary(nextT),N=n-1,A=-theta*h*lower,B=1-theta*h*middle,C=-theta*h*upper;
  const rhs=Array.from({length:N},(_,j)=>{const i=j+1;return v[i]+(1-theta)*h*(lower*v[i-1]+middle*v[i]+upper*v[i+1]);});rhs[0]-=A*left;rhs[N-1]-=C*right;
  let w:number[];
  if(american){w=v.slice(1,n);let done=false;for(let it=0;it<12000;it++){for(let j=0;j<N;j++){const residual=(rhs[j]-(j?A*w[j-1]:0)-(j<N-1?C*w[j+1]:0))/B;w[j]=Math.max(intrinsic[j+1],w[j]+1.2*(residual-w[j]));}let error=0;for(let j=0;j<N;j++){const gap=w[j]-intrinsic[j+1],res=B*w[j]+(j?A*w[j-1]:0)+(j<N-1?C*w[j+1]:0)-rhs[j];error=Math.max(error,-gap,-res,Math.abs(gap*res));}if(error<1e-8){maxResidual=Math.max(maxResidual,error);done=true;break;}}if(!done)throw Error('PSOR no converge');}
  else{const cp=Array(N).fill(0),dp=Array(N).fill(0);cp[0]=C/B;dp[0]=rhs[0]/B;for(let j=1;j<N;j++){const denom=B-A*cp[j-1];cp[j]=C/denom;dp[j]=(rhs[j]-A*dp[j-1])/denom;}w=Array(N);w[N-1]=dp[N-1];for(let j=N-2;j>=0;j--)w[j]=dp[j]-cp[j]*w[j+1];}
  v=[left,...w,right];tau=nextT;
 }
 for(let i=0;i<halfSteps;i++)advance(dt/2,1);
 for(let i=halfSteps/2;i<m;i++){advance(dt,.5);if(american)record();}
 if(!american)record();return {S,values:v,slices,dx,dt,maxResidual};
}
export function gamma(S:number[],v:number[]){return S.slice(1,-1).map((s,j)=>{const i=j+1,h1=S[i]-S[i-1],h2=S[i+1]-S[i];return 2*((v[i+1]-v[i])/h2-(v[i]-v[i-1])/h1)/(h1+h2);});}
