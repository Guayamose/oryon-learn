import { useState } from 'react';
import { Label3D, Scene3D } from '@/widgets/kit/Scene3D';
import { Readout, Select, Slider, Widget, num, useNarrow, useThemeTokens } from '@/widgets/kit';
import { channelValue, channelWeight, partials } from './convModel';

export default function MultichannelConv3D({locale='es'}:{locale?:'es'|'en'}){
 const en=locale==='en';
 const [cin,setCin]=useState(2),[cout,setCout]=useState(2),[filter,setFilter]=useState('0'),[pos,setPos]=useState('4');const colors=useThemeTokens();const narrow=useNarrow();
 const f=Math.min(Number(filter),cout-1),q=Number(pos),py=Math.floor(q/3),px=q%3;const terms=partials(cin,f,q),bias=(f+1)/2,value=terms.reduce((a,b)=>a+b,0)+bias;
 const outputs=Array.from({length:9},(_,i)=>partials(cin,f,i).reduce((a,b)=>a+b,0)+bias);
 return <Widget layout="bottom" hint={en?"Rotate the scene, change channels and choose a map position.":"Gira la escena, cambia canales y elige una posición del mapa."} onReset={()=>{setCin(2);setCout(2);setFilter('0');setPos('4');}}
 controls={<><Slider label={en?"Input channels":"Canales de entrada"} min={1} max={3} step={1} value={cin} onChange={setCin}/><Slider label={en?"Output filters":"Filtros de salida"} min={1} max={3} step={1} value={cout} onChange={v=>{setCout(v);setFilter(old=>String(Math.min(Number(old),v-1)));}}/><Select label={en?"Selected filter":"Filtro seleccionado"} value={String(f)} onChange={setFilter} options={Array.from({length:cout},(_,i)=>({value:String(i),label:String(i)}))}/><Select label={en?"Output position":"Posición de salida"} value={pos} onChange={setPos} options={Array.from({length:9},(_,i)=>({value:String(i),label:`(${Math.floor(i/3)}, ${i%3})`}))}/></>}
 readouts={<><Readout label={en?"Weights":"Pesos"} value={`${cout} × ${cin} × 2 × 2`}/><Readout label={en?"Parameters including bias":"Parámetros con sesgo"} value={String(cout*(4*cin+1))}/><Readout label={en?"Selected map value":"Valor del mapa elegido"} value={num(value,3)} emphasis/></>}>
 <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)'}}>{en?"Input ":"Entrada "}{cin}×4×4{en?", 2×2 correlation, stride 1 and no padding. Each filter spans all channels and produces a 3×3 map; there are ":", correlación 2×2, stride 1 y sin padding. Cada filtro atraviesa todos los canales y produce un mapa 3×3; hay "}{cout}{en?" maps total. The scene shows the selected window in orange, its filter weights in green and map in blue.":" mapas en total. La escena muestra la ventana elegida en naranja, los pesos de ese filtro en verde y su mapa en azul."}</p>
 <Scene3D height={310} camera={narrow?[4,-5.6,4]:[3,-4.2,3]} extent={3} grid={false} axes={false} ariaLabel={en?"Input layers, filter weights and selected output map":"Capas de entrada, pesos del filtro y mapa de salida seleccionado"}>
 {Array.from({length:cin*16},(_,i)=>{const c=Math.floor(i/16),y=Math.floor(i%16/4),x=i%4,hit=y>=py&&y<py+2&&x>=px&&x<px+2;return <mesh key={`i${i}`} position={[-2.5+x*.38,-.6+y*.38,c*.5]}><boxGeometry args={[.31,.31,.18]}/><meshStandardMaterial color={hit?colors.viz[1]:colors.viz[0]} transparent opacity={hit?1:.35}/></mesh>;})}
 {Array.from({length:cin*4},(_,i)=>{const c=Math.floor(i/4),y=Math.floor(i%4/2),x=i%2;return <mesh key={`w${i}`} position={[-.2+x*.38,-.25+y*.38,c*.5]}><boxGeometry args={[.31,.31,.18]}/><meshStandardMaterial color={colors.viz[2]}/></mesh>;})}
 {outputs.map((_,i)=><mesh key={`o${i}`} position={[1.5+(i%3)*.38,-.45+Math.floor(i/3)*.38,.3]} onClick={e=>{e.stopPropagation();setPos(String(i));}}><boxGeometry args={[.31,.31,.18]}/><meshStandardMaterial color={i===q?colors.viz[1]:colors.viz[0]}/></mesh>)}
 <Label3D at={[-1.9,-.9,1.8]} text={en?"Input":"Entrada"} color={colors.ink2}/><Label3D at={narrow?[0,-.8,2.3]:[0,-.8,1.65]} text={en?"Filter":"Filtro"} color={colors.ink2}/><Label3D at={[1.9,-.9,1.2]} text={en?"Map":"Mapa"} color={colors.ink2}/>
 </Scene3D>
 <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)'}}>{en?"Products by channel: ":"Productos por canal: "}{terms.map((v,i)=>`c${i}: ${num(v,3)}`).join(' + ')}{en?"; bias ":"; sesgo "}{num(bias,2)}{en?"; sum ":"; suma "}{num(value,3)}{en?". Selected map, by rows: ":". El mapa seleccionado, por filas: "}{outputs.map(v=>num(v,2)).join(', ')}.</p>
 <p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)'}}>{en?"Explicit model: x[c,y,x]=2(c+1)+4y+x, w[f,c,u,v]=(f+1)(c+1)(2u+v+1)/8 and b[f]=(f+1)/2. There are no groups. Controls and numbers allow the calculation to be followed without WebGL.":"Modelo explícito: x[c,y,x]=2(c+1)+4y+x, w[f,c,u,v]=(f+1)(c+1)(2u+v+1)/8 y b[f]=(f+1)/2. No hay grupos. Los controles y las cifras permiten seguir el cálculo sin WebGL."}</p>
 </Widget>;
}
