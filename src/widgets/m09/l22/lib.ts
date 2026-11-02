import { num } from '@/widgets/kit';

/*
  Datos y utilidades de los interactivos de m09-l22.
  Todo lo numérico de REF sale de la ejecución de referencia de las celdas locales de la lección
  (i9-14900HX, RTX 4060 Laptop, Windows 11, CPython 3.13, NumPy 2.5, Numba 0.68, PyTorch 2.11, MSVC 19.44,
  pybind11 3.1 y nanobind 3.1), con el equipo compartido con otros procesos:
  - anat: «Anatomía del sobrecoste en tu máquina» (ns por iteración de timeit; t0 y c, del ajuste t(n) = t0 + c·n;
    arr[n] = [t(np.add(a, b, c)), t(np.add(a, b))] en ns).
  - bench: «Laboratorio: el banco de pruebas en ocho versiones» (segundos, mínimo de las repeticiones), de la
    ejecución cuya salida conserva la exploración de bloques; fue la más cargada (el texto de la lección lo dice).
  - frontera: «¿Copia o vista? Firmas y entradas, comprobadas».
*/

export type VersionKey = 'python' | 'numpy' | 'numba' | 'numba_par' | 'cpp' | 'cpp_omp' | 'torch_cpu' | 'torch_gpu' | 'torch_gpu_tr' | 'torch_gpu32';
export type Bench = Record<number, Partial<Record<VersionKey, number>>>;
export type SigKey = 'vector' | 'array_t' | 'array_t_c' | 'array_t_sin_forcecast' | 'array_t_noconvert' | 'ndarray_c' | 'ndarray_c_noconvert' | 'ndarray_strides';
export type InputKey = 'f64_c' | 'f64_t' | 'f64_salto' | 'f32_c' | 'i64_c' | 'torch_f64';
export type Outcome = 'vista' | 'copia' | 'error';
export interface RefData {
  anat: { bucle: number; carga: number; is: number; int_peq: number; int_grande: number; float: number; np_escalar: number; t0: number; c: number; arr: Record<number, [number, number]> };
  bench: Bench;
  frontera: Record<SigKey, Record<InputKey, Outcome>>;
}

export const REF: RefData = {
  anat: {"bucle": 6.2, "carga": 17.2, "is": 20.6, "int_peq": 24.1, "int_grande": 32.7, "float": 27.3, "np_escalar": 62.6, "t0": 397.7, "c": 0.3579, "arr": {"1": [421.8, 492.8], "10": [386.3, 486.0], "100": [423.6, 508.0], "1000": [751.3, 1536.5], "10000": [4715.1, 5491.2], "100000": [32774.4, 70718.1], "1000000": [1194279.5, 3162672.0]}},
  bench: {"64": {"numpy": 0.0001928, "numba": 3.7e-05, "numba_par": 1.47e-05, "cpp": 3.69e-05, "cpp_omp": 9.3e-06, "torch_cpu": 0.0003795, "python": 0.0018715, "torch_gpu": 0.0010324, "torch_gpu_tr": 0.0010044, "torch_gpu32": 0.0011517}, "256": {"numpy": 0.0011977, "numba": 0.0002917, "numba_par": 6.46e-05, "cpp": 0.0002768, "cpp_omp": 6.17e-05, "torch_cpu": 0.001051, "python": 0.0210642, "torch_gpu": 0.0006098, "torch_gpu_tr": 0.0006386, "torch_gpu32": 0.0005643}, "1024": {"numpy": 0.0081858, "numba": 0.0032446, "numba_par": 0.0007884, "cpp": 0.0029065, "cpp_omp": 0.0009699, "torch_cpu": 0.0055407, "python": 0.6181568, "torch_gpu": 0.0012645, "torch_gpu_tr": 0.001293, "torch_gpu32": 0.0011769}, "4096": {"numpy": 0.2576532, "numba": 0.0568942, "numba_par": 0.0159019, "cpp": 0.1206593, "cpp_omp": 0.0156925, "torch_cpu": 0.1743105, "torch_gpu": 0.0138092, "torch_gpu_tr": 0.0137058, "torch_gpu32": 0.0068239}, "16384": {"numpy": 2.9510639, "numba": 1.2588753, "numba_par": 0.2092824, "cpp": 0.7796054, "cpp_omp": 0.1409009, "torch_cpu": 1.3464122, "torch_gpu": 0.3108508, "torch_gpu_tr": 0.4452572, "torch_gpu32": 0.1246104}},
  frontera: {"vector": {"f64_c": "copia", "f64_t": "copia", "f64_salto": "copia", "f32_c": "copia", "i64_c": "copia", "torch_f64": "error"}, "array_t": {"f64_c": "vista", "f64_t": "vista", "f64_salto": "vista", "f32_c": "copia", "i64_c": "copia", "torch_f64": "vista"}, "array_t_c": {"f64_c": "vista", "f64_t": "copia", "f64_salto": "copia", "f32_c": "copia", "i64_c": "copia", "torch_f64": "vista"}, "array_t_sin_forcecast": {"f64_c": "vista", "f64_t": "copia", "f64_salto": "copia", "f32_c": "copia", "i64_c": "copia", "torch_f64": "vista"}, "array_t_noconvert": {"f64_c": "vista", "f64_t": "vista", "f64_salto": "vista", "f32_c": "error", "i64_c": "error", "torch_f64": "error"}, "ndarray_c": {"f64_c": "vista", "f64_t": "copia", "f64_salto": "copia", "f32_c": "copia", "i64_c": "copia", "torch_f64": "vista"}, "ndarray_c_noconvert": {"f64_c": "vista", "f64_t": "error", "f64_salto": "error", "f32_c": "error", "i64_c": "error", "torch_f64": "vista"}, "ndarray_strides": {"f64_c": "vista", "f64_t": "vista", "f64_salto": "vista", "f32_c": "copia", "i64_c": "copia", "torch_f64": "vista"}},
};

