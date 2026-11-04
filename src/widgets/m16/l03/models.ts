import { rng } from '@/widgets/kit';

export type Edge={out:number;input:number;weight:number};
export function gradientModel(stride:number,pad:number,dilation:number){
 const n=4,k=2,effective=dilation*(k-1)+1,size=Math.floor((n+2*pad-effective)/stride)+1;
 const x=Array.from({length:16},(_,i)=>i+1),w=[1,2,3,4],delta=Array.from({length:size*size},(_,i)=>1+i%3),y=Array(size*size).fill(0),dx=Array(16).fill(0),dw=Array(4).fill(0),edges:Edge[]=[];
 for(let row=0;row<size;row++)for(let col=0;col<size;col++)for(let ky=0;ky<k;ky++)for(let kx=0;kx<k;kx++){
  const iy=row*stride+ky*dilation-pad,ix=col*stride+kx*dilation-pad;if(iy<0||iy>=n||ix<0||ix>=n)continue;
  const out=row*size+col,input=iy*n+ix,weight=ky*k+kx;edges.push({out,input,weight});y[out]+=x[input]*w[weight];dx[input]+=delta[out]*w[weight];dw[weight]+=delta[out]*x[input];
 }
 return {size,x,w,delta,y,dx,dw,db:delta.reduce((a,b)=>a+b,0),edges};
}
export function coverage(k:number,stride:number){const input=3,size=(input-1)*stride+k;const values=Array(size*size).fill(0);for(let y=0;y<input;y++)for(let x=0;x<input;x++)for(let u=0;u<k;u++)for(let v=0;v<k;v++)values[(y*stride+u)*size+x*stride+v]++;return {input,size,values};}
export type Method='transpose'|'bilinear'|'shuffle';
export function upsample(method:Method,seed:number,pattern:'constant'|'shape',n=3){
 const random=rng(seed),weights=Array.from({length:9},()=>2*random.uniform()-1),shuffleWeights=Array.from({length:4},()=>2*random.uniform()-1);
 const input=Array.from({length:n*n},(_,i)=>pattern==='constant'?1:(i===Math.floor(n/2)*n+Math.floor(n/2)?1:0)),size=2*n,output=Array(size*size).fill(0);
 if(method==='transpose'){
  for(let y=0;y<n;y++)for(let x=0;x<n;x++)for(let u=0;u<3;u++)for(let v=0;v<3;v++){const oy=2*y+u-1,ox=2*x+v-1;if(oy>=0&&oy<size&&ox>=0&&ox<size)output[oy*size+ox]+=input[y*n+x]*weights[u*3+v];}
 }else if(method==='shuffle'){
  for(let y=0;y<n;y++)for(let x=0;x<n;x++)for(let a=0;a<2;a++)for(let b=0;b<2;b++)output[(2*y+a)*size+2*x+b]=input[y*n+x]*shuffleWeights[2*a+b];
 }else{
  const resized=Array(size*size).fill(0),at=(y:number,x:number)=>input[Math.max(0,Math.min(n-1,y))*n+Math.max(0,Math.min(n-1,x))];
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){const fy=(y+.5)/2-.5,fx=(x+.5)/2-.5,y0=Math.floor(fy),x0=Math.floor(fx),dy=fy-y0,dx=fx-x0;resized[y*size+x]=at(y0,x0)*(1-dy)*(1-dx)+at(y0,x0+1)*(1-dy)*dx+at(y0+1,x0)*dy*(1-dx)+at(y0+1,x0+1)*dy*dx;}
  for(let y=0;y<size;y++)for(let x=0;x<size;x++)for(let u=0;u<3;u++)for(let v=0;v<3;v++){const iy=y+u-1,ix=x+v-1;if(iy>=0&&iy<size&&ix>=0&&ix<size)output[y*size+x]+=resized[iy*size+ix]*weights[u*3+v];}
 }
 const sums=Array(4).fill(0),counts=Array(4).fill(0);for(let y=1;y<size-1;y++)for(let x=1;x<size-1;x++){const i=2*(y%2)+x%2;sums[i]+=output[y*size+x];counts[i]++;}
 const phases=sums.map((v,i)=>v/counts[i]),mean=phases.reduce((a,b)=>a+b,0)/4,spread=Math.sqrt(phases.reduce((a,b)=>a+(b-mean)**2,0)/4);
 return {input,weights,shuffleWeights,output,phases,spread};
}
