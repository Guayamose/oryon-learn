import { useEffect, useMemo, useState } from 'react';
import { Widget, Slider, Button, Readout, Legend, Player, useStepper, RichText, LineChart, useWidth, useNarrow, num, rng } from '@/widgets/kit';
import { levelFromU, px, simulateSkip, skipBound, skipSearch } from './lib';

/*
  Interactivo 2 de m08-l09: búsqueda en una skip list.
  Cada nodo guarda una uniforme fija u y su nivel es 1 + ⌊ln u / ln p⌋ (inversión de la geométrica), así que al mover p
  los niveles cambian de forma monótona y se ve cómo crecen o menguan las torres. La búsqueda se anima paso a paso
  (avances a la derecha y bajadas) y, debajo, el compromiso entre punteros por clave y pasos esperados en función de p,
  con la cota log_{1/p} n / p + 1/(1 − p) y la media medida en listas de 4096 claves.
*/

const CAP = 9;
const N_SIM = 4096;

function makeList(seed: number, n: number) {
  const g = rng(seed);
  const pool = Array.from({ length: 97 }, (_, i) => i + 2);
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(g.uniform() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  const keys = pool.slice(0, n).sort((a, b) => a - b);
  const us = keys.map(() => 1 - g.uniform());
  return { keys, us };
}

export default function SkipListSearch({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const nVis = narrow ? 11 : 16;
  const [seed, setSeed] = useState(5);
  const [p, setP] = useState(0.5);
  const [target, setTarget] = useState(61);
  const [wrapRef, w] = useWidth<HTMLDivElement>(560, 280);

  const { keys, us } = useMemo(() => makeList(seed, nVis), [seed, nVis]);
  const lv = useMemo(() => us.map((u) => levelFromU(u, p, CAP)), [us, p]);
  const search = useMemo(() => skipSearch(keys, lv, target), [keys, lv, target]);
  const stepper = useStepper(search.steps.length, { interval: 700, startAtEnd: true });
  const { setStep, setPlaying } = stepper;
  // al cambiar p, la clave o la lista, se muestra el camino completo (la animación se pide con el botón)
  useEffect(() => {
    setPlaying(false);
    setStep(search.steps.length - 1);
  }, [search, setStep, setPlaying]);
  const step = Math.min(stepper.step, search.steps.length - 1);
  const cur = search.steps[step];
  const done = step === search.steps.length - 1;

  // simulación solo en el cliente: listas de 4096 claves por cada p, media de todas las búsquedas.
  // Con p grande la altura varía mucho de una lista a otra, así que se promedian más listas (8 hasta p = 0.5, 8/(1 − p) después).
  const [sims, setSims] = useState<{ p: number; steps: number }[] | null>(null);
  useEffect(() => {
    const out: { p: number; steps: number }[] = [];
    for (let k = 2; k <= 16; k++) {
      const pp = k / 20;
      const g = rng(100 + k);
      const reps = pp <= 0.5 ? 8 : Math.ceil(8 / (1 - pp));
      let s = 0;
      for (let rep = 0; rep < reps; rep++) s += simulateSkip(N_SIM, pp, g.uniform).steps / reps;
      out.push({ p: pp, steps: s });
    }
    setSims(out);
  }, []);

  const ptrs = lv.reduce((a, b) => a + b, 0);
  const H = search.H;
  const rights = search.steps.slice(0, step + 1).filter((s) => s.kind === 'right').length;
  const downs = search.steps.slice(0, step + 1).filter((s) => s.kind === 'down').length;

  // ---------- geometría ----------
  const m = { l: 6, r: 6 };
  const cols = keys.length + 2;
  const cw = (w - m.l - m.r) / cols;
  const box = Math.min(narrow ? 22 : 30, cw * 0.72);
  const rowH = narrow ? 22 : 26;
  const maxL = Math.max(H, 3);
  const top = 22;
  const baseY = top + (maxL - 1) * rowH + box / 2;
  const Hsvg = px(baseY + box / 2 + 24);
  const colX = (pos: number) => px(m.l + (pos + 1.5) * cw); // pos = −1 cabecera, n = NIL
  const levY = (L: number) => px(baseY - (L - 1) * rowH);

  // camino recorrido hasta el paso actual
  const pathPts = search.steps.slice(0, step + 1).map((s) => [colX(s.pos), levY(s.level)] as const);
  const pathD = pathPts.map(([x, y], i) => `${i ? 'L' : 'M'}${x},${y}`).join('');
  const visitedCols = new Set(search.steps.slice(0, step + 1).map((s) => s.pos));

  const nextAt = (pos: number, L: number) => {
    for (let j = pos + 1; j < keys.length; j++) if (lv[j] >= L) return j;
    return keys.length;
  };

  let msg: string;
  if (cur.kind === 'start') msg = en ? `Search for ${target}: start at the header on the highest level (${H}).` : `Buscar ${target}: se empieza en la cabecera, en el nivel más alto (${H}).`;
  else if (cur.kind === 'right') msg = en ? `Level ${cur.level}: the next key is ${cur.cmp} < ${target}, so move right.` : `Nivel ${cur.level}: el siguiente es ${cur.cmp} < ${target}, así que avanzamos a la derecha.`;
  else if (cur.kind === 'down') msg = en ? `The next key at that level is ${cur.cmp ?? '+∞'} ≥ ${target}: descend to level ${cur.level}.` : `El siguiente en ese nivel es ${cur.cmp ?? '+∞'} ≥ ${target}: bajamos al nivel ${cur.level}.`;
  else {
    const tally = en ? `${search.rights} right ${search.rights === 1 ? 'move' : 'moves'} and ${search.downs} ${search.downs === 1 ? 'descent' : 'descents'}` : `${search.rights} ${search.rights === 1 ? 'avance' : 'avances'} y ${search.downs} ${search.downs === 1 ? 'bajada' : 'bajadas'}`;
    msg = search.found ? (en ? `Level 1: the next key is ${target}. Found with ${tally}.` : `Nivel 1: el siguiente es ${target}. Encontrada con ${tally}.`) : (en ? `Level 1: the next key is ${cur.cmp ?? '+∞'} > ${target}. The key is absent; ${tally}.` : `Nivel 1: el siguiente es ${cur.cmp ?? '+∞'} > ${target}. La clave no está; ${tally}.`);
  }

  const txt = { fontFamily: 'var(--font-sans)', fontSize: narrow ? 9.5 : 11, fill: 'var(--ink-3)', fontVariantNumeric: 'tabular-nums' as const };
  const theory = Array.from({ length: 141 }, (_, i) => {
    const pp = 0.1 + i * 0.005;
    return [pp, skipBound(N_SIM, pp)] as [number, number];
  });
  const nearest = sims ? sims.reduce((a, b) => (Math.abs(b.p - p) < Math.abs(a.p - p) ? b : a)) : null;
  const ptrCurve = Array.from({ length: 71 }, (_, i) => {
    const pp = 0.1 + i * 0.01;
    return [pp, 1 / (1 - pp)] as [number, number];
  });

  return (
    <Widget
      locale={locale}
      onReset={() => {
        setSeed(5);
        setP(0.5);
        setTarget(61);
      }}
      hint={en ? "With small $p$, towers are low and the search moves far horizontally; with large $p$, there are many levels and pointers. The minimum number of steps is near $p = 1/e$, but the curve is very flat: $p = 1/4$ costs the same as $p = 1/2$ with one third fewer pointers." : "Con $p$ pequeño las torres son bajas y la búsqueda avanza mucho en horizontal; con $p$ grande hay muchos niveles y muchos punteros. El mínimo de pasos está cerca de $p = 1/e$, pero la curva es muy plana: $p = 1/4$ cuesta lo mismo que $p = 1/2$ con un tercio menos de punteros."}
      controls={
        <>
          <Slider label={en ? "Promotion $p$" : "Promoción $p$"} value={p} min={0.1} max={0.8} step={0.01} onChange={setP} format={(v) => num(v, 2)} color="var(--viz-2)" />
          <Slider label={en ? "Search key" : "Clave buscada"} value={target} min={1} max={99} step={1} onChange={setTarget} format={(v) => String(v)} color="var(--viz-5)" />
          <Button
            variant="primary"
            onClick={() => {
              stepper.setStep(0);
              stepper.setPlaying(true);
            }}
          >
            {en ? 'Animate search' : 'Animar la búsqueda'}
          </Button>
          <Button onClick={() => setSeed((s) => s + 1)}>{en ? 'Another skip list' : 'Otra skip list'}</Button>
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Height $H$" : "Altura $H$"} value={String(H)} />
          <Readout label={en ? "Pointers (expected)" : "Punteros (esperados)"} value={`${ptrs} (${num(keys.length / (1 - p), 1)})`} color="var(--viz-3)" />
          <Readout label={en ? "Right moves + descents" : "Avances + bajadas"} value={`${rights} + ${downs} = ${rights + downs}`} color="var(--viz-5)" emphasis />
          <Readout label={en ? "Step bound, $n$ = 4096" : "Cota de pasos, $n$ = 4096"} value={num(skipBound(N_SIM, p), 1)} />
          <Readout label={nearest ? `${en ? 'Measured' : 'Medido'}, $p$ = ${num(nearest.p, 2)}` : (en ? 'Measured' : 'Medido')} value={nearest ? num(nearest.steps, 1) : '·'} color="var(--viz-1)" />
        </>
      }
    >
      <div ref={wrapRef} style={{ minWidth: 0 }}>
        <svg width={w} height={Hsvg} role="img" aria-label={en ? "Skip list with levels and staircase search path" : "Skip list con sus niveles y el camino de búsqueda en escalera"} style={{ display: 'block', maxWidth: '100%' }}>
          <defs>
            <marker id="skl-arrow" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="6" markerHeight="6" orient="auto">
              <path d="M0,0 L8,4 L0,8 z" fill="var(--ink-3)" />
            </marker>
          </defs>
          {/* etiquetas de nivel */}
          <text x={px(colX(-1) - box / 2)} y={px(levY(H) - box / 2 - 4)} style={{ ...txt, fontSize: 9 }}>
            {`${en ? 'level' : 'nivel'} ${H}`}
          </text>
          {/* punteros */}
          {[-1, ...keys.map((_, i) => i)].map((pos) => {
            const top = pos < 0 ? H : lv[pos];
            return Array.from({ length: top }, (_, i) => i + 1).map((L) => {
              const j = nextAt(pos, L);
              const x1 = px(colX(pos) + box / 2);
              const x2 = px(colX(j) - box / 2 - 1);
              return <line key={`p${pos}-${L}`} x1={x1} x2={x2} y1={levY(L)} y2={levY(L)} stroke="var(--ink-3)" strokeWidth={1} opacity={0.75} markerEnd="url(#skl-arrow)" />;
            });
          })}
          {/* camino de búsqueda */}
          <path d={pathD} fill="none" stroke="var(--viz-5)" strokeWidth={4} strokeLinejoin="round" strokeLinecap="round" opacity={0.55} />
          {/* torres */}
          {[-1, ...keys.map((_, i) => i), keys.length].map((pos) => {
            const isHead = pos < 0;
            const isNil = pos === keys.length;
            const top = isHead || isNil ? H : lv[pos];
            const k = !isHead && !isNil ? keys[pos] : null;
            const hit = k !== null && k === target && done && search.found;
            const visited = visitedCols.has(pos);
            return (
              <g key={`t${pos}`}>
                {Array.from({ length: top }, (_, i) => i + 1).map((L) => (
                  <rect
                    key={L}
                    x={px(colX(pos) - box / 2)}
                    y={px(levY(L) - box / 2 + 2)}
                    width={px(box)}
                    height={px(box - 4)}
                    rx={3}
                    fill={hit ? 'color-mix(in srgb, var(--viz-3) 45%, var(--viz-surface))' : isHead || isNil ? 'var(--surface-sunken)' : visited ? 'color-mix(in srgb, var(--viz-5) 22%, var(--viz-surface))' : 'var(--viz-surface)'}
                    stroke={L === cur.level && pos === cur.pos ? 'var(--viz-5)' : 'var(--ink-3)'}
                    strokeWidth={L === cur.level && pos === cur.pos ? 2.6 : 1}
                  />
                ))}
                {lv[pos] === CAP && !isHead && !isNil && (
                  <text x={colX(pos)} y={px(levY(top) - box / 2 - 3)} textAnchor="middle" style={{ ...txt, fontSize: 9 }}>
                    ⋮
                  </text>
                )}
                <text x={colX(pos)} y={px(baseY + box / 2 + 13)} textAnchor="middle" style={{ ...txt, fontWeight: k === target ? 700 : 400, fill: k === target ? 'var(--ink)' : 'var(--ink-3)' }}>
                  {isHead ? '−∞' : isNil ? '+∞' : k}
                </text>
              </g>
            );
          })}
        </svg>
        <Legend
          items={[
            { label: en ? 'search path (staircase)' : 'camino de búsqueda (escalera)', color: 'var(--viz-5)', kind: 'line' },
            { label: en ? 'current position (outline)' : 'posición actual (borde)', color: 'var(--viz-5)', kind: 'line' },
            { label: en ? 'key found' : 'clave encontrada', color: 'var(--viz-3)', kind: 'area' },
          ]}
        />
        <Player locale={locale} stepper={stepper} label={(s) => `${en ? 'step' : 'paso'} ${s + 1} / ${search.steps.length}`} />
        <div style={{ marginTop: '0.45rem', minHeight: '2.9em', font: '0.86rem/1.45 var(--font-sans)', color: 'var(--ink-2)' }} aria-live="polite">
          <RichText text={msg} />
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1.25fr) minmax(0, 1fr)', gap: '0.75rem', marginTop: '0.6rem' }}>
          <div style={{ minWidth: 0 }}>
            <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', marginBottom: 2 }}>{en ? 'Search steps, n = 4096' : 'Pasos de búsqueda, n = 4096'}</div>
            <LineChart
              height={narrow ? 190 : 210}
              marker={p}
              x={{ label: 'p', domain: [0.1, 0.8] }}
              y={{ label: en ? 'steps' : 'pasos', domain: [0, 60] }}
              series={[
                { name: en ? 'bound $L/p + 1/(1-p)$' : 'cota $L/p + 1/(1-p)$', points: theory, color: 'var(--ink-2)', dashed: true },
                ...(sims ? [{ name: en ? 'measured mean' : 'media medida', points: sims.map((s) => [s.p, s.steps] as [number, number]), color: 'var(--viz-1)' }] : []),
              ]}
            />
          </div>
          <div style={{ minWidth: 0 }}>
            <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', marginBottom: 2 }}>{en ? 'Pointers per key' : 'Punteros por clave'}</div>
            <LineChart height={narrow ? 190 : 210} marker={p} x={{ label: 'p', domain: [0.1, 0.8] }} y={{ label: en ? 'pointers' : 'punteros', domain: [0, 6] }} series={[{ name: '$1/(1-p)$', points: ptrCurve, color: 'var(--viz-3)' }]} />
          </div>
        </div>
      </div>
    </Widget>
  );
}
