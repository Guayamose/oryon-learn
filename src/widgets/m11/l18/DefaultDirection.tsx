import { useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Readout, Callout, RichText, Legend, rng } from '@/widgets/kit';
import { useNarrow, useWidth, num, Frame, SvgText, scaleOf, linearTicks, panelTitle, pathOf, sigmoid, splitGain } from './lib';

/*
  Interactivo 4 de m11-l18: dirección por defecto para los valores faltantes.
  Pregunta: ¿adónde manda XGBoost las muestras sin valor en la variable del corte y cómo lo decide?
  Modelo explícito: nodo raíz con 60 muestras (rng(5)), x ~ U(0, 10), y ~ Bernoulli(σ(0.9(x − 5))), modelo actual con
  margen 0 (p = 0.5, h = 0.25) y λ = 1. Cada muestra tiene un uniforme u_i fijo que decide si su x falta según el
  mecanismo: al azar (P = π), ligado a la etiqueta (P = 1.8π si y = 1 y 0.2π si y = 0) o ligado a x (P = 2π·x/10).
  El algoritmo 3 del artículo recorre solo los valores presentes dos veces: con los faltantes a la derecha y con los
  faltantes a la izquierda; se dibujan las dos curvas de ganancia y se compara con imputar la media.
*/

const N = 60;
const LAM = 1;

const BASE = (() => {
  const r = rng(5);
  return Array.from({ length: N }, () => {
    const x = 10 * r.uniform();
    const y = r.uniform() < sigmoid(0.9 * (x - 5)) ? 1 : 0;
    return { x, y, u: r.uniform() };
  });
})();

type Mech = 'mcar' | 'label' | 'xdep';
const missProb = (m: Mech, pi: number, x: number, y: number) =>
  m === 'mcar' ? pi : m === 'label' ? Math.min(1, (y === 1 ? 1.8 : 0.2) * pi) : Math.min(1, 2 * pi * (x / 10));

interface Scan {
  thr: number[];
  gL: number[];
  gR: number[];
}

/** Barrido exacto con faltantes (algoritmo 3): devuelve las ganancias con los faltantes a cada lado. */
function scan(pres: { x: number; y: number }[], Gm: number, Hm: number): Scan {
  const s = [...pres].sort((a, b) => a.x - b.x);
  const g = s.map((t) => 0.5 - t.y);
  const G = g.reduce((a, b) => a + b, 0) + Gm;
  const H = 0.25 * s.length + Hm;
  const thr: number[] = [];
  const gL: number[] = [];
  const gR: number[] = [];
  let GL = 0;
  let HL = 0;
  for (let i = 0; i < s.length - 1; i++) {
    GL += g[i];
    HL += 0.25;
    if (s[i + 1].x <= s[i].x) continue;
    thr.push((s[i].x + s[i + 1].x) / 2);
    gR.push(splitGain(GL, HL, G - GL, H - HL, LAM)); // faltantes a la derecha
    gL.push(splitGain(GL + Gm, HL + Hm, G - GL - Gm, H - HL - Hm, LAM)); // faltantes a la izquierda
  }
  return { thr, gL, gR };
}

const argmax = (a: number[]) => a.reduce((b, v, i) => (v > a[b] ? i : b), 0);

