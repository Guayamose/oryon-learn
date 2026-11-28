import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useMemo, useState } from 'react';
import { Widget, Slider, Toggle, Button, ControlGroup, Readout, Callout, RichText } from '@/widgets/kit';
import { HUNT_CASES, TEST_KINDS, TEST_LABEL, makeHuntData, runHunt, sci, useNarrow, type TestKind, type HuntId, type TestOutcome } from './lib';

/*
  Interactivo 3 de m00-l08: caza de bugs con tests.
  Pregunta: ¿qué tipo de test detecta qué bug? ¿Basta uno?
  Cinco funciones, cada una en dos versiones (correcta y con un bug sutil), calculadas en float32 como lo haría un
  kernel real. Cuatro tipos de test (referencia en float64, relación metamórfica, propiedad, caso con solución
  cerrada) se ejecutan de verdad sobre las dos versiones con datos aleatorios. Cada celda dice si el test detecta el
  bug, si no lo ve o si da una falsa alarma (falla con la versión correcta). El deslizador fija la rtol de todas las
  comparaciones; los interruptores eligen qué tipos forman la batería.
*/

const C_DET = 'var(--viz-3)';
const C_MISS = 'var(--ink-3)';
const C_FA = 'var(--status-warning)';

const SHORT: Record<TestKind, string> = { ref: 'Ref.', meta: 'Metam.', prop: 'Prop.', closed: 'Cerrado' };

type Verdict = 'det' | 'miss' | 'fa';
const verdictOf = (o: TestOutcome): Verdict => (!o.passOk ? 'fa' : o.passBug ? 'miss' : 'det');
const VERDICT_TEXT: Record<Verdict, string> = { det: 'detecta', miss: 'no lo ve', fa: 'falsa alarma' };

function Badge({ v, dim, locale }: { v: Verdict; dim: boolean; locale: Locale }) {
  const color = v === 'det' ? C_DET : v === 'fa' ? C_FA : C_MISS;
  const icon = v === 'det' ? '✓' : v === 'fa' ? '!' : '·';
  return (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: '0.3rem',
        padding: '0.15rem 0.45rem',
        borderRadius: 999,
        font: '600 0.74rem var(--font-sans)',
        color: v === 'miss' ? 'var(--ink-3)' : 'var(--ink)',
        background: v === 'miss' ? 'transparent' : `color-mix(in srgb, ${color} 22%, var(--viz-surface))`,
        border: `1px solid ${v === 'miss' ? 'var(--line)' : color}`,
        opacity: dim ? 0.38 : 1,
        whiteSpace: 'nowrap',
      }}
    >
      <span aria-hidden="true" style={{ fontWeight: 800, color: v === 'miss' ? 'var(--ink-3)' : color }}>
        {icon}
      </span>
      {locale === 'en' ? english[VERDICT_TEXT[v]] : VERDICT_TEXT[v]}
    </span>
  );
}

