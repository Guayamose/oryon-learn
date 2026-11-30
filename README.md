<picture>
  <source media="(prefers-color-scheme: dark)" srcset=".github/assets/hero-en-dark.png">
  <img alt="Oryon Learn. From mathematics to building your own GPT. Mathematics, artificial intelligence and quantitative finance in one open learning path, with interactive figures and code you run in your browser." src=".github/assets/hero-en-light.png" width="100%">
</picture>

<p align="center">
  <a href="https://learn.oryontechnology.com"><b>Open the course</b></a> &nbsp;·&nbsp;
  <a href="#quick-start"><b>Run it locally</b></a> &nbsp;·&nbsp;
  <a href="#the-curriculum"><b>Curriculum</b></a> &nbsp;·&nbsp;
  <a href="#how-a-lesson-works"><b>How a lesson works</b></a> &nbsp;·&nbsp;
  <a href="#under-the-hood"><b>Under the hood</b></a> &nbsp;·&nbsp;
  <a href="#contributing"><b>Contributing</b></a> &nbsp;·&nbsp;
  <a href="README.es.md"><b>Español</b></a>
</p>

<p align="center">
  <img alt="969 lessons" src="https://img.shields.io/badge/lessons-969-1478D5?style=flat-square&labelColor=141314">
  <img alt="Spanish and English" src="https://img.shields.io/badge/languages-ES%20%7C%20EN-1478D5?style=flat-square&labelColor=141314">
  <a href="LICENSE"><img alt="Code: MIT" src="https://img.shields.io/badge/code-MIT-1478D5?style=flat-square&labelColor=141314"></a>
  <a href="LICENSE-CONTENT"><img alt="Content: CC BY-NC-SA 4.0" src="https://img.shields.io/badge/content-CC%20BY--NC--SA%204.0-1478D5?style=flat-square&labelColor=141314"></a>
  <a href="https://github.com/Guayamose/oryon-learn/actions/workflows/ci.yml"><img alt="CI" src="https://img.shields.io/github/actions/workflow/status/Guayamose/oryon-learn/ci.yml?branch=main&style=flat-square&labelColor=141314&label=checks"></a>
  <br>
  <img alt="Astro" src="https://img.shields.io/badge/Astro-141314?style=flat-square&logo=astro&logoColor=white">
  <img alt="React" src="https://img.shields.io/badge/React-141314?style=flat-square&logo=react&logoColor=61DAFB">
  <img alt="MDX" src="https://img.shields.io/badge/MDX-141314?style=flat-square&logo=mdx&logoColor=white">
  <img alt="KaTeX" src="https://img.shields.io/badge/KaTeX-141314?style=flat-square&logo=latex&logoColor=white">
  <img alt="Pyodide" src="https://img.shields.io/badge/Pyodide-141314?style=flat-square&logo=python&logoColor=FFD43B">
  <img alt="PyTorch" src="https://img.shields.io/badge/PyTorch-141314?style=flat-square&logo=pytorch&logoColor=EE4C2C">
</p>

<br>

**Oryon Learn** is an open, bilingual course that takes you from the mathematics underneath everything to building real systems yourself: your own GPT, AlphaZero, a diffusion model, a backtesting engine, a robot that learns by imitation.

<p align="center"><a href="https://learn.oryontechnology.com"><b>Start learning at learn.oryontechnology.com</b></a><br><sub>Nothing to install, no account: everything runs in your browser.</sub></p>

Every idea follows the same path. First you **see it**: an interactive figure you drag, sweep and break. Then you **prove it**: definitions, theorems and proofs without shortcuts. Then you **build it**: code from scratch that runs in your browser, and on your own GPU when it needs real training. Finally you **practice**: exercises that grade you instantly and explain your mistakes.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset=".github/assets/stats-en-dark.png">
  <img alt="By the numbers: 969 lessons in Spanish and English, 3,400+ interactive figures, 6,900+ exercises with instant feedback, 6,000+ Python cells you can run, 1,500+ arXiv papers cited, 1,600+ estimated hours of study." src=".github/assets/stats-en-light.png" width="100%">
</picture>

## See it in action

<picture>
  <source media="(prefers-color-scheme: dark)" srcset=".github/assets/demo-en-dark.gif">
  <img alt="The interactive figure Hunting eigenvectors: a vector sweeps around the unit circle while its image Ax traces an ellipse; when x and Ax line up, the eigenline lights up and the eigenvalues 2.5 and 1 are recorded." src=".github/assets/demo-en-light.gif" width="100%">
</picture>

<p align="center"><sub><b>Hunting eigenvectors</b>, one of 3,400+ interactive figures. Sweep <i>x</i> around the unit circle: wherever <i>Ax</i> lands on the line of <i>x</i>, you have found an eigenvector, and the curve below crosses zero.</sub></p>

