import type { ImageGrid } from './lib';
export function Raster({image,signed=false,label}:{image:ImageGrid;signed?:boolean;label:string}){
 return <svg role="img" aria-label={label} viewBox={`0 0 ${image.width} ${image.height}`} style={{width:'100%',maxWidth:240,height:'auto',background:'var(--viz-surface)',border:'1px solid var(--line)'}} shapeRendering="crispEdges">{image.values.map((v,i)=><rect key={i} x={i%image.width} y={Math.floor(i/image.width)} width="1" height="1" fill={signed&&v<0?'var(--viz-2)':'var(--viz-1)'} opacity={Math.min(1,Math.abs(v))}/>)}</svg>;
}
