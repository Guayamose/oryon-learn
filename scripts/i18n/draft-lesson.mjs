#!/usr/bin/env node
import { createHash } from 'node:crypto';
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { unified } from 'unified';
import remarkParse from 'remark-parse';
import remarkMdx from 'remark-mdx';
import remarkMath from 'remark-math';
import { readLessonFrontmatter } from './frontmatter.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const draftRoot = path.join(root, '.reports/codex/english-drafts');
const parser = unified().use(remarkParse).use(remarkMdx).use(remarkMath);
const markerPattern = /ORYON_KEEP_\d{4,}_END/g;
// Las tres lecciones de seguridad que estaban pausadas se escribieron el 28/11 y ya se pueden traducir.
const paused = new Set();

function hash(source) {
  return createHash('sha256').update(source).digest('hex');
}

function frozenRanges(body) {
  const ranges = [];
  function visit(node) {
    const start = node.position?.start.offset;
    const end = node.position?.end.offset;
    if (start === undefined || end === undefined) return;
    if (node.type === 'mdxjsEsm' || node.type === 'math' || node.type === 'inlineMath' || node.type === 'inlineCode') {
      ranges.push([start, end]);
      return;
    }
    if (node.type === 'code') {
      const contentStart = body.indexOf('\n', start) + 1;
      const closingLineStart = body.lastIndexOf('\n', end - 1) + 1;
      if (closingLineStart > contentStart && /^[ \t]*(?:\x60{3,}|~{3,})[ \t]*$/.test(body.slice(closingLineStart, end))) {
        const contentEnd = body[closingLineStart - 2] === '\r' ? closingLineStart - 2 : closingLineStart - 1;
        ranges.push([contentStart, contentEnd]);
      }
      return;
    }
    for (const child of node.children ?? []) visit(child);
  }
  visit(parser.parse(body));
  return ranges.sort(([left], [right]) => left - right);
}

async function lessonSource(id) {
  const [module, number] = id.split('-');
  const directory = path.join(root, 'src/content/lessons', module);
  const matches = (await readdir(directory, { withFileTypes: true }))
    .filter((entry) => entry.isFile() && entry.name.startsWith(number + '-') && entry.name.endsWith('.mdx'));
  if (matches.length !== 1) throw new Error('Expected one published source for ' + id);
  const filename = matches[0].name;
  const source = await readFile(path.join(directory, filename), 'utf8');
  const header = readLessonFrontmatter(source);
  if (header.lesson !== id || header.status !== 'completa') {
    throw new Error('This tool requires a published Spanish source.');
  }
  return { filename, source };
}

async function lessonMetadata(id) {
  const directory = path.join(root, 'src/content/modules');
  const moduleId = id.split('-')[0];
  const filename = (await readdir(directory)).find((name) => name.startsWith(moduleId + '-') && name.endsWith('.json'));
  if (!filename) return undefined;
  const module = JSON.parse(await readFile(path.join(directory, filename), 'utf8'));
  const lesson = module.lessons.find((entry) => entry.id === id);
  return lesson && {
    titleEn: lesson.titleEn,
    summaryEs: lesson.summary,
    objectivesEs: lesson.objectives,
  };
}

async function prepare(id, workspace, source) {
  if (source.match(markerPattern)) throw new Error('The source already contains a reserved marker.');
  const { raw: header, body } = readLessonFrontmatter(source);
  const ranges = frozenRanges(body);
  const segments = [];
  const pieces = [];
  let offset = 0;
  for (const [start, end] of ranges) {
    if (start < offset) throw new Error('Overlapping protected source ranges.');
    const marker = 'ORYON_KEEP_' + String(segments.length + 1).padStart(4, '0') + '_END';
    pieces.push(body.slice(offset, start), marker);
    segments.push({ marker, original: body.slice(start, end) });
    offset = end;
  }
  pieces.push(body.slice(offset));
  await mkdir(workspace, { recursive: true });
  const masked = header.replace(/^status:[^\r\n]+/m, 'status: revision') + pieces.join('');
  await writeFile(path.join(workspace, 'source.mdx'), masked, { flag: 'wx' });
  await writeFile(path.join(workspace, 'segments.json'), JSON.stringify({ id, hash: hash(source), segments }), { flag: 'wx' });
  const metadata = await lessonMetadata(id);
  if (metadata) {
    await writeFile(path.join(workspace, 'metadata.json'), JSON.stringify(metadata, null, 2) + '\n', { flag: 'wx' });
  }
  console.log(JSON.stringify({ id, workspace, markers: segments.length, original: source.length, draft: masked.length }));
}

async function restore(id, workspace, filename, source, checkOnly) {
  const draft = await readFile(path.join(workspace, 'english.mdx'), 'utf8');
  const manifest = JSON.parse(await readFile(path.join(workspace, 'segments.json'), 'utf8'));
  if (manifest.id !== id || manifest.hash !== hash(source)) throw new Error('The Spanish source has changed. Prepare a fresh draft.');
  const markers = draft.match(markerPattern) ?? [];
  const expected = manifest.segments.map(({ marker }) => marker);
  if (markers.length !== expected.length || markers.some((marker, index) => marker !== expected[index])) {
    throw new Error('Keep all protected markers once, in their original order.');
  }
  let index = 0;
  const restored = draft.replace(markerPattern, () => manifest.segments[index++].original);
  // Check MDX syntax before putting the translation in the content collection.
  const { lesson, body } = readLessonFrontmatter(restored);
  if (lesson !== id) throw new Error('The draft must retain the Spanish lesson ID.');
  parser.parse(body);
  if (checkOnly) {
    console.log(JSON.stringify({ id, markersRestored: index, validMdx: true, bodyHash: hash(body) }));
    return;
  }
  const directory = path.join(root, 'src/content/lessons-en', id.split('-')[0]);
  await mkdir(directory, { recursive: true });
  const destination = path.join(directory, filename);
  await writeFile(destination, restored, { flag: 'wx' });
  console.log(JSON.stringify({ id, destination, markersRestored: index }));
}

async function main() {
  const [command, id] = process.argv.slice(2);
  if (!['prepare', 'check', 'restore'].includes(command) || !/^[mp]\d{2}-l\d{2}$/.test(id ?? '') || paused.has(id)) {
    throw new Error('Usage: node scripts/i18n/draft-lesson.mjs prepare|check|restore <published-lesson-id>');
  }
  const workspace = path.join(draftRoot, id);
  const { filename, source } = await lessonSource(id);
  if (command === 'prepare') await prepare(id, workspace, source);
  else await restore(id, workspace, filename, source, command === 'check');
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
