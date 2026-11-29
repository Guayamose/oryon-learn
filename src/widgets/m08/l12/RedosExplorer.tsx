import RedosExplorerEnglish from './RedosExplorer.english';
import { useWidgetLocale } from '@/widgets/kit/locale';
import type { Locale } from '@/lib/i18n';
import { useMemo, useState } from 'react';
import { Widget, Slider, Select, Readout, Legend, RichText, useWidth, num } from '@/widgets/kit';
import { Field, backtrack, buildNFA, costCurve, layoutTree, parseRegex, px, simulateNFA } from './lib';

/*
  Interactivo de m08-l12: explorador de ReDoS (con intención defensiva: ver por qué un motor con retroceso se dispara y por qué la simulación del NFA no).
  Panel A: árbol de intentos del motor con retroceso (la profundidad es el número de caracteres consumidos).
  Panel B: la simulación del NFA, con el conjunto de estados activos tras cada carácter.
  Panel C: pasos de cada motor en función de n, en escala logarítmica.
  Es un motor didáctico (visitas a pares estado-posición) con coincidencia completa de la entrada; los motores reales difieren en constantes, no en el fenómeno.
*/

const CAP = 300000;
const NMAX = 24;
const TREE_CAP = 700;

const PRESETS = [
  { value: '(a+)+b', label: '(a+)+b · exponencial' },
  { value: '(a|aa)+b', label: '(a|aa)+b · exponencial (Fibonacci)' },
  { value: '(a*)*b', label: '(a*)*b · exponencial' },
  { value: 'a*a*a*b', label: 'a*a*a*b · polinómica (n³)' },
  { value: 'a+b', label: 'a+b · lineal (reescritura segura)' },
  { value: '(a|b)*abb', label: '(a|b)*abb · lineal' },
];

