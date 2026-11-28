import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useRef, useState, type PointerEvent } from 'react';
import { Widget, Segmented, Slider, Select, Button, Readout, Callout, RichText, Tex, ControlGroup, Legend, r2, useWidth } from '@/widgets/kit';
import { X_NAMES, Y_NAMES, Z_NAMES, analyze, compose, countAll, countInj, countSurj, allFunctions } from './lib';

/*
  Flechas entre conjuntos finitos.
  Pregunta: ¿qué hace falta para poder deshacer una función, y qué propiedades sobreviven al componer?
  Modo «Una función»: el lector arrastra flechas de X a Y; el widget dice si f es inyectiva o sobreyectiva y señala
  el testigo (dos flechas que chocan en rojo, un elemento sin preimagen en ámbar), y construye una inversa por la
  izquierda o por la derecha cuando existe. Modo «Composición»: f: X → Y y g: Y → Z con g ∘ f dibujada aparte; para
  cada afirmación («si g ∘ f es inyectiva, f lo es») busca por fuerza bruta un contraejemplo con los tamaños elegidos.
*/

const C_X = 'var(--viz-1)';
const C_Y = 'var(--viz-3)';
const C_Z = 'var(--viz-7)';
const C_BAD = 'var(--viz-8)';
const C_MISS = 'var(--viz-4)';
const C_INV = 'var(--viz-7)';
const C_COMP = 'var(--viz-5)';
const R = 15;

type Mode = 'single' | 'compose';
type Inv = 'none' | 'left' | 'right';
type Claim = 'inj-f' | 'inj-g' | 'surj-g' | 'surj-f' | 'bij';

const CLAIMS: Record<Claim, { label: string; tex: string; holds: boolean; test: (f: boolean[], g: boolean[], gf: boolean[]) => [boolean, boolean]; hintSizes: string }> = {
  'inj-f': { label: 'g∘f inyectiva ⇒ f inyectiva', tex: 'g \\circ f \\text{ inyectiva} \\Rightarrow f \\text{ inyectiva}', holds: true, test: (f, _g, gf) => [gf[0], f[0]], hintSizes: '' },
  'inj-g': { label: 'g∘f inyectiva ⇒ g inyectiva', tex: 'g \\circ f \\text{ inyectiva} \\Rightarrow g \\text{ inyectiva}', holds: false, test: (_f, g, gf) => [gf[0], g[0]], hintSizes: 'prueba con $|Y| > |X|$ y $|Z| \\ge |X|$' },
  'surj-g': { label: 'g∘f sobreyectiva ⇒ g sobreyectiva', tex: 'g \\circ f \\text{ sobreyectiva} \\Rightarrow g \\text{ sobreyectiva}', holds: true, test: (_f, g, gf) => [gf[1], g[1]], hintSizes: '' },
  'surj-f': { label: 'g∘f sobreyectiva ⇒ f sobreyectiva', tex: 'g \\circ f \\text{ sobreyectiva} \\Rightarrow f \\text{ sobreyectiva}', holds: false, test: (f, _g, gf) => [gf[1], f[1]], hintSizes: 'prueba con $|Y| > |Z|$ y $|X| \\ge |Z|$' },
  bij: { label: 'g∘f biyectiva ⇒ f y g biyectivas', tex: 'g \\circ f \\text{ biyectiva} \\Rightarrow f, g \\text{ biyectivas}', holds: false, test: (f, g, gf) => [gf[0] && gf[1], f[0] && f[1] && g[0] && g[1]], hintSizes: 'prueba con $|X| = |Z| < |Y|$' },
};

const props = (f: number[], n: number): boolean[] => {
  const a = analyze(f, n);
  return [a.inj, a.surj];
};

interface Drag {
  fn: 'f' | 'g';
  from: number;
  x: number;
  y: number;
  moved: boolean;
}

