import { useMemo, useRef, useState } from 'react';
import type { PointerEvent } from 'react';
import { Widget, Slider, Readout, num, r2, useNarrow } from '@/widgets/kit';
import type { Vec2 } from '@/widgets/kit';

type Node={path:number[],parent:number,angle:number};
const dot=(a:Vec2,b:Vec2)=>a[0]*b[0]+a[1]*b[1];
export function add(x:Vec2,y:Vec2):Vec2 {const xx=dot(x,x),yy=dot(y,y),xy=dot(x,y),d=1+2*xy+xx*yy;return [((1+2*xy+yy)*x[0]+(1-xx)*y[0])/d,((1+2*xy+yy)*x[1]+(1-xx)*y[1])/d];}
export function hyp(a:Vec2,b:Vec2){return Math.acosh(Math.max(1,1+2*((a[0]-b[0])**2+(a[1]-b[1])**2)/((1-dot(a,a))*(1-dot(b,b)))));}
function distortion(points:Vec2[],nodes:Node[],metric:(a:Vec2,b:Vec2)=>number){
  let lo=Infinity,hi=0;
  for(let i=0;i<nodes.length;i++) for(let j=i+1;j<nodes.length;j++){
    const a=nodes[i].path,b=nodes[j].path; let common=0;
    while(common<Math.min(a.length,b.length)&&a[common]===b[common]) common++;
    const graph=a.length+b.length-2*common;
    const ratio=metric(points[i],points[j])/graph;
    lo=Math.min(lo,ratio);hi=Math.max(hi,ratio);
  }
  return hi/lo;
}

/** Incrustación radial explícita de un árbol y distorsión de todos sus pares. */
export default function TreeDisks({locale='es'}:{locale?:'es'|'en'}) { const en=locale==='en';
  const [branch,setBranch]=useState(2),[depth,setDepth]=useState(3),[scale,setScale]=useState(1.2),[shift,setShift]=useState<Vec2>([0,0]);
  const dragging=useRef(false);
  const narrow=useNarrow();
  const {nodes,euclid,hyper,eDist,hDist}=useMemo(()=>{
    const nodes:Node[]=[{path:[],parent:-1,angle:0}];
    let frontier=[0];
    for(let d=1;d<=depth;d++){
      const next:number[]=[];
      for(const parent of frontier) for(let c=0;c<branch;c++){
        const path=[...nodes[parent].path,c];
        const index=path.reduce((a,k)=>a*branch+k,0);
        nodes.push({path,parent,angle:2*Math.PI*(index+0.5)/(branch**d)});next.push(nodes.length-1);
      }
      frontier=next;
    }
    const coords=(node:Node,r:number):Vec2=>[r*Math.cos(node.angle),r*Math.sin(node.angle)];
    const euclid=nodes.map(node=>coords(node,0.9*node.path.length/depth));
    const raw=nodes.map(node=>coords(node,Math.tanh(scale*node.path.length/2)));
    const hyper=raw.map(p=>add(shift,p));
    return {nodes,euclid,hyper,eDist:distortion(euclid,nodes,(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1])),hDist:distortion(hyper,nodes,hyp)};
  },[branch,depth,scale,shift]);
  const point=(v:Vec2,cx:number,cy:number)=>[r2(cx+90*v[0]),r2(cy-90*v[1])];
  const draw=(p:Vec2[],cx:number,cy:number)=>{
    const xy=p.map(v=>point(v,cx,cy));
    return <g><circle cx={cx} cy={cy} r="90" fill="none" stroke="var(--ink-2)" strokeWidth="1"/>
      {nodes.map((node,i)=>node.parent<0?null:<line key={`e${i}`} x1={xy[i][0]} y1={xy[i][1]} x2={xy[node.parent][0]} y2={xy[node.parent][1]} stroke="var(--ink-2)" opacity="0.65" strokeWidth="1"/>)}
      {xy.map(([x,y],i)=><circle key={i} cx={x} cy={y} r="2.5" fill="var(--viz-1)"/>)}</g>;
  };
  const move=(event:PointerEvent<SVGSVGElement>)=>{
    const box=event.currentTarget.getBoundingClientRect(),width=narrow?250:500,height=narrow?500:260;
    const x=(event.clientX-box.left)*width/box.width-(narrow?125:375);
    const y=(event.clientY-box.top)*height/box.height-(narrow?370:130);
    const r=Math.hypot(x,y),factor=r>58.5?58.5/r:1;
    setShift([x*factor/90,-y*factor/90]);
  };
  return <Widget locale={locale} hint={en?"Increase depth and branching; drag the hyperbolic disk center via an isometry.":"Aumenta profundidad y ramificación; arrastra el centro del disco hiperbólico mediante una isometría."} onReset={()=>{setBranch(2);setDepth(3);setScale(1.2);setShift([0,0]);}}
    controls={<><Slider label={en?"Branching":"Ramificación"} min={2} max={3} step={1} value={branch} onChange={setBranch}/><Slider label={en?"Depth":"Profundidad"} min={1} max={4} step={1} value={depth} onChange={setDepth}/>
      <Slider label={en?"Hyperbolic scale":"Escala hiperbólica"} min={0.4} max={2} step={0.1} value={scale} onChange={setScale}/><Slider label={en?"Horizontal translation":"Traslación horizontal"} min={-0.65} max={0.65} step={0.05} value={shift[0]} onChange={x=>setShift([x,shift[1]])}/><Slider label={en?"Vertical translation":"Traslación vertical"} min={-0.65} max={0.65} step={0.05} value={shift[1]} onChange={y=>setShift([shift[0],y])}/></>}
    readouts={<><Readout label={en?"Nodes":"Nodos"} value={String(nodes.length)}/><Readout label={en?"Euclidean distortion":"Distorsión euclídea"} value={num(eDist,2)}/><Readout label={en?"Hyperbolic distortion":"Distorsión hiperbólica"} value={num(hDist,2)}/></>}>
    <svg viewBox={narrow?'0 0 250 500':'0 0 500 260'} style={{display:'block',width:'100%',touchAction:'none'}} role="img" aria-label={en?"Radial tree in the plane and hyperbolic disk":"Árbol radial en el plano y en el disco hiperbólico"}
      onPointerDown={event=>{const box=event.currentTarget.getBoundingClientRect();const x=(event.clientX-box.left)*(narrow?250:500)/box.width;const y=(event.clientY-box.top)*(narrow?500:260)/box.height;if(Math.hypot(x-(narrow?125:375),y-(narrow?370:130))<=90){dragging.current=true;event.currentTarget.setPointerCapture(event.pointerId);move(event);}}}
      onPointerMove={event=>{if(dragging.current)move(event);}} onPointerUp={()=>{dragging.current=false;}} onPointerCancel={()=>{dragging.current=false;}}>
      <text x="125" y="22" textAnchor="middle" fill="var(--ink)">{en?"Euclidean plane":"Plano euclídeo"}</text><text x={narrow?125:375} y={narrow?262:22} textAnchor="middle" fill="var(--ink)">{en?"Hyperbolic disk":"Disco hiperbólico"}</text>
      {draw(euclid,125,130)}{draw(hyper,narrow?125:375,narrow?370:130)}
    </svg>
  </Widget>;
}
