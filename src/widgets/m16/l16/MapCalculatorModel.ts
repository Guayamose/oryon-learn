export type Box = readonly [number, number, number, number];
export type Truth = { id: string; image: number; box: Box };
export type Detection = { id: string; image: number; score: number; box: Box };
export type Step = { detection: Detection; match: string | null; iou: number; tp: number; fp: number; precision: number; recall: number };

// Ejemplo geométrico explícito de una clase, dos imágenes y seis objetos.
// Coordenadas xyxy continuas en un lienzo de 100 × 100 unidades.
export const truths: Truth[] = [
  {id:'A', image:0, box:[5,5,30,30]}, {id:'B', image:0, box:[40,10,65,35]}, {id:'C', image:0, box:[70,30,95,55]},
  {id:'D', image:1, box:[10,15,35,40]}, {id:'E', image:1, box:[45,10,70,35]}, {id:'F', image:1, box:[65,50,90,75]},
];
export const detections: Detection[] = [
  {id:'d1',image:0,score:.98,box:[6,6,30,30]}, {id:'d2',image:0,score:.94,box:[5,5,30,30]},
  {id:'d3',image:1,score:.90,box:[12,15,35,38]}, {id:'d4',image:0,score:.86,box:[42,11,66,35]},
  {id:'d5',image:1,score:.82,box:[0,65,20,85]}, {id:'d6',image:1,score:.78,box:[48,12,70,35]},
  {id:'d7',image:0,score:.74,box:[73,30,97,55]}, {id:'d8',image:1,score:.70,box:[67,52,92,76]},
  {id:'d9',image:0,score:.66,box:[40,10,65,35]}, {id:'d10',image:1,score:.62,box:[10,15,35,40]},
];

export function boxIou(a: Box, b: Box): number {
  const intersection = Math.max(0, Math.min(a[2],b[2])-Math.max(a[0],b[0])) * Math.max(0,Math.min(a[3],b[3])-Math.max(a[1],b[1]));
  const area = (q:Box) => Math.max(0,q[2]-q[0])*Math.max(0,q[3]-q[1]);
  const union = area(a)+area(b)-intersection;
  return union > 0 ? intersection/union : 0;
}

// Una clase, sin crowd ni rangos de área. Los empates de puntuación conservan el orden de entrada.
export function evaluate(threshold:number):Step[] {
  const ranked = detections.map((d,index)=>({d,index})).sort((a,b)=>b.d.score-a.d.score || a.index-b.index);
  const used = new Set<string>(); let tp=0,fp=0;
  return ranked.map(({d})=>{
    let best:Truth | undefined, bestIou=threshold;
    for (const gt of truths) {
      if (gt.image!==d.image || used.has(gt.id)) continue;
      const iou=boxIou(d.box,gt.box);
      // En empate de IoU se usa el último GT, como hace COCOeval.
      if (iou >= bestIou) {best=gt;bestIou=iou;}
    }
    if (best) {used.add(best.id);tp++;} else fp++;
    const maxIou = Math.max(0,...truths.filter(gt=>gt.image===d.image).map(gt=>boxIou(d.box,gt.box)));
    return {detection:d,match:best?.id ?? null,iou:best ? bestIou : maxIou,tp,fp,precision:tp/(tp+fp),recall:tp/truths.length};
  });
}

export function ap101(steps: Step[]):number {
  return Array.from({length:101},(_,j)=>{
    const recall=j/100;
    return steps.reduce((best,s)=>s.recall >= recall ? Math.max(best,s.precision) : best,0);
  }).reduce((sum,p)=>sum+p,0)/101;
}
