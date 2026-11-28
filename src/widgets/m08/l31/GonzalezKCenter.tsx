import { useMemo, useState, type ReactNode } from 'react';
import { Widget, Plot, Segmented, Slider, Toggle, Button, Readout, Legend, RichText, usePlot, VIZ } from '@/widgets/kit';
import { TSP_H, TSP_W, gonzalez, kcenterOptimal, kcenterPoints, px, type KCKind } from './lib';

/*
  Interactivo 4 de m08-l31: el algoritmo de Gonzalez para el k-centro.
  Los centros se añaden de uno en uno, siempre en el punto más lejano de los ya elegidos. El radio que queda es la distancia del
  punto más lejano. Los k centros y ese punto son k + 1 puntos separados al menos por el radio, así que el óptimo (que solo puede
  poner uno de ellos en cada bola) mide al menos la mitad. El óptimo con centros entre los puntos se calcula por enumeración.
*/

const COL = [VIZ(1), VIZ(2), VIZ(3), VIZ(5), VIZ(7), VIZ(4), VIZ(6), VIZ(8)];
const KMAX = 6;

function Layer({ children }: { children: (c: ReturnType<typeof usePlot>) => ReactNode }) {
  return <>{children(usePlot())}</>;
}

export default function GonzalezKCenter({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [kind, setKind] = useState<KCKind>('grupos');
  const [seed, setSeed] = useState(2);
  const [k, setK] = useState(3);
  const [start, setStart] = useState(0);
  const [showOpt, setShowOpt] = useState(false);
  const [showBound, setShowBound] = useState(true);

  const pts = useMemo(() => kcenterPoints(kind, seed), [kind, seed]);
  const run = useMemo(() => gonzalez(pts, k, start % pts.length), [pts, k, start]);
  const opt = useMemo(() => kcenterOptimal(pts, k), [pts, k]);
  const bound = useMemo(() => {
    const set = [...run.centers, run.next];
    let m = Infinity;
    for (let a = 0; a < set.length; a++)
      for (let b = a + 1; b < set.length; b++) m = Math.min(m, Math.hypot(pts[set[a]][0] - pts[set[b]][0], pts[set[a]][1] - pts[set[b]][1]));
    return { set, sep: m };
  }, [run, pts]);

  const reset = () => {
    setKind('grupos');
    setSeed(2);
    setK(3);
    setStart(0);
    setShowOpt(false);
    setShowBound(true);
  };

  const ratio = run.radius / opt.radius;
  const explain = en ? `With $k = ${k}$ the Gonzalez radius is $r = ${run.radius.toFixed(1)}$. The ${k} centers and farthest point (black ring) are separated by at least $${bound.sep.toFixed(1)} \\ge r$. An optimum has only $${k}$ balls, so one must contain two of those ${k + 1} points, whose distance is at most $2\\,\\mathrm{OPT}$: $\\mathrm{OPT} \\ge r/2 = ${(run.radius / 2).toFixed(1)}$. The optimum with centers among the data points is $${opt.radius.toFixed(1)}$: the ratio is $${ratio.toFixed(2)} \\le 2$.` : `Con $k = ${k}$ el radio de Gonzalez es $r = ${run.radius.toFixed(1)}$. Los ${k} centros y el punto más lejano (anillo negro) están separados al menos por $${bound.sep.toFixed(1)} \\ge r$. Un óptimo tiene solo $${k}$ bolas, así que alguna contiene dos de esos ${k + 1} puntos, que distan como mucho $2\\,\\mathrm{OPT}$: $\\mathrm{OPT} \\ge r/2 = ${(run.radius / 2).toFixed(1)}$. El óptimo con centros entre los puntos mide $${opt.radius.toFixed(1)}$: el cociente es $${ratio.toFixed(2)} \\le 2$.`;

  return (
    <Widget
      locale={locale}
      onReset={reset}
      hint={en ? "Increase k to see the farthest point added each time. Change the first center and data type: the ratio never exceeds 2." : "Sube k para ver cómo se añade siempre el punto más lejano. Cambia el primer centro y el tipo de datos: el cociente nunca pasa de 2."}
      controls={
        <>
          <Segmented<KCKind>
            label={en ? "Data" : "Datos"}
            value={kind}
            onChange={(v) => {
              setKind(v);
              setStart(0);
            }}
            options={[
              { value: 'grupos', label: en ? 'Three clusters' : 'Tres grupos' },
              { value: 'uniforme', label: en ? 'Uniform' : 'Uniforme' },
              { value: 'atipico', label: en ? 'With an outlier' : 'Con un atípico' },
            ]}
          />
          <Slider label={en ? "Centers $k$" : "Centros $k$"} value={k} min={1} max={KMAX} step={1} onChange={setK} format={(v) => String(v)} />
          <Button onClick={() => setStart((s) => s + 1)}>{en ? 'Another first center' : 'Otro primer centro'}</Button>
          <Button onClick={() => setSeed((s) => s + 1)}>{en ? 'Other points' : 'Otros puntos'}</Button>
          <Toggle label={en ? "Show bound (k + 1 points)" : "Mostrar la cota (k + 1 puntos)"} checked={showBound} onChange={setShowBound} color="var(--ink)" />
          <Toggle label={en ? "Show an optimum" : "Mostrar un óptimo"} checked={showOpt} onChange={setShowOpt} color="var(--ink-2)" />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Gonzalez radius $r$" : "Radio de Gonzalez $r$"} value={run.radius.toFixed(1)} emphasis color={VIZ(1)} />
          <Readout label={en ? "Lower bound $r/2 \\le \\mathrm{OPT}$" : "Cota inferior $r/2 \\le \\mathrm{OPT}$"} value={(run.radius / 2).toFixed(1)} />
          <Readout label={en ? "Optimum (centers at data points)" : "Óptimo (centros en los puntos)"} value={opt.radius.toFixed(1)} color="var(--ink-2)" />
          <Readout label={en ? "Ratio $r/\\mathrm{OPT}$" : "Cociente $r/\\mathrm{OPT}$"} value={ratio.toFixed(2)} color={ratio > 2 + 1e-9 ? VIZ(8) : undefined} />
        </>
      }
    >
      <div style={{ minWidth: 0 }}>
        <Plot x={[0, TSP_W]} y={[0, TSP_H]} grid={false} ticks={false} axes={false} ariaLabel={en ? "Plane points with Gonzalez centers and their radius-r balls" : "Puntos del plano con los centros de Gonzalez y sus bolas de radio r"}>
          <Layer>
            {({ sx, sy }) => {
              const rp = px(sx(run.radius) - sx(0));
              const out: ReactNode[] = [];
              run.centers.forEach((c, j) => {
                out.push(<circle key={`b${j}`} cx={px(sx(pts[c][0]))} cy={px(sy(pts[c][1]))} r={rp} fill={`color-mix(in srgb, ${COL[j % COL.length]} 12%, transparent)`} stroke={COL[j % COL.length]} strokeWidth={1.6} />);
              });
              if (showOpt) {
                const rr = px(sx(opt.radius) - sx(0));
                opt.centers.forEach((c, j) => {
                  out.push(<circle key={`o${j}`} cx={px(sx(pts[c][0]))} cy={px(sy(pts[c][1]))} r={rr} fill="none" stroke="var(--ink-2)" strokeWidth={1.8} strokeDasharray="3 4" />);
                });
              }
              if (showBound) {
                const set = bound.set;
                for (let a = 0; a < set.length; a++)
                  for (let b = a + 1; b < set.length; b++)
                    out.push(<line key={`l${a}-${b}`} x1={px(sx(pts[set[a]][0]))} y1={px(sy(pts[set[a]][1]))} x2={px(sx(pts[set[b]][0]))} y2={px(sy(pts[set[b]][1]))} stroke="var(--ink)" strokeWidth={0.9} strokeOpacity={0.35} />);
              }
              pts.forEach((p, i) => {
                const isC = run.centers.includes(i);
                const col = COL[run.owner[i] % COL.length];
                out.push(<circle key={`p${i}`} cx={px(sx(p[0]))} cy={px(sy(p[1]))} r={isC ? 6.5 : 3.6} fill={isC ? col : 'var(--viz-surface)'} stroke={isC ? 'var(--viz-surface)' : col} strokeWidth={isC ? 2 : 1.8} />);
                if (isC) {
                  out.push(
                    <text key={`n${i}`} x={px(sx(p[0]) + 9)} y={px(sy(p[1]) - 9)} style={{ font: '700 11px var(--font-sans)', fill: 'var(--ink)', paintOrder: 'stroke', stroke: 'var(--viz-surface)', strokeWidth: 3.5 }}>
                      {run.centers.indexOf(i) + 1}
                    </text>,
                  );
                }
              });
              if (showBound) out.push(<circle key="nx" cx={px(sx(pts[run.next][0]))} cy={px(sy(pts[run.next][1]))} r={9} fill="none" stroke="var(--ink)" strokeWidth={2.2} />);
              return <g>{out}</g>;
            }}
          </Layer>
        </Plot>
        <Legend
          items={[
            { label: en ? 'center (numbered by order) and its radius-$r$ ball' : 'centro (numerado por orden) y su bola de radio $r$', color: VIZ(1), kind: 'line' },
            { label: en ? 'farthest point: center $k + 1$' : 'punto más lejano: el centro $k + 1$', color: 'var(--ink)', kind: 'line' },
            { label: en ? 'an optimum (radius $\\mathrm{OPT}$)' : 'un óptimo (radio $\\mathrm{OPT}$)', color: 'var(--ink-2)', kind: 'dash' },
          ]}
        />
        <div style={{ marginTop: '0.45rem', minHeight: '6.4em', font: '0.86rem/1.45 var(--font-sans)', color: 'var(--ink-2)' }} aria-live="polite">
          <RichText text={explain} />
        </div>
      </div>
    </Widget>
  );
}
