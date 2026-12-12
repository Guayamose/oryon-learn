import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { compareLessons } from '../../scripts/i18n/validate-lessons.mjs';

const es = readFileSync('src/content/lessons/p11/l08-informe-y-limites.mdx', 'utf8');
const en = readFileSync('src/content/lessons-en/p11/l08-informe-y-limites.mdx', 'utf8');
const first = '/figures/p11/l08-ablacion-media-en.svg';
const second = '/figures/p11/l08-suma-modular-en.svg';
function replaceOnce(text, from, to) {
  assert.equal(text.split(from).length, 2, `fixture must contain ${from} once`);
  return text.replace(from, to);
}
function rejects(source, translation) {
  assert.ok(compareLessons(source, translation).errors.length > 0);
}

test('approved English figure paths are accepted in p11-l08', () => {
  assert.deepEqual(compareLessons(es, en).errors, []);
});
test('other, swapped, and unapproved component sources are rejected', () => {
  rejects(es, replaceOnce(en, first, '/figures/p11/other-en.svg'));
  rejects(es, replaceOnce(en, first, second));
  rejects(es, replaceOnce(en, '<img src="' + first, '<Video src="' + first));
});
test('the mapping is unavailable to other lessons and other attributes', () => {
  rejects(es.replace('lesson: p11-l08', 'lesson: p11-l07'), en.replace('lesson: p11-l08', 'lesson: p11-l07'));
  rejects(es.replace('<img src="/figures/p11/l08-ablacion-media.svg"', '<Video src="/figures/p11/l08-ablacion-media.svg"'),
    en.replace('<img src="' + first + '"', '<Video src="' + first + '"'));
});
test('changed identifiers, code, and data in protected expressions still fail', () => {
  rejects(es, replaceOnce(en, 'id="completitud"', 'id="changed"'));
  rejects(es, replaceOnce(en, 'starter={`def compare_circuit(run, examples, keep):', 'starter={`def compare_circuit(run, examples, altered):'));
  rejects(es, en.replace('answer={0}', 'answer={1}'));
  rejects(es, replaceOnce(en, '(104.751+0.215)', '(104.751+0.216)'));
});

test('English bar geometry matches the reported values, including the negative sign', () => {
  for (const [name, scale, expected, labels] of [
    ['ablacion-media', 215 / 3, [0.334, 1.990, 2.191, 2.672], ['0.334', '1.990', '2.191', '2.672']],
    ['suma-modular', 215 / 150, [-0.215, 18.28, 104.75, 139.92], ['-0.22', '18.28', '104.75', '139.92']],
  ]) {
    const file = `public/figures/p11/l08-${name}-en.svg`;
    const original = readFileSync(`public/figures/p11/l08-${name}.svg`, 'utf8');
    const svg = readFileSync(file, 'utf8');
    for (const label of labels) {
      assert.ok(original.includes(`<!-- ${label} -->`), `missing Spanish value ${label}`);
      assert.ok(svg.includes(`>${label.replace('-', '−')}</text>`), `missing English value ${label}`);
    }
    const bars = [...svg.matchAll(/<rect x="(?:105|225|345|465)" y="([\d.]+)" width="65" height="([\d.]+)"/g)];
    assert.equal(bars.length, 4);
    bars.forEach((bar, i) => {
      const y = Number(bar[1]), height = Number(bar[2]);
      const value = y >= 240 ? -height / scale : height / scale;
      assert.ok(Math.abs(value - expected[i]) < 0.01, `${file} bar ${i}: ${value}`);
      assert.ok(Math.abs((y >= 240 ? y : y + height) - 240) < 0.02);
    });
  }
});
