import { useState } from 'react';
import { Widget, Segmented, Toggle, Readout, Callout, RichText, Legend, ControlGroup } from '@/widgets/kit';
import { useWidth, useNarrow, num, pct, r2, SvgText, TXT, panelTitle } from './lib';
import MDI from './mdi.json';

/*
  Interactivo 3 de m11-l15: el sesgo de la importancia por impureza.
  Pregunta: ¿se puede leer la importancia MDI como «cuánto usa el modelo esta variable para predecir»?
  Datos: salida real de RandomForestClassifier (scikit-learn 1.9, 100 árboles) en el experimento que describe la
  lección, al estilo de Strobl et al. (2007): X₀ binaria con P(Y = 1 | X₀ = 0) = 0.3 y P(Y = 1 | X₀ = 1) = 0.7
  (exactitud de Bayes 0.7) y variables de ruido independientes con 2, 10, 100 y 1000 niveles equiprobables
  (códigos enteros, como los trata scikit-learn); 500 filas de entrenamiento y 500 de test; 8 semillas.
  Para las 16 combinaciones de variables de ruido y min_samples_leaf ∈ {1, 5, 20} se guardan la media y la
  desviación típica (entre semillas) de feature_importances_ (MDI) y de permutation_importance (5 repeticiones)
  sobre test y sobre entrenamiento, y las exactitudes. El código que genera mdi.json está en la lección
  (bloque «Los datos del experimento de importancias») y una celda recalcula la configuración inicial.
*/

interface Stat {
  mean: number[];
  sd: number[];
}
interface Run {
  leaf: number;
  mask: string;
  cols: number[];
  mdi: Stat;
  permTest: Stat;
  permTrain: Stat;
  accTest: number;
  accTrain: number;
}
const DATA = MDI as unknown as { card: number[]; seeds: number; n: number; runs: Run[] };
const NAMES = ['$X_0$ informativa (2 niveles)', ...DATA.card.map((k) => `ruido, ${k} niveles`)];
const SHORT = ['X₀ (señal)', ...DATA.card.map((k) => `ruido ${k}`)];

type PermSet = 'test' | 'train';

