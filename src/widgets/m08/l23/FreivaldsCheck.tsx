import { useMemo, useState, type CSSProperties, type ReactNode } from 'react';
import { Widget, Segmented, Button, ControlGroup, Readout, Callout, RichText, rng } from '@/widgets/kit';
import { sciTex, fx, grp } from './lib';

/*
  Interactivo 3 de m08-l23: pillar un producto incorrecto.
  Pregunta: ¿cuántos vectores aleatorios hacen falta para descubrir que C ≠ AB sin recalcular AB?
  El lector estropea entradas de C (clic: +1, −1, nada), elige o sortea r y ve A(Br) frente a Cr. La rejilla de los
  2ⁿ vectores r ∈ {0,1}ⁿ colorea los que detectan el error: siempre al menos la mitad si C ≠ AB. Con r ∈ {0,…,9}ⁿ
  la fracción que falla baja a ≤ 1/10 (Schwartz-Zippel de grado 1).
*/

const N = 4;
type Mat = number[][];
const C_ERR = 'var(--viz-8)';
const C_OK = 'var(--viz-3)';

const makeAB = () => {
  const R = rng(11);
  const m = () => Array.from({ length: N }, () => Array.from({ length: N }, () => R.int(-3, 3)));
  return { A: m(), B: m() };
};
const mul = (X: Mat, Y: Mat): Mat => X.map((row) => Y[0].map((_, j) => row.reduce((s, x, k) => s + x * Y[k][j], 0)));
const mv = (X: Mat, v: number[]) => X.map((row) => row.reduce((s, x, k) => s + x * v[k], 0));

type ErrPreset = 'none' | 'one' | 'cancel' | 'row';
const ERR_PRESETS: Record<ErrPreset, { label: string; E: Record<string, number> }> = {
  one: { label: 'Un error', E: { '1,2': 1 } },
  cancel: { label: 'Dos que se compensan', E: { '2,0': 1, '2,3': -1 } },
  row: { label: 'Fila entera', E: { '0,0': 1, '0,1': -1, '0,2': 1, '0,3': -1 } },
  none: { label: 'Sin error', E: {} },
};

const cellStyle = (extra: CSSProperties = {}): CSSProperties => ({
  width: 34,
  height: 28,
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  fontFamily: 'var(--font-mono)',
  fontSize: 13,
  borderRadius: 4,
  ...extra,
});

function Bracket({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4, minWidth: 0 }}>
      <div style={{ fontSize: 12, color: 'var(--ink-2)', minHeight: 18 }}>
        <RichText text={label} />
      </div>
      <div style={{ borderLeft: '1.5px solid var(--ink-3)', borderRight: '1.5px solid var(--ink-3)', borderRadius: 6, padding: '2px 3px' }}>{children}</div>
    </div>
  );
}

function MatView({ M, err, onCell, en = false }: { M: Mat; err?: Record<string, number>; onCell?: (i: number, j: number) => void; en?: boolean }) {
  return (
    <div style={{ display: 'grid', gridTemplateColumns: `repeat(${N}, 34px)`, gap: 2 }}>
      {M.map((row, i) =>
        row.map((x, j) => {
          const e = err?.[`${i},${j}`] ?? 0;
          const st = cellStyle({
            background: e ? 'color-mix(in srgb, var(--viz-8) 18%, transparent)' : 'transparent',
            color: e ? C_ERR : 'var(--ink)',
            fontWeight: e ? 700 : 400,
            border: onCell ? '1px dashed var(--line)' : '1px solid transparent',
            cursor: onCell ? 'pointer' : 'default',
          });
          const txt = String(x).replace('-', '−');
          return onCell ? (
            <button key={`${i}-${j}`} type="button" style={st} onClick={() => onCell(i, j)} aria-label={en ? `entry ${i + 1},${j + 1} of C: ${x}` : `entrada ${i + 1},${j + 1} de C: ${x}`}>
              {txt}
            </button>
          ) : (
            <div key={`${i}-${j}`} style={st}>
              {txt}
            </div>
          );
        }),
      )}
    </div>
  );
}

