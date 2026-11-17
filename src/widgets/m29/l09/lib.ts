export type Point=[number,number];
/** Geometría P1 para un triángulo: gradientes con orientación y matriz con área absoluta. */
export function triangle(p:Point[]) {
  const [a,b,c]=p, det=(b[0]-a[0])*(c[1]-a[1])-(c[0]-a[0])*(b[1]-a[1]);
  if(Math.abs(det)<1e-8)return null;
  const grads:Point[]=[[(b[1]-c[1])/det,(c[0]-b[0])/det],[(c[1]-a[1])/det,(a[0]-c[0])/det],[(a[1]-b[1])/det,(b[0]-a[0])/det]];
  const area=Math.abs(det)/2;
  const K=grads.map(g=>grads.map(h=>area*(g[0]*h[0]+g[1]*h[1])));
  const tr=K[0][0]+K[1][1]+K[2][2], sq=K.flat().reduce((s,x)=>s+x*x,0);
  const disc=Math.sqrt(Math.max(0,2*sq-tr*tr));
  const high=(tr+disc)/2,low=(tr-disc)/2;
  return {det,area,grads,K,condition:high/low};
}
