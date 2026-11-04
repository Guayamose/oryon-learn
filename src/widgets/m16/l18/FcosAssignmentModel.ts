export type Box=readonly [number,number,number,number];
export type ObjectBox={id:string;box:Box};
export type Level=8|16|32;
export type Candidate={object:number;distances:readonly [number,number,number,number];maxDistance:number;area:number;centerness:number;inside:boolean;withinRange:boolean;eligible:boolean};
export type Point={index:number;x:number;y:number;candidates:Candidate[];target:number|null;distances:readonly [number,number,number,number]|null;centerness:number|null};

// Escena sintética reproducible en un lienzo de 128 × 96 píxeles.
export const boxes:ObjectBox[]=[{id:'A',box:[10,20,60,70]},{id:'B',box:[40,35,85,60]}];

// Intervalos: primer nivel [0, low], segundo (low, high], tercero (high, infinito).
export function pointsForLevel(stride:Level,low:number,high:number):Point[] {
  const columns=128/stride,rows=96/stride;
  const lower=stride===8?0:stride===16?low:high;
  const upper=stride===8?low:stride===16?high:Infinity;
  return Array.from({length:columns*rows},(_,index)=>{
    const x=(index%columns+.5)*stride,y=(Math.floor(index/columns)+.5)*stride;
    const candidates=boxes.map(({box},object)=>{
      const [x1,y1,x2,y2]=box;
      const distances=[x-x1,y-y1,x2-x,y2-y] as const;
      const maximum=Math.max(...distances),inside=distances.every(d=>d>0);
      const withinRange=maximum>lower && maximum<=upper;
      const [l,t,r,b]=distances;
      const centerness=inside?Math.sqrt(Math.min(l,r)/Math.max(l,r)*Math.min(t,b)/Math.max(t,b)):0;
      return {object,distances,maxDistance:maximum,area:(x2-x1)*(y2-y1),centerness,inside,withinRange,eligible:inside&&withinRange};
    });
    const eligible=candidates.filter(candidate=>candidate.eligible).sort((a,b)=>a.area-b.area||a.object-b.object);
    const chosen=eligible[0];
    return {index,x,y,candidates,target:chosen?.object??null,distances:chosen?.distances??null,centerness:chosen?.centerness??null};
  });
}
