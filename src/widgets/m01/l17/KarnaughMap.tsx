import { useMemo, useRef, useState, type KeyboardEvent, type PointerEvent as RPointerEvent } from 'react';
import type { Locale } from '@/lib/i18n';
import { Widget, Segmented, Select, Button, Toggle, Readout, Callout, RichText, useWidth, r2 } from '@/widgets/kit';
import {
  type Cube,
  asCube,
  covers,
  contains,
  cubeDim,
  cubeKey,
  cubeLits,
  cubePieces,
  cubeTex,
  cubeVertices,
  essentialPrimes,
  kLayout,
  minimalCovers,
  primeImplicants,
  sameCube,
  sopCost,
  sopTex,
} from './lib';

/*
  Interactivo 2 de m01-l17: mapa de Karnaugh de cuatro variables con agrupaciones validadas.
  Pregunta: ¿qué grupos son legítimos en un mapa de Karnaugh y cuándo una cobertura es mínima?
  El lector define la función pulsando celdas (0 → 1 → indiferente) y después selecciona celdas y propone grupos.
  Cada propuesta se valida: tiene que ser un subcubo (un rectángulo de 2^k celdas en el toro), no contener ceros y
  ser primo (no caber en un grupo mayor). Las lecturas comparan su suma de productos con la mínima exacta.
*/

type Val = 0 | 1 | 2; // 2 = indiferente
type Mode = 'edit' | 'group';
type PresetKey = 'texto' | 'primo' | 'esquinas' | 'ciclico' | 'paridad' | 'vacia';

const N = 4;
const L = kLayout(N);
const GROUP_COLORS = ['var(--viz-2)', 'var(--viz-3)', 'var(--viz-7)', 'var(--viz-5)', 'var(--viz-4)', 'var(--viz-6)', 'var(--viz-8)', 'var(--viz-1)'];

const PRESETS: Record<PresetKey, { label: string; ones: number[]; dc?: number[] }> = {
  texto: { label: 'Ejemplo del texto', ones: [0, 1, 2, 5, 8, 9, 10] },
  primo: { label: '¿Dígito BCD primo?', ones: [2, 3, 5, 7], dc: [10, 11, 12, 13, 14, 15] },
  esquinas: { label: 'Esquinas y centro', ones: [0, 2, 8, 10, 5, 7, 13, 15] },
  ciclico: { label: 'Núcleo cíclico', ones: [1, 2, 4, 5, 6, 8, 9, 10] },
  paridad: { label: 'Paridad a ⊕ b ⊕ c ⊕ d', ones: [1, 2, 4, 7, 8, 11, 13, 14] },
  vacia: { label: 'Vacía', ones: [] },
};

const valsOf = (p: PresetKey): Val[] => {
  const v: Val[] = Array(16).fill(0);
  for (const x of PRESETS[p].ones) v[x] = 1;
  for (const x of PRESETS[p].dc ?? []) v[x] = 2;
  return v;
};

interface Feedback {
  tone: 'info' | 'good' | 'warn';
  text: string;
  preview?: Cube;
}

