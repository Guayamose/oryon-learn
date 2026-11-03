import { useMemo, useState } from 'react';
import { Widget, Plot, Segment, Slider, Readout, Callout, RichText, Legend, LineChart, useNarrow, num } from '@/widgets/kit';
import { SOFT_X, SOFT_Y, smoLinear, alphaKind, primalObjective, dot, norm, type Pt } from './lib';
import { Corridor, Ring, DataPoint } from './ui';

/*
  Interactivo 2 de m11-l12: el papel de C.
  Pregunta: ¿qué cambia en el SVM de margen blando al mover C?
  Datos: los 40 puntos no separables de SOFT_X (dos gaussianas, celda «El camino de C»). Para cada C se resuelve el
  dual por SMO (tolerancia 1e−6) y se dibujan el pasillo, el estado de cada α (0, libre o en la cota C) y la holgura
  ξ_i = max(0, 1 − y_i f(x_i)) como un segmento desde el punto hasta su borde del margen (longitud ξ_i/‖w‖):
  ámbar si 0 < ξ ≤ 1 (dentro del pasillo, bien clasificado), violeta si ξ > 1 (mal clasificado).
  Abajo, el camino completo en 61 valores de C: número de soportes y anchura del pasillo, con la marca en el C actual.
*/

const XR: [number, number] = [-3.0, 3.0];
const YR: [number, number] = [-2.6, 3.0];
const N = SOFT_X.length;
const PATH_LOGC = Array.from({ length: 61 }, (_, k) => -2 + (5 * k) / 60);

function fitC(C: number) {
  const r = smoLinear(SOFT_X, SOFT_Y, C, { tol: 1e-6, maxIter: 200000 });
  const kinds = r.alpha.map((a) => alphaKind(a, C));
  const f = SOFT_X.map((p) => dot(r.w, p) + r.b);
  const xi = f.map((v, k) => Math.max(0, 1 - SOFT_Y[k] * v));
  return { ...r, kinds, f, xi };
}

