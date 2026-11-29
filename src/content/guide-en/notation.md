# Mathematical notation

The platform uses shared notation. If a lesson needs a symbol missing here, add it here and, if it is a macro, to `src/lib/math/macros.mjs` before using it.

## General conventions

| Object | Notation | Macro | Example |
|---|---|---|---|
| Scalars | lowercase italic | | $a, \lambda, \eta$ |
| Vectors (column) | lowercase bold | `\vb{x}` | $\vb{x} \in \R^n$ |
| Matrices | uppercase bold | `\mat{A}` | $\mat{A} \in \R^{m \times n}$ |
| Tensors (order > 2) | uppercase bold, like matrices | `\mat{T}` | $\mat{T} \in \R^{B \times T \times d}$ |
| Transpose | superscript ⊤ | `\T` | $\mat{A}\T$ |
| Inverse, pseudoinverse | | `\inv`, `\pinv` | $\mat{A}\inv$, $\mat{A}\pinv$ |
| Number sets | blackboard bold | `\R \N \Z \Q \C` | $\R^n$ |
| Norm | | `\norm{x}` | $\norm{\vb{x}}_2$ |
| Absolute value | | `\abs{x}` | $\abs{x}$ |
| Inner product | | `\inner{x}{y}` | $\inner{\vb{x}}{\vb{y}}$ |
| Trace, rank, diagonal | | `\tr \rank \diag` | $\tr(\mat{A})$ |
| Span, null space, columns | | `\spn \nullsp \col \row` | $\spn\{\vb{v}_1, \vb{v}_2\}$ |
| Projection | | `\proj` | $\proj_{\vb{u}} \vb{v}$ |
| Vectorization (stacking columns) | | `\vecop` | $\vecop(\mat{X})$ |
| Sign | | `\sgn` | $\sgn(x)$ |
| Effective domain | | `\dom` | $\dom f$ |
| Differential | upright d | `\dd` | $\int f(x) \dd x$ |
| Partial derivative | | `\pd{f}{x}` | $\pd{f}{x}$ |
| Gradient, Hessian | | `\grad`, `\hess` | $\grad f$, $\hess f$ |
| Argmin, argmax | | `\argmin`, `\argmax` | $\argmin_{\vb{w}} \Loss(\vb{w})$ |
| Probability | blackboard bold P | `\Pr` | $\Pr(A \given B)$ |
| Expectation, variance, covariance | | `\E \Var \Cov \Corr` | $\E[X]$ |
| Distributions | | `\Normal \Bern \Bin \Unif \Pois` | $X \sim \Normal(\mu, \sigma^2)$ |
| Independence | | `\indep` | $X \indep Y$ |
| IID samples | | `\iid` | $X_i \iid P$ |
| Conditional | | `\given` | $p(x \given \theta)$ |
| Indicator | | `\ind` | $\ind[x > 0]$ |
| Entropy, KL | | `\Ent`, `\KL` | $\Ent(X)$, $\KL(p \,\Vert\, q)$ |
| Loss, data, hypothesis | calligraphic | `\Loss \Data \Hyp` | $\Loss(\theta; \Data)$ |
| Complexity order | | `\bigO` | $\bigO(n \log n)$ |
| Activation functions | | `\softmax \relu \sigmoid` | $\softmax(\vb{z})$ |
| Epsilon | variant | `\eps` | $\eps > 0$ |

## Linear algebra: bases, coordinates, and mappings

| Object | Notation | Note |
|---|---|---|
| Inner product in $\R^n$ | $\vb{x}\T\vb{y}$ or $\inner{\vb{x}}{\vb{y}}$ | $\inner{\cdot}{\cdot}$ for general inner products |
| Coordinates of $\vb{v}$ in basis $\mathcal{B}$ | $[\vb{v}]_{\mathcal{B}}$ | column vector |
| Matrix of $T: V \to W$ from basis $\mathcal{B}$ to $\mathcal{C}$ | $[T]_{\mathcal{C} \leftarrow \mathcal{B}}$ | so that $[T\vb{v}]_{\mathcal{C}} = [T]_{\mathcal{C} \leftarrow \mathcal{B}} [\vb{v}]_{\mathcal{B}}$ |
| Linear maps from $V$ to $W$ | $\mathcal{L}(V, W)$ | |
| Identity | $\operatorname{id}_V$, $\mat{I}_n$ | |
| Polynomials of degree $\le n$ | $\mathcal{P}_n$ | dimension $n + 1$ |
| Row $i$ of $\mat{A}$ as a column vector | $\tilde{\vb{a}}_i$ | $\mat{A} = [\tilde{\vb{a}}_1 \cdots \tilde{\vb{a}}_m]\T$ |
| Column $j$ of $\mat{A}$ | $\vb{a}_j$ | |
| Rigid motions | $SE(2)$, $SE(3)$ | rotation plus translation |
| Layer dimensions | $d_{\text{in}}$, $d_{\text{out}}$ | $\mat{W} \in \R^{d_{\text{out}} \times d_{\text{in}}}$ |

## Machine learning conventions

- Data: $n$ examples, $d$ features. Design matrix $\mat{X} \in \R^{n \times d}$ has one example per row; $\vb{x}_i \in \R^d$ is row $i$ as a column vector.
- Labels: $\vb{y} \in \R^n$ (regression) or $y_i \in \{1, \dots, K\}$ (classification with $K$ classes).
- Parameters: $\theta$ is generic; $\vb{w}, b$ in linear models; $\mat{W}^{(\ell)}, \vb{b}^{(\ell)}$ in layer $\ell$ of a network.
- Empirical risk: $\hat{R}(\theta) = \frac{1}{n}\sum_i \ell(f_\theta(\vb{x}_i), y_i)$; risk: $R(\theta) = \E[\ell(f_\theta(X), Y)]$.
- Learning rate: $\eta$. Iterations: parenthesized superscript or subscript $t$: $\theta_{t+1} = \theta_t - \eta \grad \hat{R}(\theta_t)$.
- Sequences and transformers: length $T$, model dimension $d_{\text{model}}$, heads $h$, $d_k = d_{\text{model}} / h$, batch $B$. Tensor shapes are written as $B \times T \times d$.
- Probability: uppercase for random variables ($X$), lowercase for values ($x$); $p$ for densities or masses.
- RL: states $s$, actions $a$, reward $r$, discount $\gamma$, policy $\pi(a \given s)$, values $V^\pi$, $Q^\pi$.

## Numbers

- Use a decimal point, as in code: $0.5$, not $0{,}5$. This matches the output printed by Python.
- Mathematical indices start at 1; code indices start at 0. When both appear, this is stated explicitly.
- Widgets use a typographic minus sign (−) for numeric readings.

## Meaningful colors in figures

| Role | Token | Usage |
|---|---|---|
| $\vb{e}_1$ and derived quantities | `--viz-2` (orange) | first column of a matrix, $x$ transformed axis |
| $\vb{e}_2$ | `--viz-3` (aqua) | second column |
| $\vb{e}_3$ | `--viz-7` (violet) | third column |
| primary vector $\vb{u}$ / data | `--viz-1` (blue) | |
| secondary vector $\vb{v}$ / model | `--viz-8` (red) or `--viz-2` | |
| result | `--viz-5` (magenta) | |
| reference truth | `--ink-2` | theoretical curves, exact solutions |

In code: `ROLE` in `@/widgets/kit`.
