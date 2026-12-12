# AGENTS.md

Guidance for AI coding agents (and humans) working on Oryon Learn. Read it before changing lessons, interactives or tooling. Human-oriented contribution rules are in [CONTRIBUTING.md](CONTRIBUTING.md); the detailed guides are listed in [docs/README.md](docs/README.md).

## The project

Oryon Learn is an open learning platform: 969 lessons in 32 subjects and 14 capstone projects, from mathematics to building your own GPT, AlphaZero or a backtesting engine. It is a static site built with Astro, React, MDX and KaTeX. Python cells run in the browser with Pyodide, and heavier cells run in an optional local Jupyter lab with PyTorch.

The audience is adult and has varied preparation. Build an accessible main explanation from the declared prerequisites, including the concepts and steps needed by a reader with little mathematical background. Retain the complete formal development, hypotheses and proofs needed by an expert, and connect it to the accessible account. Explain the tools and worked examples before asking readers to reason independently; prepare figures and controls before use. The full editorial standard and review criteria are in [docs/CONTENT_GUIDE.md](docs/CONTENT_GUIDE.md).

Spanish is the source language of every lesson. Each lesson also exists in English; all available editions must stay in sync in their accessible explanation, formal depth and visible and interactive text.

## Where things are

| Path | Contents |
|---|---|
| `src/content/modules/<mNN-slug>.json` | Design of each subject or project (`pNN`): lessons with objectives, concepts, outline, interactives, labs, exercises and pitfalls. The design is the minimum a lesson must cover. |
| `src/content/lessons/<mNN>/l<NN>-<slug>.mdx` | Spanish lessons. Frontmatter: `lesson: <id>` and `status` (`borrador`, `revision` or `completa`; only `completa` is published as finished). |
| `src/content/lessons-en/<mNN>/l<NN>-<slug>.mdx` | English lessons, same ids and structure. |
| `src/widgets/<mNN>/l<NN>/` | Interactives of one lesson: one `.tsx` per figure, shared helpers in `lib.ts`. |
| `src/widgets/kit/` | Shared widget kit (frame, plots, controls, readouts, hooks, formatters). |
| `src/components/` | Platform UI: lesson page, MDX components, exercises, code cells, runtime, map. |
| `scripts/` | Validators (`curriculum/`, `i18n/`), lesson QA (`qa/`), Pyodide setup, local lab, README assets. |
| `labs/requirements.txt` | Python environment of the local lab. |

A lesson is served at `/<mNN-subject-slug>/<NN>-<lesson-slug>/`, and its English version under `/en/`.

## Commands

```bash
npm ci && npm run setup:pyodide        # install dependencies and the Pyodide runtime
npm run dev                            # dev server on http://localhost:4321
npm run lab                            # optional local Jupyter lab for runtime=local cells
npm run validate:curriculum            # subjects, lessons, concepts and prerequisites
npm run validate:translations          # Spanish and English editions match
npm test                               # unit tests
node scripts/qa/check-lesson.mjs <id> [--local] [--no-shots] [--show-output]
node scripts/qa/shot.mjs <url> --selector "figure.interactive >> nth=K" [--theme dark] [--width 390 --height 844]
```

Before using the dev server, check that `http://localhost:4321` answers. If it does not, start it once with `npm run dev`. Never stop a server you did not start. A screenshot that fails with "Execution context was destroyed" or `ERR_ABORTED` was interrupted by a hot reload: retry it.

## Scope

The curriculum is complete. Contributions are corrections: errata in a lesson, translation mistakes and platform bugs. Do not add lessons, subjects, projects, interactives or features in a contribution; ideas for new content go to the content suggestion issue form, and a check (`.github/workflows/scope.yml`) fails on pull requests that add lessons, subjects or projects. Only the maintainer writes new material.

## Fixing a lesson

1. Read the lesson, its design (its entry in the subject JSON) and the issue that reports the mistake. Reproduce the mistake: recompute the number, rerun the cell, reread the proof step.
2. Make the smallest change that corrects it. Keep the lesson covering every objective, outline step, interactive, lab, exercise and pitfall of its design, and keep `status: completa`.
3. Apply the same correction to the other edition: Spanish in `src/content/lessons/`, English in `src/content/lessons-en/`. Code, formulas, components and numbers must stay identical; only the prose differs. If the mistake exists only in one edition (for example, a translation error), fix only that one.
4. Verify every number and exercise answer you touched with Python, and cite the source of any corrected claim.
5. Run `node scripts/qa/check-lesson.mjs <id>` (add `--local` for `runtime=local` cells) until it reports 0 errors, then `npm run validate:translations`.
6. If you changed a figure, look at its screenshot in light mode, dark mode and at 390 px wide, in both languages.
7. Review your change as if someone else had written it: mathematics first (definitions, hypotheses, every step, signs, indices, dimensions), then the text around it, then every state of the figures you touched.

