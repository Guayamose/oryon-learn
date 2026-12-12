import { useState } from 'react';
import { LineChart, Readout, Segmented, Select, Slider, Widget, fmtCount, fmtTime, num, type Series } from '@/widgets/kit';

type Counts = { parameters: number; weights: number; scalarNodes: number; tensorNodes: number; flops: number };

/** Cuenta el grafo de un MLP 2-h-h-1 y los productos matriciales de forward y backward. */
function count(width: number, batch: number): Counts {
  const weights = 2 * width + width * width + width;
  const biases = 2 * width + 1;
  const parameters = weights + biases;
  const scalarNodes = parameters + 2 * batch + batch * (2 * weights + 2 * width);
  const tensorNodes = 15;
  const flops = 4 * batch * weights + 2 * batch * (weights - 2 * width);
  return { parameters, weights, scalarNodes, tensorNodes, flops };
}

// Medianas de cinco pasadas de la celda de benchmark m15-l09, Pyodide bajo Node.
// Los datos se copian aquí para que la lección no dependa de archivos de informes.
const measured = [
  { width: 4, parameters: 42, scalarNodes: 429, tensorNodes: 16, scalar: 0.00125390000000003, tensor: 0.0006322000000000827, numpy: 0.00016850000000001586 },
  { width: 8, parameters: 114, scalarNodes: 1045, tensorNodes: 16, scalar: 0.002941900000000164, tensor: 0.0004016999999998383, numpy: 0.00015670000000023165 },
  { width: 16, parameters: 354, scalarNodes: 3141, tensorNodes: 16, scalar: 0.012749599999999806, tensor: 0.0004832999999999643, numpy: 0.00016139999999964516 },
];

