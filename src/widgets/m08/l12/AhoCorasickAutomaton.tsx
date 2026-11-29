import AhoCorasickAutomatonEnglish from './AhoCorasickAutomaton.english';
import { useWidgetLocale } from '@/widgets/kit/locale';
import type { Locale } from '@/lib/i18n';
import { useId, useMemo, useState } from 'react';
import { Widget, Segmented, Toggle, Readout, Legend, Player, useStepper, RichText, useWidth, useNarrow } from '@/widgets/kit';
import { Field, buildAC, cleanPatterns, layoutTree, px, scanAC } from './lib';

/*
  Interactivo de m08-l12: construye un autómata de Aho-Corasick.
  Modo «Construir»: el trie y, nodo a nodo en orden BFS, el enlace de fallo (con la cadena de fallos que se recorre para hallarlo).
  Modo «Escanear»: un texto atraviesa el autómata; se ve el estado activo, los saltos de fallo y las coincidencias emitidas
  (incluidas las que son sufijo de otra, por los enlaces de salida).
*/

const PRESETS = {
  clasico: { pats: 'he, she, his, hers', text: 'ushers' },
  sast: { pats: 'eval, exec, os.system, pickle.loads', text: 'x=eval(s);os.system(c);pickle.loads(d)' },
  adn: { pats: 'ata, tata, gcat', text: 'gcatatatagcat' },
} as const;
type PresetId = keyof typeof PRESETS;
const PAL = ['var(--viz-2)', 'var(--viz-3)', 'var(--viz-5)', 'var(--viz-7)', 'var(--viz-4)', 'var(--viz-1)', 'var(--viz-6)', 'var(--viz-8)'];