function RedosExplorerSpanish() {
  const [re, setRe] = useState('(a+)+b');
  const [unit, setUnit] = useState('a');
  const [suffix, setSuffix] = useState('');
  const [n, setN] = useState(7);
  const [wrapRef, w] = useWidth<HTMLDivElement>(560, 280);

  const parsed = useMemo(() => parseRegex(re), [re]);
  const nfa = useMemo(() => (parsed.ast ? buildNFA(parsed.ast) : null), [parsed]);
  const u = unit.slice(0, 4) || 'a';
  const suf = suffix.slice(0, 8);
  const input = u.repeat(n) + suf;

  const bt = useMemo(() => (nfa ? backtrack(nfa, input, CAP, TREE_CAP) : null), [nfa, input]);
  const sim = useMemo(() => (nfa ? simulateNFA(nfa, input) : null), [nfa, input]);
  const curve = useMemo(() => (nfa ? costCurve(nfa, u, suf, NMAX, CAP) : null), [nfa, u, suf]);

  const tree = bt?.tree ?? null;
  const lay = useMemo(() => {
    if (!tree) return null;
    const kids: number[][] = tree.parent.map(() => []);
    for (let i = 1; i < tree.parent.length; i++) kids[tree.parent[i]].push(i);
    return layoutTree(kids);
  }, [tree]);

  const reset = () => {
    setRe('(a+)+b');
    setUnit('a');
    setSuffix('');
    setN(7);
  };

  // geometría común
  const mg = { l: 14, r: 14 };
  const plotW = w - mg.l - mg.r;

  // Panel A
  const hA = 190;
  const levels = tree ? Math.max(...tree.pos) + 0.6 : 1;
  const dyA = (hA - 44) / Math.max(1, levels);
  const nLeaves = lay ? lay.leaves : 1;
  const rA = Math.max(1.2, Math.min(5, (plotW / Math.max(1, nLeaves)) * 0.42));
  const TX = (i: number) => px(mg.l + (lay as NonNullable<typeof lay>).x[i] * plotW);
  const TY = (i: number) => px(30 + ((tree as NonNullable<typeof tree>).pos[i] + (tree!.kind[i] === 'fail' ? 0.45 : 0)) * dyA);

  // Panel B
  const rows = nfa ? nfa.states.filter((s) => s.kind !== 'split') : [];
  const cols = input.length + 1;
  const labW = 62;
  const cwB = Math.min(24, (plotW - labW) / Math.max(1, cols));
  const rhB = 16;
  const topB = 18;
  const hB = topB + 16 + rows.length * rhB + 8;

  // Panel C
  const hC = 170;
  const cm = { l: 44, r: 12, t: 14, b: 30 };
  const ymaxLog = Math.log10(CAP) + 0.25;
  const CX = (k: number) => px(cm.l + ((k - 1) / (NMAX - 1)) * (w - cm.l - cm.r));
  const CY = (v: number) => px(cm.t + (1 - Math.log10(Math.max(1, v)) / ymaxLog) * (hC - cm.t - cm.b));

  const total = hA + hB + hC + 30;
  const ratio = (() => {
    if (!curve) return null;
    const ok = curve.bt.filter((p) => !p.capped && p.steps > 0);
    if (ok.length < 2) return null;
    const a = ok[ok.length - 1];
    const b = ok[ok.length - 2];
    return a.n === b.n + 1 ? a.steps / b.steps : null;
  })();
  const btLabel = bt ? (bt.capped ? `≥ ${num(CAP, 0)} (cortado)` : num(bt.steps, 0)) : 'n/d';
  const growth = ratio === null ? 'n/d' : `×${num(ratio, 2)}`;
  const verdict = bt && sim ? (sim.accepted ? 'acepta' : 'rechaza') : 'n/d';

  const shown = input.length > 26 ? input.slice(0, 26) + '…' : input;
  const growthTxt = ratio !== null && ratio > 1.6 ? ` Cada carácter añadido multiplica el trabajo por ≈ ${num(ratio, 2)}: crecimiento exponencial.` : '';
  const msg = parsed.error
    ? `Expresión no válida: ${parsed.error}. Sintaxis admitida: literales, ., [clases], ( ), |, *, + y ?.`
    : bt && sim
      ? bt.capped
        ? `El motor con retroceso no ha terminado con «${shown}» tras ${num(CAP, 0)} visitas (estado, posición): el motor didáctico se corta en ese tope. La simulación del NFA ${sim.accepted ? 'acepta' : 'rechaza'} tras examinar ${num(sim.ops, 0)} estados, con a lo sumo ${rows.length} activos a la vez.${growthTxt}`
        : `El motor con retroceso ${sim.accepted ? 'acepta' : 'rechaza'} «${shown}» tras ${num(bt.steps, 0)} visitas (estado, posición); la simulación del NFA, tras examinar ${num(sim.ops, 0)} estados, con a lo sumo ${rows.length} activos a la vez.${growthTxt}`
      : '';

  return (
    <Widget
      onReset={reset}
      hint="Prueba (a+)+b con n creciente: el árbol se duplica por cada carácter mientras el NFA suma una constante. Luego escribe a+b, que acepta el mismo lenguaje, y compara. Con sufijo «b» la entrada se acepta y el retroceso acierta a la primera."
      controls={
        <>
          <Select<string> label="Expresión de ejemplo" value={PRESETS.some((p) => p.value === re) ? re : 'custom'} onChange={(v) => v !== 'custom' && setRe(v)} options={[...PRESETS, ...(PRESETS.some((p) => p.value === re) ? [] : [{ value: 'custom', label: 'personalizada' }])]} />
          <Field label="Expresión regular" value={re} onChange={setRe} maxLength={30} />
          <Slider label="Repeticiones $n$" value={n} min={1} max={NMAX} step={1} onChange={setN} format={(v) => String(v)} color="var(--viz-1)" />
          <Field label="Unidad repetida" value={unit} onChange={setUnit} maxLength={4} />
          <Field label="Sufijo (por ejemplo b)" value={suffix} onChange={setSuffix} maxLength={8} />
        </>
      }
      readouts={
        <>
          <Readout label="Estados del NFA" value={nfa ? String(nfa.states.length) : 'n/d'} />
          <Readout label="Retroceso: visitas" value={btLabel} color="var(--viz-8)" emphasis />
          <Readout label="NFA: estados examinados" value={sim ? num(sim.ops, 0) : 'n/d'} color="var(--viz-1)" emphasis />
          <Readout label="Crecimiento por carácter" value={growth} color="var(--viz-5)" />
          <Readout label="Resultado" value={verdict} />
        </>
      }
    >
      <div ref={wrapRef} style={{ minWidth: 0 }}>
        {nfa && bt && sim && tree && lay ? (
          <svg width={w} height={total} role="img" aria-label="Árbol de retroceso, estados activos del NFA y curvas de coste" style={{ display: 'block', maxWidth: '100%' }}>
            {/* Panel A */}
            <text x={mg.l} y={13} style={{ font: '600 0.74rem var(--font-sans)', fill: 'var(--ink-2)' }}>
              A. Árbol de intentos del retroceso{tree.truncated ? ` (primeros ${TREE_CAP} nodos)` : ` (${tree.parent.length} nodos)`}
            </text>
            {w >= 560 && (
              <text x={w - mg.r} y={13} textAnchor="end" style={{ font: '10px var(--font-sans)', fill: 'var(--ink-3)' }}>
                profundidad = caracteres consumidos
              </text>
            )}
            {tree.parent.slice(1).map((par, k) => {
              const i = k + 1;
              return <line key={`l${i}`} x1={TX(par)} y1={TY(par)} x2={TX(i)} y2={TY(i)} stroke={tree.kind[i] === 'fail' ? 'var(--viz-8)' : 'var(--ink-3)'} strokeWidth={tree.kind[i] === 'fail' ? 0.8 : 1} opacity={tree.kind[i] === 'fail' ? 0.55 : 0.6} />;
            })}
            {tree.parent.map((_, i) => (
              <circle key={`d${i}`} cx={TX(i)} cy={TY(i)} r={tree.kind[i] === 'ok' || tree.kind[i] === 'root' ? rA * 0.8 : rA} fill={tree.kind[i] === 'match' ? 'var(--viz-3)' : tree.kind[i] === 'fail' ? 'var(--viz-8)' : 'var(--viz-1)'} opacity={tree.kind[i] === 'ok' ? 0.75 : 1} />
            ))}

            {/* Panel B */}
            <g transform={`translate(0, ${hA + 14})`}>
              <text x={mg.l} y={0} style={{ font: '600 0.74rem var(--font-sans)', fill: 'var(--ink-2)' }}>
                B. Simulación del NFA: estados activos tras cada carácter
              </text>
              {input.split('').map((c, i) => (
                <text key={`h${i}`} x={px(mg.l + labW + (i + 1.5) * cwB)} y={topB + 8} textAnchor="middle" style={{ font: `600 ${Math.min(11, cwB * 0.6 + 2)}px var(--font-mono)`, fill: 'var(--ink-2)' }}>
                  {c}
                </text>
              ))}
              {rows.map((s, r) => (
                <g key={`r${s.id}`}>
                  <text x={mg.l + labW - 6} y={topB + 16 + r * rhB + rhB / 2} textAnchor="end" dominantBaseline="central" style={{ font: '600 10px var(--font-mono)', fill: 'var(--ink-2)' }}>
                    {s.kind === 'match' ? '✓ fin' : `q${s.id} ${s.label}`}
                  </text>
                  {sim.sets.map((set, c) => {
                    const on = set.includes(s.id);
                    const accept = on && s.kind === 'match' && c === cols - 1;
                    return <rect key={`x${c}`} x={px(mg.l + labW + c * cwB + 0.5)} y={topB + 16 + r * rhB + 1} width={px(cwB - 1)} height={rhB - 2} rx={2} fill={accept ? 'var(--viz-3)' : on ? 'color-mix(in srgb, var(--viz-1) 62%, var(--viz-surface))' : 'var(--surface-sunken)'} />;
                  })}
                </g>
              ))}
            </g>

            {/* Panel C */}
            <g transform={`translate(0, ${hA + hB + 26})`}>
              <text x={mg.l} y={0} style={{ font: '600 0.74rem var(--font-sans)', fill: 'var(--ink-2)' }}>
                C. Pasos según n (escala logarítmica)
              </text>
              {[1, 10, 100, 1000, 10000, 100000].map((v) => (
                <g key={`t${v}`}>
                  <line x1={cm.l} y1={CY(v) + 4} x2={w - cm.r} y2={CY(v) + 4} stroke="var(--viz-grid)" strokeWidth={1} />
                  <text x={cm.l - 6} y={CY(v) + 4} textAnchor="end" dominantBaseline="central" style={{ font: '9.5px var(--font-sans)', fill: 'var(--ink-3)' }}>
                    {v === 1 ? '1' : v >= 1000 ? `10${'⁰¹²³⁴⁵⁶⁷⁸⁹'[Math.round(Math.log10(v))]}` : String(v)}
                  </text>
                </g>
              ))}
              <line x1={cm.l} y1={CY(CAP) + 4} x2={w - cm.r} y2={CY(CAP) + 4} stroke="var(--viz-8)" strokeWidth={1} strokeDasharray="4 3" />
              <text x={w - cm.r} y={CY(CAP) - 2} textAnchor="end" style={{ font: '9.5px var(--font-sans)', fill: 'var(--viz-8)' }}>
                tope del motor didáctico
              </text>
              {[1, 6, 12, 18, 24].map((k) => (
                <text key={`k${k}`} x={CX(k)} y={hC - 10} textAnchor="middle" style={{ font: '10px var(--font-sans)', fill: 'var(--ink-3)' }}>
                  {k}
                </text>
              ))}
              <text x={px(cm.l + (w - cm.l - cm.r) / 2)} y={hC + 4} textAnchor="middle" style={{ font: '10px var(--font-sans)', fill: 'var(--ink-3)' }}>
                n (repeticiones de la unidad)
              </text>
              <polyline points={curve!.bt.map((p) => `${CX(p.n)},${CY(p.steps) + 4}`).join(' ')} fill="none" stroke="var(--viz-8)" strokeWidth={2} />
              {curve!.bt.map((p) => (
                <circle key={`b${p.n}`} cx={CX(p.n)} cy={CY(p.steps) + 4} r={p.n === n ? 4.5 : 2.6} fill={p.capped ? 'var(--viz-surface)' : 'var(--viz-8)'} stroke="var(--viz-8)" strokeWidth={1.4} />
              ))}
              <polyline points={curve!.sim.map((p) => `${CX(p.n)},${CY(p.ops) + 4}`).join(' ')} fill="none" stroke="var(--viz-1)" strokeWidth={2} />
              {curve!.sim.map((p) => (
                <circle key={`s${p.n}`} cx={CX(p.n)} cy={CY(p.ops) + 4} r={p.n === n ? 4.5 : 2.6} fill="var(--viz-1)" />
              ))}
              <line x1={CX(n)} y1={cm.t} x2={CX(n)} y2={hC - cm.b + 4} stroke="var(--ink-3)" strokeWidth={1} strokeDasharray="2 3" />
            </g>
          </svg>
        ) : (
          <div style={{ padding: '2rem 0.5rem', font: '0.9rem var(--font-sans)', color: 'var(--ink-3)', minHeight: 200 }}>{parsed.error ? 'Corrige la expresión para ver los motores.' : ''}</div>
        )}
        <Legend
          items={[
            { label: 'consume un carácter', color: 'var(--viz-1)', kind: 'dot' },
            { label: 'intento fallido', color: 'var(--viz-8)', kind: 'dot' },
            { label: 'aceptación', color: 'var(--viz-3)', kind: 'dot' },
            { label: 'retroceso (visitas)', color: 'var(--viz-8)', kind: 'line' },
            { label: 'NFA (estados examinados)', color: 'var(--viz-1)', kind: 'line' },
          ]}
        />
        <div style={{ marginTop: '0.45rem', minHeight: '3.4em', font: '0.86rem/1.45 var(--font-sans)', color: 'var(--ink-2)' }} aria-live="polite">
          <RichText text={msg} />
        </div>
      </div>
    </Widget>
  );
}


export default function RedosExplorer({ locale }: { locale?: Locale } = {}) {
  const language = useWidgetLocale(locale);
  return language === 'en' ? <RedosExplorerEnglish /> : <RedosExplorerSpanish />;
}
