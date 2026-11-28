import type { Locale } from '@/lib/i18n';
import { useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Button, Readout, Callout, RichText, LineChart, useNarrow, rng, num, pct } from '@/widgets/kit';
import { symWithSpectrum, matvec, dot, rademacher, gaussVec, hutchpp, median, pow10, useMounted } from './lib';

/*
  Interactivo 3 de m09-l26: el estimador de Hutchinson en directo.
  Pregunta: ¿cuántos productos matriz-vector hacen falta para estimar tr(A) y cuándo gana Hutch++?
  Modelo explícito: A = Q diag(λ) Qᵀ de 100 × 100 con Q ortogonal aleatoria (semilla fija) y espectro elegido.
  Izquierda: la estimación acumulada de Hutchinson, (1/m) Σ zᵢᵀAzᵢ, dividida por tr(A), con la banda ±2σ/√m de
  su varianza exacta, y Hutch++ con el mismo presupuesto m (un cálculo nuevo por cada m).
  Derecha: mediana del error relativo sobre 20 semillas frente a m, en escala log-log, calculada aquí mismo.
*/

const NDIM = 100;
const MMAX = 240;
const BUDGETS = [6, 12, 24, 48, 96, 192];
const TRIALS = 20;
type Spec = 'flat' | 'p1' | 'p2' | 'p3';
const SPEC_NAME: Record<Spec, string> = { flat: 'plano', p1: '$i^{-1}$', p2: '$i^{-2}$', p3: '$i^{-3}$' };
const C_H = 'var(--viz-1)';
const C_HPP = 'var(--viz-5)';

function spectrum(s: Spec): number[] {
  if (s === 'flat') {
    const r = rng(21);
    return Array.from({ length: NDIM }, () => 0.5 + r.uniform());
  }
  const a = s === 'p1' ? 1 : s === 'p2' ? 2 : 3;
  return Array.from({ length: NDIM }, (_, i) => (i + 1) ** -a);
}

