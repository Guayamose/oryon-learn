import type { Locale } from '@/lib/i18n';
import { useEffect, useMemo, useRef, useState } from 'react';
import { LineChart, Segmented, Slider, Widget, num, rng } from '@/widgets/kit';
import cifar from './cifar-test-0.json';
import { STEPS, logsnr, schedule, sigmoid, type Schedule } from './math';

function ImagePixels({ pixels, locale }: { pixels: number[]; locale: Locale }) {
  const en = locale === 'en';
  const ref=useRef<HTMLCanvasElement>(null);
  useEffect(()=>{const ctx=ref.current?.getContext('2d');if(!ctx)return;const img=ctx.createImageData(32,32);for(let i=0;i<1024;i++){for(let c=0;c<3;c++)img.data[4*i+c]=Math.max(0,Math.min(255,(pixels[3*i+c]+1)*127.5));img.data[4*i+3]=255}ctx.putImageData(img,0,0)},[pixels]);
  return <canvas ref={ref} width={32} height={32} aria-label={en ? "Noisy CIFAR-10 image" : "Imagen CIFAR-10 perturbada"} style={{width:220,maxWidth:'100%',aspectRatio:1,imageRendering:'pixelated',border:'1px solid var(--line)',borderRadius:4}} />;
}
type Size='32'|'64'|'256';
export default function ScheduleLogSnr({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [kind,setKind]=useState<Schedule>('coseno'),[size,setSize]=useState<Size>('32'),[t,setT]=useState(200),[mounted,setMounted]=useState(false);
  useEffect(()=>setMounted(true),[]);
  const linear=useMemo(()=>schedule('lineal'),[]), cosine=useMemo(()=>schedule('coseno'),[]);
  const noise=useMemo(()=>{const random=rng(1810);return cifar.rgb.map(()=>random.normal())},[]);
  const base=(kind==='lineal'?linear:cosine)[t],lambda=logsnr(base)+2*Math.log(32/Number(size)),a=sigmoid(lambda);
  const pixels=useMemo(()=>cifar.rgb.map((x,i)=>Math.sqrt(a)*(x/127.5-1)+Math.sqrt(1-a)*noise[i]),[a,noise]);
  const chart=useMemo(()=>[
    {name:(en ? "Linear" : 'Lineal'),color:'var(--viz-1)',points:linear.slice(1).map((x,i):[number,number]=>[i+1,Math.max(-14,Math.min(14,logsnr(x)))])},
    ...[32,64,256].map((n,i)=>({name:(en ? `Cosine, resolution ${n}` : `Coseno, resolución ${n}`),color:`var(--viz-${i+2})`,points:cosine.slice(1).map((x,j):[number,number]=>[j+1,Math.max(-14,Math.min(14,logsnr(x)+2*Math.log(32/n)))])}))
  ],[linear,cosine,en]);
  return <Widget locale={locale} layout="bottom" hint={en ? "Compare schedules, change the reference resolution and move the time step." : "Compara los calendarios, cambia la resolución de referencia y mueve el paso."} onReset={()=>{setKind('coseno');setSize('32');setT(200)}} controls={<><Segmented label={en ? "Image schedule" : "Calendario para la imagen"} value={kind} onChange={setKind} options={[{value:'lineal',label:(en ? "Linear" : 'Lineal')},{value:'coseno',label:(en ? "Cosine" : 'Coseno')}]}/><Segmented label={en ? "Hypothetical resolution" : "Resolución hipotética"} value={size} onChange={setSize} options={[{value:'32',label:'32'},{value:'64',label:'64'},{value:'256',label:'256'}]}/><Slider label={en ? "Step t" : "Paso t"} value={t} min={1} max={STEPS} step={1} onChange={setT}/></>} readouts={<><div><span style={{color:'var(--ink-2)'}}>{en ? "Selected log SNR" : "log SNR seleccionado"}</span><br/><strong>{num(lambda,4)}</strong></div><div><span style={{color:'var(--ink-2)'}}>√ᾱₜ</span><br/><strong>{num(Math.sqrt(a),4)}</strong></div><div><span style={{color:'var(--ink-2)'}}>√(1 − ᾱₜ)</span><br/><strong>{num(Math.sqrt(1-a),4)}</strong></div></>}>
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)',margin:'0 0 .5rem'}}>{en ? "The image stays at 32 × 32. The resolution control changes the schedule applied to the image." : "La imagen sigue siendo de 32 × 32: cambiar la resolución modifica solo el schedule aplicado, no añade detalle real."}</p>
    {mounted?<><LineChart series={chart} x={{label:(en ? "step t" : 'paso t'),domain:[1,1000]}} y={{label:'log SNR',domain:[-14,14]}} marker={t} height={260} endDots={false} hover={false}/><div style={{textAlign:'center',margin:'1rem auto'}}><ImagePixels pixels={pixels} locale={locale} /></div></>:<div style={{minHeight:480}}/>}
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)',margin:'.5rem 0 0'}}>{en ? <>The cosine curves use 32 as the reference. The shifted log SNR is λ base + 2 log(32/d), because averaging independent noise reduces its variance. See <a href="https://arxiv.org/abs/2301.11093">Hoogeboom et al., Equation 5</a>. Real image structure can depart from this assumption. The same shift can be applied to the image with the linear schedule. The graph clips values outside [−14, 14] for display.</> : <>Las curvas coseno usan la referencia 32: λ desplazada = λ base + 2 log(32/d), por la reducción de varianza al promediar ruido independiente. Es la regla de <a href="https://arxiv.org/abs/2301.11093">Hoogeboom y colaboradores, ecuación 5</a>; la estructura de una imagen real puede diferir. También puedes aplicar ese desplazamiento a la imagen con el calendario lineal. En la gráfica, valores fuera de [−14, 14] se recortan solo para visualizarlos.</>}</p>
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)',margin:'.5rem 0 0'}}>{en ? <>The linear schedule increases β from 0.0001 to 0.02. The Nichol and Dhariwal cosine schedule uses s = 0.008 and clips β to 0.999 before accumulating ᾱ. Fixed noise uses seed 1810. The image is the first CIFAR-10 test example, a cat, normalized to [−1, 1] and clipped for display. It is the same image used in m19-l17.</> : <>Lineal: β de 0,0001 a 0,02; coseno de Nichol y Dhariwal con s = 0,008 y β ≤ 0,999, acumulando las β recortadas. El ruido fijo usa semilla 1810. La imagen es el primer ejemplo de test CIFAR-10, clase gato, normalizada a [−1, 1] y recortada solo para dibujar; es la misma imagen real de m19-l17.</>}</p>
  </Widget>;
}