function VecView({ v, mark, onCell, en = false }: { v: number[]; mark?: boolean[]; onCell?: (i: number) => void; en?: boolean }) {
  return (
    <div style={{ display: 'grid', gridTemplateColumns: '34px', gap: 2 }}>
      {v.map((x, i) => {
        const st = cellStyle({
          color: mark?.[i] ? C_ERR : 'var(--ink)',
          fontWeight: mark?.[i] ? 700 : 400,
          background: mark?.[i] ? 'color-mix(in srgb, var(--viz-8) 16%, transparent)' : onCell ? 'var(--surface-2)' : 'transparent',
          border: onCell ? '1px solid var(--line)' : '1px solid transparent',
          cursor: onCell ? 'pointer' : 'default',
        });
        const txt = String(x).replace('-', '−');
        return onCell ? (
          <button key={i} type="button" style={st} onClick={() => onCell(i)} aria-label={en ? `component ${i + 1} of r` : `componente ${i + 1} de r`}>
            {txt}
          </button>
        ) : (
          <div key={i} style={st}>
            {txt}
          </div>
        );
      })}
    </div>
  );
}

const Op = ({ children }: { children: ReactNode }) => <div style={{ alignSelf: 'center', paddingTop: 22, color: 'var(--ink-2)', fontSize: 16 }}>{children}</div>;