## How a lesson works

<table>
  <tr>
    <td width="50%" valign="top">
      <picture>
        <source media="(prefers-color-scheme: dark)" srcset=".github/assets/screen-lesson-en-dark.png">
        <img alt="The opening of the lesson Eigenvalues and eigenvectors, with its objectives and prerequisites." src=".github/assets/screen-lesson-en-light.png" width="100%">
      </picture>
      <p><b>Read.</b> Every lesson opens with what you will be able to do and the exact concepts it needs, each one linked to where it is taught. Then long-form prose with KaTeX math, margin notes and figures inside the text.</p>
    </td>
    <td width="50%" valign="top">
      <picture>
        <source media="(prefers-color-scheme: dark)" srcset=".github/assets/screen-code-en-dark.png">
        <img alt="A Python cell that plots a density and its samples, executed in the browser." src=".github/assets/screen-code-en-light.png" width="100%">
      </picture>
      <p><b>Run.</b> More than 6,000 Python cells execute in your browser with Pyodide: edit them, rerun them, break them. The heavy ones train real models on your GPU through the optional local lab.</p>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <picture>
        <source media="(prefers-color-scheme: dark)" srcset=".github/assets/screen-exercise-en-dark.png">
        <img alt="A guided proof that distinct eigenvalues give independent eigenvectors, built step by step." src=".github/assets/screen-exercise-en-light.png" width="100%">
      </picture>
      <p><b>Practice.</b> Nearly 7,000 exercises: multiple choice that explains why each wrong answer is wrong, numeric answers, code exercises checked by tests, and guided proofs that you assemble one step at a time.</p>
    </td>
    <td width="50%" valign="top">
      <picture>
        <source media="(prefers-color-scheme: dark)" srcset=".github/assets/screen-map-en-dark.png">
        <img alt="The knowledge map: seven stages with their subjects and projects in study order." src=".github/assets/screen-map-en-light.png" width="100%">
      </picture>
      <p><b>Navigate.</b> The knowledge map shows the whole path, what each subject needs and what it unlocks. Your progress lives in your browser: no account, no tracking.</p>
    </td>
  </tr>
</table>

## The curriculum

<picture>
  <source media="(prefers-color-scheme: dark)" srcset=".github/assets/curriculum-en-dark.png">
  <img alt="Learning path: 32 subjects and 14 capstone projects in six stages plus a final stage of projects, with the number of lessons of each one." src=".github/assets/curriculum-en-light.png" width="100%">
</picture>

<details>
<summary><b>All 32 subjects and 14 capstone projects, as text</b></summary>
<br>

| Stage | Subjects (lessons) |
|---|---|
| **Foundations** · 115 lessons | The Specialist's Toolkit (24) · Discrete Mathematics and Logic (22) · Linear Algebra (25) · Calculus and Mathematical Analysis (20) · Probability (24) |
| **Mathematics for learning** · 155 lessons | Statistics and Inference (27) · Mathematical Optimization (27) · Information Theory (19) · Algorithms and Computational Complexity (33) · Numerical Methods and Scientific Computing (26) · Classical and Symbolic Artificial Intelligence (23) |
| **Machine learning** · 95 lessons | Supervised Machine Learning (24) · Unsupervised Learning and Representation Learning (24) · Statistical Learning Theory (20) · Probabilistic Models and Bayesian Learning (27) |
| **Deep learning** · 144 lessons | Neural Networks and Deep Learning Foundations (22) · Computer Vision and Convolutional Networks (25) · Recurrent Networks, Sequences and Classical NLP (24) · Transformers (22) · Distributed Training and Inference (28) · Research Methodology and New Algorithms (23) |
| **Stochastic processes, quantitative finance, and causality** · 116 lessons | Time Series and Stochastic Processes (31) · Econometrics and Causal Inference (28) · Quantitative Finance and Market Modeling (30) · Scientific Simulation and Mathematical Modeling (27) |
| **Large models, agents, and reinforcement learning** · 224 lessons | Generative Models (28) · Foundation Models and Large Language Models (26) · Graph Machine Learning and Geometric Deep Learning (30) · Reinforcement Learning and Decision Theory (37) · Reasoning, Agents and Tool-Augmented Systems (31) · Multimodal AI and Robotics (33) · Interpretability, Robustness, Privacy and Security (39) |
| **Build from start to finish** · 120 lessons | Quantitative backtesting engine (9) · End-to-end causal study (9) · Volatility surface: from quotes to models (8) · Applied graph ML: from message passing to equivariant networks (8) · Tool-using agent with RAG on local models (9) · My own GPT from scratch (9) · A diffusion model from scratch (9) · Post-training an open LLM: LoRA, SFT, DPO and GRPO (8) · Continuous control agent with PPO and SAC in MuJoCo (8) · Own LLM inference engine (9) · Mechanistic interpretability of my own GPT (8) · AlphaZero from scratch (9) · A robot that learns by imitation (9) · Replicating a paper: compute-optimal scaling laws (8) |

