import { useEffect, useMemo, useState, type ReactElement } from 'react';
import { Widget, Slider, Segmented, Toggle, Readout, Callout, RichText, ControlGroup, useNarrow } from '@/widgets/kit';
import { LANG_TEXTS, CORPUS_ES } from './corpus';
import { utf8, deflateSize, lz77Bytes, ctxModelBytes, ncd, upgma, leafOrder, num, r2, type DendroNode } from './lib';

/*
  Interactivo 4 de m07-l08: clasificar con un compresor.
  Pregunta: ¿puede un compresor, sin saber nada de idiomas, decir qué textos se parecen? ¿Y cuándo falla?
  Siete fragmentos: el mismo párrafo traducido a seis idiomas y otro texto en español con contenido distinto.
  Se calcula la matriz NCD con el compresor elegido (deflate real del navegador, un LZ77 con ventana ajustable o un
  modelo de contexto adaptativo con codificación aritmética ideal) y su dendrograma con enlace medio.
  Con el LZ77, una ventana más corta que el fragmento impide ver x al comprimir xy: NCD(x, x) se acerca a 1 y el
  árbol pierde el sentido.
*/

type Comp = 'deflate' | 'lz' | 'ctx';

const ITEMS = [
  ...LANG_TEXTS.map((t) => ({ id: t.id, label: t.id, name: t.label, text: t.text, romance: t.family === 'romance' })),
  { id: 'es2', label: 'es₂', name: 'español, otro texto', text: CORPUS_ES.slice(CORPUS_ES.indexOf('Los ríos')), romance: true },
];
const ROMANCE = new Set(ITEMS.map((t, i) => (t.romance ? i : -1)).filter((i) => i >= 0));

function sliceBytes(s: string, L: number): Uint8Array {
  const b = utf8(s);
  // corta en un límite de carácter UTF-8 para no partir letras
  let end = Math.min(L, b.length);
  while (end < b.length && (b[end] & 0xc0) === 0x80) end--;
  return b.slice(0, end);
}

async function compressAll(comp: Comp, W: number, data: Uint8Array[]): Promise<{ D: number[][]; C: number[] }> {
  const C1 = async (d: Uint8Array) => (comp === 'deflate' ? deflateSize(d) : comp === 'lz' ? lz77Bytes(d, W) : ctxModelBytes(d, 3));
  const n = data.length;
  const C = await Promise.all(data.map(C1));
  const D = Array.from({ length: n }, () => new Array(n).fill(0));
  const jobs: Promise<void>[] = [];
  for (let i = 0; i < n; i++)
    for (let j = i; j < n; j++) {
      const xy = new Uint8Array(data[i].length + data[j].length);
      xy.set(data[i]);
      xy.set(data[j], data[i].length);
      jobs.push(
        C1(xy).then((cxy) => {
          const d = ncd(C[i], C[j], cxy);
          D[i][j] = D[j][i] = d;
        }),
      );
    }
  await Promise.all(jobs);
  return { D, C };
}

/** ¿Hay un nodo del árbol cuyas hojas son exactamente las lenguas romances? */
function hasRomanceClade(n: DendroNode): boolean {
  const ms = n.members;
  if (ms.length === ROMANCE.size && ms.every((i) => ROMANCE.has(i))) return true;
  return !!(n.left && n.right && (hasRomanceClade(n.left) || hasRomanceClade(n.right)));
}