export const SIZES = [64, 256, 1024, 4096, 16384];

export const VERSIONS: { key: VersionKey; label: string; short: string; color: string; dash?: string }[] = [
  { key: 'python', label: 'Python puro', short: 'Python', color: 'var(--ink-3)' },
  { key: 'numpy', label: 'NumPy por bloques', short: 'NumPy', color: 'var(--viz-1)' },
  { key: 'numba', label: 'Numba njit', short: 'Numba', color: 'var(--viz-2)' },
  { key: 'numba_par', label: 'Numba paralelo (8 hilos)', short: 'Numba paralelo', color: 'var(--viz-4)' },
  { key: 'cpp', label: 'C++ con pybind11', short: 'C++', color: 'var(--viz-3)' },
  { key: 'cpp_omp', label: 'C++ con OpenMP (8 hilos)', short: 'C++ OpenMP', color: 'var(--viz-6)' },
  { key: 'torch_cpu', label: 'PyTorch en CPU (8 hilos)', short: 'PyTorch CPU', color: 'var(--viz-7)' },
  { key: 'torch_gpu', label: 'PyTorch en la GPU', short: 'PyTorch GPU', color: 'var(--viz-5)' },
  { key: 'torch_gpu_tr', label: 'PyTorch GPU con ida y vuelta', short: 'GPU + datos', color: 'var(--viz-5)', dash: '5 3' },
  { key: 'torch_gpu32', label: 'PyTorch GPU en float32', short: 'GPU float32', color: 'var(--viz-8)', dash: '2 3' },
];

export const SIGNATURES: { key: SigKey; short: string; lib: 'pybind11' | 'nanobind'; code: string; needs: { dtype: boolean; contig: boolean }; note: string }[] = [
  { key: 'vector', short: 'std::vector<double>', lib: 'pybind11', code: 'double f(std::vector<double> v)  // con <pybind11/stl.h>', needs: { dtype: false, contig: false }, note: 'Siempre copia, y además elemento a elemento a través de objetos de Python: es la firma más cara.' },
  { key: 'array_t', short: 'py::array_t<double>', lib: 'pybind11', code: 'double f(py::array_t<double> a)  // por defecto: forcecast', needs: { dtype: true, contig: false }, note: 'Acepta cualquier stride: C++ debe recorrer el buffer con a.strides() o con a.unchecked(), no suponer contigüidad.' },
  { key: 'array_t_c', short: 'array_t<double, c_style | forcecast>', lib: 'pybind11', code: 'double f(py::array_t<double, py::array::c_style | py::array::forcecast> a)', needs: { dtype: true, contig: true }, note: 'La firma habitual para kernels: garantiza un buffer contiguo de float64, copiando si hace falta.' },
  { key: 'array_t_sin_forcecast', short: 'array_t<double, c_style>', lib: 'pybind11', code: 'double f(py::array_t<double, py::array::c_style> a)  // sin forcecast', needs: { dtype: true, contig: true }, note: 'Sin forcecast solo se permiten conversiones seguras según NumPy (float32 e int64 a float64 lo son); una conversión con pérdida daría error.' },
  { key: 'array_t_noconvert', short: 'array_t<double> + noconvert()', lib: 'pybind11', code: 'm.def("f", &f, py::arg("a").noconvert());', needs: { dtype: true, contig: false }, note: 'noconvert() prohíbe convertir: o el tipo es exactamente float64 o la llamada falla. Lo que no puede pasar es una copia sin que te enteres.' },
  { key: 'ndarray_c', short: 'nb::ndarray<double, c_contig>', lib: 'nanobind', code: 'double f(nb::ndarray<double, nb::c_contig, nb::device::cpu> a)', needs: { dtype: true, contig: true }, note: 'nanobind acepta NumPy, PyTorch, JAX o CuPy por DLPack o el protocolo de buffer; si no se cumplen las restricciones, convierte (copia).' },
  { key: 'ndarray_c_noconvert', short: 'nb::ndarray<..., c_contig> + noconvert()', lib: 'nanobind', code: 'm.def("f", &f, nb::arg("a").noconvert());', needs: { dtype: true, contig: true }, note: 'La forma de exigir cero copias: si la entrada no es ya float64 contigua en CPU, TypeError.' },
  { key: 'ndarray_strides', short: 'nb::ndarray<double> (sin c_contig)', lib: 'nanobind', code: 'double f(nb::ndarray<double, nb::device::cpu> a)  // strides arbitrarios', needs: { dtype: true, contig: false }, note: 'Sin restricción de contigüidad nanobind pasa la vista tal cual: el código C++ tiene que usar a.stride(i).' },
];

