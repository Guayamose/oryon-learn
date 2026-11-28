import type { Locale } from '@/lib/i18n';
import { useState } from 'react';
import { Widget, Button, Readout, Callout, Legend, RichText } from '@/widgets/kit';
import { ROUNDS, CAT_LABEL, CAT_LABEL_EN, type Category, gridGeom, ROW_COLORS, tup, int, r2, useNarrow, prod } from './lib';

type Guess = 'vista' | 'copia';
const CW = 30;
const colorOf = (v: number) => ROW_COLORS[Math.floor(v / 6) % 4];

/**
 * Interactivo 2 de m00-l04: apostar si una expresión devuelve una vista o una copia de
 * a = np.arange(24.0).reshape(4, 6) y ver después los punteros a memoria. Todas las rondas
 * están verificadas con NumPy 2 (np.shares_memory, strides, flags y puntero de datos).
 */
export default function ViewOrCopyGame({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [round, setRound] = useState(0);
  const [answers, setAnswers] = useState<(Guess | null)[]>(() => ROUNDS.map(() => null));
  const narrow = useNarrow();
  const done = round >= ROUNDS.length;
  const R = ROUNDS[Math.min(round, ROUNDS.length - 1)];
  const guess = done ? null : answers[round];
  const revealed = guess !== null;
  const correct = (i: number) => answers[i] !== null && (answers[i] === 'vista') === ROUNDS[i].view;
  const answered = answers.filter((a) => a !== null).length;
  const hits = ROUNDS.reduce((s, _, i) => s + (correct(i) ? 1 : 0), 0);

  const answer = (g: Guess) => {
    if (revealed) return;
    setAnswers((a) => a.map((x, i) => (i === round ? g : x)));
  };

  // fallos por categoría (para el resumen)
  const misses: Partial<Record<Category, number>> = {};
  ROUNDS.forEach((r, i) => {
    if (answers[i] !== null && !correct(i)) misses[r.cat] = (misses[r.cat] ?? 0) + 1;
  });

  /* ------------------------------ geometría ------------------------------ */
  const PAD = 18;
  const geom = gridGeom(R.shape.length ? R.shape : [1], CW, narrow ? 11 : 16, narrow ? 12 : 12);
  const per = narrow ? 12 : 24;
  const ROWH = CW + 30;
  const stripW = per * CW;
  const width = Math.max(geom.w, stripW) + 2 * PAD;
  const gx = PAD + (width - 2 * PAD - geom.w) / 2;
  const gy = 22;
  const s1 = gy + geom.h + 46; // tira de a
  const s1H = Math.ceil(24 / per) * ROWH;
  const nCopy = prod(R.shape);
  const s2 = s1 + s1H + 34;
  const s2H = Math.ceil(nCopy / per) * ROWH;
  const height = (revealed && !R.view ? s2 + s2H : s1 + s1H) + 4;
  const sx = PAD + (width - 2 * PAD - stripW) / 2;
  const pos = (k: number, y0: number) => ({ x: sx + (k % per) * CW, y: y0 + Math.floor(k / per) * ROWH });

  // referencias de la vista a cada posición de a (con broadcasting, varias por posición)
  const refCount = new Array(24).fill(0);
  if (revealed) R.values.forEach((v) => (refCount[v] += 1));

  const cell = (k: number, y0: number, v: number, mode: 'view' | 'read' | 'idle' | 'new') => {
    const p = pos(k, y0);
    const strong = mode === 'view' || mode === 'new';
    return (
      <g key={`${y0}-${k}`}>
        <rect
          x={r2(p.x + 1)}
          y={r2(p.y)}
          width={CW - 2}
          height={CW - 2}
          rx={4}
          fill={colorOf(v)}
          fillOpacity={strong ? 0.34 : mode === 'read' ? 0.12 : 0.07}
          stroke={strong ? colorOf(v) : mode === 'read' ? 'var(--ink-2)' : 'var(--line-strong)'}
          strokeWidth={mode === 'read' ? 1.3 : 1}
          strokeDasharray={mode === 'read' ? '3 2' : undefined}
        />
        <text x={r2(p.x + CW / 2)} y={r2(p.y + CW / 2 + 4)} textAnchor="middle" fontSize={12} fontFamily="var(--font-mono)" fill={strong ? 'var(--ink)' : 'var(--ink-3)'}>
          {v}
        </text>
        <text x={r2(p.x + CW / 2)} y={r2(p.y + CW + 9)} textAnchor="middle" fontSize={8.5} fontFamily="var(--font-mono)" fill="var(--ink-3)">
          {k * 8}
        </text>
        {mode === 'view' && refCount[k] > 1 && (
          <text x={r2(p.x + CW - 3)} y={r2(p.y - 3)} textAnchor="end" fontSize={9.5} fontWeight={700} fill="var(--viz-5)">
            ×{refCount[k]}
          </text>
        )}
      </g>
    );
  };

  const dots = (
    <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', alignItems: 'center' }} aria-label={en ? "Progress" : "Progreso"}>
      {ROUNDS.map((_, i) => {
        const a = answers[i];
        const bg = a === null ? 'transparent' : correct(i) ? 'var(--status-good)' : 'var(--viz-8)';
        return (
          <button
            key={i}
            type="button"
            onClick={() => setRound(i)}
            aria-label={`${en ? 'Round' : 'Ronda'} ${i + 1}`}
            style={{
              width: 14,
              height: 14,
              borderRadius: 999,
              padding: 0,
              cursor: 'pointer',
              border: `1.5px solid ${i === round ? 'var(--ink)' : a === null ? 'var(--line-strong)' : bg}`,
              background: bg,
            }}
          />
        );
      })}
    </div>
  );

  return (
    <Widget locale={locale}
      layout="bottom"
      hint={en ? "Make a guess before revealing the answer. The dots track progress and let you revisit any round." : "Apuesta antes de mirar. Los puntos de arriba llevan la cuenta y permiten volver a cualquier ronda."}
      onReset={() => {
        setAnswers(ROUNDS.map(() => null));
        setRound(0);
      }}
      readouts={
        done ? undefined : (
          <>
            <Readout label="`r.shape`" value={revealed ? tup(R.shape) : '?'} />
            <Readout label="`r.strides`" value={revealed ? tup(R.strides) : '?'} emphasis />
            <Readout label={en ? "Offset relative to `a`" : "offset respecto a `a`"} value={revealed ? (R.view ? `${int(R.offset ?? 0)} B` : (en ? "separate buffer" : "buffer propio")) : '?'} />
            <Readout label="`np.shares_memory(a, r)`" value={revealed ? (R.view ? 'True' : 'False') : '?'} color={revealed ? (R.view ? 'var(--viz-3)' : 'var(--viz-8)') : undefined} />
            <Readout label={en ? "C / F contiguous · writable" : "C / F contiguo · escribible"} value={revealed ? `${R.C ? (en ? "yes" : "sí") : 'no'} / ${R.F ? (en ? "yes" : "sí") : 'no'} · ${R.writeable ? (en ? "yes" : "sí") : 'no'}` : '?'} />
          </>
        )
      }
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem 1rem', flexWrap: 'wrap', padding: '0 0.25rem 0.5rem' }}>
        {dots}
        <span style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-2)', fontWeight: 600 }}>
          {en ? 'Correct' : 'Aciertos'}: {hits} {en ? 'of' : 'de'} {answered}
        </span>
      </div>

      {done ? (
        <div style={{ padding: '0.75rem 0.5rem 0.5rem', display: 'grid', gap: '0.75rem' }}>
          <div style={{ fontSize: '1.15em', fontWeight: 650 }}>
            {en ? 'Result' : 'Resultado'}: {hits} {en ? 'of' : 'de'} {ROUNDS.length}
          </div>
          {Object.keys(misses).length ? (
            <Callout tone="warn">
              <RichText
                text={(en ? `Misses by category: ${(Object.keys(misses) as Category[]).map((c) => `${CAT_LABEL_EN[c]} (${misses[c]})`).join(', ')}. Select the red dots to review those rounds.` : `Fallos por tipo: ${(Object.keys(misses) as Category[]).map((c) => `${CAT_LABEL[c]} (${misses[c]})`).join(', ')}. Pulsa los puntos rojos para repasar esas rondas.`)}
              />
            </Callout>
          ) : (
            <Callout tone="good">
              <RichText text={en ? "Every answer is correct. Your model of strides matches NumPy's behavior." : "Ningún fallo: tu modelo mental de strides coincide con el de NumPy."} />
            </Callout>
          )}
          <RichText
            as="div"
            text={en ? "Basic slicing, `.T`, `broadcast_to`, and reshapes that split axes or merge compatible axes return views. Advanced indexing, masks, `astype` by default, and reshapes that must merge across gaps return copies." : "La regla que resume las doce rondas: el slicing básico, `.T`, `broadcast_to` y los reshape que solo parten ejes (o fusionan ejes compatibles) son vistas; el indexado avanzado, las máscaras, `astype` y los reshape que tendrían que fusionar ejes con un hueco entre ellos son copias."}
          />
          <div>
            <Button
              variant="primary"
              onClick={() => {
                setAnswers(ROUNDS.map(() => null));
                setRound(0);
              }}
            >
              {en ? 'Play again' : 'Jugar otra vez'}
            </Button>
          </div>
        </div>
      ) : (
        <>
          <div style={{ padding: '0 0.25rem', fontSize: 'var(--text-xs)', color: 'var(--ink-3)' }}>
            {en ? 'Round' : 'Ronda'} {round + 1} {en ? 'of' : 'de'} {ROUNDS.length} · <code>a = np.arange(24.0).reshape(4, 6)</code>, strides <code>(48, 8)</code>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem 1rem', flexWrap: 'wrap', padding: '0.5rem 0.25rem 0.6rem' }}>
            <code style={{ fontSize: '1.2em', fontWeight: 600, padding: '0.25rem 0.6rem', borderRadius: 6, background: 'var(--surface-2)', border: '1px solid var(--line)', overflowWrap: 'anywhere' }}>
              r = {R.expr}
            </code>
            <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
              <Button variant={guess === 'vista' ? 'primary' : 'default'} onClick={() => answer('vista')} disabled={revealed && guess !== 'vista'}>
                {en ? 'View' : 'Vista'}
              </Button>
              <Button variant={guess === 'copia' ? 'primary' : 'default'} onClick={() => answer('copia')} disabled={revealed && guess !== 'copia'}>
                {en ? 'Copy' : 'Copia'}
              </Button>
            </div>
          </div>

          <svg viewBox={`0 0 ${r2(width)} ${r2(height)}`} width="100%" style={{ display: 'block', maxWidth: `${Math.round(width * 1.1)}px`, margin: '0 auto' }} role="img" aria-label={en ? "Result r and memory of a" : "El resultado r y la memoria de a"}>
            <text x={r2(sx)} y={12} fontSize={11.5} fontWeight={600} fill="var(--ink-2)">
              {(en ? `r: shape ${tup(R.shape)}. Each value is also its position in a.` : `r: forma ${tup(R.shape)}; cada valor es también su posición en a`)}
            </text>
            {(
              <g transform={`translate(${r2(gx)}, ${gy})`}>
                {geom.labels.map((t, i) => (
                  <text key={i} x={r2(t.x)} y={r2(t.y)} textAnchor={t.anchor} fontSize={9.5} fontFamily="var(--font-mono)" fill="var(--ink-3)">
                    {t.t}
                  </text>
                ))}
                {R.values.map((v, f) => {
                  const p = geom.cells[f];
                  return (
                    <g key={f}>
                      <rect x={r2(p.x + 1)} y={r2(p.y + 1)} width={CW - 2} height={CW - 2} rx={4} fill={colorOf(v)} fillOpacity={0.3} stroke={colorOf(v)} strokeWidth={1} />
                      <text x={r2(p.x + CW / 2)} y={r2(p.y + CW / 2 + 5)} textAnchor="middle" fontSize={12} fontFamily="var(--font-mono)" fill="var(--ink)">
                        {v}
                      </text>
                    </g>
                  );
                })}
              </g>
            )}
            <text x={r2(sx)} y={r2(s1 - 14)} fontSize={11.5} fontWeight={600} fill="var(--ink-2)">
              {revealed ? (R.view ? (en ? "a buffer: bytes referenced by r" : "buffer de a: los bytes a los que apunta r") : (en ? "a buffer: bytes read during the copy" : "buffer de a: los bytes que se leyeron al copiar")) : (en ? "a buffer (position and first byte)" : "buffer de a (posición y byte inicial)")}
            </text>
            {Array.from({ length: 24 }, (_, k) => cell(k, s1, k, !revealed ? 'idle' : R.view ? (refCount[k] ? 'view' : 'idle') : refCount[k] ? 'read' : 'idle'))}
            {revealed && R.view && (
              (() => {
                const p = pos((R.offset ?? 0) / 8, s1);
                return (
                  <g>
                    <path d={`M${r2(p.x + CW / 2)},${r2(p.y + CW + 12)} l-5,8 h10 z`} fill="var(--accent)" />
                    <text x={r2(Math.min(Math.max(p.x + CW / 2, sx + 26), sx + stripW - 26))} y={r2(p.y + CW + 29)} textAnchor="middle" fontSize={10} fontWeight={600} fill="var(--accent)">
                      offset
                    </text>
                  </g>
                );
              })()
            )}
            {revealed && !R.view && (
              <>
                <text x={r2(sx)} y={r2(s2 - 14)} fontSize={11.5} fontWeight={600} fill="var(--viz-8)">
                  {en ? 'new buffer for r' : 'buffer nuevo de r'} ({nCopy * 8} {en ? 'bytes allocated' : 'bytes reservados'})
                </text>
                {R.values.map((v, k) => cell(k, s2, v, 'new'))}
              </>
            )}
          </svg>

          {revealed && (
            <div style={{ display: 'grid', gap: '0.5rem', padding: '0.5rem 0.25rem 0.2rem' }}>
              <Callout tone={correct(round) ? 'good' : 'warn'}>
                <RichText text={(en ? `${correct(round) ? 'Correct' : 'Incorrect'}. It is a **${R.view ? 'view' : 'copy'}**. ${R.whyEn}` : `${correct(round) ? 'Correcto' : 'No'}: es una **${R.view ? 'vista' : 'copia'}**. ${R.why}`)} />
              </Callout>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                <Legend
                  items={
                    R.view
                      ? [{ label: (en ? "bytes of a referenced by r" : "bytes de a a los que apunta r"), color: 'var(--viz-1)', kind: 'area' }, ...(R.values.length > new Set(R.values).size ? [{ label: (en ? "×k: k elements of r share a byte" : "×k: k elementos de r comparten byte"), color: 'var(--viz-5)', kind: 'dot' as const }] : [])]
                      : [
                          { label: (en ? "read during the copy" : "leídos al copiar"), color: 'var(--ink-2)', kind: 'dash' },
                          { label: (en ? "new buffer" : "buffer nuevo"), color: 'var(--viz-8)', kind: 'area' },
                        ]
                  }
                />
                <Button variant="primary" onClick={() => setRound((r) => r + 1)}>
                  {round + 1 < ROUNDS.length ? (en ? "Next round" : "Siguiente ronda") : (en ? "Show result" : "Ver resultado")}
                </Button>
              </div>
            </div>
          )}
        </>
      )}
    </Widget>
  );
}
