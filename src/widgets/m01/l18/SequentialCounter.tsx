import { useState } from 'react';
import type { Locale } from '@/lib/i18n';
import { Widget, Slider, Readout, Callout, RichText, Legend, Button, useWidth } from '@/widgets/kit';
import { edgeGeom, arrowHead, sub, r2, type Pt } from './lib';

/*
  Interactivo 5 de m01-l18: el contador secuencial de Sinz.
  Pregunta: ¿cómo se dice «a lo sumo k de estas n variables» con O(n·k) cláusulas en lugar de C(n, k + 1)?
  Las variables auxiliares s_{i,j} forman un registro: s_{i,j} queda forzada a 1 cuando al menos j de x_1..x_i
  son verdaderas. El lector enciende y apaga las x_i y ve la propagación unitaria rellenar el registro: arrastre
  horizontal (s_{i−1,j} → s_{i,j}), subida en diagonal cuando x_i es verdadera (s_{i−1,j−1} ∧ x_i → s_{i,j}) y la
  cláusula de corte ¬x_i ∨ ¬s_{i−1,k}, que falla exactamente cuando aparece la verdadera número k + 1.
*/

const binom = (n: number, k: number) => {
  if (k < 0 || k > n) return 0;
  let r = 1;
  for (let i = 1; i <= k; i++) r = (r * (n - k + i)) / i;
  return Math.round(r);
};

