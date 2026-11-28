import { useMemo, useState } from 'react';
import type { Locale } from '@/lib/i18n';
import { Widget, Slider, Readout, Callout, RichText, Player, useStepper, useWidth, VIZ } from '@/widgets/kit';
import { hanoiMoves, hanoiState, px, svgText, intFmt } from './lib';

/*
  Interactivo 1 de m01-l12: Hanói y su recurrencia.
  Pregunta: ¿de dónde sale T(n) = 2T(n−1) + 1 y por qué su desplegado suma 2ⁿ − 1?
  Arriba, las torres con la solución recursiva, movimiento a movimiento. Debajo, la tira de los 2ⁿ − 1 movimientos,
  cada uno con el color del disco que mueve y una altura que crece con el disco (la «regla»). El deslizador k elige un
  paso del desplegado T(n) = 2ᵏ T(n−k) + 2ᵏ⁻¹ + … + 2 + 1: la tira se parte en 2ᵏ bloques que son copias de T(n−k)
  separados por movimientos sueltos de los k discos mayores, y cada término 2ⁿ⁻ᵈ de la suma son los movimientos del
  disco d. Lecturas: movimiento actual, disco y varillas, y cuántas veces se ha movido cada disco frente a 2ⁿ⁻ᵈ.
*/

const PEGS = ['A', 'B', 'C'];
const discColor = (d: number) => VIZ(d);

