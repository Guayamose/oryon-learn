import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useEffect, useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Readout, Callout, RichText, Tex, LineChart, Player, useStepper, useWidth, fmtBytes } from '@/widgets/kit';
import { r2 } from './lib';

/*
  Interactivo 3 de m01-l01: la explosión de la CNF por distribución.
  Pregunta: ¿cuánto cuesta pasar (x₁ ∧ y₁) ∨ ... ∨ (xₙ ∧ yₙ) a CNF con las leyes distributivas?
  El reproductor distribuye los términos uno a uno: cada término nuevo parte cada cláusula en dos, y la matriz de
  cláusulas (una columna por cláusula, una fila por par) se duplica. El deslizador de n lleva la cuenta a escala
  logarítmica, junto a la transformación de Tseitin, que crece linealmente a cambio de añadir variables.
*/

const CX = 'var(--viz-1)';
const CY = 'var(--viz-2)';
const CZ = 'var(--viz-5)';
const MAXCOLS = 128;

/** 1073741824 → «1 073 741 824» (espacio fino como separador de miles). */
const big = (x: number) => Math.round(x).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '\u2009');
/** 9 → «⁹»: exponentes en las marcas del eje logarítmico, que son texto plano. */
const sup = (e: number) => String(e).replace(/\d/g, (d) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[Number(d)]);
/** 1.3e7 → «1.3 · 10⁷» (exponente en superíndice, como en las marcas del eje); 0.25 → «0.25». */
const ratioText = (x: number) => {
  if (x < 1e4) return String(r2(x));
  const [m, e] = x.toExponential(1).split('e+');
  return `${m} · 10${sup(Number(e))}`;
};
const pow2tex =(n: number) => (n <= 20 ? big(2 ** n).replace(/\u2009/g, '\\,') : `2^{${n}}`);

function phiTex(n: number) {
  const t = (i: number) => `(x_{${i}} \\land y_{${i}})`;
  if (n <= 4) return Array.from({ length: n }, (_, i) => t(i + 1)).join(' \\lor ');
  return `${t(1)} \\lor ${t(2)} \\lor \\cdots \\lor ${t(n)}`;
}

/** cláusula j de la CNF de los k primeros términos: el bit i de j elige x_i (0) o y_i (1) */
const clauseTex = (j: number, k: number) => `(${Array.from({ length: k }, (_, i) => `${(j >> (k - 1 - i)) & 1 ? 'y' : 'x'}_{${i + 1}}`).join(' \\lor ')})`;

type View = 'dist' | 'tseitin';

