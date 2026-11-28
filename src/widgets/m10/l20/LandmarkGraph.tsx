import { useMemo, useState } from 'react';
import { Widget, Segmented, Toggle, Readout, Callout, Legend, Button, Player, RichText, useStepper, useWidth, useNarrow, r2, VIZ } from '@/widgets/kit';
import { deliveryTask, stateOf, apply, applicable, bestFirst, findLandmarks, progressAccepted, requiredAgain, optimalCost, type DeliverySpec, type State } from './lib';

/*
  Interactivo 4 de m10-l20: landmarks de un problema.
  Pregunta: ¿qué tiene que pasar en todo plan, y cómo se convierte eso en una heurística?
  Problemas de reparto (lib.ts, deliveryTask). Los landmarks y sus órdenes salen de lib.ts (findLandmarks: las
  precondiciones comunes a todos los primeros logradores, hacia atrás desde la meta; la misma regla que la celda).
  El lector recorre el plan óptimo (Dijkstra) o elige él las acciones. En cada paso se actualiza el conjunto de
  landmarks aceptados (ciertos con todos sus predecesores ya aceptados) y los que hacen falta otra vez, y se calcula
  la heurística de recuento de LAMA, h_LM = n − aceptados + otra vez, junto al coste óptimo restante h*.
*/

type Inst = 'small' | 'big';
const SPECS: Record<Inst, DeliverySpec> = {
  small: { places: ['A', 'B', 'C'], truckAt: 'A', packages: [{ name: 'p1', from: 'A', to: 'C' }, { name: 'p2', from: 'B', to: 'C' }] },
  big: { places: ['A', 'B', 'C', 'D'], truckAt: 'B', packages: [{ name: 'p1', from: 'A', to: 'D' }, { name: 'p2', from: 'C', to: 'A' }, { name: 'p3', from: 'D', to: 'B' }] },
};
const atomLabel = (a: string) => {
  const [x, y] = a.split(':');
  return x === 't' ? `t@${y}` : y === 't' ? `${x}∈t` : `${x}@${y}`;
};

