// Kit de widgets de Oryon Learn: importa todo desde '@/widgets/kit'.
// Referencia de uso en docs/WIDGET_KIT.md y ejemplos vivos en /guia/kit/.
export * from './Widget';
export * from './Plot';
export * from './Matrix';
export * from './Player';
export * from './Charts';
export * from './math';
export * from './theme';
export * from './layout';
export * from './format';
export { Tex, RichText } from '@/components/math/Tex';
// Scene3D se importa aparte ('@/widgets/kit/Scene3D') para no cargar three.js en widgets 2D.
