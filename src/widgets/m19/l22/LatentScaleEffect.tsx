import type { Locale } from '@/lib/i18n';
import { useMemo, useState } from 'react';
import { Legend, LineChart, Plot, PointMark, Slider, Widget, num, rng, usePlot, type Vec2 } from '@/widgets/kit';

function schedule(T: number) {
  let bar = 1;
  return Array.from({ length: T }, (_, i) => {
    bar *= 1 - (.0001 + (.02 - .0001) * i / (T - 1));
    return bar;
  });
}

const short = schedule(100);
const long = schedule(1000);
const logSNR = (bar: number, variance: number) => Math.log10(variance * bar / (1 - bar));
const random = rng(2221);
const samples = Array.from({length:64}, () => [random.normal(), random.normal()] as const);

function Diagonal({extent}: {extent:number}) {
  const {sx,sy}=usePlot();
  return <line x1={sx(-extent)} y1={sy(-extent)} x2={sx(extent)} y2={sy(extent)} stroke="var(--ink-3)" strokeDasharray="4 4" />;
}

export default function LatentScaleEffect({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [exponent, setExponent] = useState(0);
  const variance = 10 ** (exponent / 10);
  const bar = short[99], a = Math.sqrt(bar), b = Math.sqrt(1-bar);
  const matchedFactor = a*variance/(bar*variance+1-bar);
  const samplePoints = useMemo(() => samples.map(([z,e]) => {
    const clean = Math.sqrt(variance)*z, observed = a*clean+b*e;
    return {clean, assumed:a*observed, matched:matchedFactor*observed};
  }),[variance, a, b, matchedFactor]);
  const extent = Math.max(4, Math.ceil(Math.max(...samplePoints.flatMap(p=>[Math.abs(p.clean),Math.abs(p.assumed),Math.abs(p.matched)]))));
  const mseAssumed = (1-bar)**2*variance+bar*(1-bar);
  const mseMatched = variance*(1-bar)/(bar*variance+1-bar);
  const series = useMemo(() => [
    { name: (en ? "100 steps" : '100 pasos'), color: 'var(--viz-1)', points: short.map((a, i): [number, number] => [(i + 1) / 100, logSNR(a, variance)]) },
    { name: (en ? "1,000 steps" : '1000 pasos'), color: 'var(--viz-2)', points: long.filter((_, i) => i % 10 === 9).map((a, i): [number, number] => [(i + 1) / 100, logSNR(a, variance)]) },
  ], [variance]);
  return <Widget locale={locale} layout="bottom" hint={en ? "Change the variance and compare the two linear schedules." : "Cambia la varianza y compara dos calendarios lineales concretos."} onReset={() => setExponent(0)}
    controls={<Slider label={en ? "log₁₀ variance × 10" : "log₁₀ varianza × 10"} value={exponent} min={-10} max={10} step={1} onChange={setExponent} />}
    readouts={<><div><span style={{color:'var(--ink-2)'}}>{en ? "Latent variance" : "Varianza del latente"}</span><br/><strong>{num(variance,3)}</strong></div><div><span style={{color:'var(--ink-2)'}}>{en ? "Final SNR, 100 steps" : "SNR final, 100 pasos"}</span><br/><strong>{num(variance*short[99]/(1-short[99]),4)}</strong></div><div><span style={{color:'var(--ink-2)'}}>{en ? "Final SNR, 1,000 steps" : "SNR final, 1000 pasos"}</span><br/><strong>{num(variance*long[999]/(1-long[999]),6)}</strong></div></>}>
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)',margin:'0 0 .4rem'}}>{en ? "Signal and noise are independent. The horizontal axis is the fraction of the schedule completed, and the vertical axis shows the base-10 logarithm of the effective SNR." : "La señal y el ruido son independientes. El eje horizontal es la fracción del calendario; el vertical muestra el logaritmo decimal de la SNR efectiva."}</p>
    <LineChart series={series} x={{label:'t / T',domain:[0,1]}} y={{label:'log₁₀ SNR',domain:[-6,6]}} height={270} hover={false} />
    <Legend items={[{label:(en ? "100 steps" : '100 pasos'),color:'var(--viz-1)'},{label:(en ? "1,000 steps" : '1000 pasos'),color:'var(--viz-2)'}]}/>
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)',margin:'.7rem 0 0'}}>{en ? <>The schedule increases β linearly from 0.0001 to 0.02. The product of (1−β) gives ᾱ, and SNR is Var(z₀)ᾱ/(1−ᾱ). Changing T can change terminal SNR even with the same β endpoints.</> : <>Modelo explícito: β crece linealmente de 0,0001 a 0,02 y ᾱ es el producto de (1−β). La SNR es Var(z₀)ᾱ/(1−ᾱ). Una misma β por paso produce extremos distintos al cambiar T.</>}</p>
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)',margin:'1rem 0 .4rem'}}>{en ? "At the final level of the 100-step schedule, compare 64 Gaussian latents with two estimates of their clean values. The diagonal shows exact reconstruction." : "En el último nivel de 100 pasos, compara 64 latentes gaussianos con dos estimaciones de su valor limpio. La diagonal indica una reconstrucción exacta."}</p>
    <div style={{maxWidth:460,margin:'0 auto'}}><Plot x={[-extent,extent]} y={[-extent,extent]} height={300} equal xLabel={en ? "Clean latent" : "Latente limpio"} yLabel={en ? "Estimate" : "Estimación"} ariaLabel={en ? "Denoising with matched variance and assumed unit variance" : "Denoising con varianza correcta y varianza supuesta unidad"}>
      <Diagonal extent={extent}/>{samplePoints.map((p,i)=><PointMark key={`a${i}`} at={[p.clean,p.assumed] as Vec2} color="var(--viz-1)" r={2.5}/>)}
      {samplePoints.map((p,i)=><PointMark key={`m${i}`} at={[p.clean,p.matched] as Vec2} color="var(--viz-2)" r={2.5}/>)}
    </Plot></div>
    <Legend items={[{label:(en ? "Assumes unit variance" : 'Supone varianza 1'),color:'var(--viz-1)'},{label:(en ? "Uses the true variance" : 'Conoce la varianza'),color:'var(--viz-2)'}]}/>
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)',margin:'.6rem 0 0'}}>{en ? <>Expected squared error with assumed unit variance is <strong>{num(mseAssumed,3)}</strong>. With the true variance it is <strong>{num(mseMatched,3)}</strong>.</> : <>Error cuadrático esperado: suponiendo varianza 1, <strong>{num(mseAssumed,3)}</strong>; con la varianza correcta, <strong>{num(mseMatched,3)}</strong>.</>}</p>
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)',margin:'.5rem 0 0'}}>{en ? <>The widget generates z₀=√v·g and zₜ=√ᾱ·z₀+√(1−ᾱ)·ε with independent normal g and ε and seed 2221. The two estimates are Gaussian posterior means of z₀ given the same zₜ, using assumed variance 1 and the true v. The error readouts use analytic expectations over the distribution. The example measures denoising in this Gaussian model.</> : <>Se generan z₀=√v·g y zₜ=√ᾱ·z₀+√(1−ᾱ)·ε con g y ε normales independientes y semilla 2221. Las dos estimaciones son medias posteriores gaussianas de z₀ dado el mismo zₜ, una con varianza supuesta 1 y otra con v real. Sus errores son esperanzas analíticas, no errores de esos 64 puntos. Este control de denoising no mide calidad de imágenes ni de una red entrenada.</>}</p>
  </Widget>;
}
