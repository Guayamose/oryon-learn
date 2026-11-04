export const WIDTH=80, HEIGHT=48;
export type Category='sky'|'building'|'road'|'sidewalk'|'tree'|'car'|'person';
export type Pixel={category:Category;instance:number|null};
export type View='semantic'|'instance'|'panoptic';

const inside=(x:number,y:number,x1:number,y1:number,x2:number,y2:number)=>x>=x1 && x<x2 && y>=y1 && y<y2;
const disk=(x:number,y:number,cx:number,cy:number,r:number)=>(x-cx)**2+(y-cy)**2<=r*r;

// Escena urbana artificial en una malla; el último objeto que cubre el píxel gana.
export function pixelAt(x:number,y:number):Pixel {
  if(!Number.isInteger(x)||!Number.isInteger(y)||x<0||x>=WIDTH||y<0||y>=HEIGHT) throw new RangeError('Píxel fuera de la escena');
  let pixel:Pixel={category:'sky',instance:null};
  if(inside(x,y,0,7,26,28)||inside(x,y,54,5,80,28)) pixel={category:'building',instance:null};
  if(inside(x,y,0,28,80,32)) pixel={category:'sidewalk',instance:null};
  if(y>=32) pixel={category:'road',instance:null};
  if(disk(x,y,43,16,7)||inside(x,y,42,17,45,29)) pixel={category:'tree',instance:null};
  if(inside(x,y,10,30,23,36)||inside(x,y,13,27,20,30)||disk(x,y,12,36,2)||disk(x,y,20,36,2)) pixel={category:'car',instance:1};
  if(inside(x,y,51,30,68,36)||inside(x,y,55,27,64,30)||disk(x,y,54,36,2)||disk(x,y,65,36,2)) pixel={category:'car',instance:2};
  if(disk(x,y,33,22,2)||inside(x,y,32,24,35,32)) pixel={category:'person',instance:1};
  if(disk(x,y,38,22,2)||inside(x,y,37,24,40,32)) pixel={category:'person',instance:2};
  return pixel;
}

export function viewKey(pixel:Pixel,view:View):string {
  if(view==='semantic') return pixel.category;
  if(view==='instance') return pixel.instance===null?'unassigned':`${pixel.category}:${pixel.instance}`;
  return pixel.instance===null?pixel.category:`${pixel.category}:${pixel.instance}`;
}

export type Run={x:number;y:number;width:number;key:string};
// Rachas horizontales, exactamente equivalentes al mosaico píxel a píxel.
export function runs(view:View):Run[] {
  const output:Run[]=[];
  for(let y=0;y<HEIGHT;y++) {
    let start=0,previous=viewKey(pixelAt(0,y),view);
    for(let x=1;x<=WIDTH;x++) {
      const key=x<WIDTH?viewKey(pixelAt(x,y),view):null;
      if(key!==previous) {output.push({x:start,y,width:x-start,key:previous});start=x;if(key!==null) previous=key;}
    }
  }
  return output;
}
