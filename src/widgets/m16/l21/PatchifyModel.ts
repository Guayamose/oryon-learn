export type Size=32|224|384;
export type Patch=4|8|16|32;
export const DIMENSION=768,HEADS=12;
export const inputPixel=(size:number,x:number,y:number)=>((x+.5)/size+2*(y+.5)/size)/3;
export const weight=(x:number,y:number,channel:number)=>((x+2*y+3*channel)%7-3)/7;
export const bias=(channel:number)=>channel/8;

// El vector de un canal sigue orden por filas, primero x y después y.
export function flattenedPatch(size:Size,patch:Patch,row:number,column:number) {
  return Array.from({length:patch*patch},(_,i)=>inputPixel(size,column*patch+i%patch,row*patch+Math.floor(i/patch)));
}
export function projectLinear(size:Size,patch:Patch,row:number,column:number) {
  const values=flattenedPatch(size,patch,row,column);
  return [0,1].map(channel=>values.reduce((sum,value,i)=>sum+value*weight(i%patch,Math.floor(i/patch),channel),bias(channel)));
}
export function projectConv(size:Size,patch:Patch,row:number,column:number) {
  return [0,1].map(channel=>{
    let total=bias(channel);
    for(let y=0;y<patch;y++) for(let x=0;x<patch;x++)
      total+=inputPixel(size,column*patch+x,row*patch+y)*weight(x,y,channel);
    return total;
  });
}
export function cost(size:Size,patch:Patch,cls:boolean,bytesPerElement:2|4) {
  if(size%patch!==0)throw new Error('La imagen debe dividirse exactamente en parches');
  const rows=size/patch,patches=rows*rows,tokens=patches+Number(cls);
  const elements=HEADS*tokens*tokens,mac=2*tokens*tokens*DIMENSION;
  return {rows,patches,tokens,elements,bytes:elements*bytesPerElement,mac,flops:2*mac};
}
