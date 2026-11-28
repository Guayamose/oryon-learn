import { useMemo, useState } from 'react';
import { Widget, Segmented, Readout, Callout, Button, Legend, RichText, useWidth, useNarrow, r2, VIZ } from '@/widgets/kit';
import { PARCHE, SUSSMAN, popState, linearizations, simulate, ranks, type Order, type Threat, type PopScenario } from './lib';

/*
  Interactivo 3 de m10-l21: amenazas en un plan de orden parcial.
  Pregunta: ¿qué es una amenaza a un enlace causal y cómo se elige entre promoción y degradación?
  El plan se construye por refinamientos (botón «Siguiente refinamiento»); cuando un paso puede borrar el átomo
  de un enlace causal sin estar ordenado fuera de él, aparece la amenaza en rojo y el lector la resuelve
  añadiendo una restricción de orden. Debajo se enumeran todas las ordenaciones totales compatibles con el orden
  parcial (ordenaciones topológicas) y se ejecuta cada una desde el estado inicial: así se ve qué hace cada
  restricción. Modelo: el de lib.ts, el mismo que la celda de orden parcial de la lección.
*/

const SCEN: Record<'parche' | 'sussman', PopScenario> = { parche: PARCHE, sussman: SUSSMAN };
type SKey = keyof typeof SCEN;

const tkey = (t: Threat) => `${t.by}|${t.link.from}|${t.link.atom}|${t.link.to}`;

