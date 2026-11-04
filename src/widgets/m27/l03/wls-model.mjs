const Z=1.959963984540054;
const limits=[-.5,2.5], bins=36;

export function fit(x,y,exponent) {
  const n=x.length; let sw=0,sx=0,sy=0,sxx=0,sxy=0;
  for(let i=0;i<n;i++) { const w=Math.exp(-exponent*x[i]); sw+=w; sx+=w*x[i]; sy+=w*y[i]; sxx+=w*x[i]*x[i]; sxy+=w*x[i]*y[i]; }
  const centeredXX=sxx-sx*sx/sw, slope=(sxy-sx*sy/sw)/centeredXX, intercept=(sy-slope*sx)/sw;
  let weightedSSE=0,meat=0;
  const residuals=new Float64Array(n);
  for(let i=0;i<n;i++) {
    const w=Math.exp(-exponent*x[i]), xc=x[i]-sx/sw, e=y[i]-intercept-slope*x[i];
    const leverage=w*(1/sw+xc*xc/centeredXX);
    residuals[i]=e; weightedSSE+=w*e*e;
    meat+=(w*xc*e/(1-leverage))**2;
  }
  return {slope,residuals,classic:Math.sqrt(weightedSSE/(n-2)/centeredXX),hc3:Math.sqrt(meat)/centeredXX};
}

/** Pendiente poblacional ponderada de m(x)=x², X uniforme en [-1,1]. */
export function quadraticTarget(exponent) {
  let sw=0,sx=0,sy=0,sxx=0,sxy=0;
  const parts=800;
  for(let i=0;i<=parts;i++) {
    const x=-1+2*i/parts, w=(i===0||i===parts?1:i%2?4:2)*Math.exp(-exponent*x);
    sw+=w; sx+=w*x; sy+=w*x*x; sxx+=w*x*x; sxy+=w*x*x*x;
  }
  return (sxy-sx*sy/sw)/(sxx-sx*sx/sw);
}

export function simulateWLS({n,gamma,assumed,repetitions,seed,rng}) {
  const random=rng(seed), x=new Float64Array(n), y=new Float64Array(n);
  const rows=Array.from({length:4},()=>({sum:0,squared:0,classicHits:0,robustHits:0,outside:0,counts:new Uint32Array(bins)}));
  let gammaSum=0,clipped=0;
  for(let rep=0;rep<repetitions;rep++) {
    for(let i=0;i<n;i++) { x[i]=2*random.uniform()-1; y[i]=1+x[i]+Math.exp(gamma*x[i]/2)*random.normal(); }
    const ols=fit(x,y,0); let sx=0,sl=0,sxx=0,sxl=0;
    for(let i=0;i<n;i++) { const l=Math.log(Math.max(ols.residuals[i]**2,1e-12)); sx+=x[i]; sl+=l; sxx+=x[i]*x[i]; sxl+=x[i]*l; }
    const gammaRaw=(sxl-sx*sl/n)/(sxx-sx*sx/n), gammaFit=Math.max(-2.5,Math.min(2.5,gammaRaw));
    gammaSum+=gammaFit; clipped+=Number(gammaRaw!==gammaFit);
    const fits=[ols,fit(x,y,gamma),fit(x,y,assumed),fit(x,y,gammaFit)];
    for(let k=0;k<4;k++) {
      const f=fits[k], row=rows[k], error=f.slope-1;
      row.sum+=f.slope; row.squared+=error*error;
      row.classicHits+=Number(Math.abs(error)<=Z*f.classic); row.robustHits+=Number(Math.abs(error)<=Z*f.hc3);
      if(f.slope<limits[0]||f.slope>limits[1]) row.outside++;
      else row.counts[Math.min(bins-1,Math.floor((f.slope-limits[0])/(limits[1]-limits[0])*bins))]++;
    }
  }
  return {rows:rows.map(r=>({mean:r.sum/repetitions,mse:r.squared/repetitions,classic:r.classicHits/repetitions,robust:r.robustHits/repetitions,outside:r.outside,
    points:Array.from(r.counts,(count,i)=>[limits[0]+(i+.5)*(limits[1]-limits[0])/bins,count/(repetitions*((limits[1]-limits[0])/bins))])})),
    limits, gammaMean:gammaSum/repetitions, clipped, repetitions};
}