function HutchinsonTraceInner({ locale }: { locale: Locale }) {
  const t = (es: string, en: string) => locale === 'en' ? en : es;
  const [spec, setSpec] = useState<Spec>('p2');
  const [dist, setDist] = useState<'rad' | 'gauss'>('rad');
  const [m, setM] = useState(48);
  const [seed, setSeed] = useState(1);
  const narrow = useNarrow();

  const mat = useMemo(() => {
    const lam = spectrum(spec);
    const A = symWithSpectrum(lam, rng(7));
    const tr = lam.reduce((a, b) => a + b, 0);
    let fro2 = 0;
    let diag2 = 0;
    for (let i = 0; i < NDIM; i++) {
      for (let j = 0; j < NDIM; j++) fro2 += A.a[i * NDIM + j] ** 2;
      diag2 += A.a[i * NDIM + i] ** 2;
    }
    return { A, tr, fro2, diag2 };
  }, [spec]);

  const var1 = dist === 'rad' ? 2 * (mat.fro2 - mat.diag2) : 2 * mat.fro2;
  const draw = (r: ReturnType<typeof rng>) => (dist === 'rad' ? rademacher(NDIM, r) : gaussVec(NDIM, r));

  // trayectoria de una semilla
  const path = useMemo(() => {
    const r = rng(100 + seed);
    const pts: [number, number][] = [];
    let s = 0;
    for (let k = 1; k <= MMAX; k++) {
      const z = draw(r);
      s += dot(z, matvec(mat.A, z));
      pts.push([k, s / k / mat.tr]);
    }
    const pp: [number, number][] = [];
    for (let k = 6; k <= MMAX; k += 6) pp.push([k, hutchpp(mat.A, k, rng(300 + seed * 1000 + k)) / mat.tr]);
    return { pts, pp };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mat, dist, seed]);

  // error mediano sobre varias semillas
  const curves = useMemo(() => {
    const eh: number[][] = BUDGETS.map(() => []);
    const ep: number[][] = BUDGETS.map(() => []);
    for (let t = 0; t < TRIALS; t++) {
      const r = rng(5000 + t);
      let s = 0;
      let bi = 0;
      for (let k = 1; k <= BUDGETS[BUDGETS.length - 1]; k++) {
        const z = draw(r);
        s += dot(z, matvec(mat.A, z));
        if (k === BUDGETS[bi]) {
          eh[bi].push(Math.abs(s / k - mat.tr) / mat.tr);
          bi++;
        }
      }
      BUDGETS.forEach((b, i) => ep[i].push(Math.abs(hutchpp(mat.A, b, rng(9000 + 31 * t + b)) - mat.tr) / mat.tr));
    }
    return {
      h: BUDGETS.map((b, i) => [b, Math.max(median(eh[i]), 1e-9)] as [number, number]),
      p: BUDGETS.map((b, i) => [b, Math.max(median(ep[i]), 1e-9)] as [number, number]),
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mat, dist]);

  const sd1 = Math.sqrt(var1) / mat.tr;
  const band: [number, number, number][] = path.pts.map(([k]) => [k, 1 - (2 * sd1) / Math.sqrt(k), 1 + (2 * sd1) / Math.sqrt(k)]);
  const estH = path.pts[m - 1][1];
  const ppAt = path.pp.find((p) => p[0] >= m) ?? path.pp[path.pp.length - 1];
  const needed = Math.ceil(var1 / (0.01 * mat.tr) ** 2);
  const ylo = Math.max(0, 1 - 6 * sd1 / Math.sqrt(3));
  const yhi = 1 + 6 * sd1 / Math.sqrt(3);
  const yDom: [number, number] = [Math.min(ylo, 0.9), Math.max(yhi, 1.1)];
  const clip = (v: number) => Math.min(yDom[1], Math.max(yDom[0], v));
  const hBetter = curves.p[curves.p.length - 1][1] > curves.h[curves.h.length - 1][1];

  const status = hBetter
    ? { tone: 'info' as const, text: t("Con un espectro plano no hay una parte de rango bajo que capturar: Hutch++ gasta dos tercios del presupuesto en ella y pierde frente a Hutchinson.", "With a flat spectrum there is no low-rank part to capture: Hutch++ spends two-thirds of its budget on it and loses to Hutchinson.") }
    : spec === 'p2' || spec === 'p3'
      ? { tone: 'good' as const, text: t('El espectro decae deprisa: Hutch++ calcula exactamente la traza de los autovalores grandes y su error baja al menos como $1/m$ (aquí, más deprisa), mientras el de Hutchinson baja como $1/\\sqrt{m}$.', 'The spectrum decays rapidly: Hutch++ exactly computes the trace of large eigenvalues and its error falls at least as $1/m$ (faster here), while Hutchinson falls as $1/\\sqrt{m}$.') }
      : null;

  return (
    <Widget locale={locale}
      onReset={() => {
        setSpec('p2');
        setDist('rad');
        setM(48);
        setSeed(1);
      }}
      hint={t("Mueve el presupuesto $m$ y cambia el espectro: compara la pendiente de las dos rectas de la derecha.", "Change budget $m$ and the spectrum: compare the slopes of the two lines on the right.")}
      controls={
        <>
          <Segmented label={t("Espectro $\\lambda_i$", "Spectrum $\\lambda_i$")} value={spec} options={(Object.keys(SPEC_NAME) as Spec[]).map((v) => ({ value: v, label: v === 'flat' ? t('plano', 'flat') : SPEC_NAME[v] }))} onChange={setSpec} />
          <Segmented label={t("Vectores de prueba", "Probe vectors")} value={dist} options={[{ value: 'rad', label: 'Rademacher' }, { value: 'gauss', label: t("gaussianos", "Gaussian") }]} onChange={setDist} />
          <Slider label={t("Productos $m$", "Products $m$")} value={m} min={3} max={MMAX} step={3} onChange={setM} format={(v) => String(v)} />
          <Button onClick={() => setSeed((s) => s + 1)}>{t("Otra semilla", "Another seed")}</Button>
        </>
      }
      readouts={
        <>
          <Readout label="$\tr(\mat{A})$" value={num(mat.tr, 3)} />
          <Readout label={t(`Error de Hutchinson, $m = ${m}$`, `Hutchinson error, $m = ${m}$`)} value={pct(Math.abs(estH - 1), 1)} color={C_H} />
          <Readout label={t(`Error de Hutch++, $m = ${ppAt[0]}$`, `Hutch++ error, $m = ${ppAt[0]}$`)} value={pct(Math.abs(ppAt[1] - 1), 2)} color={C_HPP} />
          <Readout label={t("Desviación típica teórica de Hutchinson", "Theoretical Hutchinson standard deviation")} value={pct(sd1 / Math.sqrt(m), 1)} />
          <Readout label={t("$m$ para una desviación del 1 % (Hutchinson)", "$m$ for 1% deviation (Hutchinson)")} value={needed.toLocaleString(locale === 'en' ? 'en-US' : 'es-ES')} emphasis />
          {status && (
            <Callout tone={status.tone}>
              <RichText text={status.text} />
            </Callout>
          )}
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1fr) minmax(0, 1fr)', gap: '0.75rem' }}>
        <div style={{ minWidth: 0 }}>
          <LineChart
            height={narrow ? 230 : 290}
            marker={m}
            series={[
              { name: t("Hutchinson acumulado", "Cumulative Hutchinson"), points: path.pts.map(([k, v]) => [k, clip(v)]), color: C_H, band },
              { name: t("Hutch++ con m productos", "Hutch++ with m products"), points: path.pp.map(([k, v]) => [k, clip(v)]), color: C_HPP },
              { name: t("traza exacta", "Exact trace"), points: [[1, 1], [MMAX, 1]], color: 'var(--ink-2)', dashed: true },
            ]}
            x={{ label: t("productos m", "products m"), domain: [1, MMAX] }}
            y={{ label: t("estimación / tr(A)", "estimate / tr(A)"), domain: yDom }}
          />
        </div>
        <div style={{ minWidth: 0 }}>
          <LineChart
            height={narrow ? 230 : 290}
            series={[
              { name: t(`Hutchinson, mediana de ${TRIALS}`, `Hutchinson, median of ${TRIALS}`), points: curves.h, color: C_H },
              { name: t(`Hutch++, mediana de ${TRIALS}`, `Hutch++, median of ${TRIALS}`), points: curves.p, color: C_HPP },
            ]}
            x={{ label: t("productos m", "products m"), log: true, domain: [5, 220] }}
            y={{ label: t("error relativo", "relative error"), log: true, format: pow10, domain: [1e-7, 1] }}
          />
        </div>
      </div>
    </Widget>
  );
}

export default function HutchinsonTrace({ locale = 'es' }: { locale?: Locale }) {
  const mounted = useMounted();
  return mounted ? <HutchinsonTraceInner locale={locale} /> : <div style={{ minHeight: 640 }} aria-busy="true" />;
}
