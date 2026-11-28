import { useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Readout, Callout, RichText, Legend } from '@/widgets/kit';
import { useNarrow, useWidth, num, pct, panelTitle, TXT, SvgText, p2 } from './lib';
import { PAIR_LIST, PAIR_DATA, ENC_EPOCHS, EPOCH_CURVE, FIXED_REPS } from './probeData';

/*
  Interactivo «Las clases se vuelven separables» de m12-l20.
  Pregunta: ¿qué cambia en la representación a medida que el codificador aprende la tarea pretexto, y se ve en la frontera de una sonda lineal?
  Datos (probeData.ts, generados por el código del laboratorio de la lección con el mismo codificador y 20 épocas): para cada par de clases y cada
  representación (píxeles, PCA de 128, y el codificador de rotación en las épocas 0, 1, 2, 4, 8, 12 y 20), una sonda logística binaria entrenada
  con el entrenamiento completo de las dos clases. El eje x es la puntuación de la sonda (la frontera es x = 0) y el eje y, la dirección de mayor
  varianza de lo que la sonda no usa; son 240 puntos de test. La exactitud del par se mide en todo el test de las dos clases (2000 imágenes).
  Las curvas de 10 clases son las de la tabla del laboratorio (sonda softmax y k-NN).
*/

const NAMES = ['Camiseta', 'Pantalón', 'Jersey', 'Vestido', 'Abrigo', 'Sandalia', 'Camisa', 'Zapatilla', 'Bolso', 'Bota'];
type Rep = 'pix' | 'pca' | 'enc';
const REP_OPTS: { value: Rep; label: string }[] = [
  { value: 'pix', label: 'Píxeles' },
  { value: 'pca', label: 'PCA (128)' },
  { value: 'enc', label: 'Codificador de rotación' },
];

function decode(b64: string): { x: number[]; y: number[] } {
  const bin = atob(b64);
  const x: number[] = [];
  const y: number[] = [];
  for (let i = 0; i < bin.length; i += 2) {
    const a = bin.charCodeAt(i);
    const b = bin.charCodeAt(i + 1);
    x.push(((a > 127 ? a - 256 : a) / 20));
    y.push(((b > 127 ? b - 256 : b) / 20));
  }
  return { x, y };
}

