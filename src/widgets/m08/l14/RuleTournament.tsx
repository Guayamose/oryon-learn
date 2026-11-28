import { useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { Widget, Segmented, Select, Button, Readout, Legend, Player, useStepper, RichText, useWidth, useNarrow, VIZ } from '@/widgets/kit';
import { IV_PRESETS, RULES, LETTERS, bruteOpt, compatible, depthOf, greedyPick, partitionGreedy, prng, px, searchCounterexample, type Iv, type Rule } from './lib';

/*
  Interactivo 1 de m08-l14: torneo de reglas voraces.
  El lector arrastra intervalos (cuerpo para mover, extremos para estirar), elige una regla y compara el resultado del voraz
  con el óptimo calculado por fuerza bruta. «Buscar contraejemplo» lanza una búsqueda aleatoria sobre instancias pequeñas.
  Segundo modo: partición de intervalos en aulas (voraz por inicio) frente a la profundidad.
*/

const T = 20;
const MAXN = 12;
const MIN_LEN = 1;
type Mode = 'select' | 'partition';

export default function RuleTournament({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const ruleName = (id: Rule) => en ? ({ start: 'Earliest start', short: 'Shortest', conflicts: 'Fewest conflicts', finish: 'Earliest finish' } as Record<Rule, string>)[id] : RULES.find((r) => r.id === id)!.label;
  const [iv, setIv] = useState<Iv[]>(IV_PRESETS.start.iv);
  const [preset, setPreset] = useState<string>('start');
  const [rule, setRule] = useState<Rule>('start');
  const [mode, setMode] = useState<Mode>('select');
  const [sel, setSel] = useState<number | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [seed, setSeed] = useState(1);
  const [wrapRef, w] = useWidth<HTMLDivElement>(600, 280);
  const narrow = useNarrow();
  const svgRef = useRef<SVGSVGElement>(null);
  const drag = useRef<{ i: number; kind: 'move' | 'l' | 'r'; grab: number; len: number } | null>(null);

  const opt = useMemo(() => bruteOpt(iv), [iv]);
  const tourney = useMemo(() => RULES.map((r) => ({ ...r, picks: greedyPick(iv, r.id) })), [iv]);
  const picks = tourney.find((r) => r.id === rule)!.picks;
  const part = useMemo(() => partitionGreedy(iv), [iv]);
  const dep = useMemo(() => depthOf(iv), [iv]);
  const stepper = useStepper(picks.length + 1, { interval: 850, startAtEnd: true });
  const k = Math.min(stepper.step, picks.length);

  const edit = (next: Iv[]) => {
    setIv(next);
    setPreset('custom');
    setMsg(null);
    stepper.setPlaying(false);
    stepper.setStep(999);
  };
  const choosePreset = (key: string) => {
    if (key === 'custom') return;
    setPreset(key);
    setIv(IV_PRESETS[key].iv);
    setSel(null);
    setMsg(null);
    stepper.setPlaying(false);
    stepper.setStep(999);
    if (key === 'rooms') setMode('partition');
    else if (key === 'start' || key === 'short' || key === 'conflicts' || key === 'fin') {
      setMode('select');
      if (key !== 'fin') setRule(key);
    }
  };

  // ---------- geometría ----------
  const labelW = 26;
  const x0 = labelW + 6;
  const plotW = w - x0 - 22;
  const sx = plotW / T;
  const rowH = narrow ? 20 : 23;
  const axisH = 22;
  const rowsBottom = axisH + iv.length * rowH;
  const extraTop = rowsBottom + 22;
  const profileH = 54;
  const Hsvg = extraTop + (mode === 'partition' ? profileH + 24 : 2 * 38 + 4);
  const X = (t: number) => px(x0 + t * sx);

  // ---------- arrastre ----------
  const timeAt = (clientX: number) => {
    const r = svgRef.current!.getBoundingClientRect();
    return Math.round((clientX - r.left - x0) / sx);
  };
  const onDown = (e: PointerEvent, i: number, kind: 'move' | 'l' | 'r') => {
    e.preventDefault();
    svgRef.current?.setPointerCapture(e.pointerId);
    setSel(i);
    drag.current = { i, kind, grab: timeAt(e.clientX) - iv[i].s, len: iv[i].f - iv[i].s };
  };
  const onMove = (e: PointerEvent) => {
    const dg = drag.current;
    if (!dg) return;
    const t = timeAt(e.clientX);
    const cur = iv[dg.i];
    let s = cur.s;
    let f = cur.f;
    if (dg.kind === 'move') {
      s = Math.max(0, Math.min(T - dg.len, t - dg.grab));
      f = s + dg.len;
    } else if (dg.kind === 'l') s = Math.max(0, Math.min(cur.f - MIN_LEN, t));
    else f = Math.min(T, Math.max(cur.s + MIN_LEN, t));
    if (s !== cur.s || f !== cur.f) edit(iv.map((x, j) => (j === dg.i ? { s, f } : x)));
  };
  const onUp = (e: PointerEvent) => {
    drag.current = null;
    svgRef.current?.releasePointerCapture?.(e.pointerId);
  };
  const onKey = (e: KeyboardEvent, i: number) => {
    const c = iv[i];
    let s = c.s;
    let f = c.f;
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      const d = e.key === 'ArrowLeft' ? -1 : 1;
      if (e.shiftKey) f = Math.min(T, Math.max(c.s + MIN_LEN, c.f + d));
      else {
        const len = c.f - c.s;
        s = Math.max(0, Math.min(T - len, c.s + d));
        f = s + len;
      }
      e.preventDefault();
      if (s !== c.s || f !== c.f) edit(iv.map((x, j) => (j === i ? { s, f } : x)));
    } else if (e.key === 'Delete' || e.key === 'Backspace') {
      e.preventDefault();
      removeSel(i);
    }
  };

  // ---------- acciones ----------
  const add = () => {
    if (iv.length >= MAXN) return;
    const r = prng(seed * 977 + iv.length * 31);
    const len = 2 + Math.floor(r() * 5);
    const s = Math.floor(r() * (T - len));
    setSeed((x) => x + 1);
    edit([...iv, { s, f: s + len }]);
    setSel(iv.length);
  };
  const removeSel = (i: number | null = sel) => {
    if (i === null || iv.length <= 1) return;
    edit(iv.filter((_, j) => j !== i));
    setSel(null);
  };
  const search = () => {
    const trials = rule === 'conflicts' ? 30000 : 40000;
    const { found, tried } = searchCounterexample(rule, seed, trials);
    setSeed((x) => x + 1);
    const name = ruleName(rule).toLowerCase();
    if (found) {
      setIv(found);
      setPreset('custom');
      setSel(null);
      stepper.setPlaying(false);
      stepper.setStep(999);
      setMsg((en ? `Counterexample for «${name}» after ${tried} random instances: ${found.length} intervals.` : `Contraejemplo para «${name}» tras ${tried} instancias aleatorias: ${found.length} intervalos.`));
    } else {
      setMsg(
        rule === 'conflicts'
          ? (en ? `No counterexample for «${name}» in ${tried} random instances, yet the rule is incorrect (load its counterexample): it fails so rarely that random search can miss it. Press again.` : `Ningún contraejemplo para «${name}» en ${tried} instancias aleatorias, y aun así la regla es incorrecta (carga su instancia de contraejemplo): falla tan rara vez que una búsqueda al azar puede no dar con ello. Pulsa otra vez.`)
          : (en ? `No counterexample for «${name}» in ${tried} random instances of up to 7 intervals. This proves nothing, but is expected of a correct rule: the proof is in the text.` : `Ningún contraejemplo para «${name}» en ${tried} instancias aleatorias de hasta 7 intervalos. Eso no demuestra nada, pero es lo que cabe esperar de una regla correcta: la prueba está en el texto.`),
      );
    }
  };
  const randomInstance = () => {
    const r = prng(seed * 7919);
    const n = 6 + Math.floor(r() * 4);
    const next: Iv[] = Array.from({ length: n }, () => {
      const len = 2 + Math.floor(r() * 6);
      const s = Math.floor(r() * (T - len));
      return { s, f: s + len };
    });
    setSeed((x) => x + 1);
    setSel(null);
    edit(next);
  };
  const reset = () => {
    choosePreset('start');
    setMode('select');
    setRule('start');
    setSeed(1);
  };

  // ---------- estado visible ----------
  const shown = picks.slice(0, k);
  const pickedSet = new Set(shown);
  const discarded = new Set<number>();
  iv.forEach((a, i) => {
    if (!pickedSet.has(i) && shown.some((p) => !compatible(a, iv[p]))) discarded.add(i);
  });
  const optSet = new Set(opt);
  const finished = k === picks.length;
  const ruleLabel = ruleName(rule);
  const gap = opt.length - picks.length;

  const rowColor = (i: number) => (mode === 'partition' ? VIZ((part.room[i] % 8) + 1) : VIZ(1));

  // perfil de profundidad por franja entera
  const profile = Array.from({ length: T }, (_, t) => iv.filter((x) => x.s <= t && t < x.f).length);
  const maxProfile = Math.max(1, ...profile);

  return (
    <Widget
      locale={locale}
      onReset={reset}
      hint={en ? "Drag an interval to move it and its ends to resize it (keyboard: arrows, and Shift + arrow for the end). Choose a rule and compare with the optimum; try the counterexample button." : "Arrastra un intervalo para moverlo y sus extremos para estirarlo (con teclado: flechas, y Mayús + flecha para el final). Elige una regla y compara con el óptimo; prueba el botón de contraejemplo."}
      controls={
        <>
          <Segmented<Mode>
            label={en ? "Problem" : "Problema"}
            value={mode}
            onChange={(m) => {
              setMode(m);
              setMsg(null);
            }}
            options={[
              { value: 'select', label: en ? 'Select the maximum' : 'Elegir el máximo' },
              { value: 'partition', label: en ? 'Assign rooms' : 'Repartir en aulas' },
            ]}
          />
          <Select
            label={en ? "Instance" : "Instancia"}
            value={preset}
            onChange={choosePreset}
            options={[
              ...(preset === 'custom' ? [{ value: 'custom', label: en ? 'Custom' : 'Personalizada' }] : []),
              ...Object.entries(IV_PRESETS).map(([key, p]) => ({ value: key, label: en ? ({ start: 'Earliest start fails', short: 'Shortest fails', conflicts: 'Fewest conflicts fails', fin: 'Dense instance', rooms: 'For assigning rooms' } as Record<string, string>)[key] : p.label })),
            ]}
          />
          <Button onClick={add} disabled={iv.length >= MAXN}>
            {en ? 'Add interval' : 'Añadir intervalo'}
          </Button>
          <Button onClick={() => removeSel()} disabled={sel === null || iv.length <= 1} title={en ? "Remove the selected interval (click its row)" : "Quita el intervalo elegido (clic en su fila)"}>
            {en ? 'Remove selected' : 'Quitar el elegido'}
          </Button>
          <Button onClick={randomInstance}>{en ? 'Random instance' : 'Instancia aleatoria'}</Button>
          {mode === 'select' && (
            <Button variant="primary" onClick={search} title={en ? "Randomly search for a small instance where the chosen rule misses the optimum" : "Busca al azar una instancia pequeña donde la regla elegida no alcance el óptimo"}>
              {en ? `Find counterexample to “${ruleLabel}”` : `Buscar contraejemplo a «${ruleLabel}»`}
            </Button>
          )}
        </>
      }
      readouts={
        mode === 'select' ? (
          <>
            <Readout label={en ? "Intervals $n$" : "Intervalos $n$"} value={String(iv.length)} />
            <Readout label={en ? `Rule “${ruleLabel}”` : `Regla «${ruleLabel}»`} value={`${picks.length}`} color={VIZ(1)} emphasis />
            <Readout label={en ? "Optimum (brute force)" : "Óptimo (fuerza bruta)"} value={`${opt.length}`} color={VIZ(3)} />
            <Readout label={en ? "Verdict" : "Veredicto"} value={gap === 0 ? (en ? 'reaches optimum' : 'alcanza el óptimo') : (en ? `loses ${gap}` : `pierde ${gap}`)} color={gap === 0 ? undefined : VIZ(8)} />
          </>
        ) : (
          <>
            <Readout label={en ? "Intervals $n$" : "Intervalos $n$"} value={String(iv.length)} />
            <Readout label={en ? "Greedy rooms" : "Aulas del voraz"} value={String(part.rooms)} color={VIZ(1)} emphasis />
            <Readout label={en ? "Depth $d$" : "Profundidad $d$"} value={String(dep.depth)} color={VIZ(8)} />
            <Readout label={en ? "Rooms $-$ depth" : "Aulas $-$ profundidad"} value={String(part.rooms - dep.depth)} />
          </>
        )
      }
    >
      <div ref={wrapRef} style={{ minWidth: 0 }}>
        <svg
          ref={svgRef}
          width={w}
          height={Hsvg}
          role="group"
          aria-label={en ? "Intervals on a timeline with the greedy rule and optimum results" : "Intervalos sobre una línea temporal, con el resultado de la regla voraz y del óptimo"}
          style={{ display: 'block', maxWidth: '100%', userSelect: 'none' }}
          onPointerMove={onMove}
          onPointerUp={onUp}
          onPointerCancel={onUp}
        >
          {/* eje */}
          {Array.from({ length: T / 2 + 1 }, (_, j) => j * 2).map((t) => (
            <g key={`ax${t}`}>
              <line x1={X(t)} x2={X(t)} y1={axisH - 6} y2={rowsBottom} stroke="var(--viz-grid)" strokeWidth={t % 10 === 0 ? 1.4 : 1} />
              <text x={X(t)} y={12} textAnchor="middle" style={{ font: '500 10px var(--font-sans)', fill: 'var(--ink-3)' }}>
                {t}
              </text>
            </g>
          ))}
          {/* filas */}
          {iv.map((a, i) => {
            const y = axisH + i * rowH;
            const isPicked = pickedSet.has(i);
            const isDisc = discarded.has(i) && mode === 'select';
            const isSel = sel === i;
            const order = shown.indexOf(i);
            const fill = mode === 'partition' ? `color-mix(in srgb, ${rowColor(i)} 55%, var(--viz-surface))` : isPicked ? `color-mix(in srgb, ${VIZ(1)} 55%, var(--viz-surface))` : 'var(--surface-2)';
            const stroke = mode === 'partition' ? rowColor(i) : isPicked ? VIZ(1) : 'var(--ink-3)';
            const bw = Math.max(4, (a.f - a.s) * sx);
            return (
              <g key={`r${i}`} opacity={isDisc ? 0.4 : 1}>
                {isSel && <rect x={0} y={y + 1} width={w} height={rowH - 2} rx={5} fill="var(--accent-soft)" />}
                <text
                  x={labelW - 2}
                  y={y + rowH / 2}
                  textAnchor="end"
                  dominantBaseline="central"
                  onClick={() => setSel(i)}
                  style={{ font: `${isSel ? 700 : 500} 12px var(--font-sans)`, fill: isSel ? 'var(--accent-strong)' : 'var(--ink-2)', cursor: 'pointer' }}
                >
                  {LETTERS[i]}
                </text>
                <g
                  tabIndex={0}
                  role="button"
                  aria-label={en ? `Interval ${LETTERS[i]} from ${a.s} to ${a.f}` : `Intervalo ${LETTERS[i]} de ${a.s} a ${a.f}`}
                  onKeyDown={(e) => onKey(e, i)}
                  onFocus={() => setSel(i)}
                  style={{ cursor: 'grab', outline: 'none' }}
                >
                  <rect
                    x={X(a.s)}
                    y={y + 3}
                    width={px(bw)}
                    height={rowH - 6}
                    rx={5}
                    fill={fill}
                    stroke={stroke}
                    strokeWidth={isSel ? 2.6 : isPicked || mode === 'partition' ? 2 : 1.3}
                    strokeDasharray={isDisc ? '4 3' : undefined}
                    onPointerDown={(e) => onDown(e, i, 'move')}
                    style={{ touchAction: 'none' }}
                  />
                  <rect x={X(a.s) - 4} y={y + 3} width={9} height={rowH - 6} fill="transparent" style={{ cursor: 'ew-resize', touchAction: 'none' }} onPointerDown={(e) => onDown(e, i, 'l')} />
                  <rect x={X(a.f) - 5} y={y + 3} width={9} height={rowH - 6} fill="transparent" style={{ cursor: 'ew-resize', touchAction: 'none' }} onPointerDown={(e) => onDown(e, i, 'r')} />
                  {isSel && (
                    <>
                      <circle cx={X(a.s)} cy={y + rowH / 2} r={4} fill="var(--viz-surface)" stroke="var(--accent-strong)" strokeWidth={2} pointerEvents="none" />
                      <circle cx={X(a.f)} cy={y + rowH / 2} r={4} fill="var(--viz-surface)" stroke="var(--accent-strong)" strokeWidth={2} pointerEvents="none" />
                    </>
                  )}
                  {mode === 'select' && isPicked && order >= 0 && bw > 14 && (
                    <text x={X(a.s) + bw / 2} y={y + rowH / 2} textAnchor="middle" dominantBaseline="central" pointerEvents="none" style={{ font: '700 11px var(--font-sans)', fill: 'var(--ink)' }}>
                      {order + 1}
                    </text>
                  )}
                  {mode === 'partition' && bw > 14 && (
                    <text x={X(a.s) + bw / 2} y={y + rowH / 2} textAnchor="middle" dominantBaseline="central" pointerEvents="none" style={{ font: '700 10.5px var(--font-sans)', fill: 'var(--ink)' }}>
                      {part.opener[part.room[i]] === i ? `${en ? 'room' : 'aula'} ${part.room[i] + 1}` : part.room[i] + 1}
                    </text>
                  )}
                </g>
                {mode === 'select' && optSet.has(i) && <circle cx={w - 10} cy={y + rowH / 2} r={4.5} fill={VIZ(3)} stroke="var(--viz-surface)" strokeWidth={1.2} />}
              </g>
            );
          })}

          {mode === 'select' ? (
            <>
              {[
                { name: en ? 'Rule' : 'Regla', set: shown, color: VIZ(1) },
                { name: en ? 'Optimum' : 'Óptimo', set: opt, color: VIZ(3) },
              ].map((lane, li) => {
                const y = extraTop + li * 38;
                return (
                  <g key={lane.name}>
                    <line x1={x0} x2={x0 + plotW} y1={y + 11} y2={y + 11} stroke="var(--viz-grid)" strokeWidth={1} />
                    <text x={labelW + 2} y={y - 5} style={{ font: '600 10.5px var(--font-sans)', fill: 'var(--ink-2)' }}>
                      {`${lane.name}: ${lane.set.length}`}
                    </text>
                    {lane.set.map((i) => (
                      <rect key={i} x={X(iv[i].s)} y={y + 3} width={px(Math.max(3, (iv[i].f - iv[i].s) * sx - 1.5))} height={16} rx={4} fill={`color-mix(in srgb, ${lane.color} 55%, var(--viz-surface))`} stroke={lane.color} strokeWidth={1.8} />
                    ))}
                    {lane.set.map((i) => (
                      <text key={`l${i}`} x={X((iv[i].s + iv[i].f) / 2)} y={y + 11.5} textAnchor="middle" dominantBaseline="central" style={{ font: '700 10.5px var(--font-sans)', fill: 'var(--ink)' }}>
                        {LETTERS[i]}
                      </text>
                    ))}
                  </g>
                );
              })}
            </>
          ) : (
            <g>
              <text x={labelW + 2} y={extraTop - 1} style={{ font: '600 10.5px var(--font-sans)', fill: 'var(--ink-2)' }}>
                {en ? `Intervals active at each time (maximum: ${dep.depth})` : `Intervalos abiertos en cada instante (máximo: ${dep.depth})`}
              </text>
              {profile.map((c, t) => {
                const h = (c / maxProfile) * profileH;
                const peak = c === dep.depth;
                return <rect key={t} x={X(t) + 0.5} y={px(extraTop + 6 + profileH - h)} width={px(sx - 1)} height={px(h)} rx={2} fill={peak ? `color-mix(in srgb, ${VIZ(8)} 55%, var(--viz-surface))` : 'var(--surface-3)'} stroke={peak ? VIZ(8) : 'var(--ink-3)'} strokeWidth={peak ? 1.6 : 1} />;
              })}
              {profile.map((c, t) =>
                c > 0 && sx > 17 ? (
                  <text key={`n${t}`} x={X(t) + sx / 2} y={extraTop + 6 + profileH + 12} textAnchor="middle" style={{ font: '500 10px var(--font-sans)', fill: 'var(--ink-3)' }}>
                    {c}
                  </text>
                ) : null,
              )}
            </g>
          )}
        </svg>

        {mode === 'select' && (
          <div role="radiogroup" aria-label={en ? "Greedy rule" : "Regla voraz"} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(128px, 1fr))', gap: '0.4rem', marginTop: '0.4rem' }}>
            {tourney.map((r) => {
              const ok = r.picks.length === opt.length;
              const on = r.id === rule;
              return (
                <button
                  key={r.id}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  onClick={() => {
                    setRule(r.id);
                    setMsg(null);
                    stepper.setPlaying(false);
                    stepper.setStep(999);
                  }}
                  style={{
                    minWidth: 0,
                    textAlign: 'left',
                    padding: '0.4rem 0.55rem',
                    borderRadius: 8,
                    cursor: 'pointer',
                    border: `${on ? 2 : 1}px solid ${on ? 'var(--accent-strong)' : 'var(--viz-axis)'}`,
                    background: on ? 'var(--accent-soft)' : 'var(--surface)',
                    color: 'var(--ink)',
                    font: '0.8rem/1.25 var(--font-sans)',
                  }}
                >
                  <span style={{ display: 'block', fontWeight: 600 }}>{ruleName(r.id)}</span>
                  <span style={{ color: ok ? 'var(--ink-2)' : VIZ(8), fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}>
                    {ok ? '✓' : '✗'} {r.picks.length} {en ? 'of' : 'de'} {opt.length}
                  </span>
                </button>
              );
            })}
          </div>
        )}
        {mode === 'select' && (
          <div style={{ marginTop: '0.5rem' }}>
            <Player locale={locale} stepper={stepper} label={(s) => en ? `${Math.min(s, picks.length)} selected` : `${Math.min(s, picks.length)} ${Math.min(s, picks.length) === 1 ? 'elegido' : 'elegidos'}`} />
          </div>
        )}
        <Legend
          items={
            mode === 'select'
              ? [
                  { label: en ? 'chosen by rule (number = order)' : 'elegido por la regla (número = orden)', color: VIZ(1), kind: 'area' },
                  { label: en ? 'discarded due to conflict' : 'descartado por conflicto', color: 'var(--ink-3)', kind: 'dash' },
                  { label: en ? 'belongs to an optimum' : 'pertenece a un óptimo', color: VIZ(3), kind: 'dot' },
                ]
              : [
                  { label: en ? 'assigned room' : 'aula asignada', color: VIZ(1), kind: 'area' },
                  { label: en ? 'times of maximum depth' : 'instantes de profundidad máxima', color: VIZ(8), kind: 'area' },
                ]
          }
        />
        <div style={{ marginTop: '0.35rem', minHeight: '2.7em', font: '0.86rem/1.45 var(--font-sans)', color: 'var(--ink-2)' }} aria-live="polite">
          <RichText
            text={
              msg ??
              (mode === 'partition'
                ? part.rooms === dep.depth
                  ? (en ? `Greedy uses ${part.rooms} rooms and the depth is ${dep.depth}: they coincide, and each time of maximum depth requires that many rooms, so no better solution exists.` : `El voraz usa ${part.rooms} aulas y la profundidad es ${dep.depth}: coinciden, y como cada instante de profundidad máxima exige tantas aulas, no se puede hacer mejor.`)
                  : (en ? `Greedy uses ${part.rooms} rooms and the depth is ${dep.depth}.` : `El voraz usa ${part.rooms} aulas y la profundidad es ${dep.depth}.`)
                : finished
                  ? gap === 0
                    ? rule === 'finish'
                      ? (en ? `«${ruleLabel}» selects ${picks.length} ${picks.length === 1 ? 'interval' : 'intervals'} and the optimum is ${opt.length}. This rule always succeeds (the proof is in the text): moving the intervals will not make it fail.` : `«${ruleLabel}» elige ${picks.length} ${picks.length === 1 ? 'intervalo' : 'intervalos'} y el óptimo es ${opt.length}. Esta regla acierta siempre (la demostración está en el texto): por mucho que muevas los intervalos, no la harás fallar.`)
                      : (en ? `«${ruleLabel}» selects ${picks.length} ${picks.length === 1 ? 'interval' : 'intervals'} and the optimum is ${opt.length}. It succeeds on this instance: move intervals until it fails, or press the counterexample button.` : `«${ruleLabel}» elige ${picks.length} ${picks.length === 1 ? 'intervalo' : 'intervalos'} y el óptimo es ${opt.length}. En esta instancia acierta: mueve los intervalos hasta que falle, o pulsa el botón de contraejemplo.`)
                    : (en ? `«${ruleLabel}» selects ${picks.length} ${picks.length === 1 ? 'interval' : 'intervals'} but a schedule exists with ${opt.length}: the rule is not correct.` : `«${ruleLabel}» elige ${picks.length} ${picks.length === 1 ? 'intervalo' : 'intervalos'} pero existe una planificación de ${opt.length}: la regla no es correcta.`)
                  : (en ? 'Step by step: the rule chooses an interval and discards (dashed) all intervals that conflict with it.' : 'Paso a paso: la regla elige un intervalo y descarta (trazo discontinuo) todos los que chocan con él.'))
            }
          />
        </div>
      </div>
    </Widget>
  );
}
