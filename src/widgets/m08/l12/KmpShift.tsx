import KmpShiftEnglish from './KmpShift.english';
import { useWidgetLocale } from '@/widgets/kit/locale';
import type { Locale } from '@/lib/i18n';
import { useEffect, useMemo, useState } from 'react';
import { Widget, Segmented, Readout, Legend, Player, useStepper, RichText, useWidth } from '@/widgets/kit';
import { Field, kmpFrames, naiveComparisons, piFrames, prefixFunction, px } from './lib';

/*
  Interactivo de m08-l12: el deslizamiento de KMP.
  El patrón se dibuja bajo el texto en su alineación actual (s = i - k) y se desliza con una transición cuando falla una comparación.
  Una sombra discontinua muestra la alineación siguiente; los caracteres violeta son el borde más largo del prefijo emparejado.
  Modo «Calcular π»: la misma máquina aplicada al patrón contra sí mismo. Abajo, k a lo largo del tiempo (el potencial del análisis).
*/

const PRESETS = {
  clasico: { text: 'abababababcabababca', pat: 'abababca' },
  aaab: { text: 'a'.repeat(26), pat: 'aaaaab' },
  adn: { text: 'gattacagattacagattaca', pat: 'gattaca' },
} as const;
type PresetId = keyof typeof PRESETS;

// Fotograma inicial: el primer fallo con k > 0 del ejemplo «Bordes», para que el estado de partida ya muestre un deslizamiento.
const FIRST_SHIFT = Math.max(0, kmpFrames(PRESETS.clasico.text, PRESETS.clasico.pat).findIndex((fr) => fr.eq === false && fr.k > 0));

