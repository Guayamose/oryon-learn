import { useState } from 'react';
import { Widget, Toggle, Readout, Callout, RichText } from '@/widgets/kit';
import { CURVES, CURVE_BIN, CURVE_H, num, px, useNarrow, useWidth } from './lib';
import { CASES_EN } from './symptomClinicEnglish';

/*
  Interactivo 2 de m00-l19: consulta de síntomas.
  Pregunta: ¿qué bug produce cada curva de entrenamiento patológica y qué prueba lo confirma?
  Ocho curvas reales (entrenamiento y validación) de un MLP en un problema sintético de 10 clases, cada una con un bug
  plantado (o, en un caso, sin bug). El lector elige el diagnóstico y la siguiente prueba, recibe una nota por opción y
  puede superponer la curva corregida. Las líneas de referencia log 10 y H(Y) son las que permiten leer las mesetas:
  quedarse en log K es no aprender nada; quedarse en H(Y) es aprender solo la frecuencia de las clases.
*/

interface Opt {
  text: string;
  note: string;
}
interface Case {
  key: string;
  fixed: string;
  title: string;
  story: string;
  yMax: number;
  diag: Opt[];
  diagOk: number;
  test: Opt[];
  testOk: number;
  explain: string;
  fixedLabel: string;
  /** usar la pérdida de entrenamiento medida en modo eval como curva corregida de entrenamiento */
  fixedTrainEval?: boolean;
}

const LOGK = Math.log(10);