export default function BugHunt({ locale = 'es' }: { locale?: Locale } = {}) {
  const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;
  const measurement = (text: string) => en ? text.replaceAll('máx', 'max').replaceAll('referencia', 'reference').replace('suma de una fila', 'row sum').replace('forma', 'shape').replace('valores finitos', 'finite values').replace('frente a', 'versus').replace('con γ', 'with γ').replace('permutado', 'permuted').replace('que debe ser', 'which must be').replace('constante', 'constant') : text;
  const narrow = useNarrow();
  const [lr, setLr] = useState(-3);
  const [seed, setSeed] = useState(0);
  const [suite, setSuite] = useState<Record<TestKind, boolean>>({ ref: true, meta: false, prop: false, closed: false });
  const [sel, setSel] = useState<{ id: HuntId; kind: TestKind }>({ id: 'std', kind: 'ref' });

  const rtol = 10 ** lr;
  const data = useMemo(() => makeHuntData(seed), [seed]);
  const cache = useMemo(() => new Map<string, number>(), [data]); // eslint-disable-line react-hooks/exhaustive-deps
  const grid = useMemo(() => HUNT_CASES.map((c) => TEST_KINDS.map((k) => runHunt(c.id, k, data, rtol, cache))), [data, rtol, cache]);

  const kinds = TEST_KINDS.filter((k) => suite[k]);
  const caught = HUNT_CASES.filter((_, i) => kinds.some((k) => verdictOf(grid[i][TEST_KINDS.indexOf(k)]) === 'det')).length;
  const falseAlarms = HUNT_CASES.reduce((acc, _, i) => acc + kinds.filter((k) => verdictOf(grid[i][TEST_KINDS.indexOf(k)]) === 'fa').length, 0);
  const perKind = TEST_KINDS.map((k, j) => grid.filter((row) => verdictOf(row[j]) === 'det').length);

  const ci = HUNT_CASES.findIndex((c) => c.id === sel.id);
  const cj = TEST_KINDS.indexOf(sel.kind);
  const o = grid[ci][cj];
  const v = verdictOf(o);

  const status = (() => {
    if (kinds.length === 0) return { tone: 'info' as const, text: tr("Activa al menos un tipo de test para formar la batería.") };
    if (falseAlarms > 0) return { tone: 'warn' as const, text: en ? `${falseAlarms} test${falseAlarms === 1 ? '' : 's'} fail on the correct implementation: at rtol = ${sci(rtol, 1)}, tolerance is stricter than float32 rounding. A test that fails without a bug ends up ignored.` : `${falseAlarms === 1 ? 'Un test falla' : `${falseAlarms} tests fallan`} con la implementación correcta: con rtol = ${sci(rtol, 1)} la tolerancia es más estricta que el redondeo de float32. Un test que falla sin bug acaba ignorándose.` };
    if (caught === 5 && kinds.length < 4) return { tone: 'good' as const, text: en ? 'This suite detects all five bugs without false alarms.' : 'Esta batería detecta los cinco bugs sin falsas alarmas.' };
    if (caught === 5) return { tone: 'good' as const, text: tr("Los cuatro tipos juntos detectan los cinco bugs sin falsas alarmas. Ninguno lo consigue solo.") };
    if (kinds.length === 1) return { tone: 'warn' as const, text: en ? `Using only ${tr(TEST_LABEL[kinds[0]]).toLowerCase()} tests misses ${5 - caught} of the 5 bugs. Try combining types.` : `Solo con tests de tipo «${TEST_LABEL[kinds[0]].toLowerCase()}» ${5 - caught === 1 ? 'se escapa 1' : `se escapan ${5 - caught}`} de los 5 bugs. Prueba a combinar tipos.` };
    return { tone: 'info' as const, text: en ? `The suite detects ${caught} of 5. Which type covers the rest?` : `La batería detecta ${caught} de 5. ¿Qué tipo cubre lo que falta?` };
  })();

  const cols = narrow ? 'minmax(0, 2.3fr) repeat(4, minmax(0, 1fr))' : 'minmax(0, 1.6fr) repeat(4, minmax(0, 1fr))';

  return (
    <Widget locale={locale}
      layout="bottom"
      hint={tr("Elige los tipos de test de la batería y ajusta rtol. Pulsa una celda para ver el test y sus números.")}
      onReset={() => {
        setLr(-3);
        setSeed(0);
        setSuite({ ref: true, meta: false, prop: false, closed: false });
        setSel({ id: 'std', kind: 'ref' });
      }}
      controls={
        <>
          <ControlGroup title={tr("Tipos de test en la batería")}>
            <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr) minmax(0, 1fr)' : 'minmax(0, 1fr)', gap: '0.35rem 0.8rem' }}>
              {TEST_KINDS.map((k) => (
                <div key={k} style={{ minWidth: 0 }}>
                  <Toggle label={tr(TEST_LABEL[k])} checked={suite[k]} onChange={(b) => setSuite((s) => ({ ...s, [k]: b }))} />
                </div>
              ))}
            </div>
          </ControlGroup>
          <ControlGroup title={tr("Comparaciones numéricas")}>
            <Slider label={tr("rtol de los tests (atol = rtol)")} value={lr} min={-8} max={-1} step={0.25} onChange={setLr} format={(x) => sci(10 ** x, 1)} />
            <Button onClick={() => setSeed((s) => (s + 1) % 50)}>{""}{tr("Otros datos (semilla")}{" "}{seed})</Button>
          </ControlGroup>
        </>
      }
      readouts={
        <>
          <Readout label={tr("Bugs detectados por la batería")} value={`${caught} ${en ? "of" : "de"} 5`} emphasis={caught === 5} color={C_DET} />
          <Readout label={tr("Falsas alarmas")} value={String(falseAlarms)} color={C_FA} emphasis={falseAlarms > 0} />
          <Callout tone={status.tone}>
            <RichText text={status.text} />
          </Callout>
        </>
      }
    >
      <div style={{ minWidth: 0 }}>
        <div role="table" aria-label={tr("Resultado de cada tipo de test sobre cada función")} style={{ display: 'grid', gridTemplateColumns: cols, gap: narrow ? '0.3rem 0.25rem' : '0.35rem 0.5rem', alignItems: 'center' }}>
          <div role="columnheader" style={{ font: '600 0.74rem var(--font-sans)', color: 'var(--ink-3)' }}>
            {""}{tr("Función y bug plantado")}{"\n          "}</div>
          {TEST_KINDS.map((k, j) => (
            <div key={k} role="columnheader" style={{ font: '650 0.78rem var(--font-sans)', color: suite[k] ? 'var(--ink)' : 'var(--ink-3)', textAlign: 'center', minWidth: 0 }}>
              {tr(narrow ? SHORT[k] : TEST_LABEL[k])}
              <div style={{ font: '500 0.7rem var(--font-sans)', color: 'var(--ink-3)' }}>{perKind[j]} {en ? "of" : "de"} 5</div>
            </div>
          ))}
          {HUNT_CASES.map((c, i) => (
            <div key={c.id} role="row" style={{ display: 'contents' }}>
              <div role="rowheader" style={{ minWidth: 0, borderTop: '1px solid var(--line)', paddingTop: '0.35rem' }}>
                <div style={{ font: '650 0.8rem var(--font-sans)', color: 'var(--ink)' }}>{tr(c.title)}</div>
                <div style={{ font: '450 0.72rem var(--font-sans)', color: 'var(--viz-8)', overflowWrap: 'anywhere' }}>{tr(c.bug)}</div>
              </div>
              {TEST_KINDS.map((k, j) => {
                const vv = verdictOf(grid[i][j]);
                const active = sel.id === c.id && sel.kind === k;
                return (
                  <button
                    key={k}
                    type="button"
                    role="cell"
                    onClick={() => setSel({ id: c.id, kind: k })}
                    aria-pressed={active}
                    aria-label={`${tr(c.title)}, ${tr(TEST_LABEL[k])}: ${tr(VERDICT_TEXT[vv])}`}
                    style={{
                      minWidth: 0,
                      display: 'flex',
                      justifyContent: 'center',
                      padding: narrow ? '0.35rem 0' : '0.4rem 0.2rem',
                      borderTop: '1px solid var(--line)',
                      border: active ? '1.5px solid var(--ink-2)' : '1.5px solid transparent',
                      borderRadius: 8,
                      background: active ? 'var(--surface-2)' : 'transparent',
                      cursor: 'pointer',
                      overflow: 'hidden',
                    }}
                  >
                    {narrow ? (
                      <span style={{ font: '800 0.95rem var(--font-sans)', color: vv === 'det' ? C_DET : vv === 'fa' ? C_FA : C_MISS, opacity: suite[k] ? 1 : 0.4 }} aria-hidden="true">
                        {vv === 'det' ? '✓' : vv === 'fa' ? '!' : '·'}
                      </span>
                    ) : (
                      <Badge locale={locale} v={vv} dim={!suite[k]} />
                    )}
                  </button>
                );
              })}
            </div>
          ))}
        </div>

        <div style={{ marginTop: '0.75rem', padding: '0.6rem 0.75rem', border: '1px solid var(--line)', borderRadius: 10, background: 'var(--surface-1, var(--surface-2))' }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem 0.8rem', alignItems: 'baseline', marginBottom: '0.35rem' }}>
            <span style={{ font: '700 0.85rem var(--font-sans)' }}>
              {tr(HUNT_CASES[ci].title)} · {tr(TEST_LABEL[sel.kind])}
            </span>
            <Badge locale={locale} v={v} dim={false} />
          </div>
          <pre style={{ margin: 0, font: '500 0.76rem/1.45 var(--font-mono)', color: 'var(--ink-2)', background: 'var(--surface-2)', borderRadius: 6, padding: '0.45rem 0.6rem', whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{HUNT_CASES[ci].code[sel.kind]}</pre>
          <div style={{ marginTop: '0.45rem', font: '500 0.76rem var(--font-sans)', color: 'var(--ink-3)' }}>{""}{tr("Se mide:")}{" "}{measurement(o.what)}</div>
          <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'repeat(3, minmax(0, 1fr))', gap: '0.25rem 1rem', marginTop: '0.2rem', font: '500 0.78rem var(--font-sans)', color: 'var(--ink-2)' }}>
            <div>
              <span style={{ color: 'var(--ink-3)' }}>{""}{tr("Versión correcta:")}{" "}</span>
              <b style={{ fontVariantNumeric: 'tabular-nums' }}>{sci(o.errOk)}</b> <span style={{ color: o.passOk ? C_DET : C_FA }}>{o.passOk ? tr("pasa") : tr("falla")}</span>
            </div>
            <div>
              <span style={{ color: 'var(--ink-3)' }}>{""}{tr("Con el bug:")}{" "}</span>
              <b style={{ fontVariantNumeric: 'tabular-nums' }}>{sci(o.errBug)}</b> <span style={{ color: o.passBug ? 'var(--ink-3)' : C_DET }}>{o.passBug ? tr("pasa") : tr("falla")}</span>
            </div>
            <div>
              <span style={{ color: 'var(--ink-3)' }}>{sel.kind === 'prop' && sel.id === 'returns' ? tr("Cota: ") : tr("Tolerancia: ")}</span>
              <b style={{ fontVariantNumeric: 'tabular-nums' }}>
                {sel.kind === 'prop' && sel.id === 'linear' ? tr("no se usa") : sel.kind === 'prop' && sel.id === 'returns' ? sci(o.tol) : sel.kind === 'prop' && sel.id === 'std' ? `4.2·rtol = ${sci(o.tol)}` : `rtol = atol = ${sci(rtol, 1)}`}
              </b>
            </div>
          </div>
        </div>
      </div>
    </Widget>
  );
}
