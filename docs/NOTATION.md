# Notación de Atlas

Una sola notación en toda la plataforma. Si una lección necesita un símbolo que no está aquí, se añade aquí (y, si es una macro, en `src/lib/math/macros.mjs`) antes de usarlo.

## Convenciones generales

| Objeto | Notación | Macro | Ejemplo |
|---|---|---|---|
| Escalares | cursiva minúscula | | $a, \lambda, \eta$ |
| Vectores (columna) | negrita minúscula | `\vb{x}` | $\vb{x} \in \R^n$ |
| Matrices | negrita mayúscula | `\mat{A}` | $\mat{A} \in \R^{m \times n}$ |
| Tensores (orden > 2) | negrita caligráfica o mayúscula | `\mat{T}` | $\mat{T} \in \R^{B \times T \times d}$ |
| Traspuesta | superíndice T recto | `\T` | $\mat{A}\T$ |
| Inversa, pseudoinversa | | `\inv`, `\pinv` | $\mat{A}\inv$, $\mat{A}\pinv$ |
| Conjuntos numéricos | negrita de pizarra | `\R \N \Z \Q \C` | $\R^n$ |
| Norma | | `\norm{x}` | $\norm{\vb{x}}_2$ |
| Valor absoluto | | `\abs{x}` | $\abs{x}$ |
| Producto escalar | | `\inner{x}{y}` | $\inner{\vb{x}}{\vb{y}}$ |
| Traza, rango, diagonal | | `\tr \rank \diag` | $\tr(\mat{A})$ |
| Espacio generado, núcleo, columnas | | `\spn \nullsp \col \row` | $\spn\{\vb{v}_1, \vb{v}_2\}$ |
| Proyección | | `\proj` | $\proj_{\vb{u}} \vb{v}$ |
| Diferencial | d recta | `\dd` | $\int f(x) \dd x$ |
| Derivada parcial | | `\pd{f}{x}` | $\pd{f}{x}$ |
| Gradiente, hessiana | | `\grad`, `\hess` | $\grad f$, $\hess f$ |
| Argmín, argmáx | | `\argmin`, `\argmax` | $\argmin_{\vb{w}} \Loss(\vb{w})$ |
| Probabilidad | P de pizarra | `\Pr` | $\Pr(A \given B)$ |
| Esperanza, varianza, covarianza | | `\E \Var \Cov \Corr` | $\E[X]$ |
| Distribuciones | | `\Normal \Bern \Bin \Unif \Pois` | $X \sim \Normal(\mu, \sigma^2)$ |
| Independencia | | `\indep` | $X \indep Y$ |
| Muestras iid | | `\iid` | $X_i \iid P$ |
| Condicionado | | `\given` | $p(x \given \theta)$ |
| Indicadora | | `\ind` | $\ind[x > 0]$ |
| Entropía, KL | | `\Ent`, `\KL` | $\Ent(X)$, $\KL(p \,\|\, q)$ |
| Pérdida, datos, hipótesis | caligráfica | `\Loss \Data \Hyp` | $\Loss(\theta; \Data)$ |
| Orden de complejidad | | `\bigO` | $\bigO(n \log n)$ |
| Funciones de activación | | `\softmax \relu \sigmoid` | $\softmax(\vb{z})$ |
| Épsilon | variante | `\eps` | $\eps > 0$ |

## Convenciones de ML (se mantienen en todos los módulos)

- Datos: $n$ ejemplos, $d$ características. Matriz de diseño $\mat{X} \in \R^{n \times d}$ con un ejemplo por fila; $\vb{x}_i \in \R^d$ es la fila $i$ como vector columna.
- Etiquetas: $\vb{y} \in \R^n$ (regresión) o $y_i \in \{1, \dots, K\}$ (clasificación con $K$ clases).
- Parámetros: $\theta$ genérico; $\vb{w}, b$ en modelos lineales; $\mat{W}^{(\ell)}, \vb{b}^{(\ell)}$ en la capa $\ell$ de una red.
- Pérdida empírica: $\hat{R}(\theta) = \frac{1}{n}\sum_i \ell(f_\theta(\vb{x}_i), y_i)$; riesgo: $R(\theta) = \E[\ell(f_\theta(X), Y)]$.
- Tasa de aprendizaje: $\eta$. Iteraciones: superíndice entre paréntesis o subíndice $t$: $\theta_{t+1} = \theta_t - \eta \grad \hat{R}(\theta_t)$.
- Secuencias y transformers: longitud $T$, dimensión del modelo $d_{\text{model}}$, cabezas $h$, $d_k = d_{\text{model}} / h$, lote $B$. Tensores con forma escrita como $B \times T \times d$.
- Probabilidad: mayúsculas para variables aleatorias ($X$), minúsculas para valores ($x$); $p$ para densidades o masas.
- RL: estados $s$, acciones $a$, recompensa $r$, descuento $\gamma$, política $\pi(a \given s)$, valores $V^\pi$, $Q^\pi$.

## Números

- Punto decimal (como en el código): $0.5$, no $0{,}5$. Así coincide lo que se lee en el texto con lo que imprime Python.
- Índices matemáticos desde 1; en el código desde 0. Cuando conviva, se dice explícitamente.
- Los widgets muestran el signo menos tipográfico (−) en lecturas numéricas.

## Colores con significado en las figuras

| Papel | Token | Uso |
|---|---|---|
| $\vb{e}_1$ y todo lo derivado de él | `--viz-2` (naranja) | primera columna de una matriz, eje $x$ transformado |
| $\vb{e}_2$ | `--viz-3` (aguamarina) | segunda columna |
| $\vb{e}_3$ | `--viz-7` (violeta) | tercera columna |
| vector principal $\vb{u}$ / datos | `--viz-1` (azul) | |
| vector secundario $\vb{v}$ / modelo | `--viz-8` (rojo) o `--viz-2` | |
| resultado | `--viz-5` (magenta) | |
| verdad de referencia | `--ink-2` | curvas teóricas, soluciones exactas |

En código: `ROLE` en `@/widgets/kit`.