const CASES: Case[] = [
  {
    key: 'stale_opt',
    fixed: 'healthy',
    title: 'La pérdida no se mueve',
    story: 'Adam con lr $10^{-3}$, 600 pasos. Las dos pérdidas empiezan en 2.30 y ahí se quedan.',
    yMax: 2.6,
    diag: [
      { text: 'El learning rate es demasiado bajo.', note: 'Con un lr bajo la pérdida baja despacio, pero baja. Aquí no baja ni hasta $H(Y) = 2.00$, que solo exige mover el sesgo de la última capa.' },
      { text: 'Los parámetros no se actualizan: el optimizador se creó antes de reconstruir el modelo.', note: 'Correcto. La meseta está en $\\log 10$ exacto: el modelo no ha aprendido ni la frecuencia de las clases. Ningún parámetro cambia.' },
      { text: 'Las etiquetas están desalineadas con las entradas.', note: 'Con etiquetas desalineadas el modelo aún aprende la distribución de las clases y baja a $H(Y) = 2.00$. Aquí no llega.' },
      { text: 'Sobreajuste.', note: 'El sobreajuste separa entrenamiento y validación. Aquí las dos curvas son planas e iguales.' },
    ],
    diagOk: 1,
    test: [
      { text: 'Copiar los parámetros, dar un paso y comprobar que alguno ha cambiado (o mirar el ratio de actualización).', note: 'Correcto: un ratio $\\norm{\\Delta\\mat{W}}/\\norm{\\mat{W}}$ exactamente nulo en todas las capas lo confirma en un paso.' },
      { text: 'Barrer diez learning rates.', note: 'Es ajustar hiperparámetros antes de pasar las comprobaciones de cordura. Ningún lr arregla un optimizador que mira otros tensores.' },
      { text: 'Entrenar el triple de épocas.', note: 'Seiscientos pasos sin moverse una milésima no son lentitud.' },
    ],
    testOk: 0,
    explain: 'El optimizador guarda referencias a los tensores que recibió al construirse. Si después se reconstruye el modelo, o se reemplaza una capa, los tensores nuevos reciben gradiente pero nadie los actualiza. La curva corregida es el mismo entrenamiento creando el optimizador al final.',
    fixedLabel: 'optimizador creado después del modelo',
  },
  {
    key: 'zeros',
    fixed: 'healthy',
    title: 'Baja un poco y se queda',
    story: 'Cae enseguida de 2.30 a 2.00 y no baja más, ni en entrenamiento ni en validación.',
    yMax: 2.6,
    diag: [
      { text: 'El modelo no ve la entrada: solo aprende la frecuencia de cada clase.', note: 'Correcto. La meseta coincide con $H(Y) = 2.00$, la pérdida del mejor predictor constante. Es lo que alcanza un modelo cuya salida no depende de $\\vb{x}$.' },
      { text: 'El learning rate es demasiado alto.', note: 'Un lr alto produce oscilaciones o divergencia, no una meseta lisa en un valor tan concreto.' },
      { text: 'Falta capacidad.', note: 'Un modelo lineal ya baja muy por debajo de 2.00 en estos datos. Que la meseta coincida con $H(Y)$ es la firma de una salida constante.' },
      { text: 'Los parámetros no se actualizan.', note: 'Entonces se quedaría en $\\log 10 = 2.30$. Ha bajado a 2.00: algo se entrena, el sesgo de salida.' },
    ],
    diagOk: 0,
    test: [
      { text: 'Entrenar con la entrada a cero: si sale la misma curva, el modelo ignora $\\vb{x}$. Después, mirar el lote justo antes del modelo.', note: 'Correcto. Las dos curvas coinciden, y el lote revela el bug: el Dataset devuelve un búfer preasignado que nunca se rellena.' },
      { text: 'Añadir capas.', note: 'Más capacidad no sirve de nada si la entrada no lleva información.' },
      { text: 'Bajar el learning rate.', note: 'La curva ya es lisa; el problema no es el tamaño del paso.' },
    ],
    testOk: 0,
    explain: 'La pérdida de un predictor constante es como mínimo $H(Y)$, y la alcanza prediciendo las frecuencias de las clases. Una meseta en $H(Y)$ dice que la salida no depende de la entrada: entrada nula, entrada desconectada del grafo o una normalización que la aplasta.',
    fixedLabel: 'el Dataset devuelve los datos reales',
  },
  {
    key: 'misaligned',
    fixed: 'healthy',
    title: 'El entrenamiento baja, la validación no',
    story: 'Entrenamiento por debajo de 2.00 poco a poco; validación por encima de 2.00 y subiendo.',
    yMax: 2.6,
    diag: [
      { text: 'Las etiquetas de entrenamiento están desalineadas con las entradas.', note: 'Correcto. Con pares $(\\vb{x}, y)$ al azar solo se puede memorizar: el entrenamiento baja despacio por debajo de $H(Y)$ y la validación, que tiene las etiquetas bien, no baja de $H(Y)$ y empeora al confiarse.' },
      { text: 'Sobreajuste por exceso de capacidad.', note: 'En un sobreajuste la validación primero baja mucho y luego sube. Aquí nunca baja de $H(Y)$: no ha aprendido nada generalizable.' },
      { text: 'La validación viene de otra distribución.', note: 'No explicaría que el entrenamiento se arrastre cerca de $H(Y)$: con etiquetas correctas cae por debajo de 0.6 en 200 pasos.' },
      { text: 'Falta model.eval() en la validación.', note: 'El dropout en validación añade ruido y algo de sesgo, pero no impide aprender.' },
    ],
    diagOk: 0,
    test: [
      { text: 'Mirar pares $(\\vb{x}, y)$ del loader de entrenamiento: decodificarlos o ajustar a ellos un modelo trivial, como k vecinos.', note: 'Correcto. Un k vecinos sobre los pares de entrenamiento no supera a la frecuencia de clases; sobre los de validación, sí.' },
      { text: 'Sobreajustar un lote.', note: 'Lo superaría: un lote con etiquetas al azar también se memoriza. Esta comprobación no detecta datos mal emparejados.' },
      { text: 'Añadir dropout.', note: 'Frenaría la memorización, pero la validación seguiría en $H(Y)$.' },
    ],
    testOk: 0,
    explain: 'En el caso plantado, las etiquetas de entrenamiento están desplazadas una posición respecto a las entradas, como pasa al barajar por separado $\\mat{X}$ e $\\vb{y}$ o al ordenar ficheros y etiquetas con criterios distintos.',
    fixedLabel: 'etiquetas alineadas',
  },
  {
    key: 'no_zero_grad',
    fixed: 'sgd',
    title: 'Baja y luego explota',
    story: 'SGD con momentum 0.9 y lr $2\\cdot 10^{-3}$. Baja durante una época, después oscila cada vez más y acaba por encima de 10.',
    yMax: 16,
    diag: [
      { text: 'El learning rate es demasiado alto.', note: 'Con un lr excesivo la divergencia empieza en los primeros pasos. Aquí el paso efectivo crece con el tiempo: primero baja bien y luego se dispara.' },
      { text: 'Falta optimizer.zero_grad(): los gradientes se acumulan.', note: 'Correcto. El gradiente que usa el paso $t$ es la suma de todos los anteriores, y el paso crece con $t$ hasta que ningún lr es estable.' },
      { text: 'Los gradientes se desvanecen.', note: 'Un gradiente que se desvanece da una meseta, no una explosión.' },
      { text: 'Un NaN en los datos.', note: 'Un NaN convertiría la pérdida en NaN de golpe, no en un crecimiento gradual.' },
    ],
    diagOk: 1,
    test: [
      { text: 'Registrar la norma del gradiente por paso y comprobar que p.grad es None (o cero) justo después de zero_grad.', note: 'Correcto. La norma del gradiente crece desde los primeros pasos, mucho antes de que la pérdida se dispare, y p.grad nunca se vacía.' },
      { text: 'Bajar el lr diez veces.', note: 'Retrasaría la explosión sin eliminarla: el paso sigue creciendo con $t$.' },
      { text: 'Añadir clip_grad_norm_.', note: 'Esconde el síntoma: el gradiente recortado sigue apuntando a la suma de todos los gradientes pasados, no al actual.' },
    ],
    testOk: 0,
    explain: '`loss.backward()` suma en `.grad`; es `zero_grad()` lo que lo vacía. Sin él, el paso $t$ usa $\\sum_{s \\le t} \\vb{g}_s$, y con momentum el efecto se amplifica. La curva corregida es el mismo SGD con `zero_grad()`.',
    fixedLabel: 'con zero_grad()',
  },
  {
    key: 'dropout',
    fixed: 'dropout',
    fixedTrainEval: true,
    title: 'La validación, por debajo del entrenamiento',
    story: 'Dropout 0.7. La pérdida de validación queda unas 0.12 unidades por debajo de la de entrenamiento durante casi todo el entrenamiento.',
    yMax: 2.6,
    diag: [
      { text: 'Fuga de datos: la validación contiene ejemplos de entrenamiento.', note: 'Una fuga acercaría la validación al entrenamiento, pero no la pondría por debajo de forma sistemática.' },
      { text: 'No es un bug: el dropout solo actúa en entrenamiento y la pérdida de entrenamiento se promedia mientras el modelo mejora.', note: 'Correcto. Las dos pérdidas se miden en condiciones distintas: una con dropout y promediada sobre pasos anteriores, la otra en modo eval al final.' },
      { text: 'Falta model.eval() en la validación.', note: 'Sin eval, la validación también tendría dropout y saldría peor, no mejor.' },
      { text: 'El learning rate es demasiado bajo.', note: 'El lr afecta a la velocidad, no a qué curva queda encima.' },
    ],
    diagOk: 1,
    test: [
      { text: 'Evaluar el conjunto de entrenamiento en modo eval con el mismo código que la validación.', note: 'Correcto. Medida así, la pérdida de entrenamiento queda por debajo de la de validación, como debe.' },
      { text: 'Quitar el dropout.', note: 'Cambiaría el modelo para explicar una medida. Primero hay que medir las dos pérdidas en las mismas condiciones.' },
      { text: 'Barajar la validación.', note: 'El orden no cambia una media sobre todo el conjunto.' },
    ],
    testOk: 0,
    explain: 'Antes de diagnosticar, compara cantidades comparables. La curva «corregida» no cambia el entrenamiento: es la pérdida del conjunto de entrenamiento medida en modo eval, que queda por debajo de la de validación, con una brecha de generalización normal.',
    fixedLabel: 'entrenamiento medido en modo eval',
  },
  {
    key: 'unnormalized',
    fixed: 'healthy',
    title: 'Empieza altísima',
    story: 'La pérdida media de entrenamiento de los cinco primeros pasos es 8.9 (la de validación, medida tras ellos, 3.6), y $\\log 10 = 2.30$.',
    yMax: 9.5,
    diag: [
      { text: 'Las entradas no están normalizadas: llegan con escala de decenas y los logits iniciales son enormes.', note: 'Correcto. Los logits iniciales tienen una desviación típica de varias unidades, frente a 0.1 con la entrada estandarizada, y la predicción inicial está muy confiada y equivocada.' },
      { text: 'El learning rate es demasiado alto.', note: 'La pérdida inicial se mide antes del primer paso: el lr no puede influir en ella.' },
      { text: 'Las clases están desequilibradas.', note: 'El desequilibrio baja la pérdida alcanzable, $H(Y) < \\log K$; no sube la inicial.' },
      { text: "La pérdida usa reduction='sum'.", note: 'Con suma, la pérdida inicial sería unas 60 veces $\\log 10$, unos 138, y no se acercaría a 0.5 después.' },
    ],
    diagOk: 0,
    test: [
      { text: 'Calcular la pérdida antes del primer paso y compararla con $\\log 10$; mirar media y desviación típica de $\\vb{x}$ y de los logits del primer lote.', note: 'Correcto. Es la primera comprobación de cordura y cuesta un forward.' },
      { text: 'Entrenar más tiempo: ya baja.', note: 'Baja, pero los primeros cientos de pasos se gastan en deshacer la escala, y el resultado final es peor: 0.64 frente a 0.57 en validación.' },
      { text: 'Añadir weight decay.', note: 'No toca la causa, que está en los datos.' },
    ],
    testOk: 0,
    explain: 'La curva en palo de hockey es típica: una caída enorme al principio que no es aprendizaje sino corrección de la escala. Con la entrada estandarizada empieza en $\\log 10$ y llega más abajo.',
    fixedLabel: 'entrada estandarizada',
  },
  {
    key: 'sorted',
    fixed: 'healthy',
    title: 'Dientes de sierra',
    story: 'La pérdida de entrenamiento oscila con un periodo de exactamente 50 pasos, la longitud de una época.',
    yMax: 3.2,
    diag: [
      { text: 'El scheduler sube y baja el lr.', note: 'Un schedule cíclico tendría su propio periodo. Aquí el lr es constante y el periodo es la época.' },
      { text: 'Los datos están ordenados por clase y no se barajan: cada tramo de la época ve una sola clase.', note: 'Correcto. Al empezar cada clase nueva el modelo, ajustado a la anterior, falla mucho; luego se adapta. Y el modelo final queda sesgado hacia las últimas clases vistas.' },
      { text: 'Es el ruido normal del minibatch.', note: 'El ruido del minibatch no tiene periodo. Este patrón se repite cada época.' },
      { text: 'BatchNorm con lotes pequeños.', note: 'Este modelo no tiene normalización por lotes, y su ruido tampoco sería periódico.' },
    ],
    diagOk: 1,
    test: [
      { text: 'Imprimir el histograma de clases de los primeros lotes de una época.', note: 'Correcto. Casi todos los lotes contienen una sola clase; solo los que caen en la frontera entre dos clases tienen dos.' },
      { text: 'Bajar el learning rate.', note: 'Suavizaría los dientes, pero el modelo seguiría olvidando lo que no ha visto recientemente.' },
      { text: 'Usar lotes más grandes.', note: 'Mientras los lotes se tomen en orden, seguirán teniendo una o dos clases.' },
    ],
    testOk: 0,
    explain: 'El caso plantado es un DataLoader con `shuffle=False` sobre un conjunto ordenado por etiqueta. Con `shuffle=True` desaparecen las oscilaciones.',
    fixedLabel: 'shuffle=True',
  },
  {
    key: 'double_softmax',
    fixed: 'healthy',
    title: 'Un suelo sospechoso',
    story: 'La pérdida baja hasta 1.7 y se arrastra; nunca baja de 1.46 por mucho que se entrene.',
    yMax: 2.6,
    diag: [
      { text: 'Se aplica softmax antes de CrossEntropyLoss, que ya lo incluye.', note: 'Correcto. Con probabilidades en $[0, 1]$ como logits, el mínimo posible de la pérdida es $\\log(e + 9) - 1 = 1.46$, y los gradientes son pequeñísimos.' },
      { text: 'Falta capacidad.', note: 'La falta de capacidad estabiliza la pérdida, pero no en un valor que dependa solo de $K$.' },
      { text: 'Las etiquetas tienen ruido.', note: 'El ruido de etiquetas sube la pérdida final, pero aquí la exactitud podría ser buena y la pérdida seguiría atascada.' },
      { text: 'El learning rate es demasiado bajo.', note: 'Con un lr mayor bajaría más deprisa hacia el mismo suelo de 1.46.' },
    ],
    diagOk: 0,
    test: [
      { text: 'Comprobar que la salida del modelo no suma 1 por fila y calcular la pérdida con una predicción perfecta: debe ser casi 0.', note: 'Correcto. Con el bug, una predicción perfecta da 1.46.' },
      { text: 'Entrenar con más datos.', note: 'El suelo es una propiedad de la pérdida, no de los datos.' },
      { text: 'Cambiar de Adam a SGD.', note: 'El suelo es el mismo con cualquier optimizador.' },
    ],
    testOk: 0,
    explain: '`F.cross_entropy` espera logits y aplica `log_softmax` dentro. Si recibe probabilidades, calcula la entropía cruzada de $\\softmax(\\vb{p})$, que con $p_y = 1$ y el resto 0 vale $\\log(e + K - 1) - 1$.',
    fixedLabel: 'logits a la pérdida',
  },
];