</details>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset=".github/assets/outcomes-en-dark.png">
  <img alt="What you will build: train your own GPT and post-train it; program AlphaZero and robots that learn; build agents with tools and RAG on local models; create a diffusion model and look inside a transformer; design and validate quantitative strategies; measure causal effects and replicate a paper." src=".github/assets/outcomes-en-light.png" width="100%">
</picture>

## Quick start

The course is online at [learn.oryontechnology.com](https://learn.oryontechnology.com). To run it on your own machine, you need a recent Node.js (22.23.4 or later; CI uses 24) and npm.

```bash
git clone https://github.com/Guayamose/oryon-learn.git
cd oryon-learn
npm ci
npm run setup:pyodide   # downloads the Python runtime for the in-browser cells
npm run dev             # open http://localhost:4321
```

The language switch sits in the top right corner. The English edition lives under `/en/` and shares your progress with the Spanish one.

### Optional: the local GPU lab

1,495 cells in 566 lessons train real models with PyTorch. They run in a Jupyter server on your machine that listens only on `127.0.0.1` and requires a private token. Everything else works without it.

```bash
python -m venv .venv
.venv/bin/pip install -r labs/requirements.txt   # on Windows: .venv\Scripts\pip
# then install PyTorch for your GPU: https://pytorch.org/get-started/locally/
npm run lab                                      # prints a link: open it once to connect your browser
```

The lab was developed with NVIDIA GPUs and CUDA.

## Under the hood

<picture>
  <source media="(prefers-color-scheme: dark)" srcset=".github/assets/architecture-en-dark.png">
  <img alt="Architecture: in your browser, static lessons with Astro and MDX, interactive figures as React islands, Python in a Pyodide Web Worker and progress saved locally; optionally, a local Jupyter lab with PyTorch and CUDA connected by WebSocket and token." src=".github/assets/architecture-en-light.png" width="100%">
</picture>

```text
src/content/modules/     subject designs: objectives, concepts, prerequisites, exercises (JSON)
src/content/lessons/     969 lessons in Spanish (MDX), the source of truth
src/content/lessons-en/  969 lessons in English (MDX)
src/widgets/             interactive figures, one folder per lesson, plus the shared kit
src/components/          the platform: lesson page, exercises, code cells, knowledge map
scripts/                 validators, lesson QA, translation and README tooling
labs/                    requirements of the optional local lab
docs/                    authoring guides, widget kit, design system and notation
```

Quality is enforced by tools, not by hope: `npm run validate:curriculum` checks the 5,162 concepts and their prerequisites, `npm run validate:translations` compares every Spanish lesson with its English version, and `scripts/qa/check-lesson.mjs` runs every cell of a lesson in real Pyodide and screenshots its figures.

## Contributing

**Spotted a mistake?** Every lesson ends with a **Report an erratum** button that opens a GitHub form with the lesson already filled in. You can also [open one directly](https://github.com/Guayamose/oryon-learn/issues/new?template=errata.yml). A wrong sign, a number that does not match its source, an exercise that grades badly: errata are the most valuable contribution, because every fix reaches every reader.

The curriculum is complete, so pull requests are corrections: errata in the lessons, translation mistakes and platform bugs, always applied to both the Spanish and the English edition. If you think something is missing, [suggest it](https://github.com/Guayamose/oryon-learn/issues/new?template=suggestion.yml) instead of writing it: every suggestion is read.

To go further, read the [contributing guide](CONTRIBUTING.md). Please follow the [code of conduct](CODE_OF_CONDUCT.md), and report security issues privately as explained in [SECURITY.md](SECURITY.md). Changes are listed in the [changelog](CHANGELOG.md).

## License

- **Code**: [MIT](LICENSE).
- **Lessons and educational content**: [CC BY-NC-SA 4.0](LICENSE-CONTENT). Share and adapt them with attribution, for non-commercial purposes, under the same license.
- **The names and logos of Oryon and Oryon Learn** are not licensed.
- Third-party components keep their own licenses; see [NOTICE.md](NOTICE.md).

## Credits

Created by **Rafael Pradillo López-Ortúm** in collaboration with **Oryon**.

If you use Oryon Learn in your work, cite it with the metadata in [CITATION.cff](CITATION.cff) (GitHub shows a *Cite this repository* button).

<br>
<p align="center">
  <img alt="" src="public/brand/oryon-learn/oryon-isotipo-blue.svg" width="40">
</p>