export default function NcdClustering({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [comp, setComp] = useState<Comp>('deflate');
  const [logW, setLogW] = useState(15); // 32 KB, la ventana de deflate: el usuario la reduce para ver el fallo
  const [L, setL] = useState(700);
  const [diag, setDiag] = useState(true);
  const [res, setRes] = useState<{ D: number[][]; C: number[]; key: string } | null>(null);
  const W = 2 ** logW;
  const key = `${comp}|${comp === 'lz' ? W : 0}|${L}`;

  useEffect(() => {
    let alive = true;
    const data = ITEMS.map((it) => sliceBytes(it.text, L));
    compressAll(comp, W, data)
      .then((r) => {
        if (alive) setRes({ ...r, key });
      })
      .catch(() => {
        if (alive) setRes(null);
      });
    return () => {
      alive = false;
    };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps

  const tree = useMemo(() => {
    if (!res) return null;
    // el agrupamiento usa solo las distancias entre textos distintos (la diagonal no interviene)
    const root = upgma(res.D);
    return { root, order: leafOrder(root) };
  }, [res]);

  const reset = () => {
    setComp('deflate');
    setLogW(15);
    setL(700);
    setDiag(true);
  };

  const n = ITEMS.length;
  const cell = narrow ? 33 : 44;
  const dendW = narrow ? 82 : 150;
  const labW = narrow ? 34 : 44;
  const topH = 26;
  const Wsvg = dendW + labW + n * cell + 4;
  const Hsvg = topH + n * cell + 6;

  let content = null;
  let off = { min: 0, max: 1 };
  if (res && tree) {
    const offd: number[] = [];
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) offd.push(res.D[i][j]);
    off = { min: Math.min(...offd), max: Math.max(...offd) };
    const pos = new Map<number, number>();
    tree.order.forEach((leaf, k) => pos.set(leaf, k));
    const rowY = (k: number) => topH + k * cell + cell / 2;
    // escala horizontal del dendrograma: la altura de fusión (NCD media entre grupos)
    const hMin = Math.max(0, off.min - 0.04);
    const hMax = Math.max(off.max, hMin + 0.05);
    const hx = (h: number) => r2(dendW - 6 - ((h - hMin) / (hMax - hMin)) * (dendW - 14));
    const lines: ReactElement[] = [];
    const draw = (nd: DendroNode): { y: number; x: number } => {
      if (!nd.left || !nd.right) return { y: rowY(pos.get(nd.id)!), x: dendW - 6 };
      const a = draw(nd.left);
      const b = draw(nd.right);
      const x = hx(nd.height);
      const romance = nd.members.length === ROMANCE.size && nd.members.every((i) => ROMANCE.has(i));
      const col = romance ? 'var(--viz-1)' : 'var(--ink-2)';
      lines.push(
        <path key={nd.id} d={`M${a.x},${r2(a.y)}H${x}V${r2(b.y)}H${b.x}`} fill="none" stroke={col} strokeWidth={romance ? 2.25 : 1.5} />,
      );
      return { y: (a.y + b.y) / 2, x };
    };
    const rootPos = draw(tree.root);
    const shade = (d: number) => {
      const f = Math.max(0, Math.min(1, (off.max - d) / Math.max(1e-9, off.max - off.min)));
      return `color-mix(in srgb, var(--viz-1) ${Math.round(6 + 74 * f)}%, var(--surface))`;
    };
    content = (
      <svg width={Wsvg} height={Hsvg} viewBox={`0 0 ${Wsvg} ${Hsvg}`} role="img" aria-label={en ? 'NCD matrix ordered by dendrogram' : 'Matriz NCD ordenada por el dendrograma'} style={{ display: 'block', maxWidth: '100%', height: 'auto' }}>
        {lines}
        <line x1={rootPos.x - 8} x2={rootPos.x} y1={r2(rootPos.y)} y2={r2(rootPos.y)} stroke="var(--ink-2)" strokeWidth={1.5} />
        <text x={hx(hMax)} y={12} textAnchor="start" style={{ font: '400 10px var(--font-sans)', fill: 'var(--viz-text)' }}>
          {narrow ? num(hMax, 2) : `NCD ${num(hMax, 2)}`}
        </text>
        <text x={dendW - 6} y={12} textAnchor="end" style={{ font: '400 10px var(--font-sans)', fill: 'var(--viz-text)' }}>
          {num(hMin, 2)}
        </text>
        {tree.order.map((leaf, k) => (
          <g key={leaf}>
            <text x={dendW + labW - 6} y={r2(rowY(k))} textAnchor="end" dominantBaseline="middle" style={{ font: '600 12px var(--font-sans)', fill: ITEMS[leaf].romance ? 'var(--viz-1)' : 'var(--ink)' }}>
              {ITEMS[leaf].label}
            </text>
            <text x={r2(dendW + labW + k * cell + cell / 2)} y={topH - 8} textAnchor="middle" style={{ font: '600 11px var(--font-sans)', fill: ITEMS[leaf].romance ? 'var(--viz-1)' : 'var(--ink)' }}>
              {ITEMS[leaf].label}
            </text>
          </g>
        ))}
        {tree.order.map((a, r) =>
          tree.order.map((b, c) => {
            const d = res.D[a][b];
            const isDiag = a === b;
            const x = dendW + labW + c * cell;
            const y = topH + r * cell;
            const strong = !isDiag && (off.max - d) / Math.max(1e-9, off.max - off.min) > 0.55;
            return (
              <g key={`${a}-${b}`}>
                <rect x={x + 1} y={y + 1} width={cell - 2} height={cell - 2} rx={3} fill={isDiag && !diag ? 'var(--surface-sunken)' : isDiag ? 'color-mix(in srgb, var(--viz-5) 22%, var(--surface))' : shade(d)} />
                {(!isDiag || diag) && (
                  <text x={r2(x + cell / 2)} y={r2(y + cell / 2)} textAnchor="middle" dominantBaseline="middle" style={{ font: `${isDiag ? 600 : 500} ${narrow ? 9.5 : 11}px var(--font-mono)`, fill: strong ? 'var(--on-accent)' : 'var(--ink)' }}>
                    {num(d, 2).replace(/^0/, '')}
                  </text>
                )}
              </g>
            );
          }),
        )}
      </svg>
    );
  }

  const idx = (id: string) => ITEMS.findIndex((t) => t.id === id);
  const ready = res && res.key === key;
  const meanDiag = res ? res.D.reduce((s, row, i) => s + row[i], 0) / n : NaN;
  const romanceOk = tree ? hasRomanceClade(tree.root) : false;
  const windowTooShort = comp === 'lz' && W < L;

  return (
    <Widget locale={locale}
      onReset={reset}
      hint={en ? 'Change compressor and length. With LZ77, reduce the window below fragment length and inspect the diagonal.' : 'Cambia de compresor y de longitud. Con el LZ77, reduce la ventana por debajo de la longitud del fragmento y mira la diagonal.'}
      controls={
        <>
          <Segmented
            label={en ? 'Compressor' : 'Compresor'}
            value={comp}
            options={[
              { value: 'deflate', label: 'deflate' },
              { value: 'lz', label: 'LZ77' },
              { value: 'ctx', label: en ? 'context' : 'contexto' },
            ]}
            onChange={setComp}
          />
          <ControlGroup title={en ? 'Parameters' : 'Parámetros'}>
            <Slider label={en ? 'Fragment length' : 'Longitud del fragmento'} value={L} min={100} max={1000} step={50} onChange={setL} format={(v) => `${v} B`} />
            <Slider label={en ? 'LZ77 window' : 'Ventana del LZ77'} value={logW} min={6} max={15} step={1} onChange={setLogW} format={(v) => (2 ** v >= 1024 ? `${2 ** v / 1024} KB` : `${2 ** v} B`)} disabled={comp !== 'lz'} />
            <Toggle label={en ? 'Show NCD(x, x) diagonal' : 'Mostrar la diagonal NCD(x, x)'} checked={diag} onChange={setDiag} />
          </ControlGroup>
        </>
      }
      readouts={
        <>
          <Readout label="NCD(es, pt)" value={res ? num(res.D[idx('es')][idx('pt')], 3) : '…'} />
          <Readout label="NCD(es, es₂)" value={res ? num(res.D[idx('es')][idx('es2')], 3) : '…'} />
          <Readout label="NCD(es, de)" value={res ? num(res.D[idx('es')][idx('de')], 3) : '…'} />
          <Readout label={en ? 'Mean NCD(x, x)' : 'Media de NCD(x, x)'} value={res ? num(meanDiag, 3) : '…'} emphasis={meanDiag > 0.5} />
          <Readout label={en ? 'Romance group separated' : 'Grupo romance separado'} value={tree ? (romanceOk ? (en ? 'yes' : 'sí') : 'no') : '…'} />
          {windowTooShort ? (
            <Callout tone="warn">
              <RichText text={en ? `The window (${W} B) is shorter than the fragment (${L} B): when compressing $xy$ the compressor no longer sees $x$, so $C(xy) \\approx C(x) + C(y)$ and all distances, even $\\mathrm{NCD}(x, x)$, approach 1.` : `La ventana (${W} B) es más corta que el fragmento (${L} B): al comprimir $xy$ el compresor ya no ve $x$, así que $C(xy) \\approx C(x) + C(y)$ y todas las distancias, incluso $\\mathrm{NCD}(x, x)$, se acercan a 1.`} />
            </Callout>
          ) : comp === 'ctx' ? (
            <Callout tone="info">
              <RichText text={en ? 'This compressor is a byte language model (order 3) with arithmetic coding: NCD measures how much reading one text helps predict the other.' : 'Este compresor es un modelo de lenguaje de bytes (orden 3) con codificación aritmética: la NCD mide cuánto ayuda haber leído un texto para predecir el otro.'} />
            </Callout>
          ) : null}
        </>
      }
    >
      <div style={{ width: '100%', minWidth: 0, opacity: ready ? 1 : 0.6, transition: 'opacity 120ms' }}>
        {content ?? <div style={{ height: Hsvg }} />}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.3rem 1rem', font: '400 0.76rem var(--font-sans)', color: 'var(--ink-2)', marginTop: '0.4rem' }}>
          {ITEMS.map((it) => (
            <span key={it.id}>
              <b style={{ color: it.romance ? 'var(--viz-1)' : 'var(--ink)' }}>{it.label}</b> {en ? ({ es: 'Spanish', pt: 'Portuguese', it: 'Italian', fr: 'French', en: 'English', de: 'German', es2: 'Spanish, another text' } as Record<string, string>)[it.id] : it.name}
            </span>
          ))}
        </div>
        <div style={{ font: '400 0.74rem var(--font-sans)', color: 'var(--ink-3)', marginTop: '0.3rem' }}>
          {en ? `The bluer the cell, the more similar the texts (off-diagonal scale ${num(off.min, 2)} to ${num(off.max, 2)}). Blue marks the Romance-language group if the tree separates it.` : `Cuanto más azul la celda, más parecidos los textos (escala de ${num(off.min, 2)} a ${num(off.max, 2)} fuera de la diagonal). En azul, el grupo de lenguas romances si el árbol lo separa.`}
        </div>
      </div>
    </Widget>
  );
}