For lesson writing and editorial review, follow [docs/CONTENT_GUIDE.md](docs/CONTENT_GUIDE.md); reference lessons are examples, not exceptions to that standard. Technical details are in [docs/WIDGET_KIT.md](docs/WIDGET_KIT.md), [docs/NOTATION.md](docs/NOTATION.md), [docs/DESIGN_SYSTEM.md](docs/DESIGN_SYSTEM.md) and [docs/CURRICULUM_GUIDE.md](docs/CURRICULUM_GUIDE.md).

## Never invent data or results

This is the most important rule.

- Every number in the text, the exercises and the widgets must come from a cell output in the lesson, from an explicit and checkable model that the text describes, or from a cited source where you checked the figure (abstract, table or figure), not from memory.
- The data of an interactive comes from the lesson's own lab output or from an explicit model. Never from numbers chosen to make a figure look good.
- If an experiment does not give the expected result, fix the experiment (separate train and evaluation data, a real trade-off, an adequate range, more runs) or explain with data why it cannot. A synthetic control may accompany a real result, never replace it.
- When you explain why two results differ, cite what the literature says, not a plausible guess.
- What the reader should obtain with a full training run is stated with the figures of the reference papers or implementations, cited, never as if you had measured it.
- Do not present a full training run or benchmark as checked if it was not run. State the scope of the validation.
- If a lesson uses data or results from another lesson, read them from the current version of that lesson (its MDX and cells).

## Rules the checks do not always catch

- **Language.** Correct Spanish with all its accents. The reader is addressed as "tú" (in English, "you"), never as "the user".
- **Em dash.** Do not use the em dash (U+2014) to break up sentences, the habit that gives away machine-written text: use a comma, a colon, parentheses or a period. Hyphens and en dashes in number ranges and compound names are fine.
- **MDX and LaTeX.** Inside `{...}`, every string that contains `\` goes in ``String.raw`...` ``. Edit LaTeX only with file-editing tools, never through shell commands (sed, echo, heredoc), which mangle backslashes.
- **Browser cells.** `python run` cells execute in real Pyodide (no BLAS, one thread, coarse clock): each one must finish in under 5 seconds there, and any performance claim must hold there.
- **Widgets.** No `Math.random()`: use `rng(seed)` from the kit. Colors only through tokens. Use the kit helpers (`useWidth`, `useNarrow`, `r2`, `num`, `pct`, `fmtTime`, `fmtBytes`, `fmtCount`) instead of copying them. Every figure must work in dark mode and at 390 px.
- **Local cells.** When writing text files from Python, always pass `encoding="utf-8"`. Measured times vary between machines: quote ratios or robust trends, not exact timings. Long labs read `ORYON_QUICK=1` or `ORYON_VERIFY_SHORT=1` from the environment to run a short version for verification; the lesson always ships the full lab, and results of a short run are labeled as such.
- **Temporary files.** Keep scratch files and run outputs in `.reports/<lesson-id>/` (ignored by Git) and models in the Hugging Face cache. A lesson must never depend on files in `.reports/`: whatever the reader needs is produced by its own cells or ships inside its widget folder.
- **Processes.** Do not leave Python processes running, and never kill processes you did not start.
- **Security lessons.** Defensive approach only: explain mechanisms conceptually, how they are detected and how they are mitigated. No working payloads or exploit code; any demonstration must be harmless (for example, a `print`).
- **Scope.** Prefer lesson-local code. Change the shared kit, the platform components or the scripts only when a lesson really needs it, as a separate change, and keep it consistent with the existing patterns.
- **Git.** Do not commit, push or rewrite history unless the maintainer asks you to.

## Translations

Spanish is the source and both editions always change together. `npm run validate:translations` compares each pair of lessons, and `node scripts/i18n/validate-lessons.mjs <id>` checks one. To translate new material, use `node scripts/i18n/draft-lesson.mjs prepare|check|restore <id>`, which masks code, math and imports so that only prose is translated; the steps are in [docs/CONTENT_GUIDE.md](docs/CONTENT_GUIDE.md).