export default function ScalarTensorCost({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [mode, setMode] = useState<'medicion' | 'modelo'>('medicion');
  const [measuredWidth, setMeasuredWidth] = useState<'4' | '8' | '16'>('8');
  const [width, setWidth] = useState(16);
  const [batch, setBatch] = useState(8);
  const [nodeCost, setNodeCost] = useState(50);
  const samples = Array.from({ length: 32 }, (_, i) => count((i + 1) * 4, batch));
  const selected = count(width, batch);
  const selectedMeasurement = measured.find(d => String(d.width) === measuredWidth)!;
  const scalar = selected.flops + nodeCost * selected.scalarNodes;
  const tensor = selected.flops + nodeCost * selected.tensorNodes;
  const manual = selected.flops;
  const modelSeries: Series[] = [
    { name: en ? 'Scalar graph' : 'Grafo escalar', color: 'var(--viz-1)', points: samples.map(c => [c.parameters, c.flops + nodeCost * c.scalarNodes]) },
    { name: en ? 'Tensor graph' : 'Grafo tensorial', color: 'var(--viz-2)', points: samples.map(c => [c.parameters, c.flops + nodeCost * c.tensorNodes]) },
    { name: en ? 'NumPy, manual backward' : 'NumPy, backward manual', color: 'var(--viz-5)', dashed: true, points: samples.map(c => [c.parameters, c.flops]) },
  ];
  const measuredSeries: Series[] = [
    { name: en ? 'Scalar graph' : 'Grafo escalar', color: 'var(--viz-1)', points: measured.map(d => [d.parameters, d.scalar]) },
    { name: en ? 'Tensor graph' : 'Grafo tensorial', color: 'var(--viz-2)', points: measured.map(d => [d.parameters, d.tensor]) },
    { name: en ? 'NumPy, manual backward' : 'NumPy, backward manual', color: 'var(--viz-5)', dashed: true, points: measured.map(d => [d.parameters, d.numpy]) },
  ];
  const domain = (series: Series[]): [number, number] => {
    const values = series.flatMap(s => s.points.map(p => p[1]));
    return [Math.min(...values), Math.max(...values)];
  };

  return <Widget layout="bottom"
    hint={mode === 'medicion' ? (en ? 'Select a width to read its times. Switch to the model to explore its assumptions.' : 'Selecciona una anchura para leer sus tiempos. Cambia al modelo para explorar sus hipótesis.') : (en ? 'Change the batch and hypothetical cost per node. The marker indicates the selected network.' : 'Cambia el lote y el coste hipotético por nodo. El marcador señala la red elegida.')}
    onReset={() => { setMode('medicion'); setMeasuredWidth('8'); setWidth(16); setBatch(8); setNodeCost(50); }}
    controls={<>
      <Segmented label={en ? 'View' : 'Vista'} value={mode} onChange={setMode} options={[{ value: 'medicion', label: en ? 'Measurement' : 'Medición' }, { value: 'modelo', label: en ? 'Model' : 'Modelo' }]} />
      {mode === 'medicion'
        ? <Select label={en ? 'Measured hidden width h' : 'Anchura oculta medida h'} value={measuredWidth} onChange={setMeasuredWidth} options={[{ value: '4', label: '4' }, { value: '8', label: '8' }, { value: '16', label: '16' }]} />
        : <>
          <Slider label={en ? 'Hidden width h' : 'Anchura oculta h'} min={4} max={128} step={4} value={width} onChange={setWidth} />
          <Slider label={en ? 'Batch size B' : 'Tamaño del lote B'} min={1} max={64} step={1} value={batch} onChange={setBatch} />
          <Slider label={en ? 'Assumed overhead per node' : 'Sobrecarga supuesta por nodo'} min={0} max={200} step={5} value={nodeCost} onChange={setNodeCost} />
        </>}
    </>}
    readouts={mode === 'medicion' ? <>
      <Readout label={en ? 'Parameters' : 'Parámetros'} value={fmtCount(selectedMeasurement.parameters)} />
      <Readout label={en ? 'Scalar median' : 'Escalar, mediana'} value={fmtTime(selectedMeasurement.scalar)} color="var(--viz-1)" />
      <Readout label={en ? 'Tensor median' : 'Tensorial, mediana'} value={fmtTime(selectedMeasurement.tensor)} color="var(--viz-2)" />
      <Readout label={en ? 'NumPy median' : 'NumPy, mediana'} value={fmtTime(selectedMeasurement.numpy)} color="var(--viz-5)" />
    </> : <>
      <Readout label={en ? 'Parameters' : 'Parámetros'} value={fmtCount(selected.parameters)} />
      <Readout label={en ? 'Scalar forward nodes' : 'Nodos escalares del forward'} value={fmtCount(selected.scalarNodes)} color="var(--viz-1)" />
      <Readout label={en ? 'Tensor forward nodes' : 'Nodos tensoriales del forward'} value={String(selected.tensorNodes)} color="var(--viz-2)" />
      <Readout label={en ? 'Model scalar / tensor cost' : 'Coste escalar / tensorial del modelo'} value={num(scalar / tensor, 2) + ' ×'} emphasis />
    </>}
  >
    <div style={{ padding: '0.4rem 0.55rem', color: 'var(--ink-2)' }}>
      {mode === 'medicion' ? <>
        <p style={{ margin: '0 0 0.6rem' }}>{en ? 'Medians of five passes from a small benchmark-cell run in ' : 'Medianas de cinco pasadas de una ejecución pequeña de la celda de benchmark en '}<strong style={{ color: 'var(--ink)' }}>{en ? 'Pyodide under Node' : 'Pyodide bajo Node'}</strong>. {en ? 'They include forward and backward with the same four-example batch, weights, and loss, but no update. Times depend on environment and load; they are not universal.' : 'Incluyen forward y backward, con el mismo lote de cuatro ejemplos, pesos y pérdida; no incluyen actualización. Los tiempos dependen del entorno y de la carga: no son universales.'}</p>
        <p style={{ margin: '0.4rem 0', fontSize: 'var(--text-sm)' }}>{en ? 'Vertical axis: median seconds per pass, logarithmic scale.' : 'Eje vertical: mediana por pasada en segundos, escala logarítmica.'}</p>
        <p>{en ? 'Both panels share the same vertical scale. The first compares scalar and tensor graphs; the second compares tensor and manual NumPy. In each, the second series is dashed.' : 'Ambos paneles comparten la escala vertical. El primero compara los grafos escalar y tensorial; el segundo, tensorial y NumPy manual. En cada uno, la segunda serie es discontinua.'}</p>
        <LineChart series={[measuredSeries[0], { ...measuredSeries[1], dashed: true }]} x={{ label: en ? 'Parameters, logarithmic scale' : 'Parámetros, escala logarítmica', log: true }} y={{ log: true, domain: domain(measuredSeries) }} height={280} marker={selectedMeasurement.parameters} endDots />
        <LineChart series={[measuredSeries[1], measuredSeries[2]]} x={{ label: en ? 'Parameters, logarithmic scale' : 'Parámetros, escala logarítmica', log: true }} y={{ log: true, domain: domain(measuredSeries) }} height={280} marker={selectedMeasurement.parameters} endDots />
        <p style={{ margin: '0.55rem 0 0', fontSize: 'var(--text-sm)' }}>{en ? 'The measured network is 2-h-h-2. For h = ' : 'La red medida es 2-h-h-2. Para h = '}{selectedMeasurement.width}{en ? ', the scalar tape has ' : ', la cinta escalar tiene '}{fmtCount(selectedMeasurement.scalarNodes)} {en ? 'nodes and the tensor tape ' : 'nodos y la tensorial '}{selectedMeasurement.tensorNodes}; {en ? 'NumPy computes backward manually. The other view models a 2-h-h-1 network with hypothetical costs, so it does not fit these measurements.' : 'NumPy calcula el backward manualmente. El modelo de la otra vista usa una red 2-h-h-1 y costes hipotéticos, por lo que no ajusta estas mediciones.'}</p>
      </> : <>
        <p style={{ margin: '0 0 0.6rem' }}>{en ? 'This graph shows ' : 'Este gráfico muestra '}<strong style={{ color: 'var(--ink)' }}>{en ? 'a cost model, not measured times' : 'un modelo de coste, no tiempos medidos'}</strong>. {en ? 'It uses arbitrary units: one matrix FLOP costs one unit and each graph node adds the same selectable overhead. It compares 2-h-h-1 networks on the same batch.' : 'Usa unidades arbitrarias: un FLOP matricial cuesta una unidad y cada nodo del grafo añade la misma sobrecarga elegible. Compara redes 2-h-h-1 sobre el mismo lote.'}</p>
        <p style={{ margin: '0.4rem 0', fontSize: 'var(--text-sm)' }}>{en ? 'Vertical axis: assumed cost, logarithmic scale.' : 'Eje vertical: coste supuesto, escala logarítmica.'}</p>
        <p>{en ? 'Both panels share the same vertical scale. The first compares scalar and tensor graphs; the second compares tensor and manual NumPy. In each, the second series is dashed.' : 'Ambos paneles comparten la escala vertical. El primero compara los grafos escalar y tensorial; el segundo, tensorial y NumPy manual. En cada uno, la segunda serie es discontinua.'}</p>
        <LineChart series={[modelSeries[0], { ...modelSeries[1], dashed: true }]} x={{ label: en ? 'Parameters, logarithmic scale' : 'Parámetros, escala logarítmica', log: true }} y={{ log: true, domain: domain(modelSeries) }} height={280} marker={selected.parameters} endDots={false} />
        <LineChart series={[modelSeries[1], modelSeries[2]]} x={{ label: en ? 'Parameters, logarithmic scale' : 'Parámetros, escala logarítmica', log: true }} y={{ log: true, domain: domain(modelSeries) }} height={280} marker={selected.parameters} endDots={false} />
        <p style={{ margin: '0.55rem 0', fontSize: 'var(--text-sm)' }}>{en ? 'For h = ' : 'Para h = '}{width} {en ? 'and' : 'y'} B = {batch}: {fmtCount(selected.flops)} {en ? 'matrix FLOPs in each version; the penalty of ' : 'FLOPs matriciales en cada versión; la penalización de '}{nodeCost} {en ? 'units per node gives ' : 'unidades por nodo da '}{fmtCount(scalar)}, {fmtCount(tensor)} {en ? 'and' : 'y'} {fmtCount(manual)} {en ? 'units for the three models, respectively.' : 'unidades para los tres modelos, respectivamente.'}</p>
        <p style={{ margin: '0.55rem 0', fontSize: 'var(--text-sm)' }}>{en ? 'The scalar forward pass creates one leaf per parameter and input, two nodes per connection and example (product and sum), and one tanh per hidden neuron and example. The tensor model has 15 nodes: input, three weights and three biases, three matrix products, three sums, and two tanh operations. Manual NumPy builds no autograd tape. The assumed cost multiplies the forward node count by the overhead.' : 'El forward escalar crea una hoja por parámetro y entrada, dos nodos por conexión y ejemplo (producto y suma) y una tanh por neurona oculta y ejemplo. En el modelo tensorial hay 15 nodos: entrada, tres pesos y tres sesgos, tres productos matriciales, tres sumas y dos tanh. NumPy manual no construye una cinta de autograd. El coste supuesto multiplica el número de nodos del forward por la sobrecarga.'}</p>
        <p style={{ margin: '0.55rem 0 0', fontSize: 'var(--text-sm)' }}>{en ? 'The matrix count uses two FLOPs per multiply-add: forward and weight gradient in every layer, and input gradient in the last two. It excludes loss, activations, biases, batch input gradients, updates, and memory costs. Tensor and manual curves nearly coincide when work dominates overhead, and coincide when overhead is zero. In practice scalar operations, kernels, and memory access have different costs; the ratio does not predict a time speedup.' : 'La cuenta matricial usa dos FLOPs por multiplicar y sumar: forward y gradiente de pesos en todas las capas, y gradiente de entrada en las dos últimas. No incluye pérdida, activaciones, sesgos, gradientes de entrada del lote, actualizaciones ni costes de memoria. Las curvas tensorial y manual casi coinciden cuando el trabajo domina la sobrecarga, y coinciden si esta vale cero. En la práctica las operaciones escalares, los kernels y el acceso a memoria tienen costes distintos; el cociente no predice una aceleración temporal.'}</p>
      </>}
    </div>
  </Widget>;
}