export default function FreivaldsCheck({ locale = 'es' }: { locale?: 'es' | 'en' } = {}) {
  const en = locale === 'en';
  const { A, B } = useMemo(makeAB, []);
  const AB = useMemo(() => mul(A, B), [A, B]);
  const [preset, setPreset] = useState<ErrPreset>('one');
  const [E, setE] = useState<Record<string, number>>(ERR_PRESETS.one.E);
  const [q, setQ] = useState<'2' | '10'>('2');
  const [r, setR] = useState<number[]>([1, 1, 0, 0]);
  const [seed, setSeed] = useState(1);
  const [streak, setStreak] = useState<boolean[]>([]);

  const C = AB.map((row, i) => row.map((x, j) => x + (E[`${i},${j}`] ?? 0)));
  const hasErr = Object.values(E).some((x) => x !== 0);
  const Br = mv(B, r);
  const ABr = mv(A, Br);
  const Cr = mv(C, r);
  const diff = ABr.map((x, i) => x !== Cr[i]);
  const detects = diff.some(Boolean);
  const qq = Number(q);

  // fracción exacta de r ∈ {0..q-1}^n que detectan: E r ≠ 0
  const all = useMemo(() => {
    const Em = Array.from({ length: N }, (_, i) => Array.from({ length: N }, (_, j) => E[`${i},${j}`] ?? 0));
    const total = qq ** N;
    const det: boolean[] = [];
    let cnt = 0;
    for (let idx = 0; idx < total; idx++) {
      const v = Array.from({ length: N }, (_, k) => Math.floor(idx / qq ** k) % qq);
      const d = Em.some((row) => row.reduce((s, x, k) => s + x * v[k], 0) !== 0);
      if (qq === 2) det.push(d);
      if (d) cnt++;
    }
    return { total, cnt, det };
  }, [E, qq]);
  const miss = 1 - all.cnt / all.total;
  const k = streak.length;

  const clickC = (i: number, j: number) => {
    const key = `${i},${j}`;
    const cur = E[key] ?? 0;
    const nxt = cur === 0 ? 1 : cur === 1 ? -1 : 0;
    const ne = { ...E };
    if (nxt === 0) delete ne[key];
    else ne[key] = nxt;
    setE(ne);
    setStreak([]);
  };
  const draw = (R: ReturnType<typeof rng>) => Array.from({ length: N }, () => R.int(0, qq - 1));
  const drawOnce = () => {
    const R = rng(seed * 7919 + 13);
    setSeed(seed + 1);
    const nr = draw(R);
    setR(nr);
    const det = mv(A, mv(B, nr)).some((x, i) => x !== mv(C, nr)[i]);
    setStreak((s) => (s.length && s[s.length - 1] ? [det] : [...s, det]));
  };
  const untilDetect = () => {
    const R = rng(seed * 104729 + 7);
    setSeed(seed + 1);
    const seq: boolean[] = [];
    let nr = r;
    for (let t = 0; t < 40; t++) {
      nr = draw(R);
      const det = mv(A, mv(B, nr)).some((x, i) => x !== mv(C, nr)[i]);
      seq.push(det);
      if (det) break;
    }
    setR(nr);
    setStreak(seq);
  };

  const status = (() => {
    if (!hasErr) return { tone: 'info' as const, text: 'Sin errores, $\\mat{A}(\\mat{B}\\vb{r}) = \\mat{C}\\vb{r}$ para todo $\\vb{r}$: Freivalds nunca da un falso positivo.' };
    if (detects) return { tone: 'good' as const, text: 'Detectado: $\\mat{A}(\\mat{B}\\vb{r}) \\ne \\mat{C}\\vb{r}$, así que con certeza $\\mat{C} \\ne \\mat{A}\\mat{B}$.' };
    return { tone: 'warn' as const, text: 'Este $\\vb{r}$ no ve el error: las dos columnas coinciden aunque $\\mat{C} \\ne \\mat{A}\\mat{B}$. Prueba otro.' };
  })();

  return (
    <Widget
      locale={locale}
      onReset={() => {
        setPreset('one');
        setE(ERR_PRESETS.one.E);
        setQ('2');
        setR([1, 1, 0, 0]);
        setStreak([]);
      }}
      hint={en ? 'Click an entry of $\\mat{C}$ to alter it (+1, −1, unchanged), and entries of $\\vb{r}$ to change them, or draw $\\vb{r}$. The grid shows which vectors detect the error.' : 'Haz clic en una entrada de $\\mat{C}$ para estropearla (+1, −1, nada) y en las de $\\vb{r}$ para cambiarlas, o sortea $\\vb{r}$. La rejilla muestra qué vectores ven el error.'}
      controls={
        <>
          <ControlGroup title={en ? 'Errors in C' : 'Errores en C'}>
            <Segmented
              value={preset}
              onChange={(v) => {
                setPreset(v);
                setE(ERR_PRESETS[v].E);
                setStreak([]);
              }}
              options={(Object.keys(ERR_PRESETS) as ErrPreset[]).map((key) => ({ value: key, label: en ? ({ one: 'One error', cancel: 'Two that cancel', row: 'Entire row', none: 'No error' } as Record<ErrPreset, string>)[key] : ERR_PRESETS[key].label }))}
            />
          </ControlGroup>
          <ControlGroup title={en ? 'Random vector' : 'Vector aleatorio'}>
            <Segmented
              label={en ? 'Entries of $\\vb{r}$' : 'Entradas de $\\vb{r}$'}
              value={q}
              onChange={(v) => {
                setQ(v);
                setR((old) => old.map((x) => x % Number(v)));
                setStreak([]);
              }}
              options={[
                { value: '2', label: '$\\{0, 1\\}$' },
                { value: '10', label: '$\\{0, \\dots, 9\\}$' },
              ]}
            />
            <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
              <Button variant="primary" onClick={drawOnce}>
                {en ? 'Draw r' : 'Sortear r'}
              </Button>
              <Button onClick={untilDetect} disabled={!hasErr}>
                {en ? 'Until detected' : 'Hasta detectar'}
              </Button>
            </div>
          </ControlGroup>
        </>
      }
      readouts={
        <>
          <Readout label={en ? '$\\vb{r}$ that detect' : '$\\vb{r}$ que detectan'} value={`${grp(all.cnt)} / ${grp(all.total)} (${fx(100 * (all.cnt / all.total), 0)} %)`} emphasis />
          <Readout label={en ? 'Miss, one attempt' : 'No detectar, un intento'} value={`${fx(miss, 3)} (≤ ${q === '2' ? '1/2' : '1/10'})`} />
          {k > 1 && hasErr && <Readout label={en ? `Miss, ${k} attempts` : `No detectar, ${k} intentos`} value={sciTex(miss ** k, 2)} tex />}
          {streak.length > 0 && (
            <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', alignItems: 'center', fontSize: 12, color: 'var(--ink-2)' }}>
              <span>{en ? 'Attempts:' : 'Intentos:'}</span>
              {streak.map((d, i) => (
                <span key={i} style={{ width: 18, height: 18, borderRadius: 9, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontSize: 11, fontWeight: 700, color: 'var(--surface)', background: d ? C_OK : 'var(--ink-3)' }}>
                  {d ? '✓' : '·'}
                </span>
              ))}
            </div>
          )}
          <Callout tone={status.tone}>
            <RichText text={en ? (!hasErr ? 'With no errors, $\\mat{A}(\\mat{B}\\vb{r}) = \\mat{C}\\vb{r}$ for every $\\vb{r}$: Freivalds never gives a false positive.' : detects ? 'Detected: $\\mat{A}(\\mat{B}\\vb{r}) \\ne \\mat{C}\\vb{r}$, so certainly $\\mat{C} \\ne \\mat{A}\\mat{B}$.' : 'This $\\vb{r}$ does not detect the error: both columns agree even though $\\mat{C} \\ne \\mat{A}\\mat{B}$. Try another.') : status.text} />
          </Callout>
        </>
      }
    >
      <div style={{ minWidth: 0 }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem 0.5rem', justifyContent: 'center', alignItems: 'flex-start' }}>
          <Bracket label="$\mat{A}$">
            <MatView M={A} />
          </Bracket>
          <Bracket label="$\mat{B}$">
            <MatView M={B} />
          </Bracket>
          <Bracket label={en ? 'Claimed $\\mat{C}$ (click)' : '$\\mat{C}$ afirmado (clic)'}>
            <MatView M={C} err={E} onCell={clickC} en={en} />
          </Bracket>
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.3rem 0.45rem', justifyContent: 'center', marginTop: '0.8rem' }}>
          <Bracket label="$\vb{r}$">
            <VecView v={r} en={en} onCell={(i) => { setR(r.map((x, j) => (j === i ? (x + 1) % qq : x))); }} />
          </Bracket>
          <Op>→</Op>
          <Bracket label="$\mat{B}\vb{r}$">
            <VecView v={Br} />
          </Bracket>
          <Op>→</Op>
          <Bracket label="$\mat{A}(\mat{B}\vb{r})$">
            <VecView v={ABr} mark={diff} />
          </Bracket>
          <Op>{detects ? '≠' : '='}</Op>
          <Bracket label="$\mat{C}\vb{r}$">
            <VecView v={Cr} mark={diff} />
          </Bracket>
        </div>
        {q === '2' && (
          <div style={{ marginTop: '0.9rem' }}>
            <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.3rem 0.1rem' }}>
              <RichText text={en ? 'The 16 vectors $\\vb{r} \\in \\{0,1\\}^4$: colored vectors detect the error' : 'Los 16 vectores $\\vb{r} \\in \\{0,1\\}^4$: en color, los que detectan el error'} />
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(8, minmax(0, 1fr))', gap: 4, maxWidth: 420 }}>
              {all.det.map((d, idx) => {
                const v = Array.from({ length: N }, (_, kk) => (idx >> kk) & 1);
                const isCur = v.every((x, kk) => x === r[kk]);
                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setR(v)}
                    aria-label={`r = ${v.join('')}`}
                    style={{
                      minWidth: 0,
                      height: 30,
                      borderRadius: 5,
                      border: isCur ? '2px solid var(--ink)' : '1px solid var(--line)',
                      background: d ? 'color-mix(in srgb, var(--viz-3) 70%, transparent)' : 'var(--surface-2)',
                      color: d ? 'var(--ink)' : 'var(--ink-3)',
                      fontFamily: 'var(--font-mono)',
                      fontSize: 11,
                      cursor: 'pointer',
                      padding: 0,
                    }}
                  >
                    {v.join('')}
                  </button>
                );
              })}
            </div>
          </div>
        )}
        <div style={{ marginTop: '0.9rem', fontSize: 'var(--text-sm)', color: 'var(--ink-2)' }}>
          <RichText text={en ? 'Cost of one test: $3n^2$ products versus $n^3$ to recompute $\\mat{A}\\mat{B}$. With $n = 4096$, $5.0\\times 10^{7}$ versus $6.9\\times 10^{10}$.' : 'Coste de una prueba: $3n^2$ productos frente a los $n^3$ de recalcular $\\mat{A}\\mat{B}$. Con $n = 4096$, $5.0\\times 10^{7}$ frente a $6.9\\times 10^{10}$.'} />
        </div>
      </div>
    </Widget>
  );
}
