import { useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Toggle, Button, Readout, Callout, RichText, Legend, Player, useStepper } from '@/widgets/kit';
import { useNarrow, useWidth, makeRng, permutation, kfoldSplits, stratifiedSplits, groupSplits, timeSplits, SvgText, num, r2, panelTitle, type Split } from './lib';

/*
  Interactivo 1 de m11-l08: cómo se reparten los pliegues.
  Pregunta: ¿qué ve el modelo en cada iteración según la estrategia de partición?
  32 muestras ordenadas en el tiempo, de 8 pacientes (A a H) con varias muestras cada uno; la etiqueta es del paciente
  (3 de los 8 están enfermos). Cada fila es una iteración: azul entrena, naranja valida, vacío no se usa. En la iteración
  activa se marcan las fugas: muestras de entrenamiento del mismo paciente que alguna de validación y muestras de
  entrenamiento posteriores al comienzo de la validación. El k-fold aleatorio tiene las dos; el estratificado iguala las
  proporciones de clase pero no evita ninguna; por grupos elimina la primera; las temporales, la segunda.
*/

type Strategy = 'kfold' | 'strat' | 'group' | 'expand' | 'slide';
const LABELS: Record<Strategy, string> = { kfold: 'k-fold', strat: 'Estratificado', group: 'Por grupos', expand: 'Temporal', slide: 'Deslizante' };

const SIZES = [6, 5, 5, 4, 4, 3, 3, 2]; // muestras por paciente
const SICK = new Set([1, 4, 6]); // pacientes enfermos: B, E y G (5 + 4 + 3 = 12 de 32)
const LETTERS = 'ABCDEFGH';

/** Asigna a cada instante de tiempo un paciente: visitas intercaladas de forma reproducible. */
function makeData() {
  const g = makeRng(11);
  const slots: number[] = [];
  SIZES.forEach((s, p) => {
    for (let i = 0; i < s; i++) slots.push(p);
  });
  const perm = permutation(g, slots.length);
  const groups = perm.map((j) => slots[j]);
  const y = groups.map((p) => (SICK.has(p) ? 1 : 0));
  return { groups, y, n: groups.length };
}
const DATA = makeData();

