export type Border='zero'|'circular';
export function shape(n:number,k:number,p:number,s:number,d:number){const effective=d*(k-1)+1,numerator=n+2*p-effective;return {effective,numerator,remainder:numerator>=0?numerator%s:null,out:numerator>=0?Math.floor(numerator/s)+1:0};}
export function matrix(size:number,dimension:1|2,kernel:number[],border:Border){
 const count=dimension===1?size:size*size, width=dimension===1?3:9;
 const a=Array.from({length:count},()=>Array(count).fill(0) as number[]);
 const contributors=Array.from({length:count},()=>Array.from({length:count},()=>[] as number[]));
 for(let row=0;row<count;row++)for(let t=0;t<width;t++){
  const y=dimension===1?0:Math.floor(row/size),x=row%size,dy=dimension===1?0:Math.floor(t/3)-1,dx=t%3-1;
  let ix=x+dx,iy=y+dy;if(border==='circular'){ix=(ix%size+size)%size;iy=(iy%size+size)%size;}
  if(ix>=0&&ix<size&&iy>=0&&iy<(dimension===1?1:size)){const col=iy*size+ix;a[row][col]+=kernel[t];contributors[row][col].push(t);}
 }
 return {a,contributors};
}
export const source=Array.from({length:16},(_,i)=>i+1);
export const filters=[[1,0,0,1],[-1,1,1,-1]];
export function windowAt(position:number){const y=Math.floor(position/3),x=position%3;return [source[y*4+x],source[y*4+x+1],source[(y+1)*4+x],source[(y+1)*4+x+1]];}
export function dot(a:number[],b:number[]){return a.reduce((sum,v,i)=>sum+v*b[i],0);}
export function channelValue(c:number,y:number,x:number){return 2*(c+1)+4*y+x;}
export function channelWeight(f:number,c:number,y:number,x:number){return (f+1)*(c+1)*(2*y+x+1)/8;}
export function partials(cin:number,f:number,pos:number){const y=Math.floor(pos/3),x=pos%3;return Array.from({length:cin},(_,c)=>{let sum=0;for(let ky=0;ky<2;ky++)for(let kx=0;kx<2;kx++)sum+=channelValue(c,y+ky,x+kx)*channelWeight(f,c,ky,kx);return sum;});}
