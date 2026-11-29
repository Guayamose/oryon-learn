# Contributing to Oryon Learn

Thank you for your interest in Oryon Learn. It is a personal project by Rafael Pradillo López-Ortúm, made in collaboration with Oryon: an open curriculum of 969 lessons in Spanish and English, from mathematics to building your own GPT, AlphaZero or backtesting engine.

The curriculum is complete. Contributions are **corrections**: mistakes in the lessons, in their translation and in the platform. Ideas for new content are welcome as **suggestions**, not as pull requests. You can write issues and pull requests in English or in Spanish, and every correction to a lesson is applied to **both editions**, Spanish and English.

Please follow the [Code of Conduct](CODE_OF_CONDUCT.md) in every interaction.

## What you can contribute

- **Errata in a lesson.** A wrong sign in a derivation, a missing hypothesis, a number that does not match its source, a code cell that fails, a misleading figure, an exercise whose answer or feedback is wrong, a broken link or citation. Use the [erratum form](https://github.com/Guayamose/oryon-learn/issues/new?template=errata.yml), or the **Report an erratum** button at the end of every lesson, which fills in the lesson for you. One mistake per issue, with where it is, what is wrong and, if you can, the fix and the evidence (a source, a calculation or a screenshot). Search the [open errata](https://github.com/Guayamose/oryon-learn/issues?q=is%3Aissue+is%3Aopen+label%3Aerrata) first.
- **Translation mistakes.** A sentence of the English edition that says something different from the Spanish one, a wrong term, an interactive that still shows Spanish text. Use the same erratum form and choose "Translation".
- **Bugs in the platform.** Something does not load, an interactive breaks, a Python cell fails in the browser, the local lab does not connect. Use the [bug form](https://github.com/Guayamose/oryon-learn/issues/new?template=bug.yml).
- **Pull requests that fix one of the above.** A typo, a wrong number or a broken link can go straight to a pull request. For anything larger, open the issue first so that the fix can be agreed on.
- **Content suggestions.** If you think something is missing (a topic, a lesson, a clearer explanation, an exercise), describe it with the [content suggestion form](https://github.com/Guayamose/oryon-learn/issues/new?template=suggestion.yml). Every suggestion is read; the maintainer decides whether and how to add it and writes the new material, so that it keeps the style and the quality bar of the rest.
- **Security vulnerabilities** are never reported in public issues. See [SECURITY.md](SECURITY.md).

What is not accepted as a pull request: new lessons, subjects, projects or interactives, changes to the scope of a lesson, redesigns and new platform features. Suggest them with the form above instead. An automatic check marks pull requests that add lessons, subjects or projects, and they will be closed, however good they are.

## Every fix goes into both editions

Spanish is the source of every lesson, and the English edition mirrors it. When you fix a lesson:

- Apply the same correction to `src/content/lessons/<mNN>/<file>.mdx` and to `src/content/lessons-en/<mNN>/<file>.mdx` in the same pull request.
- Both versions keep the same components, formulas, code and numbers; only the prose differs. In the English MDX, each widget receives `locale="en"`.
- If you fix an interactive, check that both its Spanish and its English text are right (widgets read the language with `useWidgetLocale`, and some keep their English strings in a `translations.ts` next to them).
- If the mistake exists only in the translation, fix only the English file; if it exists only in the Spanish wording, fix only the Spanish one.
- Run `npm run validate:translations` (or `node scripts/i18n/validate-lessons.mjs <id>` for one lesson): it compares both editions and reports what differs.

## Getting started

You need Node.js 22.23.4 or later (CI uses Node 24) and npm.

```sh
npm ci
npm run setup:pyodide   # downloads the Pyodide runtime that runs the Python cells in the browser
npm run dev
```

Open <http://localhost:4321>. The English edition lives under `/en/`.

### Optional: local lab

Cells marked `runtime=local` (PyTorch, GPU) run in a local Jupyter server instead of the browser. You only need it to check those cells.

1. Create the Python environment in `.venv`, for example with `uv venv .venv` and `uv pip install -r labs/requirements.txt`. PyTorch with CUDA is installed separately from the PyTorch index, as the first lines of `labs/requirements.txt` explain.
2. Run `npm run lab`. It starts Jupyter on `127.0.0.1` with a token stored in `.lab/token` and prints a link that connects the site to it.

`.lab/` is ignored by Git. Never commit or share the token.

## Repository structure

| Path | What it contains |
|---|---|
| `src/content/lessons/<mNN>/l<NN>-<slug>.mdx` | Lessons in Spanish, the source of every lesson. |
| `src/content/lessons-en/` | English lessons, with the same file names. |
| `src/content/modules/<mNN>-<slug>.json` | Design of each subject or capstone project: lessons, objectives, concepts, outline, interactives, labs, exercises and common mistakes. |
| `src/content/modules-en/<mNN>.json` | English text of those designs. |
| `src/widgets/<mNN>/l<NN>/` | Interactives of each lesson, one `.tsx` per interactive. |
| `src/widgets/kit/` | Shared widget kit: frame, controls, plots, charts, 3D, numerical utilities and formatters. |
| `src/components/`, `src/layouts/`, `src/pages/`, `src/lib/`, `src/styles/` | The platform. Color tokens are in `src/styles/tokens.css`. |
| `public/data/`, `public/downloads/`, `public/labs/`, `public/figures/` | Data, scripts and figures used by the lessons. |
| `scripts/` | Curriculum validator, translation checks (`scripts/i18n/`), lesson checks (`scripts/qa/`), local lab launcher and Pyodide setup. |
| `tests/unit/`, `tests/e2e/` | Unit tests (Vitest) and end-to-end tests (Playwright). |
| `labs/requirements.txt` | Python environment of the local lab. |
| `vendor/pyodide/` | Extra Pyodide wheels built for this project. |
| `docs/` | Guides on how the lessons are built, indexed in [`docs/README.md`](docs/README.md). |

Lessons are identified as `mNN-lNN` (subjects `m00` to `m31`) or `pNN-lNN` (capstone projects `p01` to `p14`). On the site, a lesson lives at `/<mNN>-<subject-slug>/<NN>-<lesson-slug>/`, and its English version at `/en/` followed by the same path.

If you work with an AI coding agent, point it to [`AGENTS.md`](AGENTS.md): it summarizes the commands, the quality bar and the rules below.

## How lessons are built

Read these before fixing something that is not a plain typo:

- [`docs/CONTENT_GUIDE.md`](docs/CONTENT_GUIDE.md): structure of a lesson, style, math, MDX components, cells, exercises and sources.
- [`docs/WIDGET_KIT.md`](docs/WIDGET_KIT.md): the widget kit and the rules for interactives.
- [`docs/NOTATION.md`](docs/NOTATION.md): notation and LaTeX macros.
- [`docs/DESIGN_SYSTEM.md`](docs/DESIGN_SYSTEM.md): tokens, color in visualizations, typography.
- [`docs/CURRICULUM_GUIDE.md`](docs/CURRICULUM_GUIDE.md): the reader, the quality bar and the format of the subject designs.

What matters most when you fix a lesson:

- **Keep the fix minimal.** Correct what is wrong without rewriting what is right, and keep covering every objective, outline step, interactive, lab, exercise and common mistake of the lesson design in `src/content/modules/`.
- **Frontmatter.** Published lessons have `status: completa`; a fix keeps it.
- **Never invent data or results.** Every number in the text, the exercises and the widgets comes from the output of a cell, from an explicit model the text describes, or from a cited source. If you correct a number, show where the right one comes from. Claims about a paper carry its figures, checked in the paper.
- **Exercises.** A corrected answer is verified in Python. In multiple choice, the distractors stay plausible and every option keeps its note (`optionNotes`); options are shuffled on screen, so notes never refer to "the first option". A `CodeExercise` solution passes its tests and its starter code does not.
- **Python cells.** ```` ```python run ```` cells run in real Pyodide (no BLAS, one thread): each must finish in under 5 seconds, and any performance claim must hold there. `runtime=local` cells run in the local lab.
- **Security topics** keep a defensive approach: the mechanism explained conceptually, how to detect it and how to mitigate it. No working payloads or exploit code.

## Checks before a pull request

```sh
npm run validate:curriculum
npm run validate:translations
npm test
node scripts/qa/check-lesson.mjs <id>   # for each lesson you touched; add --local for runtime=local cells
```

CI runs the first three on every pull request.

`check-lesson.mjs` validates the MDX, runs every cell and code exercise in real Pyodide (run `npm run setup:pyodide` first) and, when the dev server answers on `localhost:4321`, checks the rendered page and takes screenshots. `--no-shots` skips the screenshots and `--show-output` prints what each cell computes, so you can compare it with the numbers in the text. The report goes to `.reports/check/<id>.json`.

If you changed a figure, look at it in light mode, dark mode and on a phone, in both languages:

```sh
node scripts/qa/shot.mjs <url> --selector "figure.interactive >> nth=K"
node scripts/qa/shot.mjs <url> --selector "figure.interactive >> nth=K" --theme dark
node scripts/qa/shot.mjs <url> --selector "figure.interactive >> nth=K" --width 390 --height 844
```

`K` counts the figures of the page from 0. Screenshots are saved in `.reports/shots/`. The end-to-end tests (`npm run test:e2e`) also need the dev server running.

## Style rules

- **Language.** Correct Spanish, with all its accents. The reader is addressed as "tú" (in English, "you"), never as "el usuario" or "the user". In Spanish, give the English technical term in parentheses the first time it appears.
- **Em dash.** Do not use the em dash (U+2014) to break up sentences, the habit that gives away machine-written text: use a comma, a colon, parentheses or a period. Hyphens and en dashes in number ranges and compound names are fine. The checks flag em dashes in the Spanish lessons and designs.
- **Colors only through tokens**: `var(--viz-1)` to `var(--viz-8)` and the tokens of `src/styles/tokens.css`. Never hexadecimal colors in components, widgets or MDX. In canvas or WebGL, use `useThemeTokens()` from the kit.
- **Randomness only through `rng(seed)`** from the kit, never `Math.random()`, so that every figure is reproducible.
- **Reuse the kit**: `useWidth`, `useNarrow`, `r2` and the formatters (`num`, `pct`, `fmtTime`, `fmtBytes`, `fmtCount`) instead of copying them.
- **Math** uses the macros of [`docs/NOTATION.md`](docs/NOTATION.md). Inside `{...}` in MDX, every string that contains `\` goes in `` String.raw`...` ``. Edit LaTeX with an editor, never with shell commands such as `sed` or `echo`.
- **Layout.** Interactives must work in dark mode and at 390 px wide.
- On Windows, pass `encoding="utf-8"` whenever Python writes a text file.

## License of contributions

By contributing you agree that:

- your **code** is licensed under the [MIT License](LICENSE);
- your **educational content** (lessons, subject designs, and the figures and data created for the lessons) is licensed under [CC BY-NC-SA 4.0](LICENSE-CONTENT);
- you have the right to submit it under those terms.

[NOTICE.md](NOTICE.md) explains which license applies to each part of the repository. Third-party material keeps its own license: add its license text next to it, list it in `NOTICE.md`, and do not add material whose terms do not allow redistribution here. The names and logos "Oryon" and "Oryon Learn" are reserved; do not change the brand assets in a pull request.