export default function SymptomClinic({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const english = locale === 'en';
  const [ci, setCi] = useState(0);
  const [pick, setPick] = useState<Record<number, { d?: number; t?: number }>>({});
  const [showFix, setShowFix] = useState(false);
  const [showRef, setShowRef] = useState(true);
  const narrow = useNarrow();
  const [ref, W] = useWidth<HTMLDivElement>(560);

  const c: Case = english ? { ...CASES[ci], ...CASES_EN[ci] } : CASES[ci];
  const cur = CURVES[c.key];
  const fx = CURVES[c.fixed];
  const st = pick[ci] ?? {};
  const solved = CASES.filter((_, i) => pick[i]?.d === CASES[i].diagOk).length;

  // gráfico
  const H = narrow ? 210 : 250;
  const M = { l: 34, r: narrow ? 46 : 56, t: 10, b: 26 };
  const n = cur.tr.length;
  const steps = n * CURVE_BIN;
  const sx = (i: number) => px(M.l + ((W - M.l - M.r) * ((i + 1) * CURVE_BIN)) / steps);
  const sy = (v: number) => px(M.t + (H - M.t - M.b) * (1 - Math.min(Math.max(v, 0), c.yMax) / c.yMax));
  const path = (a: number[]) => a.map((v, i) => `${i ? 'L' : 'M'} ${sx(i)} ${sy(v)}`).join(' ');
  const yStep = c.yMax > 10 ? 4 : c.yMax > 5 ? 2 : 0.5;
  const yTicks: number[] = [];
  for (let v = 0; v <= c.yMax + 1e-9; v += yStep) yTicks.push(Number(v.toFixed(2)));
  const xTicks = [0, 100, 200, 300, 400, 500, 600];
  const fixTr = c.fixedTrainEval ? fx.tre : fx.tr;

  const choose = (kind: 'd' | 't', k: number) => setPick((p) => ({ ...p, [ci]: { ...p[ci], [kind]: k } }));

  const optBtn = (o: Opt, k: number, kind: 'd' | 't') => {
    const chosen = (kind === 'd' ? st.d : st.t) === k;
    const ok = k === (kind === 'd' ? c.diagOk : c.testOk);
    return (
      <button
        key={k}
        type="button"
        onClick={() => choose(kind, k)}
        aria-pressed={chosen}
        style={{
          textAlign: 'left',
          minWidth: 0,
          padding: '0.45rem 0.6rem',
          borderRadius: 8,
          border: `1.5px solid ${chosen ? (ok ? 'var(--status-good)' : 'var(--status-critical)') : 'var(--line)'}`,
          background: chosen ? (ok ? 'color-mix(in srgb, var(--status-good) 10%, var(--surface))' : 'color-mix(in srgb, var(--status-critical) 8%, var(--surface))') : 'var(--surface)',
          color: 'var(--ink)',
          font: '400 0.84rem/1.35 var(--font-sans)',
          cursor: 'pointer',
        }}
      >
        <RichText text={o.text} />
      </button>
    );
  };
  const note = (kind: 'd' | 't') => {
    const k = kind === 'd' ? st.d : st.t;
    if (k === undefined) return null;
    const o = (kind === 'd' ? c.diag : c.test)[k];
    const ok = k === (kind === 'd' ? c.diagOk : c.testOk);
    return (
      <Callout tone={ok ? 'good' : 'warn'}>
        <RichText text={o.note} />
      </Callout>
    );
  };

  const fin = (a: number[]) => a[a.length - 1];

  return (
    <Widget
      onReset={() => {
        setCi(0);
        setPick({});
        setShowFix(false);
        setShowRef(true);
      }}
      hint={english ? String.raw`Choose a case, read its curve against $\log 10$ and $H(Y)$, diagnose it and choose a confirming test.` : String.raw`Elige un caso, lee la curva contra las referencias $\log 10$ y $H(Y)$, diagnostica y elige la prueba que lo confirmaría.`}
      controls={
        <>
          <Toggle label={english ? String.raw`References $\log 10$ and $H(Y)$` : String.raw`Referencias $\log 10$ y $H(Y)$`} checked={showRef} onChange={setShowRef} />
          <Toggle label={english ? 'Overlay corrected curve' : 'Superponer la curva corregida'} checked={showFix} onChange={setShowFix} color="var(--ink-2)" />
        </>
      }
      readouts={
        <>
          <Readout label={english ? 'Training, first 5 steps' : 'Entrenamiento, 5 primeros pasos'} value={num(cur.tr[0], 2)} />
          <Readout label={english ? String.raw`$\log 10$ and $H(Y)$` : String.raw`$\log 10$ y $H(Y)$`} value={`${num(LOGK, 2)} ${english ? 'and' : 'y'} ${num(CURVE_H, 2)}`} />
          <Readout label={english ? 'Final: training / validation' : 'Final: entrenamiento / validación'} value={`${num(fin(cur.tr), 2)} / ${num(fin(cur.va), 2)}`} />
          {showFix && <Readout label={english ? 'Corrected: training / validation' : 'Corregida: entrenamiento / validación'} value={`${num(fin(fixTr), 2)} / ${num(fin(fx.va), 2)}`} emphasis />}
          <Readout label={english ? 'Cases diagnosed' : 'Casos diagnosticados'} value={`${solved} ${english ? 'of' : 'de'} ${CASES.length}`} />
        </>
      }
    >
      <div ref={ref} style={{ width: '100%', minWidth: 0 }}>
        <div role="radiogroup" aria-label={english ? 'Case' : 'Caso'} style={{ display: 'grid', gridTemplateColumns: 'repeat(8, minmax(0, 1fr))', gap: 4, marginBottom: '0.5rem' }}>
          {CASES.map((k, i) => {
            const done = pick[i]?.d === k.diagOk;
            const on = i === ci;
            return (
              <button
                key={k.key}
                type="button"
                role="radio"
                aria-checked={on}
                title={english ? CASES_EN[i].title : k.title}
                onClick={() => {
                  setCi(i);
                  setShowFix(false);
                }}
                style={{
                  minWidth: 0,
                  padding: '0.3rem 0',
                  borderRadius: 7,
                  border: `1.5px solid ${on ? 'var(--accent)' : 'var(--line)'}`,
                  background: on ? 'var(--accent-softer)' : 'var(--surface)',
                  color: 'var(--ink)',
                  font: `${on ? 650 : 500} 0.82rem var(--font-sans)`,
                  cursor: 'pointer',
                  boxShadow: done ? 'inset 0 -3px 0 var(--status-good)' : 'none',
                }}
              >
                {i + 1}
              </button>
            );
          })}
        </div>
        <div style={{ font: '650 0.9rem var(--font-sans)', color: 'var(--ink)', margin: '0 0 0.15rem 0.1rem' }}>{c.title}</div>
        <div style={{ font: '400 0.86rem/1.4 var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.35rem 0.1rem' }}>
          <RichText text={`**${english ? 'Case' : 'Caso'} ${ci + 1}.** ${c.story}`} />
        </div>
        <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={english ? `Training curves for case ${ci + 1}` : `Curvas de entrenamiento del caso ${ci + 1}`} style={{ display: 'block', fontFamily: 'var(--font-sans)' }}>
          {yTicks.map((v) => (
            <g key={v}>
              <line x1={M.l} x2={W - M.r} y1={sy(v)} y2={sy(v)} stroke="var(--viz-grid)" />
              <text x={M.l - 5} y={sy(v)} fontSize={10.5} textAnchor="end" dominantBaseline="middle" fill="var(--viz-text)">
                {num(v, yStep < 1 ? 1 : 0)}
              </text>
            </g>
          ))}
          {xTicks.map((s) => (
            <text key={s} x={px(M.l + ((W - M.l - M.r) * s) / steps)} y={H - 9} fontSize={10.5} textAnchor={s === 0 ? 'start' : s === 600 ? 'end' : 'middle'} fill="var(--viz-text)">
              {narrow && s % 200 !== 0 ? '' : s}
            </text>
          ))}
          <line x1={M.l} x2={W - M.r} y1={H - M.b} y2={H - M.b} stroke="var(--viz-axis)" />
          <text x={W - M.r} y={H - 0.5} fontSize={10} textAnchor="end" fill="var(--ink-3)">
            {english ? 'step' : 'paso'}
          </text>
          {c.key === 'sorted' &&
            [50, 100, 150, 200, 250, 300, 350, 400, 450, 500, 550].map((s) => (
              <line key={s} x1={px(M.l + ((W - M.l - M.r) * s) / steps)} x2={px(M.l + ((W - M.l - M.r) * s) / steps)} y1={M.t} y2={H - M.b} stroke="var(--viz-axis)" strokeDasharray="2 3" />
            ))}
          {showRef && (
            <>
              <line x1={M.l} x2={W - M.r} y1={sy(LOGK)} y2={sy(LOGK)} stroke="var(--ink-2)" strokeDasharray="5 4" strokeWidth={1.2} />
              <line x1={M.l} x2={W - M.r} y1={sy(CURVE_H)} y2={sy(CURVE_H)} stroke="var(--ink-3)" strokeDasharray="2 3" strokeWidth={1.2} />
              <text x={W - M.r + 4} y={px(sy(LOGK) - (c.yMax > 5 ? 6 : 5))} fontSize={10.5} fill="var(--ink-2)" dominantBaseline="middle">
                log 10
              </text>
              <text x={W - M.r + 4} y={px(sy(CURVE_H) + (c.yMax > 5 ? 6 : 5))} fontSize={10.5} fill="var(--ink-2)" dominantBaseline="middle">
                H(Y)
              </text>
            </>
          )}
          {showFix && (
            <>
              <path d={path(fixTr)} fill="none" stroke="var(--viz-1)" strokeWidth={1.6} strokeDasharray="2 3" opacity={0.75} />
              <path d={path(fx.va)} fill="none" stroke="var(--viz-2)" strokeWidth={1.6} strokeDasharray="8 3 2 3" opacity={0.75} />
            </>
          )}
          <path d={path(cur.tr)} fill="none" stroke="var(--viz-1)" strokeWidth={2} opacity={showFix ? 0.45 : 1} />
          <path d={path(cur.va)} fill="none" stroke="var(--viz-2)" strokeWidth={2} strokeDasharray="8 3" opacity={showFix ? 0.45 : 1} />
        </svg>
        <div style={{ marginTop: '0.3rem' }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem 0.8rem', fontSize: 'var(--text-sm)' }}>
            {[
              { label: english ? 'training (5-step mean)' : 'entrenamiento (media de 5 pasos)', color: 'var(--viz-1)', dash: '' },
              { label: english ? 'validation (eval mode)' : 'validación (modo eval)', color: 'var(--viz-2)', dash: '8 3' },
              ...(showFix ? [
                { label: english ? 'corrected training' : 'entrenamiento corregido', color: 'var(--viz-1)', dash: '2 3' },
                { label: english ? 'corrected validation' : 'validación corregida', color: 'var(--viz-2)', dash: '8 3 2 3' },
              ] : []),
            ].map(item => <span key={item.label} style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
              <svg width="34" height="12" aria-hidden="true"><line x1="1" x2="33" y1="6" y2="6" stroke={item.color} strokeWidth="2" strokeDasharray={item.dash || undefined} /></svg>{item.label}
            </span>)}
            {showFix && <span>{c.fixedLabel}</span>}
          </div>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 6, marginTop: '0.6rem' }}>
          <div style={{ font: '650 0.8rem var(--font-sans)', color: 'var(--ink-2)' }}>{english ? 'Most likely cause?' : '¿Causa más probable?'}</div>
          {c.diag.map((o, k) => optBtn(o, k, 'd'))}
          {note('d')}
          <div style={{ font: '650 0.8rem var(--font-sans)', color: 'var(--ink-2)', marginTop: '0.35rem' }}>{english ? 'Which test would confirm it fastest?' : '¿Qué prueba lo confirmaría más deprisa?'}</div>
          {c.test.map((o, k) => optBtn(o, k, 't'))}
          {note('t')}
          {showFix && (
            <Callout tone="info">
              <RichText text={c.explain} />
            </Callout>
          )}
        </div>
      </div>
    </Widget>
  );
}
