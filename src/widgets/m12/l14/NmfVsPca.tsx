import type { Locale } from '@/lib/i18n';
import { useDeferredValue, useMemo, useState } from 'react';
import { Widget, Slider, Readout, RichText } from '@/widgets/kit';
import { TRAIN, TEST, TEST_LABELS } from './digitsData';
import { decodeDigit, mat, muStep, nndsvda, nnls, pcaFit, row, panelTitle, pct, fx, useNarrow } from './lib';
import { PixelImg, grey, diverging, signedGrey } from './Img';

/*
  Interactivo 1 de m12-l14: partes (NMF) frente a componentes (PCA) sobre dígitos 8x8.
  Todo se calcula aquí, con el mismo algoritmo que la celda «NMF desde cero» de la lección:
  NMF de Frobenius con inicialización NNDSVDa y 300 actualizaciones multiplicativas sobre los 500 dígitos de entrenamiento
  (X[::2][:500] de load_digits); PCA por autovectores de la covarianza de esos mismos dígitos.
  Los dígitos que se reconstruyen son de prueba (índice impar): sus códigos NMF salen de mínimos cuadrados no negativos
  con los átomos fijos; los de PCA, de proyectar sobre las componentes.
*/

const X = mat(TRAIN.length, 64);
TRAIN.forEach((s, i) => decodeDigit(s).forEach((v, p) => (X.a[i * 64 + p] = v)));
const TESTV = TEST.map(decodeDigit);
const ACTIVE: boolean[] = Array.from({ length: 64 }, (_, p) => {
  let mn = Infinity;
  let mx = -Infinity;
  for (let i = 0; i < X.r; i++) {
    mn = Math.min(mn, X.a[i * 64 + p]);
    mx = Math.max(mx, X.a[i * 64 + p]);
  }
  return mx > mn;
});
const PCA = pcaFit(X, 25);

interface Fit {
  atoms: number[][];
  codes: number[][];
  errN: number;
  errP: number;
  zeroN: number;
  zeroP: number;
}
const cache = new Map<number, Fit>();

/** Fracción de píxeles activos con |valor| < 5 % del máximo de su átomo. */
function nearZero(atoms: number[][]) {
  let c = 0;
  let t = 0;
  for (const a of atoms) {
    const m = Math.max(...a.map(Math.abs));
    a.forEach((v, p) => {
      if (!ACTIVE[p]) return;
      t++;
      if (Math.abs(v) < 0.05 * m) c++;
    });
  }
  return c / t;
}

function fit(k: number): Fit {
  const hit = cache.get(k);
  if (hit) return hit;
  const { W, H } = nndsvda(X, k);
  for (let t = 0; t < 300; t++) muStep(X, W, H, 'fro');
  const atoms = Array.from({ length: k }, (_, j) => row(H, j));
  const codes = TESTV.map((x) => nnls(atoms, x));
  let errN = 0;
  let errP = 0;
  TESTV.forEach((x, i) => {
    const xc = x.map((v, p) => v - PCA.mean[p]);
    const yN = new Array(64).fill(0);
    const yP = PCA.mean.slice();
    for (let j = 0; j < k; j++) {
      const s = PCA.comps[j].reduce((acc, v, p) => acc + v * xc[p], 0);
      for (let p = 0; p < 64; p++) {
        yN[p] += codes[i][j] * atoms[j][p];
        yP[p] += s * PCA.comps[j][p];
      }
    }
    for (let p = 0; p < 64; p++) {
      errN += (x[p] - yN[p]) ** 2;
      errP += (x[p] - yP[p]) ** 2;
    }
  });
  const out = { atoms, codes, errN: errN / TESTV.length, errP: errP / TESTV.length, zeroN: nearZero(atoms), zeroP: nearZero(PCA.comps.slice(0, k)) };
  cache.set(k, out);
  return out;
}

interface Term {
  img: number[];
  coef: number;
  j: number;
}

