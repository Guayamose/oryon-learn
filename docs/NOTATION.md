# Mathematical notation

Oryon Learn uses one notation in every lesson, exercise and interactive. If a lesson needs a symbol that is not listed here, add it here before using it and, if it is a macro, define it in `src/lib/math/macros.mjs`.

That file is the only definition of the KaTeX macros. `astro.config.mjs` passes it to `rehype-katex` for MDX and Markdown, and the same object is used by the `Tex` and `RichText` React components (`src/components/math/Tex.tsx`, for widgets and exercises) and by `src/lib/math/inline.ts` (figure titles and captions, the glossary). The notation page of the site also lists every macro with its rendered output, generated from that file.

The formulas below are written in plain LaTeX so that they render outside the site, for example on GitHub. In lessons, exercises and widgets, write them with the macros.

The site shows this notation to readers at `/notacion/` and `/en/notacion/`, rendered from `src/content/guide/notation.md` (Spanish) and `src/content/guide-en/notation.md` (English). When you add or change a convention, update those two pages as well.

Related guides: [CONTENT_GUIDE.md](CONTENT_GUIDE.md) (writing lessons), [WIDGET_KIT.md](WIDGET_KIT.md) (interactives), [DESIGN_SYSTEM.md](DESIGN_SYSTEM.md) (tokens and color), [CURRICULUM_GUIDE.md](CURRICULUM_GUIDE.md) (subjects and lesson designs) and [AGENTS.md](../AGENTS.md) at the repository root.

## Macros

`#1` and `#2` are the arguments of the macro.

