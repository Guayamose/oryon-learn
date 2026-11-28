import { useState } from 'react';
import { Readout, Segmented, Select, Widget, num, r2 } from '@/widgets/kit';

type Model = 'base' | 'depth' | 'width' | 'resolution' | 'compound';
type Budget = '0.4' | '1.8' | '1.9';

// Datos publicados en la tabla 7 de Tan y Le, EfficientNet (2019).
const models: Record<Model, {label: string; depth: number; width: number; resolution: number; flops: number; accuracy: number}> = {
  base: {label:'Base EfficientNet-B0', depth:1, width:1, resolution:1, flops:0.4, accuracy:77.3},
  depth: {label:'Solo profundidad', depth:4, width:1, resolution:1, flops:1.8, accuracy:79.0},
  width: {label:'Solo anchura', depth:1, width:2, resolution:1, flops:1.8, accuracy:78.9},
  resolution: {label:'Solo resolución', depth:1, width:1, resolution:2, flops:1.9, accuracy:79.1},
  compound: {label:'Escalado compuesto', depth:1.4, width:1.2, resolution:1.3, flops:1.8, accuracy:81.1},
};
const keys: Model[] = ['base', 'depth', 'width', 'resolution', 'compound'];
const chart = {left:54, right:382, top:18, bottom:170};
const x = (v: number) => r2(chart.left + v / 2 * (chart.right - chart.left));
const y = (v: number) => r2(chart.bottom - (v - 76) / 6 * (chart.bottom - chart.top));