export default function KarnaughMap({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [preset, setPreset] = useState<PresetKey | 'custom'>('texto');
  const [vals, setVals] = useState<Val[]>(() => valsOf('texto'));
  const [mode, setMode] = useState<Mode>('group');
  const [groups, setGroups] = useState<Cube[]>([]);
  const [sel, setSel] = useState<number[]>([]);
  const [fb, setFb] = useState<Feedback | null>(null);
  const [showMin, setShowMin] = useState(false);
  const [ref, w] = useWidth<HTMLDivElement>(520, 260);
  const paint = useRef<{ on: boolean; add: boolean } | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);

  const ones = useMemo(() => vals.flatMap((v, i) => (v === 1 ? [i] : [])), [vals]);
  const dc = useMemo(() => vals.flatMap((v, i) => (v === 2 ? [i] : [])), [vals]);
  const primes = useMemo(() => primeImplicants(N, ones, dc), [ones, dc]);
  const mins = useMemo(() => minimalCovers(N, ones, primes), [ones, primes]);
  const ess = useMemo(() => essentialPrimes(ones, primes), [ones, primes]);
  const minCost = sopCost(mins[0], N);
  const userCost = sopCost(groups, N);
  const covered = ones.filter((x) => groups.some((g) => covers(g, x)));
  const allCovered = covered.length === ones.length;
  const redundant = groups.filter((g) => ones.filter((x) => covers(g, x)).every((x) => groups.some((h) => h !== g && covers(h, x))));

  /* ------------------------------ geometría ------------------------------ */
  const ml = 58;
  const mt = 52;
  const pad = 16;
  const cs = Math.max(48, Math.min(76, Math.floor((Math.min(w, 460) - ml - pad) / 4)));
  const W = ml + 4 * cs + pad;
  const H = mt + 4 * cs + pad;
  const cx = (c: number) => ml + c * cs;
  const cy = (r: number) => mt + r * cs;

  const cellAt = (clientX: number, clientY: number): number | null => {
    const svg = svgRef.current;
    if (!svg) return null;
    const b = svg.getBoundingClientRect();
    const x = ((clientX - b.left) / b.width) * W;
    const y = ((clientY - b.top) / b.height) * H;
    const c = Math.floor((x - ml) / cs);
    const r = Math.floor((y - mt) / cs);
    if (r < 0 || r > 3 || c < 0 || c > 3) return null;
    return L.at(r, c);
  };

  /* ------------------------------ acciones ------------------------------ */
  const setFunction = (next: Val[], p: PresetKey | 'custom') => {
    setVals(next);
    setPreset(p);
    const o = next.flatMap((v, i) => (v === 1 ? [i] : []));
    const d = next.flatMap((v, i) => (v === 2 ? [i] : []));
    const pr = primeImplicants(N, o, d);
    // conserva los grupos que siguen siendo implicantes primos de la nueva función
    setGroups((gs) => gs.filter((g) => pr.some((p2) => sameCube(p2, g))));
    setSel([]);
    setFb(null);
  };

  const cycle = (x: number) => {
    const next = [...vals];
    next[x] = ((vals[x] + 1) % 3) as Val;
    setFunction(next, 'custom');
  };

  const toggleSel = (x: number, add?: boolean) => {
    setSel((s) => {
      const has = s.includes(x);
      const want = add ?? !has;
      if (want && !has) return [...s, x];
      if (!want && has) return s.filter((y) => y !== x);
      return s;
    });
  };

  const onDown = (e: RPointerEvent<SVGSVGElement>) => {
    const x = cellAt(e.clientX, e.clientY);
    if (x === null) return;
    if (mode === 'edit') {
      cycle(x);
      return;
    }
    e.currentTarget.setPointerCapture?.(e.pointerId);
    const add = !sel.includes(x);
    paint.current = { on: true, add };
    toggleSel(x, add);
    setFb(null);
  };
  const onMove = (e: RPointerEvent<SVGSVGElement>) => {
    if (!paint.current?.on) return;
    const x = cellAt(e.clientX, e.clientY);
    if (x !== null) toggleSel(x, paint.current.add);
  };
  const onUp = () => {
    paint.current = null;
  };
  const onKey = (x: number) => (ev: KeyboardEvent) => {
    if (ev.key !== 'Enter' && ev.key !== ' ') return;
    ev.preventDefault();
    if (mode === 'edit') cycle(x);
    else toggleSel(x);
  };

  const propose = () => {
    if (sel.length === 0) {
      setFb({ tone: 'info', text: en ? 'First select the group cells (select or drag across them).' : 'Selecciona primero las celdas del grupo (pulsa o arrastra sobre ellas).' });
      return;
    }
    const c = asCube(sel);
    if (!c) {
      const pow = [1, 2, 4, 8, 16].includes(sel.length);
      setFb({
        tone: 'warn',
        text: en ? (pow ? `Those ${sel.length} cells do not form a subcube: a group is a rectangle on the torus (opposite edges are joined) in which every variable is fixed or takes both values.` : `A group has $1, 2, 4, 8$ or $16$ cells because it is a subcube: $2^k$ cells when $k$ variables are free. You selected ${sel.length}.`) : pow
          ? `Esas ${sel.length} celdas no forman un subcubo: un grupo es un rectángulo del toro (los bordes opuestos están pegados) en el que cada variable o es fija o recorre sus dos valores.`
          : `Un grupo tiene $1, 2, 4, 8$ o $16$ celdas, porque es un subcubo: $2^k$ celdas si deja libres $k$ variables. Has seleccionado ${sel.length}.`,
      });
      return;
    }
    const zero = cubeVertices(c, N).find((x) => vals[x] === 0);
    if (zero !== undefined) {
      setFb({ tone: 'warn', text: en ? `The group contains cell ${zero}, which is 0: term $${cubeTex(c, N)}$ is not an implicant (it would be 1 where $f$ is 0).` : `El grupo contiene la celda ${zero}, que vale 0: el término $${cubeTex(c, N)}$ no es un implicante (valdría 1 donde $f$ vale 0).` });
      return;
    }
    if (!cubeVertices(c, N).some((x) => vals[x] === 1)) {
      setFb({ tone: 'warn', text: en ? 'It contains only don’t-care cells: it covers no 1 and contributes nothing to the sum.' : 'Solo contiene celdas indiferentes: no cubre ningún 1 y no aporta nada a la suma.' });
      return;
    }
    if (groups.some((g) => sameCube(g, c))) {
      setFb({ tone: 'info', text: en ? `Group $${cubeTex(c, N)}$ is already in your cover.` : `El grupo $${cubeTex(c, N)}$ ya está en tu cobertura.` });
      setSel([]);
      return;
    }
    const isPrime = primes.some((p) => sameCube(p, c));
    if (!isPrime) {
      const bigger = primes.filter((p) => contains(p, c)).sort((a, b) => cubeDim(b) - cubeDim(a))[0];
      setFb({
        tone: 'warn',
        text: en ? `$${cubeTex(c, N)}$ is an implicant, but not prime: it fits in the larger group $${cubeTex(bigger, N)}$ (dashed), which covers more cells with ${cubeLits(bigger, N)} literals instead of ${cubeLits(c, N)}.` : `$${cubeTex(c, N)}$ es un implicante, pero no primo: cabe en el grupo mayor $${cubeTex(bigger, N)}$ (discontinuo), que cubre más celdas con ${cubeLits(bigger, N)} literales en vez de ${cubeLits(c, N)}.`,
        preview: bigger,
      });
      return;
    }
    const isEss = ess.some((p) => sameCube(p, c));
    const witness = isEss ? ones.find((x) => covers(c, x) && primes.filter((p) => covers(p, x)).length === 1) : undefined;
    setGroups((gs) => [...gs, c]);
    setSel([]);
    setFb({
      tone: 'good',
      text: en ? `Prime implicant $${cubeTex(c, N)}$ (${cubeVertices(c, N).length} cells, ${cubeLits(c, N)} literals).${isEss ? ` It is essential: it is the only prime covering cell ${witness}.` : ' It is not essential: every one it covers is also covered by another prime.'}` : `Implicante primo $${cubeTex(c, N)}$ (${cubeVertices(c, N).length} celdas, ${cubeLits(c, N)} literales).${isEss ? ` Es esencial: es el único primo que cubre la celda ${witness}.` : ' No es esencial: cada uno de sus unos lo cubre también otro primo.'}`,
    });
  };

  const reset = () => {
    setPreset('texto');
    setVals(valsOf('texto'));
    setGroups([]);
    setSel([]);
    setFb(null);
    setShowMin(false);
    setMode('group');
  };

  /* ------------------------------ estado ------------------------------ */
  const status: Feedback | null = (() => {
    if (en) {
      if (ones.length === 0) return { tone: 'info', text: 'The function is constant 0: the empty sum is already minimal.' };
      if (!allCovered) return null;
      if (redundant.length) return { tone: 'warn', text: `All ones are covered, but $${cubeTex(redundant[0], N)}$ is redundant: other groups cover all its ones.` };
      if (userCost.terms === minCost.terms && userCost.lits === minCost.lits) return { tone: 'good', text: `Minimal cover: ${userCost.terms} terms and ${userCost.lits} literals.${mins.length > 1 ? ` There are ${mins.length} distinct minimal covers.` : ''}` };
      return { tone: 'warn', text: `All ones are covered with no redundant group, but the cover is not minimal: ${userCost.terms} terms and ${userCost.lits} literals versus ${minCost.terms} and ${minCost.lits}. Try another choice of primes.` };
    }
    if (ones.length === 0) return { tone: 'info', text: 'La función es constante 0: la suma vacía ya es mínima.' };
    if (!allCovered) return null;
    if (redundant.length) return { tone: 'warn', text: `Cubre todos los unos, pero $${cubeTex(redundant[0], N)}$ sobra: todos sus unos ya los cubren otros grupos.` };
    if (userCost.terms === minCost.terms && userCost.lits === minCost.lits) return { tone: 'good', text: `Cobertura mínima: ${userCost.terms} términos y ${userCost.lits} literales.${mins.length > 1 ? ` Hay ${mins.length} coberturas mínimas distintas.` : ''}` };
    return { tone: 'warn', text: `Cubre todos los unos y no sobra ningún grupo, pero no es mínima: ${userCost.terms} términos y ${userCost.lits} literales frente a ${minCost.terms} y ${minCost.lits}. Prueba otra elección de primos.` };
  })();

  /* ------------------------------ dibujo ------------------------------ */
  const rectFor = (c: Cube, inset: number, color: string, key: string, dashed = false, fillOp = 0.1) =>
    cubePieces(c, N, L).map((p, k) => {
      const ext = 8; // un trozo que sigue al otro lado se prolonga más allá del borde
      const x0 = cx(p.c0) + inset - (p.wrapL ? ext + inset : 0);
      const x1 = cx(p.c1 + 1) - inset + (p.wrapR ? ext + inset : 0);
      const y0 = cy(p.r0) + inset - (p.wrapT ? ext + inset : 0);
      const y1 = cy(p.r1 + 1) - inset + (p.wrapB ? ext + inset : 0);
      return (
        <rect
          key={`${key}-${k}`}
          x={r2(x0)}
          y={r2(y0)}
          width={r2(x1 - x0)}
          height={r2(y1 - y0)}
          rx={Math.min(14, cs / 3)}
          fill={color}
          fillOpacity={fillOp}
          stroke={color}
          strokeWidth={2.5}
          strokeDasharray={dashed ? '6 4' : undefined}
          style={{ pointerEvents: 'none' }}
        />
      );
    });

  const minOverlay = showMin ? mins[0] : [];

  return (
    <Widget
      locale={locale}
      onReset={reset}
      hint={en ? (mode === 'edit' ? 'Select a cell to change its value: 0, 1 or don’t care (×).' : 'Select or drag over cells and select “Propose group”. Opposite edges are adjacent.') : mode === 'edit' ? 'Pulsa una celda para cambiar su valor: 0, 1 o indiferente (×).' : 'Pulsa o arrastra para seleccionar celdas y pulsa «Proponer grupo». Los bordes opuestos son adyacentes.'}
      controls={
        <>
          <Select
            label={en ? 'Function' : 'Función'}
            value={preset}
            options={[...(preset === 'custom' ? [{ value: 'custom' as const, label: en ? 'Custom' : 'Personalizada' }] : []), ...(Object.keys(PRESETS) as PresetKey[]).map((k) => ({ value: k, label: en ? PRESETS[k].label.replace('Ejemplo del texto', 'Text example').replace('¿Dígito BCD primo?', 'Prime BCD digit?').replace('Esquinas y centro', 'Corners and center').replace('Núcleo cíclico', 'Cyclic core').replace('Paridad', 'Parity').replace('Vacía', 'Empty') : PRESETS[k].label }))]}
            onChange={(k) => {
              if (k === 'custom') return;
              setGroups([]);
              setFunction(valsOf(k), k);
            }}
          />
          <Segmented
            label={en ? 'Mode' : 'Modo'}
            value={mode}
            onChange={(m) => {
              setMode(m);
              setSel([]);
              setFb(null);
            }}
            options={[
              { value: 'edit', label: en ? 'Define function' : 'Definir función' },
              { value: 'group', label: en ? 'Group' : 'Agrupar' },
            ]}
          />
          {mode === 'group' && (
            <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
              <Button variant="primary" onClick={propose} disabled={sel.length === 0}>
                {en ? 'Propose group' : 'Proponer grupo'}
              </Button>
              <Button onClick={() => { setSel([]); setFb(null); }} disabled={sel.length === 0}>
                {en ? 'Deselect' : 'Deseleccionar'}
              </Button>
              <Button onClick={() => { setGroups((g) => g.slice(0, -1)); setFb(null); }} disabled={groups.length === 0}>
                {en ? 'Remove last' : 'Quitar último'}
              </Button>
            </div>
          )}
          <Toggle label={en ? 'Show a minimal cover' : 'Mostrar una cobertura mínima'} checked={showMin} onChange={setShowMin} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'Ones covered' : 'Unos cubiertos'} value={`${covered.length} ${en ? 'of' : 'de'} ${ones.length}`} emphasis={allCovered && ones.length > 0} />
          <Readout label={en ? 'Terms: yours / minimum' : 'Términos: tuyos / mínimo'} value={`${userCost.terms} / ${minCost.terms}`} />
          <Readout label={en ? 'Literals: yours / minimum' : 'Literales: tuyos / mínimo'} value={`${userCost.lits} / ${minCost.lits}`} />
          <Readout label={en ? 'Primes (essential)' : 'Primos (esenciales)'} value={`${primes.length} (${ess.length})`} />
          {fb && (
            <Callout tone={fb.tone}>
              <RichText text={fb.text} />
            </Callout>
          )}
          {status && (
            <Callout tone={status.tone}>
              <RichText text={status.text} />
            </Callout>
          )}
        </>
      }
    >
      <div ref={ref} style={{ width: '100%', minWidth: 0 }}>
        <svg
          ref={svgRef}
          viewBox={`0 0 ${W} ${H}`}
          width={W}
          height={H}
          style={{ display: 'block', margin: '0 auto', maxWidth: '100%', height: 'auto', touchAction: 'none', userSelect: 'none' }}
          onPointerDown={onDown}
          onPointerMove={onMove}
          onPointerUp={onUp}
          onPointerCancel={onUp}
          role="group"
          aria-label={en ? 'Four-variable Karnaugh map' : 'Mapa de Karnaugh de cuatro variables'}
        >
          {/* rótulos */}
          <text x={ml - 14} y={mt - 30} textAnchor="end" fontSize={12} fill="var(--ink-3)">
            ab \ cd
          </text>
          {[0, 1, 2, 3].map((c) => (
            <text key={`c${c}`} x={r2(cx(c) + cs / 2)} y={mt - 16} textAnchor="middle" fontSize={13} fontFamily="var(--font-mono)" fill="var(--ink-2)">
              {L.colLabel(c)}
            </text>
          ))}
          {[0, 1, 2, 3].map((r) => (
            <text key={`r${r}`} x={ml - 16} y={r2(cy(r) + cs / 2)} textAnchor="end" dominantBaseline="central" fontSize={13} fontFamily="var(--font-mono)" fill="var(--ink-2)">
              {L.rowLabel(r)}
            </text>
          ))}
          {/* celdas */}
          {[0, 1, 2, 3].map((r) =>
            [0, 1, 2, 3].map((c) => {
              const x = L.at(r, c);
              const v = vals[x];
              const s = sel.includes(x);
              return (
                <g key={x} role="button" tabIndex={0} aria-label={`${en ? 'cell' : 'celda'} ${x}: ${v === 1 ? (en ? 'one' : 'uno') : v === 2 ? (en ? 'don’t care' : 'indiferente') : en ? 'zero' : 'cero'}${s ? (en ? ', selected' : ', seleccionada') : ''}`} onKeyDown={onKey(x)} style={{ cursor: 'pointer', outline: 'none' }}>
                  <rect x={r2(cx(c))} y={r2(cy(r))} width={cs} height={cs} fill={v === 1 ? 'var(--accent-soft)' : 'var(--surface)'} stroke="var(--line-strong)" strokeWidth={1} />
                  <text x={r2(cx(c) + 5)} y={r2(cy(r) + 13)} fontSize={10} fill="var(--ink-muted)" fontFamily="var(--font-mono)">
                    {x}
                  </text>
                  <text x={r2(cx(c) + cs / 2)} y={r2(cy(r) + cs / 2 + 2)} textAnchor="middle" dominantBaseline="central" fontSize={Math.round(cs * 0.36)} fontWeight={v === 1 ? 650 : 400} fontFamily="var(--font-mono)" fill={v === 1 ? 'var(--ink)' : 'var(--ink-muted)'}>
                    {v === 1 ? '1' : v === 2 ? '×' : '0'}
                  </text>
                </g>
              );
            }),
          )}
          <rect x={ml} y={mt} width={4 * cs} height={4 * cs} fill="none" stroke="var(--ink-3)" strokeWidth={1.5} style={{ pointerEvents: 'none' }} />
          {/* grupos aceptados */}
          {groups.map((g, i) => rectFor(g, 4 + (i % 4) * 3, GROUP_COLORS[i % GROUP_COLORS.length], `g${cubeKey(g)}`))}
          {/* cobertura mínima */}
          {minOverlay.map((g, i) => rectFor(g, 6 + (i % 4) * 3, 'var(--ink-2)', `m${cubeKey(g)}`, true, 0))}
          {/* propuesta de ampliación */}
          {fb?.preview && rectFor(fb.preview, 2, 'var(--viz-8)', 'preview', true, 0.06)}
          {/* selección */}
          {sel.map((x) => {
            const [r, c] = L.cell(x);
            return <rect key={`s${x}`} x={r2(cx(c) + 2)} y={r2(cy(r) + 2)} width={cs - 4} height={cs - 4} rx={6} fill="var(--accent)" fillOpacity={0.18} stroke="var(--accent)" strokeWidth={2.5} style={{ pointerEvents: 'none' }} />;
          })}
        </svg>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem 0.9rem', justifyContent: 'center', alignItems: 'center', marginTop: '0.4rem', fontSize: 'var(--text-sm)' }}>
          <span style={{ color: 'var(--ink-2)', fontWeight: 600 }}>{en ? 'Your sum' : 'Tu suma'}{groups.length ? ':' : en ? ': empty' : ': vacía'}</span>
          {groups.map((g, i) => (
              <span key={cubeKey(g)} style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                <span aria-hidden="true" style={{ width: 12, height: 12, borderRadius: 3, border: `2.5px solid ${GROUP_COLORS[i % GROUP_COLORS.length]}` }} />
                <RichText text={`$${cubeTex(g, N)}$`} />
              </span>
          ))}
        </div>
        {showMin && (
          <div style={{ textAlign: 'center', marginTop: '0.35rem', fontSize: 'var(--text-sm)', color: 'var(--ink-2)' }}>
            <RichText text={`${en ? 'A minimal sum (dashed)' : 'Una suma mínima (discontinua)'}: $f = ${sopTex(mins[0], N)}$${mins.length > 1 ? ` (${en ? 'there are' : 'hay'} ${mins.length})` : ''}`} />
          </div>
        )}
      </div>
    </Widget>
  );
}
