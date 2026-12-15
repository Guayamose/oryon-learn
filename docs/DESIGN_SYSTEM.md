# Design system

The visual identity of Oryon Learn follows the **Oryon Design Kit 1.3** (the Oryon and Oryon Flow family): blue #1478D5, offblack #141314 and white; Inter Tight for headlines at a moderate weight, Inter for the interface and JetBrains Mono for labels and data; generous whitespace, thin lines and the Flow particle wave as a signature. Lesson reading draws on Distill.pub for typography, figures woven into the text and margin notes, and on Brilliant for interactive feedback. Prepare concepts and controls before exploration, following [CONTENT_GUIDE.md](CONTENT_GUIDE.md#editorial-standard). The bar: every screen should be publishable as it is.

The names Oryon and Oryon Learn, their logos and the files in `public/brand/`, `src/lib/brand/` and `public/favicon.svg` are reserved brand assets. They are not covered by the code or content licenses, and a fork must replace them: see [NOTICE.md](../NOTICE.md).

Related guides: [WIDGET_KIT.md](WIDGET_KIT.md) (components for interactives), [NOTATION.md](NOTATION.md) (notation and the colors of mathematical objects), [CONTENT_GUIDE.md](CONTENT_GUIDE.md) (writing lessons), [CURRICULUM_GUIDE.md](CURRICULUM_GUIDE.md) (subjects and lesson designs) and [AGENTS.md](../AGENTS.md) at the repository root.

## Identity

- **Logo:** Oryon Learn is built like Oryon Flow. The original Oryon signature (the isotype and the letters R, Y, O, N, unmodified) is followed by the product word LEARN in blue, drawn with the geometry of FLOW: the L of FLOW, an E derived from the F that keeps the angled cut of its middle bar, a new A with the optical weight and flat terminals of the W, and the R and N of the Oryon signature. The geometry lives in `src/lib/brand/oryon-learn.ts`. `node scripts/brand/build-oryon-learn.mjs` regenerates the SVG and PNG files in `public/brand/oryon-learn/` (horizontal and compact lockups in five colorways: offblack and blue, white and blue, offblack, white, and blue; plus the isotype and the app icons) and `public/favicon.svg`.
- **Header:** the horizontal lockup, offblack and blue in light mode and white and blue in dark mode; on narrow screens, only the isotype (`src/components/layout/Logo.astro`).
- **Particle wave:** `src/components/brand/ParticleWave.astro` mounts `src/lib/brand/flow-hero.js`, a copy of the Design Kit hero in which the site's "system" theme follows `prefers-color-scheme`. It is used on the home page, faded toward the text so that it does not compete with reading. It stops under `prefers-reduced-motion`, and without WebGL a static frame (`public/brand/art/flow-hero-wave.png`) stays in place.
- **One blue:** curriculum blocks have no color of their own (every `--block-*` token resolves to `--brand`). Blue marks what matters: the primary action, projects, what a module needs on the map, your progress.
- **Contrast:** the brand blue (`--brand`, 4.49:1 on white) is for surfaces, strokes, dots and buttons. Small blue text (labels, stage numbers, project codes) uses `--accent`, the dark blue of the kit, at 6.1:1 on white; in dark mode `--accent` is a light blue at 7.4:1 on the background.
- **Content status:** availability is computed from the lessons on disk (`src/lib/curriculum.ts`). A lesson is available when its Spanish MDX has `status: completa`; on the English site it also needs an English edition with `status: completa`. The home page labels each module of the itinerary as available, partly ready ("N of M ready") or in preparation, and counts the available lessons. Module pages, the map and its module panel mark the lessons that are not available yet. A lesson that has no text shows its design from the subject JSON (`src/components/lesson/LessonSpecPreview.astro`); on the English site, a lesson that exists only in Spanish links to the Spanish version. Course copy addresses the reader directly ("tú" in Spanish, "you" in English), never as "the user", and leaves availability to these indicators.
- **One ordering:** the stages of the itinerary (home page, map, breadcrumbs, progress). Blocks (0 to VII, plus P for projects, in `src/data/blocks.ts`) are internal data only. Module numbers are fixed identifiers (URLs, references between lessons and saved progress use them) and do not follow the study order.

## Principles

1. **Content rules.** Nothing decorative: every color, line or animation encodes something.
2. **Explain visual and formal representations together.** A figure supports the text and has an understandable textual alternative.
3. **Prepared exploration.** Explain controls and relevant behavior before the reader manipulates a parameter and sees its effect.
4. **Visual quiet.** Recessive grids and axes, thin marks, plenty of whitespace. The only "loud" things are the data and the object under study.
5. **Light and dark are both first class.** Everything is designed and checked in both themes.

