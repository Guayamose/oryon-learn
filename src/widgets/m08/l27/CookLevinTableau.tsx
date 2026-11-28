import type { Locale } from '@/lib/i18n';
import { useMemo, useState, type ReactNode } from 'react';
import { Widget, Segmented, Select, Button, Readout, Legend, LiveTex, Player, useStepper, RichText, Callout, useWidth, useNarrow, VIZ } from '@/widgets/kit';
import { px, COLS, ROWS, ALL_SYMS, isHead, simulate, analyze, allCerts, F, formulaSize, symTex, clauseTex } from './lib';

/*
  Interactivo 2 de m08-l27: la tabla de Cook-Levin.
  Pregunta: ¿cómo cabe la ejecución de una máquina de Turing en una fórmula booleana?
  Un verificador diminuto (acepta los certificados de 3 bits sin dos unos seguidos, es decir, los conjuntos independientes del
  camino 1-2-3) se ejecuta como una tabla de configuraciones, una por fila. Cada celda es un símbolo de cinta o un cabezal con
  su estado; la celda de abajo depende solo de las tres de arriba (regla local F). Al pulsar una celda se ve su ventana de 2×3
  y la cláusula que la restringe. El usuario puede corromper cualquier celda y ver qué ventanas, y qué cláusulas, se violan.
*/

const STATE_COLOR: Record<string, string> = { A: VIZ(1), B: VIZ(2), Y: VIZ(3), N: VIZ(8) };
const STATE_NAME: Record<string, string> = { A: 'A: el símbolo anterior no fue 1', B: 'B: el anterior fue 1', Y: 'Y: acepta', N: 'N: rechaza' };
const fmtInt = (n: number) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
const symLabel = (s: string) => (isHead(s) ? `cabezal ${s[0]} sobre ${s[1] === '_' ? 'blanco' : s[1]}` : s === '_' ? 'blanco' : `símbolo ${s}`);

