import type { Locale } from '@/lib/i18n';
import { useWidgetLocale } from '@/widgets/kit/locale';
import { useMemo, useState } from 'react';
import { Widget, Plot, usePlot, Segmented, Slider, Toggle, Button, Readout, Callout, Legend, RichText, r2, num, VIZ, ROLE } from '@/widgets/kit';
import { gmmData, gmmFit, alignRuns, bestAssignment, errorToTruth, TRUE_MEANS, type Align, type P2 } from './lib';

/*
  Interactivo 4 de m14-l09: las etiquetas se intercambian.
  Pregunta: ¿por qué la media de los parámetros de varias ejecuciones de EM es absurda y cómo se corrige?
  Modelo explícito: 240 puntos de una mezcla de tres gaussianas isótropas (desviación 0.55) con medias verdaderas
  (-1, -0.6), (1, -0.6), (0, 1.1) multiplicadas por la separación elegida. Cada ejecución es EM con 80 iteraciones
  desde tres puntos al azar como medias (semillas fijas; "Nueva muestra" cambia la muestra y las semillas). La
  alineación húngara es la asignación óptima de componentes entre cada ejecución y la de mejor log-verosimilitud
  (aquí, por fuerza bruta sobre las 3! = 6 permutaciones, que da el mismo resultado). Todo se calcula en lib.ts.
*/

const COL = [VIZ(1), VIZ(2), VIZ(3)];
const MAXR = 12;

function Layer({ X, runs, avg, sep }: { X: P2[]; runs: P2[][]; avg: P2[]; sep: number }) {
  const { sx, sy } = usePlot();
  return (
    <g>
      {X.map((p, i) => (
        <circle key={i} cx={sx(p[0])} cy={sy(p[1])} r={2.4} fill="var(--ink-3)" opacity={0.3} />
      ))}
      {TRUE_MEANS.map((m, k) => (
        <circle key={`t${k}`} cx={sx(m[0] * sep)} cy={sy(m[1] * sep)} r={11} fill="none" stroke="var(--ink-2)" strokeWidth={1.6} strokeDasharray="3 3" />
      ))}
      {runs.map((mu, r) =>
        mu.map((m, k) => <circle key={`${r}-${k}`} cx={sx(m[0])} cy={sy(m[1])} r={4.4} fill={COL[k]} opacity={0.85} stroke="var(--viz-surface)" strokeWidth={0.8} />),
      )}
      {avg.map((m, k) => {
        const x = sx(m[0]);
        const y = sy(m[1]);
        return (
          <g key={`a${k}`}>
            <polygon points={`${r2(x)},${r2(y - 9)} ${r2(x + 9)},${r2(y)} ${r2(x)},${r2(y + 9)} ${r2(x - 9)},${r2(y)}`} fill={COL[k]} stroke="var(--ink)" strokeWidth={2} />
            <text x={r2(x)} y={r2(y + 3.5)} textAnchor="middle" fontSize={9.5} style={{ fill: 'var(--ink-inverse)', fontFamily: 'var(--font-sans)', fontWeight: 700 }}>{k + 1}</text>
          </g>
        );
      })}
    </g>
  );
}

