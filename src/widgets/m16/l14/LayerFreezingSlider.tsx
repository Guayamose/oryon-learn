import { useState } from 'react';
import { Readout, Segmented, Slider, Widget, num, pct, r2 } from '@/widgets/kit';
import data from './freezing-short.json';

type Split = 'validation' | 'test';
type Dataset = 'flowers' | 'eurosat';
const labels: Record<Dataset, string> = {flowers:'Flowers-102', eurosat:'EuroSAT RGB'};
const limits: Record<Dataset, number> = {flowers:0.1, eurosat:1};
const groups = ['Ninguno', 'Tallo y layer1', 'Tallo y layers 1 a 2', 'Tallo y layers 1 a 3', 'Extractor completo'];
const x = (i: number) => 50 + i * 56;
const y = (value: number, limit: number) => r2(165 - 125 * value / limit);

function MiniPlot({name, split, selected, en}: {name:Dataset; split:Split; selected:number; en:boolean}) {
  const dataset = data.datasets[name], limit = limits[name];
  const get = (i:number) => dataset.runs.find(run => run.frozen_groups === i)?.[split] ?? null;
  return <div style={{flex:'1 1 260px',minWidth:0}}>
    <strong style={{fontSize:'var(--text-sm)'}}>{labels[name]} · {dataset.classes} {en ? "classes" : "clases"}</strong>
    <svg viewBox="0 0 300 210" role="img" aria-label={en ? `${labels[name]} accuracy by frozen groups, selected ${selected}` : `Exactitud de ${labels[name]} por grupos congelados, selección ${selected}`} style={{width:'100%',height:'auto',display:'block'}}>
      {[0,.5,1].map(part=><g key={part}><line x1="46" x2="280" y1={y(part*limit,limit)} y2={y(part*limit,limit)} stroke="var(--line)"/><text x="41" y={y(part*limit,limit)+5} textAnchor="end" fontSize="13" fill="var(--ink-2)">{num(part*limit*100,0)} %</text></g>)}
      {Array.from({length:4},(_,i)=>{
        const a=get(i),b=get(i+1);
        return a && b ? <line key={i} x1={x(i)} x2={x(i+1)} y1={y(a.accuracy,limit)} y2={y(b.accuracy,limit)} stroke="var(--viz-1)" strokeWidth="2"/> : null;
      })}
      {Array.from({length:5},(_,i)=>{
        const metric=get(i);
        return <g key={i}><text x={x(i)} y="188" textAnchor="middle" fontSize="14" fill="var(--ink-2)">{i}</text>{metric && <circle cx={x(i)} cy={y(metric.accuracy,limit)} r={selected===i?7:4} fill="var(--viz-1)" stroke="var(--surface)" strokeWidth="1.5"/>}</g>;
      })}
      <text x="163" y="207" textAnchor="middle" fontSize="13" fill="var(--ink-2)">{en?"Frozen groups":"Grupos congelados"}</text>
    </svg>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{en ? <>Train {dataset.counts.train} · validation {dataset.counts.validation} · test {dataset.counts.test} images. Scale: 0 to {num(limit*100,0)} %.</> : <>Train {dataset.counts.train} · validación {dataset.counts.validation} · test {dataset.counts.test} imágenes. Escala: 0 a {num(limit*100,0)} %.</>}</p>
  </div>;
}