/**
 * Interactivo 2 de m01-l03: funciones entre conjuntos finitos como flechas que se arrastran. Clasifica la función con
 * testigos visibles, construye inversas laterales cuando existen y comprueba por fuerza bruta qué propiedades de
 * g ∘ f se transmiten a f y a g.
 */
export default function FunctionArrows({ locale = 'es' }: { locale?: Locale } = {}) {
  const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;
  const claimTex = (text: string) => en ? text.replaceAll('inyectiva', 'injective').replaceAll('sobreyectiva', 'surjective').replaceAll('biyectivas', 'bijective').replaceAll('biyectiva', 'bijective') : text;
  const [mode, setMode] = useState<Mode>('single');
  const [nx, setNx] = useState(4);
  const [ny, setNy] = useState(4);
  const [nz, setNz] = useState(2);
  const [f, setF] = useState<number[]>([1, 0, 1, 3, 0]);
  const [g, setG] = useState<number[]>([0, 1, 1, 0, 0]);
  const [inv, setInv] = useState<Inv>('none');
  const [claim, setClaim] = useState<Claim>('inj-g');
  const [search, setSearch] = useState<string | null>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  const [ref, w] = useWidth<HTMLDivElement>(640, 280);
  const svgRef = useRef<SVGSVGElement>(null);

  const compo = mode === 'compose';
  const fx = f.slice(0, nx).map((y) => Math.min(y, ny - 1));
  const gy = g.slice(0, ny).map((z) => Math.min(z, nz - 1));
  const fi = analyze(fx, ny);
  const gi = analyze(gy, nz);
  const gf = compose(gy, fx);
  const gfi = analyze(gf, nz);

  /* ------------------------------ geometría ------------------------------ */
  const small = w < 480;
  const rowH = small ? 44 : mode === 'single' ? 56 : 50;
  const top = 46;
  const colsMain = compo ? [0.13, 0.5, 0.87] : [0.2, 0.8];
  const cx = colsMain.map((t) => r2(t * w));
  const sizes = compo ? [nx, ny, nz] : [nx, ny];
  const maxN = Math.max(...sizes);
  const colTop = (n: number) => top + ((maxN - n) * rowH) / 2;
  const nodeY = (col: number, i: number) => r2(colTop(sizes[col]) + i * rowH);
  const mainH = top + (maxN - 1) * rowH + 34;
  // tira inferior con g ∘ f: X a la izquierda, Z a la derecha
  const compMax = Math.max(nx, nz);
  const compTop = mainH + 40;
  const compY = (n: number, i: number) => r2(compTop + ((compMax - n) * rowH) / 2 + i * rowH);
  const height = compo ? compTop + (compMax - 1) * rowH + 30 : mainH + (inv !== 'none' ? 14 : 0);

  const names = [X_NAMES, Y_NAMES, Z_NAMES];
  const colColor = [C_X, C_Y, C_Z];
  const titles = compo ? ['X', 'Y', 'Z'] : ['X', 'Y'];

  const setImage = (fn: 'f' | 'g', from: number, to: number) => {
    setSearch(null);
    if (fn === 'f') setF((a) => a.map((v, i) => (i === from ? to : v)));
    else setG((a) => a.map((v, i) => (i === from ? to : v)));
  };

  const local = (ev: PointerEvent) => {
    const r = svgRef.current!.getBoundingClientRect();
    return [ev.clientX - r.left, ev.clientY - r.top] as const;
  };
  const startDrag = (fn: 'f' | 'g', from: number) => (ev: PointerEvent<SVGGElement>) => {
    ev.stopPropagation();
    svgRef.current?.setPointerCapture(ev.pointerId);
    const [x, y] = local(ev);
    setDrag({ fn, from, x, y, moved: false });
  };
  const onMove = (ev: PointerEvent<SVGSVGElement>) => {
    if (!drag) return;
    const [x, y] = local(ev);
    const moved = drag.moved || Math.hypot(x - drag.x, y - drag.y) > 6;
    setDrag({ ...drag, x, y, moved });
  };
  const onUp = () => {
    if (!drag) return;
    const tcol = drag.fn === 'f' ? 1 : 2;
    const tn = drag.fn === 'f' ? ny : nz;
    if (drag.moved) {
      let best = -1;
      let bd = 46;
      for (let i = 0; i < tn; i++) {
        const d = Math.hypot(drag.x - cx[tcol], drag.y - nodeY(tcol, i));
        if (d < bd) {
          bd = d;
          best = i;
        }
      }
      if (best >= 0) setImage(drag.fn, drag.from, best);
    } else {
      const cur = drag.fn === 'f' ? fx[drag.from] : gy[drag.from];
      setImage(drag.fn, drag.from, (cur + 1) % tn);
    }
    setDrag(null);
  };

  const arrowPath = (x1: number, y1: number, x2: number, y2: number, bend = 0) => {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const L = Math.hypot(dx, dy) || 1;
    const ux = dx / L;
    const uy = dy / L;
    const sx = x1 + ux * (R + 2);
    const sy = y1 + uy * (R + 2);
    const ex = x2 - ux * (R + 5);
    const ey = y2 - uy * (R + 5);
    if (!bend) return `M${r2(sx)},${r2(sy)} L${r2(ex)},${r2(ey)}`;
    const mx = (sx + ex) / 2 - uy * bend;
    const my = (sy + ey) / 2 + ux * bend;
    return `M${r2(sx)},${r2(sy)} Q${r2(mx)},${r2(my)} ${r2(ex)},${r2(ey)}`;
  };

  const collideF = new Set(fi.collisions.flatMap(([, xs]) => xs));
  const collideG = new Set(gi.collisions.flatMap(([, ys]) => ys));
  const missF = new Set(fi.missing);
  const missG = new Set(gi.missing);

  // inversas laterales (modo una función)
  const leftInv: { y: number; x: number; free: boolean }[] | null =
    inv === 'left' && fi.inj ? Array.from({ length: ny }, (_, y) => {
      const x = fx.indexOf(y);
      return { y, x: x >= 0 ? x : 0, free: x < 0 };
    }) : null;
  const rightInv: { y: number; x: number; choices: number }[] | null =
    inv === 'right' && fi.surj ? Array.from({ length: ny }, (_, y) => ({ y, x: fx.indexOf(y), choices: fx.filter((v) => v === y).length })) : null;
  const nRight = fi.surj ? Array.from({ length: ny }, (_, y) => fx.filter((v) => v === y).length).reduce((a, b) => a * b, 1) : 0;
  const nLeft = fi.inj ? nx ** (ny - fi.image.length) : 0;

  const listNames = (xs: number[], col: number) => xs.map((i) => names[col][i]).join(', ');
  const fWitness = fi.collisions.length
    ? `$f(${fi.collisions[0][1].map((x) => X_NAMES[x]).join(') = f(')}) = ${Y_NAMES[fi.collisions[0][0]]}$: ${en ? 'not injective' : 'no es inyectiva'}.`
    : tr("Imágenes distintas para elementos distintos: es inyectiva.");
  const fWitness2 = fi.missing.length
    ? `${listNames(fi.missing, 1)} ${fi.missing.length === 1 ? tr("no tiene") : tr("no tienen")} ${en ? 'preimage: not surjective' : 'preimagen: no es sobreyectiva'}.`
    : tr("Todo elemento de $Y$ recibe al menos una flecha: es sobreyectiva.");

  const runSearch = () => {
    const spec = CLAIMS[claim];
    const fs = allFunctions(nx, ny);
    const gs = allFunctions(ny, nz);
    for (const ff of fs)
      for (const gg of gs) {
        const [h, c] = spec.test(props(ff, ny), props(gg, nz), props(compose(gg, ff), nz));
        if (h && !c) {
          setF([...ff, ...f.slice(nx)]);
          setG([...gg, ...g.slice(ny)]);
          setSearch(`found:${fs.length * gs.length}`);
          return;
        }
      }
    setSearch(`none:${fs.length * gs.length}`);
  };
  const [hyp, concl] = CLAIMS[claim].test([fi.inj, fi.surj], [gi.inj, gi.surj], [gfi.inj, gfi.surj]);

  const yes = (b: boolean) => (b ? (en ? 'yes' : 'sí') : 'no');

  const node = (col: number, i: number, cyv: number, opts: { miss?: boolean; drag?: 'f' | 'g'; cxv?: number } = {}) => {
    const x = opts.cxv ?? cx[col];
    return (
      <g
        key={`n${col}-${i}-${cyv}`}
        onPointerDown={opts.drag ? startDrag(opts.drag, i) : undefined}
        style={{ cursor: opts.drag ? 'grab' : undefined, touchAction: 'none' }}
      >
        {opts.drag && <circle cx={x} cy={cyv} r={R + 9} fill="transparent" />}
        <circle cx={x} cy={cyv} r={R} fill={colColor[col]} fillOpacity={0.16} stroke={opts.miss ? C_MISS : colColor[col]} strokeWidth={opts.miss ? 2.4 : 1.6} strokeDasharray={opts.miss ? '4 3' : undefined} />
        <text x={x} y={cyv} textAnchor="middle" dominantBaseline="central" fontSize={14} fontStyle={col === 1 ? undefined : 'italic'} fontFamily="var(--font-serif, serif)" fill="var(--ink)">
          {names[col][i]}
        </text>
      </g>
    );
  };

  const markers = [
    ['ink', 'var(--ink-2)'],
    ['bad', C_BAD],
    ['inv', C_INV],
    ['comp', C_COMP],
  ];

  return (
    <Widget locale={locale}
      hint={tr("Arrastra desde un elemento hasta su nueva imagen (o tócalo para pasar a la siguiente).")}
      onReset={() => {
        setMode('single');
        setNx(4);
        setNy(4);
        setNz(2);
        setF([1, 0, 1, 3, 0]);
        setG([0, 1, 1, 0, 0]);
        setInv('none');
        setClaim('inj-g');
        setSearch(null);
      }}
      controls={
        <>
          <Segmented
            label={tr("Modo")}
            value={mode}
            onChange={(m) => {
              setMode(m);
              setSearch(null);
              if (m === 'compose') {
                setNx(2);
                setNy(3);
                setNz(2);
                setF([0, 1, 0, 0, 0]);
                setG([0, 1, 1, 0, 0]);
              } else {
                setNx(4);
                setNy(4);
                setF([1, 0, 1, 3, 0]);
              }
            }}
            options={[
              { value: 'single', label: tr("Una función") },
              { value: 'compose', label: tr("Composición") },
            ]}
          />
          <ControlGroup title={tr("Tamaños")}>
            <Slider label="$|X|$" value={nx} min={1} max={compo ? 4 : 5} step={1} onChange={(v) => { setNx(v); setSearch(null); }} color={C_X} />
            <Slider label="$|Y|$" value={ny} min={1} max={compo ? 4 : 5} step={1} onChange={(v) => { setNy(v); setSearch(null); }} color={C_Y} />
            {compo && <Slider label="$|Z|$" value={nz} min={1} max={4} step={1} onChange={(v) => { setNz(v); setSearch(null); }} color={C_Z} />}
          </ControlGroup>
          {!compo && (
            <Segmented
              label={tr("Inversa")}
              value={inv}
              onChange={setInv}
              options={[
                { value: 'none', label: tr("Ninguna") },
                { value: 'left', label: tr("Izquierda") },
                { value: 'right', label: tr("Derecha") },
              ]}
            />
          )}
          {compo && (
            <>
              <Select label={tr("Afirmación")} value={claim} onChange={(c) => { setClaim(c); setSearch(null); }} options={(Object.keys(CLAIMS) as Claim[]).map((k) => ({ value: k, label: tr(CLAIMS[k].label) }))} />
              <Button onClick={runSearch} variant="primary">{""}{tr("Buscar contraejemplo")}{""}</Button>
            </>
          )}
        </>
      }
      readouts={
        !compo ? (
          <>
            <Readout label={tr("¿Inyectiva?")} value={yes(fi.inj)} color={fi.inj ? undefined : C_BAD} />
            <Readout label={tr("¿Sobreyectiva?")} value={yes(fi.surj)} color={fi.surj ? undefined : C_MISS} />
            <Readout label={tr("¿Biyectiva?")} value={yes(fi.inj && fi.surj)} emphasis />
            <Readout label={`${en ? 'Functions' : 'Funciones'} $X \\to Y$`} value={`${countAll(nx, ny)}`} />
            <Readout label={tr("de ellas, inyectivas")} value={`${countInj(nx, ny)}`} />
            <Readout label={tr("de ellas, sobreyectivas")} value={`${countSurj(nx, ny)}`} />
            <Callout tone={fi.inj && fi.surj ? 'good' : 'info'}>
              <RichText text={`${fWitness} ${fWitness2}${nx > ny ? (en ? ' With $|X| > |Y|$ no function is injective: the pigeonhole principle.' : ' Con $|X| > |Y|$ ninguna función es inyectiva: es el principio del palomar.') : ''}${nx < ny ? (en ? ' With $|X| < |Y|$ none is surjective.' : ' Con $|X| < |Y|$ ninguna es sobreyectiva.') : ''}`} />
            </Callout>
            {inv === 'left' && (
              <Callout tone={fi.inj ? 'good' : 'warn'}>
                <RichText
                  text={
                    fi.inj
                      ? `$g \\circ f = \\mathrm{id}_X$: ${en ? '$g$ undoes every arrow.' : '$g$ deshace cada flecha.'} ${fi.surj ? (en ? 'Since $f$ is bijective, $g$ is unique.' : 'Como $f$ es biyectiva, $g$ es única.') : en ? `Elements without preimages may go anywhere (faint arrows): there are $|X|^{${ny - fi.image.length}} = ${nLeft}$ left inverses.` : `Los elementos sin preimagen pueden ir a cualquier sitio (flechas tenues): hay $|X|^{${ny - fi.image.length}} = ${nLeft}$ inversas por la izquierda.`}`
                      : `${en ? 'No left inverse:' : 'No hay inversa por la izquierda:'} $g(${Y_NAMES[fi.collisions[0][0]]})$ ${en ? 'would have to equal both' : 'tendría que valer a la vez'} ${fi.collisions[0][1].map((x) => `$${X_NAMES[x]}$`).join(en ? ' and ' : ' y ')}.`
                  }
                />
              </Callout>
            )}
            {inv === 'right' && (
              <Callout tone={fi.surj ? 'good' : 'warn'}>
                <RichText
                  text={
                    fi.surj
                      ? `$f \\circ h = \\mathrm{id}_Y$: ${en ? '$h$ chooses a preimage for every element of $Y$.' : '$h$ elige una preimagen de cada elemento de $Y$.'} ${nRight === 1 ? (en ? 'Only one choice exists: the inverse is unique.' : 'Solo hay una forma de elegir: la inversa es única.') : en ? `There are $\\prod_y |f^{-1}(\\{y\\})| = ${nRight}$ choices.` : `Hay $\\prod_y |f^{-1}(\\{y\\})| = ${nRight}$ formas de elegir.`}`
                      : `${en ? 'No right inverse:' : 'No hay inversa por la derecha:'} $f(h(${Y_NAMES[fi.missing[0]]})) = ${Y_NAMES[fi.missing[0]]}$ ${en ? 'is impossible because nothing maps to' : 'es imposible, porque nada va a'} $${Y_NAMES[fi.missing[0]]}$.`
                  }
                />
              </Callout>
            )}
          </>
        ) : (
          <>
            <div style={{ display: 'grid', gridTemplateColumns: 'auto minmax(0, 1fr) minmax(0, 1fr)', gap: '0.2rem 0.6rem', fontSize: 'var(--text-sm)', alignItems: 'center' }}>
              <span />
              <span style={{ color: 'var(--ink-3)', fontSize: 'var(--text-xs)' }}>{""}{tr("inyectiva")}{""}</span>
              <span style={{ color: 'var(--ink-3)', fontSize: 'var(--text-xs)' }}>{""}{tr("sobreyectiva")}{""}</span>
              {[
                ['f', fi],
                ['g', gi],
                ['g \\circ f', gfi],
              ].map(([lab, info]) => {
                const inf = info as typeof fi;
                return [
                  <span key={`${lab}l`}><Tex>{lab as string}</Tex></span>,
                  <span key={`${lab}i`} style={{ fontWeight: 650, color: inf.inj ? 'var(--ink)' : 'var(--ink-3)' }}>{yes(inf.inj)}</span>,
                  <span key={`${lab}s`} style={{ fontWeight: 650, color: inf.surj ? 'var(--ink)' : 'var(--ink-3)' }}>{yes(inf.surj)}</span>,
                ];
              })}
            </div>
            <Readout label={tr("Hipótesis · conclusión aquí")} value={`${yes(hyp)} · ${yes(concl)}`} emphasis />
            <Callout tone={hyp && !concl ? 'warn' : search?.startsWith('none') ? 'good' : 'info'}>
              <RichText
                text={
                  hyp && !concl
                    ? `${en ? 'This example is a counterexample to' : 'Este ejemplo es un contraejemplo de'} $${claimTex(CLAIMS[claim].tex)}$.${search?.startsWith('found') ? (en ? ` Found among the ${search.split(':')[1]} possible pairs $(f, g)$.` : ` Encontrado entre las ${search.split(':')[1]} parejas $(f, g)$ posibles.`) : ''}`
                    : search?.startsWith('none')
                      ? CLAIMS[claim].holds
                        ? (en ? `None of the ${search.split(':')[1]} pairs $(f, g)$ at these sizes is a counterexample. This is a theorem (proof in the text).` : `Ninguna de las ${search.split(':')[1]} parejas $(f, g)$ con estos tamaños es un contraejemplo. No es casualidad: es un teorema (demostración en el texto).`)
                        : (en ? `None of the ${search.split(':')[1]} pairs at these sizes is a counterexample, but the claim is false in general: ${tr(CLAIMS[claim].hintSizes)}.` : `Ninguna de las ${search.split(':')[1]} parejas con estos tamaños es un contraejemplo, pero la afirmación es falsa en general: ${tr(CLAIMS[claim].hintSizes)}.`)
                      : hyp
                        ? tr("Aquí se cumplen la hipótesis y la conclusión. Busca un contraejemplo o modifica las flechas.")
                        : tr("La hipótesis no se cumple en este ejemplo, así que no dice nada. Busca un contraejemplo o modifica las flechas.")
                }
              />
            </Callout>
          </>
        )
      }
    >
      <div ref={ref} style={{ minWidth: 0 }}>
        <svg
          ref={svgRef}
          width={w}
          height={height}
          viewBox={`0 0 ${w} ${height}`}
          style={{ display: 'block', touchAction: drag ? 'none' : 'pan-y' }}
          role="img"
          aria-label={tr("Funciones entre conjuntos finitos dibujadas como flechas")}
          onPointerMove={onMove}
          onPointerUp={onUp}
          onPointerCancel={() => setDrag(null)}
        >
          <defs>
            {markers.map(([k, c]) => (
              <marker key={k} id={`fa-${k}`} viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse" markerUnits="userSpaceOnUse">
                <path d="M0,0 L10,5 L0,10 z" fill={c} />
              </marker>
            ))}
          </defs>
          {/* títulos de columna */}
          {titles.map((t, c) => (
            <g key={t}>
              <rect x={r2(cx[c] - 30)} y={r2(colTop(sizes[c]) - R - 10)} width={60} height={r2((sizes[c] - 1) * rowH + 2 * R + 20)} rx={30} fill={colColor[c]} fillOpacity={0.05} stroke={colColor[c]} strokeOpacity={0.35} />
              <text x={cx[c]} y={16} textAnchor="middle" fontSize={15} fontStyle="italic" fontFamily="var(--font-serif, serif)" fill="var(--ink)">
                {t}
              </text>
            </g>
          ))}
          {/* etiquetas de las funciones */}
          <text x={r2((cx[0] + cx[1]) / 2)} y={16} textAnchor="middle" fontSize={14} fontStyle="italic" fontFamily="var(--font-serif, serif)" fill="var(--ink-2)">f</text>
          {compo && <text x={r2((cx[1] + cx[2]) / 2)} y={16} textAnchor="middle" fontSize={14} fontStyle="italic" fontFamily="var(--font-serif, serif)" fill="var(--ink-2)">g</text>}

          {/* flechas de f */}
          {fx.map((y, x) => {
            if (drag && drag.fn === 'f' && drag.from === x && drag.moved) return null;
            const bad = collideF.has(x);
            return <path key={`f${x}`} d={arrowPath(cx[0], nodeY(0, x), cx[1], nodeY(1, y))} fill="none" stroke={bad ? C_BAD : 'var(--ink-2)'} strokeWidth={bad ? 2.2 : 1.6} markerEnd={`url(#fa-${bad ? 'bad' : 'ink'})`} />;
          })}
          {/* flechas de g */}
          {compo &&
            gy.map((z, y) => {
              if (drag && drag.fn === 'g' && drag.from === y && drag.moved) return null;
              const bad = collideG.has(y);
              return <path key={`g${y}`} d={arrowPath(cx[1], nodeY(1, y), cx[2], nodeY(2, z))} fill="none" stroke={bad ? C_BAD : 'var(--ink-2)'} strokeWidth={bad ? 2.2 : 1.6} markerEnd={`url(#fa-${bad ? 'bad' : 'ink'})`} />;
            })}
          {/* inversas laterales */}
          {leftInv &&
            leftInv.map(({ y, x, free }) => (
              <path key={`li${y}`} d={arrowPath(cx[1], nodeY(1, y), cx[0], nodeY(0, x), 22)} fill="none" stroke={C_INV} strokeWidth={1.8} strokeDasharray="5 4" opacity={free ? 0.4 : 1} markerEnd="url(#fa-inv)" />
            ))}
          {rightInv &&
            rightInv.map(({ y, x }) => (
              <path key={`ri${y}`} d={arrowPath(cx[1], nodeY(1, y), cx[0], nodeY(0, x), 22)} fill="none" stroke={C_INV} strokeWidth={1.8} strokeDasharray="5 4" markerEnd="url(#fa-inv)" />
            ))}
          {/* goma elástica al arrastrar */}
          {drag && drag.moved && (
            <line x1={drag.fn === 'f' ? cx[0] : cx[1]} y1={drag.fn === 'f' ? nodeY(0, drag.from) : nodeY(1, drag.from)} x2={r2(drag.x)} y2={r2(drag.y)} stroke="var(--accent)" strokeWidth={2} strokeDasharray="5 4" markerEnd="url(#fa-ink)" />
          )}
          {/* nodos */}
          {Array.from({ length: nx }, (_, i) => node(0, i, nodeY(0, i), { drag: 'f' }))}
          {Array.from({ length: ny }, (_, i) => node(1, i, nodeY(1, i), { miss: missF.has(i), drag: compo ? 'g' : undefined }))}
          {compo && Array.from({ length: nz }, (_, i) => node(2, i, nodeY(2, i), { miss: missG.has(i) }))}

          {/* tira inferior: g ∘ f */}
          {compo && (
            <g>
              <line x1={12} x2={w - 12} y1={mainH + 6} y2={mainH + 6} stroke="var(--line)" />
              <text x={r2(w / 2)} y={mainH + 28} textAnchor="middle" fontSize={14} fontFamily="var(--font-serif, serif)" fill="var(--ink-2)">
                <tspan fontStyle="italic">g</tspan> ∘ <tspan fontStyle="italic">f</tspan> : <tspan fontStyle="italic">X</tspan> → <tspan fontStyle="italic">Z</tspan>
              </text>
              {gf.map((z, x) => (
                <path key={`gf${x}`} d={arrowPath(cx[0], compY(nx, x), cx[2], compY(nz, z))} fill="none" stroke={C_COMP} strokeWidth={1.8} markerEnd="url(#fa-comp)" />
              ))}
              {Array.from({ length: nx }, (_, i) => node(0, i, compY(nx, i)))}
              {Array.from({ length: nz }, (_, i) => node(2, i, compY(nz, i), { miss: gfi.missing.includes(i) }))}
            </g>
          )}
        </svg>
        <div style={{ padding: '0.35rem 0.25rem 0' }}>
          <Legend
            items={[
              { label: tr("flecha de dos elementos que chocan"), color: C_BAD, kind: 'arrow' },
              { label: tr("elemento sin preimagen"), color: C_MISS, kind: 'dash' },
              ...(!compo && inv !== 'none' ? [{ label: inv === 'left' ? tr("inversa por la izquierda $g$") : tr("inversa por la derecha $h$"), color: C_INV, kind: 'dash' as const }] : []),
              ...(compo ? [{ label: '$g \\circ f$', color: C_COMP, kind: 'arrow' as const }] : []),
            ]}
          />
        </div>
        {!compo && (
          <div style={{ marginTop: '0.7rem', padding: '0.55rem 0.7rem', borderTop: '1px solid var(--line)', minWidth: 0 }}>
            <div style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-2)', fontWeight: 600, marginBottom: '0.35rem' }}>
              <RichText text={tr("Fibras $f^{-1}(\\{y\\})$: la preimagen de cada punto de $Y$. Las no vacías reparten $X$.")} />
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: `repeat(${small ? Math.min(ny, 2) : Math.min(ny, 3)}, minmax(0, 1fr))`, gap: '0.35rem', minWidth: 0 }}>
              {Array.from({ length: ny }, (_, y) => {
                const fib = fx.map((v, x) => (v === y ? x : -1)).filter((x) => x >= 0);
                const tone = fib.length === 0 ? C_MISS : fib.length > 1 ? C_BAD : C_Y;
                return (
                  <div
                    key={y}
                    style={{
                      minWidth: 0,
                      padding: '0.3rem 0.4rem',
                      borderRadius: 'var(--r-sm)',
                      border: `1px ${fib.length === 0 ? 'dashed' : 'solid'} color-mix(in srgb, ${tone} 55%, transparent)`,
                      background: `color-mix(in srgb, ${tone} 9%, transparent)`,
                      fontSize: 'var(--text-sm)',
                      textAlign: 'center',
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                    }}
                  >
                    <Tex>{`f^{-1}(\\{${Y_NAMES[y]}\\}) = ${fib.length ? `\\{${fib.map((x) => X_NAMES[x]).join(', ')}\\}` : '\\varnothing'}`}</Tex>
                  </div>
                );
              })}
            </div>
            <div style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-3)', marginTop: '0.35rem' }}>
              <RichText text={tr("Inyectiva: ninguna fibra tiene dos elementos. Sobreyectiva: ninguna es vacía. Inversas por la derecha: el producto de los tamaños de las fibras.")} />
            </div>
          </div>
        )}
      </div>
    </Widget>
  );
}
