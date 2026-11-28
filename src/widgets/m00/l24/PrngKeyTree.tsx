import { useMemo, useState, type CSSProperties } from 'react';
import { Widget, Slider, Toggle, Readout, Callout, RichText, Legend, ControlGroup, useNarrow } from '@/widgets/kit';
import { makeKey, split, foldIn, uniform, bits, keyHex, type Key } from './lib';

/*
  Interactivo 3 de m00-l24: el árbol de claves.
  Pregunta: ¿cómo se reparte la aleatoriedad de un entrenamiento (inicialización de capas, dropout por paso,
  barajado de datos) a partir de una sola clave, y qué pasa cuando una clave se consume dos veces?
  El programa deriva claves con split y fold_in; cada consumidor muestra lo que saca de su clave: la máscara de
  dropout (bernoulli con p = 0.5) o los 8 primeros uniformes (la huella de la clave). Cuatro errores típicos se
  activan pulsando la línea o con los conmutadores; las claves consumidas más de una vez se marcan con una letra.
  Los números son exactamente los de JAX 0.12 (Threefry-2x32 con jax_threefry_partitionable, ver lib.ts).
*/

type Bug = 'layers' | 'dropout' | 'step' | 'parent';
interface Consumer {
  label: string;
  kind: 'mask' | 'unif';
}
interface Row {
  depth: number;
  name: string;
  op: string;
  key: Key;
  consumers: Consumer[];
}

const BUG_TEXT: Record<Bug, string> = {
  layers: 'Misma clave para las tres capas',
  dropout: 'Misma clave para el dropout de las dos capas',
  step: 'No derivar la clave en cada paso',
  parent: 'Usar la clave madre después de dividirla',
};
// todas las letras con el color de «clave reutilizada» de la leyenda: la letra ya distingue los grupos
const GROUP = ['var(--viz-8)'];
const LETTERS = 'ABCDEF';

function build(seed: number, T: number, bug: Record<Bug, boolean>): Row[] {
  const rows: Row[] = [];
  const root = makeKey(seed);
  rows.push({ depth: 0, name: 'clave', op: `key(${seed})`, key: root, consumers: bug.parent ? [{ label: 'ruido = uniform(clave)', kind: 'unif' }] : [] });
  const [kInit, kDatos, kDrop] = split(root, 3);
  // inicialización
  const initRow: Row = { depth: 1, name: 'k_init', op: 'split(clave, 3)[0]', key: kInit, consumers: [] };
  rows.push(initRow);
  if (bug.layers) initRow.consumers.push({ label: 'init W1', kind: 'unif' }, { label: 'init W2', kind: 'unif' }, { label: 'init W3', kind: 'unif' });
  else split(kInit, 3).forEach((k, i) => rows.push({ depth: 2, name: `k${i + 1}`, op: `split(k_init, 3)[${i}]`, key: k, consumers: [{ label: `init W${i + 1}`, kind: 'unif' }] }));
  // datos
  rows.push({ depth: 1, name: 'k_datos', op: 'split(clave, 3)[1]', key: kDatos, consumers: [] });
  for (let t = 0; t < T; t++) rows.push({ depth: 2, name: `k_lote`, op: `fold_in(k_datos, ${t})`, key: foldIn(kDatos, t), consumers: [{ label: `barajar, paso ${t}`, kind: 'unif' }] });
  // dropout
  const dropRow: Row = { depth: 1, name: 'k_drop', op: 'split(clave, 3)[2]', key: kDrop, consumers: [] };
  rows.push(dropRow);
  for (let t = 0; t < T; t++) {
    let stepRow = dropRow;
    if (!bug.step) {
      stepRow = { depth: 2, name: 'k_t', op: `fold_in(k_drop, ${t})`, key: foldIn(kDrop, t), consumers: [] };
      rows.push(stepRow);
    }
    if (bug.dropout) stepRow.consumers.push({ label: `dropout capa 1, paso ${t}`, kind: 'mask' }, { label: `dropout capa 2, paso ${t}`, kind: 'mask' });
    else
      split(stepRow.key, 2).forEach((k, i) =>
        rows.push({ depth: stepRow.depth + 1, name: `kd${i + 1}`, op: `split(${stepRow.name}, 2)[${i}]`, key: k, consumers: [{ label: `dropout capa ${i + 1}, paso ${t}`, kind: 'mask' }] }),
      );
  }
  return rows;
}

