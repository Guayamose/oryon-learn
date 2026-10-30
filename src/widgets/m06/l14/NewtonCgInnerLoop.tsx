import { useEffect, useMemo, useState } from 'react';
import { Widget, Segmented, Readout, Callout, LineChart, Player, useStepper, useNarrow, RichText } from '@/widgets/kit';
import { expFmt, FORCING, ncgRun, makeLogistic, logisticProblem, doubleWell, fnum, type ForcingRule, type NcgProblem, type NcgIter } from './lib';
import ClientOnly from './ClientOnly';

/*
  Interactivo 4 de m06-l14: el bucle interno de Newton-CG.
  Pregunta: ¿cuánto hay que resolver el sistema de Newton en cada iteración externa?
  Para cada iteración externa se ve el residuo relativo del gradiente conjugado frente a la tolerancia forzada eta_k y
  la razón de parada (tolerancia, curvatura negativa). A la derecha, los cinco criterios de tolerancia comparados por el
  trabajo total (productos hessiano-vector acumulados) hasta ||g|| <= 1e-8.
*/

type Key = 'logreg' | 'well';
const RULES = Object.keys(FORCING) as ForcingRule[];
const COLOR: Record<ForcingRule, string> = { half: 'var(--viz-1)', tenth: 'var(--viz-3)', tight: 'var(--viz-8)', sqrt: 'var(--viz-2)', prop: 'var(--viz-7)' };
const PROB_LABEL: Record<Key, string> = { logreg: 'Regresión logística (convexa)', well: 'Pozos dobles (no convexa)' };

const PROBS: Partial<Record<Key, NcgProblem>> = {};
const RUNS = new Map<string, { iters: NcgIter[]; converged: boolean }>();
function getProb(k: Key): NcgProblem {
  let p = PROBS[k];
  if (!p) {
    p = k === 'logreg' ? logisticProblem(makeLogistic(120, 40, 0.5, 1e-4, 3)) : doubleWell(20, 0.5, 5);
    PROBS[k] = p;
  }
  return p;
}
function getRun(k: Key, r: ForcingRule) {
  const id = `${k}/${r}`;
  let v = RUNS.get(id);
  if (!v) {
    v = ncgRun(getProb(k), r);
    RUNS.set(id, v);
  }
  return v;
}

const REASON: Record<NcgIter['reason'], string> = { tol: 'tolerancia forzada', negcurv: 'curvatura negativa', max: 'tope de iteraciones', done: 'convergido' };

