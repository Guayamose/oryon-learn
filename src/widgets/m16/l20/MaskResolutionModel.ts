export const SIZE=112;
export type Resolution=14|28|56;
export type Upsampling='nearest'|'bilinear';
export type Sample={resolution:Resolution;values:number[]};
export type Comparison={reconstructed:number[];classes:number[];tp:number;fp:number;fn:number;iou:number};

// Distancia a un segmento cerrado, para modelar una extremidad con grosor.
function capsule(x:number,y:number,ax:number,ay:number,bx:number,by:number,r:number) {
  const vx=bx-ax,vy=by-ay;
  const t=Math.max(0,Math.min(1,((x-ax)*vx+(y-ay)*vy)/(vx*vx+vy*vy)));
  return (x-ax-t*vx)**2+(y-ay-t*vy)**2<=r*r;
}
export function referenceMask():number[] {
  return Array.from({length:SIZE*SIZE},(_,i)=>{
    const x=i%SIZE+.5,y=Math.floor(i/SIZE)+.5;
    const head=(x-56)**2+(y-20)**2<=10**2;
    const body=((x-56)/15)**2+((y-48)/22)**2<=1;
    const arms=capsule(x,y,46,35,25,62,3.2)||capsule(x,y,66,35,88,61,3.2);
    const legs=capsule(x,y,49,62,40,101,4)||capsule(x,y,63,62,72,101,4);
    return Number(head||body||arms||legs);
  });
}
export function sampleMask(reference:number[],resolution:Resolution):Sample {
  const factor=SIZE/resolution;
  const values=Array.from({length:resolution*resolution},(_,i)=>{
    const column=i%resolution,row=Math.floor(i/resolution);
    let sum=0;
    for(let dy=0;dy<factor;dy++) for(let dx=0;dx<factor;dx++)
      sum+=reference[(row*factor+dy)*SIZE+column*factor+dx];
    return sum/(factor*factor);
  });
  return {resolution,values};
}
export function reconstruct(sample:Sample,mode:Upsampling):number[] {
  const n=sample.resolution,at=(x:number,y:number)=>sample.values[y*n+x];
  return Array.from({length:SIZE*SIZE},(_,i)=>{
    const x=i%SIZE,y=Math.floor(i/SIZE);
    if(mode==='nearest')return at(Math.floor(x*n/SIZE),Math.floor(y*n/SIZE));
    // Coordenadas en centros de celda; límite replicado en el borde.
    const gx=Math.max(0,Math.min(n-1,(x+.5)*n/SIZE-.5));
    const gy=Math.max(0,Math.min(n-1,(y+.5)*n/SIZE-.5));
    const x0=Math.floor(gx),y0=Math.floor(gy),x1=Math.min(n-1,x0+1),y1=Math.min(n-1,y0+1);
    const fx=gx-x0,fy=gy-y0;
    return (1-fy)*((1-fx)*at(x0,y0)+fx*at(x1,y0))+fy*((1-fx)*at(x0,y1)+fx*at(x1,y1));
  });
}
// classes: 0 fondo correcto, 1 acierto, 2 falso positivo, 3 falso negativo.
export function compare(reference:number[],reconstructed:number[],threshold:number):Comparison {
  let tp=0,fp=0,fn=0;
  const classes=reference.map((actual,i)=>{
    const predicted=reconstructed[i]>=threshold;
    if(actual&&predicted){tp++;return 1;}
    if(!actual&&predicted){fp++;return 2;}
    if(actual&&!predicted){fn++;return 3;}
    return 0;
  });
  const union=tp+fp+fn;
  return {reconstructed,classes,tp,fp,fn,iou:union?tp/union:1};
}
// Un trayecto por valor, con carreras horizontales, dibuja exactamente cada píxel.
export function rasterPaths(pixels:number[],width:number):Map<number,string> {
  const result=new Map<number,string>();
  for(let y=0;y<pixels.length/width;y++) {
    let start=0,value=pixels[y*width];
    for(let x=1;x<=width;x++) {
      const next=x<width?pixels[y*width+x]:null;
      if(next!==value){
        const path=`M${start} ${y}h${x-start}v1h-${x-start}z`;
        result.set(value,(result.get(value)??'')+path);
        start=x;if(next!==null)value=next;
      }
    }
  }
  return result;
}
