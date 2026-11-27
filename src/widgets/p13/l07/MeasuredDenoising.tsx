import DenoisingTrace from './DenoisingTrace';
import data from './denoising-data.json';

/** Propuestas medidas de la semilla de entrenamiento 0, escena 20000. */
export default function MeasuredDenoising() {
  return <DenoisingTrace data={data} />;
}