export default function SequentialCounter({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [n, setN] = useState(8);
  const [k, setK] = useState(2);
  const [x, setX] = useState<boolean[]>([false, true, false, false, true, false, false, false, false, false]);
  const [wref, width] = useWidth<HTMLDivElement>(640);
  const narrow = width < 470;
  const fs = narrow ? 1.35 : 1;

  const kk = Math.min(k, n - 1);
  const xs = x.slice(0, n);
  const pref = xs.reduce<number[]>((a, v, i) => [...a, (i ? a[i - 1] : 0) + (v ? 1 : 0)], []);
  // valor forzado por propagación: s_{i,j} = 1 si al menos j de x_1..x_i son verdaderas (i = 1..n−1)
  const s = (i: number, j: number) => pref[i - 1] >= j;
  // primera cláusula de corte violada: x_i ∧ s_{i−1,k}
  const cut = (() => {
    for (let i = 2; i <= n; i++) if (xs[i - 1] && s(i - 1, kk)) return i;
    return -1;
  })();
  const total = pref[n - 1];
  // con exactamente k verdaderas y sin conflicto, la propagación unitaria fuerza a 0 todas las demás x
  const saturated = cut < 0 && total === kk;
  const forcedOff = (i: number) => saturated && !xs[i];

  const W = narrow ? 390 : 600;
  const left = narrow ? 60 : 70;
  const dx = (W - left - (narrow ? 22 : 30)) / Math.max(1, n - 1);
  const X = (i: number) => r2(left + (i - 1) * dx);
  const rowY = (j: number) => r2(86 + (j - 1) * 58);
  const H = rowY(kk) + 48;
  const R = narrow ? Math.min(16, r2(dx * 0.36)) : 14;
  const xY = 36;

  const clauses = 2 * n * kk + n - 3 * kk - 1;
  const aux = (n - 1) * kk;
  const naive = binom(n, kk + 1);

  const arrows: { from: Pt; to: Pt; on: boolean; kind: 'h' | 'd' | 'v' }[] = [];
  for (let i = 1; i <= n - 1; i++) {
    for (let j = 1; j <= kk; j++) {
      if (j === 1) arrows.push({ from: [X(i), xY], to: [X(i), rowY(1)], on: xs[i - 1], kind: 'v' });
      if (i > 1) {
        arrows.push({ from: [X(i - 1), rowY(j)], to: [X(i), rowY(j)], on: s(i - 1, j), kind: 'h' });
        if (j > 1) arrows.push({ from: [X(i - 1), rowY(j - 1)], to: [X(i), rowY(j)], on: s(i - 1, j - 1) && xs[i - 1], kind: 'd' });
      }
    }
  }

  return (
    <Widget
      locale={locale}
      onReset={() => {
        setN(8);
        setK(2);
        setX([false, true, false, false, true, false, false, false, false, false]);
      }}
      hint={en ? 'Toggle the x variables and see what unit propagation forces in the register.' : 'Pulsa las variables x para encenderlas o apagarlas y mira qué fuerza la propagación unitaria en el registro.'}
      controls={
        <>
          <Slider label={en ? 'Number of variables $n$' : 'Número de variables $n$'} value={n} min={3} max={10} step={1} onChange={setN} format={(v) => String(v)} />
          <Slider label={en ? 'Bound $k$ (at most $k$ true)' : 'Cota $k$ (a lo sumo $k$ verdaderas)'} value={k} min={1} max={4} step={1} onChange={setK} format={(v) => String(v)} />
          <Button onClick={() => setX(Array(10).fill(false))}>{en ? 'Turn all off' : 'Apagar todas'}</Button>
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'True / bound $k$' : 'Verdaderas / cota $k$'} value={`${total} / ${kk}`} />
          <Readout label={en ? 'Counter clauses, $2nk + n - 3k - 1$' : 'Cláusulas del contador, $2nk + n - 3k - 1$'} value={String(clauses)} emphasis />
          <Readout label={en ? 'Auxiliary variables, $(n - 1)k$' : 'Variables auxiliares, $(n - 1)k$'} value={String(aux)} />
          <Readout label={en ? String.raw`Without auxiliaries, $\binom{n}{k+1}$ clauses of ${kk + 1} literals` : String.raw`Sin auxiliares, $\binom{n}{k+1}$ cláusulas de ${kk + 1} literales`} value={String(naive)} />
          {cut > 0 ? (
            <Callout tone="warn">
              <RichText text={en ? `**Conflict.** $x_{${cut}}$ is true and $s_{${cut - 1},${kk}}$ was already forced (${kk} were true before): clause $\\lnot x_{${cut}} \\lor \\lnot s_{${cut - 1},${kk}}$ is false. Propagation detects this without search.` : `**Conflicto.** $x_{${cut}}$ es verdadera y $s_{${cut - 1},${kk}}$ ya está forzada (había ${kk} verdaderas antes): la cláusula $\\lnot x_{${cut}} \\lor \\lnot s_{${cut - 1},${kk}}$ es falsa. La propagación lo detecta sin buscar.`} />
            </Callout>
          ) : (
            <Callout tone="good">
              <RichText
                text={
                  en ? (saturated
                    ? `All clauses hold: ${total} = ${kk} are true. The bound is reached, and unit propagation forces every other $x$ to 0 (gray with dashed border): later ones through the cutoff, earlier ones through the sum read backwards.`
                    : `All clauses hold with these $s$ values: ${total} ≤ ${kk} are true.`) : saturated
                    ? `Todas las cláusulas se cumplen: hay ${total} = ${kk} verdaderas. La cota está alcanzada y la propagación unitaria fuerza a 0 todas las demás $x$ (en gris, con borde discontinuo): las posteriores por el corte, las anteriores por la suma leída al revés.`
                    : `Todas las cláusulas se cumplen con estos valores de $s$: hay ${total} ≤ ${kk} verdaderas.`
                }
              />
            </Callout>
          )}
        </>
      }
    >
      <div ref={wref} style={{ minWidth: 0 }}>
        <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{ display: 'block', background: 'var(--viz-surface)', border: '1px solid var(--line)', borderRadius: 8 }} role="img" aria-label={en ? 'Sequential counter register' : 'Registro del contador secuencial'}>
          {Array.from({ length: kk }, (_, j) => (
            <text key={j} x={10} y={r2(rowY(j + 1) + 4.5 * fs)} style={{ font: `600 ${r2(11 * fs)}px var(--font-sans)`, fill: 'var(--ink-3)' }}>
              {`≥ ${j + 1}`}
            </text>
          ))}
          {arrows.map((a, i) => {
            const geo = edgeGeom(a.from, a.to, a.kind === 'v' ? R + 2 : R, R + 2);
            const col = a.on ? (a.kind === 'd' || a.kind === 'v' ? 'var(--viz-2)' : 'var(--viz-1)') : 'var(--viz-grid)';
            return (
              <g key={i}>
                <path d={geo.d} stroke={col} strokeWidth={a.on ? 2.4 : 1.3} fill="none" />
                <path d={arrowHead(geo.tip, geo.dir, a.on ? 8 : 6)} fill={col} />
              </g>
            );
          })}
          {cut > 0 && (
            <g>
              <path d={edgeGeom([X(cut - 1), rowY(kk)], [X(cut), xY], R, R + 3, -18).d} stroke="var(--viz-8)" strokeWidth={3} fill="none" strokeDasharray="5 4" />
              <text x={X(cut)} y={r2(rowY(kk) + 4 * fs)} textAnchor="middle" style={{ font: `800 ${r2(20 * fs)}px var(--font-sans)`, fill: 'var(--viz-8)' }}>
                ✗
              </text>
            </g>
          )}
          {Array.from({ length: n - 1 }, (_, i) =>
            Array.from({ length: kk }, (_, j) => {
              const on = s(i + 1, j + 1);
              return (
                <g key={`${i}-${j}`}>
                  <circle cx={X(i + 1)} cy={rowY(j + 1)} r={R} fill={on ? 'var(--viz-1)' : 'var(--viz-surface)'} stroke={on ? 'var(--viz-1)' : 'var(--ink-3)'} strokeWidth={1.8} />
                  <text x={X(i + 1)} y={r2(rowY(j + 1) + 4 * fs)} textAnchor="middle" style={{ font: `italic 600 ${r2(10.5 * fs)}px var(--font-serif)`, fill: on ? 'var(--bg)' : 'var(--ink-2)', pointerEvents: 'none' }}>
                    {`s${sub(i + 1)},${sub(j + 1)}`}
                  </text>
                </g>
              );
            }),
          )}
          {xs.map((v, i) => (
            <g
              key={i}
              onClick={() => setX(x.map((b, t) => (t === i ? !b : b)))}
              style={{ cursor: 'pointer' }}
              role="button"
              tabIndex={0}
              aria-label={`x${i + 1} ${v ? (en ? 'true' : 'verdadera') : en ? 'false' : 'falsa'}`}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  setX(x.map((b, t) => (t === i ? !b : b)));
                }
              }}
            >
              <circle
                cx={X(i + 1)}
                cy={xY}
                r={R + 2}
                fill={v ? 'var(--viz-2)' : 'var(--bg)'}
                stroke={cut === i + 1 ? 'var(--viz-8)' : forcedOff(i) ? 'var(--ink-3)' : 'var(--viz-2)'}
                strokeWidth={cut === i + 1 ? 3 : 2}
                strokeDasharray={forcedOff(i) ? '4 3' : undefined}
              />
              <text x={X(i + 1)} y={r2(xY + 4.5 * fs)} textAnchor="middle" style={{ font: `italic 700 ${r2(13 * fs)}px var(--font-serif)`, fill: v ? 'var(--bg)' : forcedOff(i) ? 'var(--ink-3)' : 'var(--ink)', pointerEvents: 'none' }}>
                {`x${sub(i + 1)}`}
              </text>
            </g>
          ))}
        </svg>
        <div style={{ marginTop: '0.45rem' }}>
          <Legend
            items={[
              { label: en ? 'x true' : 'x verdadera', color: 'var(--viz-2)', kind: 'dot' },
              { label: en ? 'x forced to 0 (bound reached)' : 'x forzada a 0 (cota alcanzada)', color: 'var(--ink-3)', kind: 'dash' },
              { label: en ? 's forced to 1' : 's forzada a 1', color: 'var(--viz-1)', kind: 'dot' },
              { label: en ? 'carry: ¬s(i−1,j) ∨ s(i,j)' : 'arrastre: ¬s(i−1,j) ∨ s(i,j)', color: 'var(--viz-1)', kind: 'line' },
              { label: en ? 'sum: ¬x(i) ∨ ¬s(i−1,j−1) ∨ s(i,j)' : 'suma: ¬x(i) ∨ ¬s(i−1,j−1) ∨ s(i,j)', color: 'var(--viz-2)', kind: 'line' },
              { label: en ? 'violated cutoff' : 'corte violado', color: 'var(--viz-8)', kind: 'dash' },
            ]}
          />
        </div>
      </div>
    </Widget>
  );
}
