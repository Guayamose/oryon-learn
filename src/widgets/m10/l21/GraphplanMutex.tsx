import { useMemo, useState } from 'react';
import { Widget, Segmented, Readout, Callout, Player, Legend, RichText, useStepper, useWidth, useNarrow, r2, VIZ } from '@/widgets/kit';
import DATA from './graphplan-data.json';

/*
  Interactivo 1 de m10-l21: exclusiones mutuas en GraphPlan.
  Pregunta: ¿cómo descubre GraphPlan, sin buscar, que dos metas no pueden cumplirse a la vez, y por qué
  eso no basta para tener un plan?
  Los datos (niveles, exclusiones con su motivo y la traza de la extracción hacia atrás) los produce la
  clase GrafoPlan de la primera celda de la lección con estos dos problemas (graphplan-data.json).
  El lector avanza por fotogramas: expansión nivel a nivel y, cuando las metas aparecen sin exclusiones,
  la extracción hacia atrás, con sus elecciones, fracasos y conjuntos imposibles memorizados.
  Al tocar un literal o una acción se resaltan las exclusiones que tiene en su nivel, con su motivo.
*/

type Act = { n: string; noop: boolean; pre: string[]; efe: string[] };
type Nivel = { lits: string[]; mutexLits: string[][]; acts?: Act[]; mutexActs?: string[][] };
type Ev = [string, number, string[]];
type Problema = { metas: string[]; plan: string[][]; niveles: Nivel[]; traza: Ev[] };
const PROBS = DATA as unknown as Record<'tarta' | 'cena', Problema>;
type PKey = keyof typeof PROBS;

const INFO: Record<PKey, { label: string; meta: string }> = {
  tarta: { label: 'Tarta (AIMA)', meta: 'tengo ∧ comida' },
  cena: { label: 'Cena sorpresa', meta: 'cena ∧ regalo ∧ ¬basura' },
};

type Frame = { k: number; ev: Ev | null };

function frames(p: Problema): Frame[] {
  // nivel en el que se encontró el plan: el del último intento
  const intentos = p.traza.filter((e) => e[0] === 'intento').map((e) => e[1]);
  const L = Math.max(...intentos);
  const out: Frame[] = [];
  // se empieza en el nivel 1: S0, A0 y S1 ya muestran las primeras exclusiones
  for (let k = 1; k <= L; k++) {
    out.push({ k, ev: null });
    let dentro = false;
    for (const e of p.traza) {
      if (e[0] === 'intento') dentro = e[1] === k;
      if (dentro) out.push({ k, ev: e });
    }
  }
  return out;
}