export default function SoftMarginC() {
  const narrow = useNarrow();
  const [logC, setLogC] = useState(0);
  const C = 10 ** logC;
  const fit = useMemo(() => fitC(C), [C]);
  const path = useMemo(
    () =>
      PATH_LOGC.map((lc) => {
        const r = fitC(10 ** lc);
        return { lc, nsv: r.kinds.filter((k) => k > 0).length, width: 2 / norm(r.w), err: r.f.filter((v, k) => Math.sign(v) !== SOFT_Y[k]).length };
      }),
    [],
  );
  const { w, b, kinds, xi } = fit;
  const nw = norm(w);
  const n0 = kinds.filter((k) => k === 0).length;
  const n1 = kinds.filter((k) => k === 1).length;
  const n2 = kinds.filter((k) => k === 2).length;
  const errs = fit.f.filter((v, k) => Math.sign(v) !== SOFT_Y[k]).length;
  const sumXi = xi.reduce((s, v) => s + v, 0);
  const inside = xi.filter((v) => v > 1e-4 && v <= 1).length;

  return (
    <Widget
      layout="bottom"
      onReset={() => setLogC(0)}
      hint="Mueve C en escala logarítmica. Mira el pasillo, los anillos (soportes) y los segmentos de holgura."
      controls={<Slider label="$\log_{10} C$" value={logC} min={-2} max={3} step={0.05} onChange={setLogC} format={(v) => `${num(v, 2)}  (C = ${C >= 100 ? num(C, 0) : C >= 1 ? num(C, 2) : num(C, 3)})`} />}
      readouts={
        <>
          <Readout label="Anchura $2/\norm{\vb{w}}$" value={num(2 / nw, 3)} emphasis />
          <Readout label="$\alpha = 0$ / libres / $\alpha = C$" value={`${n0} / ${n1} / ${n2}`} />
          <Readout label="$\sum_i \xi_i$ y errores de entrenamiento" value={`${num(sumXi, 2)} y ${errs}`} />
          <Readout label="Objetivo $\tfrac12\norm{\vb{w}}^2 + C\sum_i\xi_i$" value={num(primalObjective(w, b, SOFT_X, SOFT_Y, C), 3)} />
          <Readout label="$\lambda = 1/(nC)$ equivalente" value={num(1 / (N * C), 4)} />
          <Callout tone={logC < -1 ? 'info' : logC > 1.5 ? 'warn' : 'good'}>
            <RichText
              text={
                logC < -1
                  ? `Con $C$ pequeño la penalización de $\\norm{\\vb{w}}^2$ manda: pasillo ancho y ${n1 + n2} de ${N} puntos son soporte, ${n1 === 0 ? 'todos' : 'casi todos'} en la cota.`
                  : logC > 1.5
                    ? `Con $C$ grande cada unidad de holgura cuesta mucho: el pasillo se estrecha a ${num(2 / nw, 2)} para dejar fuera a los puntos que estorban, y solo ${n1 + n2} puntos sostienen la frontera.`
                    : `Hay ${inside} puntos dentro del pasillo pero en su lado (ámbar) y ${errs} mal clasificados (violeta); todos ellos tienen $\\alpha = C$.`
              }
            />
          </Callout>
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1.15fr) minmax(0, 0.85fr)', gap: '0.75rem', alignItems: 'center' }}>
        <div style={{ minWidth: 0 }}>
          <Plot x={XR} y={YR} height={narrow ? 320 : 400} grid="major" xStep={1} yStep={1} ticks={!narrow} ariaLabel="Datos no separables con el pasillo del SVM de margen blando y las holguras">
            <Corridor w={w} b={b} xr={XR} yr={YR} />
            {SOFT_X.map((p, k) => {
              if (xi[k] <= 1e-4) return null;
              const yy = SOFT_Y[k];
              const to: Pt = [p[0] + (yy * xi[k] * w[0]) / (nw * nw), p[1] + (yy * xi[k] * w[1]) / (nw * nw)];
              return <Segment key={`s${k}`} from={p} to={to} color={xi[k] > 1 ? 'var(--viz-7)' : 'var(--viz-4)'} width={2.25} />;
            })}
            {SOFT_X.map((p, k) => (kinds[k] > 0 ? <Ring key={`r${k}`} at={p} r={8.5} dashed={kinds[k] === 2} color={kinds[k] === 2 && xi[k] > 1 ? 'var(--viz-7)' : 'var(--ink)'} /> : null))}
            {SOFT_X.map((p, k) => (
              <DataPoint key={k} at={p} yy={SOFT_Y[k]} r={kinds[k] === 0 ? 4 : 5} faded={kinds[k] === 0} />
            ))}
          </Plot>
        </div>
        <div style={{ minWidth: 0 }}>
          <LineChart
            height={narrow ? 160 : 175}
            marker={logC}
            endDots={false}
            series={[{ name: 'vectores soporte', color: 'var(--ink-2)', points: path.map((p) => [p.lc, p.nsv] as [number, number]) }]}
            x={{ label: 'log₁₀ C', domain: [-2, 3] }}
            y={{ label: 'vectores soporte', domain: [0, 40] }}
          />
          <LineChart
            height={narrow ? 160 : 175}
            marker={logC}
            endDots={false}
            series={[{ name: 'anchura', color: 'var(--viz-5)', points: path.map((p) => [p.lc, p.width] as [number, number]) }]}
            x={{ label: 'log₁₀ C', domain: [-2, 3] }}
            y={{ label: 'anchura 2/‖w‖', log: true, domain: [0.05, 8] }}
          />
        </div>
      </div>
      <div style={{ marginTop: '0.4rem' }}>
        <Legend
          items={[
            { label: 'clase $+1$ / $-1$ (pálidos: $\\alpha = 0$)', color: 'var(--viz-2)', kind: 'dot' },
            { label: 'soporte libre ($0 < \\alpha < C$)', color: 'var(--ink)', kind: 'line' },
            { label: 'soporte en la cota ($\\alpha = C$), anillo discontinuo', color: 'var(--ink)', kind: 'dash' },
            { label: '$0 < \\xi \\le 1$: dentro del pasillo', color: 'var(--viz-4)', kind: 'line' },
            { label: '$\\xi > 1$: mal clasificado', color: 'var(--viz-7)', kind: 'line' },
          ]}
        />
      </div>
    </Widget>
  );
}