export default function MdiBias({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [ref, w] = useWidth<HTMLDivElement>(640, 260);
  const [on, setOn] = useState([true, true, true, true]);
  const [leaf, setLeaf] = useState('1');
  const [permSet, setPermSet] = useState<PermSet>('test');

  const mask = on.map((b) => (b ? '1' : '0')).join('');
  const run = DATA.runs.find((r) => r.leaf === Number(leaf) && r.mask === mask)!;
  const perm = permSet === 'test' ? run.permTest : run.permTrain;
  // valor por variable (0..4); null si no está en el modelo
  const val = (s: Stat, v: number): [number, number] | null => {
    const k = run.cols.indexOf(v);
    return k < 0 ? null : [s.mean[k], s.sd[k]];
  };

  const W = Math.max(260, w);
  const panelW = narrow ? W : (W - 16) / 2;
  const rowH = 30;
  const top = 6;
  const labW = narrow ? 82 : 92;
  const H = top + 5 * rowH + 26;

  const rankOf = (s: Stat) => {
    const vals = run.cols.map((c, k) => ({ c, v: s.mean[k] }));
    vals.sort((a, b) => b.v - a.v);
    return vals.findIndex((q) => q.c === 0) + 1;
  };
  const rMdi = rankOf(run.mdi);
  const rPerm = rankOf(perm);

  const Bars = ({ s, title, color, maxV, minV }: { s: Stat; title: string; color: string; maxV: number; minV: number }) => {
    const x0 = labW;
    const x1 = panelW - 10;
    const sx = (v: number) => r2(x0 + ((v - minV) / (maxV - minV)) * (x1 - x0));
    const zero = sx(0);
    const ticks = [minV < 0 ? minV : null, 0, maxV / 2, maxV].filter((v): v is number => v !== null);
    return (
      <div style={{ minWidth: 0 }}>
        <div style={panelTitle}>
          <RichText text={title} />
        </div>
        <svg viewBox={`0 0 ${r2(panelW)} ${H}`} width={r2(panelW)} height={H} role="img" aria-label={title} style={{ display: 'block', maxWidth: '100%' }}>
          {ticks.map((t) => (
            <g key={t}>
              <line x1={sx(t)} x2={sx(t)} y1={top} y2={top + 5 * rowH} stroke={t === 0 ? 'var(--viz-axis)' : 'var(--viz-grid)'} strokeWidth={t === 0 ? 1.4 : 1} />
              <text x={sx(t)} y={top + 5 * rowH + 14} textAnchor="middle" style={TXT}>
                {t === 0 ? '0' : num(t, 2)}
              </text>
            </g>
          ))}
          {[0, 1, 2, 3, 4].map((v) => {
            const y = top + v * rowH;
            const q = val(s, v);
            return (
              <g key={v}>
                <text x={labW - 6} y={y + rowH / 2 + 4} textAnchor="end" style={{ ...TXT, fill: q ? (v === 0 ? 'var(--viz-2)' : 'var(--viz-text)') : 'var(--ink-3)', fontWeight: v === 0 ? 650 : 400 }}>
                  {en ? (v === 0 ? 'X₀ (signal)' : `noise ${DATA.card[v - 1]}`) : SHORT[v]}
                </text>
                {q ? (
                  <>
                    <rect x={Math.min(zero, sx(q[0]))} y={y + 6} width={Math.max(1, Math.abs(sx(q[0]) - zero))} height={rowH - 12} fill={v === 0 ? 'var(--viz-2)' : color} opacity={v === 0 ? 0.95 : 0.8} rx={2} />
                    <line x1={sx(Math.max(minV, q[0] - q[1]))} x2={sx(Math.min(maxV, q[0] + q[1]))} y1={y + rowH / 2} y2={y + rowH / 2} stroke="var(--ink)" strokeWidth={1.3} />
                    <SvgText x={Math.max(sx(q[0]), sx(q[0] + q[1]), zero) + 5} y={y + rowH / 2 + 4} size={10} weight={500}>
                      {num(q[0], 3)}
                    </SvgText>
                  </>
                ) : (
                  <text x={zero + 6} y={y + rowH / 2 + 4} style={{ ...TXT, fill: 'var(--ink-3)', fontStyle: 'italic' }}>
                    {en ? 'not included' : 'no incluida'}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      </div>
    );
  };

  const reset = () => {
    setOn([true, true, true, true]);
    setLeaf('1');
    setPermSet('test');
  };

  const nNoise = on.filter(Boolean).length;
  const msg =
    nNoise === 0
      ? (en ? "Only the informative feature: both measures identify it. Add high-cardinality noise." : "Solo la variable informativa: las dos medidas la ven. Añade ruido de muchos niveles.")
      : rMdi > 1 && permSet === 'test' && rPerm === 1
        ? (en ? `MDI ranks the informative feature ${rMdi} of ${run.cols.length}, below pure-noise features. Test-set permutation ranks it first and leaves noise near 0.` : `MDI pone la variable informativa en el puesto ${rMdi} de ${run.cols.length}, por detrás de variables que son ruido puro. La permutación sobre test la pone primera y deja el ruido en torno a 0.`)
        : rMdi > 1 && permSet === 'train'
          ? (en ? "Training-set permutation inherits the problem: the forest memorized high-cardinality noise and shuffling it “loses” accuracy that does not generalize." : "La permutación sobre los datos de entrenamiento hereda el problema: el bosque memorizó el ruido de muchos niveles y al barajarlo «pierde» exactitud que no generaliza.")
          : rMdi === 1 && Number(leaf) > 1
            ? (en ? `With leaves of at least ${leaf} rows bias decreases, but noise features still receive an undeserved share of MDI (compare permutation).` : `Con hojas de al menos ${leaf} filas el sesgo se reduce, pero las variables de ruido siguen recibiendo una parte de MDI que no merecen (compárala con la permutación).`)
            : (en ? "Compare the two columns: test-set permutation measures what is lost when the feature is disrupted on new data." : "Compara las dos columnas: la permutación sobre test mide lo que se pierde al romper la variable en datos nuevos.");

  return (
    <Widget
      onReset={reset}
      hint={en ? "Add or remove noise features and change minimum leaf size. Switch permutation importance to training data." : "Añade o quita variables de ruido y cambia el tamaño mínimo de hoja. Pasa la permutación a los datos de entrenamiento."}
      controls={
        <>
          <ControlGroup title={en ? "Noise features in the model" : "Variables de ruido en el modelo"}>
            {DATA.card.map((k, i) => (
              <Toggle key={k} label={`${k} ${en ? 'levels' : 'niveles'}`} checked={on[i]} onChange={(v) => setOn(on.map((b, j) => (j === i ? v : b)))} />
            ))}
          </ControlGroup>
          <Segmented
            label="min_samples_leaf"
            value={leaf}
            onChange={setLeaf}
            options={[
              { value: '1', label: '1' },
              { value: '5', label: '5' },
              { value: '20', label: '20' },
            ]}
          />
          <Segmented
            label={en ? "Permutation evaluated on" : "Permutación calculada sobre"}
            value={permSet}
            onChange={setPermSet}
            options={[
              { value: 'test', label: 'test' },
              { value: 'train', label: en ? 'training' : 'entrenamiento' },
            ]}
          />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Rank of $X_0$ by MDI" : "Puesto de $X_0$ según MDI"} value={`${rMdi} ${en ? 'of' : 'de'} ${run.cols.length}`} color="var(--viz-1)" emphasis={rMdi > 1} />
          <Readout label={en ? `Rank of $X_0$ by permutation (${permSet === 'test' ? 'test' : 'training'})` : `Puesto de $X_0$ según permutación (${permSet === 'test' ? 'test' : 'entrenamiento'})`} value={`${rPerm} ${en ? 'of' : 'de'} ${run.cols.length}`} color="var(--viz-3)" />
          <Readout label={en ? "Test accuracy (Bayes: 0.7)" : "Exactitud en test (Bayes: 0.7)"} value={num(run.accTest, 3)} />
          <Readout label={en ? "Training accuracy" : "Exactitud en entrenamiento"} value={num(run.accTrain, 3)} />
          <Readout label={en ? "MDI attributed to noise" : "MDI que se lleva el ruido"} value={pct(1 - (val(run.mdi, 0)?.[0] ?? 0), 1)} />
          <Callout tone={rMdi > 1 ? 'warn' : 'info'}>
            <RichText text={msg} />
          </Callout>
        </>
      }
    >
      <div ref={ref} style={{ minWidth: 0 }}>
        <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1fr) minmax(0, 1fr)', gap: 16 }}>
          <Bars s={run.mdi} title={en ? "Impurity importance (MDI, sums to 1)" : "Importancia por impureza (MDI, suma 1)"} color="var(--viz-1)" minV={0} maxV={1} />
          <Bars
            s={perm}
            title={en ? `Permutation importance (accuracy drop, ${permSet === 'test' ? 'test' : 'training'})` : `Importancia por permutación (caída de exactitud, ${permSet === 'test' ? 'test' : 'entrenamiento'})`}
            color="var(--viz-3)"
            minV={-0.05}
            maxV={Math.max(0.2, Math.ceil(Math.max(...perm.mean.map((v, k) => v + perm.sd[k])) * 10) / 10)}
          />
        </div>
        <Legend
          items={[
            { label: en ? '$X_0$ informative (2 levels)' : NAMES[0], color: 'var(--viz-2)', kind: 'area' },
            { label: en ? "noise (MDI)" : "ruido (MDI)", color: 'var(--viz-1)', kind: 'area' },
            { label: en ? "noise (permutation)" : "ruido (permutación)", color: 'var(--viz-3)', kind: 'area' },
            { label: en ? `±1 standard deviation across ${DATA.seeds} seeds` : `±1 desviación típica entre ${DATA.seeds} semillas`, color: 'var(--ink)', kind: 'line' },
          ]}
        />
      </div>
    </Widget>
  );
}