| Object | Macro | Definition | Example |
|---|---|---|---|
| Scalars: lowercase italic | | | `a, \lambda, \eta` |
| Vectors (column): lowercase bold | `\vb{x}` | `\boldsymbol{#1}` | `\vb{x} \in \R^n` |
| Matrices: uppercase bold | `\mat{A}` | `\boldsymbol{#1}` | `\mat{A} \in \R^{m \times n}` |
| Tensors (order above 2): uppercase bold, like matrices | `\mat{T}` | `\boldsymbol{#1}` | `\mat{T} \in \R^{B \times T \times d}` |
| Transpose: superscript ⊤ | `\T` | `^{\top}` | `\mat{A}\T` |
| Inverse, pseudoinverse | `\inv`, `\pinv` | `^{-1}`, `^{+}` | `\mat{A}\inv`, `\mat{A}\pinv` |
| Number sets: blackboard bold | `\R`, `\N`, `\Z`, `\Q`, `\C` | `\mathbb{R}`, `\mathbb{N}`, `\mathbb{Z}`, `\mathbb{Q}`, `\mathbb{C}` | `\R^n` |
| Norm | `\norm{x}` | `\left\lVert #1 \right\rVert` | `\norm{\vb{x}}_2` |
| Absolute value | `\abs{x}` | `\left\lvert #1 \right\rvert` | `\abs{x}` |
| Inner product | `\inner{x}{y}` | `\left\langle #1, #2 \right\rangle` | `\inner{\vb{x}}{\vb{y}}` |
| Trace, rank, diagonal | `\tr`, `\rank`, `\diag` | `\operatorname{tr}`, `\operatorname{rank}`, `\operatorname{diag}` | `\tr(\mat{A})` |
| Span, null space, column space, row space | `\spn`, `\nullsp`, `\col`, `\row` | `\operatorname{span}`, `\operatorname{null}`, `\operatorname{col}`, `\operatorname{row}` | `\spn\{\vb{v}_1, \vb{v}_2\}` |
| Projection | `\proj` | `\operatorname{proj}` | `\proj_{\vb{u}} \vb{v}` |
| Vectorization (stacking columns) | `\vecop` | `\operatorname{vec}` | `\vecop(\mat{X})` |
| Sign | `\sgn` | `\operatorname{sgn}` | `\sgn(x)` |
| Differential: upright d | `\dd` | `\mathop{}\!\mathrm{d}` | `\int f(x) \dd x` |
| Partial derivative | `\pd{f}{x}` | `\frac{\partial #1}{\partial #2}` | `\pd{f}{x}` |
| Gradient, Hessian | `\grad`, `\hess` | `\nabla`, `\nabla^2` | `\grad f`, `\hess f` |
| Argmin, argmax | `\argmin`, `\argmax` | `\operatorname*{arg\,min}`, `\operatorname*{arg\,max}` | `\argmin_{\vb{w}} \Loss(\vb{w})` |
| Effective domain | `\dom` | `\operatorname{dom}` | `\dom f` |
| Probability: blackboard bold P | `\Pr` | `\mathbb{P}` | `\Pr(A \given B)` |
| Expectation, variance, covariance, correlation | `\E`, `\Var`, `\Cov`, `\Corr` | `\mathbb{E}`, `\operatorname{Var}`, `\operatorname{Cov}`, `\operatorname{Corr}` | `\E[X]` |
| Distributions | `\Normal`, `\Bern`, `\Bin`, `\Unif`, `\Pois` | `\mathcal{N}`, `\operatorname{Bern}`, `\operatorname{Bin}`, `\operatorname{Unif}`, `\operatorname{Pois}` | `X \sim \Normal(\mu, \sigma^2)` |
| Independence | `\indep` | `\perp\!\!\!\perp` | `X \indep Y` |
| IID samples | `\iid` | `\overset{\text{iid}}{\sim}` | `X_i \iid P` |
| Conditioning | `\given` | `\mid` | `p(x \given \theta)` |
| Indicator | `\ind` | `\mathbb{1}` | `\ind[x > 0]` |
| Entropy, KL divergence | `\Ent`, `\KL` | `\operatorname{H}`, `\operatorname{KL}` | `\Ent(X)`, `\KL(p \,\Vert\, q)` |
| Loss, data, hypothesis class: calligraphic | `\Loss`, `\Data`, `\Hyp` | `\mathcal{L}`, `\mathcal{D}`, `\mathcal{H}` | `\Loss(\theta; \Data)` |
| Order of growth | `\bigO` | `\mathcal{O}` | `\bigO(n \log n)` |
| Activation functions | `\softmax`, `\relu`, `\sigmoid` | `\operatorname{softmax}`, `\operatorname{ReLU}`, `\sigma` | `\softmax(\vb{z})` |
| Epsilon: variant form | `\eps` | `\varepsilon` | `\eps > 0` |

`\Pr` replaces the KaTeX built-in operator of the same name, which would print "Pr". Inside a Markdown table, write the double bar of the KL divergence as `\Vert` rather than `\|`, which can be read as an escaped column separator.

## Linear algebra: bases, coordinates and linear maps

| Object | Notation | Note |
|---|---|---|
| Dot product in $\mathbb{R}^n$ | $\boldsymbol{x}^{\top}\boldsymbol{y}$ or $\left\langle \boldsymbol{x}, \boldsymbol{y} \right\rangle$ | $\langle \cdot, \cdot \rangle$ for general inner products |
| Coordinates of $\boldsymbol{v}$ in the basis $\mathcal{B}$ | $[\boldsymbol{v}]_{\mathcal{B}}$ | column vector |
| Matrix of $T: V \to W$ from the basis $\mathcal{B}$ to $\mathcal{C}$ | $[T]_{\mathcal{C} \leftarrow \mathcal{B}}$ | so that $[T\boldsymbol{v}]_{\mathcal{C}} = [T]_{\mathcal{C} \leftarrow \mathcal{B}} [\boldsymbol{v}]_{\mathcal{B}}$ |
| Linear maps from $V$ to $W$ | $\mathcal{L}(V, W)$ | |
| Identity | $\operatorname{id}_V$, $\boldsymbol{I}_n$ | |
| Polynomials of degree at most $n$ | $\mathcal{P}_n$ | dimension $n + 1$ |
| Row $i$ of $\boldsymbol{A}$ as a column vector | $\tilde{\boldsymbol{a}}_i$ | $\boldsymbol{A} = [\tilde{\boldsymbol{a}}_1 \cdots \tilde{\boldsymbol{a}}_m]^{\top}$ |
| Column $j$ of $\boldsymbol{A}$ | $\boldsymbol{a}_j$ | |
| Rigid motions | $SE(2)$, $SE(3)$ | rotation plus translation |
| Dimensions of a layer | $d_{\text{in}}$, $d_{\text{out}}$ | $\boldsymbol{W} \in \mathbb{R}^{d_{\text{out}} \times d_{\text{in}}}$ |

