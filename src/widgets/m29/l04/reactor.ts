export type State={u:number,lambda:number,predictor:[number,number],residual:number};
const q=(u:number)=>.1*Math.exp(12*u/(12+u));
const f=(u:number,l:number)=>l-u+10*q(u)/(1+q(u));
const derivative=(u:number)=>-1+10*q(u)/(1+q(u))**2*144/(12+u)**2;
export const parameter=(u:number)=>u-10*q(u)/(1+q(u));
export function branch(ds:number,count:number,method:'natural'|'arc'){
 let u=-.5,l=parameter(u),du=1/Math.hypot(1,derivative(u)),dl=-derivative(u)*du;
 const out:State[]=[{u,lambda:l,predictor:[l,u],residual:0}];let message='Completado';
 for(let step=0;step<count;step++){
  if(method==='natural'){
   const target=l+ds;let v=u,success=false;
   for(let i=0;i<14;i++){const d=derivative(v);if(Math.abs(d)<1e-10)break;const stepNewton=f(v,target)/d;v-=stepNewton;if(!Number.isFinite(v))break;if(Math.abs(f(v,target))<1e-10){success=true;break;}}
   if(!success){message='Newton no convergió';break;}
   if(Math.abs(v-u)>.35){message='Newton saltó a otra rama; se detiene';break;}
   u=v;l=target;out.push({u,lambda:l,predictor:[target,out.at(-1)!.u],residual:Math.abs(f(u,l))});
  }else{
   const pu=u+ds*du,pl=l+ds*dl;let v=pu,w=pl,success=false;
   for(let i=0;i<14;i++){
    const r=f(v,w),constraint=du*(v-pu)+dl*(w-pl),det=derivative(v)*dl-du;
    if(Math.abs(det)<1e-12)break;
    const deltaU=(dl*r-constraint)/det,deltaL=(derivative(v)*constraint-du*r)/det;
    v-=deltaU;w-=deltaL;
    if(Math.abs(f(v,w))+Math.abs(du*(v-pu)+dl*(w-pl))<1e-10){success=true;break;}
   }
   if(!success||!Number.isFinite(v+w)){message='Corrector no convergió';break;}
   let tu=1/Math.hypot(1,derivative(v)),tl=-derivative(v)*tu;if(tu*du+tl*dl<0){tu=-tu;tl=-tl;}
   u=v;l=w;du=tu;dl=tl;out.push({u,lambda:l,predictor:[pl,pu],residual:Math.abs(f(u,l))});
  }
 }
 return {out,message};
}
