type Weights=Record<string,number[]|number[][]>;
const sigmoid=(x:number)=>1/(1+Math.exp(-Math.max(-60,Math.min(60,x))));
export function infer(kind:string,p:Weights,a:number,b:number){
 const wi=p['rnn.weight_ih_l0'] as number[][],wh=p['rnn.weight_hh_l0'] as number[][],bi=p['rnn.bias_ih_l0'] as number[],bh=p['rnn.bias_hh_l0'] as number[],head=(p['head.weight'] as number[][])[0],bias=(p['head.bias'] as number[])[0],H=head.length;
 let h=Array(H).fill(0),c=Array(H).fill(0);const history:number[][]=[];
 for(let t=0;t<a+b;t++){
  const input=t<a?0:1,gi=wi.map((w,i)=>w[input]+bi[i]),gh=wh.map((w,i)=>w.reduce((v,x,j)=>v+x*h[j],bh[i]));
  if(kind==='LSTM'){
   const ii=gi.slice(0,H).map((v,i)=>sigmoid(v+gh[i])),f=gi.slice(H,2*H).map((v,i)=>sigmoid(v+gh[H+i])),g=gi.slice(2*H,3*H).map((v,i)=>Math.tanh(v+gh[2*H+i])),o=gi.slice(3*H,4*H).map((v,i)=>sigmoid(v+gh[3*H+i]));
   c=c.map((v,i)=>f[i]*v+ii[i]*g[i]);h=c.map((v,i)=>o[i]*Math.tanh(v));history.push([...c]);
  }else if(kind==='GRU'){
   const r=gi.slice(0,H).map((v,i)=>sigmoid(v+gh[i])),z=gi.slice(H,2*H).map((v,i)=>sigmoid(v+gh[H+i])),n=gi.slice(2*H,3*H).map((v,i)=>Math.tanh(v+r[i]*gh[2*H+i]));
   h=h.map((v,i)=>(1-z[i])*n[i]+z[i]*v);history.push([...h]);
  }else {h=gi.map((v,i)=>Math.tanh(v+gh[i]));history.push([...h])}
 }
 const logit=head.reduce((v,w,i)=>v+w*h[i],bias);return {probability:sigmoid(logit),history};
}
