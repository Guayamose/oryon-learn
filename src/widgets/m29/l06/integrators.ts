type State=[number,number,number,number];
function accel(s:State){const d=s[0]-s[1],r=Math.abs(d);if(r<.5||r>12||!Number.isFinite(r))throw Error('fuera de escala');const z=1/(r*r),z6=z**3,c=24*(2*z6*z6-z6)*z;return [c*d,-c*d];}
function energy(s:State){const r=Math.abs(s[0]-s[1]),z6=r**-6;return .5*(s[2]**2+s[3]**2)+4*(z6*z6-z6);}
const rhs=(s:State):State=>{const a=accel(s);return [s[2],s[3],a[0],a[1]];};
const add=(s:State,k:State,h:number)=>s.map((x,i)=>x+h*k[i]) as State;
function next(s:State,h:number,method:'euler'|'rk4'|'verlet'){
 if(method==='euler')return add(s,rhs(s),h);
 if(method==='rk4'){
  const a=rhs(s),b=rhs(add(s,a,h/2)),c=rhs(add(s,b,h/2)),d=rhs(add(s,c,h));
  return s.map((x,i)=>x+h*(a[i]+2*b[i]+2*c[i]+d[i])/6) as State;
 }
 const a=accel(s),p:State=[s[0]+h*s[2]+h*h*a[0]/2,s[1]+h*s[3]+h*h*a[1]/2,s[2],s[3]],b=accel(p);
 p[2]+=h*(a[0]+b[0])/2;p[3]+=h*(a[1]+b[1])/2;return p;
}
export function compare(h:number){
 const methods=['euler','rk4','verlet'] as const;
 return methods.map(method=>{let s:State=[-.7,.7,-.1,.1],t=0;const E=energy(s),points:[number,number][]=[[0,0]];let status='completo';
  while(t<10-1e-10){const dt=Math.min(h,10-t);try{s=next(s,dt,method);t+=dt;const diff=energy(s)-E;if(!Number.isFinite(diff)||Math.abs(diff)>4){status='fuera de escala';break;}points.push([t,diff]);}catch{status='fuera de escala';break;}}
  return {method,points,status,time:t};});
}