export default function PopThreats({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [sk, setSk] = useState<SKey>('parche');
  const sc = SCEN[sk];
  const [nev, setNev] = useState(sc.events.length);
  const [chosen, setChosen] = useState<Order[]>([]);
  const [ref, width] = useWidth<HTMLDivElement>(700, 300);
  const narrow = useNarrow();

  const st = useMemo(() => popState(sc, nev, chosen), [sc, nev, chosen]);
  const lins = useMemo(() => linearizations(st), [st]);
  const sims = useMemo(() => lins.map((o) => ({ o, r: simulate(sc, o) })), [lins, sc]);
  const nOk = sims.filter((x) => x.r.ok).length;
  const step = (id: string) => sc.steps.find((s) => s.id === id)!;
  const atomsEn: Record<string, string> = { abierto: 'port open', cerrado: 'port closed', parche: 'patch', politica: 'policy', copia: 'backup', AB: 'A on B', BC: 'B on C', AM: 'A on table', BM: 'B on table', CA: 'C on A', CM: 'C on table', lA: 'A clear', lB: 'B clear', lC: 'C clear' };
  const stepsEn: Record<string, string> = { inicio: 'Start', fin: 'Finish', abrir: 'Open', descargar: 'Download', endurecer: 'Harden', copia: 'Backup', s1: 'A→B', s2: 'B→C', s3: 'C→table' };
  const fullEn: Record<string, string> = { inicio: 'Start', fin: 'Finish', abrir: 'Open port', descargar: 'Download patch', endurecer: 'Harden', copia: 'Make backup', s1: 'Move A from table to B', s2: 'Move B from table to C', s3: 'Move C from A to table' };
  const notesEn: Record<SKey, string[]> = { parche: ['For the patch goal, add Download patch; its precondition “port open” remains open.', 'For the backup goal, add Make backup. It is unordered relative to everything: minimal commitment.', 'Harden provides policy and a closed port for Finish (the initial closed port would not suffice: Open would destroy it).', 'For “port open”, add Open port. Two threats appear: resolve them.'], sussman: ['For “A on B”, add Move A to B. “A clear” remains open: C is on A.', 'For “B on C”, add Move B to C with preconditions from Start.', 'For “A clear”, add Move C to the table.'] };
  const lab = (a: string) => en ? (atomsEn[a] ?? a) : (sc.atomLabel[a] ?? a);
  const name = (id: string) => en ? (stepsEn[id] ?? step(id).name) : step(id).name;
  const reasonText = (s: string) => {
    if (!en) return s;
    let out = s.replace('al final falta ', 'at the end missing ').replace(': falta ', ': missing ');
    for (const [id, label] of Object.entries(sc.atomLabel)) out = out.split(label).join(atomsEn[id] ?? label);
    for (const p of sc.steps) out = out.replace(`${p.name}:`, `${stepsEn[p.id] ?? p.name}:`);
    return out;
  };
  const consistent = st.reach !== null;
  const complete = nev === sc.events.length && st.open.length === 0;

  const reset = (k: SKey = sk) => {
    setNev(SCEN[k].events.length);
    setChosen([]);
  };

  const resolve = (t: Threat, how: 'prom' | 'deg') => {
    const o: Order = how === 'deg' ? [t.by, t.link.from] : [t.link.to, t.by];
    setChosen((c) => [...c, o]);
  };

  /* ---------- dibujo ---------- */
  // con un ciclo no hay rangos: se dibuja con los del plan anterior a la última elección
  const rk = st.reach ? ranks(st) : ranks(popState(sc, nev, chosen.slice(0, -1)));
  const maxR = Math.max(...[...rk.values()]);
  // cada paso intermedio tiene su propia fila (orden de inserción): así ningún enlace pasa por debajo de otra caja
  const inner = st.present.filter((s) => s !== 'inicio' && s !== 'fin');
  const nRows = Math.max(1, inner.length);
  const boxW = narrow ? 62 : 92;
  const boxH = narrow ? 26 : 30;
  const rowGap = narrow ? 44 : 50;
  const H = 16 + nRows * rowGap + 6;
  const x = (r: number) => r2(6 + boxW / 2 + (maxR === 0 ? 0 : (r * (width - 12 - boxW)) / maxR));
  const yRow = (j: number) => r2(16 + (j + 0.5) * rowGap);
  const pos = new Map<string, { x: number; y: number }>();
  for (const s of st.present) {
    const j = s === 'inicio' || s === 'fin' ? (nRows - 1) / 2 : inner.indexOf(s);
    pos.set(s, { x: x(rk.get(s)!), y: yRow(j) });
  }
  const fs = narrow ? 9.5 : 11.5;

  const curve = (a: { x: number; y: number }, b: { x: number; y: number }, bend: number) => {
    const x1 = a.x + boxW / 2;
    const x2 = b.x - boxW / 2;
    const mx = (x1 + x2) / 2;
    const my = (a.y + b.y) / 2 + bend;
    return { d: `M${r2(x1)} ${a.y} Q${r2(mx)} ${r2(my)} ${r2(x2)} ${b.y}`, mx: r2((x1 + 2 * mx + x2) / 4), my: r2((a.y + 2 * my + b.y) / 4) };
  };
  const threatened = new Set(st.threats.map((t) => `${t.link.from}|${t.link.atom}|${t.link.to}`));

  const status = (() => {
    if (en) {
      if (!consistent) return { tone: 'warn' as const, text: 'The ordering constraints form a cycle: this partial plan has no ordering. Undo the last choice and try the other.' };
      if (st.threats.length) return { tone: 'warn' as const, text: `There ${st.threats.length === 1 ? 'is one threat' : `are ${st.threats.length} threats`}: resolve ${st.threats.length === 1 ? 'it' : 'them'} before refining further.` };
      if (complete) return { tone: 'good' as const, text: `Complete plan: no open conditions or threats. All ${lins.length} compatible orderings are valid.` };
      return { tone: 'info' as const, text: notesEn[sk][nev - 1] ?? 'Empty plan: Start and Finish. Each Finish goal is an open condition.' };
    }
    if (!consistent) return { tone: 'warn' as const, text: 'Las restricciones de orden forman un ciclo: este plan parcial no tiene ninguna ordenación. Deshaz la última elección y prueba la otra.' };
    if (st.threats.length) return { tone: 'warn' as const, text: `${st.threats.length === 1 ? 'Hay una amenaza' : `Hay ${st.threats.length} amenazas`}: resuélvela${st.threats.length === 1 ? '' : 's'} antes de seguir refinando.` };
    if (complete) return { tone: 'good' as const, text: `Plan completo: sin condiciones abiertas ni amenazas. Las ${lins.length} ordenaciones compatibles son válidas.` };
    return { tone: 'info' as const, text: sc.events[nev - 1]?.note ?? 'Plan vacío: Inicio y Fin. Cada meta de Fin es una condición abierta.' };
  })();

  return (
    <Widget
      locale={locale}
      layout="bottom"
      onReset={() => reset()}
      hint={en ? 'Resolve each threat by demotion (the threatening step goes before the producer) or promotion (after the consumer). Undo removes the last constraint; arrows traverse the construction.' : 'Resuelve cada amenaza por degradación (el paso que amenaza va antes del productor) o por promoción (va después del consumidor). «Deshacer» retira la última restricción; con las flechas recorres la construcción.'}
      controls={
        <>
          <Segmented label={en ? 'Problem' : 'Problema'} value={sk} options={(Object.keys(SCEN) as SKey[]).map((k) => ({ value: k, label: en ? (k === 'parche' ? 'Patch with temporary port' : 'Sussman anomaly') : SCEN[k].label }))} onChange={(k) => { setSk(k); reset(k); }} />
          <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
            <Button onClick={() => { setNev(Math.max(0, nev - 1)); setChosen([]); }} disabled={nev === 0}>
              {en ? '← Previous refinement' : '← Refinamiento anterior'}
            </Button>
            <Button variant="primary" onClick={() => setNev(nev + 1)} disabled={nev >= sc.events.length || st.threats.length > 0 || !consistent}>
              {en ? 'Next refinement →' : 'Siguiente refinamiento →'}
            </Button>
            <Button onClick={() => setChosen((c) => c.slice(0, -1))} disabled={!chosen.length}>
              {en ? 'Undo' : 'Deshacer'}
            </Button>
          </div>
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'Steps' : 'Pasos'} value={String(st.present.length - 2)} />
          <Readout label={en ? 'Open conditions' : 'Condiciones abiertas'} value={st.open.length ? st.open.map((o) => `${lab(o.atom)} (${name(o.step)})`).join(', ') : (en ? 'none' : 'ninguna')} />
          <Readout label={en ? 'Chosen constraints' : 'Restricciones elegidas'} value={chosen.length ? chosen.map(([a, b]) => `${name(a)} < ${name(b)}`).join(', ') : (en ? 'none' : 'ninguna')} />
          <Readout label={en ? 'Valid compatible orderings' : 'Ordenaciones compatibles válidas'} value={consistent ? `${nOk} ${en ? 'of' : 'de'} ${lins.length}` : (en ? 'none (cycle)' : 'ninguna (ciclo)')} emphasis />
          <Callout tone={status.tone}>
            <RichText text={status.text} />
          </Callout>
        </>
      }
    >
      <div ref={ref} style={{ minWidth: 0 }}>
        <svg width={width} height={H} viewBox={`0 0 ${width} ${H}`} style={{ display: 'block' }} role="img" aria-label={en ? 'Partial-order plan with causal links, ordering constraints and threats' : 'Plan de orden parcial con enlaces causales, restricciones de orden y amenazas'}>
          <defs>
            <marker id="pop-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
              <path d="M0 0L10 5L0 10z" fill="var(--ink-2)" />
            </marker>
            <marker id="pop-arrow-acc" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
              <path d="M0 0L10 5L0 10z" fill="var(--accent)" />
            </marker>
          </defs>
          {/* restricciones de orden elegidas */}
          {chosen.map(([a, b], i) => {
            const pa = pos.get(a);
            const pb = pos.get(b);
            if (!pa || !pb) return null;
            const c = curve(pa, pb, 24 + 8 * i);
            return <path key={`o${i}`} d={c.d} fill="none" stroke="var(--accent)" strokeWidth={2} strokeDasharray="6 4" markerEnd="url(#pop-arrow-acc)" />;
          })}
          {/* enlaces causales */}
          {st.links.map((l, i) => {
            const pa = pos.get(l.from)!;
            const pb = pos.get(l.to)!;
            const same = st.links.filter((m) => m.from === l.from && m.to === l.to);
            const k = same.indexOf(l);
            const c = curve(pa, pb, (k - (same.length - 1) / 2) * 26);
            const thr = threatened.has(`${l.from}|${l.atom}|${l.to}`);
            return (
              <g key={`l${i}`}>
                <path d={c.d} fill="none" stroke={thr ? VIZ(8) : 'var(--ink-2)'} strokeWidth={thr ? 2.2 : 1.3} markerEnd="url(#pop-arrow)" />
                {!narrow && (
                  <text x={c.mx} y={r2(c.my - 3)} textAnchor="middle" style={{ font: `${fs - 1.5}px var(--font-sans)`, fill: thr ? VIZ(8) : 'var(--ink-2)', paintOrder: 'stroke', stroke: 'var(--surface)', strokeWidth: 3 }}>
                    {lab(l.atom)}
                  </text>
                )}
              </g>
            );
          })}
          {/* amenazas */}
          {consistent &&
            st.threats.map((t) => {
              const pa = pos.get(t.link.from)!;
              const pb = pos.get(t.link.to)!;
              const same = st.links.filter((m) => m.from === t.link.from && m.to === t.link.to);
              const c = curve(pa, pb, (same.indexOf(st.links.find((m) => m.from === t.link.from && m.to === t.link.to && m.atom === t.link.atom)!) - (same.length - 1) / 2) * 26);
              const ps = pos.get(t.by)!;
              return <line key={tkey(t)} x1={ps.x} y1={ps.y} x2={c.mx} y2={c.my} stroke={VIZ(8)} strokeWidth={1.6} strokeDasharray="3 3" />;
            })}
          {/* pasos */}
          {st.present.map((s) => {
            const p = pos.get(s)!;
            const isThreat = consistent && st.threats.some((t) => t.by === s);
            const border = s === 'inicio' || s === 'fin';
            return (
              <g key={s}>
                <rect x={r2(p.x - boxW / 2)} y={r2(p.y - boxH / 2)} width={boxW} height={boxH} rx={border ? 13 : 4} fill={border ? 'var(--surface-2)' : 'var(--surface)'} stroke={isThreat ? VIZ(8) : 'var(--ink-2)'} strokeWidth={isThreat ? 2.2 : 1.3} />
                <text x={p.x} y={r2(p.y + fs / 2 - 1.5)} textAnchor="middle" style={{ font: `600 ${fs}px var(--font-sans)`, fill: 'var(--ink)' }}>
                  {name(s)}
                </text>
                <title>{en ? (fullEn[s] ?? step(s).full) : step(s).full}</title>
              </g>
            );
          })}
        </svg>
        <div style={{ marginTop: '0.3rem' }}>
          <Legend
            items={[
              { label: en ? 'causal link (atom)' : 'enlace causal (átomo)', color: 'var(--ink-2)', kind: 'arrow' },
              { label: en ? 'chosen ordering constraint' : 'restricción de orden elegida', color: 'var(--accent)', kind: 'dash' },
              { label: en ? 'threat' : 'amenaza', color: VIZ(8), kind: 'dash' },
            ]}
          />
        </div>
        {narrow && (
          <div style={{ font: '0.74rem var(--font-sans)', color: 'var(--ink-2)', marginTop: '0.2rem' }}>
            {en ? 'Links' : 'Enlaces'}: {st.links.map((l) => `${name(l.from)}→${name(l.to)} (${lab(l.atom)})`).join('; ')}
          </div>
        )}
        <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1fr) minmax(0, 1fr)', gap: '0.5rem', marginTop: '0.5rem' }}>
          {consistent &&
          st.threats.map((t) => {
            const by = name(t.by);
            const prod = name(t.link.from);
            const cons = name(t.link.to);
            const degOk = t.link.from !== 'inicio';
            const promOk = t.link.to !== 'fin';
            return (
              <div key={tkey(t)} style={{ border: `1.5px solid ${VIZ(8)}`, borderRadius: 8, padding: '0.45rem 0.55rem', font: '0.82rem var(--font-sans)', color: 'var(--ink)', minWidth: 0 }}>
                <div style={{ marginBottom: '0.35rem' }}>
                  <b>{by}</b> {en ? 'deletes' : 'borra'} «{lab(t.link.atom)}» {en ? 'and threatens the link' : 'y amenaza el enlace'} {prod} → {cons}.
                </div>
                <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
                  <Button onClick={() => resolve(t, 'deg')} disabled={!degOk} title={degOk ? '' : (en ? 'Nothing can precede Start' : 'Nada puede ir antes del inicio')}>
                    {en ? 'Demote' : 'Degradar'}: {by} {en ? 'before' : 'antes de'} {prod}
                  </Button>
                  <Button onClick={() => resolve(t, 'prom')} disabled={!promOk} title={promOk ? '' : (en ? 'Nothing can follow Finish' : 'Nada puede ir después del fin')}>
                    {en ? 'Promote' : 'Promover'}: {by} {en ? 'after' : 'después de'} {cons}
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
        <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0.5rem 0 0.25rem' }}>{en ? 'Compatible total orderings, executed from the start' : 'Ordenaciones totales compatibles, ejecutadas desde el inicio'}</div>
        <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1fr) minmax(0, 1fr)', gap: '0.2rem 1rem', font: '0.78rem var(--font-sans)' }}>
          {consistent ? (
            sims.map(({ o, r }, i) => (
              <div key={i} style={{ minWidth: 0, color: r.ok ? 'var(--ink)' : VIZ(8) }}>
                {r.ok ? '✓' : '✗'} {o.map(name).join(' → ')}
                {!r.ok && <span style={{ color: 'var(--ink-3)' }}> ({reasonText(r.why)})</span>}
              </div>
            ))
          ) : (
            <div style={{ color: VIZ(8) }}>{en ? 'none: there is a cycle' : 'ninguna: hay un ciclo'}</div>
          )}
        </div>
      </div>
    </Widget>
  );
}