function Strip({ k, kind, small, english }: { k: Key; kind: 'mask' | 'unif'; small: boolean; english: boolean }) {
  const u = uniform(k, 8);
  const sz = small ? 11 : 13;
  return (
    <span style={{ display: 'inline-flex', gap: 2, verticalAlign: 'middle' }} aria-label={kind === 'mask' ? `${english ? 'mask' : 'máscara'} ${u.map((x) => (x < 0.5 ? 1 : 0)).join('')}` : `${english ? 'uniform values' : 'uniformes'} ${u.map((x) => x.toFixed(2)).join(' ')}`}>
      {u.map((x, i) => (
        <span
          key={i}
          style={{
            width: sz,
            height: sz,
            borderRadius: 2,
            boxSizing: 'border-box',
            border: kind === 'mask' ? '1.5px solid var(--viz-1)' : 'none',
            background: kind === 'mask' ? (x < 0.5 ? 'var(--viz-1)' : 'transparent') : `color-mix(in oklab, var(--seq-700) ${Math.round(x * 100)}%, var(--seq-100))`,
          }}
        />
      ))}
    </span>
  );
}

export default function PrngKeyTree({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const english = locale === 'en';
  const bugEn: Record<Bug, string> = { layers: 'Same key for all three layers', dropout: 'Same key for dropout in both layers', step: 'Do not derive a key at each step', parent: 'Use the parent key after splitting' };
  const consumerName = (s: string) => english ? s.replace('barajar, paso', 'shuffle, step').replace('dropout capa', 'dropout layer').replace(', paso', ', step') : s;
  const [seed, setSeed] = useState(0);
  const [T, setT] = useState(2);
  const [bug, setBug] = useState<Record<Bug, boolean>>({ layers: false, dropout: true, step: false, parent: false });
  const narrow = useNarrow();
  const rows = useMemo(() => build(seed, T, bug), [seed, T, bug]);
  const toggle = (b: Bug) => setBug((o) => ({ ...o, [b]: !o[b] }));

  // claves consumidas más de una vez
  const uses = new Map<string, { n: number; labels: string[] }>();
  rows.forEach((r) => r.consumers.forEach((c) => {
    const h = keyHex(r.key);
    const e = uses.get(h) ?? { n: 0, labels: [] };
    e.n++;
    e.labels.push(c.label);
    uses.set(h, e);
  }));
  const reused = [...uses.entries()].filter(([, e]) => e.n > 1);
  const groupOf = (h: string) => reused.findIndex(([k]) => k === h);
  const nConsumers = rows.reduce((a, r) => a + r.consumers.length, 0);
  // la clave madre dividida y además consumida por uniform cuenta como clave consumida dos veces
  const nReused = reused.length + (bug.parent ? 1 : 0);

  // con la clave madre consumida: sus bits son el XOR de las dos palabras de cada hija
  const root = rows[0].key;
  const kids = split(root, 3);
  const b = bits(root, 3);
  const xorOk = kids.every((k, i) => ((k[0] ^ k[1]) >>> 0) === b[i]);

  const mono: CSSProperties = { fontFamily: 'var(--font-mono)', fontSize: narrow ? '0.66rem' : '0.74rem', lineHeight: 1.45 };
  const code: { text: string; bug?: Bug }[] = [
    { text: 'clave = jax.random.key(semilla)' },
    { text: 'k_init, k_datos, k_drop = jax.random.split(clave, 3)' },
    bug.layers ? { text: 'k1 = k2 = k3 = k_init', bug: 'layers' } : { text: 'k1, k2, k3 = jax.random.split(k_init, 3)', bug: 'layers' },
    { text: 'for t in range(pasos):' },
    { text: '    k_lote = jax.random.fold_in(k_datos, t)' },
    bug.step ? { text: '    k_t = k_drop', bug: 'step' } : { text: '    k_t = jax.random.fold_in(k_drop, t)', bug: 'step' },
    bug.dropout ? { text: '    kd1 = kd2 = k_t', bug: 'dropout' } : { text: '    kd1, kd2 = jax.random.split(k_t)', bug: 'dropout' },
    ...(bug.parent ? [{ text: 'ruido = jax.random.uniform(clave, (8,))', bug: 'parent' as Bug }] : [{ text: '# la clave madre ya no se usa', bug: 'parent' as Bug }]),
  ];

  return (
    <Widget
      hint={english ? 'Select marked lines (or toggles) to introduce or remove mistakes. Each letter marks consumers receiving the same numbers from a reused key.' : 'Pulsa las líneas marcadas (o los conmutadores) para introducir o quitar errores. Busca las letras: cada una marca consumidores que reciben los mismos números de una clave usada más de una vez.'}
      onReset={() => {
        setSeed(0);
        setT(2);
        setBug({ layers: false, dropout: true, step: false, parent: false });
      }}
      controls={
        <>
          <Slider label={english ? 'Seed' : 'Semilla'} value={seed} min={0} max={20} step={1} onChange={setSeed} format={(x) => String(x)} />
          <Slider label={english ? 'Training steps' : 'Pasos de entrenamiento'} value={T} min={1} max={3} step={1} onChange={setT} format={(x) => String(x)} />
          <ControlGroup title={english ? 'Mistakes' : 'Errores'}>
            {(Object.keys(BUG_TEXT) as Bug[]).map((k) => (
              <Toggle key={k} label={english ? bugEn[k] : BUG_TEXT[k]} checked={bug[k]} onChange={() => toggle(k)} color="var(--viz-8)" />
            ))}
          </ControlGroup>
        </>
      }
      readouts={
        <>
          <Readout label={english ? 'Keys in tree' : 'Claves en el árbol'} value={String(rows.length)} />
          <Readout label={english ? 'Consumptions' : 'Consumos'} value={String(nConsumers)} />
          <Readout label={english ? 'Keys consumed at least twice' : 'Claves consumidas dos veces o más'} value={String(nReused)} emphasis color={nReused ? 'var(--viz-8)' : undefined} />
          {nReused === 0 ? (
            <Callout tone="good">
              <RichText text={english ? 'Each key is consumed once: all streams are independent and the program is reproducible by construction.' : 'Cada clave se consume una sola vez: todos los flujos son independientes y el programa es reproducible por construcción.'} />
            </Callout>
          ) : reused.length === 0 ? null : (
            <Callout tone="warn">
              <RichText text={english ? `No error or warning, but ${reused.map(([, e], i) => `**${LETTERS[i]}**: ${e.labels.map(consumerName).join(', ')}`).join('; ')} receive exactly the same numbers.` : `Ningún error ni aviso, pero ${reused.map(([, e], i) => `**${LETTERS[i]}**: ${e.labels.join(', ')}`).join('; ')} reciben exactamente los mismos números.`} />
            </Callout>
          )}
          {bug.parent && (
            <Callout tone="warn">
              <RichText text={english ? `The parent key is consumed twice (\`split\` and \`uniform\`): bits in the first three positions of \`uniform(clave)\` are the XOR of the two words of each child (${xorOk ? 'holds' : 'does not hold'} for all three). Noise is tied to k_init, k_datos and k_drop. \`jax_debug_key_reuse\` does detect this.` : `La clave madre se consume dos veces (\`split\` y \`uniform\`): los bits de las tres primeras posiciones de \`uniform(clave)\` son el XOR de las dos palabras de cada hija (${xorOk ? 'se cumple' : 'no se cumple'} para las tres). El ruido queda ligado a k_init, k_datos y k_drop. Este sí lo detecta \`jax_debug_key_reuse\`.`} />
            </Callout>
          )}
        </>
      }
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem', minWidth: 0 }}>
        <div style={{ background: 'var(--surface-2)', borderRadius: 6, padding: '0.4rem 0.4rem', overflowX: 'auto' }}>
          {code.map((ln, i) => {
            const on = ln.bug && bug[ln.bug];
            return (
              <div
                key={i}
                role={ln.bug ? 'button' : undefined}
                tabIndex={ln.bug ? 0 : undefined}
                onClick={ln.bug ? () => toggle(ln.bug!) : undefined}
                onKeyDown={ln.bug ? (e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), toggle(ln.bug!)) : undefined}
                title={ln.bug ? (english ? 'Select to change this line' : 'Pulsa para cambiar esta línea') : undefined}
                style={{
                  ...mono,
                  whiteSpace: 'pre',
                  cursor: ln.bug ? 'pointer' : 'default',
                  borderRadius: 4,
                  padding: '0 0.35rem',
                  margin: ln.bug ? '1px 0' : 0,
                  color: ln.text.startsWith('#') ? 'var(--ink-3)' : 'var(--ink)',
                  background: on ? 'color-mix(in srgb, var(--viz-8) 14%, transparent)' : ln.bug ? 'color-mix(in srgb, var(--accent) 8%, transparent)' : undefined,
                  outline: ln.bug ? `1px dashed color-mix(in srgb, ${on ? 'var(--viz-8)' : 'var(--accent)'} 45%, transparent)` : undefined,
                }}
              >
                {english ? ln.text.replace('# la clave madre ya no se usa', '# the parent key is no longer used') : ln.text}
              </div>
            );
          })}
        </div>

        <div style={{ minWidth: 0 }} role="tree" aria-label={english ? 'Derived key tree' : 'Árbol de claves derivadas'}>
          {rows.map((r, i) => {
            const h = keyHex(r.key);
            const g = r.consumers.length ? groupOf(h) : -1;
            return (
              <div
                key={i}
                role="treeitem"
                aria-level={r.depth + 1}
                style={{
                  display: 'grid',
                  gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1.05fr) minmax(0, 1fr)',
                  columnGap: 10,
                  alignItems: 'center',
                  padding: '0.18rem 0.3rem 0.18rem 0',
                  borderTop: i ? '1px solid var(--line, color-mix(in srgb, var(--ink) 10%, transparent))' : undefined,
                  minWidth: 0,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', minWidth: 0, paddingLeft: r.depth * (narrow ? 12 : 18) }}>
                  {r.depth > 0 && <span aria-hidden="true" style={{ width: 9, height: 10, borderLeft: '1.5px solid var(--ink-3)', borderBottom: '1.5px solid var(--ink-3)', marginRight: 5, marginTop: -8, flex: 'none' }} />}
                  <span style={{ minWidth: 0 }}>
                    <span style={{ ...mono, fontWeight: 600, color: 'var(--ink)' }}>{r.name}</span>
                    <span style={{ ...mono, color: 'var(--ink-2)', marginLeft: 6 }}>{r.op}</span>
                    <span style={{ ...mono, display: 'block', fontSize: '0.64rem', color: 'var(--ink-3)' }}>{h}</span>
                  </span>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0, paddingLeft: narrow ? r.depth * 12 + 14 : 0 }}>
                  {r.consumers.map((c, j) => (
                    <div key={j} style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', minWidth: 0 }}>
                      <Strip k={r.key} kind={c.kind} small={narrow} english={english} />
                      <span style={{ fontSize: '0.72rem', color: 'var(--ink)' }}>{consumerName(c.label)}</span>
                      {g >= 0 && (
                        <span style={{ font: '700 0.66rem/1 var(--font-sans)', color: 'var(--ink)', border: `1.5px solid ${GROUP[g % GROUP.length]}`, background: `color-mix(in srgb, ${GROUP[g % GROUP.length]} 20%, transparent)`, borderRadius: 4, padding: '2px 4px' }}>
                          {LETTERS[g]}
                        </span>
                      )}
                      {r.depth === 0 && bug.parent && (
                        <span title={english ? 'The parent key was already split' : 'La clave madre ya se dividió con split'} style={{ font: '700 0.66rem/1 var(--font-sans)', color: 'var(--ink)', border: '1.5px solid var(--viz-8)', background: 'color-mix(in srgb, var(--viz-8) 20%, transparent)', borderRadius: 4, padding: '2px 4px' }}>
                          {english ? 'already split' : 'ya dividida'}
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
        <Legend
          items={[
            { label: english ? 'dropout mask (filled = retained)' : 'máscara de dropout (relleno = se conserva)', color: 'var(--viz-1)', kind: 'area' },
            { label: english ? 'first 8 uniform values from key' : '8 primeros uniformes de la clave', color: 'var(--seq-700)', kind: 'area' },
            { label: english ? 'reused key' : 'clave reutilizada', color: 'var(--viz-8)', kind: 'area' },
          ]}
        />
      </div>
    </Widget>
  );
}
