import { useMemo, useState } from 'react';
import { LineChart, Readout, Slider, Widget, num, pct } from '@/widgets/kit';

type Point = [number, number];

/** Masas binomiales por recurrencia, con el extremo p=1 tratado sin divisiones por cero. */
function binomial(n: number, p: number): number[] {
  if (p === 1) return Array.from({ length: n + 1 }, (_, k) => Number(k === n));
  const mass = [(1 - p) ** n];
  for (let k = 0; k < n; k++) mass.push(mass[k] * ((n - k) / (k + 1)) * (p / (1 - p)));
  return mass;
}

/** Calcula la TV con toda la masa de Poisson por encima del soporte binomial. */
function countLaw(n: number, mu: number) {
  const bin = binomial(n, mu / n);
  const poisson = [Math.exp(-mu)];
  for (let k = 0; k < n; k++) poisson.push(poisson[k] * mu / (k + 1));
  const tail = Math.max(0, 1 - poisson.reduce((a, b) => a + b, 0));
  const tv = (bin.reduce((sum, value, k) => sum + Math.abs(value - poisson[k]), 0) + tail) / 2;
  return { bin, poisson, tail, tv };
}

/** Distribuciones exactas de conteos y colas de tiempos entre sucesos en la malla. */
export default function PoissonLimit() {
  const [mu, setMu] = useState(4);
  const [n, setN] = useState(16);
  const p = mu / n;
  const model = useMemo(() => countLaw(n, mu), [n, mu]);
  const displayMax = Math.ceil(mu + 8 * Math.sqrt(mu) + 8);
  const poissonDisplay = [Math.exp(-mu)];
  for (let k = 0; k < displayMax; k++) poissonDisplay.push(poissonDisplay[k] * mu / (k + 1));
  const countSeries = [
    { name: 'Conteo binomial', color: 'var(--viz-1)', points: poissonDisplay.map((_, k): Point => [k, model.bin[k] ?? 0]) },
    { name: 'Poisson de media λT', color: 'var(--viz-2)', dashed: true, points: poissonDisplay.map((value, k): Point => [k, value]) },
  ];
  // Usamos u=t/T. La malla tiene ancho 1/n y se extiende mediante celdas iid.
  const maxTime = Math.min(1, 4 / mu);
  const geometric: Point[] = [[0, 1]];
  const cells = Math.floor(n * maxTime + 1e-12);
  for (let k = 1; k <= cells; k++) {
    geometric.push([k / n, (1 - p) ** (k - 1)], [k / n, (1 - p) ** k]);
  }
  geometric.push([maxTime, (1 - p) ** cells]);
  const exponential: Point[] = Array.from({ length: 101 }, (_, i) => {
    const t = maxTime * i / 100;
    return [t, Math.exp(-mu * t)];
  });
  const waitingSeries = [
    { name: 'Espera geométrica en la malla', color: 'var(--viz-1)', points: geometric },
    { name: 'Espera exponencial', color: 'var(--viz-2)', dashed: true, points: exponential },
  ];
  return <Widget layout="bottom" onReset={() => { setMu(4); setN(16); }} hint="Aumenta el número de celdas para fijar la misma media con sucesos cada vez más raros." controls={<>
    <Slider label="Media esperada λT" value={mu} min={1} max={20} step={1} onChange={(value) => { setMu(value); setN((old) => Math.max(old, value)); }} />
    <Slider label="Número de celdas n" value={n} min={mu} max={500} step={1} onChange={setN} />
  </>} readouts={<>
    <Readout label="Probabilidad por celda" value={pct(p, 2)} />
    <Readout label="Distancia TV de los conteos" value={num(model.tv, 6)} color="var(--viz-1)" emphasis />
    <Readout label="Cola Poisson por encima de n" value={num(model.tail, 6)} />
  </>}>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)', margin: '0.4rem' }}>
      Divide un intervalo de longitud T en n celdas independientes y permite como máximo un suceso por celda, con probabilidad λT/n. El número total es binomial; la comparación de referencia es Poisson con la misma media λT. Los puntos de las leyes son discretos y las líneas solo los unen.
    </p>
    <LineChart series={countSeries} x={{ label: 'número de sucesos', domain: [0, displayMax] }} y={{ label: 'probabilidad' }} height={235} endDots={false} hover={false} />
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)', margin: '0.5rem 0.4rem' }}>
      La gráfica se limita a una ventana alrededor de la media; la distancia TV suma todos los valores 0 a n y añade la masa Poisson por encima de n. Se calcula mediante recurrencias, con error de redondeo numérico.
    </p>
    <LineChart series={waitingSeries} x={{ label: 'tiempo / T', domain: [0, maxTime] }} y={{ label: 'P(espera > tiempo)', domain: [0, 1] }} height={235} endDots={false} hover={false} />
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)', margin: '0.5rem 0.4rem' }}>
      Para estudiar un hueco, prolonga la malla con celdas independientes de la misma probabilidad. Si G cuenta celdas hasta el primer suceso, la espera es GT/n y su supervivencia en u=t/T es (1−λT/n) elevado a ⌊nu⌋. La referencia exponencial tiene supervivencia exp(−λTu). Con n creciente y λT fijo, la escalera converge a la curva; el caso n=λT tiene probabilidad uno por celda y se muestra sin usar una división por cero.
    </p>
  </Widget>;
}
