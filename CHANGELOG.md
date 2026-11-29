# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [1.0.0] - 2026-11-29

First public version. This entry summarizes the development history up to this release.

### Added

- Learning platform built with Astro, React and MDX: lessons with KaTeX math, Python in the browser through Pyodide, and an optional local lab (Jupyter with GPU) for `runtime=local` cells.
- Widget kit for interactives, content guides and a lesson checker that runs the cells in real Pyodide, detects pages truncated during server rendering and retries screenshots after hot reloads.
- Knowledge graph, progress, lab, glossary and notation pages.
- Curriculum design of 32 topics and 14 capstone projects (969 lessons), with the prerequisites between topics resolved to exact concepts.
- The complete curriculum in Spanish: lessons with interactive figures, exercises and code cells, from tools, discrete mathematics, linear algebra, calculus, probability, statistics, optimization, information theory, algorithms and numerical methods to classical AI, machine learning, deep learning, large language models, agents, reinforcement learning, causal inference, quantitative finance, reliability and security of models.
- Capstone projects, among them a GPT from scratch, a diffusion model, LoRA and DPO fine-tuning, continuous-control reinforcement learning in MuJoCo, an inference engine with a KV cache, mechanistic interpretability, AlphaZero, imitation learning for a robot and a replication of scaling laws.
- English edition under `/en/`, with the translations of all lessons completed.
- Shuffled quiz options and guided-proof steps in both languages, so the correct option is no longer usually in first position.
- Home page with the study itinerary in seven stages, a knowledge map drawn as a flow (itinerary path, dependencies on hover and a full card for each topic), a new topic page and progress by stage.
- Playwright smoke tests and batch lesson checks.
- Open-source release: MIT license for the code and CC BY-NC-SA 4.0 for the lessons, contributing guide (corrections only, applied to both editions), code of conduct, security policy, issue forms for errata, bugs and content suggestions, and checks on every pull request.
- A *Report an erratum* button at the end of every lesson, which opens the erratum form with the lesson already filled in.
- README in English and Spanish with images generated from the curriculum, and English documentation for contributors and AI coding agents.

### Changed

- Renamed from Atlas to Oryon Learn, with a new visual identity based on the Oryon Design Kit and a documented design system.
- The Python runtime imports the modules of each cell in advance, so importing SymPy no longer costs several seconds when a cell runs.
- The topic designs address the reader as "tú", and the contrast rules were documented.

### Fixed

- Widget kit: `Arrow` and the end points of `LineChart` are rounded to hundredths, which removes hydration warnings.
- Widget kit: disabled sliders are visible, values are no longer split across lines and logarithmic ticks fall on powers of 10.
- Two lessons used the kit's `rng()` as a function, which broke a shuffled order and a random table; they now use the object it returns.
- Three interactives of the calculus topic used a nonexistent color token, which made points and readouts invisible.
- The development server no longer watches `.reports`, `.venv` or `.lab`, which blocked its startup.
- The menu no longer shows a scrollbar when an option is active.
- LaTeX is preserved in the optimization interactives.
- Zero type errors, and unit tests that check real behavior.

[Unreleased]: https://github.com/Guayamose/oryon-learn/compare/v1.0.0...HEAD
[1.0.0]: https://github.com/Guayamose/oryon-learn/releases/tag/v1.0.0