export default function LabelSwitching({ locale: localeOverride }: { locale?: Locale } = {}) {
  const en = useWidgetLocale(localeOverride) === 'en';
  const [R, setR] = useState(8);
  const [sep, setSep] = useState(1);
  const [dseed, setDseed] = useState(3);
  const [mode, setMode] = useState<Align>('none');
  const [onlyBest, setOnlyBest] = useState(false);

  const { X, fitsAll } = useMemo(() => {
    const X = gmmData(240, sep, dseed);
    const fitsAll = Array.from({ length: MAXR }, (_, r) => gmmFit(X, 3, 100 + r + 31 * dseed));
    return { X, fitsAll };
  }, [sep, dseed]);

  let fits = fitsAll.slice(0, R);
  const best = Math.max(...fits.map((f) => f.ll));
  const nGood = fits.filter((f) => f.ll >= best - 1e-3).length;
  if (onlyBest) fits = fits.filter((f) => f.ll >= best - 1e-3);

  const meanOf = (runs: P2[][]): P2[] => [0, 1, 2].map((k) => [runs.reduce((s, r) => s + r[k][0], 0) / runs.length, runs.reduce((s, r) => s + r[k][1], 0) / runs.length] as P2);
  const aligned = alignRuns(fits, mode);
  const avg = meanOf(aligned);
  const errNaive = errorToTruth(meanOf(fits.map((f) => f.mu)), sep);
  const errNow = errorToTruth(avg, sep);

  const ref = fits.reduce((b, f) => (f.ll > b.ll ? f : b), fits[0]);
  const perms = fits.map((f) => bestAssignment(f.mu, ref.mu));
  const nPerm = new Set(perms.map((p) => p.join(''))).size;

  return (
    <Widget locale={localeOverride} layout="bottom"
      onReset={() => {
        setR(8);
        setSep(1);
        setDseed(3);
        setMode('none');
        setOnlyBest(false);
      }}
      hint={en ? "Each colored point is a component mean in one run; its color is index $k$. Without alignment, a cluster may receive several colors and the average (diamonds) may fall between clusters. Switch to “Hungarian”." : "Cada punto de color es la media de una componente en una ejecución; su color es su índice $k$. Sin alinear, un cúmulo puede recibir varios colores y el promedio (rombos) puede caer entre cúmulos. Cambia a «Húngaro»."}
      controls={
        <>
          <Segmented label={en ? "How labels are aligned before averaging" : "Cómo se alinean las etiquetas antes de promediar"} value={mode} onChange={setMode} options={[{ value: 'none', label: (en ? "Unaligned" : "Sin alinear") }, { value: 'sort', label: (en ? "Sort by $x$" : "Ordenar por $x$") }, { value: 'hungarian', label: (en ? "Hungarian" : "Húngaro") }]} />
          <Slider label={en ? "EM runs" : "Ejecuciones de EM"} value={R} min={2} max={MAXR} step={1} onChange={setR} />
          <Slider label={en ? "Cluster separation" : "Separación de los cúmulos"} value={sep} min={0.5} max={2} step={0.05} onChange={setSep} color={ROLE.u} />
          <Toggle label={en ? "Only the runs with the best log likelihood" : "Solo las ejecuciones de mejor log-verosimilitud"} checked={onlyBest} onChange={setOnlyBest} />
          <Button onClick={() => setDseed(dseed + 1)}>{en?'New sample':'Nueva muestra'}</Button>
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Mean error of the 3 averaged means (current mode)" : "Error medio de las 3 medias promediadas (modo actual)"} value={num(errNow, 3)} emphasis color={ROLE.w} />
          <Readout label={en ? "Error if averaged without alignment" : "Error si se promedia sin alinear"} value={num(errNaive, 3)} />
          <Readout label={en ? "Distinct labelings across runs" : "Etiquetados distintos entre las ejecuciones"} value={`${nPerm} ${en?'of':'de'} ${perms.length}`} />
          <Readout label={en ? "Runs close to the best observed" : "Ejecuciones cercanas a la mejor observada"} value={`${nGood} ${en?'of':'de'} ${Math.min(R, MAXR)}`} />
          <Readout label={en ? "Mean log-likelihood range" : "Rango de log-verosimilitud media"} value={`${num(Math.min(...fits.map((f) => f.ll)), 3)} ${en?'to':'a'} ${num(best, 3)}`} />
          {mode === 'none' && nPerm > 1 && (
            <Callout tone="warn">
              <RichText text={en ? "Likelihood does not change when labels are permuted. Averaging by index can mix different clusters, although some runs also differ by local optima." : "La verosimilitud no cambia al permutar etiquetas. Promediar por índice puede mezclar cúmulos distintos, aunque algunas ejecuciones también difieran por óptimos locales."} />
            </Callout>
          )}
          {mode === 'hungarian' && nGood < Math.min(R, MAXR) && !onlyBest && (
            <Callout tone="warn">
              <RichText text={en ? "Alignment fixes permutations, not local optima: worse runs still contaminate the average." : "Alinear arregla las permutaciones, no los óptimos locales: las ejecuciones peores siguen contaminando el promedio."} />
            </Callout>
          )}
        </>
      }
    >
      <Plot x={[-3.4, 3.4]} y={[-2.6, 3.1]} height={330} grid="major" margin={{ left: 8, right: 8, top: 8, bottom: 8 }} ticks={false} ariaLabel={en ? "Means of each EM run" : "Medias de cada ejecución de EM"}>
        <Layer X={X} runs={aligned} avg={avg} sep={sep} />
      </Plot>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, marginTop: 6 }} aria-label={en ? "Labeling of each run relative to the best" : "Etiquetado de cada ejecución respecto a la mejor"}>
        {fits.map((f, r) => (
          <span key={r} style={{ fontSize: 11, padding: '1px 6px', borderRadius: 4, border: '1px solid var(--line)', background: 'var(--surface-2)', color: 'var(--ink-2)', fontVariantNumeric: 'tabular-nums' }} title={en?'permutation relative to best run · mean log likelihood':'permutación respecto a la mejor ejecución · log-verosimilitud media'}>
            {`${r + 1}: ${perms[r].map((p) => p + 1).join('')} · ${num(f.ll, 2)}`}
          </span>
        ))}
      </div>
      <Legend
        items={[
          { label: (en ? "component $k$ mean in one run" : "media de la componente $k$ en una ejecución"), color: VIZ(1), kind: 'dot' },
          { label: (en ? "average by index $k$" : "promedio por índice $k$"), color: 'var(--ink)', kind: 'dot' },
          { label: (en ? "truth" : "verdad"), color: 'var(--ink-2)', kind: 'dash' },
        ]}
      />
    </Widget>
  );
}
