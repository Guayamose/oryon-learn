import {rng} from '@/widgets/kit';

/** Probabilidad de pluralidad con desempate uniforme para tres categorías. */
export function exactVote(n: number, probabilities: number[]) {
  const logFacts = [0];
  for (let i=1; i<=n; i++) logFacts.push(logFacts[i-1] + Math.log(i));
  let total=0;
  for (let a=0; a<=n; a++) for (let b=0; b<=n-a; b++) {
    const counts=[a,b,n-a-b], maximum=Math.max(...counts);
    if (a!==maximum) continue;
    let logP=logFacts[n]-counts.reduce((s,c)=>s+logFacts[c],0);
    for (let i=0;i<3;i++) {
      if (counts[i] && probabilities[i]===0) {logP=-Infinity;break;}
      if (counts[i]) logP+=counts[i]*Math.log(probabilities[i]);
    }
    total+=Math.exp(logP)/counts.filter(c=>c===maximum).length;
  }
  return total;
}

export function simulateVote(n: number, probabilities: number[], repeats=5000) {
  let wins=0;
  const random=rng(982451653).uniform;
  for (let trial=0;trial<repeats;trial++) {
    const counts=[0,0,0];
    for(let j=0;j<n;j++) {const x=random(); counts[x<probabilities[0]?0:x<probabilities[0]+probabilities[1]?1:2]++;}
    const max=Math.max(...counts), leaders=counts.map((c,i)=>c===max?i:-1).filter(i=>i>=0);
    if(leaders[Math.floor(random()*leaders.length)]===0) wins++;
  }
  return wins/repeats;
}