export default function LayerFreezingSlider({locale='es'}:{locale?:'es'|'en'}) {
  const en=locale==='en';
  const [frozen, setFrozen] = useState(0), [split, setSplit] = useState<Split>('validation');
  const flower = data.datasets.flowers.runs.find(item=>item.frozen_groups===frozen);
  const euro = data.datasets.eurosat.runs.find(item=>item.frozen_groups===frozen);
  const accuracy = (row: typeof flower) => row?.[split] ? pct(row[split]!.accuracy,1) : (en?"No measurement":"Sin medición");
  const enGroups = ["None", "Stem and layer1", "Stem and layers 1 to 2", "Stem and layers 1 to 3", "Full extractor"];
  const reset = () => {setFrozen(0);setSplit('validation');};
  return <Widget layout="bottom" hint={en?"Move the freezing level and compare results for each task.":"Mueve el nivel de congelación y compara los resultados de cada tarea."} onReset={reset}
    controls={<>
      <Slider label={en?"Frozen groups":"Grupos congelados"} value={frozen} min={0} max={4} step={1} onChange={setFrozen}/>
      <Segmented<Split> label={en?"Displayed split":"Partición mostrada"} value={split} onChange={setSplit} options={[{value:'validation',label:(en?"Validation":"Validación")}, {value:'test',label:(en?"Exploratory test":"Test exploratorio")}]}/>
    </>}
    readouts={<>
      <Readout label={en?"Frozen groups":"Grupos congelados"} value={String(frozen)} emphasis/>
      <Readout label={en?"Flowers: accuracy":"Flowers: exactitud"} value={accuracy(flower)}/>
      <Readout label={en?"EuroSAT: accuracy":"EuroSAT: exactitud"} value={accuracy(euro)}/>
      <Readout label={en?"Flowers: selected step":"Flowers: paso seleccionado"} value={flower?.validation ? String(flower.validation.step) : (en?"No measurement":"Sin medición")}/>
      <Readout label={en?"EuroSAT: selected step":"EuroSAT: paso seleccionado"} value={euro?.validation ? String(euro.validation.step) : (en?"No measurement":"Sin medición")}/>
    </>}>
    <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{en ? <>At this level, the following are frozen: <strong>{enGroups[frozen]}</strong>. Training used {data.steps} steps and one seed, {data.datasets.flowers.runs[0].seed}. Each curve’s checkpoint was selected by validation loss.</> : <>En este nivel se congelan: <strong>{groups[frozen]}</strong>. El entrenamiento se hizo con {data.steps} pasos y una semilla, {data.datasets.flowers.runs[0].seed}. El checkpoint de cada curva se eligió por pérdida de validación.</>}</p>
    <div style={{display:'flex',flexWrap:'wrap',gap:16}}><MiniPlot en={en} name="flowers" split={split} selected={frozen}/><MiniPlot en={en} name="eurosat" split={split} selected={frozen}/></div>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{en ? <>The plots use different scales, shown on each axis, to make the sample values visible. Flowers has 102 classes and EuroSAT 10: comparing their percentages does not measure domain distance. Each point represents one real run, not an average or interpolation.</> : <>Las gráficas usan escalas diferentes, indicadas en cada eje, para que se vean los valores de esta muestra. Flowers tiene 102 clases y EuroSAT 10: comparar sus porcentajes no mide distancia entre dominios. Cada punto representa una corrida real, no una media ni una interpolación.</>}</p>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{en ? <>The groups are: 1, stem and layer1; 2 adds layer2; 3 adds layer3; 4 adds layer4. The head is trained in every case. The current selection has {flower ? num(flower.trainable_parameters,0) : "no data"} trainable parameters in Flowers and {euro ? num(euro.trainable_parameters,0) : "no data"} in EuroSAT.</> : <>Los grupos son: 1, tallo y layer1; 2 añade layer2; 3 añade layer3; 4 añade layer4. La cabeza se entrena en todos los casos. En la selección actual hay {flower ? num(flower.trainable_parameters,0) : 'sin dato'} parámetros entrenables en Flowers y {euro ? num(euro.trainable_parameters,0) : 'sin dato'} en EuroSAT.</>}</p>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{en ? <>Short run on {data.weights}, with the splits and recipe from this lesson’s lab. There is only one image per class in each evaluation set; figures vary in steps of {num(100/data.datasets.flowers.counts.validation,2)} points for Flowers and {num(100/data.datasets.eurosat.counts.validation,0)} for EuroSAT. They cannot identify an optimal level. Test is shown for exploration: do not use it to choose hyperparameters.</> : <>Ensayo corto sobre {data.weights}, con particiones y receta del laboratorio de esta lección. Hay solo una imagen por clase en cada conjunto de evaluación; las cifras varían en saltos de {num(100/data.datasets.flowers.counts.validation,2)} puntos en Flowers y {num(100/data.datasets.eurosat.counts.validation,0)} en EuroSAT. No permiten identificar un nivel óptimo. Test se muestra como exploración: no lo uses para elegir hiperparámetros.</>}</p>
  </Widget>;
}