export default function CnfBlowup({ locale = 'es' }: { locale?: Locale } = {}) {
  const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;
  const [n, setN] = useState(4);
  const [view, setView] = useState<View>('dist');
  const stepper = useStepper(n, { interval: 900, startAtEnd: true });
  const k = Math.min(n, stepper.step + 1);
  const [ref, W] = useWidth<HTMLDivElement>(600);

  useEffect(() => {
    stepper.setPlaying(false);
    stepper.setStep(n - 1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [n]);

  const reset = () => {
    setN(4);
    setView('dist');
    stepper.setPlaying(false);
    stepper.setStep(3);
  };

  const clauses = 2 ** n;
  const literals = n * 2 ** n;
  const tsClauses = 3 * n + 1;
  const tsLits = 8 * n;

  const series = useMemo(() => {
    const ns = Array.from({ length: 30 }, (_, i) => i + 1);
    return [
      { name: tr("CNF por distribución: $2^n$ cláusulas"), color: CX, points: ns.map((m) => [m, 2 ** m] as [number, number]) },
      { name: tr("literales de esa CNF: $n\\,2^n$"), color: CX, dashed: true, points: ns.map((m) => [m, m * 2 ** m] as [number, number]) },
      { name: tr("Tseitin: $3n + 1$ cláusulas"), color: CZ, points: ns.map((m) => [m, 3 * m + 1] as [number, number]) },
      { name: tr("literales de Tseitin: $8n$"), color: CZ, dashed: true, points: ns.map((m) => [m, 8 * m] as [number, number]) },
    ];
  }, [locale]);

  // matriz de cláusulas
  const cols = Math.min(2 ** k, MAXCOLS);
  const labelW = 34;
  const avail = Math.max(200, W - labelW - 4);
  const cw = Math.min(60, avail / cols);
  const gap = cw > 8 ? 2 : cw > 3 ? 1 : 0;
  const ch = Math.max(9, Math.min(24, 170 / Math.max(k, 1)));
  const matH = k * ch + 6;

  return (
    <Widget locale={locale}
      layout="bottom"
      onReset={reset}
      hint={tr("Reproduce la distribución término a término y después sube $n$: cada par nuevo duplica las cláusulas.")}
      controls={
        <>
          <Slider label={tr("Número de pares $n$")} value={n} min={1} max={30} step={1} onChange={setN} format={(v) => String(v)} />
          <Segmented
            label={tr("Conversión")}
            value={view}
            onChange={(v) => setView(v as View)}
            options={[
              { value: 'dist', label: tr("Distributiva (equivalente)") },
              { value: 'tseitin', label: tr("Tseitin (equisatisfacible)") },
            ]}
          />
        </>
      }
      readouts={
        <>
          <Readout label={tr("Cláusulas por distribución")} value={big(clauses)} color={CX} emphasis />
          <Readout label={tr("Literales por distribución")} value={big(literals)} />
          <Readout label={tr("Memoria a 4 bytes por literal")} value={fmtBytes(4 * literals)} />
          <Readout label={tr("Cláusulas con Tseitin")} value={`${tsClauses} (${en ? "with" : "con"} ${n} ${en ? "new variables" : "variables nuevas"})`} color={CZ} />
          <Readout label={tr("Cociente de tamaños (literales)")} value={ratioText(literals / tsLits)} />
          {n >= 20 && (
            <Callout tone="warn">
              <RichText text={en ? `With $n = ${n}$ the original formula has ${2 * n} literals, and no equivalent CNF has fewer than ${big(clauses)} clauses (${fmtBytes(4 * literals)}): this is not a failure of distribution; no converter preserving equivalence can do better.` : `Con $n = ${n}$ la fórmula original tiene ${2 * n} literales, y ninguna CNF equivalente baja de ${big(clauses)} cláusulas (${fmtBytes(4 * literals)}): no es un fallo del algoritmo de distribución, ningún conversor que preserve la equivalencia puede hacerlo mejor.`} />
            </Callout>
          )}
        </>
      }
    >
      <div style={{ fontSize: 'var(--text-sm)', color: 'var(--ink-2)', overflowX: 'auto', overflowY: 'hidden' }}>
        <Tex>{`\\varphi_{${n}} = ${phiTex(n)}`}</Tex>
      </div>

      {view === 'dist' ? (
        <>
          <div style={{ margin: '0.6rem 0 0.25rem', fontSize: 'var(--text-sm)', color: 'var(--ink-2)' }}>
            <RichText
              text={en ? `After distributing the first **${k}** terms: ${big(2 ** k)} clauses of ${k} literal${k === 1 ? '' : 's'}. Each column is a clause; each row chooses between $x_i$ and $y_i$.` : `Tras distribuir los **${k}** primeros términos: ${big(2 ** k)} cláusulas de ${k} literal${k === 1 ? '' : 'es'}. Cada columna es una cláusula; cada fila, la elección entre $x_i$ e $y_i$.`}
            />
          </div>
          <div ref={ref} style={{ width: '100%' }}>
            <svg width={r2(labelW + cols * cw + 2)} height={r2(matH)} role="img" aria-label={`${en ? "Matrix of" : "Matriz de"} ${2 ** k} ${en ? "clauses" : "cláusulas"}`} style={{ display: 'block' }}>
              {Array.from({ length: k }, (_, i) => (
                <text key={`l${i}`} x={labelW - 6} y={r2(i * ch + ch / 2 + 4)} textAnchor="end" style={{ font: `${ch >= 14 ? 11 : 9}px var(--font-mono)`, fill: 'var(--viz-text)' }}>
                  {ch >= 11 || i % 2 === 0 ? `${i + 1}` : ''}
                </text>
              ))}
              {Array.from({ length: cols }, (_, j) =>
                Array.from({ length: k }, (_, i) => {
                  const isY = ((j >> (k - 1 - i)) & 1) === 1;
                  const newest = k > 1 && i === k - 1;
                  return (
                    <rect
                      key={`${j}-${i}`}
                      x={r2(labelW + j * cw + gap / 2)}
                      y={r2(i * ch + 1)}
                      width={r2(Math.max(0.6, cw - gap))}
                      height={r2(ch - 2)}
                      rx={cw > 8 ? 3 : 0}
                      fill={isY ? CY : CX}
                      opacity={newest ? 1 : 0.72}
                    />
                  );
                }),
              )}
            </svg>
          </div>
          {2 ** k > MAXCOLS && (
            <div style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-3)' }}>
              {""}{tr("Se dibujan las")}{" "}{MAXCOLS} {""}{tr("primeras columnas de")}{" "}{big(2 ** k)}.
            </div>
          )}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.25rem 1rem', margin: '0.35rem 0 0', fontSize: 'var(--text-xs)', color: 'var(--ink-2)' }}>
            {[
              { c: CX, t: tr("la cláusula contiene $x_i$") },
              { c: CY, t: tr("la cláusula contiene $y_i$") },
            ].map((l) => (
              <span key={l.t}>
                <span style={{ display: 'inline-block', width: 10, height: 10, borderRadius: 3, background: l.c, marginRight: 5, verticalAlign: '-1px' }} />
                <RichText text={l.t} />
              </span>
            ))}
          </div>
          {2 ** k <= 8 && (
            <div style={{ marginTop: '0.4rem', fontSize: 'var(--text-sm)', overflowX: 'auto', overflowY: 'hidden' }}>
              <Tex>{Array.from({ length: 2 ** k }, (_, j) => clauseTex(j, k)).join(' \\land ')}</Tex>
            </div>
          )}
          <div style={{ marginTop: '0.5rem' }}>
            <Player locale={locale} stepper={stepper} label={(s) => `${s + 1} ${en ? "of" : "de"} ${n} ${en ? "terms" : "términos"}`} />
          </div>
        </>
      ) : (
        <div ref={ref} style={{ margin: '0.6rem 0 0', fontSize: 'var(--text-sm)', color: 'var(--ink-2)', display: 'grid', gap: '0.35rem' }}>
          <RichText text={en ? `One new variable $z_i$ per term and three clauses enforcing $z_i \\leftrightarrow (x_i \\land y_i)$, plus one clause requiring some $z_i$: ${tsClauses} clauses in total, ${tsLits} literals.` : `Una variable nueva $z_i$ por término y tres cláusulas que fuerzan $z_i \\leftrightarrow (x_i \\land y_i)$, más una cláusula que pide algún $z_i$: ${tsClauses} cláusulas en total, ${tsLits} literales.`} />
          <div style={{ overflowX: 'auto', overflowY: 'hidden', display: 'grid', gap: '0.15rem' }}>
            {Array.from({ length: Math.min(n, 4) }, (_, i) => (
              <Tex key={i}>{`(\\lnot z_{${i + 1}} \\lor x_{${i + 1}}) \\land (\\lnot z_{${i + 1}} \\lor y_{${i + 1}}) \\land (z_{${i + 1}} \\lor \\lnot x_{${i + 1}} \\lor \\lnot y_{${i + 1}})`}</Tex>
            ))}
            {n > 4 && <Tex>{'\\vdots'}</Tex>}
            <Tex>{`(${n <= 4 ? Array.from({ length: n }, (_, i) => `z_{${i + 1}}`).join(' \\lor ') : `z_1 \\lor z_2 \\lor \\cdots \\lor z_{${n}}`})`}</Tex>
          </div>
          <Callout tone="info">
            <RichText text={tr("No es **equivalente** a $\\varphi_n$ (tiene más variables), pero es **equisatisfacible**: tiene modelo si y solo si $\\varphi_n$ lo tiene, y de cada modelo se lee uno de $\\varphi_n$ olvidando los $z_i$. Para SAT basta.")} />
          </Callout>
        </div>
      )}

      <div style={{ marginTop: '0.9rem' }}>
        <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.2rem 0.25rem' }}>
          <RichText text={tr("Tamaño frente a $n$, en escala logarítmica")} />
        </div>
        <LineChart
          series={series}
          x={{ label: tr("n (pares)"), domain: [1, 30], format: (v) => String(Math.round(v)) }}
          y={{ label: tr("cuántos"), log: true, domain: [1, 4e10], format: (v) => (v >= 100 ? `10${sup(Math.round(Math.log10(v)))}` : String(v)) }}
          height={240}
          marker={n}
          endDots={false}
        />
        <div style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-3)', marginTop: '0.2rem' }}>
          <RichText text={en ? `With $n = ${n}$: $${pow2tex(n)}$ clauses versus $${tsClauses}$.` : `Con $n = ${n}$: $${pow2tex(n)}$ cláusulas frente a $${tsClauses}$.`} />
        </div>
      </div>
    </Widget>
  );
}
