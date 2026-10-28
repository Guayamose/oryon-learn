import { useMemo, useState } from 'react';
import { Widget, Segmented, Slider, Button, Toggle, Readout, Callout, RichText, Legend, Player, useStepper, useWidth } from '@/widgets/kit';
import { buildDiag, DECIDERS, PROG_NOTES, grp, r2, sub, type DeciderKey } from './lib';

/*
  Interactivo 2 de m01-l21: construir el programa que engaña al decisor.
  Pregunta: dado un supuesto decisor de parada H, ¿cómo se fabrica un programa en el que H se equivoca seguro?
  Filas: programas P1..P6; columnas: sus códigos usados como entradas. Cada casilla es la predicción de H.
  Paso a paso: la tabla, su diagonal, el programa D que hace lo contrario que la diagonal, y D como fila y columna
  nueva: en la casilla (D, D) H falla por construcción. «Parchear» añade esa casilla como excepción a H; el nuevo
  decisor tiene su propio D, que vuelve a fallar.
*/

// etiquetas cortas: van en una lectura de una línea
const STEPS = ['tabla de H', 'diagonal', 'D invierte', 'casilla (D, D)'];

export default function HaltingDiagonal() {
  const [d, setD] = useState<DeciderKey>('clock');
  const [logT, setLogT] = useState(3);
  const [k, setK] = useState(0);
  const [showErr, setShowErr] = useState(true);
  const [focus, setFocus] = useState<number>(6);
  const stepper = useStepper(4, { interval: 1600 });
  const step = stepper.step;
  const [wref, width] = useWidth<HTMLDivElement>(620);
  const narrow = width < 520;

  const T = Math.round(Math.pow(10, logT));
  const m = useMemo(() => buildDiag(d, T, k), [d, T, k]);
  const n = m.progs.length; // 7: P1..P6 y D_k
  const iD = n - 1;
  const halts = (p: number, x: number) => Number.isFinite(m.beh(p, x).halt);

  let errs = 0;
  for (let p = 0; p < 6; p++) for (let x = 0; x < 6; x++) if (m.H(p, x) !== halts(p, x)) errs++;

  // geometría del SVG
  const W = narrow ? 372 : 560;
  const labW = narrow ? 40 : 52;
  const c = r2((W - labW - 6) / n);
  const top = narrow ? 30 : 34;
  const H = r2(top + n * c + 8);
  const cx = (j: number) => r2(labW + j * c + c / 2);
  const cy = (i: number) => r2(top + i * c + c / 2);
  const fs = narrow ? 11 : 13;

  const cell = (p: number, x: number) => {
    const isD = p === iD;
    const isDiag = p === x && p < iD;
    if (isD && step < 2) return null;
    if (x === iD && step < 3) return null;
    const pad = 2.5;
    const x0 = r2(labW + x * c + pad);
    const y0 = r2(top + p * c + pad);
    const s = r2(c - 2 * pad);
    if (isD && x === iD) {
      // la casilla de la contradicción
      const pred = m.dd.pred;
      const truth = Number.isFinite(m.dd.truth.halt);
      return (
        <g key={`${p}-${x}`}>
          <rect x={x0} y={y0} width={s} height={s} rx={5} fill="color-mix(in srgb, var(--viz-8) 16%, var(--viz-surface))" stroke="var(--viz-8)" strokeWidth={2.6} />
          <text x={cx(x)} y={r2(y0 + s * 0.38)} textAnchor="middle" style={{ font: `600 ${fs - 2.5}px var(--font-sans)`, fill: 'var(--ink-2)' }}>
            {`H: ${pred ? 'para' : '∞'}`}
          </text>
          <text x={cx(x)} y={r2(y0 + s * 0.78)} textAnchor="middle" style={{ font: `700 ${fs - 2.5}px var(--font-sans)`, fill: 'var(--viz-5)' }}>
            {`D: ${truth ? 'para' : '∞'}`}
          </text>
        </g>
      );
    }
    // fila D: lo que hace D (la verdad), que es la diagonal invertida
    const val = isD ? halts(p, x) : m.H(p, x);
    const wrong = !isD && showErr && val !== halts(p, x);
    const fill = isD ? 'color-mix(in srgb, var(--viz-5) 13%, var(--viz-surface))' : isDiag && step >= 1 ? 'color-mix(in srgb, var(--accent) 17%, var(--viz-surface))' : 'var(--viz-surface)';
    const stroke = wrong ? 'var(--viz-8)' : isD ? 'var(--viz-5)' : isDiag && step >= 1 ? 'var(--accent)' : 'var(--line)';
    return (
      <g key={`${p}-${x}`}>
        <rect x={x0} y={y0} width={s} height={s} rx={5} fill={fill} stroke={stroke} strokeWidth={wrong || (isDiag && step >= 1) || isD ? 1.8 : 1} strokeDasharray={wrong ? '3 2' : undefined} />
        <text x={cx(x)} y={r2(cy(p) + (val ? fs * 0.36 : fs * 0.42))} textAnchor="middle" style={{ font: val ? `600 ${fs - 1.5}px var(--font-sans)` : `500 ${fs + 6}px var(--font-sans)`, fill: isD ? 'var(--viz-5)' : 'var(--ink)' }}>
          {val ? 'para' : '∞'}
        </text>
        {wrong && (
          <text x={r2(x0 + s - 3)} y={r2(y0 + 10)} textAnchor="end" style={{ font: `800 ${narrow ? 9 : 10}px var(--font-sans)`, fill: 'var(--viz-8)' }}>
            ✗
          </text>
        )}
      </g>
    );
  };

  const showRows = step >= 2 ? n : n - 1;
  const showCols = step >= 3 ? n : n - 1;
  const dName = `D${sub(k)}`;
  const shown = focus === iD && step < 2 ? 0 : focus;
  const focusCode = m.progs[shown].code;
  const predTxt = m.dd.pred ? '«para»' : '«no para»';
  const ddHalts = Number.isFinite(m.dd.truth.halt);
  const truthTxt = ddHalts ? 'para' : 'no para nunca';

  return (
    <Widget
      onReset={() => {
        setD('clock');
        setLogT(3);
        setK(0);
        setShowErr(true);
        setFocus(6);
        stepper.reset();
      }}
      hint="Elige un decisor y avanza con el reproductor. Pulsa el nombre de un programa para ver su código. «Parchear» corrige la casilla (D, D)... y crea otra."
      controls={
        <>
          <Segmented label="Decisor candidato $H$" value={d} options={DECIDERS.map((x) => ({ value: x.value, label: x.label }))} onChange={(v) => { setD(v); setK(0); }} />
          <div style={{ font: '0.8rem var(--font-sans)', color: 'var(--ink-2)', marginTop: '-0.2rem' }}>
            <RichText text={DECIDERS.find((x) => x.value === d)!.long} />
          </div>
          {(d === 'clock' || d === 'clockcyc') && (
            <Slider label="Reloj $T$ (pasos simulados)" value={logT} min={1} max={7} step={1} onChange={setLogT} format={(v) => grp(Math.pow(10, v))} />
          )}
          <Player stepper={stepper} label={(s) => `${s + 1}/4`} />
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <Button variant="primary" onClick={() => { setK(k + 1); stepper.setStep(3); setFocus(6); }} disabled={step < 3}>
              Parchear H en (D, D)
            </Button>
            {k > 0 && <Button onClick={() => setK(0)}>Quitar parches</Button>}
          </div>
          <Toggle label="Marcar los errores de $H$" checked={showErr} onChange={setShowErr} />
        </>
      }
      readouts={
        <>
          <Readout label="Paso" value={STEPS[step]} />
          <Readout label="Errores de $H$ entre $P_1, \dots, P_6$" value={`${errs} de 36`} />
          {step >= 3 && <Readout label={`$H(${dName}, ${dName})$`} value={predTxt} />}
          {step >= 3 && <Readout label={`$${dName}(${dName})$ en realidad`} value={truthTxt} emphasis />}
          {step >= 3 && ddHalts && <Readout label={`Pasos de $${dName}(${dName})$`} value={grp(m.dd.truth.halt)} />}
          <Readout label="Parches aplicados" value={String(k)} />
          <Callout tone={step >= 3 ? 'warn' : 'info'}>
            <RichText
              text={
                step === 0
                  ? 'Cada casilla es la predicción de $H$ para el programa de la fila con el código de la columna como entrada. Algunas fallan (borde rojo), pero eso podría arreglarse con un decisor mejor... ¿o no?'
                  : step === 1
                    ? 'La diagonal pregunta a cada programa por sí mismo: ¿para $P_i$ con su propio código? Es la misma diagonal que usó Cantor.'
                    : step === 2
                      ? `$${dName}(x)$ pregunta a $H$ por $(x, x)$ y hace lo contrario: si $H$ dice «para», entra en un bucle; si dice «no para», termina. Su fila es la diagonal invertida, así que difiere de cada fila en una casilla: no es ninguno de los $P_i$.`
                      : `Pero $${dName}$ también es un programa, y $H$ tiene que responder sobre él. ${m.dd.why.replace(/^./, (ch) => ch.toUpperCase())}${k === 1 ? ` El parche anterior no sirve: arregla un $D$ viejo, y el decisor parcheado tiene su propio $${dName}$.` : k > 1 ? ` Los ${k} parches anteriores no sirven: cada uno arregla un $D$ viejo, y el decisor parcheado tiene su propio $${dName}$.` : ''}`
              }
            />
          </Callout>
        </>
      }
    >
      <div ref={wref} style={{ minWidth: 0 }}>
        <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{ display: 'block', maxWidth: W, margin: '0 auto' }} role="img" aria-label="Tabla de predicciones del decisor: programas por entradas">
          {/* cabeceras de columna */}
          {Array.from({ length: showCols }, (_, j) => (
            <text key={`h${j}`} x={cx(j)} y={top - 10} textAnchor="middle" style={{ font: `600 ${fs - 1}px var(--font-mono)`, fill: j === iD ? 'var(--viz-5)' : 'var(--ink-2)' }}>
              {`⟨${m.progs[j].id}⟩`}
            </text>
          ))}
          {/* etiquetas de fila (pulsables) */}
          {Array.from({ length: showRows }, (_, i) => (
            <g key={`r${i}`} onClick={() => setFocus(i)} style={{ cursor: 'pointer' }} role="button" tabIndex={0} aria-label={`ver el código de ${m.progs[i].id}`} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setFocus(i); } }}>
              <rect x={2} y={r2(top + i * c + 4)} width={labW - 8} height={r2(c - 8)} rx={5} fill={shown === i ? 'var(--surface-3)' : 'transparent'} />
              <text x={r2((labW - 6) / 2 + 2)} y={r2(cy(i) + 5)} textAnchor="middle" style={{ font: `700 ${fs + 1}px var(--font-mono)`, fill: i === iD ? 'var(--viz-5)' : 'var(--ink)' }}>
                {m.progs[i].id}
              </text>
            </g>
          ))}
          {Array.from({ length: n }, (_, p) => Array.from({ length: n }, (_, x) => cell(p, x)))}
          {/* flechas de la diagonal a la fila D */}
          {step === 2 &&
            Array.from({ length: n - 1 }, (_, j) => {
              const y1 = r2(cy(j) + c * 0.36);
              const y2 = r2(cy(iD) - c * 0.42);
              return (
                <g key={`a${j}`} opacity={0.75}>
                  <line x1={cx(j)} y1={y1} x2={cx(j)} y2={r2(y2 - 5)} stroke="var(--viz-5)" strokeWidth={1.4} strokeDasharray="3 3" />
                  <path d={`M ${r2(cx(j) - 4)} ${r2(y2 - 6)} L ${r2(cx(j) + 4)} ${r2(y2 - 6)} L ${cx(j)} ${y2} Z`} fill="var(--viz-5)" />
                </g>
              );
            })}
        </svg>
        <div style={{ marginTop: '0.4rem' }}>
          <Legend
            items={[
              { label: 'predicción de $H$', color: 'var(--ink-2)', kind: 'dot' },
              { label: 'diagonal', color: 'var(--accent)', kind: 'area' },
              { label: `lo que hace $${dName}$`, color: 'var(--viz-5)', kind: 'area' },
              { label: '$H$ se equivoca', color: 'var(--viz-8)', kind: 'dash' },
            ]}
          />
        </div>
        <div style={{ marginTop: '0.5rem', display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: '0.3rem' }}>
          <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)' }}>
            {shown === iD ? `Código de ${dName} (incluye el de H, porque lo llama)` : `${m.progs[shown].id}: ${PROG_NOTES[m.progs[shown].id]}`}
          </div>
          <pre style={{ margin: 0, padding: '0.55rem 0.7rem', background: 'var(--viz-surface)', border: '1px solid var(--line)', borderRadius: 8, fontFamily: 'var(--font-mono)', fontSize: narrow ? 11.5 : 12.5, lineHeight: 1.45, color: 'var(--ink)', overflowX: 'auto', whiteSpace: 'pre', fontVariantLigatures: 'none' }}>
            {focusCode}
          </pre>
        </div>
      </div>
    </Widget>
  );
}
