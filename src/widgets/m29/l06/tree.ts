import {random,type Vec} from './mdSim';
type Node={cx:number,cy:number,size:number,ids:number[],mass:number,com:Vec,children:Node[]};
const points:Vec[]=(()=>{const r=random(42);return Array.from({length:80},()=>[r()*.9+.05,r()*.9+.05] as Vec);})();
function build(ids:number[],cx:number,cy:number,size:number,depth=0):Node{
 const mass=ids.length/points.length,com:Vec=[ids.reduce((s,i)=>s+points[i][0],0)/ids.length,ids.reduce((s,i)=>s+points[i][1],0)/ids.length],children:Node[]=[];
 if(ids.length>1&&depth<32)for(let q=0;q<4;q++){
  const selected=ids.filter(i=>(points[i][0]>=cx?1:0)+(points[i][1]>=cy?2:0)===q);
  if(selected.length)children.push(build(selected,cx+(q&1?1:-1)*size/4,cy+(q&2?1:-1)*size/4,size/2,depth+1));
 }
 return {cx,cy,size,ids,mass,com,children};
}
const root=build(points.map((_,i)=>i),.5,.5,1);
export function evaluate(index:number,theta:number){
 const target=points[index],accepted:Node[]=[],opened:Node[]=[];let approx:Vec=[0,0],direct:Vec=[0,0],count=0;
 const add=(force:Vec,p:Vec,m:number):Vec=>{const dx=p[0]-target[0],dy=p[1]-target[1],r2=dx*dx+dy*dy+.03**2,c=m/r2**1.5;return [force[0]+c*dx,force[1]+c*dy];};
 const visit=(node:Node)=>{const dx=node.com[0]-target[0],dy=node.com[1]-target[1],distance=Math.hypot(dx,dy);
  if(!node.children.length){for(const i of node.ids)if(i!==index){approx=add(approx,points[i],1/points.length);count++;}if(!node.ids.includes(index))accepted.push(node);return;}
  if(!node.ids.includes(index)&&distance>0&&node.size/distance<theta){accepted.push(node);approx=add(approx,node.com,node.mass);count++;return;}
  opened.push(node);node.children.forEach(visit);
 };
 visit(root);points.forEach((p,i)=>{if(i!==index)direct=add(direct,p,1/points.length);});
 const error=Math.hypot(approx[0]-direct[0],approx[1]-direct[1])/Math.max(Math.hypot(...direct),1e-12);
 return {points,target,accepted,opened,approx,direct,count,error};
}
