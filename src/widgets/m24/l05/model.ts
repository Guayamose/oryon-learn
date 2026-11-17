export type State=[number,number,number,number];
export type Pair=[number,number];
const l=1,c=0.5, inertia=1/12;
export function dynamics(s:State,grav=9.81,mass=1){
  const [q1,q2,v1,v2]=s, m1=1,m2=mass,I1=inertia,I2=inertia*mass, h=m2*l*c*Math.sin(q2);
  const M11=I1+I2+m1*c*c+m2*(l*l+c*c+2*l*c*Math.cos(q2));
  const M12=I2+m2*(c*c+l*c*Math.cos(q2)), M22=I2+m2*c*c;
  const coriolis:Pair=[-h*(2*v1*v2+v2*v2),h*v1*v1];
  const gravity:Pair=[(m1*c+m2*l)*grav*Math.sin(q1)+m2*c*grav*Math.sin(q1+q2),m2*c*grav*Math.sin(q1+q2)];
  return {M11,M12,M22,coriolis,gravity};
}
export function energy(s:State,grav=9.81){
  const [q1,q2,v1,v2]=s,{M11,M12,M22}=dynamics(s,grav);
  const kinetic=0.5*(M11*v1*v1+2*M12*v1*v2+M22*v2*v2);
  const potential=-grav*(1.5*Math.cos(q1)+0.5*Math.cos(q1+q2));
  return {kinetic,potential,total:kinetic+potential};
}
export function tip(s:State):Pair{return [Math.sin(s[0])+Math.sin(s[0]+s[1]),-Math.cos(s[0])-Math.cos(s[0]+s[1])];}
export function pointJac(s:State){const [a,b]=s,c=Math.cos(a+b),n=Math.sin(a+b);return [[Math.cos(a)+c,c],[Math.sin(a)+n,n]];}
export function derivative(s:State,torque:Pair,grav=9.81,friction=0):State{
  const {M11,M12,M22,coriolis,gravity}=dynamics(s,grav),d=M11*M22-M12*M12;
  const u=torque[0]-coriolis[0]-gravity[0]-friction*s[2],v=torque[1]-coriolis[1]-gravity[1]-friction*s[3];
  return [s[2],s[3],(M22*u-M12*v)/d,(M11*v-M12*u)/d];
}
export function step(s:State,t:number,dt:number,force:(s:State,t:number)=>Pair,grav:number,friction:number,method:'euler'|'rk4'):State{
  const f=(x:State,time:number)=>derivative(x,force(x,time),grav,friction),k1=f(s,t);
  if(method==='euler')return s.map((v,i)=>v+dt*k1[i]) as State;
  const shift=(k:State,factor:number)=>s.map((v,i)=>v+factor*dt*k[i]) as State;
  const k2=f(shift(k1,0.5),t+dt/2),k3=f(shift(k2,0.5),t+dt/2),k4=f(shift(k3,1),t+dt);
  return s.map((v,i)=>v+dt*(k1[i]+2*k2[i]+2*k3[i]+k4[i])/6) as State;
}
