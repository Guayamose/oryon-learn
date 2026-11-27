import { useThemeName } from '@/widgets/kit';

/** Imagen 8×8; la escala firmada usa tinta divergente con opacidad proporcional. */
export default function DigitMap({values,title,scale=1,signed=false}:{values:number[];title:string;scale?:number;signed?:boolean}){
  const theme=useThemeName();
  const black=theme==='dark'?'var(--ink-inverse)':'var(--ink)';
  const white=theme==='dark'?'var(--ink)':'var(--ink-inverse)';
  return <div style={{minWidth:0}}><div style={{color:'var(--ink-2)',fontSize:'0.85rem',marginBottom:'.35rem'}}>{title}</div>
    <svg viewBox="0 0 80 80" width="100%" role="img" aria-label={title} style={{display:'block',maxWidth:240,background:signed?'var(--viz-surface)':black}}>
      {values.map((v,i)=><rect key={i} x={(i%8)*10} y={Math.floor(i/8)*10} width="10" height="10"
        fill={signed?(v<0?'var(--div-neg)':'var(--div-pos)'):white} opacity={Math.min(1,Math.abs(v)/Math.max(scale,1e-12))}/>)}
    </svg></div>;
}
