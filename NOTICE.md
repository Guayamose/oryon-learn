# Notice

Oryon Learn is a personal project by Rafael Pradillo López-Ortúm, made in collaboration with Oryon.

Copyright (c) 2026 Rafael Pradillo López-Ortúm.

The repository mixes material under different terms. This file explains which license applies to each part.

| Part | Terms | Text |
|---|---|---|
| Source code | MIT | [LICENSE](LICENSE) |
| Educational content | CC BY-NC-SA 4.0 | [LICENSE-CONTENT](LICENSE-CONTENT) |
| Oryon names, logos and brand assets | Reserved, not licensed | This file |
| Third-party components | Their own license | Listed below |

## Source code (MIT)

Everything that is not listed in the other sections is source code licensed under the [MIT License](LICENSE). This includes the platform (`src/components/`, `src/layouts/`, `src/pages/`, `src/lib/` except `src/lib/brand/`, `src/styles/`, `src/data/`), the code of the interactives and of the widget kit in `src/widgets/`, `scripts/`, `tests/`, `labs/`, `docs/`, the configuration files and the source code files (for example `.py` or `.mjs`) stored in `public/`.

## Educational content (CC BY-NC-SA 4.0)

The educational content is licensed under the [Creative Commons Attribution-NonCommercial-ShareAlike 4.0 International License](LICENSE-CONTENT):

- Everything in `src/content/`: the lessons in Spanish (`lessons/`) and in English (`lessons-en/`), the designs of the topics and capstone projects (`modules/`, `modules-en/`) and the guides (`guide/`, `guide-en/`).
- The figures, images, audio, video and data created for the lessons, such as the non-code files in `public/figures/`, `public/data/`, `public/downloads/`, `public/labs/` and `src/widgets/` (for example `.svg`, `.png`, `.jpg`, `.wav`, `.mp4`, `.json`, `.jsonl` and checkpoints trained for a lesson).

Suggested attribution: "Oryon Learn" by Rafael Pradillo López-Ortúm, https://github.com/Guayamose/oryon-learn, licensed under CC BY-NC-SA 4.0.

## Reserved brand: Oryon and Oryon Learn

The names "Oryon" and "Oryon Learn", their logos and the following files are reserved brand assets. They are not licensed under MIT or under CC BY-NC-SA 4.0, and all rights are reserved:

- `public/brand/` (logos, app icons and brand art).
- `src/lib/brand/` (including the particle wave, which comes from the Oryon Design Kit).
- `public/favicon.svg` (the Oryon Learn logo).

The MIT License of the code grants no rights over these names or logos, even where code displays or generates them (for example `scripts/brand/`). If you publish a fork or a derived work, replace the names and logos and do not present it as Oryon Learn or as endorsed by Oryon. You may still say truthfully that your work is based on Oryon Learn.

## Third-party components

These components keep their own license, whose text is stored next to them. This list comes from a search of the repository for license and attribution files; it is not an exhaustive inventory of every derived file.

| Path | Component | License | License text |
|---|---|---|---|
| `vendor/pyodide/numpoly-1.3.9+oryon1-*.whl` | numpoly 1.3.9 (Jonathan Feinberg), built for Pyodide with the local patch `numpoly-wasm.patch` | BSD-2-Clause | `vendor/pyodide/numpoly-LICENSE.txt` |
| `vendor/pyodide/pyamg-5.4.1-*.whl` | PyAMG 5.4.1 (PyAMG Developers), built for Pyodide | MIT | `vendor/pyodide/pyamg-LICENSE.txt` |
| `src/widgets/m22/l13/mujoco-3.8.1/` (`mujoco.js`, `mujoco.wasm`, `mujoco.d.ts`) | MuJoCo WebAssembly bindings, `@mujoco/mujoco` 3.8.1 (Google DeepMind). `mujoco.js` was modified, see `ORYON_PATCHES.md` | Apache-2.0 | `src/widgets/m22/l13/mujoco-3.8.1/LICENSE.txt` |
| `src/widgets/m22/l13/mujoco-3.8.1/hopper.xml` | Hopper model from Gymnasium v1.4.0 (OpenAI, Farama Foundation) | MIT | `src/widgets/m22/l13/mujoco-3.8.1/LICENSE-GYMNASIUM.txt` |
| `src/widgets/m22/l13/mujoco-3.6.0.tgz` | npm package `@mujoco/mujoco` 3.6.0 (Google DeepMind) | Apache-2.0 | Same text as `src/widgets/m22/l13/mujoco-3.8.1/LICENSE.txt` |
| `src/widgets/m20/l04/vendor/` (`tiktoken_bg.js`, `tiktoken_bg.wasm`, `gpt2.json`, `cl100k_base.json`) | tiktoken 1.0.22 (JavaScript and WebAssembly port), with the GPT-2 and cl100k_base ranks | MIT | `src/widgets/m20/l04/vendor/LICENSE-tiktoken.txt` |
| `src/widgets/m20/l04/vendor/sentencepiece-browser.mjs` | `@sctg/sentencepiece-js` 1.3.3, modified as described in `VENDOR.md` | Apache-2.0 | `src/widgets/m20/l04/vendor/LICENSE-sentencepiece.txt` |
| `src/widgets/m19/l07/ladder-level-*.png` | Samples published in the Ladder VAE repository by Andrea Dittadi (`ladder-vae-pytorch`, CelebA 64x64) | MIT | `src/widgets/m19/l07/LADDER_LICENSE.txt` |
| `src/widgets/m19/l10/stylegan-assets/` | Images generated with the official pretrained StyleGAN2-ADA CIFAR-10 checkpoint (NVIDIA) | NVIDIA Source Code License for StyleGAN2-ADA (non-commercial) | `src/widgets/m19/l10/STYLEGAN-LICENSE.txt` |
| `src/widgets/m25/l28/wordnet_animal.json` | Data derived from WordNet 3.0 (Princeton University) | WordNet 3.0 license | `src/widgets/m25/l28/wordnet_LICENSE.txt` |
| `src/widgets/m30/l14/` (`metaothello_model.py` and the data computed with the MetaOthello weights) | MetaOthello (Aviral Chawla and Galen Hall); its model code is adapted from minGPT | MIT | `src/widgets/m30/l14/METAOTHELLO-LICENSE.txt` |
| `public/data/p13/l09/smolvla_lora_2000.safetensors` and its metadata | LoRA adaptation of SmolVLA base (LeRobot, Hugging Face). The base model is not included | Apache-2.0 | `public/data/p13/l09/SMOLVLA_LICENSE.txt`, see also `SMOLVLA_ATTRIBUTION.md` |

Other data in `public/data/` and in `src/widgets/` that is derived from third-party models or datasets (outputs of pretrained models, fine-tuned adapters, samples from public datasets) keeps the license and terms of its origin. Check the license or attribution file of its folder, if there is one, and the sources cited by the lesson that uses it.

### Not stored in the repository

- **npm dependencies** declared in `package.json` keep their own licenses. Some are bundled into the built site, for example KaTeX (MIT) and the Inter, Inter Tight, JetBrains Mono and Source Serif 4 fonts from Fontsource (SIL Open Font License 1.1).
- **Pyodide**, downloaded by `npm run setup:pyodide` from the Pyodide releases (Mozilla Public License 2.0), and the extra wheels that the same command downloads from PyPI, each under its own license.
- **Python packages of the local lab** (`labs/requirements.txt`), and the models and datasets that lab cells download (for example from Hugging Face). They are not distributed with this repository; their own licenses apply when you download them.
