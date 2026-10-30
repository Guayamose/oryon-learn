import { useMemo, useState } from 'react';
import { Widget, Segmented, Slider, Button, Readout, Callout, RichText, Histogram, useNarrow, num } from '@/widgets/kit';
import { COL, sci, makeLogistic, newton, gradStatsAt, sampleBatchMeans, moments, type DataKind, type Logistic } from './lib';

/*
  Interactivo 4 de m06-l18: anatomía del gradiente estocástico.
  Pregunta: ¿cómo es, de verdad, el ruido de un gradiente de minibatch en un punto fijo?
  Regresión logística (n = 3000, d = 6, λ = 0.01). En el punto w = s·w* el usuario muestrea 4000 minibatches de tamaño B
  y ve el histograma de una componente del gradiente, su media (el gradiente verdadero) y su varianza, comparada con
  σ²/B. Con datos desequilibrados o de colas pesadas la distribución de B pequeño es muy distinta de una gaussiana;
  al subir B el teorema central la acerca. A la derecha de las lecturas, la escala de ruido B_noise = tr(Σ)/‖∇F‖².
*/

const N = 3000;
const D_DIM = 6;
const LAM = 0.01;
const DRAWS = 4000;
const BATCHES = [1, 2, 4, 8, 16, 32, 64, 128, 256];

const cache = new Map<DataKind, { D: Logistic; wStar: Float64Array }>();
function dataFor(kind: DataKind) {
  let c = cache.get(kind);
  if (!c) {
    const D = makeLogistic(N, D_DIM, 11, kind);
    c = { D, wStar: newton(D, LAM).w };
    cache.set(kind, c);
  }
  return c;
}

const KIND_LABEL: Record<DataKind, string> = { balanced: 'Equilibrados', imbalanced: 'Clases 4 %', heavy: 'Colas pesadas' };