export default function NmfVsPca({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [kRaw, setK] = useState(16);
  const [m, setM] = useState(4);
  const [ti, setTi] = useState(13);
  const k = useDeferredValue(kRaw);
  const narrow = useNarrow();
  const F = useMemo(() => fit(k), [k]);
  const mm = Math.min(m, k);
  const x = TESTV[ti];

  const R = useMemo(() => {
    const w = F.codes[ti];
    const nmfTerms: Term[] = w
      .map((c, j) => ({ j, coef: c, img: F.atoms[j].map((v) => c * v), size: c * Math.hypot(...F.atoms[j]) }))
      .sort((a, b) => b.size - a.size);
    const xc = x.map((v, p) => v - PCA.mean[p]);
    const pcaTerms: Term[] = PCA.comps
      .slice(0, k)
      .map((v, j) => {
        const s = v.reduce((acc, vv, p) => acc + vv * xc[p], 0);
        return { j, coef: s, img: v.map((vv) => s * vv) };
      })
      .sort((a, b) => Math.abs(b.coef) - Math.abs(a.coef));
    const sum = (terms: Term[], base: number[]) => {
      const y = base.slice();
      terms.slice(0, mm).forEach((t) => t.img.forEach((v, p) => (y[p] += v)));
      return y;
    };
    const yN = sum(nmfTerms, new Array(64).fill(0));
    const yP = sum(pcaTerms, PCA.mean);
    const err = (y: number[]) => x.reduce((s, v, p) => s + (v - y[p]) ** 2, 0);
    return { nmfTerms, pcaTerms, yN, yP, eN: err(yN), eP: err(yP), zeros: w.filter((v) => v === 0).length };
  }, [F, ti, x, k, mm]);

  const cols = narrow ? 6 : 8;
  const atomGrid = (atoms: number[][], kind: 'nmf' | 'pca', used: Set<number>) => (
    <div style={{ display: 'grid', gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`, gap: '0.22rem' }}>
      {atoms.map((a, j) => {
        const mx = Math.max(...a.map(Math.abs)) || 1;
        return (
          <PixelImg
            key={j}
            vals={a}
            w={8}
            h={8}
            fill={(v) => (kind === 'nmf' ? grey(v / mx) : diverging(v / mx))}
            label={`${kind === 'nmf' ? (en ? "NMF atom" : 'Átomo NMF') : (en ? "PCA component" : 'Componente PCA')} ${j + 1}`}
            ring={used.has(j) ? 'var(--viz-5)' : undefined}
          />
        );
      })}
    </div>
  );
  const terms = (list: Term[], kind: 'nmf' | 'pca') => {
    const shown = list.slice(0, Math.min(mm, cols));
    return (
      <div style={{ display: 'grid', gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`, gap: '0.22rem' }}>
        {shown.map((t, i) => {
          const mx = Math.max(...t.img.map(Math.abs)) || 1;
          return (
            <figure key={i} style={{ margin: 0, minWidth: 0 }}>
              <PixelImg vals={t.img} w={8} h={8} fill={(v) => (kind === 'nmf' ? grey(v / mx) : diverging(v / mx))} label={(en ? `Term ${i + 1}` : `Sumando ${i + 1}`)} />
              <figcaption style={{ fontSize: '0.66rem', textAlign: 'center', color: 'var(--ink-2)', fontVariantNumeric: 'tabular-nums' }}>{fx(t.coef, 1)}</figcaption>
            </figure>
          );
        })}
      </div>
    );
  };

  const panel = (kind: 'nmf' | 'pca') => {
    const isN = kind === 'nmf';
    const list = isN ? R.nmfTerms : R.pcaTerms;
    const used = new Set(list.slice(0, mm).map((t) => t.j));
    const y = isN ? R.yN : R.yP;
    return (
      <div style={{ minWidth: 0 }}>
        <div style={{ ...panelTitle, color: isN ? 'var(--viz-3)' : 'var(--viz-2)', fontSize: '0.84rem' }}>{isN ? (en ? "NMF: additive parts" : 'NMF: partes que solo suman') : (en ? "PCA: global signed patterns" : 'PCA: patrones globales con signo')}</div>
        <div style={panelTitle}>
          <RichText text={isN ? (en ? `The ${k} atoms (rows of $\\mathbf{H}$, all $\\ge 0$)` : `Los ${k} átomos (filas de $\\mathbf{H}$, todos $\\ge 0$)`) : (en ? `The first ${k} components (orange +, blue −)` : `Las ${k} primeras componentes (naranja +, azul −)`)} />
        </div>
        {atomGrid(isN ? F.atoms : PCA.comps.slice(0, k), kind, used)}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '0.5rem', maxWidth: 230, marginTop: '0.6rem' }}>
          <figure style={{ margin: 0, minWidth: 0 }}>
            <PixelImg vals={x.map((v) => v / 16)} w={8} h={8} fill={grey} label={en ? "Original test digit" : "Dígito de prueba original"} />
            <figcaption style={{ ...panelTitle, textAlign: 'center', margin: '0.2rem 0 0' }}>original</figcaption>
          </figure>
          <figure style={{ margin: 0, minWidth: 0 }}>
            <PixelImg vals={y.map((v) => v / 16)} w={8} h={8} fill={signedGrey} label={(en ? `Reconstruction with ${mm} atoms` : `Reconstrucción con ${mm} átomos`)} />
            <figcaption style={{ ...panelTitle, textAlign: 'center', margin: '0.2rem 0 0' }}>
              <RichText text={`${isN ? '' : (en ? "mean + " : 'media + ')}${mm} ${mm === 1 ? (en ? "term" : 'sumando') : (en ? "terms" : 'sumandos')}`} />
            </figcaption>
          </figure>
        </div>
        <div style={{ ...panelTitle, marginTop: '0.5rem' }}>
          {mm === 0 ? (en ? "Increase the active atom count to see individual terms." : 'Sin sumandos todavía: sube el número de átomos activados.') : (en ? `Terms by contribution (coefficient below)${mm > cols ? `, showing ${cols} of ${mm}` : ''}` : `Sumandos en orden de aporte (coeficiente debajo)${mm > cols ? `; se muestran ${cols} de ${mm}` : ''}`)}
        </div>
        {terms(list, kind)}
      </div>
    );
  };

  return (
    <Widget locale={locale}
      layout="bottom"
      onReset={() => {
        setK(16);
        setM(4);
        setTi(13);
      }}
      hint={en ? "Increase the active atom count one at a time and compare how each method reconstructs the same digit. NMF adds strokes. PCA starts with the mean and adds or subtracts patterns." : "Sube los átomos activados de uno en uno y compara cómo se construye el mismo dígito: NMF añade trazos; PCA parte de la media y suma y resta patrones."}
      controls={
        <>
          <Slider label={en ? "Rank $k$ (number of atoms)" : "Rango $k$ (número de átomos)"} value={kRaw} min={2} max={25} step={1} onChange={setK} format={(v) => String(v)} color="var(--viz-1)" />
          <Slider label={en ? "Active atoms" : "Átomos activados"} value={mm} min={0} max={k} step={1} onChange={setM} format={(v) => String(v)} color="var(--viz-5)" />
          <Slider label={en ? "Test digit" : "Dígito de prueba"} value={ti} min={0} max={TESTV.length - 1} step={1} onChange={setTi} format={(v) => (en ? `No. ${v + 1} (a ${TEST_LABELS[v]})` : `n.º ${v + 1} (un ${TEST_LABELS[v]})`)} />
        </>
      }
      readouts={
        <>
          <Readout label={(en ? `Error on this digit with ${mm} terms: NMF` : `Error de este dígito con ${mm} sumandos: NMF`)} value={fx(R.eN, 0)} color="var(--viz-3)" />
          <Readout label={(en ? `Error on this digit with ${mm} terms: PCA` : `Error de este dígito con ${mm} sumandos: PCA`)} value={fx(R.eP, 0)} color="var(--viz-2)" />
          <Readout label={(en ? `Mean error with all ${k} atoms (40 test digits): NMF / PCA` : `Error medio con los ${k} átomos (40 dígitos de prueba): NMF / PCA`)} value={`${fx(F.errN, 0)} / ${fx(F.errP, 0)}`} />
          <Readout label={en ? "Near-zero pixels in the atoms (< 5% of the maximum): NMF / PCA" : "Píxeles casi nulos en los átomos (< 5 % del máximo): NMF / PCA"} value={`${pct(F.zeroN, 0)} / ${pct(F.zeroP, 0)}`} emphasis />
          <Readout label={en ? "Exactly zero coefficients for this digit (NMF)" : "Coeficientes exactamente nulos de este dígito (NMF)"} value={(en ? `${R.zeros} of ${k}` : `${R.zeros} de ${k}`)} />
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'repeat(2, minmax(0, 1fr))', gap: narrow ? '1.1rem' : '1.4rem' }}>
        {panel('nmf')}
        {panel('pca')}
      </div>
      <div style={{ ...panelTitle, marginTop: '0.6rem', fontWeight: 400 }}>
        <RichText text={en ? "Errors are sums of squares over the 64 pixels (levels 0 to 16). Blue marks pixels below zero in the reconstructions. The active atoms have magenta borders." : "Errores: suma de cuadrados de los 64 píxeles (niveles 0 a 16). En las reconstrucciones, el azul marca píxeles por debajo de cero. Los átomos con borde magenta son los activados."} />
      </div>
    </Widget>
  );
}
