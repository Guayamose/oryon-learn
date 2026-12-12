# Content guide: how to write an Oryon Learn lesson

This guide explains how a lesson is built: where its files go, how it is structured, the MDX components you can use, the rules for math, Python cells and exercises, and the checks a lesson must pass. It is written for anyone who writes or fixes a lesson, human or AI agent.

Related guides:

- [CURRICULUM_GUIDE.md](CURRICULUM_GUIDE.md): who the reader is, the quality bar, and the format of the topic designs in `src/content/modules/`.
- [NOTATION.md](NOTATION.md): notation and LaTeX macros.
- [WIDGET_KIT.md](WIDGET_KIT.md): the widget kit (`@/widgets/kit`) and the rules for interactives.
- [DESIGN_SYSTEM.md](DESIGN_SYSTEM.md): tokens, color in visualizations, typography.
- [AGENTS.md](../AGENTS.md): working rules for AI agents that contribute to the repository.
- [CONTRIBUTING.md](../CONTRIBUTING.md): what contributions are accepted, setup and pull requests.

Every component is also shown live at `/guia/componentes/` (source: `src/content/guide/componentes.mdx`) and the widget kit at `/guia/kit/`. The English versions are under `/en/guia/`.

## 1. Spanish first, then English

Lessons are written in Spanish. The Spanish MDX in `src/content/lessons/` is the source of every lesson; the English edition in `src/content/lessons-en/` is a translation of it. Write and check the Spanish lesson first, following the Spanish style rules in [section 5](#5-writing-style), and translate it afterwards (see [section 11](#11-the-english-edition)). The examples in this guide are in Spanish for that reason.

## 2. Start from the reference lessons

Two lessons provide examples of structure, interactives and exercises:

- `src/content/lessons/m02/l03-transformaciones-lineales.mdx` (linear transformations), with its widgets in `src/widgets/m02/l03/`, in particular `GridTransformer.tsx` and `DerivativeMatrix.tsx`.
- `src/content/lessons/m02/l10-autovalores-autovectores.mdx` (eigenvalues and eigenvectors), with its widgets in `src/widgets/m02/l10/`, in particular `EigenHunt.tsx`.

Before you write, read one of the two lessons in full and two of its widgets for technical patterns. Assess every lesson against the editorial standard and checks in this guide: an example lesson does not override them.

## 3. Where things go

| What | Path |
|---|---|
| Design of the lesson (objectives, concepts, outline, interactives, labs, exercises, pitfalls, sources) | `src/content/modules/<mNN>-<slug>.json`, the entry with the lesson's `id`. Do not change it while writing, except to fix an obvious error. |
| Lesson text (Spanish, the source) | `src/content/lessons/<mNN>/l<NN>-<slug>.mdx` |
| English edition | `src/content/lessons-en/<mNN>/`, with the same file name |
| Interactives of the lesson | `src/widgets/<mNN>/l<NN>/<PascalCaseName>.tsx`, one file per interactive and one folder per lesson |
| Shared helpers of those widgets | `src/widgets/<mNN>/l<NN>/lib.ts` |
| Data files or scripts the lesson loads or links | `public/data/<mNN>/l<NN>/` (they ship with the site, so keep them small) |

`<NN>` is the lesson's `order` with two digits, and `<slug>` its `slug` from the design. On the site the lesson lives at `/<mNN>-<topic-slug>/<NN>-<lesson-slug>/`, and its English version at `/en/` followed by the same path. Capstone projects use `pNN` in place of `mNN`.

### Frontmatter

Every lesson starts with:

```mdx
---
lesson: m02-l09
status: revision
---
```

`status` is one of:

- `borrador`: draft, incomplete. The page shows a "borrador" badge.
- `revision`: complete, waiting for review. New or rewritten lessons are submitted with this status.
- `completa`: reviewed and approved. Only `completa` lessons count as available in the curriculum.

The page builds the header and the footer from the design: title, English title, level, estimated time, summary, objectives and prerequisites (from `requires`) at the top; the list of concepts, the connections and the sources at the bottom. Do not repeat any of that in the MDX. After the frontmatter come the widget imports, and then the first `##` heading.

### The design is the minimum

The lesson's entry in the topic JSON is the minimum the MDX must cover: every objective, every outline step, every interactive, every code lab, every exercise and every pitfall gets its section or its component. Go through it point by point before you finish. You can always add more interactives and exercises than the design asks for if they teach something; you can merge or improve the ideas of the design if the result teaches more, but never drop one for convenience.

## 4. The arc of a lesson

The usual structure, as `##` sections (adapt it to the topic, do not copy it mechanically):

1. **Motivation**: the concrete problem and why it matters for building something real.
2. **Accessible explanation** of the idea, its purpose and a worked case, preparing any concepts and steps needed to follow it.
3. **Definitions and formal results**: `<Definition>`, `<Theorem>`.
4. **Proofs or derivations**: `<Proof>`, `<Derivation>`.
5. **Figures and interactives** placed where their purpose, controls, outputs and the relevant behavior have been explained.
6. **Implementation from scratch** in Python cells.
7. **The professional version** with libraries, and how it maps to the from-scratch code.
8. **Common mistakes**, usually as a series of `<Warning>` blocks.
9. **Exercises**.
10. **Summary**: the three to six ideas that must stay, with `<KeyIdea>` for the main one.

Length follows the design, not a word count. As a rough guide, 3,000 to 6,000 words of prose, plus interactives, code and exercises. The checker warns below roughly 2,500 words; treat that warning as "check that every point of the design is covered with the necessary depth", never as "add text". Every paragraph must teach something: specialist depth, no filler, no vagueness.

### Editorial standard

Write for adults with varied preparation, in simple, precise language without condescension. A reader with little mathematical background must be able to follow the main thread using the stated prerequisites and the support in the lesson: what the idea means, why it is useful, how it works and how to interpret a worked case. An expert must also find complete and precise definitions, assumptions, derivations, proofs, limitations and technical depth in the same lesson. Clearly identify deeper material, connect it to the accessible account with the same concepts, examples and symbols, and keep the explanations essential to the main thread visible. Understanding an idea, interpreting a result and mastering its proof are different depths of learning. Adapt the order and extent to the topic, without imposing a mechanical template.

- Read the lesson design and prerequisites. Assume only declared prior knowledge appropriate to the itinerary; briefly recall dependencies and link to their precise earlier explanation. Introduce any new knowledge before using it. Place later topics as clearly marked extensions. Preserve the design's objectives, concepts, results, practices and exercises; correct errors with evidence and traceability.
- Connect each section and transition to what precedes it. Keep a worked example's objects, values, units and symbols consistent, explain changes and distinguish alternatives from simultaneous values. Explain what is being done, why each decisive step follows and what the result means; do not rely on phrases such as "it is obvious" to bridge a gap.
- Introduce terms, abbreviations, symbols and operations before their use, including their role and, where needed, purpose, mechanism, conditions and a checkable example. Titles and instructions must not demand unexplained vocabulary. Explain which rule or substitution justifies each substantive step, and apply a procedure in a worked example before asking for independent use. Retain complete proofs and identify and explain the earlier results they use.
- Make formulas readable: explain symbols at first use and when context changes, distinguish data, unknowns, parameters, indices and operations, and specify relevant domains, dimensions and units. Interpret expressions in ordinary language and show substitutions and transformations when needed. Separate long formulas and steps; labels can connect their parts to the explanation or figure without relying on color alone.
- Introduce each figure's purpose, elements, axes, scales, units and legend as relevant. Explain what it shows, why and how it relates to the calculation or process, with a meaningful textual alternative. Before an interactive, explain its goal, what each control changes, what stays fixed and how to read the output. Explain the states and results needed to understand the behavior; reserve independent discovery for exercises. Choose an informative initial state and check representative and boundary states, reset, keyboard access and non-color cues.
- Before code, explain its purpose, inputs and dependencies and the decisions and operations being taught. Afterwards, interpret its output and relation to the lesson, including environment-dependent variation. Distinguish measured results, predictions and explicitly chosen examples. Retain complete labs; do not claim a run or measurement was verified when it was not.
- Exercises can require transfer, combinations of ideas or a new deduction, using the tools already taught and the declared prerequisites. State given data, conditions and the task clearly; introduce necessary new context. Check answers, distractors, hints, solutions and feedback. Worked examples prepare the method without routinely revealing exercise answers.
- Organize one main idea per paragraph. Use steps for sequences, tables for comparisons and distinct blocks for examples, definitions, results and common errors when helpful. Separate explanation, formula, calculation and interpretation when a dense block would obscure them. Avoid childish examples, including shopping or food analogies, and unnecessary jargon; explain technical terms that provide precision.

## 5. Writing style

These rules apply to the Spanish source.

- Clear, precise Spanish with all its accents. Address the reader as "tú"; never call them "el usuario".
- Give the English technical term in parentheses the first time it appears: "descenso por gradiente (gradient descent)".
- **Em dash.** Do not use the em dash (U+2014) to break up sentences, the habit that gives away machine-written text: use a comma, a colon, parentheses or a period. Hyphens and en dashes in number ranges and compound names are fine.
- Short sentences. Paragraphs of two to five sentences. One idea per paragraph.
- Rigor: exact definitions, explicit hypotheses for every theorem, real proofs. Never "es fácil ver que" without showing it.
- Connect intuition and formalism, retaining the complete formal development.
- Use concrete examples when they help prepare a generalization.
- Connect with what the reader wants to build (a GPT, AlphaZero, quantitative work, robots, research) when it is natural, not by force.

### Never invent data or results

- Do not invent numbers, stories, quotes or references. Historical and empirical claims must be correct; if you are not sure, do not make them.
- Every number in the text, the exercises and the widgets comes from the output of a cell in the lesson, from an explicit and checkable model that the text describes, or from a cited source. Never from values chosen so that a figure looks right.
- A claim about a paper carries its figures (exponents, tables, budgets, results), checked in the paper itself, not from memory. If you explain why two results differ, cite what the work that studies it says.
- If an experiment does not produce the expected result, fix the experiment (separate training and evaluation data, a real trade-off, an adequate range, more runs) or explain with data why it cannot. A synthetic control can accompany a real result, never replace it.
- What the reader should obtain with a full training run that you have not executed is given with the figures of the reference paper or implementation, cited, never as if you had measured it.

### Security topics

Security lessons take a defensive approach: explain the mechanism conceptually, how it is detected and how it is mitigated. No working payloads or exploit code; any demonstration must be harmless (for example, a `print`).

## 6. Math

- `$...$` inline and `$$...$$` for display math, with the `$$` delimiters on their own lines.
- Always use the macros of [NOTATION.md](NOTATION.md): `\vb{x}`, `\mat{A}`, `\T`, `\R`, `\norm{}`, `\E`, `\Pr`, `\grad`, `\argmin`, `\tr`... They are defined in `src/lib/math/macros.mjs` and work in MDX and in widgets.
- Aligned equations: `\begin{aligned} ... \end{aligned}` inside `$$`.

### Critical rule: edit LaTeX only with file editing tools

Never write or modify MDX or widgets that contain LaTeX with `sed`, shell heredocs or `echo`: the shell can turn `\\` into `\` and break formulas without warning. Always use an editor or your file editing tools.

### Critical rule: backslashes inside `{...}`

Inside JavaScript expressions in MDX attributes (`options={[...]}`, `steps={[...]}`), ordinary strings lose their backslashes when the page is compiled. **Every string with a backslash inside `{...}` is written with `String.raw`**:

```mdx
<Quiz id="q1" question="¿Cuál es $\det \mat{A}$?" options={[String.raw`$\lambda_1 \lambda_2$`, String.raw`$\tr \mat{A}$`]} answer={0} />
```

- Attributes with plain quotes (`question="... $\mat{A}$ ..."`) **do** keep their backslashes: use them for simple text.
- Inside `{...}`, use `String.raw` whenever there is a `\`. The checker rejects strings and template literals with `\` inside expressions unless they are tagged with `String.raw`.
- Do not use `${...}` inside template literals in content attributes; the checker rejects it.
- In widgets (ordinary TSX), the usual JavaScript rules apply: `'\\mat{A}'` or `String.raw`.

## 7. MDX components

These components are available in every lesson without an import (they are registered in `src/components/mdx/components.ts`). Any other capitalized component must be imported, or the checker reports it as unknown.

### Text blocks

```mdx
<Definition title="Espacio vectorial">...</Definition>
<Theorem title="Teorema espectral">...</Theorem>
<Theorem label="Lema" title="...">...</Theorem>
<Proof>...</Proof>
<Proof collapsed>...</Proof>
<Intuition>...</Intuition>
<Warning>...</Warning>
<Example title="...">...</Example>
<Connection>...</Connection>
<Note>...</Note>
<KeyIdea>La frase que hay que llevarse.</KeyIdea>
<MarginNote label="Historia">Nota breve al margen.</MarginNote>
```

- `Definition`, `Theorem`, `Proof`, `Intuition`, `Warning`, `Example`, `Connection` and `Note` accept `title`, `label` and `id`. `label` replaces the default heading ("Teorema", "Definición"...), for example `label="Lema"`, `"Proposición"` or `"Corolario"`. The default label follows the page language.
- `Definition` and `Theorem` are numbered automatically, with a single counter shared by both.
- `Proof collapsed` starts folded.
- `Warning` is for common mistakes and traps.
- `Connection` links to another topic.
- `MarginNote` floats in the margin on wide screens and goes inline on narrow ones. Keep it to three or four sentences.

### Concepts and references

- `<Concept id="m02.svd">valores singulares</Concept>`: **mandatory**. Mark each concept of the lesson (the `concepts` of its design) exactly once, where it is defined. It creates the anchor that search, the concept graph and other lessons link to.
- `<Ref to="m03.chain-rule">regla de la cadena</Ref>`: link to a concept, or to a lesson with `to="m03-l05"`. Use it every time you mention a prerequisite taught in another lesson, even if that lesson is not written yet: the design of every topic exists. Without children (`<Ref to="m02-l09" />`), it shows the concept name or the lesson title. A nonexistent id is marked as broken on the page and the checker reports it.

To find concept ids, search the topic JSONs or run `node scripts/curriculum/validate.mjs --index`, which writes the full list to `scripts/curriculum/out/concept-index.txt`.

### Figures and interactives

```mdx
import SvdCircle from '@/widgets/m02/l15/SvdCircle';

<Figure title="La SVD como rotación, estiramiento y rotación" interactive caption="Arrastra... Observa que...">
  <SvdCircle client:visible />
</Figure>
```

- Imports go right after the frontmatter.
- Every imported widget needs a hydration directive (`client:visible`), or the checker fails. A widget outside a `<Figure>` triggers a warning.
- `Figure` props: `title`, `caption`, `interactive`, `size` and `id`. `size` is `wide` (default: text plus margin), `text` or `full`. Figures are numbered automatically.
- `title` and `caption` accept `$...$` and minimal Markdown. The caption identifies what to do and observe, supported by the preceding explanation and a textual account of the relevant result.
- Every interactive of the design is implemented (see [section 3](#the-design-is-the-minimum)).

### Executable Python cells

````mdx
```python run title="SVD desde cero"
import numpy as np
...
```
````

The meta after `python` controls the cell:

| Meta | Effect |
|---|---|
| `run` | Executable cell. Runs in the browser with Pyodide. |
| `run runtime=local` | Needs the local lab (PyTorch with CUDA, gymnasium, MuJoCo, transformers...). Use it only when it is really needed. |
| `title="..."` | Title shown above the cell. |
| `id=...` | HTML id of the cell, so it can be linked with `#id`. |
| `hidden` | Setup code that runs but is not shown. |
| `autorun` | Runs on its own when the cell scrolls into view. Only for fast Pyodide cells that produce a key figure. |
| `readonly` | The reader cannot edit the code. |
| `norun-test` | Excluded from the automatic checks (for example, long training runs). Justify it in the text. |

A ```` ```python ```` block without `run` is static code, for fragments that are not executed.

How cells behave:

- The cells of a lesson share one session per runtime, like a notebook. Running a cell first runs the earlier cells of the same runtime that have not run yet. Pyodide cells and `runtime=local` cells live in separate sessions and do not see each other's variables.
- Each cell must work when all cells run in order from a fresh session.
- Seed all randomness: `rng = np.random.default_rng(0)`.
- Pyodide loads packages automatically from the cell's imports: anything in the Pyodide distribution (numpy, scipy, pandas, scikit-learn, matplotlib, sympy, networkx, statsmodels...) plus the extra wheels that `npm run setup:pyodide` installs (listed in `scripts/setup-pyodide-extras.mjs`). There is no network access: no downloads from a cell.
- **Pyodide is slow and limited**: no BLAS, a single thread and a coarse clock. Each cell must take less than about 5 seconds there, and every performance claim in the text must hold in the runtime of the cell that demonstrates it. Top-level imports are done ahead of time (in the browser when the cell approaches the screen, in the checker before timing), so importing sympy or matplotlib does not count toward those 5 seconds; you do not need to split imports into separate cells.
- `plt.show()` displays figures with the platform's matplotlib style, in light and dark. The last expression of a cell is displayed as in Jupyter, and `display()` works too.
- Cells live in a real `__main__` module, as in Jupyter: `pickle` of classes defined in a cell works, and so does `inspect.getsource` of functions and methods (not of a whole class: Python looks classes up in the module's file).
- Local cells on Windows: always pass `encoding="utf-8"` when Python writes a text file (without it, `Path.write_text` breaks on accented characters), and give a Python subprocess `PYTHONUTF8=1` in its environment so it can print accents.

### Local labs

The lesson ships the complete lab, at full size, so the reader can run it while studying. Local labs are meant for a single consumer GPU; size them for that and say in the text what they need. When you verify a lab, you can run a short version to check the flow or the full one when it is needed, and the text states the scope of each result: never present a training run or benchmark that was not executed as verified. If a lesson needs the result of another one (a checkpoint, a trained model), its lab loads it from the earlier step.

A lesson never depends on your local working files (checker output, local runs): what the reader needs is generated by its cells, lives in its widget folder or in `public/data/`, or the text says exactly where to get it.

## 8. Exercises

`Quiz`, `NumericExercise`, `CodeExercise` and `ProofExercise` need an `id` that is unique within the lesson (kebab-case). All four accept an optional `title`, `difficulty={1|2|3}` and `hints`, and are numbered automatically. The id keys the reader's saved progress, so do not rename it in a published lesson.

Exercises must make the reader reason using tools already explained: plausible distractors, answers that are not given away in the statement, and feedback that explains each error.

### Quiz

```mdx
<Quiz id="rango-1" question="..." options={["...", "..."]} answer={1}
  explanation="Por qué la correcta lo es." optionNotes={["Por qué A no.", "Por qué B sí."]} hints={["Pista"]} />
```

- `answer` is a 0-based index, or an array of indices if several options are correct.
- `optionNotes` (one per option, same order as `options`) is what teaches: always write it. `explanation` appears when the reader gets it right (and after two failed attempts).
- **Options are shown in a shuffled order**, reproducible for each quiz. Write each note about its own option and never refer to others by position or letter ("la primera opción", "opción B"): if a text does, the original order is kept and the shuffle is lost. Options such as "Ninguna de las anteriores" or "Todas las anteriores" stay at the end.

### NumericExercise

```mdx
<NumericExercise id="norma-1" question="Calcula ..." answer={5} rtol={1e-3}
  hints={["..."]} solution="Desarrollo completo con $...$." commonMistakes={{ "7": "Has sumado en vez de ..." }} />
```

- `rtol` defaults to `1e-3` and `atol` to `1e-9`. `unit` is optional text after the input box and can contain `$...$`.
- The reader can type expressions such as `3/4`, `sqrt(2)` or `2pi`.
- `commonMistakes` maps typical wrong values to a specific message.
- Compute the answer with Python before you write it.

### CodeExercise

```mdx
<CodeExercise id="svd-rank-k" prompt="Implementa `rank_k(A, k)` que ..." starter={`def rank_k(A, k):
    # tu código
    ...`} tests={`import numpy as np
def test_forma():
    "Devuelve una matriz de la misma forma"
    ...
`} solution={`def rank_k(A, k):
    ...`} hints={["..."]} />
```

- `prompt`, `starter`, `tests` and `solution` are required by the checker.
- `tests` defines `test_*` functions with `assert`. The docstring is the visible name of the test (in Spanish in the Spanish lesson). Write useful assert messages: `assert x == y, f"esperaba {y}, obtuve {x}"`.
- The solution **must pass** every test and the starter code **must not** pass them all. The checker verifies both.
- The exercise runs in the lesson's session: the earlier cells of its runtime run first, so the tests can use what they define.
- `runtime="local"` if it needs PyTorch.
- Inside the `` `...` `` templates, do not use `${` or backticks. If the Python code contains a backslash (for example `"\n"` in a print), write the template with `String.raw` in front: `` tests={String.raw`...`} ``.

### ProofExercise

```mdx
<ProofExercise id="sv-eig" statement="..." setup="Sea ..." steps={[
  { prompt: "¿Qué hacemos primero?", options: [String.raw`...`, String.raw`...`], answer: 0, optionNotes: ["...", "..."] },
  ...
]} conclusion="Por tanto ..." />
```

A guided proof. In each step, one correct option and two or three plausible distractors (real mistakes people make), with a note for every option. `written` (optional, per step) is how the step appears in the proof once solved; by default it is the correct option. Step options are shuffled like quiz options, so the same rule about positions applies.

### Derivation

```mdx
<Derivation steps={[
  { tex: String.raw`\norm{\vb{x}}^2 = \vb{x}\T\vb{x}`, note: "Definición." },
  { tex: String.raw`= \sum_i x_i^2`, note: "Producto componente a componente." }
]} />
```

A derivation revealed step by step. Explain the required rules and decisive steps in the exposition before asking the reader to predict a step. `start` sets how many steps are visible at first (default 1). It does not need an `id`.

## 9. Interactives

Read [WIDGET_KIT.md](WIDGET_KIT.md) and the examples in `src/widgets/demo/` and in the reference lessons. The bar:

- **An interactive is a visualization the reader manipulates**, with a concrete teaching purpose; a static table alone is not an interactive.
- Each interactive illustrates a concrete question ("¿por qué el determinante es un área?"). Explain the relevant behavior and how to read it, with guided exploration after preparation.
- The initial state already teaches something. Everything that can be manipulated has live readouts of the quantities that matter.
- It makes the invisible visible: invariants, conserved quantities, the error, the comparison with the theory.
- Its data come from the lesson's lab (run it and keep its output), from an explicit model that the text describes, or from a cited source. Never from numbers chosen so that the figure looks good.
- Publication-quality visuals: careful proportions, no overlaps, readable labels, colors with meaning and consistent with the text.

Technical checklist (details in [WIDGET_KIT.md](WIDGET_KIT.md) and [DESIGN_SYSTEM.md](DESIGN_SYSTEM.md)):

- Build on the kit: `Widget` (frame with `controls`, `readouts`, `hint`, `onReset`), `Plot` with `Arrow`, `DraggableVector`, `Draggable`, `FunctionGraph`, `Curve`, `Polygon`, `TransformedGrid`, `Contours`, `Label`; `Slider`, `Toggle`, `Segmented`, `Readout`, `LiveTex`, `Legend`, `MatrixInput`; `useStepper` with `Player`; `LineChart`, `Histogram`, `ScatterPlot`; 3D in `@/widgets/kit/Scene3D`.
- Colors only through tokens: `var(--viz-1)` to `var(--viz-8)` and `ROLE` (first basis vector orange `--viz-2`, second aquamarine `--viz-3`, main vector blue `--viz-1`). In canvas or 3D, use `useThemeTokens()`.
- A short `hint` and a reset button.
- Randomness only with `rng(seed)` from the kit, never `Math.random()`.
- Reuse `useWidth`, `useNarrow`, `r2` and the formatters (`num`, `pct`, `fmtTime`, `fmtBytes`, `fmtCount`) instead of copying them.
- Custom grids use `minmax(0, 1fr)` columns and `min-width: 0`, or they will not shrink on a phone. SVG coordinates computed by hand are rounded to hundredths (`r2`) to avoid hydration warnings.
- Every widget accepts an optional `locale` prop (`'es' | 'en'`) and keeps its English strings in the component or in a `translations.ts` in the lesson's widget folder.
- It must look right in light mode, in dark mode and at 390 px wide.

## 10. Sources

The lesson's sources come from its design and are listed at the end of the page. In the text, when you cite a specific result or paper, link it with its verified URL: `[Vaswani et al., 2017](https://arxiv.org/abs/1706.03762)`. Never invent a reference or a URL.

## 11. The English edition

The English lesson in `src/content/lessons-en/<mNN>/` has the same file name, components, formulas, code and numbers as the Spanish one; only the prose changes. Each widget receives `locale="en"`. Its frontmatter can also carry the English `summary` and `objectives` of the lesson, which replace the Spanish ones from the design. The English page is published only when both versions are `completa`.

A change to a Spanish lesson needs the same change in its English version. `npm run validate:translations` compares every pair, and `node scripts/i18n/validate-lessons.mjs <id>` checks one.

Each edition must convey the same accessible thread, formal depth, reasoning, examples, conditions and conclusions, naturally expressed in its language. Review the whole lesson and its visible and interactive text: metadata, headings, prerequisites, figures and alternatives, controls and states, exercises and feedback, navigation and platform messages. Check language switching, links and progress. Preserve identifiers, anchors, functional attributes, formulas, code, tests, parameters, seeds and verified results under the repository's parity contract; verify justified corrections in each affected edition. Validators check structure, not editorial equivalence. Current tooling covers Spanish and English; any additional language needs equivalent support and checks.

To translate a new lesson whose Spanish version is already `completa`:

1. `node scripts/i18n/draft-lesson.mjs prepare <id>` creates a workspace in `.reports/i18n/drafts/<id>/`. Its `source.mdx` replaces code, math, inline code and imports with markers `ORYON_KEEP_NNNN_END`, and `metadata.json` holds the title, summary and objectives from the design.
2. Translate `source.mdx` into `english.mdx` in the same folder, keeping every marker exactly once and in its original order.
3. `node scripts/i18n/draft-lesson.mjs check <id>` restores the markers and validates the MDX without writing anything.
4. `node scripts/i18n/draft-lesson.mjs restore <id>` writes the lesson to `src/content/lessons-en/<mNN>/` with the Spanish file name. It never overwrites an existing file.
5. Add `locale="en"` to each widget, make sure every widget renders its English strings, and run `node scripts/i18n/validate-lessons.mjs <id>`.

## 12. Mandatory checks before a lesson is finished

A lesson is reviewed only when there is evidence of all four checks: (1) coverage and rigor against the design, including correctness of claims and calculations; (2) comprehension of the accessible thread for a reader with little background and completeness and precision of the expert development, including their connections; (3) editorial and technical parity across all editions and interactive states; and (4) functioning and actual visual inspection of pages, formulas, links, figures, controls and exercises in light and dark themes and on mobile in the affected languages. Missing essential reasoning, lost content, conceptual errors, incomplete translations, broken controls or answers, and unsupported claims of verification prevent closure. A successful command alone does not establish didactic quality.

Apply the following technical checks as appropriate to the change, review warnings, and run the relevant curriculum, type, build and test checks. Identify reduced runs as such and record only what was actually checked.

```sh
node scripts/qa/check-lesson.mjs <id>                              # add --local if there are runtime=local cells
node scripts/qa/check-lesson.mjs <id> --no-shots --show-output     # prints what each cell computes
node scripts/qa/shot.mjs <url> --selector "figure.interactive >> nth=K" [--theme dark] [--width 390 --height 844]
```

The lesson must reach **0 errors**. Requirements: run `npm run setup:pyodide` once (the checker runs Pyodide cells on the local copy of Pyodide), and keep the dev server running (`npm run dev`, port 4321) for the rendering check and the screenshots. `--local` runs the `runtime=local` cells and exercises with the Python of `.venv` (`--python <path>` uses another interpreter, `--wsl <distribution>` runs them in WSL). `--no-shots` skips the screenshots and `--no-python` skips running code.

What the checker does:

1. **Validates the MDX.** Frontmatter (`lesson` and `status`), file name, no em dashes outside code blocks, `<Concept>` exactly once for every concept of the design, `<Ref>` ids that exist, `String.raw` inside `{...}`, unique exercise ids and complete exercise props, imports that exist, `client:` directives, and no unknown components.
2. **Runs every cell in order in its own runtime.** Browser cells run in **real Pyodide** (no BLAS, one thread, coarse clock: something that runs fast on your laptop can behave differently there) and warn if they take more than 5 seconds; `runtime=local` cells run in the lab's Python with `--local`. `norun-test` cells are skipped.
3. **Runs the code exercises.** The solution passes its tests and the starter code does not.
4. **Checks the rendered page.** The HTML is complete (a widget that throws during server rendering cuts the page silently) and has as many `<figure>` elements as the MDX has `<Figure>`.
5. **Takes screenshots** in light and dark at 1440 px and in dark at 390 px, and reports console errors, page errors, KaTeX errors, broken references and horizontal overflow.

It also warns when the lesson has fewer interactive figures or exercises than the design, or very little text. Review every warning: a missing interactive or exercise means completing it; short text means checking coverage of the design, not padding.

The report, including the output of each cell, is saved in `.reports/check/<id>.json`, and the screenshots in `.reports/shots/`. Use the cell output to match every number in the text with what the cells compute. **Open the screenshots and look at them.** Check each figure up close in light mode, dark mode and at 390 px with `shot.mjs` (`K` counts the interactive figures from 0); 3D interactives need a figure screenshot with `--selector`. Try the controls too: the state after moving a slider or switching mode must also be correct.

Finally, verify with Python the answers of the numeric exercises and every number the text states, computing them again rather than trusting what is written.

If a screenshot fails with "Execution context was destroyed" or `ERR_ABORTED`, the dev server reloaded because another file changed: run it again.
