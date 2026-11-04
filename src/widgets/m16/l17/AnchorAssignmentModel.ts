export type Box = readonly [number,number,number,number];
export type GroundTruth = {id:string;box:Box};
export type Status = 'positive' | 'negative' | 'ignore';
export type Anchor = {index:number;cx:number;cy:number;box:Box;ious:number[];target:number;maxIou:number;forcedBy:number[];status:Status};

// Geometría didáctica, no detecciones de una imagen ni datos medidos.
export const groundTruth:GroundTruth[] = [
  {id:'A',box:[24,28,39,50]},
  {id:'B',box:[36,34,84,60]},
];
export function iou(a:Box,b:Box):number {
  const intersection=Math.max(0,Math.min(a[2],b[2])-Math.max(a[0],b[0])) * Math.max(0,Math.min(a[3],b[3])-Math.max(a[1],b[1]));
  const area=(v:Box)=>Math.max(0,v[2]-v[0])*Math.max(0,v[3]-v[1]);
  const union=area(a)+area(b)-intersection;
  return union>0?intersection/union:0;
}

// Una escala y proporción en una rejilla de 5 × 5; ratio = anchura/altura.
export function assign(scale:number,ratio:number,positive:number,negative:number,force:boolean):Anchor[] {
  const width=scale*Math.sqrt(ratio),height=scale/Math.sqrt(ratio);
  const anchors=Array.from({length:25},(_,index)=>{
    const cx=10+20*(index%5),cy=10+20*Math.floor(index/5);
    const box:Box=[cx-width/2,cy-height/2,cx+width/2,cy+height/2];
    const ious=groundTruth.map(gt=>iou(box,gt.box));
    // Un anchor solo tiene un objetivo; gana el IoU mayor y, en empate, A.
    const target=ious[1]>ious[0]?1:0;
    return {index,cx,cy,box,ious,target,maxIou:ious[target],forcedBy:[] as number[],status:'ignore' as Status};
  });
  for(let j=0;j<groundTruth.length;j++) {
    const best=Math.max(...anchors.map(anchor=>anchor.ious[j]));
    if(best>0) for(const anchor of anchors) if(Math.abs(anchor.ious[j]-best)<1e-12) anchor.forcedBy.push(j);
  }
  for(const anchor of anchors) {
    anchor.status=anchor.maxIou>=positive || (force && anchor.forcedBy.length>0) ? 'positive' : anchor.maxIou<negative ? 'negative' : 'ignore';
  }
  return anchors;
}
