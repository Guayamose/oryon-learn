// Macros KaTeX compartidas por todo el contenido (MDX y componentes React).
// Son la notación oficial de la plataforma: ver docs/NOTATION.md (y las páginas src/content/guide*/notation.md) antes de añadir o cambiar una.

export const KATEX_MACROS = {
  // conjuntos numéricos
  '\\R': '\\mathbb{R}',
  '\\N': '\\mathbb{N}',
  '\\Z': '\\mathbb{Z}',
  '\\Q': '\\mathbb{Q}',
  '\\C': '\\mathbb{C}',

  // vectores, matrices y tensores (negrita, minúscula para vectores, mayúscula para matrices)
  '\\vb': '\\boldsymbol{#1}',
  '\\mat': '\\boldsymbol{#1}',
  '\\T': '^{\\top}',
  '\\inv': '^{-1}',
  '\\pinv': '^{+}',
  '\\norm': '\\left\\lVert #1 \\right\\rVert',
  '\\abs': '\\left\\lvert #1 \\right\\rvert',
  '\\inner': '\\left\\langle #1, #2 \\right\\rangle',
  '\\tr': '\\operatorname{tr}',
  '\\rank': '\\operatorname{rank}',
  '\\diag': '\\operatorname{diag}',
  '\\spn': '\\operatorname{span}',
  '\\nullsp': '\\operatorname{null}',
  '\\col': '\\operatorname{col}',
  '\\row': '\\operatorname{row}',
  '\\proj': '\\operatorname{proj}',
  '\\vecop': '\\operatorname{vec}',
  '\\sgn': '\\operatorname{sgn}',

  // cálculo y optimización
  '\\dd': '\\mathop{}\\!\\mathrm{d}',
  '\\pd': '\\frac{\\partial #1}{\\partial #2}',
  '\\grad': '\\nabla',
  '\\hess': '\\nabla^2',
  '\\argmin': '\\operatorname*{arg\\,min}',
  '\\argmax': '\\operatorname*{arg\\,max}',
  '\\dom': '\\operatorname{dom}',

  // probabilidad y estadística
  '\\Pr': '\\mathbb{P}',
  '\\E': '\\mathbb{E}',
  '\\Var': '\\operatorname{Var}',
  '\\Cov': '\\operatorname{Cov}',
  '\\Corr': '\\operatorname{Corr}',
  '\\Normal': '\\mathcal{N}',
  '\\Bern': '\\operatorname{Bern}',
  '\\Bin': '\\operatorname{Bin}',
  '\\Unif': '\\operatorname{Unif}',
  '\\Pois': '\\operatorname{Pois}',
  '\\iid': '\\overset{\\text{iid}}{\\sim}',
  '\\indep': '\\perp\\!\\!\\!\\perp',
  '\\given': '\\mid',
  '\\ind': '\\mathbb{1}',

  // teoría de la información y ML
  '\\KL': '\\operatorname{KL}',
  '\\Ent': '\\operatorname{H}',
  '\\softmax': '\\operatorname{softmax}',
  '\\relu': '\\operatorname{ReLU}',
  '\\sigmoid': '\\sigma',
  '\\Loss': '\\mathcal{L}',
  '\\Data': '\\mathcal{D}',
  '\\Hyp': '\\mathcal{H}',
  '\\bigO': '\\mathcal{O}',
  '\\eps': '\\varepsilon',
};