export default function LandmarkGraph({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [inst, setInst] = useState<Inst>('small');
  const [back, setBack] = useState(true);
  const [mode, setMode] = useState<'plan' | 'manual'>('plan');
  const [manual, setManual] = useState<number[]>([]);
  const [ref, width] = useWidth<HTMLDivElement>(620, 280);
  const narrow = useNarrow();

  const spec = useMemo(() => ({ ...SPECS[inst], truckBack: back ? SPECS[inst].truckAt : null }), [inst, back]);
  const task = useMemo(() => deliveryTask(spec), [spec]);
  const LM = useMemo(() => findLandmarks(task), [task]);
  const opt = useMemo(() => bestFirst(task, () => 0, 1, 100000).plan ?? [], [task]);
  const stepper = useStepper(opt.length + 1, { interval: 900 });
  const seq = mode === 'plan' ? opt.slice(0, Math.min(stepper.step, opt.length)) : manual;

  // recorrido: estados y aceptados en cada paso
  const trace = useMemo(() => {
    let s: State = stateOf(task, task.init);
    let acc = progressAccepted(LM, new Set(), s);
    const hs: number[] = [];
    const hOf = () => LM.lms.length - acc.size + requiredAgain(task, LM, acc, s).size;
    hs.push(hOf());
    for (const a of seq) {
      s = apply(task.actions[a], s);
      acc = progressAccepted(LM, acc, s);
      hs.push(hOf());
    }
    return { s, acc, again: requiredAgain(task, LM, acc, s), hs };
  }, [task, LM, seq]);
  const hstar = useMemo(() => optimalCost(task, trace.s), [task, trace.s]);
  const n = LM.lms.length;
  const hlm = trace.hs[trace.hs.length - 1];
  const done = task.goal.every((g) => trace.s[g]);

  // capas del grafo de landmarks: camino más largo desde las raíces
  const depth = useMemo(() => {
    const d = new Map<number, number>(LM.lms.map((l) => [l, 0]));
    for (let it = 0; it < LM.lms.length; it++) for (const [q, p] of LM.orders) d.set(p, Math.max(d.get(p)!, d.get(q)! + 1));
    return d;
  }, [LM]);
  const maxD = Math.max(...LM.lms.map((l) => depth.get(l)!));
  const layers: number[][] = Array.from({ length: maxD + 1 }, () => []);
  for (const l of LM.lms) layers[depth.get(l)!].push(l);
  const widest = Math.max(...layers.map((c) => c.length));
  const vertical = narrow;
  const nodeW = vertical ? Math.min(58, (width - 8) / widest - 6) : Math.min(70, (width - 20) / (maxD + 1) - 18);
  const nodeH = 24;
  const H = vertical ? (maxD + 1) * 52 + 8 : widest * 36 + 16;
  const pos = new Map<number, { x: number; y: number }>();
  layers.forEach((col, ci) =>
    col.forEach((l, j) => {
      const along = vertical ? 20 + ci * 52 : 8 + nodeW / 2 + (ci * (width - 16 - nodeW)) / Math.max(1, maxD);
      const across = vertical ? (width / (col.length + 1)) * (j + 1) : 10 + ((H - 20) / col.length) * (j + 0.5);
      pos.set(l, vertical ? { x: across, y: along } : { x: along, y: across });
    }),
  );

  // mapa de la carretera
  const places = spec.places;
  const mapH = 76;
  const px = (i: number) => 34 + (i * (width - 68)) / (places.length - 1);
  const truckAt = places.findIndex((l) => trace.s[task.atoms.indexOf(`t:${l}`)]);
  const pk = spec.packages.map((p) => {
    const inT = trace.s[task.atoms.indexOf(`${p.name}:t`)] === 1;
    const at = places.findIndex((l) => trace.s[task.atoms.indexOf(`${p.name}:${l}`)]);
    return { ...p, inT, at };
  });

  const applicableNow = task.actions.filter((a) => applicable(a, trace.s));
  const reset = () => {
    setInst('small');
    setBack(true);
    setMode('plan');
    setManual([]);
    stepper.reset();
  };

  return (
    <Widget
      locale={locale}
      onReset={reset}
      hint={en ? (mode === 'plan' ? 'Advance the plan step by step and see which landmarks are accepted and which are needed again.' : 'Choose applicable actions. Try unloading a package at the wrong location or leaving A too early.') : (mode === 'plan' ? 'Avanza el plan paso a paso y mira qué landmarks se aceptan y cuáles hacen falta otra vez.' : 'Elige acciones aplicables. Prueba a descargar un paquete donde no toca o a irte de A antes de tiempo.')}
      controls={
        <>
          <Segmented label={en ? 'Problem' : 'Problema'} value={inst} options={[{ value: 'small', label: en ? '3 locations, 2 packages' : '3 lugares, 2 paquetes' }, { value: 'big', label: en ? '4 locations, 3 packages' : '4 lugares, 3 paquetes' }]} onChange={(v) => { setInst(v); setManual([]); stepper.reset(); }} />
          <Toggle label={en ? 'Truck returns to origin' : 'El camión vuelve a su origen'} checked={back} onChange={(v) => { setBack(v); setManual([]); stepper.reset(); }} />
          <Segmented label={en ? 'Traversal' : 'Recorrido'} value={mode} options={[{ value: 'plan', label: en ? 'optimal plan' : 'plan óptimo' }, { value: 'manual', label: en ? 'choose actions' : 'elige tú' }]} onChange={(v) => { setMode(v); setManual([]); stepper.reset(); }} />
        </>
      }
      readouts={
        <>
          <Readout label="Landmarks $n$" value={String(n)} />
          <Readout label={en ? 'Accepted' : 'Aceptados'} value={String(trace.acc.size)} color={VIZ(3)} />
          <Readout label={en ? 'Needed again' : 'Hacen falta otra vez'} value={String(trace.again.size)} color={VIZ(8)} />
          <Readout label={en ? String.raw`$h_{\text{LM}} = n - \text{accepted} + \text{needed again}$` : String.raw`$h_{\text{LM}} = n - \text{aceptados} + \text{otra vez}$`} value={String(hlm)} emphasis />
          <Readout label={en ? '$h^*$ remaining' : '$h^*$ restante'} value={String(hstar)} />
          {done ? (
            <Callout tone="good">{en ? `Goal reached in ${seq.length} actions (optimum: ${opt.length}).` : `Meta alcanzada en ${seq.length} acciones (óptimo: ${opt.length}).`}</Callout>
          ) : hlm > hstar ? (
            <Callout tone="warn">
              <RichText text={en ? `$h_{\\text{LM}} = ${hlm} > h^* = ${hstar}$: the count is not admissible in general.` : `$h_{\\text{LM}} = ${hlm} > h^* = ${hstar}$: el recuento no es admisible en general.`} />
            </Callout>
          ) : null}
        </>
      }
    >
      <div ref={ref} style={{ minWidth: 0 }}>
        <svg width={width} height={mapH} viewBox={`0 0 ${width} ${mapH}`} style={{ display: 'block' }} role="img" aria-label={en ? 'Road with truck and packages' : 'Carretera con el camión y los paquetes'}>
          <line x1={r2(px(0))} x2={r2(px(places.length - 1))} y1={32} y2={32} stroke="var(--ink-3)" strokeWidth={2} />
          {places.map((l, i) => (
            <g key={l}>
              <circle cx={r2(px(i))} cy={32} r={5} fill="var(--viz-surface)" stroke="var(--ink-2)" strokeWidth={1.5} />
              <text x={r2(px(i) + 9)} y={47} textAnchor="start" style={{ font: '600 11px var(--font-sans)', fill: 'var(--ink-2)' }}>
                {l}
              </text>
            </g>
          ))}
          {truckAt >= 0 && (
            <g>
              <rect x={r2(px(truckAt) - 30)} y={3} width={60} height={20} rx={4} fill="color-mix(in srgb, var(--viz-2) 18%, var(--viz-surface))" stroke={VIZ(2)} />
              <text x={r2(px(truckAt))} y={17} textAnchor="middle" style={{ font: '700 10px var(--font-sans)', fill: 'var(--ink)' }}>
                {`t ${pk.filter((p) => p.inT).map((p) => p.name).join(' ')}`}
              </text>
            </g>
          )}
          {pk
            .filter((p) => !p.inT && p.at >= 0)
            .map((p) => {
              const same = pk.filter((q) => !q.inT && q.at === p.at);
              const j = same.indexOf(p);
              const x = px(p.at) + (j - (same.length - 1) / 2) * 24;
              return (
                <g key={p.name}>
                  <rect x={r2(x - 11)} y={56} width={22} height={14} rx={2} fill="color-mix(in srgb, var(--viz-1) 22%, var(--viz-surface))" stroke={VIZ(1)} />
                  <text x={r2(x)} y={66.5} textAnchor="middle" style={{ font: '700 9px var(--font-sans)', fill: 'var(--ink)' }}>
                    {p.name}
                  </text>
                </g>
              );
            })}
        </svg>
        <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0.35rem 0 0.1rem 0.2rem' }}>{en ? 'Landmark graph (arrow: must be achieved before)' : 'Grafo de landmarks (flecha: tiene que lograrse antes)'}</div>
        <svg width={width} height={H} viewBox={`0 0 ${width} ${H}`} style={{ display: 'block' }} role="img" aria-label={en ? 'Landmark graph and orderings' : 'Grafo de landmarks con sus órdenes'}>
          <defs>
            <marker id="lm-arrow" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
              <path d="M0 0L8 4L0 8z" fill="var(--ink-3)" />
            </marker>
          </defs>
          {LM.orders.map(([q, p], i) => {
            const a = pos.get(q)!, b = pos.get(p)!;
            const d = vertical ? `M${r2(a.x)} ${r2(a.y + nodeH / 2)}L${r2(b.x)} ${r2(b.y - nodeH / 2 - 2)}` : `M${r2(a.x + nodeW / 2)} ${r2(a.y)}L${r2(b.x - nodeW / 2 - 2)} ${r2(b.y)}`;
            return <path key={i} d={d} stroke="var(--ink-3)" strokeOpacity={0.6} strokeWidth={1} fill="none" markerEnd="url(#lm-arrow)" />;
          })}
          {LM.lms.map((l) => {
            const p = pos.get(l)!;
            const acc = trace.acc.has(l);
            const again = trace.again.has(l);
            const isGoal = task.goal.includes(l);
            const col = again ? VIZ(8) : acc ? VIZ(3) : 'var(--ink-3)';
            return (
              <g key={l}>
                <rect x={r2(p.x - nodeW / 2)} y={r2(p.y - nodeH / 2)} width={r2(nodeW)} height={nodeH} rx={nodeH / 2} fill={acc && !again ? 'color-mix(in srgb, var(--viz-3) 22%, var(--viz-surface))' : 'var(--viz-surface)'} stroke={col} strokeWidth={again || isGoal ? 2.2 : 1.3} strokeDasharray={isGoal ? undefined : again ? '4 2' : undefined} />
                <text x={r2(p.x)} y={r2(p.y + 4)} textAnchor="middle" style={{ font: `600 ${vertical ? 9.5 : 10.5}px var(--font-mono)`, fill: 'var(--ink)' }}>
                  {atomLabel(task.atoms[l])}
                </text>
              </g>
            );
          })}
        </svg>
        <div style={{ marginTop: '0.3rem' }}>
          <Legend
            items={[
              { label: en ? 'accepted' : 'aceptado', color: VIZ(3), kind: 'dot' },
              { label: en ? 'needed again' : 'hace falta otra vez', color: VIZ(8), kind: 'dot' },
              { label: en ? 'pending' : 'pendiente', color: 'var(--ink-3)', kind: 'dot' },
            ]}
          />
          <div style={{ font: '0.72rem var(--font-sans)', color: 'var(--ink-3)', marginTop: '0.15rem' }}><RichText text={en ? `Thick border: a landmark that is a goal. $h_{\\text{LM}}$ values along the traversal: ${trace.hs.join(' → ')}` : `Borde grueso: landmark que es meta. Valores de $h_{\\text{LM}}$ en el recorrido: ${trace.hs.join(' → ')}`} /></div>
        </div>
        <div style={{ marginTop: '0.5rem' }}>
          {mode === 'plan' ? (
            <>
              <div style={{ font: '0.8rem var(--font-mono)', color: 'var(--ink-2)', minHeight: '1.2rem', marginBottom: '0.25rem' }}>
                {seq.length ? `${seq.length}. ${task.actions[seq[seq.length - 1]].name}` : (en ? 'initial state' : 'estado inicial')}
              </div>
              <Player locale={locale} stepper={stepper} />
            </>
          ) : (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem', alignItems: 'center' }}>
              {applicableNow.map((a) => (
                <Button key={a.id} onClick={() => setManual([...manual, a.id])}>
                  {a.name}
                </Button>
              ))}
              <Button onClick={() => setManual(manual.slice(0, -1))} disabled={!manual.length}>
                {en ? 'Undo' : 'Deshacer'}
              </Button>
            </div>
          )}
        </div>
      </div>
    </Widget>
  );
}
