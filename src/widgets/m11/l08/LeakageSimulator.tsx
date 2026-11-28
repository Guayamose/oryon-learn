import { useEffect, useState } from 'react';
import { Widget, Slider, Segmented, Toggle, Button, Readout, Callout, RichText, Legend } from '@/widgets/kit';
import { useNarrow, useWidth, Frame, SvgText, scaleOf, linearTicks, mean, sd, num, panelTitle } from './lib';
import { simulate, type LeakConfig, type LeakResult, type TeMode } from './leakSim';

/*
  Interactivo 2 de m11-l08: simulador de fugas.
  Pregunta: ¿cuánto puede inventarse la validación cruzada sobre datos sin ninguna señal?
  Ruido puro (n = 60, p variables, y independiente de todo). Activas o desactivas tres fugas: elegir las m mejores
  variables con todas las filas antes de la CV, escalar con todas las filas y codificar una categórica de L niveles
  por su media de y (target encoding) antes de la CV, dentro del pipeline sin cross-fitting o con cross-fitting.
  Cada punto es un conjunto de datos distinto; la fila azul es el pipeline correcto con los mismos datos y pliegues.
*/

const TE_OPTS: { value: TeMode; label: string }[] = [
  { value: 'none', label: 'No usar' },
  { value: 'global', label: 'Antes de la CV' },
  { value: 'nocf', label: 'Sin cross-fitting' },
  { value: 'cf', label: 'Con cross-fitting' },
];
const N = 60;
const REPS = 20;
const P_STEPS = [100, 200, 500, 1000, 2000, 5000];

