import { useMemo, useState } from 'react';
import { Widget, Segmented, Slider, Button, Readout, Callout, Legend, ControlGroup, VIZ, r2, useWidth } from '@/widgets/kit';
import { allActions, allFluents, holdsSSA, holdsEffects, possWith, akey, fkey, BLOCKS, type Action, type Fluent } from './lib';

/*
  Interactivo 4 de m10-l19: el problema del marco.
  Pregunta: ¿qué se puede deducir del estado del mundo de bloques tras unas acciones, según cómo se axiomatice el cambio?
  El lector aplica acciones (mover(x, y), aMesa(x)) y compara tres teorías: solo axiomas de efecto (casi nada persiste:
  los fluentes no tocados quedan sin decidir y ni siquiera se pueden demostrar las precondiciones), axiomas de efecto
  más axiomas de marco explícitos, y axiomas de estado sucesor (las dos últimas deciden todo y coinciden). El contador
  usa el recuento del texto: 2·A·F axiomas de marco frente a F de estado sucesor, en esquemas y en instancias cerradas
  para n bloques (n² acciones, n² + n fluentes). Datos: holdsSSA y holdsEffects (lib.ts), las mismas funciones que la
  celda de Python de la lección.
*/

type Mode = 'efectos' | 'marco' | 'sucesor';
const POS = VIZ(3);
const NEG = VIZ(8);
const COLORS: Record<string, string> = { A: VIZ(1), B: VIZ(2), C: VIZ(5) };

const N_EFFECT = 8; // axiomas de efecto del texto (4 positivos y 4 negativos)
const A_TYPES = 2; // mover, aMesa
const F_TYPES = 3; // Sobre, EnMesa, Libre

function scene(s: Action[]) {
  // reconstruye las torres a partir de los fluentes verdaderos (estado sucesor = verdad del mundo simulado)
  const on: Record<string, string | null> = {};
  for (const x of BLOCKS) {
    on[x] = null;
    for (const y of BLOCKS) if (x !== y && holdsSSA(['Sobre', x, y], s)) on[x] = y;
  }
  const towers: string[][] = [];
  for (const x of BLOCKS)
    if (on[x] === null) {
      const t = [x];
      let top = x;
      for (;;) {
        const above = BLOCKS.find((z) => on[z] === top);
        if (!above) break;
        t.push(above);
        top = above;
      }
      towers.push(t);
    }
  return towers;
}