## Machine learning conventions (shared by every subject)

- Data: $n$ examples and $d$ features. The design matrix $\boldsymbol{X} \in \mathbb{R}^{n \times d}$ has one example per row; $\boldsymbol{x}_i \in \mathbb{R}^d$ is row $i$ as a column vector.
- Labels: $\boldsymbol{y} \in \mathbb{R}^n$ (regression) or $y_i \in \lbrace 1, \dots, K \rbrace$ (classification with $K$ classes).
- Parameters: $\theta$ in general; $\boldsymbol{w}, b$ in linear models; $\boldsymbol{W}^{(\ell)}, \boldsymbol{b}^{(\ell)}$ in layer $\ell$ of a network.
- Empirical risk (average loss on the data): $\hat{R}(\theta) = \frac{1}{n}\sum_i \ell(f_\theta(\boldsymbol{x}_i), y_i)$; risk: $R(\theta) = \mathbb{E}[\ell(f_\theta(X), Y)]$.
- Learning rate: $\eta$. Iterations: a superscript in parentheses or a subscript $t$, as in $\theta_{t+1} = \theta_t - \eta \nabla \hat{R}(\theta_t)$.
- Sequences and transformers: length $T$, model dimension $d_{\text{model}}$, heads $h$, $d_k = d_{\text{model}} / h$, batch $B$. Tensor shapes are written as $B \times T \times d$.
- Probability: uppercase for random variables ($X$), lowercase for their values ($x$); $p$ for densities and probability mass functions.
- Reinforcement learning: states $s$, actions $a$, reward $r$, discount $\gamma$, policy $\pi(a \mid s)$, values $V^\pi$ and $Q^\pi$.

## Numbers

- Decimal point, as in code, in both the Spanish and the English editions: `0.5`, not `0,5`. What the reader sees in the text then matches what Python prints.
- Mathematical indices start at 1 and code indices at 0. When both appear together, the text says so explicitly.
- Widgets show the typographic minus sign (−) in numeric readouts (`num` and `fmt` in the widget kit do it).

## Meaningful colors in figures

The same object keeps the same color in every figure. In widget code, use the `ROLE` constants from `@/widgets/kit` (defined in `src/widgets/kit/theme.ts`).

| Role | Token | `ROLE` | Use |
|---|---|---|---|
| $\boldsymbol{e}_1$ and everything derived from it | `--viz-2` (orange) | `ROLE.e1` | first column of a matrix, transformed $x$ axis |
| $\boldsymbol{e}_2$ | `--viz-3` (aqua) | `ROLE.e2` | second column |
| $\boldsymbol{e}_3$ | `--viz-7` (violet) | `ROLE.e3` | third column |
| main vector $\boldsymbol{u}$, data | `--viz-1` (blue) | `ROLE.u`, `ROLE.data` | |
| secondary vector $\boldsymbol{v}$, model | `--viz-8` (red) for the vector, `--viz-2` (orange) for the model | `ROLE.v`, `ROLE.model` | |
| result | `--viz-5` (magenta) | `ROLE.w` | also a third vector |
| reference truth | `--ink-2` | `ROLE.truth` | theoretical curves, exact solutions |