export default function ProbeSeparability({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const names = en ? ['T-shirt', 'Trouser', 'Pullover', 'Dress', 'Coat', 'Sandal', 'Shirt', 'Sneaker', 'Bag', 'Ankle boot'] : NAMES;
  const narrow = useNarrow();
  const [ref, w] = useWidth<HTMLDivElement>(620, 260);
  const [pi, setPi] = useState(0);
  const [rep, setRep] = useState<Rep>('enc');
  const [ei, setEi] = useState(ENC_EPOCHS.length - 1);

  const [a, b] = PAIR_LIST[pi];
  const key = rep === 'enc' ? `e${ENC_EPOCHS[ei]}` : rep;
  const cell = PAIR_DATA[`${a}-${b}`][key];
  const pts = useMemo(() => decode(cell.pts), [cell]);
  const ep = ENC_EPOCHS[ei];

  const tenProbe = rep === 'pix' ? FIXED_REPS['píxeles (784)'].probe : rep === 'pca' ? FIXED_REPS['PCA (128)'].probe : EPOCH_CURVE[String(ep)].rot[0];
  const tenKnn = rep === 'pix' ? FIXED_REPS['píxeles (784)'].knn : rep === 'pca' ? FIXED_REPS['PCA (128)'].knn : EPOCH_CURVE[String(ep)].rot[1];

  const W = Math.max(260, w);
  const twoCols = !narrow && W > 520;
  const sw = twoCols ? Math.floor((W - 12) * 0.58) : W;
  const cw = twoCols ? W - sw - 12 : W;
  const sh = narrow ? 260 : 310;
  const lim = 3.5;
  const ml = 30;
  const mb = 24;
  const sx = (v: number) => p2(ml + ((Math.max(-lim, Math.min(lim, v)) + lim) / (2 * lim)) * (sw - ml - 6));
  const sy = (v: number) => p2(sh - mb - ((Math.max(-lim, Math.min(lim, v)) + lim) / (2 * lim)) * (sh - mb - 6));
  const nA = pts.x.length / 2;
  const colA = 'var(--viz-1)';
  const colB = 'var(--viz-2)';

  // panel de la curva: sonda de 10 clases frente a la época del codificador
  const ch = sh;
  const cm = { l: 34, r: 8, t: 10, b: 26 };
  const xe = (e: number) => p2(cm.l + (Math.sqrt(e) / Math.sqrt(20)) * (cw - cm.l - cm.r));
  const accLo = 0.8;
  const accHi = 0.91;
  const ya = (v: number) => p2(ch - cm.b - ((Math.min(accHi, Math.max(accLo, v)) - accLo) / (accHi - accLo)) * (ch - cm.t - cm.b));
  const rotLine = ENC_EPOCHS.map((e) => [e, EPOCH_CURVE[String(e)].rot[0]] as const);
  const knnLine = ENC_EPOCHS.map((e) => [e, EPOCH_CURVE[String(e)].rot[1]] as const);
  const path = (ln: readonly (readonly [number, number])[]) => ln.map(([e, v], i) => `${i ? 'L' : 'M'}${xe(e)},${ya(v)}`).join('');

  return (
    <Widget
      layout="bottom"
      onReset={() => {
        setPi(0);
        setRep('enc');
        setEi(ENC_EPOCHS.length - 1);
      }}
      hint={en ? "Choose a difficult class pair and step through encoder epochs (epoch 0: untrained). Left: the probe boundary is the vertical line; right: the ten-class probe and k-NN at every epoch versus pixels." : "Elige un par de clases difícil y recorre las épocas del codificador (época 0: sin entrenar). A la izquierda, la frontera de la sonda es la línea vertical; a la derecha, la sonda y el k-NN de 10 clases en todas las épocas, frente a los píxeles."}
      controls={
        <>
          <Segmented label={en ? "Class pair" : "Par de clases"} value={String(pi)} options={PAIR_LIST.map(([p, q], i) => ({ value: String(i), label: `${names[p]} / ${names[q]}` }))} onChange={(s) => setPi(Number(s))} />
          <Segmented label={en ? "Representation" : "Representación"} value={rep} options={en ? REP_OPTS.map(o => ({ ...o, label: o.value === 'pix' ? 'Pixels' : o.value === 'enc' ? 'Rotation encoder' : o.label })) : REP_OPTS} onChange={setRep} />
          <Slider label={en ? "Pretraining epoch" : "Época de preentrenamiento"} value={ei} min={0} max={ENC_EPOCHS.length - 1} step={1} disabled={rep !== 'enc'} onChange={(v) => setEi(Math.round(v))} format={(v) => (rep === 'enc' ? (ENC_EPOCHS[Math.round(v)] === 0 ? (en ? '0 (random)' : '0 (aleatorio)') : String(ENC_EPOCHS[Math.round(v)])) : '-')} />
        </>
      }
      readouts={
        <>
          <Readout label={`${en ? 'Linear probe' : 'Sonda lineal'} ${names[a]} / ${names[b]} (2000 ${en ? 'test images' : 'imágenes de test'})`} value={pct(cell.acc, 1)} emphasis />
          <Readout label={en ? "10-class probe (full test set)" : "Sonda de 10 clases (test completo)"} value={pct(tenProbe, 1)} />
          <Readout label={en ? "10-class k-NN (k = 20)" : "k-NN de 10 clases (k = 20)"} value={pct(tenKnn, 1)} />
          <Callout tone="info">
            <RichText text={en ? "The vertical axis is the highest-variance direction of what the probe does **not** use: it gives points height without changing the boundary or accuracy." : "El eje vertical es la dirección de mayor varianza de lo que la sonda **no** usa: da altura a los puntos, no cambia la frontera ni la exactitud."} />
          </Callout>
        </>
      }
    >
      <div ref={ref} style={{ minWidth: 0 }}>
        <div style={{ display: 'grid', gridTemplateColumns: twoCols ? `minmax(0, ${sw}fr) minmax(0, ${cw}fr)` : 'minmax(0, 1fr)', gap: 12 }}>
          <div style={{ minWidth: 0 }}>
            <div style={panelTitle}>{en ? `Test: ${names[a]} (blue) and ${names[b]} (orange), 120 images each` : `Test: ${names[a]} (azul) y ${names[b]} (naranja), 120 imágenes de cada una`}</div>
            <svg viewBox={`0 0 ${sw} ${sh}`} width={sw} height={sh} role="img" aria-label={en ? "Linear probe score for two classes" : "Puntuación de la sonda lineal para dos clases"} style={{ display: 'block', maxWidth: '100%' }}>
              <rect x={ml} y={6} width={sx(0) - ml} height={sh - mb - 6} fill={`color-mix(in oklab, ${colA} 7%, transparent)`} />
              <rect x={sx(0)} y={6} width={sw - 6 - sx(0)} height={sh - mb - 6} fill={`color-mix(in oklab, ${colB} 7%, transparent)`} />
              <rect x={ml} y={6} width={sw - 6 - ml} height={sh - mb - 6} fill="none" stroke="var(--viz-grid)" />
              <line x1={sx(0)} x2={sx(0)} y1={6} y2={sh - mb} stroke="var(--ink-1)" strokeWidth={1.6} />
              {pts.x.map((vx, i) => {
                const cls = i < nA ? 0 : 1;
                const wrong = (vx > 0) !== (cls === 1);
                return (
                  <g key={i}>
                    <circle cx={sx(vx)} cy={sy(pts.y[i])} r={narrow ? 2.6 : 3} fill={cls === 0 ? colA : colB} opacity={0.8} />
                    {wrong && <circle cx={sx(vx)} cy={sy(pts.y[i])} r={narrow ? 5 : 5.5} fill="none" stroke="var(--viz-8)" strokeWidth={1.4} />}
                  </g>
                );
              })}
              {[-3, -2, -1, 0, 1, 2, 3].map((t) => (
                <text key={t} x={sx(t)} y={sh - mb + 14} textAnchor="middle" style={TXT}>
                  {t}
                </text>
              ))}
              <SvgText x={sw - 8} y={sh - mb - 6} anchor="end" size={10.5} weight={500} color="var(--ink-3)">
                {en ? "probe score (standard deviations)" : "puntuación de la sonda (desv. típicas)"}
              </SvgText>
              <SvgText x={sx(0) - 6} y={20} anchor="end" size={10.5} color={colA}>
                {`${en ? 'probe says' : 'sonda dice'} ${names[a]}`}
              </SvgText>
              <SvgText x={sx(0) + 6} y={20} size={10.5} color={colB}>
                {`${en ? 'probe says' : 'sonda dice'} ${names[b]}`}
              </SvgText>
            </svg>
          </div>
          <div style={{ minWidth: 0 }}>
            <div style={panelTitle}>{en ? '10-class accuracy by epoch' : 'Exactitud de 10 clases según la época'}</div>
            <svg viewBox={`0 0 ${cw} ${ch}`} width={cw} height={ch} role="img" aria-label={en ? "10-class probe accuracy versus pretraining epoch" : "Exactitud de la sonda de 10 clases frente a la época de preentrenamiento"} style={{ display: 'block', maxWidth: '100%' }}>
              {[0.8, 0.82, 0.84, 0.86, 0.88, 0.9].map((v) => (
                <g key={v}>
                  <line x1={cm.l} x2={cw - cm.r} y1={ya(v)} y2={ya(v)} stroke="var(--viz-grid)" />
                  <text x={cm.l - 4} y={ya(v) + 4} textAnchor="end" style={TXT}>
                    {num(v, 2)}
                  </text>
                </g>
              ))}
              {[0, 1, 4, 8, 12, 20].map((e) => (
                <text key={e} x={xe(e)} y={ch - cm.b + 14} textAnchor="middle" style={TXT}>
                  {e}
                </text>
              ))}
              <line x1={cm.l} x2={cw - cm.r} y1={ya(FIXED_REPS['píxeles (784)'].probe)} y2={ya(FIXED_REPS['píxeles (784)'].probe)} stroke="var(--ink-2)" strokeDasharray="5 4" strokeWidth={1.6} />
              <line x1={cm.l} x2={cw - cm.r} y1={ya(FIXED_REPS['píxeles (784)'].knn)} y2={ya(FIXED_REPS['píxeles (784)'].knn)} stroke="var(--ink-3)" strokeDasharray="1 3" strokeWidth={1.8} />
              <SvgText x={cw - cm.r - 2} y={ya(FIXED_REPS['píxeles (784)'].probe) + 13} anchor="end" size={10} weight={500} color="var(--ink-2)">
                {en ? "pixels: probe" : "píxeles: sonda"}
              </SvgText>
              <SvgText x={cw - cm.r - 2} y={ya(FIXED_REPS['píxeles (784)'].knn) - 5} anchor="end" size={10} weight={500} color="var(--ink-3)">
                {en ? "pixels: k-NN" : "píxeles: k-NN"}
              </SvgText>
              <path d={path(knnLine)} fill="none" stroke="var(--viz-3)" strokeWidth={2} />
              <path d={path(rotLine)} fill="none" stroke="var(--viz-8)" strokeWidth={2.2} />
              {rep === 'enc' && <circle cx={xe(ep)} cy={ya(EPOCH_CURVE[String(ep)].rot[0])} r={5.5} fill="var(--viz-8)" stroke="var(--viz-surface)" strokeWidth={2} />}
              {rep === 'enc' && <circle cx={xe(ep)} cy={ya(EPOCH_CURVE[String(ep)].rot[1])} r={5.5} fill="var(--viz-3)" stroke="var(--viz-surface)" strokeWidth={2} />}
              {rep === 'enc' && <line x1={xe(ep)} x2={xe(ep)} y1={cm.t} y2={ch - cm.b} stroke="var(--ink-3)" strokeDasharray="3 3" />}
              <SvgText x={cw - cm.r} y={ch - cm.b - 6} anchor="end" size={10.5} weight={500} color="var(--ink-3)">
                {en ? "epoch (square-root axis)" : "época (eje con raíz cuadrada)"}
              </SvgText>
            </svg>
          </div>
        </div>
        <Legend
          items={[
            { label: (en ? "encoder: probe" : 'codificador: sonda'), color: 'var(--viz-8)', kind: 'line' },
            { label: (en ? "encoder: k-NN" : 'codificador: k-NN'), color: 'var(--viz-3)', kind: 'line' },
            { label: (en ? "pixels: probe" : 'píxeles: sonda'), color: 'var(--ink-2)', kind: 'dash' },
            { label: (en ? "pixels: k-NN" : 'píxeles: k-NN'), color: 'var(--ink-3)', kind: 'dash' },
          ]}
        />
      </div>
    </Widget>
  );
}
