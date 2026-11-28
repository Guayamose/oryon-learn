import { useState } from 'react';
import { Legend, Readout, Select, Slider, Widget, pct, r2 } from '@/widgets/kit';
import experiment from './lenet-race-short.json';

type Model = 'cnn' | 'mlp';
const models: Model[] = ['cnn', 'mlp'];
const colors: Record<Model, string> = { cnn: 'var(--viz-1)', mlp: 'var(--viz-2)' };
const sizes = experiment.sizes;
const xPositions = sizes.map(n => r2(70 + (n - sizes[0]) * 240 / (sizes[sizes.length - 1] - sizes[0])));
const yAt = (accuracy: number) => r2(218 - accuracy * 170);

function values(model: Model, size: number, shift: number) {
  return experiment.records
    .filter(row => row.model === model && row.size === size)
    .map(row => ({ seed: row.seed, accuracy: row.accuracy_by_shift[shift] }));
}

function mean(v: { accuracy: number }[]) {
  return v.reduce((sum, point) => sum + point.accuracy, 0) / v.length;
}

/** Resultados de la ejecución corta de la celda local, sin interpolar mediciones. */
export default function ShiftedDigitsRace({locale='es'}:{locale?:'es'|'en'}) {
  const en=locale==='en';
  const [shift, setShift] = useState(0);
  const [size, setSize] = useState(String(sizes[sizes.length - 1]));
  const selectedSize = Number(size);
  const cnn = values('cnn', selectedSize, shift);
  const mlp = values('mlp', selectedSize, shift);
  const difference = mean(cnn) - mean(mlp);

  return <Widget layout="bottom"
    hint={en?"Change the shift range and compare means and seeds.":"Cambia la amplitud del desplazamiento y compara medias y semillas."}
    onReset={() => { setShift(0); setSize(String(sizes[sizes.length - 1])); }}
    controls={<>
      <Slider label={en?"Maximum shift per axis":"Desplazamiento máximo por eje"} min={0} max={4} step={1} value={shift} onChange={setShift} format={v => `${v} px`} />
      <Select label={en?"Size for readouts":"Tamaño para las lecturas"} value={size} onChange={setSize} options={sizes.map(n => ({ value: String(n), label: `${n} ${en ? "images" : "imágenes"}` }))} />
    </>}
    readouts={<>
      <Readout label={en?"CNN, mean of three seeds":"CNN, media de tres semillas"} value={pct(mean(cnn))} emphasis />
      <Readout label={en?"MLP, mean of three seeds":"MLP, media de tres semillas"} value={pct(mean(mlp))} />
      <Readout label={en?"CNN minus MLP":"CNN menos MLP"} value={`${difference >= 0 ? '+' : ''}${(100 * difference).toFixed(1)} ${en ? "points" : "puntos"}`} />
    </>}>
    <p style={{ fontSize: 'var(--text-sm)', color: 'var(--ink-2)', marginTop: 0 }}>
      {en ? "Accuracy on the same 360 test images. " : "Precisión sobre las mismas 360 imágenes de prueba. "}{shift === 0 ? (en ? 'Images are not shifted.' : 'Sin desplazar las imágenes.') : (en ? `Each is shifted per axis between −${shift} and ${shift} pixels, with zero padding.` : `Cada una se desplaza por eje entre −${shift} y ${shift} píxeles, con relleno cero.`)} {en ? "Both networks receive the same shifts. Small circles represent individual seeds and lines join their means." : "Ambas redes reciben los mismos desplazamientos. Los círculos pequeños son semillas individuales y las líneas unen sus medias."}
    </p>
    <svg viewBox="0 0 360 256" role="img" aria-label={en ? `CNN and MLP accuracy versus training size with maximum shift of ${shift} pixels` : `Precisión de CNN y MLP frente al tamaño de entrenamiento con desplazamiento máximo ${shift} píxeles`} style={{ display: 'block', width: '100%', maxWidth: 560, height: 'auto', overflow: 'visible' }}>
      {[0, .25, .5, .75, 1].map(tick => <g key={tick}>
        <line x1="47" x2="333" y1={yAt(tick)} y2={yAt(tick)} stroke="var(--line)" strokeWidth="1" />
        <text x="40" y={yAt(tick) + 3} textAnchor="end" fill="var(--ink-2)" fontSize="10">{Math.round(tick * 100)} %</text>
      </g>)}
      {models.map(model => {
        const points = sizes.map((n, i) => `${xPositions[i]},${yAt(mean(values(model, n, shift)))}`).join(' ');
        return <g key={model}>
          <polyline points={points} fill="none" stroke={colors[model]} strokeWidth="2.5" strokeDasharray={model === 'mlp' ? '5 3' : undefined} />
          {sizes.map((n, i) => <g key={n}>
            {values(model, n, shift).map((point, j) => <circle key={point.seed} cx={xPositions[i] + (j - 1) * 7} cy={yAt(point.accuracy)} r="3" fill={colors[model]} opacity="0.72"><title>{`${model.toUpperCase()}, ${n} ${en ? "examples, seed" : "ejemplos, semilla"} ${point.seed}: ${pct(point.accuracy)}`}</title></circle>)}
            <circle cx={xPositions[i]} cy={yAt(mean(values(model, n, shift)))} r={n === selectedSize ? 6 : 4} fill="var(--surface)" stroke={colors[model]} strokeWidth="2.5" />
          </g>)}
        </g>;
      })}
      {sizes.map((n, i) => <text key={n} x={xPositions[i]} y="237" textAnchor="middle" fill="var(--ink-2)" fontSize="11">{n}</text>)}
      <text x="190" y="253" textAnchor="middle" fill="var(--ink-2)" fontSize="10">{en?"Training examples":"Ejemplos de entrenamiento"}</text>
    </svg>
    <Legend items={[{ label: (en?"CNN, mean":"CNN, media"), color: colors.cnn, kind: 'line' }, { label: (en?"MLP, mean":"MLP, media"), color: colors.mlp, kind: 'dash' }]} />
    <p style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-2)', lineHeight: 1.5 }}>
      {en ? "Short run: three seeds, 15 epochs and batches of 64. Each model has 61,706 parameters; subsets are nested within each seed. The test set is from the HOG and SVM lesson; images are interpolated from 8×8 to 28×28. Matching parameters and epochs does not match functions, cost or the number of updates across sizes. An observed difference does not guarantee invariance or an advantage in other settings." : "Ejecución corta: tres semillas, 15 épocas y lotes de 64. Cada modelo tiene 61 706 parámetros; los subconjuntos son anidados dentro de cada semilla. El test es el de la lección de HOG y SVM; las imágenes se interpolan de 8×8 a 28×28. Igualar parámetros y épocas no iguala las funciones, el coste ni el número de actualizaciones entre tamaños. Una diferencia observada no garantiza invariancia ni ventaja para otras configuraciones."}
    </p>
  </Widget>;
}