const neg = (l: string) => (l.startsWith('¬') ? l.slice(1) : `¬${l}`);
const pairKey = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`);

export default function GraphplanMutex({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const wordsEn: Record<string, string> = { tengo: 'have', comida: 'eaten', basura: 'trash', manos: 'hands', silencio: 'quiet', cena: 'dinner', regalo: 'gift', Comer: 'Eat', Hornear: 'Bake', cocinar: 'cook', envolver: 'wrap', sacar: 'take out', carretilla: 'wheelbarrow', 'efectos inconsistentes': 'inconsistent effects', 'necesidades en competencia': 'competing needs', interferencia: 'interference', negación: 'negation', 'apoyo inconsistente': 'inconsistent support' };
  const showEn = (s: string): string => { if (!en) return s; if (s.startsWith('mantener ')) return `keep ${showEn(s.slice(9))}`; if (s.startsWith('¬')) return `¬${showEn(s.slice(1))}`; return wordsEn[s] ?? s; };
  const [prob, setProb] = useState<PKey>('tarta');
  const P = PROBS[prob];
  const F = useMemo(() => frames(P), [P]);
  const stepper = useStepper(F.length, { interval: 1400 });
  const fi = Math.min(stepper.step, F.length - 1);
  const fr = F[fi];
  const [sel, setSel] = useState<{ kind: 'lit' | 'act'; level: number; name: string } | null>(null);
  const [ref, width] = useWidth<HTMLDivElement>(700, 300);
  const narrow = useNarrow();

  const L = Math.max(...P.traza.filter((e) => e[0] === 'intento').map((e) => e[1]));
  const k = fr.k;
  const rows = P.niveles[L].lits; // el último nivel contiene todos los literales
  const nCols = 2 * L + 1;
  const pillW = narrow ? 52 : 84;
  const actW = narrow ? 52 : 84;
  const rowH = narrow ? 24 : 27;
  const padT = 26;
  const H = padT + rows.length * rowH + 8;
  const padX = 4;
  const colX = (c: number) => r2(padX + pillW / 2 + (c * (width - 2 * padX - pillW)) / (nCols - 1));
  const rowY = (r: number) => r2(padT + (r + 0.5) * rowH);
  const fs = narrow ? 9.5 : 11.5;

  // estado de la extracción hasta este fotograma
  const extr = useMemo(() => {
    const chosen = new Map<number, string[]>();
    const metasEn = new Map<number, string[]>();
    let fallo: { level: number; metas: string[]; memo: boolean } | null = null;
    let exito = false;
    for (let j = 0; j <= fi; j++) {
      const e = F[j].ev;
      if (!e) {
        chosen.clear(); metasEn.clear(); fallo = null;
        continue;
      }
      const [kind, lv, arg] = e;
      if (kind === 'intento') {
        chosen.clear(); metasEn.clear(); fallo = null;
        metasEn.set(lv, arg);
      } else if (kind === 'elige') {
        for (const key of [...chosen.keys()]) if (key <= lv) chosen.delete(key);
        for (const key of [...metasEn.keys()]) if (key < lv) metasEn.delete(key);
        chosen.set(lv, arg);
        const acts = P.niveles[lv - 1].acts!;
        const sub = new Set<string>();
        for (const n of arg) acts.find((a) => a.n === n)!.pre.forEach((x) => sub.add(x));
        metasEn.set(lv - 1, [...sub]);
        fallo = null;
      } else if (kind === 'falla' || kind === 'memo') {
        fallo = { level: lv, metas: arg, memo: kind === 'memo' };
      } else if (kind === 'inicial') {
        exito = true;
      }
    }
    return { chosen, metasEn, fallo, exito };
  }, [F, fi, P]);

  const lvl = P.niveles[k];
  const metasPresentes = P.metas.every((m) => lvl.lits.includes(m));
  const metasMutex = P.metas.flatMap((a, i) => P.metas.slice(i + 1).filter((b) => lvl.mutexLits.some((m) => pairKey(m[0], m[1]) === pairKey(a, b))).map((b) => `${showEn(a)} ${en ? 'and' : 'y'} ${showEn(b)}`));

  // mutex del elemento seleccionado
  const selMutex = useMemo(() => {
    if (!sel || sel.level > (sel.kind === 'lit' ? k : k - 1)) return [] as { other: string; why: string }[];
    if (sel.kind === 'lit') {
      return P.niveles[sel.level].mutexLits
        .filter((m) => m.includes(sel.name))
        .map((m) => {
          const other = m[0] === sel.name ? m[1] : m[0];
          return { other, why: other === neg(sel.name) ? 'negación' : 'apoyo inconsistente' };
        });
    }
    return (P.niveles[sel.level].mutexActs ?? []).filter((m) => m[0] === sel.name || m[1] === sel.name).map((m) => ({ other: m[0] === sel.name ? m[1] : m[0], why: m[2] }));
  }, [sel, P, k]);
  const selOthers = new Set(selMutex.map((m) => m.other));

  // posiciones de las acciones reales de cada nivel
  const actPos = (i: number) => {
    const reales = (P.niveles[i].acts ?? []).filter((a) => !a.noop);
    const n = reales.length;
    return reales.map((a, j) => {
      // centro de las filas de sus precondiciones y efectos, repartido para no solaparse
      const ys = [...a.pre, ...a.efe].map((l) => rows.indexOf(l)).filter((r) => r >= 0);
      const ideal = ys.length ? ys.reduce((s, y) => s + y, 0) / ys.length : (j * rows.length) / n;
      return { a, ideal };
    })
      .sort((p, q) => p.ideal - q.ideal)
      .map((p, j, arr) => {
        // reparto uniforme entre filas, respetando el orden ideal
        const slot = n === 1 ? p.ideal : (j * (rows.length - 1)) / Math.max(1, arr.length - 1);
        return { a: p.a, y: r2(padT + (slot + 0.5) * rowH) };
      });
  };

  const txt = (s: string) => s.replace(/^mantener /, '');
  const evText = (() => {
    const e = fr.ev;
    if (en) {
      if (!e) {
        if (k === 0) return 'Level 0: literals of the initial state (closed world).';
        if (!metasPresentes) return `Level ${k}: at least one goal is still missing.`;
        if (metasMutex.length) return `Level ${k}: all goals are present, but ${metasMutex.join(', ')} are mutually exclusive. Expand another level.`;
        return `Level ${k}: goals are present without mutual exclusion. Try extracting a plan.`;
      }
      const [kind, lv, arg] = e;
      const items = arg.map(showEn).join(', ');
      if (kind === 'intento') return `Extract from level ${lv}: goals {${items}}.`;
      if (kind === 'elige') return `Level ${lv}: choose ${items}, with no mutual exclusions. Their preconditions are the goals at level ${lv - 1}.`;
      if (kind === 'falla') return `Level ${lv}: no combination of compatible actions achieves {${items}}. Record it as a nogood at this level.`;
      if (kind === 'memo') return `Level ${lv}: {${items}} is already known impossible: discard without searching.`;
      return `Level 0: goals {${items}} hold in the initial state. Plan found.`;
    }
    if (!e) {
      if (k === 0) return 'Nivel 0: los literales del estado inicial (mundo cerrado).';
      if (!metasPresentes) return `Nivel ${k}: aún falta alguna meta.`;
      if (metasMutex.length) return `Nivel ${k}: las metas están todas, pero ${metasMutex.join(', ')} están en exclusión mutua. Hay que expandir otro nivel.`;
      return `Nivel ${k}: metas presentes y sin exclusiones entre ellas. Se intenta extraer un plan.`;
    }
    const [kind, lv, arg] = e;
    if (kind === 'intento') return `Extracción desde el nivel ${lv}: metas {${arg.join(', ')}}.`;
    if (kind === 'elige') return `Nivel ${lv}: se eligen ${arg.map((n) => (n.startsWith('mantener') ? `mantener(${txt(n)})` : n)).join(', ')}, sin exclusiones entre ellas. Sus precondiciones son las metas del nivel ${lv - 1}.`;
    if (kind === 'falla') return `Nivel ${lv}: ninguna combinación de acciones compatibles logra {${arg.join(', ')}}. Se anota como imposible (nogood) en ese nivel.`;
    if (kind === 'memo') return `Nivel ${lv}: {${arg.join(', ')}} ya se sabe imposible: se descarta sin buscar.`;
    return `Nivel 0: las metas {${arg.join(', ')}} se cumplen en el estado inicial. Plan encontrado.`;
  })();

  const reset = () => {
    setProb('tarta');
    setSel(null);
    stepper.reset();
  };

  const goalRing = (level: number, l: string) => (extr.metasEn.get(level) ?? []).includes(l);
  const failRing = (level: number, l: string) => extr.fallo && extr.fallo.level === level && extr.fallo.metas.includes(l);

  const PillLit = ({ level, l, r }: { level: number; l: string; r: number }) => {
    const x = colX(2 * level);
    const y = rowY(r);
    const isSel = sel?.kind === 'lit' && sel.level === level && sel.name === l;
    const isOther = sel?.kind === 'lit' && sel.level === level && selOthers.has(l);
    const g = goalRing(level, l);
    const f = failRing(level, l);
    const stroke = f ? VIZ(8) : g ? 'var(--accent)' : isOther ? VIZ(8) : isSel ? 'var(--ink)' : 'var(--ink-3)';
    return (
      <g style={{ cursor: 'pointer' }} role="button" tabIndex={0} aria-label={`${en ? 'Literal' : 'Literal'} ${showEn(l)}, ${en ? 'level' : 'nivel'} ${level}`} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setSel(isSel ? null : { kind: 'lit', level, name: l }); } }} onClick={() => setSel(isSel ? null : { kind: 'lit', level, name: l })}>
        <rect x={r2(x - pillW / 2)} y={r2(y - rowH / 2 + 3)} width={pillW} height={rowH - 6} rx={9} fill={g ? 'color-mix(in srgb, var(--accent) 16%, var(--surface))' : 'var(--surface)'} stroke={stroke} strokeWidth={g || f || isSel || isOther ? 2 : 1} strokeDasharray={f && extr.fallo?.memo ? '3 2' : undefined} />
        <text x={x} y={r2(y + fs / 2 - 1.5)} textAnchor="middle" style={{ font: `${l.startsWith('¬') ? 400 : 600} ${fs}px var(--font-sans)`, fill: 'var(--ink)' }}>
          {showEn(l)}
        </text>
      </g>
    );
  };

  return (
    <Widget
      locale={locale}
      layout="bottom"
      onReset={reset}
      hint={en ? 'Advance frame by frame. Select a literal or action to see its mutual exclusions at that level and why they occur.' : 'Avanza fotograma a fotograma. Toca un literal o una acción para ver con qué está en exclusión mutua en su nivel y por qué.'}
      controls={
        <>
          <Segmented label={en ? 'Problem' : 'Problema'} value={prob} options={(Object.keys(PROBS) as PKey[]).map((p) => ({ value: p, label: en ? (p === 'tarta' ? 'Cake (AIMA)' : 'Surprise dinner') : INFO[p].label }))} onChange={(v) => { setProb(v); setSel(null); stepper.reset(); }} />
          <Player locale={locale} stepper={stepper} label={(s) => `${s + 1} / ${F.length}`} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'Goal' : 'Meta'} value={en ? P.metas.map(showEn).join(' ∧ ') : INFO[prob].meta} />
          <Readout label={`${en ? 'Literals in' : 'Literales en'} $S_${k}$`} value={String(lvl.lits.length)} />
          <Readout label={`${en ? 'Mutex pairs in' : 'Pares en exclusión en'} $S_${k}$`} value={String(lvl.mutexLits.length)} />
          {k > 0 && <Readout label={`${en ? 'Actions in' : 'Acciones en'} $A_${k - 1}$`} value={`${P.niveles[k - 1].acts!.filter((a) => !a.noop).length} (+${P.niveles[k - 1].acts!.filter((a) => a.noop).length} ${en ? 'noop' : 'mant.'})`} />}
          {k > 0 && <Readout label={`${en ? 'Mutex pairs in' : 'Pares en exclusión en'} $A_${k - 1}$`} value={String(P.niveles[k - 1].mutexActs!.length)} />}
          {sel && (
            <Readout
              label={en ? `Mutexes of ${showEn(sel.name)} at level ${sel.level}` : `Exclusiones de ${sel.kind === 'lit' ? '' : 'la acción '}${txt(sel.name)}${sel.kind === 'act' && sel.name.startsWith('mantener') ? ' (mantenimiento)' : ''} en el nivel ${sel.level}`}
              value={selMutex.length ? selMutex.map((m) => en ? `${showEn(m.other)}: ${showEn(m.why)}` : `${txt(m.other)}${m.other.startsWith('mantener') ? ' (mant.)' : ''}: ${m.why}`).join('; ') : (en ? 'none' : 'ninguna')}
            />
          )}
          <Callout tone={extr.exito ? 'good' : extr.fallo || (fr.ev === null && metasMutex.length) ? 'warn' : 'info'}>
            <RichText text={evText} />
          </Callout>
          {extr.exito && <Readout label={en ? 'Extracted plan (by steps)' : 'Plan extraído (por pasos)'} value={P.plan.map((s, i) => `${i + 1}: ${s.map(showEn).join(' ∥ ')}`).join('   ')} emphasis />}
        </>
      }
    >
      <div ref={ref} style={{ minWidth: 0 }}>
        <svg width={width} height={H} viewBox={`0 0 ${width} ${H}`} style={{ display: 'block' }} role="img" aria-label={en ? `Planning graph for ${prob === 'tarta' ? 'Cake' : 'Surprise dinner'} through level ${k}` : `Grafo de planificación del problema ${INFO[prob].label} hasta el nivel ${k}`}>
          {Array.from({ length: nCols }, (_, c) => (
            <text key={c} x={colX(c)} y={14} textAnchor="middle" style={{ font: `600 ${fs}px var(--font-sans)`, fill: c <= 2 * k ? 'var(--ink-2)' : 'var(--ink-3)', opacity: c <= 2 * k - (k > 0 ? 0 : 0) ? 1 : 0.35 }}>
              {c % 2 === 0 ? `S${c / 2}` : `A${(c - 1) / 2}`}
            </text>
          ))}
          {/* aristas de los niveles de acciones ya construidos */}
          {Array.from({ length: k }, (_, i) => {
            const acts = P.niveles[i].acts!;
            const pos = actPos(i);
            const xa = colX(2 * i + 1);
            const xl = colX(2 * i);
            const xr = colX(2 * i + 2);
            const ch = extr.chosen.get(i + 1) ?? [];
            return (
              <g key={`e${i}`}>
                {acts.filter((a) => a.noop).map((a) => {
                  const l = a.pre[0];
                  const y = rowY(rows.indexOf(l));
                  const on = ch.includes(a.n);
                  const isSel = sel?.kind === 'act' && sel.level === i && sel.name === a.n;
                  const isOther = sel?.kind === 'act' && sel.level === i && selOthers.has(a.n);
                  return (
                    <g key={a.n} style={{ cursor: 'pointer' }} role="button" tabIndex={0} aria-label={`${showEn(a.n)}, ${en ? 'level' : 'nivel'} ${i}`} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setSel(isSel ? null : { kind: 'act', level: i, name: a.n }); } }} onClick={() => setSel(isSel ? null : { kind: 'act', level: i, name: a.n })}>
                      <line x1={r2(xl + pillW / 2)} x2={r2(xr - pillW / 2)} y1={y} y2={y} stroke={on ? 'var(--accent)' : isOther ? VIZ(8) : 'var(--viz-grid)'} strokeWidth={on ? 2.5 : isOther || isSel ? 2 : 1.2} strokeDasharray={on ? undefined : '4 3'} />
                      <rect x={r2(xa - 4)} y={r2(y - 4)} width={8} height={8} fill={on ? 'var(--accent)' : isOther ? VIZ(8) : 'var(--surface)'} stroke={isSel ? 'var(--ink)' : 'var(--ink-3)'} strokeWidth={1} />
                    </g>
                  );
                })}
                {pos.map(({ a, y }) => {
                  const on = ch.includes(a.n);
                  return (
                    <g key={a.n}>
                      {a.pre.map((l) => (
                        <line key={`p${l}`} x1={r2(xl + pillW / 2)} y1={rowY(rows.indexOf(l))} x2={r2(xa - actW / 2)} y2={y} stroke={on ? 'var(--accent)' : 'var(--ink-3)'} strokeWidth={on ? 2 : 1} opacity={on ? 1 : 0.7} />
                      ))}
                      {a.efe.map((l) => (
                        <line key={`f${l}`} x1={r2(xa + actW / 2)} y1={y} x2={r2(xr - pillW / 2)} y2={rowY(rows.indexOf(l))} stroke={on ? 'var(--accent)' : l.startsWith('¬') ? VIZ(2) : VIZ(3)} strokeWidth={on ? 2 : 1.2} opacity={on ? 1 : 0.8} />
                      ))}
                    </g>
                  );
                })}
              </g>
            );
          })}
          {/* arcos de exclusión entre metas (siempre) y del elemento seleccionado */}
          {Array.from({ length: k + 1 }, (_, i) =>
            P.niveles[i].mutexLits
              .filter((m) => (P.metas.includes(m[0]) && P.metas.includes(m[1])) || (sel?.kind === 'lit' && sel.level === i && m.includes(sel.name)))
              .map((m) => {
                const x = colX(2 * i) - pillW / 2;
                const y1 = rowY(rows.indexOf(m[0]));
                const y2 = rowY(rows.indexOf(m[1]));
                const bulge = Math.min(26, 8 + Math.abs(y2 - y1) / 6);
                return <path key={`m${i}${m.join()}`} d={`M${r2(x)} ${y1} C${r2(x - bulge)} ${y1} ${r2(x - bulge)} ${y2} ${r2(x)} ${y2}`} fill="none" stroke={VIZ(8)} strokeWidth={2} />;
              }),
          )}
          {/* acciones reales */}
          {Array.from({ length: k }, (_, i) =>
            actPos(i).map(({ a, y }) => {
              const xa = colX(2 * i + 1);
              const on = (extr.chosen.get(i + 1) ?? []).includes(a.n);
              const isSel = sel?.kind === 'act' && sel.level === i && sel.name === a.n;
              const isOther = sel?.kind === 'act' && sel.level === i && selOthers.has(a.n);
              return (
                <g key={`a${i}${a.n}`} style={{ cursor: 'pointer' }} role="button" tabIndex={0} aria-label={`${showEn(a.n)}, ${en ? 'level' : 'nivel'} ${i}`} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setSel(isSel ? null : { kind: 'act', level: i, name: a.n }); } }} onClick={() => setSel(isSel ? null : { kind: 'act', level: i, name: a.n })}>
                  <rect x={r2(xa - actW / 2)} y={r2(y - rowH / 2 + 2)} width={actW} height={rowH - 4} rx={3} fill={on ? 'var(--accent)' : 'var(--surface-2)'} stroke={isOther ? VIZ(8) : isSel ? 'var(--ink)' : 'var(--ink-2)'} strokeWidth={isOther || isSel ? 2 : 1.2} />
                  <text x={xa} y={r2(y + fs / 2 - 1.5)} textAnchor="middle" style={{ font: `600 ${fs}px var(--font-sans)`, fill: on ? 'var(--on-accent)' : 'var(--ink)' }}>
                    {showEn(a.n)}
                  </text>
                </g>
              );
            }),
          )}
          {/* literales */}
          {Array.from({ length: k + 1 }, (_, i) => P.niveles[i].lits.map((l) => <PillLit key={`l${i}${l}`} level={i} l={l} r={rows.indexOf(l)} />))}
        </svg>
        <div style={{ marginTop: '0.35rem' }}>
          <Legend
            items={[
              { label: en ? 'positive effect' : 'efecto positivo', color: VIZ(3), kind: 'line' },
              { label: en ? 'negative effect' : 'efecto negativo', color: VIZ(2), kind: 'line' },
              { label: en ? 'keep (no-op)' : 'mantener (no-op)', color: 'var(--ink-3)', kind: 'dash' },
              { label: en ? 'mutual exclusion' : 'exclusión mutua', color: VIZ(8), kind: 'line' },
              { label: en ? 'chosen during extraction' : 'elegida en la extracción', color: 'var(--accent)', kind: 'line' },
            ]}
          />
        </div>
      </div>
    </Widget>
  );
}