function KmpShiftSpanish() {
  const [preset, setPreset] = useState<PresetId | 'libre'>('clasico');
  const [text, setText] = useState<string>(PRESETS.clasico.text);
  const [pat, setPat] = useState<string>(PRESETS.clasico.pat);
  const [mode, setMode] = useState<'search' | 'pi'>('search');
  const [wrapRef, w] = useWidth<HTMLDivElement>(560, 280);

  const t = text.slice(0, 30);
  const p = pat.slice(0, 12);
  const pi = useMemo(() => prefixFunction(p), [p]);
  const frames = useMemo(() => (mode === 'search' ? kmpFrames(t, p) : piFrames(p)), [mode, t, p]);
  const stepper = useStepper(frames.length, { interval: 900 });
  // tras hidratar, se salta al primer deslizamiento del ejemplo inicial (en el servidor se ve el primer fotograma)
  useEffect(() => {
    stepper.setStep(FIRST_SHIFT);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const f = frames[Math.min(stepper.step, frames.length - 1)];

  const hay = mode === 'search' ? t : p; // la fila superior
  const n = hay.length;
  const m = p.length;
  const naive = useMemo(() => (mode === 'search' ? naiveComparisons(t, p) : 0), [mode, t, p]);
  const totalKmp = frames[frames.length - 1].cmp;

  const ok = m > 0 && n >= m && !(mode === 'pi' && m < 2);

  // geometría
  const mg = { l: 14, r: 14 };
  const plotW = w - mg.l - mg.r;
  const cw = Math.min(30, plotW / Math.max(n, m, 8));
  const ch = Math.min(30, Math.max(22, cw * 1.05));
  const fs = Math.max(8.5, Math.min(13, cw * 0.55));
  const rowText = 34;
  const rowPat = rowText + ch + 12;
  const rowGhost = rowPat + ch + 26;
  const rowPi = rowGhost + ch + 38;
  const rowSpark = rowPi + 2 * ch * 0.8 + 62;
  const sparkH = 52;
  const H = rowSpark + sparkH + 22;

  const shift = f.i - f.k; // alineación actual
  const showBorder = f.eq === false || f.found;
  // alineación tras el fotograma: el texto avanza si el carácter coincidió o k = 0
  const advances = f.eq === true || (f.eq === false && f.k === 0);
  const sNext = (advances ? f.i + 1 : f.i) - f.next;

  const cellX = (idx: number) => px(mg.l + idx * cw);
  const cellFill = (kind: 'plain' | 'ok' | 'bad' | 'dim' | 'border' | 'good') =>
    kind === 'ok'
      ? 'color-mix(in srgb, var(--viz-3) 26%, var(--viz-surface))'
      : kind === 'good'
        ? 'color-mix(in srgb, var(--viz-3) 55%, var(--viz-surface))'
        : kind === 'bad'
          ? 'color-mix(in srgb, var(--viz-8) 34%, var(--viz-surface))'
          : kind === 'border'
            ? 'color-mix(in srgb, var(--viz-7) 30%, var(--viz-surface))'
            : kind === 'dim'
              ? 'var(--surface-sunken)'
              : 'var(--viz-surface)';

  const patTransition = 'transform 0.6s cubic-bezier(0.4, 0, 0.2, 1)';
  const b = f.eq === null ? 0 : f.next; // longitud del borde que sobrevive
  const kEff = f.k;

  const moveMsg = (() => {
    if (!ok) return mode === 'pi' ? 'Escribe un patrón de al menos 2 caracteres.' : 'Escribe un texto y un patrón no vacíos (el texto no puede ser más corto que el patrón).';
    if (f.eq === null) {
      return mode === 'search'
        ? `Fin del texto. ${f.occ.length} ocurrencia${f.occ.length === 1 ? '' : 's'}${f.occ.length ? ' (posiciones ' + f.occ.join(', ') + ')' : ''} con ${f.cmp} comparaciones; la fuerza bruta habría hecho ${naive}.`
        : `π calculada con ${f.cmp} comparaciones (la cota es 2(m − 1) = ${2 * (m - 1)}): π = [${f.pi.join(', ')}].`;
    }
    const a = hay[f.i];
    const c = p[f.k];
    const matched = p.slice(0, f.k);
    const L = mode === 'search' ? 'T' : 'P';
    if (f.eq) {
      if (f.found) return `$T[${f.i}] = P[${f.k}] = $ «${a}»: ¡ocurrencia completa en la posición ${f.i - m + 1}! El patrón entero tiene borde $\\pi[m-1] = ${f.next}$, así que se desliza ${m - f.next} y el texto no retrocede.`;
      if (mode === 'pi') return `$P[${f.i}] = P[${f.k}] = $ «${a}»: coincide, así que $\\pi[${f.i}] = ${f.k + 1}$ y avanzan los dos punteros.`;
      return `$${L}[${f.i}] = P[${f.k}] = $ «${a}»: coincide. Avanzan los dos punteros ($k$ pasa de ${f.k} a ${f.k + 1}).`;
    }
    if (mode === 'pi' && f.k === 0) return `«${a}» ≠ «${c}» y no queda borde que probar ($k = 0$): $\\pi[${f.i}] = 0$ y se pasa al carácter siguiente.`;
    if (f.k === 0) return `«${a}» ≠ «${c}» y no hay nada emparejado ($k = 0$): solo avanza el texto.`;
    return `«${a}» ≠ «${c}» tras emparejar «${matched}». Su borde más largo mide $\\pi[${f.k - 1}] = ${f.next}$${f.next ? ` («${p.slice(0, f.next)}»)` : ''}: el patrón se desliza ${f.k - f.next} sin mover $i$, y esos ${f.next} caracteres no se vuelven a comparar.`;
  })();

  const setPresetAll = (id: PresetId) => {
    setPreset(id);
    setText(PRESETS[id].text);
    setPat(PRESETS[id].pat);
    stepper.reset();
  };
  const reset = () => {
    setMode('search');
    setPresetAll('clasico');
    stepper.setStep(FIRST_SHIFT);
  };

  // curva de k (potencial) a lo largo de los fotogramas
  const sparkX = (j: number) => px(mg.l + (j / Math.max(1, frames.length - 1)) * plotW);
  const kMax = Math.max(1, ...frames.map((fr) => fr.k));
  const sparkY = (k: number) => px(rowSpark + sparkH - (k / kMax) * (sparkH - 6) - 2);
  const sparkPts = frames.map((fr, j) => `${sparkX(j)},${sparkY(fr.k)}`).join(' ');

  const patCells = p.split('');

  return (
    <Widget
      onReset={reset}
      hint="Avanza paso a paso (o pulsa reproducir). Fíjate en que el puntero i del texto nunca retrocede: tras un fallo solo se desliza el patrón, hasta donde lo permite el borde más largo."
      controls={
        <>
          <Segmented<'search' | 'pi'>
            label="Modo"
            value={mode}
            onChange={(v) => {
              setMode(v);
              stepper.reset();
            }}
            options={[
              { value: 'search', label: 'Buscar' },
              { value: 'pi', label: 'Calcular π' },
            ]}
          />
          <Segmented<PresetId | 'libre'>
            label="Ejemplo"
            value={preset}
            onChange={(v) => (v === 'libre' ? setPreset('libre') : setPresetAll(v))}
            options={[
              { value: 'clasico', label: 'Bordes' },
              { value: 'aaab', label: 'aaa…ab' },
              { value: 'adn', label: 'ADN' },
              { value: 'libre', label: 'Libre' },
            ]}
          />
          {preset === 'libre' && (
            <>
              <Field label="Texto (máx. 30)" value={text} onChange={(v) => { setText(v); stepper.reset(); }} maxLength={30} />
              <Field label="Patrón (máx. 12)" value={pat} onChange={(v) => { setPat(v); stepper.reset(); }} maxLength={12} />
            </>
          )}
        </>
      }
      readouts={
        <>
          <Readout label="Posición $i$ del texto" value={f.eq === null ? 'fin' : String(f.i)} color="var(--viz-1)" />
          <Readout label="Emparejados $k$" value={String(f.k)} color="var(--viz-7)" emphasis />
          <Readout label="Comparaciones" value={`${f.cmp}`} color="var(--viz-3)" />
          {mode === 'search' ? (
            <>
              <Readout label="Cota $2n$" value={String(2 * n)} />
              <Readout label="Fuerza bruta (total)" value={String(naive)} color="var(--viz-8)" />
              <Readout label="KMP (total)" value={String(totalKmp)} color="var(--viz-3)" />
            </>
          ) : (
            <>
              <Readout label="Cota $2(m-1)$" value={String(Math.max(0, 2 * (m - 1)))} />
              <Readout label="Total" value={String(totalKmp)} color="var(--viz-3)" />
            </>
          )}
        </>
      }
    >
      <div ref={wrapRef} style={{ minWidth: 0 }}>
        <svg width={w} height={H} role="img" aria-label="Texto, patrón deslizante y tabla de la función de prefijos" style={{ display: 'block', maxWidth: '100%' }}>
          <text x={mg.l} y={13} style={{ font: '600 0.74rem var(--font-sans)', fill: 'var(--ink-2)' }}>
            {mode === 'search' ? 'Texto T' : 'Patrón P, leído como texto (se compara con sus propios prefijos)'}
          </text>
          {ok && (
            <>
              {/* fila de texto */}
              {hay.split('').map((c, idx) => {
                const inWin = f.eq !== null && idx >= shift && idx < shift + m;
                const matchedPart = inWin && idx < f.i && f.eq !== null;
                const isCur = f.eq !== null && idx === f.i;
                const passed = f.eq !== null && idx < shift;
                const x = cellX(idx);
                const kind = isCur ? (f.eq ? 'good' : 'bad') : matchedPart ? 'ok' : passed || (mode === 'pi' && idx === 0) ? 'dim' : 'plain';
                return (
                  <g key={`t${idx}`}>
                    <rect x={x + 0.5} y={rowText} width={px(cw - 1)} height={ch} rx={3} fill={cellFill(kind)} stroke={isCur ? (f.eq ? 'var(--viz-3)' : 'var(--viz-8)') : 'var(--viz-grid)'} strokeWidth={isCur ? 2.2 : 1} />
                    <text x={px(x + cw / 2)} y={rowText + ch / 2} textAnchor="middle" dominantBaseline="central" style={{ font: `600 ${fs}px var(--font-mono)`, fill: passed ? 'var(--ink-3)' : 'var(--ink)' }}>
                      {c === ' ' ? '␣' : c}
                    </text>
                    <text x={px(x + cw / 2)} y={rowText - 5} textAnchor="middle" style={{ font: `${Math.min(9, fs - 1)}px var(--font-sans)`, fill: 'var(--ink-3)' }}>
                      {cw >= 17 || idx % 5 === 0 ? idx : ''}
                    </text>
                  </g>
                );
              })}
              {/* ocurrencias encontradas */}
              {mode === 'search' &&
                f.occ.map((o) => (
                  <rect key={`o${o}`} x={cellX(o) + 1} y={px(rowText + ch + 2)} width={px(m * cw - 2)} height={4} rx={2} fill="var(--viz-3)" />
                ))}

              {/* patrón en su alineación actual (se desliza) */}
              {f.eq !== null && (
                <g style={{ transform: `translateX(${px(shift * cw)}px)`, transition: patTransition }}>
                  {patCells.map((c, j) => {
                    const isCur = j === f.k;
                    const inBorder = showBorder && j >= f.k - b && j < f.k && b > 0;
                    const kind = isCur ? (f.eq ? 'good' : 'bad') : inBorder ? 'border' : j < f.k ? 'ok' : 'plain';
                    return (
                      <g key={`p${j}`}>
                        <rect x={mg.l + j * cw + 0.5} y={rowPat} width={px(cw - 1)} height={ch} rx={3} fill={cellFill(kind)} stroke={isCur ? (f.eq ? 'var(--viz-3)' : 'var(--viz-8)') : inBorder ? 'var(--viz-7)' : 'var(--ink-3)'} strokeWidth={isCur || inBorder ? 2 : 1.1} />
                        <text x={px(mg.l + j * cw + cw / 2)} y={rowPat + ch / 2} textAnchor="middle" dominantBaseline="central" style={{ font: `600 ${fs}px var(--font-mono)`, fill: 'var(--ink)' }}>
                          {c === ' ' ? '␣' : c}
                        </text>
                      </g>
                    );
                  })}
                  <text x={mg.l - 2} y={rowPat + ch + 11} style={{ font: '600 9.5px var(--font-sans)', fill: 'var(--ink-3)' }}>
                    {`P desplazado ${shift}`}
                  </text>
                </g>
              )}
              {/* sombra: alineación siguiente */}
              {f.eq !== null && (f.eq === false || f.found) && sNext !== shift && (
                <g style={{ transform: `translateX(${px(sNext * cw)}px)`, transition: patTransition }}>
                  {patCells.map((c, j) => (
                    <g key={`g${j}`}>
                      <rect x={mg.l + j * cw + 0.5} y={rowGhost} width={px(cw - 1)} height={ch} rx={3} fill={j < b ? cellFill('border') : 'none'} stroke={j < b ? 'var(--viz-7)' : 'var(--ink-3)'} strokeWidth={j < b ? 1.6 : 1} strokeDasharray="3 3" opacity={0.9} />
                      <text x={px(mg.l + j * cw + cw / 2)} y={rowGhost + ch / 2} textAnchor="middle" dominantBaseline="central" style={{ font: `600 ${fs}px var(--font-mono)`, fill: 'var(--ink-2)' }}>
                        {c === ' ' ? '␣' : c}
                      </text>
                    </g>
                  ))}
                  <text x={mg.l - 2} y={rowGhost + ch + 11} style={{ font: '600 9.5px var(--font-sans)', fill: 'var(--viz-7)' }}>
                    {`siguiente: desplazado ${sNext}`}
                  </text>
                </g>
              )}

              {/* tabla π */}
              <text x={mg.l} y={rowPi - 8} style={{ font: '600 0.74rem var(--font-sans)', fill: 'var(--ink-2)' }}>
                Patrón y función de prefijos
              </text>
              {patCells.map((c, j) => {
                const cw2 = Math.min(cw, 30);
                const x = px(mg.l + j * cw2);
                const known = mode === 'search' || j < f.pi.length;
                const hot = f.eq !== null && kEff > 0 && j === kEff - 1 && (mode === 'search' ? f.eq === false || f.found : f.eq === false);
                const val = pi[j];
                return (
                  <g key={`pi${j}`}>
                    <rect x={x + 0.5} y={rowPi} width={px(cw2 - 1)} height={ch * 0.8} rx={3} fill="var(--surface-sunken)" stroke="var(--viz-grid)" />
                    <text x={px(x + cw2 / 2)} y={rowPi + ch * 0.4} textAnchor="middle" dominantBaseline="central" style={{ font: `600 ${fs - 1}px var(--font-mono)`, fill: 'var(--ink-2)' }}>
                      {c === ' ' ? '␣' : c}
                    </text>
                    <rect x={x + 0.5} y={px(rowPi + ch * 0.8 + 2)} width={px(cw2 - 1)} height={ch * 0.8} rx={3} fill={hot ? cellFill('border') : 'var(--viz-surface)'} stroke={hot ? 'var(--viz-7)' : 'var(--viz-grid)'} strokeWidth={hot ? 2 : 1} />
                    <text x={px(x + cw2 / 2)} y={px(rowPi + ch * 1.2 + 2)} textAnchor="middle" dominantBaseline="central" style={{ font: `700 ${fs}px var(--font-mono)`, fill: known ? 'var(--ink)' : 'var(--ink-muted)' }}>
                      {known ? val : '·'}
                    </text>
                    <text x={px(x + cw2 / 2)} y={px(rowPi + ch * 1.6 + 14)} textAnchor="middle" style={{ font: `${Math.min(9, fs - 1)}px var(--font-sans)`, fill: 'var(--ink-3)' }}>
                      {j}
                    </text>
                  </g>
                );
              })}
              <text x={px(mg.l + Math.min(cw, 30) * m + 8)} y={px(rowPi + ch * 1.2 + 2)} dominantBaseline="central" style={{ font: '600 0.72rem var(--font-sans)', fill: 'var(--ink-3)' }}>
                π
              </text>

              {/* potencial: k a lo largo del tiempo */}
              <text x={mg.l} y={rowSpark - 8} style={{ font: '600 0.74rem var(--font-sans)', fill: 'var(--ink-2)' }}>
                {w < 440 ? 'Borde actual k (potencial)' : 'Longitud del borde actual k (el potencial) en cada comparación'}
              </text>
              <rect x={mg.l} y={rowSpark - 2} width={plotW} height={sparkH + 4} rx={4} fill="var(--surface-sunken)" opacity={0.6} />
              <polyline points={sparkPts} fill="none" stroke="var(--viz-7)" strokeWidth={1.8} strokeLinejoin="round" />
              <circle cx={sparkX(Math.min(stepper.step, frames.length - 1))} cy={sparkY(f.k)} r={4.5} fill="var(--viz-7)" stroke="var(--viz-surface)" strokeWidth={1.5} />
              <line x1={sparkX(Math.min(stepper.step, frames.length - 1))} y1={rowSpark - 2} x2={sparkX(Math.min(stepper.step, frames.length - 1))} y2={rowSpark + sparkH + 2} stroke="var(--ink-3)" strokeWidth={1} strokeDasharray="2 3" />
            </>
          )}
          {!ok && (
            <text x={mg.l} y={60} style={{ font: '0.85rem var(--font-sans)', fill: 'var(--ink-3)' }}>
              {mode === 'pi' ? 'El patrón debe tener al menos 2 caracteres.' : 'El texto debe ser al menos tan largo como el patrón.'}
            </text>
          )}
        </svg>
        <Legend
          items={[
            { label: 'coincide', color: 'var(--viz-3)', kind: 'area' },
            { label: 'falla', color: 'var(--viz-8)', kind: 'area' },
            { label: 'borde más largo (no se recompara)', color: 'var(--viz-7)', kind: 'area' },
            { label: 'alineación siguiente', color: 'var(--ink-3)', kind: 'dash' },
          ]}
        />
        {ok && (
          <div style={{ marginTop: '0.5rem' }}>
            <Player stepper={stepper} label={(s) => `comparación ${Math.min(s + 1, Math.max(1, frames.length - 1))} / ${Math.max(1, frames.length - 1)}`} />
          </div>
        )}
        <div style={{ marginTop: '0.45rem', minHeight: '3.2em', font: '0.86rem/1.45 var(--font-sans)', color: 'var(--ink-2)' }} aria-live="polite">
          <RichText text={moveMsg} />
        </div>
      </div>
    </Widget>
  );
}


export default function KmpShift({ locale }: { locale?: Locale } = {}) {
  const language = useWidgetLocale(locale);
  return language === 'en' ? <KmpShiftEnglish /> : <KmpShiftSpanish />;
}