export default function HanoiRecurrence({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [n, setN] = useState(4);
  const [k, setK] = useState(1);
  const moves = useMemo(() => hanoiMoves(n), [n]);
  const total = moves.length; // 2^n − 1
  const stepper = useStepper(total + 1, { interval: 650, startAtEnd: true });
  const m = Math.min(stepper.step, total);
  const pegs = useMemo(() => hanoiState(n, moves, m), [n, moves, m]);
  const [ref, w] = useWidth<HTMLDivElement>(640, 280);
  const kk = Math.min(k, n);

  const changeN = (v: number) => {
    setN(v);
    setK((old) => Math.min(old, v));
    stepper.setPlaying(false);
    stepper.setStep(2 ** v - 1);
  };

  // --- torres ---
  const discH = w < 420 ? 13 : 15;
  const slots = Math.max(n, 3) + 1; // altura de las varillas según el número de discos
  const towerH = slots * discH + 34;
  const pegX = [w / 6, w / 2, (5 * w) / 6];
  const maxW = Math.min(w / 3 - 14, 170);
  const minW = Math.max(26, maxW * 0.28);
  const discW = (d: number) => (n === 1 ? maxW * 0.6 : minW + ((maxW - minW) * (d - 1)) / (n - 1));
  const baseY = towerH - 22;
  const pos: Record<number, { x: number; y: number }> = {};
  pegs.forEach((stack, p) => stack.forEach((d, i) => (pos[d] = { x: pegX[p], y: baseY - (i + 1) * discH })));
  const last = m > 0 ? moves[m - 1] : null;

  // --- tira de movimientos ---
  const stripTop = 10;
  const unitH = w < 420 ? 4 : 5;
  const cellMaxH = 10 + n * unitH;
  const stripBase = stripTop + 10 + 7 * unitH; // alineada abajo
  const cw = w / total;
  const bracketY = stripBase + 8;
  const stripH = bracketY + 34;
  const blockLen = 2 ** (n - kk) - 1; // longitud de cada copia de T(n−k)
  const blocks = Array.from({ length: 2 ** kk }, (_, i) => i * (blockLen + 1)); // índice (desde 0) donde empieza cada bloque

  // --- desplegado ---
  const singles = Array.from({ length: kk }, (_, j) => kk - 1 - j); // exponentes k−1, …, 0
  const countDone = (d: number) => moves.slice(0, m).filter((mv) => mv.disc === d).length;
  const done = m === total;

  return (
    <Widget
      locale={locale}
      layout="bottom"
      onReset={() => {
        setN(4);
        setK(1);
        stepper.setPlaying(false);
        stepper.setStep(15);
      }}
      hint={en ? 'Play the solution, then increase $k$: each expansion term corresponds to a kind of block in the strip.' : 'Reproduce la solución y después sube $k$: cada término del desplegado es un tipo de bloque de la tira.'}
      controls={
        <>
          <Slider label={en ? 'Disks $n$' : 'Discos $n$'} value={n} min={1} max={7} step={1} onChange={changeN} format={(v) => String(v)} />
          <Player locale={locale} stepper={stepper} label={(s) => `${Math.min(s, total)} / ${total}`} />
          <Slider label={en ? 'Expansion step $k$' : 'Paso del desplegado $k$'} value={kk} min={0} max={n} step={1} onChange={setK} format={(v) => String(v)} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'Move' : 'Movimiento'} value={`${m} ${en ? 'of' : 'de'} 2${sup(n)} − 1 = ${intFmt(total)}`} emphasis />
          <Readout label={en ? 'Last' : 'Último'} value={last ? `${en ? 'disk' : 'disco'} ${last.disc}: ${PEGS[last.from]} → ${PEGS[last.to]}` : en ? 'none' : 'ninguno'} />
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.3rem 0.7rem', font: '500 0.8rem var(--font-sans)', color: 'var(--ink-2)', fontVariantNumeric: 'tabular-nums' }}>
            {Array.from({ length: n }, (_, i) => i + 1).map((d) => (
              <span key={d} style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}>
                <span style={{ width: 10, height: 10, borderRadius: 2, background: discColor(d), display: 'inline-block' }} aria-hidden="true" />
                {en ? 'disk' : 'disco'} {d}: {countDone(d)} / {2 ** (n - d)}
              </span>
            ))}
          </div>
          {done && (
            <Callout tone="good">
              <RichText text={en ? `Finished in $2^{${n}} - 1 = ${total}$ moves. Disk $d$ moved $2^{${n} - d}$ times: the sum $1 + 2 + \\cdots + 2^{${n - 1}}$ in the expansion.` : `Terminado en $2^{${n}} - 1 = ${total}$ movimientos. El disco $d$ se ha movido $2^{${n} - d}$ veces: la suma $1 + 2 + \\cdots + 2^{${n - 1}}$ del desplegado.`} />
            </Callout>
          )}
        </>
      }
    >
      <div ref={ref} style={{ minWidth: 0 }}>
        <svg width={w} height={towerH} viewBox={`0 0 ${w} ${towerH}`} role="img" aria-label={en ? `Towers of Hanoi with ${n} disks after ${m} moves` : `Torres de Hanói con ${n} discos tras ${m} movimientos`} style={{ display: 'block', maxWidth: '100%' }}>
          <rect x={px(8)} y={px(baseY)} width={px(w - 16)} height={4} rx={2} fill="var(--ink-3)" opacity={0.6} />
          {pegX.map((x, p) => (
            <g key={p}>
              <rect x={px(x - 2.5)} y={px(baseY - slots * discH)} width={5} height={px(slots * discH)} rx={2.5} fill="var(--ink-3)" opacity={0.45} />
              <text x={px(x)} y={px(baseY + 15)} textAnchor="middle" dominantBaseline="middle" style={{ ...svgText, fontSize: 12.5 }}>
                {PEGS[p]}
                {p === 0 ? ' (origen)' : p === 2 ? ' (destino)' : ''}
              </text>
            </g>
          ))}
          {Array.from({ length: n }, (_, i) => i + 1).map((d) => {
            const p = pos[d];
            const dw = discW(d);
            const moved = last?.disc === d;
            return (
              <g key={d} style={{ transform: `translate(${px(p.x)}px, ${px(p.y)}px)`, transition: 'transform 0.28s ease' }}>
                <rect x={px(-dw / 2)} y={0} width={px(dw)} height={discH - 2} rx={4} fill={discColor(d)} stroke={moved ? 'var(--ink)' : 'var(--viz-surface)'} strokeWidth={moved ? 2 : 1} />
                {dw > 30 && (
                  <text x={0} y={px((discH - 2) / 2 + 0.5)} textAnchor="middle" dominantBaseline="middle" style={{ fill: '#fff', fontFamily: 'var(--font-sans)', fontSize: 10, fontWeight: 700, pointerEvents: 'none' }}>
                    {d}
                  </text>
                )}
              </g>
            );
          })}
        </svg>

        <svg width={w} height={stripH} viewBox={`0 0 ${w} ${stripH}`} role="img" aria-label={en ? 'Move strip colored by disk' : 'Tira de movimientos coloreada por disco'} style={{ display: 'block', maxWidth: '100%', marginTop: 6 }}>
          {moves.map((mv, i) => {
            const h = 10 + mv.disc * unitH;
            const isCur = i === m - 1;
            const single = mv.disc > n - kk;
            return (
              <rect
                key={i}
                x={px(i * cw + (cw > 4 ? 0.6 : 0.15))}
                y={px(stripBase - h)}
                width={px(Math.max(0.6, cw - (cw > 4 ? 1.2 : 0.3)))}
                height={px(h)}
                rx={cw > 6 ? 1.5 : 0}
                fill={discColor(mv.disc)}
                opacity={i < m ? (single || kk === 0 ? 1 : 0.55) : 0.2}
                stroke={isCur ? 'var(--ink)' : 'none'}
                strokeWidth={isCur ? 1.5 : 0}
              />
            );
          })}
          {/* llaves de los bloques T(n−k) */}
          {blockLen > 0 &&
            blocks.map((start, i) => {
              const x0 = start * cw + 1;
              const x1 = (start + blockLen) * cw - 1;
              const mid = (x0 + x1) / 2;
              const label = `T(${n - kk})`;
              const showLabel = x1 - x0 >= 34;
              return (
                <g key={i}>
                  <path d={`M${px(x0)},${px(bracketY)} v4 H${px(x1)} v-4`} fill="none" stroke="var(--ink-2)" strokeWidth={1.25} />
                  {showLabel && (
                    <text x={px(mid)} y={px(bracketY + 17)} textAnchor="middle" dominantBaseline="middle" style={{ ...svgText, fontSize: 11.5 }}>
                      {label}
                    </text>
                  )}
                </g>
              );
            })}
          {/* marcas de los movimientos sueltos de los k discos mayores */}
          {moves.map((mv, i) =>
            mv.disc > n - kk ? <circle key={`s${i}`} cx={px((i + 0.5) * cw)} cy={px(bracketY + (blockLen > 0 ? 3 : 4))} r={cw > 8 ? 3 : 2} fill={discColor(mv.disc)} /> : null,
          )}
        </svg>

        <div style={{ font: '500 0.92rem var(--font-sans)', color: 'var(--ink)', marginTop: 2, lineHeight: 1.9, display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', gap: '0 0.35rem' }}>
          <RichText text={`$T(${n}) =$`} />
          {kk === 0 ? (
            <RichText text={`$T(${n})$`} />
          ) : (
            <>
              <RichText text={`$2^{${kk}}\\,T(${n - kk})$`} />
              {singles.map((j) => {
                const d = n - j; // el término 2^j son los movimientos del disco n − j
                return (
                  <span key={j} style={{ display: 'inline-flex', alignItems: 'baseline', gap: '0.35rem' }}>
                    <span>+</span>
                    <span style={{ padding: '0 0.3rem', borderRadius: 4, border: `2px solid ${discColor(d)}`, lineHeight: 1.35 }}>
                      <RichText text={`$2^{${j}}$`} />
                    </span>
                  </span>
                );
              })}
              <RichText text={`$= ${2 ** kk}\\cdot ${2 ** (n - kk) - 1} + ${2 ** kk - 1} = ${total}$`} />
            </>
          )}
        </div>
        <div style={{ font: '500 0.78rem var(--font-sans)', color: 'var(--ink-2)', marginTop: 2 }}>
          <RichText text={en ? (kk === 0 ? 'With $k = 0$ nothing has been expanded. Increase $k$.' : `Each box $2^{j}$ has the color of disk $${n} - j$ and counts its moves; brackets mark the $2^{${kk}}$ copies of the solution with $${n - kk}$ disks.`) : kk === 0 ? 'Con $k = 0$ no se ha desplegado nada. Sube $k$.' : `Cada recuadro $2^{j}$ tiene el color del disco $${n} - j$ y cuenta sus movimientos; las llaves son las $2^{${kk}}$ copias de la solución con $${n - kk}$ discos.`} />
        </div>
      </div>
    </Widget>
  );
}

function sup(n: number) {
  const s = '⁰¹²³⁴⁵⁶⁷⁸⁹';
  return String(n)
    .split('')
    .map((c) => s[Number(c)])
    .join('');
}
