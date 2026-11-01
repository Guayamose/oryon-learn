export const WEIGHTS=[.65,.35], MEANS:[number,number][]=[[-2,-1],[2,1]], BASE_STD=.35;
export function beta(t:number){return .1+4.9*t}
export function alpha(t:number){return Math.exp(-.5*(.1*t+2.45*t*t))}
export function variance(t:number){const a=alpha(t);return a*a*BASE_STD**2+1-a*a}
export function density1(x:number,t:number){const a=alpha(t),v=variance(t);return WEIGHTS.reduce((sum,w,i)=>sum+w*Math.exp(-((x-a*MEANS[i][0])**2)/(2*v))/Math.sqrt(2*Math.PI*v),0)}
export function score1(x:number,t:number){const a=alpha(t),v=variance(t),p=WEIGHTS.map((w,i)=>w*Math.exp(-((x-a*MEANS[i][0])**2)/(2*v))),sum=p[0]+p[1];return (p[0]*(a*MEANS[0][0]-x)+p[1]*(a*MEANS[1][0]-x))/(v*sum)}
export function score2(x:[number,number],t:number):[number,number]{const a=alpha(t),v=variance(t),logits=WEIGHTS.map((w,i)=>Math.log(w)-((x[0]-a*MEANS[i][0])**2+(x[1]-a*MEANS[i][1])**2)/(2*v)),m=Math.max(...logits),p=logits.map(z=>Math.exp(z-m)),sum=p[0]+p[1];return [0,1].map(j=>(p[0]*(a*MEANS[0][j]-x[j])+p[1]*(a*MEANS[1][j]-x[j]))/(v*sum)) as [number,number]}