export default function CompoundScalingExplorer({locale='es'}:{locale?:'es'|'en'}) {
  const en=locale==='en';
  const [depth, setDepth] = useState('1.4'), [width, setWidth] = useState('1.2'), [resolution, setResolution] = useState('1.3');
  const [budget, setBudget] = useState<Budget>('1.8');
  const selected = keys.find(key => String(models[key].depth) === depth && String(models[key].width) === width && String(models[key].resolution) === resolution);
  const model = selected ? models[selected] : null;
  const enLabels: Record<Model,string> = {base:"EfficientNet-B0 base",depth:"Depth only",width:"Width only",resolution:"Resolution only",compound:"Compound scaling"};
  const fits = model ? model.flops <= Number(budget) : null;
  const setPreset = (key: Model | 'custom') => {
    if (key === 'custom') return;
    const preset = models[key];
    setDepth(String(preset.depth)); setWidth(String(preset.width)); setResolution(String(preset.resolution));
  };
  const reset = () => { setPreset('compound'); setBudget('1.8'); };
  return <Widget layout="bottom" hint={en?"Select a published measurement and change the budget to compare them.":"Selecciona una medición publicada y cambia el presupuesto para compararlas."} onReset={reset}
    controls={<>
      <Select<Model|'custom'> label={en?"Published case":"Caso publicado"} value={selected ?? 'custom'} onChange={setPreset} options={[
        ...keys.map(value => ({value,label:en ? enLabels[value] : models[value].label})), {value:'custom',label:(en?"Other combination":"Otra combinación")}]}/>
      <Select label={en?"Depth factor":"Factor de profundidad"} value={depth} onChange={setDepth} options={['1','1.4','4'].map(value=>({value,label:`${value}×`}))}/>
      <Select label={en?"Width factor":"Factor de anchura"} value={width} onChange={setWidth} options={['1','1.2','2'].map(value=>({value,label:`${value}×`}))}/>
      <Select label={en?"Resolution factor":"Factor de resolución"} value={resolution} onChange={setResolution} options={['1','1.3','2'].map(value=>({value,label:`${value}×`}))}/>
      <Segmented<Budget> label={en?"FLOP budget, billions":"Presupuesto de FLOPs, miles de millones"} value={budget} onChange={setBudget} options={[
        {value:'0.4',label:'0,4'}, {value:'1.8',label:'1,8'}, {value:'1.9',label:'1,9'}]}/>
    </>}
    readouts={<>
      <Readout label={en?"ImageNet validation top-1":"Top-1 en validación ImageNet"} value={model ? `${num(model.accuracy,1)} %` : (en?"No measurement":"Sin medición")} emphasis/>
      <Readout label={en?"Published FLOPs":"FLOPs publicados"} value={model ? `${num(model.flops,1)} ${en ? "billion" : "mil millones"}` : (en?"No measurement":"Sin medición")}/>
      <Readout label={en?"Difference from base":"Diferencia frente a la base"} value={model ? `${model.accuracy >= models.base.accuracy ? '+' : ''}${num(model.accuracy-models.base.accuracy,1)} ${en ? "points" : "puntos"}` : (en?"No measurement":"Sin medición")}/>
      <Readout label={en?"Within displayed budget":"Dentro del presupuesto mostrado"} value={fits === null ? (en?"No measurement":"Sin medición") : fits ? (en?"Yes":"Sí") : 'No'}/>
    </>}>
    <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{en ? <>Change depth, width and resolution or choose a published case. The vertical line marks the budget; when a combination matches a measurement, its point is highlighted. Accuracy and cost are not invented for the other combinations.</> : <>Cambia profundidad, anchura y resolución o elige un caso publicado. La línea vertical marca el presupuesto; cuando la combinación coincide con una medición, el punto se resalta. Para las demás no inventamos precisión ni coste.</>}</p>
    <svg viewBox="0 0 410 222" role="img" aria-label={en ? `Published accuracy and FLOPs comparison, ${model && selected ? `${enLabels[selected]} selected` : "unmeasured combination"}` : `Comparación de precisión y FLOPs publicados, ${model ? `${model.label} seleccionado` : "combinación sin medición"}`} style={{display:'block',width:'100%',height:'auto',maxWidth:560}}>
      {[77,78,79,80,81,82].map(value => <g key={value}><line x1={chart.left} x2={chart.right} y1={y(value)} y2={y(value)} stroke="var(--line)"/><text x="46" y={y(value)+4} textAnchor="end" fontSize="14" fill="var(--ink-2)">{value}</text></g>)}
      {[0,0.5,1,1.5,2].map(value => <g key={value}><line x1={x(value)} x2={x(value)} y1={chart.bottom} y2={chart.bottom+4} stroke="var(--ink-2)"/><text x={x(value)} y="190" textAnchor="middle" fontSize="14" fill="var(--ink-2)">{num(value,1)}</text></g>)}
      <line x1={x(Number(budget))} x2={x(Number(budget))} y1={chart.top} y2={chart.bottom} stroke="var(--viz-2)" strokeWidth="2" strokeDasharray="5 4"/>
      {keys.map(key => <circle key={key} cx={x(models[key].flops)} cy={y(models[key].accuracy)} r={key===selected?7:4} fill={key===selected?'var(--viz-1)':'var(--ink-2)'} stroke="var(--surface)" strokeWidth="2"/>)}
      <text x="54" y="12" fontSize="14" fill="var(--ink-2)">Top-1 (%)</text>
      <text x="218" y="215" textAnchor="middle" fontSize="14" fill="var(--ink-2)">{en?"Published FLOPs, billions":"FLOPs publicados, miles de millones"}</text>
    </svg>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{en ? <>Factors relative to the base: depth {num(Number(depth),1)}×, width {num(Number(width),1)}× and resolution {num(Number(resolution),1)}×. The dashed line shows the budget; nearby points may overlap when the figure is reduced. The selector retains their individual values.</> : <>Factores respecto a la base: profundidad {num(Number(depth),1)}×, anchura {num(Number(width),1)}× y resolución {num(Number(resolution),1)}×. La línea discontinua representa el presupuesto; dos marcas cercanas pueden solaparse al reducir la figura. El selector conserva sus valores individuales.</>}</p>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{en ? <>Source: <a href="https://arxiv.org/html/1905.11946" target="_blank" rel="noreferrer">Tan and Le, EfficientNet, table 7</a>. These are ImageNet validation results for five specific models, with FLOPs rounded by the paper. In this comparison compound scaling exceeds the three one-dimensional alternatives at similar published costs; this does not establish universal superiority or measure latency. The budget compares rounded figures.</> : <>Fuente: <a href="https://arxiv.org/html/1905.11946" target="_blank" rel="noreferrer">Tan y Le, EfficientNet, tabla 7</a>. Son resultados de validación ImageNet para cinco modelos concretos, con FLOPs redondeados por el artículo. El compuesto supera en esta comparación a las tres alternativas de una dimensión, con costes publicados próximos; no establece una superioridad universal ni mide latencia. El presupuesto compara cifras redondeadas.</>}</p>
  </Widget>;
}