export default function CookLevinTableau({ locale = 'es' }: { locale?: Locale }) {
  const tr = (es: string, en: string) => locale === 'en' ? en : es;
  const symbol = (s: string) => locale === 'en' ? (isHead(s) ? `head ${s[0]} on ${s[1] === '_' ? 'blank' : s[1]}` : s === '_' ? 'blank' : `symbol ${s}`) : symLabel(s);
  const state = (s: string) => locale === 'en' ? ({ A: 'A: previous symbol was not 1', B: 'B: previous symbol was 1', Y: 'Y: accept', N: 'N: reject' } as Record<string, string>)[s] : STATE_NAME[s];
  const [bits, setBits] = useState<number[]>([1, 0, 1]);
  const [over, setOver] = useState<Record<string, string>>({});
  const [sel, setSel] = useState<[number, number]>([1, 2]);
  const [wrapRef, W] = useWidth<HTMLDivElement>(560, 280);
  const narrow = useNarrow();
  const stepper = useStepper(ROWS, { interval: 900, startAtEnd: true });
  const shown = stepper.step;

  const real = useMemo(() => simulate(bits), [bits]);
  const table = useMemo(() => real.map((row, i) => row.map((c, j) => over[`${i},${j}`] ?? c)), [real, over]);
  const an = useMemo(() => analyze(table), [table]);
  const certs = useMemo(() => allCerts(), []);
  const size = useMemo(() => formulaSize(), []);
  const badSet = new Set(an.bad.map(([i, j]) => `${i},${j}`));
  const satisfied = an.startOk && an.bad.length === 0 && an.acceptOk;
  const nWin = (ROWS - 1) * COLS;
  const nOver = Object.keys(over).length;

  // ---------- geometría ----------
  const labW = narrow ? 30 : 40;
  const head = 20;
  const cs = Math.floor(Math.min(58, (W - labW - 6) / COLS));
  const Wsvg = labW + COLS * cs + 4;
  const Hsvg = head + ROWS * cs + 4;
  const cx = (j: number) => px(labW + j * cs);
  const cy = (i: number) => px(head + i * cs);

  const [si, sj] = sel;
  const selCell = table[si][sj];

  const setBitsAndKeep = (k: number, v: number) => {
    const b = bits.slice();
    b[k] = v;
    setBits(b);
    setOver({});
  };
  const setCell = (s: string) => {
    const key = `${si},${sj}`;
    const next = { ...over };
    if (s === real[si][sj]) delete next[key];
    else next[key] = s;
    setOver(next);
  };
  const reset = () => {
    setBits([1, 0, 1]);
    setOver({});
    setSel([1, 2]);
    stepper.setPlaying(false);
    stepper.setStep(ROWS - 1);
  };

  // ---------- celdas ----------
  const blank = (x: number, y: number, c: string) => <path d={`M ${px(x - cs * 0.15)} ${px(y - cs * 0.08)} v ${px(cs * 0.16)} h ${px(cs * 0.3)} v ${px(-cs * 0.16)}`} fill="none" stroke={c} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" />;
  const cells = [];
  for (let i = 0; i < ROWS; i++)
    for (let j = 0; j < COLS; j++) {
      const s = table[i][j];
      const x = cx(j);
      const y = cy(i);
      const live = i <= shown;
      const h = isHead(s);
      const col = h ? STATE_COLOR[s[0]] : 'var(--line-strong)';
      const sym = h ? s[1] : s;
      const bad = live && badSet.has(`${i},${j}`);
      const edited = over[`${i},${j}`] !== undefined;
      cells.push(
        <g
          key={`${i}-${j}`}
          role="button"
          tabIndex={live ? 0 : -1}
          aria-label={`${tr('Fila', 'Row')} ${i}, ${tr('columna', 'column')} ${j}: ${symbol(s)}${bad ? tr(', ventana ilegal', ', illegal window') : ''}`}
          opacity={live ? 1 : 0.16}
          style={{ cursor: live ? 'pointer' : 'default' }}
          onClick={() => live && setSel([i, j])}
          onKeyDown={(e) => {
            if (live && (e.key === 'Enter' || e.key === ' ')) {
              e.preventDefault();
              setSel([i, j]);
            }
          }}
        >
          <rect x={x + 1} y={y + 1} width={cs - 2} height={cs - 2} rx={5} fill={h ? `color-mix(in srgb, ${col} 30%, var(--viz-surface))` : sym === '_' ? 'var(--surface-sunken)' : 'var(--viz-surface)'} stroke={h ? col : 'var(--line)'} strokeWidth={h ? 2.2 : 1} />
          {sym === '_' ? blank(x + cs / 2, y + cs / 2 + cs * 0.06, 'var(--ink-3)') : (
            <text x={px(x + cs / 2)} y={px(y + cs / 2 + (h ? 3 : 1))} textAnchor="middle" dominantBaseline="central" style={{ font: `${sym === '1' || h ? 700 : 500} ${Math.round(cs * 0.4)}px var(--font-sans)`, fill: 'var(--ink)', pointerEvents: 'none' }}>
              {sym}
            </text>
          )}
          {h && (
            <text x={px(x + 6)} y={px(y + 5)} dominantBaseline="hanging" style={{ font: `800 ${Math.max(9, Math.round(cs * 0.24))}px var(--font-sans)`, fill: col, pointerEvents: 'none' }}>
              {s[0]}
            </text>
          )}
          {edited && <circle cx={px(x + cs - 8)} cy={px(y + 8)} r={3.2} fill={VIZ(5)} />}
          {bad && <rect x={x + 2} y={y + 2} width={cs - 4} height={cs - 4} rx={5} fill="none" stroke={VIZ(8)} strokeWidth={2.6} strokeDasharray="5 3" />}
        </g>,
      );
    }

  // ventana seleccionada
  const winTop = si - 1;
  const j0 = Math.max(0, sj - 1);
  const j1 = Math.min(COLS - 1, sj + 1);
  const winOverlay =
    si >= 1 ? (
      <g pointerEvents="none">
        <rect x={cx(j0) - 1} y={cy(winTop) - 1} width={px((j1 - j0 + 1) * cs + 2)} height={px(2 * cs + 2)} rx={8} fill={`color-mix(in srgb, ${VIZ(5)} 12%, transparent)`} stroke={VIZ(5)} strokeWidth={2.4} />
        <rect x={cx(sj) + 2} y={cy(si) + 2} width={cs - 4} height={cs - 4} rx={5} fill="none" stroke={VIZ(5)} strokeWidth={3.2} />
      </g>
    ) : (
      <rect x={cx(sj) + 1} y={cy(si) + 1} width={cs - 2} height={cs - 2} rx={5} fill="none" stroke={VIZ(5)} strokeWidth={3} pointerEvents="none" />
    );

  // explicación de la ventana
  let explain: ReactNode;
  if (si === 0) {
    explain = (
      <RichText text={locale === 'en' ? `**Row 0.** No window lies above it: the start clauses fix this row. The end cells are blank, cell 1 has the head in state $\\mathtt{A}$ on the certificate’s first bit, cells 2 and 3 contain the other two bits (the only free variables), and the rest are blank. ${an.startOk ? 'The row satisfies the start clauses.' : 'Here it **does not**: a cell’s start clause is violated.'}` : `**Fila 0.** No tiene ventana encima: la fijan las cláusulas de inicio. Las celdas de los extremos están en blanco, la celda 1 lleva el cabezal en el estado $\\mathtt{A}$ sobre el primer bit del certificado, las celdas 2 y 3 llevan los otros dos bits (las únicas variables libres) y el resto está en blanco. ${an.startOk ? 'La fila cumple las cláusulas de inicio.' : 'Aquí **no** las cumple: la cláusula de inicio de alguna celda queda violada.'}`} />
    );
  } else {
    const p = table[si - 1];
    const l = sj > 0 ? p[sj - 1] : null;
    const c = p[sj];
    const r = sj < COLS - 1 ? p[sj + 1] : null;
    const f = F(l ?? '_', c, r ?? '_');
    const legal = f === selCell;
    const triple = [l, c, r].filter((v): v is string => v !== null).map(symTex).join(',\\ ');
    explain = (
      <div>
        <RichText
          text={locale === 'en' ? `Window of cell $(${si}, ${sj})$. The three cells above${l === null || r === null ? ' (one virtual blank neighbor outside the table)' : ''} determine what goes below: $F(${triple}) = ${symTex(f)}$. The table has ${'$' + symTex(selCell) + '$'}: ${legal ? '**legal window**. Its clause is satisfied: if the three cells above match, the cell below follows the rule:' : '**illegal window**. This exact clause, which forbids that combination, is violated:'}` : `Ventana de la celda $(${si}, ${sj})$. Las tres celdas de arriba${l === null || r === null ? ' (una vecina virtual en blanco fuera de la tabla)' : ''} fijan lo que debe haber debajo: $F(${triple}) = ${symTex(f)}$. En la tabla hay ${'$' + symTex(selCell) + '$'}: ${legal ? '**ventana legal**. La cláusula que la acompaña se satisface (si las tres de arriba son esas, la de abajo es la que manda la regla):' : `**ventana ilegal**. Se viola exactamente esta cláusula, que prohíbe esa combinación:`}`}
        />
        <LiveTex tex={clauseTex(table, si, sj)} />
      </div>
    );
  }

  return (
    <Widget locale={locale}
      onReset={reset}
      hint={tr("Cambia el certificado (se vuelve a ejecutar la máquina), pulsa cualquier celda para ver su ventana de 2×3 y corrómpela con el selector: la cláusula violada aparece debajo.", "Change the certificate (the machine runs again), select any cell to see its 2×3 window, and corrupt it with the selector: the violated clause appears below.")}
      controls={
        <>
          {[0, 1, 2].map((k) => (
            <Segmented<string>
              key={k}
              label={`${tr('Bit', 'Bit')} $w_${k + 1}$ ${tr('del certificado', 'of the certificate')}`}
              value={String(bits[k])}
              onChange={(v) => setBitsAndKeep(k, Number(v))}
              options={[
                { value: '0', label: '0' },
                { value: '1', label: '1' },
              ]}
            />
          ))}
          <Select<string> label={tr("Contenido de la celda elegida", "Selected cell contents")} value={selCell} onChange={setCell} options={ALL_SYMS.map((s) => ({ value: s, label: symbol(s) }))} />
          <Button onClick={() => setOver({})} disabled={nOver === 0}>
            {tr('Restaurar la tabla', 'Restore the tableau')}
          </Button>
        </>
      }
      readouts={
        <>
          <Readout label={tr("Ventanas ilegales", "Illegal windows")} value={`${an.bad.length} ${tr('de', 'of')} ${nWin}`} emphasis color={an.bad.length === 0 ? VIZ(3) : VIZ(8)} />
          <Readout label={tr("Cláusulas de inicio", "Start clauses")} value={an.startOk ? tr("satisfechas", "satisfied") : tr("violadas", "violated")} color={an.startOk ? VIZ(3) : VIZ(8)} />
          <Readout label={tr("Cláusula de aceptación", "Acceptance clause")} value={an.acceptOk ? tr("satisfecha", "satisfied") : tr("violada", "violated")} color={an.acceptOk ? VIZ(3) : VIZ(8)} />
          <Readout label={tr("¿Satisface la fórmula?", "Does it satisfy the formula?")} value={satisfied ? tr("sí", "yes") : 'no'} emphasis />
          <Readout label={tr("Certificados aceptados", "Accepted certificates")} value={`${certs.filter((c) => c.ok).length} ${tr('de', 'of')} 8`} />
          <Readout label={tr("Variables $x_{i,j,s}$", "Variables $x_{i,j,s}$")} value={fmtInt(size.vars)} />
          <Readout label={tr("Cláusulas en total", "Total clauses")} value={fmtInt(size.total)} />
        </>
      }
    >
      <div ref={wrapRef} style={{ minWidth: 0 }}>
        <svg width={Wsvg} height={Hsvg} role="group" aria-label={tr("Tabla de configuraciones de la máquina de Turing", "Turing machine configuration tableau")} style={{ display: 'block', maxWidth: '100%' }}>
          {Array.from({ length: COLS }, (_, j) => (
            <text key={`h${j}`} x={px(cx(j) + cs / 2)} y={12} textAnchor="middle" style={{ font: '500 10.5px var(--font-sans)', fill: 'var(--ink-3)' }}>
              {j}
            </text>
          ))}
          {Array.from({ length: ROWS }, (_, i) => (
            <text key={`r${i}`} x={labW - 6} y={px(cy(i) + cs / 2)} textAnchor="end" dominantBaseline="central" style={{ font: `${i === 0 && !an.startOk ? 700 : 500} 11px var(--font-sans)`, fill: i === 0 && !an.startOk ? VIZ(8) : 'var(--ink-3)' }}>
              {narrow ? `t${i}` : `t = ${i}`}
            </text>
          ))}
          {cells}
          {winOverlay}
        </svg>
        <Player stepper={stepper} label={(s) => `${tr('fila', 'row')} ${s}`} />
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center', margin: '0.5rem 0.25rem' }}>
          <span style={{ font: '600 0.76rem var(--font-sans)', color: 'var(--ink-2)' }}>{tr('Certificados:', 'Certificates:')}</span>
          {certs.map((c) => {
            const active = c.bits.join('') === bits.join('');
            return (
              <button
                key={c.bits.join('')}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  setBits(c.bits);
                  setOver({});
                }}
                style={{
                  font: '600 0.76rem var(--font-mono)',
                  padding: '0.18rem 0.5rem',
                  borderRadius: 6,
                  cursor: 'pointer',
                  color: 'var(--ink)',
                  background: active ? `color-mix(in srgb, ${c.ok ? VIZ(3) : VIZ(8)} 28%, var(--viz-surface))` : 'var(--viz-surface)',
                  border: `1.5px solid ${c.ok ? VIZ(3) : VIZ(8)}`,
                }}
              >
                {c.bits.join('')} {c.ok ? '✓' : '✗'}
              </button>
            );
          })}
        </div>
        <div style={{ margin: '0 0.25rem' }}>{explain}</div>
        {an.bad.length > 0 && (
          <div style={{ marginTop: '0.4rem' }}>
            <Callout tone="warn">
              <RichText text={locale === 'en' ? `The corrupted table is **not** a computation: ${an.bad.length === 1 ? 'one illegal window is enough' : `${an.bad.length} illegal windows are enough`} to make a clause of $\\varphi_{\\text{mov}}$ false: the assignment describing this table does not satisfy the formula, whatever its last row says.` : `La tabla corrompida **no** es un cómputo: ${an.bad.length === 1 ? 'una ventana ilegal basta' : `${an.bad.length} ventanas ilegales`} para que alguna cláusula de $\\varphi_{\\text{mov}}$ quede falsa: la asignación que describe esta tabla no satisface la fórmula, diga lo que diga su última fila.`} />
            </Callout>
          </div>
        )}
        <div style={{ marginTop: '0.3rem' }}>
          <Legend
            items={[
              { label: state('A'), color: STATE_COLOR.A, kind: 'area' },
              { label: state('B'), color: STATE_COLOR.B, kind: 'area' },
              { label: state('Y'), color: STATE_COLOR.Y, kind: 'area' },
              { label: state('N'), color: STATE_COLOR.N, kind: 'area' },
              { label: tr("ventana de 2×3 elegida", "selected 2×3 window"), color: VIZ(5), kind: 'line' },
              { label: tr("celda editada", "edited cell"), color: VIZ(5), kind: 'dot' },
            ]}
          />
        </div>
      </div>
    </Widget>
  );
}