## Tokens (`src/styles/tokens.css`)

Never write hexadecimal colors in components, widgets or MDX. Use tokens. Most color tokens have their own value in dark mode, validated against the dark surface; dark values apply under `prefers-color-scheme: dark` (unless the reader forces light mode) and under `:root[data-theme='dark']`.

| Group | Tokens |
|---|---|
| Surfaces | `--bg`, `--surface`, `--surface-2`, `--surface-3`, `--surface-sunken`, `--overlay` |
| Ink | `--ink`, `--ink-2`, `--ink-3`, `--ink-muted`, `--ink-inverse` |
| Lines | `--line`, `--line-strong`, `--grid`, `--axis` |
| Brand | `--brand` (#1478D5), `--brand-dark`, `--brand-deep`, `--brand-light`, `--brand-soft` |
| Interface accent | `--accent` (dark blue, readable as small text), `--accent-strong`, `--accent-hover`, `--accent-soft`, `--accent-softer`, `--on-accent` (text on accent fills), `--focus-ring` (a `box-shadow` value) |
| Visualization canvas | `--viz-surface`, `--viz-grid`, `--viz-axis`, `--viz-text`, `--viz-area-opacity` (0.1) |
| Categorical (identity) | `--viz-1` to `--viz-8` (blue, orange, aqua, yellow, magenta, green, violet, red) |
| Sequential (magnitude) | `--seq-100` to `--seq-700` (blue). In both themes `--seq-100` has the least contrast with the background: light to dark in light mode, dark to light in dark mode. |
| Diverging (sign) | `--div-neg` (blue), `--div-mid` (gray), `--div-pos` (red) |
| Status | `--status-good`, `--status-warning`, `--status-serious`, `--status-critical`, `--success-ink`, `--danger-ink` |
| Lesson boxes | `--callout-definition`, `--callout-theorem`, `--callout-proof`, `--callout-intuition`, `--callout-warning`, `--callout-example`, `--callout-connection`, `--callout-note` |
| Curriculum blocks | `--block-b0` to `--block-b7`, `--block-bp` (all equal to `--brand`) |
| Syntax | `--syn-keyword`, `--syn-string`, `--syn-number`, `--syn-comment`, `--syn-function`, `--syn-variable`, `--syn-type`, `--syn-operator` |
| Font families | `--font-display` (headlines), `--font-sans` (interface and figures), `--font-prose` (lesson reading), `--font-serif`, `--font-mono` (code and labels) |
| Type scale | `--text-xs` (0.75rem), `--text-sm`, `--text-base`, `--text-md`, `--text-prose` (1.375rem, 22 px), `--text-lg`, `--text-xl`, `--text-2xl` to `--text-5xl` (3.75rem) |
| Line height and weight | `--leading-tight` (1.2), `--leading-snug` (1.4), `--leading-normal` (1.55), `--leading-prose` (1.72); `--weight-display` (450), `--weight-heading` (560) |
| Spacing | `--s-1`, `--s-2`, `--s-3`, `--s-4`, `--s-5`, `--s-6`, `--s-8`, `--s-10`, `--s-12`, `--s-16`, `--s-20`, `--s-24`: `--s-N` is N x 4 px |
| Page geometry | `--measure` (42rem), `--margin-col` (15rem), `--gutter` (2.5rem), `--sidebar` (17.5rem), `--header-h` (3.5rem), `--page-max` (88rem) |
| Radii | `--r-xs` (4 px), `--r-sm` (6 px), `--r-md` (8 px), `--r-lg` (12 px), `--r-xl` (16 px), `--r-pill` |
| Shadows | `--shadow-1`, `--shadow-2`, `--shadow-3` |
| Motion | `--dur-1` to `--dur-4` (120, 200, 320 and 520 ms), `--ease-out`, `--ease-in-out`, `--ease-spring`. Under `prefers-reduced-motion` the durations drop to 0 ms. |

Canvas and WebGL do not understand `var()`: use `useThemeTokens()` from the widget kit, which returns the resolved colors of the current theme.

## Color in visualizations (required)

- **Categorical** means identity. Colors are assigned in a fixed order (`--viz-1`, `--viz-2`, ...), never cyclically. More than 8 series is a design error: group the rest into "other" or use small multiples. In scatter plots, where any two colors can touch, use at most 3 groups.
- **Sequential** means magnitude: a single hue from light to dark (`--seq-*`). Never a rainbow.
- **Diverging** means sign with respect to a reference: blue and red with a neutral gray in the middle.
- **Status** colors only when color means good or bad, and always together with an icon and text.
- Text never takes the color of its series: labels and values go in ink (`--ink`, `--ink-2`), with a color mark next to them.
- A legend whenever there are 2 or more series; direct labels in moderation.
- One vertical axis per chart (no dual axes).
- Marks: 2 px lines; dots with a radius of at least 4 and a 2 px ring in the surface color; areas at about 10 to 15% opacity; bars at most 24 px wide with a 4 px rounded corner at the data end; a solid 1 px grid.

## Typography

- Headlines: Inter Tight (`--font-display`). Page titles (`h1`) use `--weight-display` (450); `h2` to `h4` default to `--weight-heading` (560), and lesson prose uses 520 for `h2`, 560 for `h3` and 600 for `h4`.
- Interface, figures and exercise controls: Inter (`--font-sans`).
- Lesson reading text uses `--font-prose`, currently Source Serif 4 at 22 px (`--text-prose`) with a line height of 1.72 (`--leading-prose`). The lesson lede and exercise prompts use it too. Setting this token to `var(--font-sans)` switches every lesson to Inter.
- Technical labels (`.eyebrow`): JetBrains Mono in spaced capitals. Numbers and data: JetBrains Mono.
- Code: JetBrains Mono, without ligatures, so that `->` or `!=` look and copy exactly as written.
- Mathematics: KaTeX, with the macros in [NOTATION.md](NOTATION.md).

## Lesson layout

- Lessons center the reading column in the available space and set a local `--measure` of 48.75rem. Notes appear in the text. The introduction and top-level `wide` and `full` figures can use up to 62.5rem. Objectives and prerequisites sit side by side when the article has at least 50rem available.
- The lesson bar stays below the site header. Its contents button opens the current section list, with a second tab for all lessons in the module. At 64rem and above the index occupies its own column. On narrower screens it has a separate view that preserves the reading position.
- Check that both bars clear the destination of a section link, keyboard navigation works, and the index leaves text and interactive controls visible on desktop. Check that closing the mobile index restores focus and reading position.

## Interactives

- A common frame (`<Widget>`): canvas, control panel (on the side or below), live readouts, and a footer with a hint and Reset. Details in [WIDGET_KIT.md](WIDGET_KIT.md).
- Control labels name the mathematical symbol ("Learning rate $\eta$").
- Immediate response, with no "compute" button, except for expensive computations.
- Keyboard accessible: draggable points accept arrow keys, and controls are native elements.
- They work from 360 px wide.
- Deterministic: randomness with a seed (`rng(seed)`), with a "New samples" button where it makes sense.

## Motion

Short animations (120 to 520 ms, `--dur-1` to `--dur-4`) with `--ease-out`. Changes of mathematical state (for example, applying a matrix) are animated with `useTween` so that the eye can follow the transformation. Apart from the two ambient signatures, the home page particle wave and the particles along the itinerary line of the map (both still under `prefers-reduced-motion`), nothing moves on its own indefinitely; simulations run only after the reader starts them.

## Home page, itinerary and map

- **Itinerary:** `src/data/itinerary.ts` defines the stages; `src/lib/itinerary.ts` inserts each project right after the last module or project it requires and computes the direct prerequisites between modules. The home page, the map, the breadcrumbs of each module and the progress page use it.
- **Home page:** short. At the top, the particle wave, a short headline, a supporting line and the primary action (start, or continue where you left off). Below: what the course is, what you will be able to do on your own at the end (each point links to its projects), how you learn, and the itinerary as an index: number, title, size, status (available, how many lessons are ready, in preparation) and your progress.
- **Module page:** title and central question; figures (lessons, duration, concepts, available, completed by you) with the actions start or continue, view on the map, and what you need to get there; where it fits (direct prerequisites only); overview and why it matters; lessons in compact rows; capstone project; diagnostic questions and references.
- **Map:** one column per stage, with short one-line names (`SHORT_TITLES` in `src/data/itinerary.ts`; the full title goes in the module panel). At rest, a single line runs through the itinerary in order, with particles moving along it and the completed stretch in blue. Pointing at a module shows only its direct dependencies, drawn above everything with a halo in the background color (blue for what it needs, ink for what it unlocks), and tints its predecessors and successors. On a desktop screen the whole map fits in the window, with the legend in the free space at the bottom left. Clicking a module opens its panel below the map, at full width, and the page scrolls to it. The panel goes from essential to detailed: title and central question; four figures (lessons, duration, available, completed by you) with the start or continue action; where it fits (what it needs, the module and what it unlocks, all navigable); overview and why it matters (trimmed, with "Read more"); its lessons in columns; and its capstone project. Esc, the close button or a click on empty space closes it and returns to the map. On narrow screens the map scrolls horizontally. A second tab plans the route to a goal (a concept, a lesson or a module) and draws it on the same map.
