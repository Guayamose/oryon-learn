export type Category='person'|'tree';
export type Box=readonly [number,number,number,number];
export type Segment={id:string;category:Category;box:Box};
export type Match={truth:string;prediction:string;iou:number;intersection:number;union:number};
export type Metrics={tp:number;fp:number;fn:number;sq:number|null;rq:number|null;pq:number|null;matches:Match[];falsePositives:string[];falseNegatives:string[]};
export const WIDTH=64,HEIGHT=40;
export const truth:Segment[]=[
  {id:'A',category:'person',box:[8,8,14,16]}, {id:'B',category:'person',box:[25,8,31,16]},
  {id:'C',category:'person',box:[44,21,50,29]}, {id:'T',category:'tree',box:[48,2,62,7]},
];
export const predictions=(dx:number,dy:number):Segment[]=>[
  {id:'P1',category:'person',box:[8+dx,8+dy,14+dx,16+dy]},
  {id:'P2',category:'person',box:[26,8,32,16]}, {id:'P3',category:'person',box:[53,30,59,36]},
  {id:'P4',category:'tree',box:[48,3,62,8]},
];
const contains=(box:Box,x:number,y:number)=>x>=box[0]&&x<box[2]&&y>=box[1]&&y<box[3];

// Prioridad por orden en el array: el primer segmento cubriendo el píxel gana.
export function raster(segments:Segment[]):(string|null)[] {
  return Array.from({length:WIDTH*HEIGHT},(_,i)=>{
    const x=i%WIDTH,y=Math.floor(i/WIDTH);
    return segments.find(segment=>contains(segment.box,x,y))?.id ?? null;
  });
}
export function pairStats(dx:number,dy:number,actualId:string,predictionId:string) {
  const actual=raster(truth),predicted=raster(predictions(dx,dy));
  let intersection=0,union=0;
  for(let i=0;i<actual.length;i++) {
    const a=actual[i]===actualId,b=predicted[i]===predictionId;
    if(a&&b) intersection++;
    if(a||b) union++;
  }
  return {intersection,union,iou:union?intersection/union:0};
}
export function compute(dx:number,dy:number,category:Category):Metrics {
  const gs=truth.filter(x=>x.category===category), ps=predictions(dx,dy).filter(x=>x.category===category);
  const g=raster(truth),p=raster(predictions(dx,dy));
  const matches:Match[]=[];
  const gtArea=new Map(gs.map(s=>[s.id,g.filter(id=>id===s.id).length]));
  const predArea=new Map(ps.map(s=>[s.id,p.filter(id=>id===s.id).length]));
  for(const actual of gs) for(const estimate of ps) {
    let intersection=0;
    for(let i=0;i<g.length;i++) if(g[i]===actual.id&&p[i]===estimate.id) intersection++;
    const union=gtArea.get(actual.id)!+predArea.get(estimate.id)!-intersection;
    const iou=union>0?intersection/union:0;
    if(iou>.5) matches.push({truth:actual.id,prediction:estimate.id,iou,intersection,union});
  }
  if(new Set(matches.map(m=>m.truth)).size!==matches.length || new Set(matches.map(m=>m.prediction)).size!==matches.length) throw new Error('La partición no produjo emparejamiento único');
  const falseNegatives=gs.filter(s=>gtArea.get(s.id)!>0&&!matches.some(m=>m.truth===s.id)).map(s=>s.id);
  const falsePositives=ps.filter(s=>predArea.get(s.id)!>0&&!matches.some(m=>m.prediction===s.id)).map(s=>s.id);
  const tp=matches.length,fp=falsePositives.length,fn=falseNegatives.length,denominator=tp+.5*fp+.5*fn;
  const total=matches.reduce((sum,m)=>sum+m.iou,0);
  return {tp,fp,fn,sq:tp?total/tp:null,rq:denominator?tp/denominator:null,pq:denominator?total/denominator:null,matches,falsePositives,falseNegatives};
}

export type Run={id:string;x:number;y:number;width:number};
export function runs(pixels:(string|null)[]):Run[] {
  const result:Run[]=[];
  for(let y=0;y<HEIGHT;y++) {
    let start=0,previous=pixels[y*WIDTH];
    for(let x=1;x<=WIDTH;x++) {
      const next=x<WIDTH?pixels[y*WIDTH+x]:null;
      if(next!==previous) {if(previous!==null)result.push({id:previous,x:start,y,width:x-start});start=x;previous=next;}
    }
  }
  return result;
}