export default function DefaultDirection({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [ref, wpx] = useWidth<HTMLDivElement>(640, 260);
  const [mech, setMech] = useState<Mech>('label');
  const [pi, setPi] = useState(0.25);

  const R = useMemo(() => {
    const miss = BASE.map((t) => t.u < missProb(mech, pi, t.x, t.y));
    const pres = BASE.filter((_, i) => !miss[i]);
    const mis = BASE.filter((_, i) => miss[i]);
    const Gm = mis.reduce((a, t) => a + 0.5 - t.y, 0);
    const Hm = 0.25 * mis.length;
    const sc = scan(pres, Gm, Hm);
    const iL = argmax(sc.gL);
    const iR = argmax(sc.gR);
    const Gp = pres.reduce((a, t) => a + 0.5 - t.y, 0);
    const Hp = 0.25 * pres.length;
    const presVsMiss = mis.length && pres.length ? splitGain(Gp, Hp, Gm, Hm, LAM) : 0;
    // imputación por la media de los presentes
    const mu = pres.reduce((a, t) => a + t.x, 0) / Math.max(1, pres.length);
    const imp = scan(
      BASE.map((t, i) => ({ x: miss[i] ? mu : t.x, y: t.y })),
      0,
      0,
    );
    const impBest = Math.max(0, ...imp.gR);
    return { miss, pres, mis, sc, iL, iR, presVsMiss, mu, impBest, impAt: imp.thr[argmax(imp.gR)] };
  }, [mech, pi]);

  const bestL = R.sc.gL.length ? R.sc.gL[R.iL] : 0;
  const bestR = R.sc.gR.length ? R.sc.gR[R.iR] : 0;
  const goLeft = bestL > bestR;
  const bestThr = goLeft ? R.sc.thr[R.iL] : R.sc.thr[R.iR];
  const best = Math.max(bestL, bestR, R.presVsMiss);
  const yMis = R.mis.length ? R.mis.reduce((a, t) => a + t.y, 0) / R.mis.length : NaN;
  const yPres = R.pres.length ? R.pres.reduce((a, t) => a + t.y, 0) / R.pres.length : NaN;

  // ---------- geometría ----------
  const W = Math.max(270, wpx);
  const boxW = narrow ? 52 : 70;
  const mg = { l: 44, r: 14 + boxW, t: 16, b: 32 };
  const H1 = narrow ? 120 : 130;
  const H2 = narrow ? 200 : 230;
  const sx = scaleOf(0, 10, mg.l, W - mg.r);
  const rowY = (y: number) => (y === 1 ? mg.t + 22 : H1 - mg.b - 18);
  const gTop = Math.max(0.05, ...R.sc.gL, ...R.sc.gR, R.impBest) * 1.15;
  const sy2 = scaleOf(0, gTop, H2 - mg.b, mg.t);
  const curve = (v: number[]) => pathOf(R.sc.thr.map((t, i) => [sx(t), sy2(Math.max(0, v[i]))] as [number, number]));
  const bx = W - boxW - 4;

  // faltantes apilados en la caja
  const misY1 = R.mis.filter((t) => t.y === 1).length;
  const misY0 = R.mis.length - misY1;
  const perRow = Math.max(1, Math.floor((boxW - 10) / 9));

  const msg = (() => {
    if (!R.mis.length) return (en ? 'No values are missing: both passes coincide and the default direction does not affect training.' : 'No falta ningún valor: los dos recorridos coinciden y la dirección por defecto es irrelevante para el entrenamiento.');
    const dir = goLeft ? 'izquierda' : 'derecha';
    if (mech === 'mcar')
      return (en ? `With random missingness, missing points resemble the node average: both curves nearly coincide (${num(bestL, 3)} versus ${num(bestR, 3)}) and the chosen direction (${goLeft ? "left" : "right"}) matters little.` : `Al azar, los faltantes se parecen a la media del nodo: las dos curvas casi coinciden (${num(bestL, 3)} frente a ${num(bestR, 3)}) y la dirección elegida (${dir}) importa poco.`);
    if (mech === 'label')
      return (en ? `Missing values are mostly ones (${num(100 * yMis, 0)}% versus ${num(100 * yPres, 0)}% among present values): they go ${goLeft ? "left with small $x$" : "right with large $x$"}, ${best > R.impBest + 1e-9 ? "and gain exceeds mean imputation" : "but mean imputation gains as much or more"} (${num(R.impBest, 3)}).` : `Los faltantes son sobre todo unos (${num(100 * yMis, 0)} % frente a ${num(100 * yPres, 0)} % entre los presentes): van a la ${dir}, ${goLeft ? 'con los $x$ pequeños' : 'con los $x$ grandes'}, ${best > R.impBest + 1e-9 ? 'y la ganancia supera a la de imputar la media' : 'pero imputar la media da una ganancia igual o mayor'} (${num(R.impBest, 3)}).`);
    return (en ? `Large $x$ values, usually ones, are more often missing: they go ${goLeft ? "left" : "right with them"}. Missingness is informative about $x$, even though the tree does not see the value.` : `Faltan más los $x$ grandes, que suelen ser unos: los faltantes se van a la ${dir}${goLeft ? '' : ', con ellos'}. La ausencia aquí es informativa por $x$, aunque el árbol no vea el valor.`);
  })();

  return (
    <Widget
      layout="bottom"
      onReset={() => {
        setMech('label');
        setPi(0.25);
      }}
      hint={en ? "Change the missingness mechanism and fraction missing. The two curves are the two passes of algorithm 3." : "Cambia el mecanismo de ausencia y la fracción de faltantes. Las dos curvas son los dos recorridos del algoritmo 3."}
      controls={
        <>
          <Segmented
            label={en ? "Missingness mechanism" : "Mecanismo de ausencia"}
            value={mech}
            onChange={setMech}
            options={[
              { value: 'mcar', label: en ? "Random" : "Al azar" },
              { value: 'label', label: en ? "Linked to $y$" : "Ligado a $y$" },
              { value: 'xdep', label: en ? "Linked to $x$" : "Ligado a $x$" },
            ]}
          />
          <Slider label={en ? "Missingness intensity $\\pi$" : "Intensidad $\\pi$ de la ausencia"} value={pi} min={0} max={0.5} step={0.01} onChange={setPi} format={(v) => num(v, 2)} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Missing values" : "Faltantes"} value={`${R.mis.length} ${en ? 'of' : 'de'} ${N}`} />
          <Readout label={en ? "Fraction of ones: missing / present" : "Fracción de unos: faltantes / presentes"} value={R.mis.length ? `${num(yMis, 2)} / ${num(yPres, 2)}` : (en ? 'no missing values' : 'sin faltantes')} />
          <Readout label={en ? "Best with missing sent left" : "Mejor con faltantes a la izquierda"} value={R.sc.thr.length ? `x < ${num(R.sc.thr[R.iL], 2)}: ${num(bestL, 3)}` : (en ? 'no splits' : 'sin cortes')} color="var(--viz-2)" />
          <Readout label={en ? "Best with missing sent right" : "Mejor con faltantes a la derecha"} value={R.sc.thr.length ? `x < ${num(R.sc.thr[R.iR], 2)}: ${num(bestR, 3)}` : (en ? 'no splits' : 'sin cortes')} color="var(--viz-3)" />
          <Readout label={en ? "Chosen split" : "Corte elegido"} value={R.mis.length ? en ? `x < ${num(bestThr, 2)}, missing sent ${goLeft ? 'left' : 'right'}` : `x < ${num(bestThr, 2)}, faltantes a la ${goLeft ? 'izquierda' : 'derecha'}` : `x < ${num(bestThr, 2)}`} emphasis />
          <Readout label={en ? "Only “present versus missing”" : "Solo «presente contra faltante»"} value={num(R.presVsMiss, 3)} />
          <Readout label={en ? "Imputing mean x" : "Imputando la media de x"} value={R.mis.length ? `x < ${num(R.impAt, 2)}: ${num(R.impBest, 3)}` : (en ? 'no missing values' : 'sin faltantes')} color="var(--ink-2)" />
          <Callout tone="info">
            <RichText text={msg} />
          </Callout>
        </>
      }
    >
      <div ref={ref} style={{ minWidth: 0 }}>
        <div style={panelTitle}>
          <RichText text={en ? "Node samples: present values on the axis and missing values in the NaN box" : "Muestras del nodo: valores presentes sobre el eje y faltantes en la caja NaN"} />
        </div>
        <Frame width={W} height={H1} m={mg} sx={sx} sy={(v) => v} xTicks={linearTicks(0, 10, narrow ? 5 : 10)} yTicks={[]} grid={false} clip={false} xLabel="x" ariaLabel={en ? "Present and missing samples" : "Muestras presentes y faltantes"}>
          <SvgText x={mg.l - 6} y={rowY(1) + 4} anchor="end" size={10.5} weight={500}>
            y=1
          </SvgText>
          <SvgText x={mg.l - 6} y={rowY(0) + 4} anchor="end" size={10.5} weight={500}>
            y=0
          </SvgText>
          {R.sc.thr.length > 0 && <line x1={sx(bestThr)} x2={sx(bestThr)} y1={mg.t} y2={H1 - mg.b} stroke="var(--accent)" strokeWidth={1.6} />}
          {BASE.map((t, i) => (
            <circle key={i} cx={sx(t.x)} cy={rowY(t.y)} r={narrow ? 3 : 3.6} fill={R.miss[i] ? 'none' : t.y === 1 ? 'var(--viz-1)' : 'var(--viz-2)'} stroke={t.y === 1 ? 'var(--viz-1)' : 'var(--viz-2)'} strokeWidth={1.2} opacity={R.miss[i] ? 0.25 : 0.95} />
          ))}
          <rect x={bx} y={mg.t} width={boxW} height={H1 - mg.b - mg.t} rx={6} fill="var(--viz-surface)" stroke={R.mis.length ? (goLeft ? 'var(--viz-2)' : 'var(--viz-3)') : 'var(--viz-grid)'} strokeWidth={2} />
          <SvgText x={bx + boxW / 2} y={mg.t + 12} anchor="middle" size={10.5}>
            NaN
          </SvgText>
          {Array.from({ length: misY1 }, (_, j) => (
            <circle key={`a${j}`} cx={bx + 9 + (j % perRow) * 9} cy={rowY(1) + Math.floor(j / perRow) * 8} r={3.2} fill="var(--viz-1)" />
          ))}
          {Array.from({ length: misY0 }, (_, j) => (
            <circle key={`b${j}`} cx={bx + 9 + (j % perRow) * 9} cy={rowY(0) - Math.floor(j / perRow) * 8} r={3.2} fill="var(--viz-2)" />
          ))}
          {R.mis.length > 0 && (
            <SvgText x={bx + boxW / 2} y={H1 - mg.b + 15} anchor="middle" size={10.5} color={goLeft ? 'var(--viz-2)' : 'var(--viz-3)'}>
              {goLeft ? '→ izquierda' : '→ derecha'}
            </SvgText>
          )}
        </Frame>
        <div style={{ ...panelTitle, marginTop: '0.4rem' }}>
          <RichText text={en ? "Gain at each threshold in the two passes (λ = 1)" : "Ganancia de cada umbral en los dos recorridos (λ = 1)"} />
        </div>
        <Frame width={W} height={H2} m={mg} sx={sx} sy={sy2} xTicks={linearTicks(0, 10, narrow ? 5 : 10)} yTicks={linearTicks(0, gTop, 4)} xLabel={en ? "threshold" : "umbral"} ariaLabel={en ? "Gain with missing values sent left and right" : "Ganancia con los faltantes a la izquierda y a la derecha"}>
          {R.mis.length > 0 && <line x1={sx(0)} x2={sx(10)} y1={sy2(R.impBest)} y2={sy2(R.impBest)} stroke="var(--ink-2)" strokeWidth={1.2} strokeDasharray="2 3" />}
          <path d={curve(R.sc.gL)} fill="none" stroke="var(--viz-2)" strokeWidth={2.4} />
          <path d={curve(R.sc.gR)} fill="none" stroke="var(--viz-3)" strokeWidth={2.4} strokeDasharray={R.mis.length ? undefined : '6 4'} />
          {R.sc.thr.length > 0 && (
            <>
              <circle cx={sx(R.sc.thr[R.iL])} cy={sy2(bestL)} r={5} fill="var(--viz-2)" stroke="var(--viz-surface)" strokeWidth={2} />
              <circle cx={sx(R.sc.thr[R.iR])} cy={sy2(bestR)} r={5} fill="var(--viz-3)" stroke="var(--viz-surface)" strokeWidth={2} />
            </>
          )}
          {best === R.presVsMiss && R.presVsMiss > 0 && (
            <SvgText x={sx(5)} y={mg.t + 12} anchor="middle" size={10.5}>
              gana el corte «presente contra faltante»
            </SvgText>
          )}
        </Frame>
        <Legend
          items={[
            { label: en ? "missing sent left" : "faltantes a la izquierda", color: 'var(--viz-2)', kind: 'line' },
            { label: en ? "missing sent right" : "faltantes a la derecha", color: 'var(--viz-3)', kind: 'line' },
            { label: en ? "best gain with mean imputation" : "mejor ganancia imputando la media", color: 'var(--ink-2)', kind: 'dash' },
          ]}
        />
      </div>
    </Widget>
  );
}
