# Contributing to Oryon Learn

Thank you for your interest in Oryon Learn. It is a personal project by Rafael Pradillo, made in collaboration with Oryon: an open curriculum of 969 lessons in Spanish and English, from mathematics to building your own GPT, AlphaZero or backtesting engine. Contributions of every size are welcome, in English or in Spanish.

Please follow the [Code of Conduct](CODE_OF_CONDUCT.md) in every interaction.

## Ways to contribute

- **Errata (the most valuable).** A wrong sign in a derivation, a number that does not match its source, a code cell that fails, a misleading figure, an exercise whose answer or feedback is wrong, a bad translation. Use the [errata form](https://github.com/Guayamose/oryon-learn/issues/new?template=errata.yml): one mistake per issue, with the lesson id or URL, where it is, what is wrong and, if you can, the fix and the evidence (a source, a calculation or a screenshot). Search the [open errata](https://github.com/Guayamose/oryon-learn/issues?q=is%3Aissue+is%3Aopen+label%3Aerrata) first.
- **Bugs in the platform.** Something does not load, an interactive breaks, a Python cell fails in the browser, the local lab does not connect. Use the [bug form](https://github.com/Guayamose/oryon-learn/issues/new?template=bug.yml).
- **Ideas.** A lesson, an interactive or a feature. Use the [idea form](https://github.com/Guayamose/oryon-learn/issues/new?template=idea.yml).
- **Pull requests.** Small fixes (typos, a wrong number, a broken link) can go straight to a pull request. For larger changes, such as rewriting a section or adding a lesson or an interactive, open an issue first so we can agree on the approach.
- **Security vulnerabilities** are never reported in public issues. See [SECURITY.md](SECURITY.md).

## Getting started

You need Node.js 22.23.4 or later (CI uses Node 24) and npm.

```sh
npm ci
npm run setup:pyodide   # downloads the Pyodide runtime that runs the Python cells in the browser
npm run dev
```

Open <http://localhost:4321>. The English edition lives under `/en/`.

### Optional: local lab

Cells marked `runtime=local` (PyTorch, GPU) run in a local Jupyter server instead of the browser. You only need it for those cells.

1. Create the Python environment in `.venv`, for example with `uv venv .venv` and `uv pip install -r labs/requirements.txt`. PyTorch with CUDA is installed separately from the PyTorch index, as the first lines of `labs/requirements.txt` explain.
2. Run `npm run lab`. It starts Jupyter on `127.0.0.1` with a token stored in `.lab/token` and prints a link that connects the site to it.

`.lab/` is ignored by Git. Never commit or share the token.

## Repository structure

| Path | What it contains |
|---|---|
| `src/content/lessons/<mNN>/l<NN>-<slug>.mdx` | Lessons in Spanish, the source of every lesson. |
| `src/content/lessons-en/` | English lessons, with the same file names. |
| `src/content/modules/<mNN>-<slug>.json` | Design of each topic or capstone project: lessons, objectives, concepts, walkthrough, interactives, labs, exercises and common mistakes. |
| `src/content/modules-en/<mNN>.json` | English text of those designs. |
| `src/content/guide/`, `src/content/guide-en/` | Live guides of the components and of the widget kit. |
| `src/widgets/<mNN>/l<NN>/` | Interactives of each lesson, one `.tsx` per interactive. |
| `src/widgets/kit/` | Shared widget kit: frame, controls, plots, charts, 3D, numerical utilities and formatters. |
| `src/components/`, `src/layouts/`, `src/pages/`, `src/lib/`, `src/styles/` | The platform. Color tokens are in `src/styles/tokens.css`. |
| `public/data/`, `public/downloads/`, `public/labs/`, `public/figures/` | Data, scripts and figures used by the lessons. |
| `scripts/` | Curriculum validator, translation tools (`scripts/i18n/`), lesson checks (`scripts/qa/`), local lab launcher and Pyodide setup. |
| `tests/unit/`, `tests/e2e/` | Unit tests (Vitest) and end-to-end tests (Playwright). |
| `labs/requirements.txt` | Python environment of the local lab. |
| `vendor/pyodide/` | Extra Pyodide wheels built for this project. |
| `docs/` | Writing and design guides (in Spanish). |

Lessons are identified as `mNN-lNN` (topics `m00` to `m31`) or `pNN-lNN` (capstone projects `p01` to `p14`). On the site, a lesson lives at `/<mNN>-<topic-slug>/<NN>-<lesson-slug>/`, and its English version at `/en/` followed by the same path.

`AGENTS.md` and `docs/production/` describe the internal process used to produce the curriculum. You do not need them to contribute.

## How a lesson is written

The guides are in Spanish. A translation tool works well with them, and you can ask in an issue if something is unclear. Some of them still use "Atlas", the former name of the project.

- [`docs/AUTHOR_BRIEF.md`](docs/AUTHOR_BRIEF.md): operational summary. Start here.
- [`docs/CONTENT_GUIDE.md`](docs/CONTENT_GUIDE.md): structure of a lesson, style, math, MDX components and sources.
- [`docs/WIDGET_KIT.md`](docs/WIDGET_KIT.md): the widget kit and the rules for interactives.
- [`docs/NOTATION.md`](docs/NOTATION.md): notation and LaTeX macros.
- [`docs/DESIGN_SYSTEM.md`](docs/DESIGN_SYSTEM.md): tokens, color in visualizations, typography.
- [`docs/CURRICULUM_GUIDE.md`](docs/CURRICULUM_GUIDE.md): the reader, the quality bar and the format of the topic designs.

The reference lessons are `m02-l03` (linear transformations) and `m02-l10` (eigenvalues and eigenvectors), with their widgets in `src/widgets/m02/l03/` and `src/widgets/m02/l10/`.

The essentials:

- **The design is the minimum.** Each lesson covers every objective, walkthrough step, interactive, lab, exercise and common mistake of its entry in `src/content/modules/`.
- **Frontmatter.** `lesson: <id>` and `status`, which is `borrador` (draft), `revision` (ready for review) or `completa` (reviewed and published). Contributions arrive as `revision`; the maintainer sets `completa` after review. The MDX starts at the first `##`: the page takes the title, summary, objectives, prerequisites and sources from the design.
- **Concepts and references.** Each concept of the design is marked once with `<Concept id="...">` where it is defined. Prerequisites link with `<Ref to="...">`.
- **Interactives** are something the reader manipulates and learns from, not a table. Each one accepts a `locale` prop and keeps its English strings in `translations.ts` in its folder.
- **Python cells.** ```` ```python run ```` cells run in real Pyodide (no BLAS, one thread): each must finish in under 5 seconds, and any performance claim must hold there. `runtime=local` cells run in the local lab.
- **Exercises** demand reasoning: `Quiz` with plausible distractors and a note for every option (`optionNotes`), `NumericExercise` with answers verified in Python, `CodeExercise` whose solution passes its tests and whose starter code does not, `ProofExercise` and `Derivation`.
- **Never invent data or results.** Every number in the text, the exercises and the widgets comes from the output of a cell, from an explicit model the text describes, or from a cited source. Claims about a paper carry its figures, checked in the paper.
- **Security topics** use a defensive approach: explain the mechanism conceptually, how to detect it and how to mitigate it. No working payloads or exploit code; demonstrations must be harmless.

## Checks before a pull request

```sh
npm run validate:curriculum
npm run validate:translations
npm test
node scripts/qa/check-lesson.mjs <id>   # for each lesson you touched; add --local for runtime=local cells
```

CI runs the first three on every pull request.

`check-lesson.mjs` validates the MDX, runs every cell and code exercise in real Pyodide (run `npm run setup:pyodide` first) and, when the dev server answers on `localhost:4321`, checks the rendered page and takes screenshots. `--no-shots` skips the screenshots and `--show-output` prints what each cell computes, so you can compare it with the numbers in the text. The report goes to `.reports/check/<id>.json`.

Look at every figure you changed in light mode, dark mode and on a phone:

```sh
node scripts/qa/shot.mjs <url> --selector "figure.interactive >> nth=K"
node scripts/qa/shot.mjs <url> --selector "figure.interactive >> nth=K" --theme dark
node scripts/qa/shot.mjs <url> --selector "figure.interactive >> nth=K" --width 390 --height 844
```

`K` counts the figures of the page from 0. Screenshots are saved in `.reports/shots/`. The end-to-end tests (`npm run test:e2e`) also need the dev server running.

## Style rules

- **Language.** Correct Spanish, with all its accents. The reader is addressed as "tú" (in English, "you"), never as "el usuario" or "the user". In Spanish, give the English technical term in parentheses the first time it appears.
- **No em dash or en dash** (U+2014, U+2013) anywhere: text, code comments, widgets, commit messages. Use a comma, a colon, parentheses or a period. Tests check the topic designs for it.
- **Colors only through tokens**: `var(--viz-1)` to `var(--viz-8)` and the tokens of `src/styles/tokens.css`. Never hexadecimal colors in components, widgets or MDX. In canvas or WebGL, use `useThemeTokens()` from the kit.
- **Randomness only through `rng(seed)`** from the kit, never `Math.random()`, so that every figure is reproducible.
- **Reuse the kit**: `useWidth`, `useNarrow`, `r2` and the formatters (`num`, `pct`, `fmtTime`, `fmtBytes`, `fmtCount`) instead of copying them.
- **Math** uses the macros of [`docs/NOTATION.md`](docs/NOTATION.md). Inside `{...}` in MDX, every string that contains `\` goes in `` String.raw`...` ``. Edit LaTeX with an editor, never with shell commands such as `sed` or `echo`.
- **Layout.** Interactives must work in dark mode and at 390 px wide.
- On Windows, pass `encoding="utf-8"` whenever Python writes a text file.

## Spanish and English parity

Spanish is the source and every lesson exists in both languages. A change to a Spanish lesson needs the same change to its English version in the same pull request. Both versions must have the same components, formulas, code and numbers; only the prose changes. In the English MDX, each widget receives `locale="en"`. `npm run validate:translations` compares each pair and reports what differs. To check a single lesson, run `node scripts/i18n/validate-lessons.mjs <id>`.

To fix an existing translation, edit the file in `src/content/lessons-en/` directly and validate it.

To translate a new lesson whose Spanish version is already `completa`:

1. `node scripts/i18n/draft-lesson.mjs prepare <id>` creates a workspace in `.reports/codex/english-drafts/<id>/`. Its `source.mdx` replaces code, math, inline code and imports with markers `ORYON_KEEP_NNNN_END`, and `metadata.json` holds the title, summary and objectives from the design.
2. Translate `source.mdx` into `english.mdx` in the same folder. Keep every marker exactly once and in its original order.
3. `node scripts/i18n/draft-lesson.mjs check <id>` restores the markers and validates the MDX without writing anything.
4. `node scripts/i18n/draft-lesson.mjs restore <id>` writes the lesson to `src/content/lessons-en/<mNN>/` with the Spanish file name. It never overwrites an existing file.
5. Add `locale="en"` to each widget, add the widget strings to the `translations.ts` of each widget folder, and run `node scripts/i18n/validate-lessons.mjs <id>`.

## License of contributions

By contributing you agree that:

- your **code** is licensed under the [MIT License](LICENSE);
- your **educational content** (lessons, topic designs, and the figures and data created for the lessons) is licensed under [CC BY-NC-SA 4.0](LICENSE-CONTENT);
- you have the right to submit it under those terms.

[NOTICE.md](NOTICE.md) explains which license applies to each part of the repository. Third-party material keeps its own license: add its license text next to it, list it in `NOTICE.md`, and do not add material whose terms do not allow redistribution here. The names and logos "Oryon" and "Oryon Learn" are reserved; do not change the brand assets in a pull request unless an issue asks for it.
