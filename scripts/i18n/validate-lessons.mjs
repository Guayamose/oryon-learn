#!/usr/bin/env node
/** Compare translated MDX with its published Spanish source without running it. */
import { readFile, readdir, rename, unlink, writeFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { unified } from 'unified';
import remarkParse from 'remark-parse';
import remarkMdx from 'remark-mdx';
import remarkMath from 'remark-math';
import { readLessonFrontmatter as header } from './frontmatter.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const sourceRoot = path.join(root, 'src/content/lessons');
const englishRoot = path.join(root, 'src/content/lessons-en');
// Lessons excluded from the translation checks (none at the moment).
const paused = new Set();
const processor = unified().use(remarkParse).use(remarkMdx).use(remarkMath);
const unchangedStrings = new Set([
  'id', 'to', 'href', 'src', 'runtime', 'answer', 'correct', 'starter',
  'initialCode', 'code', 'test', 'tests', 'validation', 'pattern', 'language',
]);
const proseAttributes = new Set([
  'title', 'caption', 'question', 'prompt', 'options', 'optionNotes', 'explanation', 'hints',
  'solution', 'label', 'description', 'alt', 'aria-label', 'steps', 'statement', 'setup',
  'conclusion', 'commonMistakes',
]);
const ignoredLocationKeys = new Set(['start', 'end', 'loc', 'range', 'raw', 'comments', 'tokens']);
const spanishWords = new Set('al como con cuando de del el ella en entre era es esa esta este hacia la las lo los más nos para pero por que qué se si sin sobre son su sus un una'.split(' '));
const englishWords = new Set('a an and are as at be both by can each for from has have in into is it of on only or that the their then these this to was were which will with'.split(' '));

function normalizeUrl(url) {
  return url?.replace(/^\/en(?=\/)/, '') ?? url;
}

function normalizeMath(value) {
  // Labels inside formulas are prose; the rest of each expression is mathematical notation.
  return value.replace(/\\text\{[^{}]*\}/g, '\\text{LABEL}').replace(/\s+/g, ' ').trim();
}

function spanishText(value) {
  if (typeof value !== 'string') return null;
  const text = value.replace(/\s+/g, ' ').trim();
  const words = text.match(/\b(?:el|la|los|las|una|para|que|del|con|por|entre|cuando|como|de|en|es|son|un)\b/gi) ?? [];
  return text.length >= 45 && words.length >= 3 ? text : null;
}

function likelySpanish(value) {
  const words = value.toLowerCase().match(/\p{L}+/gu) ?? [];
  if (words.length < 16) return false;
  const spanish = words.filter((word) => spanishWords.has(word)).length;
  const english = words.filter((word) => englishWords.has(word)).length;
  return spanish >= 7 && spanish / words.length >= 0.23 && english <= 1;
}

function attributeStrings(value, output) {
  if (!value || typeof value !== 'object') {
    const text = spanishText(value);
    if (text) output.push(text);
    return;
  }
  if (Array.isArray(value)) return value.forEach((child) => attributeStrings(child, output));
  if (value.type === 'Literal' && typeof value.value === 'string') attributeStrings(value.value, output);
  if (value.type === 'TemplateElement') attributeStrings(value.value?.raw, output);
  for (const [key, child] of Object.entries(value)) {
    if (!ignoredLocationKeys.has(key) && key !== 'value') attributeStrings(child, output);
  }
}

function canonicalEstree(node, preserveStrings, mathStrings = false) {
  if (Array.isArray(node)) return node.map((child) => canonicalEstree(child, preserveStrings, mathStrings));
  if (!node || typeof node !== 'object') return node;
  if (mathStrings && node.type === 'Literal' && typeof node.value === 'string') {
    return { type: 'Literal', value: normalizeMath(node.value) };
  }
  if (mathStrings && node.type === 'TemplateElement') {
    return { type: 'TemplateElement', tail: node.tail, value: normalizeMath(node.value.raw) };
  }
  if (node.type === 'Literal' && typeof node.value === 'string' && !preserveStrings) {
    return { type: 'Literal', value: '<translated text>' };
  }
  if (node.type === 'TemplateElement' && !preserveStrings) {
    return { type: 'TemplateElement', tail: node.tail, value: '<translated text>' };
  }
  const out = {};
  for (const key of Object.keys(node).sort()) {
    if (ignoredLocationKeys.has(key)) continue;
    const isObjectKey = node.type === 'Property' && key === 'key' && !node.computed;
    const isTexValue = node.type === 'Property' && key === 'value' &&
      (node.key?.name === 'tex' || node.key?.value === 'tex');
    out[key] = canonicalEstree(node[key], preserveStrings || isObjectKey || isTexValue, mathStrings || isTexValue);
  }
  return out;
}

const localizedP11Figures = new Map([
  ['/figures/p11/l08-ablacion-media-en.svg', '/figures/p11/l08-ablacion-media.svg'],
  ['/figures/p11/l08-suma-modular-en.svg', '/figures/p11/l08-suma-modular.svg'],
]);

function attributeValue(attribute, componentName, lessonId, translated) {
  const preserve = unchangedStrings.has(attribute.name) || (componentName === 'CodeExercise' && attribute.name === 'solution');
  if (typeof attribute.value === 'string') {
    if (translated && lessonId === 'p11-l08' && componentName === 'img' && attribute.name === 'src') {
      return localizedP11Figures.get(attribute.value) ?? normalizeUrl(attribute.value);
    }
    return preserve ? normalizeUrl(attribute.value) : '<translated text>';
  }
  if (attribute.value === null) return null;
  const expression = attribute.value?.data?.estree;
  if (!expression) return attribute.value?.value ?? null;
  return canonicalEstree(expression, preserve);
}

function extract(source, translated = false) {
  const frontmatter = header(source);
  const tree = processor.parse(frontmatter.body);
  const result = {
    frontmatter, headings: [], components: [], blocks: [], math: [], links: [], inlineCode: [],
    sections: [{ words: 0 }], prose: [], attributeProse: [],
  };
  function attributeMath(value) {
    if (!value || typeof value !== 'object') {
      if (typeof value === 'string') {
        // Inline code can contain literal dollar signs (e.g. `banana$`), not math delimiters.
        const prose = value.replace(/(`+)((?:[^`\n]|`(?!\1))*?)\1/g, (_span, _delimiter, code) => {
          result.inlineCode.push(code);
          return '';
        });
        for (const match of prose.matchAll(/(?<!\\)\$\$?([^$\n]+?)\$\$?/g)) result.math.push(normalizeMath(match[1]));
      }
      return;
    }
    if (Array.isArray(value)) return value.forEach(attributeMath);
    if (value.type === 'Literal' && typeof value.value === 'string') attributeMath(value.value);
    if (value.type === 'TemplateElement') attributeMath(value.value?.raw);
    for (const [key, child] of Object.entries(value)) {
      if (!ignoredLocationKeys.has(key) && key !== 'value') attributeMath(child);
    }
  }
  function walk(node) {
    if (node.type === 'heading') {
      result.headings.push(node.depth);
      result.sections.push({ words: 0 });
    }
    if (node.type === 'text') {
      result.sections.at(-1).words += (node.value.match(/\p{L}+/gu) ?? []).length;
      const text = spanishText(node.value);
      if (text && text.length >= 100) result.prose.push(text);
    }
    if (node.type === 'math' || node.type === 'inlineMath') result.math.push(normalizeMath(node.value));
    if (node.type === 'inlineCode') result.inlineCode.push(node.value);
    if (node.type === 'link' || node.type === 'image' || node.type === 'definition') result.links.push(normalizeUrl(node.url));
    if (node.type === 'mdxjsEsm') result.blocks.push({ type: 'import', value: node.value.replace(/\r\n/g, '\n').trim() });
    if (node.type === 'code') {
      const meta = (node.meta ?? '').replace(/\btitle=(?:"[^"]*"|'[^']*'|\S+)/g, '').trim().replace(/\s+/g, ' ');
      result.blocks.push({ type: 'code', lang: node.lang, meta, value: node.value.replace(/\r\n/g, '\n') });
    }
    if (node.type === 'mdxJsxFlowElement' || node.type === 'mdxJsxTextElement') {
      for (const attr of node.attributes) {
        if (typeof attr.value === 'string') attributeMath(attr.value);
        else if (attr.value?.data?.estree) attributeMath(attr.value.data.estree);
        if (proseAttributes.has(attr.name) && !(node.name === 'CodeExercise' && attr.name === 'solution')) {
          attributeStrings(typeof attr.value === 'string' ? attr.value : attr.value?.data?.estree, result.attributeProse);
        }
      }
      const attributes = node.attributes
        .filter((attr) => !(attr.name === 'locale' && attr.value === 'en'))
        .map((attr) => ({ name: attr.name, value: attributeValue(attr, node.name, frontmatter.lesson, translated) }))
        .sort((a, b) => String(a.name).localeCompare(String(b.name)));
      result.components.push({ name: node.name, attributes });
    }
    for (const child of node.children ?? []) walk(child);
  }
  walk(tree);
  return result;
}

function sorted(values) {
  return [...values].sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)));
}

function changed(issues, label, original, translated) {
  if (JSON.stringify(original) !== JSON.stringify(translated)) {
    const first = original.findIndex((item, index) => JSON.stringify(item) !== JSON.stringify(translated[index]));
    const location = first >= 0 ? ` Primera diferencia en posición ${first + 1}.` : '';
    let detail = '';
    if (first >= 0 && original[first]?.attributes && translated[first]?.attributes) {
      const before = original[first];
      const after = translated[first];
      const names = new Set([...before.attributes.map((item) => item.name), ...after.attributes.map((item) => item.name)]);
      const changedNames = [...names].filter((name) =>
        JSON.stringify(before.attributes.find((item) => item.name === name)) !==
        JSON.stringify(after.attributes.find((item) => item.name === name)),
      );
      detail = ` Componente ${before.name}${changedNames.length ? `, atributos ${changedNames.join(', ')}` : ''}.`;
    }
    issues.push(`${label}: original ${original.length}, traducción ${translated.length}.${location}${detail}`);
  }
}

function numberTokens(source) {
  return source.match(/(?<![\p{L}\p{N}])[-+−]?(?:\d{1,3}(?:[ \u00a0\u2009\u202f]\d{3})+(?!\d)(?:[.,]\d+)?|\d+(?:[.,]\d+)*)(?:[eE][+-]?\d+)?\s*%?/gu) ?? [];
}

function numberText(value) {
  return value.replace(/[\s%]/g, '').replace(/^\+/, '').replace(/^−/, '-').toLowerCase();
}

function numericValue(value, locale) {
  const text = numberText(value);
  const [mantissa, exponent] = text.split('e');
  const comma = mantissa.lastIndexOf(',');
  const dot = mantissa.lastIndexOf('.');
  let decimal = '';
  if (comma >= 0 && dot >= 0) {
    decimal = comma > dot ? ',' : '.';
  } else {
    const separator = comma >= 0 ? ',' : dot >= 0 ? '.' : '';
    const parts = separator ? mantissa.split(separator) : [mantissa];
    const grouped = parts.length > 2 && parts.slice(1).every((part) => part.length === 3);
    const localeGrouping = parts.length === 2 && parts[1].length === 3 &&
      ((locale === 'es' && separator === '.') || (locale === 'en' && separator === ','));
    if (separator && !grouped && !localeGrouping) decimal = separator;
  }
  const integerAndFraction = decimal
    ? mantissa.replace(decimal === ',' ? /\./g : /,/g, '').replace(decimal, '.')
    : mantissa.replace(/[.,]/g, '');
  const normalized = exponent === undefined ? integerAndFraction : `${integerAndFraction}e${exponent}`;
  const result = Number(normalized);
  return Number.isFinite(result) ? String(result) : normalized;
}

export function compareLessons(originalText, translatedText) {
  const original = extract(originalText);
  const translated = extract(translatedText, true);
  const errors = [];
  const warnings = [];
  if (original.frontmatter.lesson !== translated.frontmatter.lesson) errors.push('El ID de lección ha cambiado.');
  if (original.frontmatter.status !== 'completa') errors.push('La lección original no está completa.');
  if (translated.frontmatter.status !== 'completa') errors.push('La traducción no tiene status completa.');
  changed(errors, 'Jerarquía de secciones modificada', original.headings, translated.headings);
  changed(errors, 'Componentes, ejercicios o atributos funcionales modificados', original.components, translated.components);
  changed(errors, 'Imports o bloques de código modificados', original.blocks, translated.blocks);
  changed(errors, 'Fórmulas modificadas', sorted(original.math), sorted(translated.math));
  changed(errors, 'Enlaces o recursos modificados', sorted(original.links), sorted(translated.links));
  changed(warnings, 'Fragmentos de código en línea modificados; revisar', sorted(original.inlineCode), sorted(translated.inlineCode));
  if (original.sections.length === translated.sections.length) {
    original.sections.forEach(({ words }, index) => {
      if (words >= 80 && translated.sections[index].words < words * 0.6) {
        warnings.push(`Revisar sección ${index}: el texto traducido es mucho más breve (${translated.sections[index].words} frente a ${words} palabras).`);
      }
    });
  }
  const unchanged = new Set(translated.prose);
  const repeated = original.prose.filter((text) => unchanged.has(text));
  const unchangedAttributes = new Set(translated.attributeProse);
  const repeatedAttributes = original.attributeProse.filter((text) => unchangedAttributes.has(text));
  const untranslated = repeated.length + repeatedAttributes.length;
  if (untranslated) {
    const detail = `Revisar texto en español sin traducir: ${repeated.length} fragmentos de prosa y ${repeatedAttributes.length} textos de figuras o ejercicios coinciden con el original.`;
    (untranslated >= 2 ? errors : warnings).push(detail);
  }
  const sourcePhrases = new Set([...original.prose, ...original.attributeProse]);
  const residual = [...new Set([...translated.prose, ...translated.attributeProse])]
    .filter((text) => !sourcePhrases.has(text) && likelySpanish(text));
  if (residual.length) {
    warnings.push('Revisar ' + residual.length + ' fragmentos cuyo vocabulario sigue pareciendo español.');
  }
  const originalNumbers = numberTokens(original.frontmatter.body);
  const translatedNumbers = numberTokens(translated.frontmatter.body);
  const literalNumbers = new Set(translatedNumbers.map(numberText));
  const interpretedNumbers = new Set(translatedNumbers.map((value) => numericValue(value, 'en')));
  const missingNumbers = [...new Set(originalNumbers.filter((value) =>
    !literalNumbers.has(numberText(value)) && !interpretedNumbers.has(numericValue(value, 'es')),
  ).map((value) => value.trim()))];
  if (missingNumbers.length) {
    warnings.push(`Revisar cifras ausentes en el texto traducido: ${missingNumbers.slice(0, 12).join(', ')}${missingNumbers.length > 12 ? '…' : ''}.`);
  }
  return { id: original.frontmatter.lesson, errors, warnings };
}

async function listFiles(directory) {
  let entries;
  try {
    entries = await readdir(directory, { withFileTypes: true });
  } catch (error) {
    if (error.code === 'ENOENT') return [];
    throw error;
  }
  const files = [];
  for (const entry of entries) {
    if (entry.isDirectory()) {
      files.push(...await listFiles(path.join(directory, entry.name)));
    } else if (entry.isFile() && entry.name.endsWith('.mdx')) {
      files.push(path.join(directory, entry.name));
    }
  }
  return files;
}

function lessonIdFromPath(file) {
  const module = path.basename(path.dirname(file));
  const match = path.basename(file).match(/^(l\d{2})-/);
  return match && /^(m|p)\d{2}$/.test(module) ? `${module}-${match[1]}` : null;
}

function completedFrontmatter(source) {
  const match = source.match(/^---\r?\n[\s\S]*?\r?\n---(?:\r?\n|$)/);
  if (!match) throw new Error('Falta el frontmatter.');
  const prefix = match[0].replace(
    /^([ \t]*status:[ \t]*)(['"]?)(?:revision|borrador)\2(?=[ \t]*\r?$)/m,
    (_, start, quote) => `${start}${quote}completa${quote}`,
  );
  if (prefix === match[0]) throw new Error('No se ha encontrado un estado revision o borrador.');
  return prefix + source.slice(match[0].length);
}

async function publishValidated(translations) {
  const staged = [];
  const committed = [];
  try {
    for (const item of translations) {
      if (item.originalStatus === 'completa') continue;
      const temporary = path.join(path.dirname(item.translatedPath), `.${path.basename(item.translatedPath)}.${randomUUID()}.tmp`);
      await writeFile(temporary, item.completeText, { encoding: 'utf8', flag: 'wx' });
      staged.push({ ...item, temporary });
    }
    // All inputs must still match the versions that were reviewed before any status changes.
    for (const item of translations) {
      const [original, translation] = await Promise.all([
        readFile(item.originalPath, 'utf8'), readFile(item.translatedPath, 'utf8'),
      ]);
      if (original !== item.originalText || translation !== item.translatedText) {
        throw new Error(`${item.id}: el archivo ha cambiado durante la validación; vuelve a intentarlo.`);
      }
    }
    for (const item of staged) {
      await rename(item.temporary, item.translatedPath);
      committed.push(item);
    }
    return staged.map((item) => item.id);
  } catch (error) {
    const failedRollback = [];
    for (const item of committed.reverse()) {
      let rollbackFile;
      try {
        if (await readFile(item.translatedPath, 'utf8') !== item.completeText) {
          failedRollback.push(`${item.id} (cambiada por otro proceso)`);
          continue;
        }
        rollbackFile = path.join(path.dirname(item.translatedPath), `.${path.basename(item.translatedPath)}.${randomUUID()}.tmp`);
        await writeFile(rollbackFile, item.translatedText, { encoding: 'utf8', flag: 'wx' });
        await rename(rollbackFile, item.translatedPath);
      } catch {
        failedRollback.push(item.id);
      } finally {
        if (rollbackFile) await unlink(rollbackFile).catch(() => {});
      }
    }
    if (failedRollback.length) {
      throw new Error(`${error.message}. Revisa el estado de ${failedRollback.join(', ')}: no se pudo restaurar automáticamente.`);
    }
    throw error;
  } finally {
    await Promise.all(staged.map((item) => unlink(item.temporary).catch((error) => {
      if (error.code !== 'ENOENT') throw error;
    })));
  }
}

async function main(args) {
  if (args.includes('--help')) {
    console.log('Uso: node scripts/i18n/validate-lessons.mjs [--all | [--complete] ID o ruta MDX ...]');
    return 0;
  }
  const completing = args.includes('--complete');
  const requested = args.filter((arg) => arg !== '--all' && arg !== '--complete');
  if (requested.some((arg) => arg.startsWith('--')) || (requested.length && args.includes('--all')) ||
      (completing && (!requested.length || args.includes('--all')))) {
    console.error('Usa --all o una lista de IDs o rutas MDX. --complete requiere una lista explícita.');
    return 2;
  }
  const originals = (await listFiles(sourceRoot)).filter((file) => {
    const id = lessonIdFromPath(file);
    return id && !paused.has(id);
  });
  const translations = await listFiles(englishRoot);
  const byId = new Map(originals.map((file) => [lessonIdFromPath(file), file]));
  const translatedById = new Map();
  const availableById = new Map();
  const drafts = [];
  const duplicateIds = new Set();
  for (const file of translations) {
    const id = lessonIdFromPath(file);
    if (!id || paused.has(id)) continue;
    try {
      const data = header(await readFile(file, 'utf8'));
      if (availableById.has(id)) duplicateIds.add(id);
      availableById.set(id, file);
      if (data.status === 'completa') {
        translatedById.set(id, file);
      }
      else drafts.push(id);
    } catch {
      drafts.push(id);
    }
  }
  const ids = requested.length
    ? requested.map((input) => (/^(m|p)\d{2}-l\d{2}$/.test(input) ? input : lessonIdFromPath(input)))
    : [...translatedById.keys()];
  const errors = [];
  const warnings = [];
  const verified = [];
  const reviewed = [];
  for (const id of new Set(ids)) {
    if (!id || paused.has(id)) {
      errors.push(`${id ?? '(ruta inválida)'}: ID inválido o lección pausada.`);
      continue;
    }
    if (duplicateIds.has(id)) {
      errors.push(`${id}: hay más de una traducción con el mismo ID.`);
      continue;
    }
    const originalPath = byId.get(id);
    const translatedPath = (completing ? availableById : translatedById).get(id);
    if (!originalPath || !translatedPath) {
      errors.push(`${id}: falta el original o la traducción.`);
      continue;
    }
    if (path.relative(sourceRoot, originalPath) !== path.relative(englishRoot, translatedPath)) {
      errors.push(`${id}: la ruta de la traducción no coincide con la del original.`);
      continue;
    }
    try {
      const [original, translation] = await Promise.all([readFile(originalPath, 'utf8'), readFile(translatedPath, 'utf8')]);
      const originalStatus = header(translation).status;
      const completeText = completing && originalStatus !== 'completa' ? completedFrontmatter(translation) : translation;
      const result = compareLessons(original, completeText);
      if (result.id !== id) result.errors.push(`El frontmatter debe declarar ${id}.`);
      errors.push(...result.errors.map((issue) => `${id}: ${issue}`));
      warnings.push(...result.warnings.map((issue) => `${id}: ${issue}`));
      if (result.errors.length === 0) {
        verified.push(id);
        if (completing) reviewed.push({
          id, originalPath, translatedPath, originalText: original, translatedText: translation, completeText, originalStatus,
        });
      }
    } catch (error) {
      errors.push(`${id}: ${error.message}`);
    }
  }
  const published = [];
  for (const [id, file] of byId) {
    const source = await readFile(file, 'utf8');
    if (header(source).status === 'completa') published.push(id);
  }
  let finalized = [];
  if (completing && errors.length === 0) {
    try {
      finalized = await publishValidated(reviewed);
      for (const id of finalized) translatedById.set(id, availableById.get(id));
    } catch (error) {
      errors.push(`No se han podido finalizar las traducciones: ${error.message}`);
    }
  }
  const failed = new Set(errors.map((issue) => issue.match(/^((?:m|p)\d{2}-l\d{2}):/)?.[1]).filter(Boolean));
  const pending = published.filter((id) => !translatedById.has(id) || failed.has(id));
  console.log(JSON.stringify({
    checked: ids.length, verified: verified.length, ids: verified.sort(),
    markedComplete: translatedById.size, pending: pending.length, drafts: drafts.length - finalized.length,
    ...(completing ? { finalized: finalized.sort() } : {}),
    errors, warnings,
  }, null, 2));
  return errors.length ? 1 : 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  main(process.argv.slice(2)).then((code) => { process.exitCode = code; }).catch((error) => {
    console.error(error);
    process.exitCode = 2;
  });
}
