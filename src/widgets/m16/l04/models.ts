export type Border='circular'|'zero';
export type Operator='box'|'sobel'|'dense';
export const image=Array.from({length:25},(_,i)=>{const y=Math.floor(i/5),x=i%5;return (x===0&&y<3?1:0)+(x===3&&y>=2?.5:0);});
export function shift(a:number[],dx:number,dy:number,border:Border){return a.map((_,i)=>{const y=Math.floor(i/5)-dy,x=i%5-dx;if(border==='zero'&&(x<0||x>=5||y<0||y>=5))return 0;return a[((y%5+5)%5)*5+(x%5+5)%5];});}
export function apply(a:number[],operator:Operator,border:Border){
 if(operator==='dense')return Array.from({length:25},(_,i)=>a.reduce((sum,v,j)=>sum+v*((i*7+j*11)%17-8)/425,0));
 const k=operator==='box'?Array(9).fill(1/9):[-1,0,1,-2,0,2,-1,0,1].map(v=>v/8);
 return a.map((_,i)=>{const y=Math.floor(i/5),x=i%5;let sum=0;for(let u=0;u<3;u++)for(let v=0;v<3;v++){let iy=y+u-1,ix=x+v-1;if(border==='zero'&&(iy<0||iy>=5||ix<0||ix>=5))continue;iy=(iy%5+5)%5;ix=(ix%5+5)%5;sum+=k[u*3+v]*a[iy*5+ix];}return sum;});
}
export function square(dx:number,dy:number,border:Border,operator:Operator){const moved=shift(image,dx,dy,border),a=apply(moved,operator,border),b=shift(apply(image,operator,border),dx,dy,border),diff=a.map((v,i)=>v-b[i]);return {moved,a,b,diff,rms:Math.sqrt(diff.reduce((s,v)=>s+v*v,0)/25)};}
export type PoolMode='max'|'average';
export function pool(input:number[],stride:number,mode:PoolMode){const size=Math.floor((4-2)/stride)+1,output:number[]=[],grad=Array(16).fill(0),windows:number[][]=[],winners:number[][]=[];
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){const ids=[y*stride*4+x*stride,y*stride*4+x*stride+1,(y*stride+1)*4+x*stride,(y*stride+1)*4+x*stride+1];const vals=ids.map(i=>input[i]);const max=Math.max(...vals);const chosen=mode==='max'?[ids[vals.indexOf(max)]]:ids;output.push(mode==='max'?max:vals.reduce((a,b)=>a+b,0)/4);windows.push(ids);winners.push(chosen);for(const i of chosen)grad[i]+=mode==='max'?1:.25;}
 return {size,output,grad,windows,winners};
}