export default function LeakageSimulator({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [selGlobal, setSelGlobal] = useState(true);
  const [scaleGlobal, setScaleGlobal] = useState(false);
  const [te, setTe] = useState<TeMode>('none');
  const [pIdx, setPIdx] = useState(5);
  const [m, setM] = useState(20);
  const [L, setL] = useState(120);
  const [a, setA] = useState(1);
  const [seed, setSeed] = useState(1);
  const [res, setRes] = useState<LeakResult[] | null>(null);
  const [busy, setBusy] = useState(true);
  const [ref, w] = useWidth<HTMLDivElement>(640, 260);
  const p = P_STEPS[pIdx];

  const yours: LeakConfig = { selGlobal, scaleGlobal, te };
  const right: LeakConfig = { selGlobal: false, scaleGlobal: false, te: te === 'none' ? 'none' : 'cf' };

  useEffect(() => {
    setBusy(true);
    const id = window.setTimeout(() => {
      setRes(simulate({ n: N, p, m, L, a, reps: REPS, seed }, [yours, right]));
      setBusy(false);
    }, 30);
    return () => window.clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selGlobal, scaleGlobal, te, p, m, L, a, seed]);

  const reset = () => {
    setSelGlobal(true);
    setScaleGlobal(false);
    setTe('none');
    setPIdx(5);
    setM(20);
    setL(120);
    setA(1);
    setSeed(1);
  };

  const yourCv = res ? mean(res[0].cv) : NaN;
  const rightCv = res ? mean(res[1].cv) : NaN;
  const yourTr = res ? mean(res[0].train) : NaN;
  const leaky = selGlobal || te === 'global';

  // figura
  const H = narrow ? 200 : 210;
  const mg = { l: narrow ? 84 : 128, r: 14, t: 16, b: 38 };
  const sx = scaleOf(0, 1, mg.l, w - mg.r);
  const rows = [
    { key: 'train', label: narrow ? (en ? "train (yours)" : "entrena (tú)") : (en ? "training (yours)" : "entrenamiento (tú)"), vals: res?.[0].train ?? [], color: 'var(--ink-3)', hollow: true },
    { key: 'yours', label: narrow ? (en ? "CV (yours)" : "CV (tú)") : (en ? "CV, your configuration" : "CV, tu configuración"), vals: res?.[0].cv ?? [], color: 'var(--viz-2)', hollow: false },
    { key: 'right', label: narrow ? (en ? "correct CV" : "CV correcta") : (en ? "CV, correct pipeline" : "CV, pipeline correcto"), vals: res?.[1].cv ?? [], color: 'var(--viz-1)', hollow: false },
  ];
  const rowY = (i: number) => Math.round((mg.t + 6 + ((i + 0.5) * (H - mg.t - mg.b - 6)) / 3) * 100) / 100;

  const status = (() => {
    if (!res) return null;
    const gapPts = 100 * (yourCv - rightCv);
    if (selGlobal)
      return { tone: 'warn' as const, text: (en ? `Selecting the ${m} features using all rows turns noise into ${num(100 * yourCv, 0)}% CV accuracy. With the selector inside each fold, it is ${num(100 * rightCv, 0)}%: chance. Reduce $p$: with fewer features to search, the leakage shrinks.` : `Elegir las ${m} variables con todas las filas convierte ruido en un ${num(100 * yourCv, 0)} % de exactitud de CV. Con el selector dentro de cada pliegue, ${num(100 * rightCv, 0)} %: el azar. Baja $p$: con menos variables entre las que buscar, la fuga se encoge.`) };
    if (te === 'global')
      return { tone: 'warn' as const, text: (en ? `Each level’s mean $y$ includes the row’s own label; with ${L} levels for ${N} rows, most levels contain one or two rows and the encoding nearly gives away the answer: ${num(100 * yourCv, 0)}%. Increase smoothing $a$ or decrease $L$ to see it fade.` : `La media de $y$ de cada nivel incluye la propia etiqueta de la fila; con ${L} niveles para ${N} filas, la mayoría de niveles tienen una o dos filas y la codificación casi es la respuesta: ${num(100 * yourCv, 0)} %. Sube el suavizado $a$ o baja $L$ y mira cómo se diluye.`) };
    if (te === 'nocf')
      return {
        tone: 'info' as const,
        text:
          m === 0
            ? (en ? `The CV estimate is honest (${num(100 * yourCv, 0)}%): the encoding is fitted only on the training data in each fold. But the model has fooled itself: using that single column it gets ${num(100 * yourTr, 0)}% of training rows correct because their encoding contains their own label, assigning a weight that is worthless on new data. Compare with “With cross-fitting”. With real signal, this costs accuracy (you measure it in the lab).` : `La estimación de CV es honrada (${num(100 * yourCv, 0)} %): la codificación se ajusta solo con el entrenamiento de cada pliegue. Pero el modelo se ha engañado a sí mismo: con esa única columna acierta el ${num(100 * yourTr, 0)} % de sus filas de entrenamiento, porque en ellas la codificación contiene su propia etiqueta, y le da un peso que en datos nuevos no vale nada. Compara con «Con cross-fitting». Con señal real, eso cuesta exactitud (lo mides en el laboratorio).`)
            : (en ? `The CV estimate is honest (${num(100 * yourCv, 0)}%): the encoding is fitted only on each fold’s training data. The model is harmed, but here the ${m} selected features mask it, also fitting the training data almost perfectly. Set $m = 0$ to isolate the encoded column and compare its training accuracy with “With cross-fitting”.` : `La estimación de CV es honrada (${num(100 * yourCv, 0)} %): la codificación se ajusta solo con el entrenamiento de cada pliegue. El daño está en el modelo, pero aquí lo tapan las ${m} variables seleccionadas, que también encajan el entrenamiento casi a la perfección. Pon $m = 0$ para aislar la columna codificada y compara su exactitud de entrenamiento con la de «Con cross-fitting».`),
      };
    if (scaleGlobal)
      return { tone: 'info' as const, text: (en ? `Scaling with all rows changes no predictions here: diagonal LDA is invariant to the scale of each feature. In general this is mild leakage because the scaler does not inspect $y$; it is still a procedural error (difference: ${num(gapPts, 1)} points).` : `Escalar con todas las filas no cambia ni una predicción aquí: la LDA diagonal es invariante a la escala de cada variable. En general es una fuga leve, porque el escalador no mira $y$; sigue siendo un error de procedimiento (diferencia: ${num(gapPts, 1)} puntos).`) };
    return { tone: 'good' as const, text: (en ? `All preprocessing is fitted within each fold: CV reports ${num(100 * yourCv, 0)}%, as expected for data without signal.` : `Todo el preprocesado se ajusta dentro de cada pliegue: la CV dice ${num(100 * yourCv, 0)} %, lo que corresponde a datos sin señal.`) };
  })();

  return (
    <Widget
      layout="bottom"
      onReset={reset}
      hint={en ? "Start with selection outside CV and switch it off. Then try the three target encoding variants and compare training accuracy with CV accuracy." : "Empieza con la selección fuera de la CV y apágala. Luego prueba el target encoding en sus tres variantes y compara la exactitud de entrenamiento con la de CV."}
      controls={
        <>
          <Toggle label={en ? "Select the best $m$ features using all rows (before CV)" : "Elegir las $m$ mejores variables con todas las filas (antes de la CV)"} checked={selGlobal} onChange={setSelGlobal} color="var(--viz-2)" />
          <Toggle label={en ? "Scale using all rows" : "Escalar con todas las filas"} checked={scaleGlobal} onChange={setScaleGlobal} color="var(--viz-2)" />
          <Segmented label={en ? "Target encoding of the categorical feature" : "Target encoding de la categórica"} value={te} onChange={setTe} options={en ? [{ value: 'none', label: 'Do not use' }, { value: 'global', label: 'Before CV' }, { value: 'nocf', label: 'Without cross-fitting' }, { value: 'cf', label: 'With cross-fitting' }] : TE_OPTS} />
          <Slider label={en ? "Noise features $p$" : "Variables de ruido $p$"} value={pIdx} min={0} max={P_STEPS.length - 1} step={1} onChange={setPIdx} format={() => String(p)} />
          <Slider label={en ? "Selected features $m$" : "Variables seleccionadas $m$"} value={m} min={0} max={50} step={1} onChange={setM} format={(v) => String(v)} />
          {te !== 'none' && <Slider label={en ? "Categorical levels $L$" : "Niveles de la categórica $L$"} value={L} min={5} max={300} step={5} onChange={setL} format={(v) => String(v)} />}
          {te !== 'none' && <Slider label={en ? "m-estimate smoothing $a$" : "Suavizado $a$ del m-estimate"} value={a} min={0} max={20} step={0.5} onChange={setA} format={(v) => num(v, 1)} />}
          <Button onClick={() => setSeed((s) => s + 1)}>{en ? 'Another' : 'Otros'} {REPS} {en ? 'datasets' : 'conjuntos de datos'}</Button>
        </>
      }
      readouts={
        <>
          <Readout label={en ? "CV accuracy, your configuration" : "Exactitud de CV, tu configuración"} value={res ? `${num(100 * yourCv, 1)} % ± ${num(100 * sd(res[0].cv), 1)}` : '…'} color="var(--viz-2)" emphasis={leaky} />
          <Readout label={en ? "CV accuracy, correct pipeline" : "Exactitud de CV, pipeline correcto"} value={res ? `${num(100 * rightCv, 1)} % ± ${num(100 * sd(res[1].cv), 1)}` : '…'} color="var(--viz-1)" />
          <Readout label={en ? "Training accuracy (yours)" : "Exactitud en entrenamiento (tú)"} value={res ? `${num(100 * yourTr, 1)} %` : '…'} />
          <Readout label={en ? "True accuracy of any model" : "Exactitud real de cualquier modelo"} value={en ? "50% (no signal)" : "50 % (no hay señal)"} />
          {status && (
            <Callout tone={status.tone}>
              <RichText text={status.text} />
            </Callout>
          )}
        </>
      }
    >
      <div style={panelTitle}>
        <RichText text={en ? `Accuracy on ${REPS} pure-noise datasets ($n = ${N}$, $p = ${p}$, stratified 5-fold CV)${busy ? ' · calculating…' : ''}` : `Exactitud en ${REPS} conjuntos de ruido puro ($n = ${N}$, $p = ${p}$, CV estratificada de 5 pliegues)${busy ? ' · calculando…' : ''}`} />
      </div>
      <div ref={ref} style={{ minWidth: 0, opacity: busy ? 0.55 : 1, transition: 'opacity 120ms' }}>
        <Frame width={w} height={H} m={mg} sx={sx} sy={(v) => v} xTicks={linearTicks(0, 1, narrow ? 5 : 10, (v) => `${Math.round(100 * v)} %`)} yTicks={[]} xLabel={en ? "accuracy" : "exactitud"} ariaLabel={en ? "CV accuracy by dataset with and without leakage" : "Exactitudes de CV por conjunto de datos con y sin fugas"} clip={false}>
          <line x1={sx(0.5)} x2={sx(0.5)} y1={mg.t} y2={H - mg.b} stroke="var(--ink-2)" strokeWidth={1.4} strokeDasharray="5 4" />
          <SvgText x={sx(0.5) + 4} y={mg.t + 2} size={10.5} weight={500}>
            {en ? 'chance' : 'azar'}
          </SvgText>
          {rows.map((row, ri) => {
            const yy = rowY(ri);
            const mu = row.vals.length ? mean(row.vals) : NaN;
            return (
              <g key={row.key}>
                <SvgText x={mg.l - 8} y={yy + 4} anchor="end" size={10.5} color={row.key === 'train' ? 'var(--ink-2)' : row.color}>
                  {row.label}
                </SvgText>
                {row.vals.map((v, i) => (
                  <circle key={i} cx={sx(v)} cy={Math.round((yy + ((i % 5) - 2) * 3.2) * 100) / 100} r={4} fill={row.hollow ? 'none' : row.color} stroke={row.hollow ? row.color : 'var(--viz-surface)'} strokeWidth={row.hollow ? 1.4 : 1} opacity={0.85} />
                ))}
                {Number.isFinite(mu) && <line x1={sx(mu)} x2={sx(mu)} y1={yy - 13} y2={yy + 13} stroke={row.key === 'train' ? 'var(--ink-2)' : row.color} strokeWidth={3} />}
              </g>
            );
          })}
        </Frame>
      </div>
      <Legend
        items={[
          { label: en ? "CV with your configuration" : "CV con tu configuración", color: 'var(--viz-2)', kind: 'dot' },
          { label: en ? "CV with the correct pipeline (same data)" : "CV con el pipeline correcto (mismos datos)", color: 'var(--viz-1)', kind: 'dot' },
          { label: en ? "training accuracy" : "exactitud en entrenamiento", color: 'var(--ink-3)', kind: 'dot' },
          { label: en ? "mean" : "media", color: 'var(--ink-2)', kind: 'line' },
        ]}
      />
    </Widget>
  );
}
