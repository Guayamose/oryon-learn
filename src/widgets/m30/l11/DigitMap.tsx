import { useThemeName } from '@/widgets/kit';

/** Imagen 8×8; la escala firmada usa tinta divergente con opacidad proporcional. */
export default function DigitMap({values,title,scale=1,signed=false,locale='es'}:{values:number[];title:string;scale?:number;signed?:boolean;locale?:'es'|'en'}){
  const theme=useThemeName();
  const black=theme==='dark'?'var(--ink-inverse)':'var(--ink)';
  const white=theme==='dark'?'var(--ink)':'var(--ink-inverse)';
  return <div style={{minWidth:0}}><div style={{color:'var(--ink-2)',fontSize:'0.85rem',marginBottom:'.35rem'}}>{title}</div>
    <svg viewBox="0 0 80 80" width="100%" role="img" aria-label={title} style={{display:'block',maxWidth:240,background:signed?'var(--viz-surface)':black}}>
      {values.map((v,i)=><rect key={i} x={(i%8)*10} y={Math.floor(i/8)*10} width="10" height="10"
        fill={signed?(v<0?'var(--div-neg)':'var(--div-pos)'):white} opacity={Math.min(1,Math.abs(v)/Math.max(scale,1e-12))}/>)}
    </svg>{signed&&<details><summary>{locale==='en'?'Pixel values (rows and columns)':'Valores por píxel (filas y columnas)'}</summary><div tabIndex={0} role="region" aria-label={locale==='en'?'Scrollable pixel values':'Valores por píxel desplazables'} style={{overflowX:'auto'}}><table style={{display:'table',width:'max-content',maxWidth:'none',whiteSpace:'nowrap',fontSize:'0.75rem',fontVariantNumeric:'tabular-nums'}}><thead><tr><th scope="col" style={{position:'sticky',left:0,zIndex:1,background:'var(--surface)'}}>{locale==='en'?'Row / col.':'Fila / col.'}</th>{Array.from({length:8},(_,i)=><th scope="col" key={i}>{i+1}</th>)}</tr></thead><tbody>{Array.from({length:8},(_,r)=><tr key={r}><th scope="row" style={{position:'sticky',left:0,background:'var(--surface)'}}>{r+1}</th>{values.slice(r*8,r*8+8).map((v,c)=><td key={c}>{v.toPrecision(3)}</td>)}</tr>)}</tbody></table></div></details>}</div>;
}
