import { useEffect, useMemo, useState } from 'react';
import { Widget, Slider, Select, Button, Readout, Callout, RichText, LineChart, Player, useStepper, useWidth, ControlGroup } from '@/widgets/kit';
import { makeTrace, parseTrace, simulate, phaseStarts, harmonic, num, px, type PolicyId, type TraceKind } from './lib';

/*
  Interactivo 2 de m08-l25: carrera de políticas de caché.
  Pregunta: ¿qué política de desalojo falla menos, y cuánto se aleja cada una del óptimo que conoce el futuro?
  Cinco cachés (LRU, FIFO, LFU, marcado aleatorio y Belady) sirven la misma traza en paralelo. Cada fila marca los fallos
  de una política; las líneas verticales separan las fases de k páginas distintas que usan las demostraciones. Abajo, el
  contenido de cada caché en el instante elegido, con la información que usa cada política para decidir, y los fallos
  acumulados. El bucle de k + 1 páginas hace fallar a LRU y FIFO en cada acceso; el escaneo hunde a LRU y no a LFU; la
  traza uniforme hace que todas se parezcan. El deslizador h da a Belady una caché menor (aumento de recursos).
*/

const POLICIES: { id: PolicyId; label: string; color: string }[] = [
  { id: 'LRU', label: 'LRU', color: 'var(--viz-1)' },
  { id: 'FIFO', label: 'FIFO', color: 'var(--viz-2)' },
  { id: 'LFU', label: 'LFU', color: 'var(--viz-7)' },
  { id: 'MARK', label: 'Marcado', color: 'var(--viz-3)' },
  { id: 'OPT', label: 'Belady', color: 'var(--ink-2)' },
];

const KINDS: { value: TraceKind; label: string }[] = [
  { value: 'loop', label: 'Bucle de k + 1 páginas' },
  { value: 'scan', label: 'Conjunto caliente y escaneos' },
  { value: 'zipf', label: 'Zipf (popularidad 1/i)' },
  { value: 'uniform', label: 'Uniforme sobre 2k páginas' },
  { value: 'custom', label: 'Personalizada' },
];

const txt = { fontFamily: 'var(--font-sans)', fontSize: 10.5, fill: 'var(--viz-text)', fontVariantNumeric: 'tabular-nums' as const };

