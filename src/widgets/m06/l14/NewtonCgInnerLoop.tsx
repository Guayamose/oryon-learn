import { useEffect, useMemo, useState } from 'react';
import type { Locale } from '@/lib/i18n';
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

function NewtonCgInnerLoopInner({ locale }: { locale: Locale }) {
  const en = locale === 'en';
  const ruleLabel = (r: ForcingRule) => en ? ({ half: 'Fixed 0.5', tenth: 'Fixed 0.1', tight: 'Nearly exact', sqrt: 'Square root of norm', prop: 'Proportional' } as Record<ForcingRule, string>)[r] : FORCING[r].label;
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
    msg = en ? `Converged with $\\norm{\\nabla f} \\le 10^{-8}$ after ${k} outer iterations and ${it.hvps} Hessian-vector products in total.` : `Convergió con $\\norm{\\nabla f} \\le 10^{-8}$ tras ${k} iteraciones externas y ${it.hvps} productos hessiano-vector en total.`;
  } else if (it.reason === 'negcurv') {
    tone = 'warn';
    msg =
      it.inner === 1
        ? en ? `On the first CG iteration, $p^\\top H p = ${fnum(it.curv ?? 0, 3)} \\le 0$: the Hessian has negative curvature along $-\\nabla f$. CG stops and returns the steepest descent direction.` : `En la primera iteración de CG, $p^\\top H p = ${fnum(it.curv ?? 0, 3)} \\le 0$: el hessiano tiene curvatura negativa a lo largo de $-\\nabla f$. CG se detiene y la dirección es la de máxima pendiente.`
        : en ? `CG detects $p^\\top H p = ${fnum(it.curv ?? 0, 3)} \\le 0$ at iteration ${it.inner} and stops without solving the system: it returns the last iterate, which is still a descent direction.` : `CG detecta $p^\\top H p = ${fnum(it.curv ?? 0, 3)} \\le 0$ en la iteración ${it.inner} y se detiene sin resolver el sistema: devuelve el último iterado, que sigue siendo de descenso.`;
  } else if (it.reason === 'tol') {
    msg = en ? `The relative residual falls below $\\eta_k = ${fnum(it.eta, 2)}$ in ${it.inner} CG iterations${P.n > it.inner ? ` (the system has ${P.n} unknowns: exact CG could need up to ${P.n})` : ''}.` : `El residuo relativo cae por debajo de $\\eta_k = ${fnum(it.eta, 2)}$ en ${it.inner} iteraciones de CG${P.n > it.inner ? ` (el sistema tiene ${P.n} incógnitas: CG exacto necesitaría hasta ${P.n})` : ''}.`;
  } else {
    msg = en ? 'The inner iteration limit was reached.' : 'Se alcanzó el tope de iteraciones internas.';
  }

  return (
    <Widget
      locale={locale}
      layout="bottom"
      onReset={reset}
      hint={en ? "Press ▶ to traverse the outer iterations. Change the tolerance rule and compare total work in the right-hand chart. With double wells, see where CG stops on negative curvature." : "Pulsa ▶ para recorrer las iteraciones externas. Cambia la regla de tolerancia y compara los trabajos totales en la gráfica de la derecha. Con Pozos dobles, mira dónde CG se corta por curvatura negativa."}
      controls={
        <>
          <Segmented<Key> label={en ? "Problem" : "Problema"} value={key} onChange={setKey} options={(Object.keys(PROB_LABEL) as Key[]).map((q) => ({ value: q, label: en ? (q === 'logreg' ? 'Logistic regression (convex)' : 'Double wells (nonconvex)') : PROB_LABEL[q] }))} />
          <Segmented<ForcingRule> label={en ? "Forcing tolerance" : "Tolerancia forzada"} value={rule} onChange={setRule} options={RULES.map((r) => ({ value: r, label: ruleLabel(r) }))} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Outer iteration $k$" : "Iteración externa $k$"} value={`${k} ${en ? 'of' : 'de'} ${total - 1}`} emphasis />
          <Readout label="$\norm{\nabla f(\vb{x}_k)}$" value={fnum(it.gn)} />
          <Readout label="$f(\vb{x}_k)$" value={fnum(it.f)} />
          {!done && <Readout label={en ? "Tolerance $\\eta_k$" : "Tolerancia $\\eta_k$"} value={fnum(it.eta, 2)} color="var(--viz-8)" />}
          {!done && <Readout label={en ? "CG iterations ($\\mat{H}\\vb{v}$ products)" : "Iteraciones de CG (productos $\\mat{H}\\vb{v}$)"} value={String(it.inner)} color="var(--viz-1)" />}
          {!done && <Readout label={en ? "Stopping reason" : "Motivo de parada"} value={en ? ({ tol: 'forcing tolerance', negcurv: 'negative curvature', max: 'iteration limit', done: 'converged' } as Record<NcgIter['reason'], string>)[it.reason] : REASON[it.reason]} />}
          {!done && <Readout label={en ? "Line-search step $t$" : "Paso de la búsqueda $t$"} value={fnum(it.t, 3)} />}
          <Readout label={en ? "Accumulated products" : "Productos acumulados"} value={String(done ? it.hvps : cumHere)} />
          <Callout tone={tone}>
            <RichText text={msg} />
          </Callout>
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1fr) minmax(0, 1fr)', gap: '0.9rem', alignItems: 'start' }}>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontSize: '0.8rem', color: 'var(--ink-2)', marginBottom: 2 }}>
            <RichText text={en ? "Inside the outer iteration: relative CG residual" : "Dentro de la iteración externa: residuo relativo de CG"} />
          </div>
          {done ? (
            <div style={{ height: narrow ? 230 : 270, display: 'grid', placeItems: 'center', color: 'var(--ink-2)', fontSize: '0.9rem', textAlign: 'center', padding: '0 1rem', border: '1px dashed var(--line)', borderRadius: 8 }}>
              <RichText text={en ? "No inner loop: the gradient is already below tolerance." : "No hay bucle interno: el gradiente ya está por debajo de la tolerancia."} />
            </div>
          ) : (
            <LineChart
              height={narrow ? 230 : 270}
              x={{ label: en ? 'CG iteration, j' : 'iteración de CG, j', domain: [0, xmaxIn], format: (v) => String(Math.round(v)), ticks: Math.min(xmaxIn, 8) }}
              y={{ label: en ? 'relative residual' : 'residuo relativo', log: true, format: expFmt, domain: [yLo, 3] }}
              series={[
                { name: en ? 'CG residual, ‖r‖ / ‖∇f‖' : 'residuo de CG, ‖r‖ / ‖∇f‖', color: 'var(--viz-1)', points: it.rel.map((v, j) => [j, Math.max(v, 1e-12)] as [number, number]) },
                { name: en ? 'forcing tolerance η' : 'tolerancia forzada η', color: 'var(--viz-8)', dashed: true, points: [[0, etaLine], [xmaxIn, etaLine]] },
              ]}
            />
          )}
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontSize: '0.8rem', color: 'var(--ink-2)', marginBottom: 2 }}>
            <RichText text={en ? "Total work: gradient norm versus accumulated Hessian-vector products" : "El trabajo total: norma del gradiente frente a productos hessiano-vector acumulados"} />
          </div>
          <LineChart
            height={narrow ? 230 : 270}
            marker={cumHere}
            endDots={false}
            x={{ label: en ? 'Hessian-vector products' : 'productos hessiano-vector', domain: [0, Math.ceil(xmaxCost / 50) * 50] }}
            y={{ label: '‖∇f‖', log: true, format: expFmt, domain: [1e-10, gMax * 3] }}
            series={RULES.map((r) => ({ name: ruleLabel(r), color: COLOR[r], points: costPoints(r) }))}
          />
        </div>
      </div>
      <div style={{ marginTop: '0.5rem' }}>
        <Player locale={locale} stepper={stepper} label={(i) => `${en ? 'outer iteration' : 'iteración externa'} ${i}`} />
      </div>
      <div style={{ marginTop: '0.6rem', overflowX: 'auto' }}>
        <table style={{ borderCollapse: 'collapse', width: '100%', fontSize: '0.82rem', fontVariantNumeric: 'tabular-nums' }}>
          <thead>
            <tr style={{ color: 'var(--ink-2)', borderBottom: '1px solid var(--line)' }}>
              <th style={{ textAlign: 'left', padding: '3px 8px 3px 0', fontWeight: 600 }}>{en ? "Rule" : "Regla"}</th>
              <th style={{ textAlign: 'right', padding: '3px 8px', fontWeight: 600 }}>{en ? "Outer" : "Externas"}</th>
              <th style={{ textAlign: 'right', padding: '3px 8px', fontWeight: 600 }}>{en ? "Total H·v products" : "Productos H·v totales"}</th>
              <th style={{ textAlign: 'right', padding: '3px 0 3px 8px', fontWeight: 600 }}>{en ? "Negative-curvature stops" : "Cortes por curvatura negativa"}</th>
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
                    {ruleLabel(r)}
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

export default function NewtonCgInnerLoop({ locale = 'es' }: { locale?: Locale }) {
  return (
    <ClientOnly minHeight={760}>
      <NewtonCgInnerLoopInner locale={locale} />
    </ClientOnly>
  );
}
