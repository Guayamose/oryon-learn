import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useState } from 'react';
import { Widget, Toggle, Segmented, Readout, r2 } from '@/widgets/kit';

export default function BaselineLadder({ locale = 'es' }: { locale?: Locale } = {}) {
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

  const [tuned,setTuned]=useState(false);
  const [example,setExample]=useState<'language'|'metric'>('language');
  const baseline=tuned?60.8:82.7;
  const rows=example==='language'?[{name:'LSTM',value:baseline},{name:'RHN',value:63.5}]:[{name:'GoogleNet',value:41.1},{name:'ResNet50',value:48.7},{name:'BN-Inception',value:51.1}];
  const max=example==='language'?90:100;
  return <Widget locale={locale} layout="bottom" hint={example==='language'?tr("Perplejidad en PTB: menor es mejor."):tr("Recall@1 en CUB200: mayor es mejor.")} onReset={()=>{setTuned(false);setExample('language')}} controls={<><Segmented label={tr("Ejemplo publicado")} value={example} onChange={setExample} options={[{value:'language',label:tr("Lenguaje")},{value:'metric',label:'Metric learning'}]}/>{example==='language'&&<Toggle label={tr("Mostrar LSTM reajustada")} checked={tuned} onChange={setTuned}/>}</>} readouts={<Readout label={example==='language'?tr("Diferencia RHN − LSTM"):tr("Diferencia ResNet50 − GoogleNet")} value={`${(example==='language'?63.5-baseline:48.7-41.1).toFixed(1)}${en ? " points" : " puntos"}`}/>}>
    {example==='language'?<p>{""}{tr("Tabla 1 de")}{" "}<a href="https://arxiv.org/html/1707.05589" target="_blank" rel="noreferrer">Melis et al.</a>{""}{tr(", test Penn Treebank: LSTM mediana publicada 82.7, RHN de 10M parámetros 63.5 y LSTM reajustada de 10M, dos capas, 60.8. Ambas últimas comparten embeddings; la LSTM de Zaremba no. Son cifras publicadas, no una réplica local.")}{""}</p>:<p>{""}{tr("Tabla 1 de")}{" "}<a href="https://arxiv.org/html/2003.08505" target="_blank" rel="noreferrer">Musgrave et al.</a>{""}{tr(": Recall@1 en CUB200 con redes preentrenadas en ImageNet, proyección PCA a 512 dimensiones y normalización L2. Cambiar la arquitectura ya modifica la línea de partida, antes de comparar pérdidas de metric learning.")}{""}</p>}
    <svg viewBox="0 0 480 205" role="img" aria-label={example==='language'?tr("Perplejidad de LSTM y RHN, menor es mejor"):tr("Recall de tres redes preentrenadas, mayor es mejor")} style={{width:'100%',maxWidth:620}}>
      {rows.map((row,i)=><g key={row.name}><text x="8" y={38+i*47} fill="var(--ink)" fontSize="15">{row.name}</text><rect x="105" y={18+i*47} width={r2(320*row.value/max)} height="27" rx="3" fill={`var(--viz-${i+1})`}/><text x={r2(113+320*row.value/max)} y={38+i*47} fill="var(--ink)" fontSize="16">{row.value}</text></g>)}
      <line x1="105" y1="165" x2="425" y2="165" stroke="var(--ink-2)"/>
      <text x="105" y="186" fill="var(--ink-2)" fontSize="12">0</text><text x="400" y="186" fill="var(--ink-2)" fontSize="12">{max}</text>
    </svg>
    <p>{""}{tr("Trivial y oráculo no se reportan en esta selección, por tanto quedan sin cifra.")}{" "}{example==='language'?tr("La diferencia cambia de signo al cambiar el comparador, pero también cambian detalles y presupuesto."):tr("Estas cifras no miden una mejora atribuible a una pérdida entrenada.")} {" "}{tr("Consulta el protocolo antes de atribuir una brecha a un único factor.")}{""}</p>
  </Widget>;
}
