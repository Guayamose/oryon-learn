export type Params={v0:number;theta:number;kappa:number;xi:number;rho:number};
type C=[number,number];
const add=(a:C,b:C):C=>[a[0]+b[0],a[1]+b[1]], sub=(a:C,b:C):C=>[a[0]-b[0],a[1]-b[1]], mul=(a:C,b:C):C=>[a[0]*b[0]-a[1]*b[1],a[0]*b[1]+a[1]*b[0]], scale=(a:C,s:number):C=>[a[0]*s,a[1]*s], div=(a:C,b:C):C=>{const q=b[0]*b[0]+b[1]*b[1];return [(a[0]*b[0]+a[1]*b[1])/q,(a[1]*b[0]-a[0]*b[1])/q];}, exp=(a:C):C=>{const e=Math.exp(a[0]);return [e*Math.cos(a[1]),e*Math.sin(a[1])];}, log=(a:C):C=>[Math.log(Math.hypot(...a)),Math.atan2(a[1],a[0])], sqrt=(a:C):C=>{const t=Math.hypot(...a),x=Math.sqrt(Math.max(0,(t+a[0])/2)),y=Math.sqrt(Math.max(0,(t-a[0])/2))*(a[1]<0?-1:1);return [x,y];};
const one:C=[1,0];
export function heston(u:number,S:number,r:number,T:number,p:Params):C{
 const {v0,theta,kappa,xi,rho}=p, iu:C=[0,u], beta:C=[kappa,-rho*xi*u], d=sqrt(add(mul(beta,beta),scale(add([u*u,0],iu),xi*xi))), g=div(sub(beta,d),add(beta,d)), e=exp(scale(d,-T));
 const cc=add(scale(iu,Math.log(S)+r*T),scale(sub(scale(sub(beta,d),T),scale(log(div(sub(one,mul(g,e)),sub(one,g))),2)),kappa*theta/(xi*xi)));
 const dd=scale(div(mul(sub(beta,d),sub(one,e)),sub(one,mul(g,e))),v0/(xi*xi)); return exp(add(cc,dd));
}
export function cosPrice(S:number,K:number,r:number,T:number,p:Params,N=128,L=10){
 const {v0,theta,kappa}=p, c1=Math.log(S/K)+r*T-.5*(theta*T+(v0-theta)*(1-Math.exp(-kappa*T))/kappa), width=L*Math.sqrt(Math.max(v0,theta)*T+.05*T*T),a=c1-width,b=c1+width;
 if(a>=0 || b<=0)return NaN; let sum=0;
 for(let j=0;j<N;j++){const u=j*Math.PI/(b-a),psi=j===0?-a:Math.sin(-u*a)/u,chi=(1*(Math.cos(-u*a)+u*Math.sin(-u*a))-Math.exp(a))/(1+u*u),V=2*K/(b-a)*(psi-chi)*(j===0?.5:1),ph=heston(u,S,r,T,p),angle=-u*(Math.log(K)+a);sum+=(ph[0]*Math.cos(angle)-ph[1]*Math.sin(angle))*V;}
 return Math.exp(-r*T)*sum+S-K*Math.exp(-r*T);
}
export function bs(S:number,K:number,r:number,T:number,s:number){const d1=(Math.log(S/K)+(r+.5*s*s)*T)/(s*Math.sqrt(T)),d2=d1-s*Math.sqrt(T);return S*norm(d1)-K*Math.exp(-r*T)*norm(d2);}
function norm(x:number){const s=x<0?-1:1,z=Math.abs(x)/Math.SQRT2,t=1/(1+.3275911*z),erf=1-((((((1.061405429*t-1.453152027)*t)+1.421413741)*t-.284496736)*t+.254829592)*t)*Math.exp(-z*z);return .5*(1+s*erf);}
export function iv(price:number,S:number,K:number,r:number,T:number){const intrinsic=Math.max(S-K*Math.exp(-r*T),0);if(!Number.isFinite(price)||price<=intrinsic+1e-5||price>=S-1e-5)return NaN;let lo=.001,hi=3;for(let i=0;i<45;i++){const mid=(lo+hi)/2;if(bs(S,K,r,T,mid)<price)lo=mid;else hi=mid;}return (lo+hi)/2;}
export const base:Params={v0:.04,theta:.04,kappa:1.5,xi:.5,rho:-.7};