function NewtonCgInnerLoopInner() {
  const [key, setKey] = useState<Key>('logreg');
  const [rule, setRule] = useState<ForcingRule>('sqrt');
  const narrow = useNarrow();
  const P = getProb(key);
  const all = useMemo(() => Object.fromEntries(RULES.map((r) => [r, getRun(key, r)])) as Record<ForcingRule, ReturnType<typeof getRun>>, [key]);
  const run = all[rule];
  const total = run.iters.length;
  const stepper = useStepper(total, { interval: 1100 });
  const { step, setStep } = stepper;
  useEffect(() => setStep(0), [key, rule, setStep]);
  const k = Math.min(step, total - 1);
  const it = run.iters[k];
  const done = it.reason === 'done';

  const J = it.rel.length - 1;
  const xmaxIn = Math.max(J, 3);
  const etaLine = Math.max(it.eta, 1e-11);
  const relMin = Math.max(1e-12, Math.min(etaLine, ...it.rel.map((v) => Math.max(v, 1e-12))));
  const yLo = Math.pow(10, Math.floor(Math.log10(relMin)) - 1);

  const costPoints = (r: ForcingRule): [number, number][] => {
    const its = all[r].iters;
    return its.map((q, i) => [i === 0 ? 0 : its[i - 1].hvps, Math.max(q.gn, 1e-10)] as [number, number]);
  };
  const xmaxCost = Math.max(...RULES.map((r) => all[r].iters[all[r].iters.length - 1].hvps));
  const cumHere = k === 0 ? 0 : run.iters[k - 1].hvps;
  const gMax = Math.max(...RULES.map((r) => all[r].iters[0].gn));

  const reset = () => {
    setKey('logreg');
    setRule('sqrt');
    stepper.reset();
  };

  let tone: 'info' | 'good' | 'warn' = 'info';
  let msg: string;
  if (done) {
    tone = 'good';
    msg = `Convergió con $\\norm{\\nabla f} \\le 10^{-8}$ tras ${k} iteraciones externas y ${it.hvps} productos hessiano-vector en total.`;
  } else if (it.reason === 'negcurv') {
    tone = 'warn';
    msg =
      it.inner === 1
        ? `En la primera iteración de CG, $p^\\top H p = ${fnum(it.curv ?? 0, 3)} \\le 0$: el hessiano tiene curvatura negativa a lo largo de $-\\nabla f$. CG se detiene y la dirección es la de máxima pendiente.`
        : `CG detecta $p^\\top H p = ${fnum(it.curv ?? 0, 3)} \\le 0$ en la iteración ${it.inner} y se detiene sin resolver el sistema: devuelve el último iterado, que sigue siendo de descenso.`;
  } else if (it.reason === 'tol') {
    msg = `El residuo relativo cae por debajo de $\\eta_k = ${fnum(it.eta, 2)}$ en ${it.inner} iteraciones de CG${P.n > it.inner ? ` (el sistema tiene ${P.n} incógnitas: CG exacto necesitaría hasta ${P.n})` : ''}.`;
  } else {
    msg = 'Se alcanzó el tope de iteraciones internas.';
  }

  return (
    <Widget
      layout="bottom"
      onReset={reset}
      hint="Pulsa ▶ para recorrer las iteraciones externas. Cambia la regla de tolerancia y compara los trabajos totales en la gráfica de la derecha. Con Pozos dobles, mira dónde CG se corta por curvatura negativa."
      controls={
        <>
          <Segmented<Key> label="Problema" value={key} onChange={setKey} options={(Object.keys(PROB_LABEL) as Key[]).map((q) => ({ value: q, label: PROB_LABEL[q] }))} />
          <Segmented<ForcingRule> label="Tolerancia forzada" value={rule} onChange={setRule} options={RULES.map((r) => ({ value: r, label: FORCING[r].label }))} />
        </>
      }
      readouts={
        <>
          <Readout label="Iteración externa $k$" value={`${k} de ${total - 1}`} emphasis />
          <Readout label="$\norm{\nabla f(\vb{x}_k)}$" value={fnum(it.gn)} />
          <Readout label="$f(\vb{x}_k)$" value={fnum(it.f)} />
          {!done && <Readout label="Tolerancia $\eta_k$" value={fnum(it.eta, 2)} color="var(--viz-8)" />}
          {!done && <Readout label="Iteraciones de CG (productos $\mat{H}\vb{v}$)" value={String(it.inner)} color="var(--viz-1)" />}
          {!done && <Readout label="Motivo de parada" value={REASON[it.reason]} />}
          {!done && <Readout label="Paso de la búsqueda $t$" value={fnum(it.t, 3)} />}
          <Readout label="Productos acumulados" value={String(done ? it.hvps : cumHere)} />
          <Callout tone={tone}>
            <RichText text={msg} />
          </Callout>
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1fr) minmax(0, 1fr)', gap: '0.9rem', alignItems: 'start' }}>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontSize: '0.8rem', color: 'var(--ink-2)', marginBottom: 2 }}>
            <RichText text="Dentro de la iteración externa: residuo relativo de CG" />
          </div>
          {done ? (
            <div style={{ height: narrow ? 230 : 270, display: 'grid', placeItems: 'center', color: 'var(--ink-2)', fontSize: '0.9rem', textAlign: 'center', padding: '0 1rem', border: '1px dashed var(--line)', borderRadius: 8 }}>
              <RichText text="No hay bucle interno: el gradiente ya está por debajo de la tolerancia." />
            </div>
          ) : (
            <LineChart
              height={narrow ? 230 : 270}
              x={{ label: 'iteración de CG, j', domain: [0, xmaxIn], format: (v) => String(Math.round(v)), ticks: Math.min(xmaxIn, 8) }}
              y={{ label: 'residuo relativo', log: true, format: expFmt, domain: [yLo, 3] }}
              series={[
                { name: 'residuo de CG, ‖r‖ / ‖∇f‖', color: 'var(--viz-1)', points: it.rel.map((v, j) => [j, Math.max(v, 1e-12)] as [number, number]) },
                { name: 'tolerancia forzada η', color: 'var(--viz-8)', dashed: true, points: [[0, etaLine], [xmaxIn, etaLine]] },
              ]}
            />
          )}
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontSize: '0.8rem', color: 'var(--ink-2)', marginBottom: 2 }}>
            <RichText text="El trabajo total: norma del gradiente frente a productos hessiano-vector acumulados" />
          </div>
          <LineChart
            height={narrow ? 230 : 270}
            marker={cumHere}
            endDots={false}
            x={{ label: 'productos hessiano-vector', domain: [0, Math.ceil(xmaxCost / 50) * 50] }}
            y={{ label: '‖∇f‖', log: true, format: expFmt, domain: [1e-10, gMax * 3] }}
            series={RULES.map((r) => ({ name: FORCING[r].label, color: COLOR[r], points: costPoints(r) }))}
          />
        </div>
      </div>
      <div style={{ marginTop: '0.5rem' }}>
        <Player stepper={stepper} label={(i) => `iteración externa ${i}`} />
      </div>
      <div style={{ marginTop: '0.6rem', overflowX: 'auto' }}>
        <table style={{ borderCollapse: 'collapse', width: '100%', fontSize: '0.82rem', fontVariantNumeric: 'tabular-nums' }}>
          <thead>
            <tr style={{ color: 'var(--ink-2)', borderBottom: '1px solid var(--line)' }}>
              <th style={{ textAlign: 'left', padding: '3px 8px 3px 0', fontWeight: 600 }}>Regla</th>
              <th style={{ textAlign: 'right', padding: '3px 8px', fontWeight: 600 }}>Externas</th>
              <th style={{ textAlign: 'right', padding: '3px 8px', fontWeight: 600 }}>Productos H·v totales</th>
              <th style={{ textAlign: 'right', padding: '3px 0 3px 8px', fontWeight: 600 }}>Cortes por curvatura negativa</th>
            </tr>
          </thead>
          <tbody>
            {RULES.map((r) => {
              const its = all[r].iters;
              const sel = r === rule;
              return (
                <tr key={r} style={{ borderBottom: '1px solid var(--line)', fontWeight: sel ? 700 : 400, background: sel ? 'var(--surface-2)' : undefined }}>
                  <td style={{ padding: '3px 8px 3px 4px' }}>
                    <span aria-hidden="true" style={{ display: 'inline-block', width: 10, height: 10, borderRadius: 2, background: COLOR[r], marginRight: 6 }} />
                    {FORCING[r].label}
                  </td>
                  <td style={{ textAlign: 'right', padding: '3px 8px' }}>{its.length - 1}</td>
                  <td style={{ textAlign: 'right', padding: '3px 8px' }}>{its[its.length - 1].hvps}</td>
                  <td style={{ textAlign: 'right', padding: '3px 4px 3px 8px' }}>{its.filter((q) => q.reason === 'negcurv').length}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </Widget>
  );
}

export default function NewtonCgInnerLoop() {
  return (
    <ClientOnly minHeight={760}>
      <NewtonCgInnerLoopInner />
    </ClientOnly>
  );
}
