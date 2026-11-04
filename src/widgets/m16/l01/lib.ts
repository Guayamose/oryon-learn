import { rng } from '@/widgets/kit';

export type ImageGrid={width:number;height:number;values:number[]};
export type Border='edge'|'zero'|'wrap';
export function imageModel(width=32,height=32,noise=0):ImageGrid{
 const random=rng(1601);
 const values=Array.from({length:width*height},(_,i)=>{const x=i%width,y=Math.floor(i/width); const disk=(x-21)**2+(y-11)**2<6**2; const box=x>=4&&x<14&&y>=5&&y<25;return .12+(box?.45:0)+(disk?.35:0)+noise*(random.uniform()-.5);});
 return {width,height,values};
}
export function correlate(image:ImageGrid,kernel:number[],size:number,border:Border='edge'):ImageGrid{
 const {width,height,values}=image, radius=Math.floor(size/2);
 const at=(x:number,y:number)=>{if(border==='zero'&&(x<0||x>=width||y<0||y>=height))return 0;if(border==='wrap'){x=(x%width+width)%width;y=(y%height+height)%height;}else{x=Math.min(width-1,Math.max(0,x));y=Math.min(height-1,Math.max(0,y));}return values[y*width+x];};
 return {width,height,values:values.map((_,i)=>{const x=i%width,y=Math.floor(i/width);let out=0;for(let ky=0;ky<size;ky++)for(let kx=0;kx<size;kx++)out+=kernel[ky*size+kx]*at(x+kx-radius,y+ky-radius);return out;})};
}
export function gaussian(sigma:number):number[]{if(sigma===0)return [1];const radius=Math.ceil(3*sigma);const a=Array.from({length:radius*2+1},(_,i)=>Math.exp(-.5*((i-radius)/sigma)**2));const sum=a.reduce((x,y)=>x+y,0);return a.map(x=>x/sum);}
export function blur(image:ImageGrid,sigma:number):ImageGrid{if(sigma===0)return image;const g=gaussian(sigma);const k=g.flatMap(y=>g.map(x=>x*y));return correlate(image,k,g.length,'edge');}
export const sobelX=[-1,0,1,-2,0,2,-1,0,1].map(x=>x/8);
export const sobelY=[-1,-2,-1,0,0,0,1,2,1].map(x=>x/8);
export function gradient(image:ImageGrid){return {gx:correlate(image,sobelX,3),gy:correlate(image,sobelY,3)};}
export function frequencyResponse(sigma:number,frequency:number):number{const g=gaussian(sigma),center=(g.length-1)/2;return g.reduce((s,v,i)=>s+v*Math.cos(2*Math.PI*frequency*(i-center)),0);}
export function stripe(frequency:number,width=64):number[]{return Array.from({length:width},(_,x)=>Math.cos(2*Math.PI*frequency*x));}
export function filterPeriodic(a:number[],sigma:number):number[]{const g=gaussian(sigma),center=(g.length-1)/2;return a.map((_,x)=>g.reduce((s,v,i)=>s+v*a[(x+i-center+a.length)%a.length],0));}
