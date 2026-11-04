export type Box = readonly [number,number,number,number];
export type Sample = {x:number;y:number;value:number};
export type Bin = {row:number;column:number;value:number;samples:Sample[];cells:[number,number][]};

// Mapa artificial de un canal, índices enteros (columna x, fila y).
export const grid:number[][] = Array.from({length:6},(_,y)=>Array.from({length:6},(_,x)=>(x+1)+2*(y+1)+(x+2*y)%3));
export const roi=(x:number,y:number):Box=>[x,y,x+2.4,y+2.6];

export function bilinear(x:number,y:number):number {
  const x0=Math.floor(x),y0=Math.floor(y),x1=Math.min(x0+1,5),y1=Math.min(y0+1,5);
  const dx=x-x0,dy=y-y0;
  return (1-dx)*(1-dy)*grid[y0][x0]+dx*(1-dy)*grid[y0][x1]+(1-dx)*dy*grid[y1][x0]+dx*dy*grid[y1][x1];
}

// Equivale a torchvision roi_align aligned=True, sampling_ratio=2 y salida 2×2,
// para las regiones del control, cuyas muestras quedan dentro del mapa.
export function align(box:Box):Bin[] {
  const [x1,y1,x2,y2]=box;
  const bw=(x2-x1)/2,bh=(y2-y1)/2;
  return Array.from({length:4},(_,index)=>{
    const row=Math.floor(index/2),column=index%2;
    const samples=Array.from({length:4},(_,k)=>{
      const x=x1-.5+(column+(k%2+.5)/2)*bw;
      const y=y1-.5+(row+(Math.floor(k/2)+.5)/2)*bh;
      return {x,y,value:bilinear(x,y)};
    });
    return {row,column,samples,cells:[],value:samples.reduce((sum,p)=>sum+p.value,0)/4};
  });
}

// RoIPool clásico: redondeo al entero más próximo, extremos inclusivos,
// división con floor/ceil y máximo de celdas en cada bin.
export function pool(box:Box):Bin[] {
  const [x1,y1,x2,y2]=box;
  const sx=Math.floor(x1+.5),sy=Math.floor(y1+.5),ex=Math.floor(x2+.5),ey=Math.floor(y2+.5);
  const width=Math.max(ex-sx+1,1),height=Math.max(ey-sy+1,1);
  return Array.from({length:4},(_,index)=>{
    const row=Math.floor(index/2),column=index%2;
    const left=Math.max(0,Math.min(6,sx+Math.floor(column*width/2)));
    const right=Math.max(0,Math.min(6,sx+Math.ceil((column+1)*width/2)));
    const top=Math.max(0,Math.min(6,sy+Math.floor(row*height/2)));
    const bottom=Math.max(0,Math.min(6,sy+Math.ceil((row+1)*height/2)));
    const cells:[number,number][]=[];
    for(let y=top;y<bottom;y++) for(let x=left;x<right;x++) cells.push([x,y]);
    return {row,column,cells,samples:[],value:cells.length?Math.max(...cells.map(([x,y])=>grid[y][x])):0};
  });
}