export default function GradientAnatomy() {
  const [kind, setKind] = useState<DataKind>('imbalanced');
  const [bi, setBi] = useState(2);
  const [s, setS] = useState(0.6);
  const [comp, setComp] = useState(1);
  const [seed, setSeed] = useState(1);
  const narrow = useNarrow();

  const B = BATCHES[bi];
  const { D, wStar } = useMemo(() => dataFor(kind), [kind]);
  const S = useMemo(() => gradStatsAt(D, LAM, wStar, s), [D, wStar, s]);
  const vals = useMemo(() => sampleBatchMeans(S, comp, B, DRAWS, 100 * seed + comp), [S, comp, B, seed]);
  const m = useMemo(() => moments(vals), [vals]);

  const mean = S.mean[comp];
  const varB = S.varJ[comp] / B;
  const sd = Math.sqrt(varB);
  // se redondea para que el servidor y el navegador (que pueden diferir en la última cifra de exp/log) pinten lo mismo
  const lo = Number((mean - 4.2 * sd).toPrecision(5));
  const hi = Number((mean + 4.2 * sd).toPrecision(5));
  const beyond3 = vals.filter((v) => Math.abs(v - mean) > 3 * sd).length / vals.length;
  const outside = vals.filter((v) => v < lo || v > hi).length;
  const bNoise = S.gradNorm2 > 1e-10 ? S.trSigma / S.gradNorm2 : Infinity;
  const gauss = (x: number) => Math.exp(-0.5 * ((x - mean) / sd) ** 2) / (sd * Math.sqrt(2 * Math.PI));

  let status: { tone: 'info' | 'good' | 'warn'; text: string };
  if (S.gradNorm2 < 1e-10) {
    status = { tone: 'warn', text: 'En el mínimo $\\nabla F = 0$ y la media del histograma es 0, pero la varianza de los gradientes individuales no desaparece: SGD sigue moviéndose. Aquí $B_{\\text{noise}} = \\infty$: ningún lote finito domina la señal.' };
  } else if (m.kurt > 3 && B <= 4) {
    status = { tone: 'warn', text: `Con $B = ${B}$ la distribución tiene colas pesadas (exceso de curtosis ${num(m.kurt, 1)}) y no es una gaussiana: unos pocos ejemplos raros producen gradientes muy lejos de la media. Sube $B$ y mira cómo el teorema central la va redondeando.` };
  } else if (B >= 32) {
    status = { tone: 'good', text: 'Con lotes grandes la campana gaussiana describe bien al gradiente de minibatch, y la desviación típica ha bajado como $1/\\sqrt{B}$: para dividirla por 10 hay que multiplicar el lote por 100.' };
  } else {
    status = { tone: 'info', text: 'La media del histograma coincide con el gradiente verdadero (insesgadez) y su varianza con $\\sigma_j^2/B$. Duplica $B$ y comprueba que la varianza se divide por 2, no por 4.' };
  }

  return (
    <Widget
      onReset={() => {
        setKind('imbalanced');
        setBi(2);
        setS(0.6);
        setComp(1);
        setSeed(1);
      }}
      hint="Sube $B$ de 1 a 256 y compara la varianza medida con $\sigma_j^2/B$. Cambia el tipo de datos y mira cuándo la campana deja de describir bien al ruido."
      controls={
        <>
          <Segmented<DataKind>
            label="Datos"
            value={kind}
            onChange={setKind}
            options={(Object.keys(KIND_LABEL) as DataKind[]).map((k) => ({ value: k, label: KIND_LABEL[k] }))}
          />
          <Slider label="Tamaño de lote $B$" value={bi} min={0} max={BATCHES.length - 1} step={1} onChange={setBi} format={(v) => String(BATCHES[v])} color={COL.mini} />
          <Slider label="Punto: del origen (0) al mínimo (1)" value={s} min={0} max={1} step={0.05} onChange={setS} format={(v) => num(v, 2)} />
          <Segmented<string> label="Componente" value={String(comp)} onChange={(v) => setComp(Number(v))} options={[0, 1, 2].map((j) => ({ value: String(j), label: `$j = ${j + 1}$` }))} />
          <Button onClick={() => setSeed((t) => t + 1)}>Remuestrear</Button>
        </>
      }
      readouts={
        <>
          <Readout label="Gradiente verdadero $\partial_j F$" value={sci(mean)} emphasis />
          <Readout label="Media de los lotes" value={sci(m.mean)} />
          <Readout label="Varianza teórica $\sigma_j^2/B$" value={sci(varB)} />
          <Readout label="Varianza medida" value={sci(m.variance)} color={COL.mini} emphasis />
          <Readout label="Asimetría · exceso de curtosis" value={`${num(m.skew, 2)} · ${num(m.kurt, 2)}`} />
          <Readout label="Lotes a más de $3\sigma$ (gaussiana: 0.27 %)" value={`${num(100 * beyond3, 2)} %`} />
          <Readout label="Escala de ruido $B_{\text{noise}} = \operatorname{tr}\Sigma / \|\nabla F\|^2$" value={Number.isFinite(bNoise) ? num(bNoise, 1) : '∞'} />
          <Callout tone={status.tone}>
            <RichText text={status.text} />
          </Callout>
        </>
      }
    >
      <Histogram
        values={vals}
        bins={narrow ? 31 : 41}
        domain={[lo, hi]}
        density
        color={COL.mini}
        name={`Medias de ${DRAWS} lotes`}
        overlay={{ f: gauss, name: 'gaussiana con la misma media y $\\sigma_j^2/B$', color: 'var(--viz-2)' }}
        height={narrow ? 250 : 330}
        x={{ label: narrow ? `componente ${comp + 1} del gradiente${outside ? ` (${outside} fuera)` : ''}` : `componente ${comp + 1} del gradiente de minibatch${outside ? ` (${outside} lotes fuera de la ventana)` : ''}`, format: (v) => String(Number(v.toPrecision(3))).replace('-', '−') }}
      />
    </Widget>
  );
}