export default function KFoldSplitter({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const labels: Record<Strategy, string> = en ? { kfold: 'k-fold', strat: 'Stratified', group: 'By group', expand: 'Temporal', slide: 'Sliding' } : LABELS;
  const narrow = useNarrow();
  const [strategy, setStrategy] = useState<Strategy>('kfold');
  const [k, setK] = useState(4);
  const [gap, setGap] = useState(0);
  const [seed, setSeed] = useState(1);
  const [byPatient, setByPatient] = useState(false);
  const stepper = useStepper(k, { interval: 1100 });
  const it = Math.min(stepper.step, k - 1);
  const [ref, w] = useWidth<HTMLDivElement>(640, 280);
  const { groups, y, n } = DATA;

  const splits: Split[] = useMemo(() => {
    const g = makeRng(1000 + seed);
    if (strategy === 'kfold') return kfoldSplits(n, k, g);
    if (strategy === 'strat') return stratifiedSplits(y, k, g);
    if (strategy === 'group') return groupSplits(groups, k);
    const block = Math.floor(n / (k + 1));
    return timeSplits(n, k, gap, strategy === 'slide' ? 2 * block : undefined);
  }, [strategy, k, gap, seed, n, y, groups]);

  // orden de las columnas: por tiempo o agrupadas por paciente (dentro de cada paciente, por tiempo)
  const order = useMemo(() => {
    const idx = Array.from({ length: n }, (_, i) => i);
    return byPatient ? idx.sort((a, b) => groups[a] - groups[b] || a - b) : idx;
  }, [byPatient, n, groups]);
  const colOf = useMemo(() => {
    const c = new Array(n);
    order.forEach((i, j) => (c[i] = j));
    return c as number[];
  }, [order, n]);

  // métricas de la iteración activa y de todas
  const stats = splits.map((s) => {
    const valGroups = new Set(s.val.map((i) => groups[i]));
    const groupLeak = s.train.filter((i) => valGroups.has(groups[i]));
    const firstVal = Math.min(...s.val);
    const future = s.train.filter((i) => i > firstVal);
    const pos = s.val.filter((i) => y[i] === 1).length;
    return { groupLeak, future, pos, frac: s.val.length ? pos / s.val.length : 0, valGroups };
  });
  const cur = splits[it];
  const st = stats[it];
  const globalFrac = y.filter((v) => v === 1).length / n;
  const fracs = stats.map((s) => s.frac);
  const used = new Set(splits.flatMap((s) => s.val)).size;
  const sizeMin = Math.min(...splits.map((s) => s.val.length));
  const sizeMax = Math.max(...splits.map((s) => s.val.length));

  // geometría
  const labelW = narrow ? 44 : 64;
  const cell = Math.max(6, Math.min(18, (w - labelW - 4) / n));
  const gridW = cell * n;
  const x0 = labelW;
  const rowH = Math.max(12, Math.min(22, cell * 1.15));
  const top = 4;
  const yClass = top + 8;
  const yGroup = yClass + rowH;
  const yRows = yGroup + rowH + 6;
  const yLeakG = yRows + k * rowH + 8;
  const yLeakF = yLeakG + rowH;
  const H = yLeakF + rowH + 18;
  const cx = (i: number) => x0 + colOf[i] * cell;

  const valSet = new Set(cur.val);
  const trainSet = new Set(cur.train);
  const leakG = new Set(st.groupLeak);
  const leakF = new Set(st.future);

  const status = (() => {
    if (strategy === 'kfold')
      return { tone: 'warn' as const, text: en ? `Each fold mixes patients and times: in this iteration, ${st.groupLeak.length} training samples belong to patients also in validation and ${st.future.length} come after validation starts. The fraction of sick patients in validation ranges from ${num(100 * Math.min(...fracs), 0)}% to ${num(100 * Math.max(...fracs), 0)}%.` : `Cada pliegue mezcla pacientes y tiempos: en esta iteración, ${st.groupLeak.length} muestras de entrenamiento son de pacientes que también están en validación y ${st.future.length} son posteriores al comienzo de la validación. Además, la proporción de enfermos en validación oscila entre ${num(100 * Math.min(...fracs), 0)} % y ${num(100 * Math.max(...fracs), 0)} %.` };
    if (strategy === 'strat')
      return { tone: 'warn' as const, text: en ? `The sick-patient fraction is now stable (from ${num(100 * Math.min(...fracs), 0)}% to ${num(100 * Math.max(...fracs), 0)}%, compared with ${num(100 * globalFrac, 0)}% overall), but patients still appear on both sides: ${st.groupLeak.length} training samples share a patient with validation.` : `La proporción de enfermos ya no baila (de ${num(100 * Math.min(...fracs), 0)} % a ${num(100 * Math.max(...fracs), 0)} %, frente a ${num(100 * globalFrac, 0)} % en total), pero los pacientes siguen repartidos a ambos lados: ${st.groupLeak.length} muestras de entrenamiento comparten paciente con la validación.` };
    if (strategy === 'group')
      return {
        tone: 'good' as const,
        text: en ? `No patient appears in both training and validation. The trade-off: ${sizeMin === sizeMax ? `although the ${k} folds here have the same size (${sizeMin}), ` : `folds contain ${sizeMin} to ${sizeMax} samples and `}the sick-patient fraction ranges from ${num(100 * Math.min(...fracs), 0)}% to ${num(100 * Math.max(...fracs), 0)}%, because the label belongs to the patient and cannot be split.` : `Ningún paciente aparece a la vez en entrenamiento y validación. El precio: ${sizeMin === sizeMax ? `aunque aquí los ${k} pliegues miden lo mismo (${sizeMin}), ` : `los pliegues miden de ${sizeMin} a ${sizeMax} muestras y `}la proporción de enfermos va de ${num(100 * Math.min(...fracs), 0)} % a ${num(100 * Math.max(...fracs), 0)} %, porque la etiqueta es del paciente y no se puede partir.`,
      };
    return {
      tone: 'good' as const,
      text: en ? `Training always uses the past and validation uses the next block. ${strategy === 'slide' ? 'The sliding window forgets the oldest data: useful if the process changes over time.' : 'The window grows with each iteration.'} The first ${n - used} samples are never validated${gap ? ` and the gap of ${gap} leaves samples next to validation unused` : ''}. Note: patients still appear on both sides of the split.` : `Siempre se entrena con el pasado y se valida con el bloque siguiente. ${strategy === 'slide' ? 'La ventana deslizante olvida lo más antiguo: útil si el proceso cambia con el tiempo.' : 'La ventana crece en cada iteración.'} Las ${n - used} primeras muestras nunca se validan${gap ? ` y el hueco de ${gap} deja sin usar las muestras pegadas a la validación` : ''}. Ojo: los pacientes siguen repartidos a ambos lados del corte.`,
    };
  })();

  const reset = () => {
    setStrategy('kfold');
    setK(4);
    setGap(0);
    setSeed(1);
    setByPatient(false);
    stepper.setPlaying(false);
    stepper.setStep(0);
  };

  const temporal = strategy === 'expand' || strategy === 'slide';

  return (
    <Widget
      layout="bottom"
      onReset={reset}
      hint={en ? "Change the strategy and play the iterations. Red rings mark patient leakage; magenta diamonds mark training on future data. Sort by patient to see the groups." : "Cambia de estrategia y reproduce las iteraciones. Los anillos rojos señalan fugas por paciente; los rombos magenta, entrenamiento con datos del futuro. Ordena por paciente para ver los grupos."}
      controls={
        <>
          <Segmented label={en ? "Strategy" : "Estrategia"} value={strategy} onChange={(v) => { setStrategy(v); stepper.setStep(0); }} options={(Object.keys(LABELS) as Strategy[]).map((s) => ({ value: s, label: labels[s] }))} />
          <Slider label={en ? "Number of folds $k$" : "Número de pliegues $k$"} value={k} min={2} max={8} step={1} onChange={(v) => { setK(v); stepper.setStep(0); }} format={(v) => String(v)} />
          {temporal && <Slider label={en ? "Gap between training and validation" : "Hueco entre entrenamiento y validación (gap)"} value={gap} min={0} max={3} step={1} onChange={setGap} format={(v) => String(v)} />}
          <Player stepper={stepper} label={(s) => `${en ? 'iteration' : 'iteración'} ${s + 1} ${en ? 'of' : 'de'} ${k}`} />
          <Toggle label={en ? "Sort columns by patient" : "Ordenar las columnas por paciente"} checked={byPatient} onChange={setByPatient} />
          {(strategy === 'kfold' || strategy === 'strat') && <Button onClick={() => setSeed((s) => s + 1)}>{en ? 'Reshuffle' : 'Otro barajado'}</Button>}
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Training / validation" : "Entrenamiento / validación"} value={`${cur.train.length} / ${cur.val.length}`} />
          <Readout label={en ? "Sick patients in validation (37.5% overall)" : "Enfermos en validación (global 37.5 %)"} value={`${st.pos} ${en ? 'of' : 'de'} ${cur.val.length} (${num(100 * st.frac, 0)} %)`} emphasis />
          <Readout label={en ? "Training samples from validation patients" : "Entrenamiento del mismo paciente que validación"} value={String(st.groupLeak.length)} color="var(--viz-8)" emphasis={st.groupLeak.length > 0} />
          <Readout label={en ? "Training samples after validation begins" : "Entrenamiento posterior al inicio de la validación"} value={String(st.future.length)} color="var(--viz-5)" emphasis={st.future.length > 0} />
          <Callout tone={status.tone}>
            <RichText text={status.text} />
          </Callout>
        </>
      }
    >
      <div style={panelTitle}>{byPatient ? (en ? 'Samples grouped by patient (chronological within each group)' : 'Muestras agrupadas por paciente (dentro de cada uno, en orden temporal)') : (en ? 'Samples in chronological order (left to right)' : 'Muestras en orden temporal (de izquierda a derecha)')}</div>
      <div ref={ref} style={{ minWidth: 0 }}>
        <svg viewBox={`0 0 ${w} ${H}`} width={w} height={H} role="img" aria-label={en ? "Matrix of samples by iteration showing training and validation" : "Matriz de iteraciones por muestras con entrenamiento y validación"} style={{ display: 'block', maxWidth: '100%' }}>
          <SvgText x={x0 - 6} y={yClass + rowH / 2 + 3} anchor="end" size={10.5}>
            {en ? 'class' : 'clase'}
          </SvgText>
          <SvgText x={x0 - 6} y={yGroup + rowH / 2 + 3} anchor="end" size={10.5}>
            {en ? 'patient' : 'paciente'}
          </SvgText>
          {Array.from({ length: n }, (_, i) => {
            const x = cx(i) + cell / 2;
            return (
              <g key={`h${i}`}>
                <circle cx={r2(x)} cy={r2(yClass + rowH / 2)} r={r2(Math.max(2.2, cell * 0.3))} fill={y[i] ? 'var(--ink)' : 'none'} stroke="var(--ink-2)" strokeWidth={1.2} />
                <text x={r2(x)} y={r2(yGroup + rowH / 2 + 3.5)} textAnchor="middle" style={{ fontFamily: 'var(--font-sans)', fontSize: Math.min(11, cell * 0.85), fontWeight: valSet.has(i) ? 700 : 400, fill: valSet.has(i) ? 'var(--viz-2)' : 'var(--ink-2)' }}>
                  {LETTERS[groups[i]]}
                </text>
              </g>
            );
          })}
          {splits.map((s, f) => {
            const yy = yRows + f * rowH;
            const active = f === it;
            const v = new Set(s.val);
            const t = new Set(s.train);
            return (
              <g key={`r${f}`} opacity={active ? 1 : 0.42}>
                <SvgText x={x0 - 6} y={yy + rowH / 2 + 3} anchor="end" size={10.5} weight={active ? 700 : 500}>
                  {narrow ? `${f + 1}` : `iter. ${f + 1}`}
                </SvgText>
                {Array.from({ length: n }, (_, i) => (
                  <rect
                    key={i}
                    x={r2(cx(i) + 0.75)}
                    y={r2(yy + 1)}
                    width={r2(cell - 1.5)}
                    height={r2(rowH - 2)}
                    rx={1.5}
                    fill={v.has(i) ? 'var(--viz-2)' : t.has(i) ? 'var(--viz-1)' : 'none'}
                    stroke={v.has(i) || t.has(i) ? 'none' : 'var(--viz-grid)'}
                    strokeWidth={1}
                  />
                ))}
                {active && <rect x={x0 - 1} y={r2(yy)} width={r2(gridW + 2)} height={rowH} fill="none" stroke="var(--ink)" strokeWidth={1.4} rx={2} />}
              </g>
            );
          })}
          {/* fugas de la iteración activa */}
          <SvgText x={x0 - 6} y={yLeakG + rowH / 2 + 3} anchor="end" size={10.5} color="var(--viz-8)">
            {narrow ? (en ? 'pat.' : 'pac.') : (en ? 'patient' : 'paciente')}
          </SvgText>
          <SvgText x={x0 - 6} y={yLeakF + rowH / 2 + 3} anchor="end" size={10.5} color="var(--viz-5)">
            {en ? 'future' : 'futuro'}
          </SvgText>
          {Array.from({ length: n }, (_, i) => {
            const x = cx(i) + cell / 2;
            const rr = Math.max(2.4, cell * 0.32);
            return (
              <g key={`l${i}`}>
                {leakG.has(i) && trainSet.has(i) && <circle cx={r2(x)} cy={r2(yLeakG + rowH / 2)} r={r2(rr)} fill="none" stroke="var(--viz-8)" strokeWidth={2} />}
                {leakF.has(i) && trainSet.has(i) && (
                  <path d={`M${r2(x)},${r2(yLeakF + rowH / 2 - rr)} L${r2(x + rr)},${r2(yLeakF + rowH / 2)} L${r2(x)},${r2(yLeakF + rowH / 2 + rr)} L${r2(x - rr)},${r2(yLeakF + rowH / 2)} Z`} fill="var(--viz-5)" />
                )}
              </g>
            );
          })}
          <line x1={x0} x2={x0 + gridW} y1={r2(yLeakF + rowH + 6)} y2={r2(yLeakF + rowH + 6)} stroke="var(--viz-axis)" strokeWidth={1} />
          <SvgText x={x0 + gridW} y={yLeakF + rowH + 16} anchor="end" size={10.5} weight={500}>
            {byPatient ? (en ? 'patient A → H' : 'paciente A → H') : (en ? 'time →' : 'tiempo →')}
          </SvgText>
        </svg>
      </div>
      <Legend
        items={[
          { label: en ? "training" : "entrenamiento", color: 'var(--viz-1)', kind: 'area' },
          { label: en ? "validation" : "validación", color: 'var(--viz-2)', kind: 'area' },
          { label: en ? "sick (●) or healthy (○)" : "enfermo (●) o sano (○)", color: 'var(--ink)', kind: 'dot' },
          { label: en ? "patient leakage" : "fuga por paciente", color: 'var(--viz-8)', kind: 'dot' },
          { label: en ? "trains on future data" : "entrena con el futuro", color: 'var(--viz-5)', kind: 'dot' },
        ]}
      />
    </Widget>
  );
}