function AhoCorasickAutomatonSpanish() {
  const [preset, setPreset] = useState<PresetId | 'libre'>('clasico');
  const [patSrc, setPatSrc] = useState<string>(PRESETS.clasico.pats);
  const [text, setText] = useState<string>(PRESETS.clasico.text);
  const [mode, setMode] = useState<'build' | 'scan'>('build');
  const [showFail, setShowFail] = useState(true);
  const [showOut, setShowOut] = useState(true);
  const [sel, setSel] = useState<number>(-1);
  const [wrapRef, w] = useWidth<HTMLDivElement>(560, 280);
  const narrow = useNarrow();
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');

  const pats = useMemo(() => cleanPatterns(patSrc), [patSrc]);
  const b = useMemo(() => buildAC(pats), [pats]);
  const t = text.slice(0, 40);
  const scan = useMemo(() => scanAC(b, t), [b, t]);
  const total = mode === 'build' ? b.order.length + 1 : scan.length;
  const stepper = useStepper(total, { interval: mode === 'build' ? 1100 : 800, startAtEnd: true });
  // al cambiar de datos: la construcción se muestra completa (para ver todos los enlaces); el escaneo, desde el principio
  const restart = (m: 'build' | 'scan') => {
    stepper.setPlaying(false);
    stepper.setStep(m === 'build' ? 9999 : 0);
  };
  const step = Math.min(stepper.step, total - 1);

  const nodes = b.nodes;
  const kids = useMemo(() => nodes.map((nd) => Object.keys(nd.kids).sort().map((c) => nd.kids[c])), [nodes]);
  const lay = useMemo(() => layoutTree(kids), [kids]);
  const name = (v: number) => (v === 0 ? 'ε' : nodes[v].str);

  // geometría del árbol
  const narrowish = narrow || w < 430;
  const R = narrowish || lay.maxDepth > 8 ? 9 : 11;
  const dy = Math.max(34, Math.min(narrowish ? 36 : 44, 300 / Math.max(1, lay.maxDepth)));
  const mgx = 22;
  const plotW = w - 2 * mgx;
  const top = 26;
  const treeH = top + Math.max(1, lay.maxDepth) * dy + 30;
  const X = (v: number) => px(mgx + lay.x[v] * plotW);
  const Y = (v: number) => px(top + lay.y[v] * dy);

  // estado de la animación
  const buildFrame = mode === 'build' && step > 0 ? b.order[step - 1] : -1;
  const doneSet = new Set<number>(mode === 'build' ? b.order.slice(0, step) : nodes.map((x) => x.id));
  const chain = buildFrame >= 0 ? b.chains[buildFrame] : [];
  const sf = mode === 'scan' ? scan[step] : null;
  const trail = sf ? sf.trail : [];
  const curState = sf ? sf.state : -1;

  // coincidencias emitidas hasta el fotograma actual
  const hitsSoFar = useMemo(() => {
    const out: { p: number; start: number; end: number }[] = [];
    for (let j = 1; j <= step && mode === 'scan'; j++) for (const h of scan[j].hits) out.push({ p: h.p, start: h.start, end: scan[j].pos });
    return out;
  }, [scan, step, mode]);

  // geometría del texto
  const cwT = Math.min(24, plotW / Math.max(t.length, 10));
  const fsT = Math.max(8.5, Math.min(13, cwT * 0.58));
  const yTxt = treeH + 22;
  const nHitRows = Math.min(hitsSoFar.length, 6);
  const H = mode === 'scan' ? yTxt + 30 + 6 + nHitRows * 7 + 12 : treeH + 6;

  // curvas de enlaces
  const curve = (a: number, c: number, bend: number) => {
    const x1 = X(a);
    const y1 = Y(a);
    const x2 = X(c);
    const y2 = Y(c);
    const mx = (x1 + x2) / 2;
    const my = (y1 + y2) / 2;
    const dx = x2 - x1;
    const dyy = y2 - y1;
    const len = Math.hypot(dx, dyy) || 1;
    const cx = mx + (-dyy / len) * bend * Math.min(len, 160) * 0.5;
    const cy = my + (dx / len) * bend * Math.min(len, 160) * 0.5;
    const ex = x2 - ((x2 - cx) / (Math.hypot(x2 - cx, y2 - cy) || 1)) * (R + 3.5);
    const ey = y2 - ((y2 - cy) / (Math.hypot(x2 - cx, y2 - cy) || 1)) * (R + 3.5);
    const sx = x1 + ((cx - x1) / (Math.hypot(cx - x1, cy - y1) || 1)) * R;
    const sy = y1 + ((cy - y1) / (Math.hypot(cx - x1, cy - y1) || 1)) * R;
    return `M ${px(sx)} ${px(sy)} Q ${px(cx)} ${px(cy)} ${px(ex)} ${px(ey)}`;
  };
  const bendOf = (a: number, c: number) => (X(c) >= X(a) ? -0.55 : 0.55);

  const setPresetAll = (id: PresetId) => {
    setPreset(id);
    setPatSrc(PRESETS[id].pats);
    setText(PRESETS[id].text);
    setSel(-1);
    restart(mode);
  };
  const reset = () => {
    setMode('build');
    setShowFail(true);
    setShowOut(true);
    setPresetAll('clasico');
    restart('build');
  };

  // mensajes
  const msg = (() => {
    if (pats.length === 0) return 'Escribe al menos un patrón.';
    if (mode === 'build') {
      if (step === 0) return `Trie de los ${pats.length} patrones: ${nodes.length} nodos (la raíz más como mucho la suma de las longitudes). Los enlaces de fallo se calculan por niveles, con una BFS.`;
      const v = buildFrame;
      const u = nodes[v].parent;
      const c = nodes[v].ch;
      const f = nodes[v].fail;
      const o = nodes[v].out;
      const outTxt = o >= 0 ? ` Enlace de salida: «${name(o)}» (es otro patrón que termina aquí).` : '';
      if (u === 0) return `Nodo «${name(v)}» (hijo de la raíz): su fallo es la raíz, porque una cadena de un solo carácter no tiene sufijos propios no vacíos.${outTxt}`;
      const cs = chain.map((x) => `«${name(x)}»`).join(' → ');
      return `Nodo «${name(v)}» = «${name(u)}» + «${c}». Se parte del fallo de «${name(u)}» y se sigue la cadena ${cs} hasta un nodo con hijo «${c}», o la raíz. Resultado: fallo de «${name(v)}» = «${name(f)}».${outTxt}`;
    }
    if (!sf || sf.pos < 0) return 'Estado inicial: la raíz. Pulsa siguiente para leer el primer carácter del texto.';
    const moved = trail.length >= 2 && nodes[sf.state].ch === sf.ch && nodes[sf.state].parent === trail[trail.length - 2];
    const from = trail[0];
    const parts: string[] = [];
    parts.push(`Se lee «${sf.ch}» en el estado «${name(from)}».`);
    const realHops = moved ? trail.length - 2 : trail.length - 1;
    if (realHops > 0) parts.push(`No tiene hijo «${sf.ch}»: ${realHops} salto${realHops === 1 ? '' : 's'} de fallo (${trail.slice(0, trail.length - (moved ? 1 : 0)).map((x) => '«' + name(x) + '»').join(' → ')}).`);
    parts.push(moved ? `Entra en «${name(sf.state)}».` : `Ningún nodo de la cadena tiene hijo «${sf.ch}»: queda en la raíz.`);
    if (sf.hits.length) {
      const viaOut = sf.hits.length > 1 || nodes[sf.state].pats.length === 0;
      parts.push(`Emite ${sf.hits.map((h) => `«${pats[h.p]}»`).join(' y ')}${viaOut ? ' (siguiendo la cadena de enlaces de salida)' : ''}.`);
    }
    return parts.join(' ');
  })();

  const selNode = sel >= 0 && sel < nodes.length ? nodes[sel] : null;

  return (
    <Widget
      onReset={reset}
      hint="Cambia de ejemplo o escribe tus propios patrones y texto. En «Construir», cada paso fija el enlace de fallo de un nodo; en «Escanear», el estado salta con cada carácter. Para no saturar, los fallos que van a la raíz solo se dibujan al calcularlos o recorrerlos. Haz clic en un nodo para ver sus enlaces."
      controls={
        <>
          <Segmented<'build' | 'scan'>
            label="Fase"
            value={mode}
            onChange={(v) => {
              setMode(v);
              restart(v);
            }}
            options={[
              { value: 'build', label: 'Construir' },
              { value: 'scan', label: 'Escanear' },
            ]}
          />
          <Segmented<PresetId | 'libre'>
            label="Ejemplo"
            value={preset}
            onChange={(v) => (v === 'libre' ? setPreset('libre') : setPresetAll(v))}
            options={[
              { value: 'clasico', label: 'Clásico' },
              { value: 'sast', label: 'Firmas' },
              { value: 'adn', label: 'ADN' },
              { value: 'libre', label: 'Libre' },
            ]}
          />
          {preset === 'libre' && (
            <>
              <Field label="Patrones (hasta 8, de 14 caracteres)" value={patSrc} onChange={(v) => { setPatSrc(v); restart(mode); }} maxLength={90} />
              <Field label="Texto (máx. 40)" value={text} onChange={(v) => { setText(v); restart(mode); }} maxLength={40} />
            </>
          )}
          <Toggle label="Enlaces de fallo" checked={showFail} onChange={setShowFail} color="var(--viz-7)" />
          <Toggle label="Enlaces de salida" checked={showOut} onChange={setShowOut} color="var(--viz-2)" />
        </>
      }
      readouts={
        <>
          <Readout label="Patrones" value={String(pats.length)} />
          <Readout label="Suma de longitudes $M$" value={String(pats.reduce((s, x) => s + x.length, 0))} />
          <Readout label="Nodos (≤ $M+1$)" value={String(nodes.length)} color="var(--viz-1)" />
          {mode === 'scan' && sf && (
            <>
              <Readout label="Caracteres leídos" value={String(Math.max(0, sf.pos + 1))} />
              <Readout label="Saltos de fallo" value={String(sf.hops)} color="var(--viz-7)" />
              <Readout label="Coincidencias emitidas" value={String(hitsSoFar.length)} color="var(--viz-3)" emphasis />
            </>
          )}
          {selNode && (
            <Readout label={`Nodo ${selNode.id}`} value={`«${name(selNode.id)}», fallo «${name(selNode.fail)}», salida ${selNode.out >= 0 ? '«' + name(selNode.out) + '»' : 'ninguno'}`} />
          )}
        </>
      }
    >
      <div ref={wrapRef} style={{ minWidth: 0 }}>
        <svg width={w} height={H} role="img" aria-label="Autómata de Aho-Corasick: trie con enlaces de fallo y de salida" style={{ display: 'block', maxWidth: '100%' }}>
          <defs>
            <marker id={`${uid}f`} viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
              <path d="M 0 1 L 9 5 L 0 9 z" fill="var(--viz-7)" />
            </marker>
            <marker id={`${uid}o`} viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
              <path d="M 0 1 L 9 5 L 0 9 z" fill="var(--viz-2)" />
            </marker>
            <marker id={`${uid}h`} viewBox="0 0 10 10" refX="8" refY="5" markerWidth="8" markerHeight="8" orient="auto-start-reverse">
              <path d="M 0 1 L 9 5 L 0 9 z" fill="var(--ink)" />
            </marker>
          </defs>
          {/* aristas del trie */}
          {nodes.slice(1).map((nd) => {
            const on = mode === 'scan' && !!sf && trail.length >= 2 && nd.id === trail[trail.length - 1] && nd.parent === trail[trail.length - 2] && nd.ch === sf.ch;
            return (
              <g key={`e${nd.id}`}>
                <line x1={X(nd.parent)} y1={Y(nd.parent)} x2={X(nd.id)} y2={Y(nd.id)} stroke="var(--ink-3)" strokeWidth={1.4} opacity={0.7} />
                {on && <line x1={X(nd.parent)} y1={Y(nd.parent)} x2={X(nd.id)} y2={Y(nd.id)} stroke="var(--viz-1)" strokeWidth={3.4} strokeLinecap="round" />}
                <text x={px((X(nd.parent) + X(nd.id)) / 2 + (X(nd.id) >= X(nd.parent) ? 7 : -7))} y={px((Y(nd.parent) + Y(nd.id)) / 2)} textAnchor="middle" dominantBaseline="central" style={{ font: `600 ${narrowish ? 10 : 11.5}px var(--font-mono)`, fill: 'var(--ink-2)', paintOrder: 'stroke', stroke: 'var(--viz-surface)', strokeWidth: 3.5, strokeLinejoin: 'round' }}>
                  {nd.ch}
                </text>
              </g>
            );
          })}
          {/* enlaces de salida */}
          {showOut &&
            nodes.map((nd) =>
              nd.out >= 0 && doneSet.has(nd.id) ? (
                <path key={`o${nd.id}`} d={curve(nd.id, nd.out, bendOf(nd.id, nd.out) * 0.6 + (bendOf(nd.id, nd.out) > 0 ? 0.25 : -0.25))} fill="none" stroke="var(--viz-2)" strokeWidth={1.6} strokeDasharray="1 3.5" strokeLinecap="round" markerEnd={`url(#${uid}o)`} opacity={0.95} />
              ) : null,
            )}
          {/* enlaces de fallo (los que van a la raíz solo se dibujan cuando se recorren) */}
          {showFail &&
            nodes.map((nd) =>
              nd.id > 0 && nd.fail !== 0 && doneSet.has(nd.id) ? (
                <path key={`f${nd.id}`} d={curve(nd.id, nd.fail, bendOf(nd.id, nd.fail))} fill="none" stroke="var(--viz-7)" strokeWidth={buildFrame === nd.id ? 2.6 : 1.4} strokeDasharray="5 3" markerEnd={`url(#${uid}f)`} opacity={buildFrame === nd.id ? 1 : 0.8} />
              ) : null,
            )}
          {/* saltos del fotograma de escaneo */}
          {mode === 'scan' &&
            trail.slice(0, -1).map((a, j) => {
              const c = trail[j + 1];
              if (nodes[c].parent === a && nodes[c].ch === sf?.ch && j === trail.length - 2) return null;
              return <path key={`h${j}`} d={curve(a, c, bendOf(a, c))} fill="none" stroke="var(--ink)" strokeWidth={2.4} markerEnd={`url(#${uid}h)`} />;
            })}
          {mode === 'build' && buildFrame >= 0 && nodes[buildFrame].fail === 0 && nodes[buildFrame].parent !== -1 && showFail && (
            <path d={curve(buildFrame, 0, bendOf(buildFrame, 0))} fill="none" stroke="var(--viz-7)" strokeWidth={2.4} strokeDasharray="5 3" markerEnd={`url(#${uid}f)`} />
          )}
          {/* nodos */}
          {nodes.map((nd) => {
            const x = X(nd.id);
            const y = Y(nd.id);
            const isTerm = nd.pats.length > 0;
            const isCur = mode === 'scan' ? nd.id === curState : nd.id === buildFrame;
            const inChain = mode === 'build' && chain.includes(nd.id);
            const isTarget = mode === 'build' && buildFrame >= 0 && nd.id === nodes[buildFrame].fail;
            const inTrail = mode === 'scan' && trail.includes(nd.id) && !isCur;
            const isHit = mode === 'scan' && sf && sf.hits.some((h) => nodes[nd.id].pats.includes(h.p));
            return (
              <g key={`n${nd.id}`} style={{ cursor: 'pointer' }} onClick={() => setSel(nd.id)} role="button" aria-label={`Nodo ${nd.id}, cadena ${name(nd.id)}`}>
                {isTerm && <circle cx={x} cy={y} r={R + 3.5} fill="none" stroke={isHit ? 'var(--viz-3)' : 'var(--ink-3)'} strokeWidth={isHit ? 2.6 : 1.4} />}
                <circle cx={x} cy={y} r={R} fill={isCur ? 'color-mix(in srgb, var(--viz-2) 45%, var(--viz-surface))' : isTarget ? 'color-mix(in srgb, var(--viz-3) 40%, var(--viz-surface))' : inChain || inTrail ? 'color-mix(in srgb, var(--viz-7) 22%, var(--viz-surface))' : 'var(--viz-surface)'} stroke={sel === nd.id ? 'var(--viz-1)' : isCur ? 'var(--viz-2)' : inChain ? 'var(--viz-7)' : 'var(--ink-3)'} strokeWidth={sel === nd.id || isCur ? 2.8 : 1.5} />
                <text x={x} y={y} textAnchor="middle" dominantBaseline="central" style={{ font: `700 ${narrowish ? 9 : 10.5}px var(--font-sans)`, fill: 'var(--ink)', pointerEvents: 'none' }}>
                  {nd.id}
                </text>
                {isTerm && (
                  <text x={Object.keys(nd.kids).length ? px(x - R - 7) : x} y={Object.keys(nd.kids).length ? y : px(y + R + 16)} textAnchor={Object.keys(nd.kids).length ? 'end' : 'middle'} dominantBaseline={Object.keys(nd.kids).length ? 'central' : undefined} style={{ font: `600 ${narrowish ? 9 : 10.5}px var(--font-mono)`, fill: 'var(--ink-2)' }}>
                    {nd.pats.map((p) => pats[p]).join(',')}
                  </text>
                )}
              </g>
            );
          })}
          {/* texto y coincidencias */}
          {mode === 'scan' && (
            <g>
              <text x={mgx} y={yTxt - 8} style={{ font: '600 0.74rem var(--font-sans)', fill: 'var(--ink-2)' }}>
                Texto
              </text>
              {t.split('').map((c, i) => {
                const cur = sf && i === sf.pos;
                const past = sf && i < sf.pos;
                return (
                  <g key={`c${i}`}>
                    <rect x={px(mgx + i * cwT + 0.5)} y={yTxt} width={px(cwT - 1)} height={26} rx={3} fill={cur ? 'color-mix(in srgb, var(--viz-1) 28%, var(--viz-surface))' : past ? 'var(--surface-sunken)' : 'var(--viz-surface)'} stroke={cur ? 'var(--viz-1)' : 'var(--viz-grid)'} strokeWidth={cur ? 2 : 1} />
                    <text x={px(mgx + i * cwT + cwT / 2)} y={yTxt + 13} textAnchor="middle" dominantBaseline="central" style={{ font: `600 ${fsT}px var(--font-mono)`, fill: 'var(--ink)' }}>
                      {c === ' ' ? '␣' : c}
                    </text>
                  </g>
                );
              })}
              {hitsSoFar.slice(-6).map((h, j) => (
                <g key={`h${j}`}>
                  <rect x={px(mgx + h.start * cwT + 1)} y={yTxt + 30 + j * 7} width={px((h.end - h.start + 1) * cwT - 2)} height={4} rx={2} fill={PAL[h.p % PAL.length]} />
                </g>
              ))}
            </g>
          )}
        </svg>
        <Legend
          items={[
            { label: 'arista del trie', color: 'var(--ink-3)', kind: 'line' },
            { label: 'enlace de fallo', color: 'var(--viz-7)', kind: 'dash' },
            { label: 'enlace de salida', color: 'var(--viz-2)', kind: 'dash' },
            { label: 'fin de patrón', color: 'var(--ink-3)', kind: 'dot' },
          ]}
        />
        {pats.length > 0 && total > 1 && (
          <div style={{ marginTop: '0.5rem' }}>
            <Player stepper={stepper} label={(s) => (mode === 'build' ? (s === 0 ? 'trie' : `nodo ${s} / ${total - 1}`) : s === 0 ? 'inicio' : `carácter ${s} / ${total - 1}`)} />
          </div>
        )}
        <div style={{ marginTop: '0.45rem', minHeight: '3.3em', font: '0.86rem/1.45 var(--font-sans)', color: 'var(--ink-2)' }} aria-live="polite">
          <RichText text={msg} />
          {mode === 'scan' && hitsSoFar.length > 0 && (
            <div style={{ marginTop: '0.25rem', color: 'var(--ink)' }}>
              {'Hasta ahora: '}
              {hitsSoFar.map((h, j) => (
                <span key={j} style={{ marginRight: 8, whiteSpace: 'nowrap' }}>
                  <span style={{ display: 'inline-block', width: 9, height: 9, borderRadius: 2, background: PAL[h.p % PAL.length], marginRight: 4 }} />
                  <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.82rem' }}>{`${pats[h.p]}@${h.start}`}</span>
                </span>
              ))}
            </div>
          )}
        </div>
      </div>
    </Widget>
  );
}


export default function AhoCorasickAutomaton({ locale }: { locale?: Locale } = {}) {
  const language = useWidgetLocale(locale);
  return language === 'en' ? <AhoCorasickAutomatonEnglish /> : <AhoCorasickAutomatonSpanish />;
}
