import { useMemo, useState } from 'react';
import { Legend, Readout, Segmented, Select, Slider, Widget, num, pct, r2 } from '@/widgets/kit';
import data from './moons-models.json';

type Alpha = '0.1' | '0.2' | '0.5' | '1';
type View = 'base' | 'mixup';
type PointSet = 'train' | 'valid';
type Weights = { w1: number[][]; b1: number[]; w2: number[][]; b2: number[] };

// La red y sus pesos proceden del laboratorio NumPy; no se interpolan modelos.
function probability(x: number, y: number, weights: Weights): number {
  let z0 = weights.b2[0], z1 = weights.b2[1];
  for (let j = 0; j < weights.b1.length; j++) {
    const h = Math.tanh(x * weights.w1[0][j] + y * weights.w1[1][j] + weights.b1[j]);
    z0 += h * weights.w2[j][0];
    z1 += h * weights.w2[j][1];
  }
  return 1 / (1 + Math.exp(z0 - z1));
}

const domain = { x0: -1.7, x1: 2.7, y0: -1.25, y1: 1.75 };
const plot = { x: 55, y: 15, width: 560, height: 370, columns: 56, rows: 37 };

export default function MixupDecisionBoundary() {
  const [alpha, setAlpha] = useState<Alpha>('0.2');
  const [view, setView] = useState<View>('base');
  const [pointSet, setPointSet] = useState<PointSet>('valid');
  const [probe, setProbe] = useState({ x: 0.5, y: 0.25 });
  const base = data.models.find(m => m.alpha === 0)!;
  const mixed = data.models.find(m => m.alpha === Number(alpha))!;
  const model = view === 'base' ? base : mixed;
  const points = pointSet === 'train' ? data.train : data.valid;
  const cellWidth = plot.width / plot.columns, cellHeight = plot.height / plot.rows;
  const xCoord = (x: number) => plot.x + (x - domain.x0) / (domain.x1 - domain.x0) * plot.width;
  const yCoord = (y: number) => plot.y + (domain.y1 - y) / (domain.y1 - domain.y0) * plot.height;
  const grid = useMemo(() => Array.from({ length: plot.rows }, (_, row) =>
    Array.from({ length: plot.columns }, (_, col) => probability(
      domain.x0 + (col + 0.5) / plot.columns * (domain.x1 - domain.x0),
      domain.y1 - (row + 0.5) / plot.rows * (domain.y1 - domain.y0), model.weights))), [model]);
  const value = probability(probe.x, probe.y, model.weights);
  const baseline = probability(probe.x, probe.y, base.weights);
  const mixedValue = probability(probe.x, probe.y, mixed.weights);
  const reset = () => { setAlpha('0.2'); setView('base'); setPointSet('valid'); setProbe({ x: 0.5, y: 0.25 }); };

  return <Widget layout="bottom" hint="Compara modelos entrenados y toca el mapa para inspeccionar su confianza." onReset={reset}
    controls={<>
      <Select<Alpha> label="Intensidad de mixup, α" value={alpha} onChange={setAlpha} options={[
        {value:'0.1',label:'0,1'}, {value:'0.2',label:'0,2'}, {value:'0.5',label:'0,5'}, {value:'1',label:'1'}]}/>
      <Segmented<View> label="Modelo mostrado" value={view} onChange={setView} options={[
        {value:'base',label:'Sin mixup'}, {value:'mixup',label:'Con mixup'}]}/>
      <Segmented<PointSet> label="Puntos visibles" value={pointSet} onChange={setPointSet} options={[
        {value:'valid',label:'Validación'}, {value:'train',label:'Entrenamiento'}]}/>
      <Slider label="Coordenada horizontal de la cruz" min={domain.x0} max={domain.x1} step={0.1} value={probe.x} onChange={x => setProbe(p => ({...p, x}))} format={v => num(v,2)}/>
      <Slider label="Coordenada vertical de la cruz" min={domain.y0} max={domain.y1} step={0.1} value={probe.y} onChange={y => setProbe(p => ({...p, y}))} format={v => num(v,2)}/>
    </>}
    readouts={<>
      <Readout label="Exactitud de validación del modelo mostrado" value={pct(model.valid_accuracy,1)} emphasis/>
      <Readout label="Probabilidad de la clase 1 en la cruz" value={pct(value,1)}/>
      <Readout label="Sin mezcla / con mezcla en la cruz" value={`${pct(baseline,1)} / ${pct(mixedValue,1)}`}/>
    </>}>
    <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>Cada mapa procede de una red entrenada por separado. Cambia de modelo y de intensidad para comparar; toca el plano para elegir un punto. Los colores se intensifican al alejarse de probabilidad 0,5.</p>
    <svg viewBox="0 0 650 430" role="img" aria-label={`Frontera de dos lunas para ${view === 'base' ? 'el modelo sin mixup' : `mixup con alfa ${alpha}`}`} style={{display:'block',width:'100%',height:'auto',touchAction:'manipulation'}} onPointerDown={event => {
      const svg = event.currentTarget, matrix = svg.getScreenCTM();
      if (!matrix) return;
      const p = svg.createSVGPoint(); p.x = event.clientX; p.y = event.clientY;
      const local = p.matrixTransform(matrix.inverse());
      if (local.x < plot.x || local.x > plot.x + plot.width || local.y < plot.y || local.y > plot.y + plot.height) return;
      setProbe({x: domain.x0 + (local.x - plot.x) / plot.width * (domain.x1 - domain.x0),
                y: domain.y1 - (local.y - plot.y) / plot.height * (domain.y1 - domain.y0)});
    }}>
      {grid.map((row, i) => row.map((p, j) => <rect key={`${i}-${j}`} x={plot.x+j*cellWidth} y={plot.y+i*cellHeight} width={cellWidth+0.1} height={cellHeight+0.1} fill={p < .5 ? 'var(--viz-1)' : 'var(--viz-2)'} opacity={r2(0.10 + 0.48 * Math.abs(2*p-1))}/>))}
      {grid.flatMap((row,i) => row.flatMap((p,j) => {
        const edges = [];
        if (j+1 < plot.columns && (p >= .5) !== (row[j+1] >= .5)) edges.push(<line key={`v${i}-${j}`} x1={plot.x+(j+1)*cellWidth} x2={plot.x+(j+1)*cellWidth} y1={plot.y+i*cellHeight} y2={plot.y+(i+1)*cellHeight} stroke="var(--ink)" strokeWidth="2"/>);
        if (i+1 < plot.rows && (p >= .5) !== (grid[i+1][j] >= .5)) edges.push(<line key={`h${i}-${j}`} x1={plot.x+j*cellWidth} x2={plot.x+(j+1)*cellWidth} y1={plot.y+(i+1)*cellHeight} y2={plot.y+(i+1)*cellHeight} stroke="var(--ink)" strokeWidth="2"/>);
        return edges;
      }))}
      <rect x={plot.x} y={plot.y} width={plot.width} height={plot.height} fill="none" stroke="var(--line)"/>
      {points.map(([x,y,label], i) => x >= domain.x0 && x <= domain.x1 && y >= domain.y0 && y <= domain.y1 && <circle key={i} cx={r2(xCoord(x))} cy={r2(yCoord(y))} r={pointSet === 'train' ? 2.8 : 4.2} fill={label === 0 ? 'var(--viz-1)' : 'var(--viz-2)'} stroke="var(--surface)" strokeWidth="1.4"/>)}
      <g stroke="var(--ink)" strokeWidth="3"><line x1={xCoord(probe.x)-7} x2={xCoord(probe.x)+7} y1={yCoord(probe.y)} y2={yCoord(probe.y)}/><line x1={xCoord(probe.x)} x2={xCoord(probe.x)} y1={yCoord(probe.y)-7} y2={yCoord(probe.y)+7}/></g>
      {[-1,0,1,2].map(x => <text key={x} x={xCoord(x)} y="411" textAnchor="middle" fontSize="22" fill="var(--ink-2)">{x}</text>)}
      {[-1,0,1].map(y => <text key={y} x="47" y={yCoord(y)+7} textAnchor="end" fontSize="22" fill="var(--ink-2)">{y}</text>)}
    </svg>
    <Legend items={[{label:'Clase 0',color:'var(--viz-1)'},{label:'Clase 1',color:'var(--viz-2)'}]}/>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>La línea marca las celdas vecinas que cambian de clase, con umbral 0,5. La cruz está en ({num(probe.x,2)}, {num(probe.y,2)}). Cada red tiene 24 neuronas ocultas tanh; se entrenó durante 2400 pasos con la misma inicialización sobre 240 puntos y se evaluó en otros 80. Los datos, partición y pesos se guardan junto al interactivo. Es un experimento con una semilla, no una garantía de que mixup mejore la exactitud o produzca una rampa lineal.</p>
  </Widget>;
}