// entradas de la celda: base = arange(1, 13) en 3 x 4; cada celda del buffer k guarda el valor k + 1
const range = (n: number) => Array.from({ length: n }, (_, k) => k);
const vals = range(12).map((k) => k + 1);
export const INPUTS: { key: InputKey; short: string; label: string; dtype: string; itemsize: number; shape: string; strides: string; cContig: boolean; fContig: boolean; rows: number[][]; values: number[] }[] = [
  { key: 'f64_c', short: 'float64 C', label: 'a = np.arange(1., 13.).reshape(3, 4)', dtype: 'float64', itemsize: 8, shape: '(3, 4)', strides: '(32, 8)', cContig: true, fContig: false, rows: [0, 1, 2].map((i) => [0, 1, 2, 3].map((j) => 4 * i + j)), values: vals },
  { key: 'f64_t', short: 'a.T', label: 'a.T (traspuesta, una vista)', dtype: 'float64', itemsize: 8, shape: '(4, 3)', strides: '(8, 32)', cContig: false, fContig: true, rows: [0, 1, 2, 3].map((i) => [0, 1, 2].map((j) => 4 * j + i)), values: vals },
  { key: 'f64_salto', short: 'a[:, ::2]', label: 'a[:, ::2] (columnas alternas)', dtype: 'float64', itemsize: 8, shape: '(3, 2)', strides: '(32, 16)', cContig: false, fContig: false, rows: [0, 1, 2].map((i) => [0, 1].map((j) => 4 * i + 2 * j)), values: vals },
  { key: 'f32_c', short: 'float32', label: 'a.astype(np.float32)', dtype: 'float32', itemsize: 4, shape: '(3, 4)', strides: '(16, 4)', cContig: true, fContig: false, rows: [0, 1, 2].map((i) => [0, 1, 2, 3].map((j) => 4 * i + j)), values: vals },
  { key: 'i64_c', short: 'int64', label: 'np.arange(1, 13).reshape(3, 4)', dtype: 'int64', itemsize: 8, shape: '(3, 4)', strides: '(32, 8)', cContig: true, fContig: false, rows: [0, 1, 2].map((i) => [0, 1, 2, 3].map((j) => 4 * i + j)), values: vals },
  { key: 'torch_f64', short: 'tensor', label: 'torch.arange(1., 13., dtype=torch.float64).reshape(3, 4)', dtype: 'float64', itemsize: 8, shape: '(3, 4)', strides: '(32, 8) en bytes', cContig: true, fContig: false, rows: [0, 1, 2].map((i) => [0, 1, 2, 3].map((j) => 4 * i + j)), values: vals },
];

export function fmtNs(x: number): string {
  if (x < 1) return `${num(x, 2)} ns`;
  if (x < 1e3) return `${num(x, x < 10 ? 1 : 0)} ns`;
  if (x < 1e6) return `${num(x / 1e3, x < 1e4 ? 2 : 1)} µs`;
  if (x < 1e9) return `${num(x / 1e6, x < 1e7 ? 2 : 1)} ms`;
  return `${num(x / 1e9, 2)} s`;
}
export const fmtSec = (s: number) => fmtNs(s * 1e9);
/** Etiqueta compacta para marcas de eje en potencias de 10 de segundos: 1 µs, 10 ms, 100 s. */
export function fmtTick(s: number): string {
  const units: [number, string][] = [[1, 's'], [1e-3, 'ms'], [1e-6, 'µs'], [1e-9, 'ns']];
  for (const [u, name] of units) if (s >= u * 0.999) return `${Math.round(s / u)} ${name}`;
  return `${s} s`;
}

/** Lee la línea «datos del interactivo: {...}» que imprime el laboratorio (o solo el JSON). */
export function parseBench(text: string): Bench | null {
  const i = text.indexOf('{');
  if (i < 0) return null;
  try {
    const raw = JSON.parse(text.slice(i).trim()) as Record<string, Record<string, number>>;
    const out: Bench = {};
    for (const [n, row] of Object.entries(raw)) {
      const N = Number(n);
      if (!Number.isFinite(N)) return null;
      out[N] = {};
      for (const [k, v] of Object.entries(row)) if (typeof v === 'number' && v > 0) (out[N] as Record<string, number>)[k] = v;
    }
    return Object.keys(out).length ? out : null;
  } catch {
    return null;
  }
}