export default function CacheRace() {
  const [kind, setKind] = useState<TraceKind>('loop');
  const [k, setK] = useState(4);
  const [h, setH] = useState(4);
  const [n, setN] = useState(40);
  const [seed, setSeed] = useState(3);
  const [custom, setCustom] = useState('1 2 3 4 1 2 5 1 2 3 4 5');
  const [ref, W] = useWidth<HTMLDivElement>(600, 280);

  const trace = useMemo(() => (kind === 'custom' ? parseTrace(custom) : makeTrace(kind, n, k, seed)), [kind, custom, n, k, seed]);
  const T = trace.length;
  const hh = Math.min(h, k);
  const runs = useMemo(
    () => POLICIES.map((P) => simulate(P.id, trace, P.id === 'OPT' ? hh : k, seed * 31 + 1)),
    [trace, k, hh, seed],
  );
  const phases = useMemo(() => phaseStarts(trace, k), [trace, k]);

  const stepper = useStepper(T + 1, { interval: 380, startAtEnd: true });
  useEffect(() => {
    stepper.setPlaying(false);
    stepper.setStep(T);
  }, [T, kind, k, seed, custom]); // eslint-disable-line react-hooks/exhaustive-deps
  const t = Math.min(stepper.step, T); // número de peticiones servidas

  const missesAt = (i: number) => (t === 0 ? 0 : runs[i][t - 1].misses);
  const optM = missesAt(4);
  const finalMiss = runs.map((r) => (r.length ? r[r.length - 1].misses : 0));

  // ---------- geometría ----------
  const narrow = W < 460;
  const labelW = narrow ? 50 : 62;
  const gridW = W - labelW - 4;
  const cw = gridW / Math.max(T, 1);
  const rowH = narrow ? 13 : 15;
  const top = 18;
  const traceH = 17;
  const yRow = (i: number) => top + traceH + 4 + i * (rowH + 3);
  const gridBottom = yRow(POLICIES.length) + 2;
  const xc = (j: number) => labelW + j * cw;

  // estado de las cachés en el instante t
  const slotW = Math.max(22, Math.min(46, (W - labelW - (narrow ? 64 : 96)) / k));
  const stateTop = gridBottom + 30;
  const stateRow = narrow ? 34 : 36;
  const H = stateTop + POLICIES.length * stateRow + 4;
  const cur = t > 0 ? runs.map((r) => r[t - 1]) : null;

  const series = POLICIES.map((P, i) => ({
    name: P.id === 'OPT' && hh < k ? `Belady (h = ${hh})` : P.label,
    color: P.color,
    dashed: P.id === 'OPT',
    points: [[0, 0] as [number, number], ...runs[i].map((s, j) => [j + 1, s.misses] as [number, number])],
  }));

  const Hk = harmonic(k);
  const lruBound = k / (k - hh + 1);
  const status = (() => {
    if (kind === 'loop')
      return { tone: 'warn' as const, text: `Con $k + 1 = ${k + 1}$ páginas en bucle, la página pedida es siempre la que LRU y FIFO acaban de desalojar: fallan en todos los accesos. ${hh === k ? 'Belady desaloja la que se usará más tarde y falla una vez cada $k$ peticiones.' : `Belady, con solo $h = ${hh}$ ranuras, falla más, y el cociente de LRU con él queda por debajo de la cota $k/(k - h + 1)$, a la que se acerca al alargar la traza.`}` };
    if (kind === 'scan') return { tone: 'info' as const, text: 'Cada escaneo de páginas que no se repiten expulsa de LRU todo el conjunto caliente. LFU protege las páginas frecuentes y solo sacrifica una ranura.' };
    if (kind === 'uniform') return { tone: 'info' as const, text: 'Con peticiones uniformes no hay nada que aprender del pasado: las cuatro políticas online se parecen mucho. Una traza así no sirve para compararlas.' };
    if (kind === 'zipf') return { tone: 'info' as const, text: 'Con popularidad muy desigual, todas aciertan con las páginas populares y el cociente con Belady queda muy por debajo de la cota del peor caso.' };
    return { tone: 'info' as const, text: 'Traza propia: escribe números separados por espacios. La de ejemplo es la clásica anomalía de Belady para FIFO: prueba k = 3 y k = 4.' };
  })();

  return (
    <Widget
      onReset={() => {
        setKind('loop');
        setK(4);
        setH(4);
        setN(40);
        setSeed(3);
      }}
      hint="Cambia de traza y compara los fallos. Recorre el tiempo con el reproductor para ver qué guarda cada caché y por qué desaloja lo que desaloja."
      controls={
        <>
          <Select label="Traza" value={kind} options={KINDS} onChange={(v) => setKind(v)} />
          <Slider label="Tamaño de caché $k$" value={k} min={2} max={8} step={1} onChange={(v) => { setK(v); setH(hh === k ? v : Math.min(hh, v)); }} format={(v) => String(v)} />
          <Slider label="Caché de Belady $h$" value={hh} min={1} max={k} step={1} onChange={setH} format={(v) => String(v)} color="var(--ink-2)" />
          {kind !== 'custom' && <Slider label="Longitud de la traza" value={n} min={16} max={120} step={4} onChange={setN} format={(v) => String(v)} />}
          <ControlGroup title="Peticiones">
            <textarea
              aria-label="Traza de peticiones"
              value={kind === 'custom' ? custom : trace.join(' ')}
              onChange={(e) => {
                setCustom(e.target.value);
                setKind('custom');
              }}
              rows={3}
              spellCheck={false}
              style={{ width: '100%', minWidth: 0, boxSizing: 'border-box', resize: 'vertical', font: '0.78rem var(--font-mono)', color: 'var(--ink)', background: 'var(--surface-2)', border: '1px solid var(--line)', borderRadius: 6, padding: '0.35rem 0.45rem' }}
            />
          </ControlGroup>
          <Button onClick={() => setSeed(seed + 1)}>Otra semilla</Button>
        </>
      }
      readouts={
        <>
          <Readout label="Fallos (y veces Belady)" value="" />
          {POLICIES.map((P, i) => (
            <Readout
              key={P.id}
              label={P.id === 'OPT' ? (hh < k ? `Belady, h = ${hh}` : 'Belady (óptimo)') : P.label}
              value={P.id === 'OPT' ? String(missesAt(i)) : `${missesAt(i)} (${optM ? num(missesAt(i) / optM, 2) : '·'}×)`}
              color={P.color}
              emphasis={P.id === 'LRU'}
            />
          ))}
          <Readout label="Fases de $k$ páginas distintas" value={String(phases.length)} />
          <Readout label="Cota de LRU $k/(k - h + 1)$" value={num(lruBound, 2)} />
          <Readout label="Cota del marcado $2H_k$" value={num(2 * Hk, 2)} />
          <Callout tone={status.tone}>
            <RichText text={status.text} />
          </Callout>
        </>
      }
    >
      <div ref={ref} style={{ minWidth: 0 }}>
        <svg width={W} height={H} role="img" aria-label="Fallos de cada política a lo largo de la traza y contenido de cada caché" style={{ display: 'block', maxWidth: '100%' }}>
          <text x={0} y={11} style={{ ...txt, fontWeight: 600, fill: 'var(--ink-2)' }}>
            {narrow ? 'Traza y fallos (cuadros)' : 'Traza de peticiones y fallos de cada política (cuadro lleno = fallo)'}
          </text>
          {/* columna del instante actual */}
          {t > 0 && <rect x={px(xc(t - 1))} y={top} width={px(Math.max(cw, 1.5))} height={px(gridBottom - top)} fill="var(--accent-softer)" />}
          {/* traza */}
          <text x={labelW - 6} y={px(top + 12)} textAnchor="end" style={{ ...txt, fontWeight: 600 }}>
            página
          </text>
          {trace.map((p, j) => (
            <g key={j}>
              <rect x={px(xc(j) + 0.5)} y={top} width={px(Math.max(cw - 1, 0.8))} height={traceH} rx={2} fill={j < t ? 'var(--surface-3)' : 'var(--surface-2)'} />
              {cw >= 11 && (
                <text x={px(xc(j) + cw / 2)} y={px(top + 12)} textAnchor="middle" style={{ ...txt, fontSize: cw >= 15 ? 10.5 : 8.5, fill: j < t ? 'var(--ink)' : 'var(--ink-3)', fontFamily: 'var(--font-mono)' }}>
                  {p}
                </text>
              )}
            </g>
          ))}
          {/* separadores de fase */}
          {phases.slice(1).map((s) => (
            <line key={s} x1={px(xc(s))} x2={px(xc(s))} y1={top - 3} y2={px(gridBottom)} stroke="var(--viz-5)" strokeWidth={1.3} opacity={0.75} />
          ))}
          {/* filas de fallos */}
          {POLICIES.map((P, i) => (
            <g key={P.id}>
              <text x={labelW - 6} y={px(yRow(i) + rowH - 3)} textAnchor="end" style={{ ...txt, fill: P.color, fontWeight: 600 }}>
                {P.id === 'OPT' && hh < k ? `Bel. h=${hh}` : P.label}
              </text>
              {runs[i].map((s, j) =>
                j >= t ? null : s.hit ? (
                  <circle key={j} cx={px(xc(j) + cw / 2)} cy={px(yRow(i) + rowH / 2)} r={Math.min(1.8, cw / 4)} fill="var(--ink-3)" opacity={0.5} />
                ) : (
                  <rect key={j} x={px(xc(j) + Math.min(1, cw * 0.12))} y={px(yRow(i))} width={px(Math.max(cw - 2 * Math.min(1, cw * 0.12), 0.8))} height={rowH} rx={Math.min(2, cw / 4)} fill={P.color} opacity={0.88} />
                ),
              )}
            </g>
          ))}
          {/* estado de las cachés en el instante t */}
          <text x={0} y={px(stateTop - 12)} style={{ ...txt, fontWeight: 600, fill: 'var(--ink-2)' }}>
            {t === 0 ? 'Cachés vacías' : `Tras la petición ${t} (página ${trace[t - 1]})`}
          </text>
          {POLICIES.map((P, i) => {
            const s = cur ? cur[i] : null;
            const y0 = stateTop + i * stateRow;
            const kk = P.id === 'OPT' ? hh : k;
            return (
              <g key={P.id}>
                <text x={labelW - 6} y={px(y0 + 15)} textAnchor="end" style={{ ...txt, fill: P.color, fontWeight: 600 }}>
                  {P.label}
                </text>
                {Array.from({ length: kk }, (_, q) => {
                  const page = s ? s.slots[q] : null;
                  const isNew = s && s.wrote === q;
                  const isHit = s && s.hit && page === s.page;
                  return (
                    <g key={q}>
                      <rect x={px(labelW + q * slotW)} y={y0} width={px(slotW - 3)} height={21} rx={4} fill={isNew ? `color-mix(in srgb, ${P.color} 32%, var(--viz-surface))` : isHit ? `color-mix(in srgb, ${P.color} 14%, var(--viz-surface))` : 'var(--surface-2)'} stroke={isNew || isHit ? P.color : 'var(--line)'} strokeWidth={isNew || isHit ? 1.8 : 1} />
                      <text x={px(labelW + q * slotW + (slotW - 3) / 2)} y={px(y0 + 15)} textAnchor="middle" style={{ ...txt, fontSize: 12, fontWeight: 700, fill: 'var(--ink)', fontFamily: 'var(--font-mono)' }}>
                        {page ?? '·'}
                      </text>
                      {s && page !== null && s.notes[q] && slotW >= 30 && (
                        <text x={px(labelW + q * slotW + (slotW - 3) / 2)} y={px(y0 + 31)} textAnchor="middle" style={{ ...txt, fontSize: 8.5, fill: 'var(--ink-3)' }}>
                          {s.notes[q]}
                        </text>
                      )}
                    </g>
                  );
                })}
                {s && (
                  <text x={px(labelW + kk * slotW + 4)} y={px(y0 + 15)} style={{ ...txt, fill: s.hit ? 'var(--ink-3)' : P.color, fontWeight: s.hit ? 400 : 700 }}>
                    {s.hit ? 'acierto' : s.evicted !== null ? `fallo, sale ${s.evicted}` : 'fallo'}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
        <div style={{ margin: '0.1rem 0 0.4rem 0.25rem' }}>
          <Player stepper={stepper} label={(q) => (q === 0 ? 'Inicio' : `${Math.min(q, T)} de ${T}`)} />
        </div>
        <LineChart
          series={series}
          height={W < 460 ? 190 : 220}
          marker={t}
          x={{ label: 'peticiones servidas', domain: [0, Math.max(T, 1)] }}
          y={{ label: 'fallos acumulados', domain: [0, Math.max(4, ...finalMiss)] }}
        />
      </div>
    </Widget>
  );
}