export default function FrameProblem({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [mode, setMode] = useState<Mode>('efectos');
  const [plan, setPlan] = useState<Action[]>([['aMesa', 'C'], ['mover', 'B', 'C']]);
  const [n, setN] = useState(3);
  const [ref, width] = useWidth<HTMLDivElement>(620, 280);
  const narrow = width < 520;

  const fl = useMemo(() => allFluents(), []);
  const value = (f: Fluent, s: Action[]): boolean | null => (mode === 'efectos' ? holdsEffects(f, s) : holdsSSA(f, s));
  const vals = fl.map((f) => value(f, plan));
  const unknown = vals.filter((v) => v === null).length;
  const prev = plan.slice(0, -1);
  const persisted = plan.length ? fl.filter((f) => holdsSSA(f, prev) === holdsSSA(f, plan)).length : 0;

  const acts = allActions();
  const real = acts.filter((a) => possWith(a, (f) => holdsSSA(f, plan)) === true);
  const provable = (a: Action) => possWith(a, (f) => value(f, plan));

  const situ = plan.reduce((acc, a) => `do(${akey(a)}, ${acc})`, 'S0');
  const towers = scene(plan);

  // recuentos (modelo explícito del texto)
  const groundA = n * n;
  const groundF = n * n + n;
  const counts = {
    efectos: { schema: N_EFFECT, ground: null as number | null },
    marco: { schema: N_EFFECT + 2 * A_TYPES * F_TYPES, ground: 2 * groundA * groundF },
    sucesor: { schema: F_TYPES, ground: groundF },
  };

  const BW = 46;
  const BH = 34;
  const SW = 300;
  const SH = 150;
  const towerX = (i: number) => r2(40 + i * 90);

  return (
    <Widget
      locale={locale}
      onReset={() => {
        setMode('efectos');
        setPlan([['aMesa', 'C'], ['mover', 'B', 'C']]);
        setN(3);
      }}
      hint={en ? 'Apply actions with the buttons and change theories. With only effect axioms, observe how many fluents remain undecided and whether preconditions can be proven.' : 'Aplica acciones con los botones y cambia de teoría. Con solo axiomas de efecto, mira cuántos fluentes quedan sin decidir y si se pueden demostrar las precondiciones.'}
      controls={
        <>
          <Segmented
            label={en ? 'Theory' : 'Teoría'}
            value={mode}
            options={[
              { value: 'efectos', label: en ? 'effects only' : 'solo efectos' },
              { value: 'marco', label: en ? 'effects + frame' : 'efectos + marco' },
              { value: 'sucesor', label: en ? 'successor state' : 'estado sucesor' },
            ]}
            onChange={setMode}
          />
          <ControlGroup title={en ? 'Actions possible in the world' : 'Acciones posibles en el mundo'}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {real.map((a) => {
                const p = provable(a);
                return (
                  <Button key={akey(a)} onClick={() => setPlan((s) => [...s, a])} title={p === true ? (en ? 'the theory proves this is possible' : 'la teoría demuestra que es posible') : (en ? 'the theory does not prove this is possible' : 'la teoría no demuestra que sea posible')}>
                    <span style={{ fontFamily: 'var(--font-mono)', fontSize: 12 }}>
                      {akey(a)}
                      {p !== true ? ' ?' : ''}
                    </span>
                  </Button>
                );
              })}
            </div>
            <div style={{ display: 'flex', gap: 6, marginTop: 6 }}>
              <Button onClick={() => setPlan((s) => s.slice(0, -1))} disabled={!plan.length}>
                {en ? 'Undo' : 'Deshacer'}
              </Button>
              <Button onClick={() => setPlan([])} disabled={!plan.length}>
                {en ? 'Return to S0' : 'Volver a S0'}
              </Button>
            </div>
          </ControlGroup>
          <Slider label={en ? 'Blocks for the count, $n$' : 'Bloques para el recuento, $n$'} value={n} min={3} max={20} step={1} onChange={setN} format={(v) => String(v)} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'Undecided fluents' : 'Fluentes sin decidir'} value={`${unknown} ${en ? 'of' : 'de'} ${fl.length}`} emphasis={unknown > 0} />
          {mode === 'marco' && plan.length > 0 && <Readout label={en ? 'Frame axiom instances in the last step' : 'Instancias de axiomas de marco en el último paso'} value={String(persisted)} />}
          {mode === 'sucesor' && plan.length > 0 && <Readout label={en ? 'Successor state instances in the last step' : 'Instancias de estado sucesor en el último paso'} value={String(fl.length)} />}
          <Readout
            label={en ? (mode === 'sucesor' ? 'Written schemas: successor state' : mode === 'marco' ? 'Written schemas: effect + frame' : 'Written schemas: effect') : (mode === 'sucesor' ? 'Esquemas escritos: estado sucesor' : mode === 'marco' ? 'Esquemas escritos: efecto + marco' : 'Esquemas escritos: efecto')}
            value={mode === 'marco' ? `${N_EFFECT} + ${2 * A_TYPES * F_TYPES} = ${counts[mode].schema}` : String(counts[mode].schema)}
          />
          {counts[mode].ground !== null && (
            <Readout label={en ? `Ground ${mode === 'marco' ? 'frame' : 'successor state'} instances, $n = ${n}$` : `Instancias cerradas ${mode === 'marco' ? 'de marco' : 'de estado sucesor'}, $n = ${n}$`} value={String(counts[mode].ground).replace(/\B(?=(\d{3})+(?!\d))/g, ' ')} />
          )}
          {mode === 'efectos' && unknown > 0 && <Callout tone="warn">{en ? 'Without frame axioms, the theory knows nothing about what the last action does not mention: it cannot even prove the preconditions of the next one (marked ?).' : 'Sin axiomas de marco, la teoría no sabe nada de lo que la última acción no menciona: ni siquiera puede demostrar las precondiciones de la siguiente (las marcadas con ?).'}</Callout>}
          {mode !== 'efectos' && <Callout tone="good">{en ? 'Everything is decided. Both complete theories give exactly the same state; the amount that must be written differs.' : 'Todo decidido. Las dos teorías completas dan exactamente el mismo estado; cambia cuánto hay que escribir.'}</Callout>}
        </>
      }
    >
      <div ref={ref} style={{ minWidth: 0 }}>
        <div style={{ font: '12px/1.45 var(--font-mono)', color: 'var(--ink-2)', background: 'var(--viz-grid)', borderRadius: 6, padding: '5px 9px', marginBottom: 8, overflowWrap: 'anywhere' }}>s = {situ}</div>
        <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 0.9fr) minmax(0, 1.1fr)', gap: 12, alignItems: 'start' }}>
          <div style={{ minWidth: 0 }}>
            <div style={{ font: '600 12px var(--font-sans)', color: 'var(--ink-2)', marginBottom: 2 }}>{en ? 'The world (simulated)' : 'El mundo (simulado)'}</div>
            <svg width="100%" viewBox={`0 0 ${SW} ${SH}`} role="img" aria-label={en ? 'Blocks world' : 'Mundo de bloques'} style={{ display: 'block', maxWidth: 360 }}>
              <line x1={10} y1={SH - 12} x2={SW - 10} y2={SH - 12} style={{ stroke: 'var(--ink-2)', strokeWidth: 2 }} />
              {towers.map((t, i) =>
                t.map((x, j) => (
                  <g key={x}>
                    <rect x={towerX(i)} y={r2(SH - 12 - (j + 1) * BH)} width={BW} height={BH - 2} rx={4} style={{ fill: COLORS[x], fillOpacity: 0.85, stroke: 'var(--ink-2)', strokeWidth: 1 }} />
                    <text x={r2(towerX(i) + BW / 2)} y={r2(SH - 12 - (j + 1) * BH + BH / 2 + 4)} textAnchor="middle" style={{ font: '700 15px var(--font-sans)', fill: 'var(--viz-surface)' }}>
                      {x}
                    </text>
                  </g>
                )),
              )}
            </svg>
          </div>
          <div style={{ minWidth: 0 }}>
            <div style={{ font: '600 12px var(--font-sans)', color: 'var(--ink-2)', marginBottom: 4 }}>{en ? 'What the theory proves in s' : 'Lo que la teoría demuestra en s'}</div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 4 }}>
              {fl.map((f, i) => {
                const v = vals[i];
                return (
                  <span key={fkey(f)} style={{ font: `600 ${narrow ? 11 : 11.5}px var(--font-mono)`, borderRadius: 5, padding: '3px 4px', textAlign: 'center', minWidth: 0, overflowWrap: 'anywhere', color: v === null ? 'var(--ink-3)' : 'var(--viz-surface)', background: v === true ? POS : v === false ? NEG : 'var(--viz-grid)' }}>
                    {v === false ? '¬' : ''}
                    {fkey(f)}
                    {v === null ? ' ?' : ''}
                  </span>
                );
              })}
            </div>
          </div>
        </div>
        <div style={{ marginTop: 8 }}>
          <Legend
            items={[
              { label: en ? 'proven true' : 'demostrado verdadero', color: POS, kind: 'dot' },
              { label: en ? 'proven false' : 'demostrado falso', color: NEG, kind: 'dot' },
              { label: en ? 'undecided' : 'sin decidir', color: 'var(--ink-3)', kind: 'dot' },
            ]}
          />
        </div>
      </div>
    </Widget>
  );
}
