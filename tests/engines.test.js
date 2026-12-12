import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseDeck } from '../src/lib/engines/slideParser.js';
import { apcaContrast } from '../src/lib/engines/apcaScore.js';
import { allocateDurations, evaluatePace } from '../src/lib/engines/voicePacer.js';
import { tallyVotes, hashVote } from '../src/lib/engines/pollEngine.js';
import { buildStandaloneHtml } from '../src/lib/engines/standaloneExporter.js';
import { demoMarkdown } from '../src/lib/demoDeck.js';

const vectors = JSON.parse(readFileSync(new URL('../python_deck/tests/golden_vectors.json', import.meta.url), 'utf8'));

test('parses demo slides, metadata, notes, and column content', () => {
  const parsed = parseDeck(demoMarkdown);
  assert.equal(parsed.metadata.theme, 'dark-obsidian');
  assert.equal(parsed.slides.length, 10);
  assert.match(parsed.slides[0].notes, /high energy/);
  const columns = parsed.slides[6].blocks.filter((block) => block.column > 0);
  assert.equal(columns.length, 6);
  assert.deepEqual([...new Set(columns.map((block) => block.column))], [1, 2, 3]);
});

test('matches the shared Markdown AST golden vector', () => {
  const vector = vectors.slideParser;
  assert.deepEqual(parseDeck(vector.input), vector.expected);
});

test('parses a heading-only markdown deck without creating an empty slide', () => {
  assert.equal(parseDeck('# Title').slides.length, 1);
  assert.equal(parseDeck('# First\n---\n# Second').slides.length, 2);
});

test('scores white on dark slate near the presentation reference value', () => {
  assert.ok(Math.abs(apcaContrast(vectors.apca.textColor, vectors.apca.backgroundColor) - vectors.apca.expected) < 0.1);
});

test('allocates the requested total duration and classifies pacing variance', () => {
  const vector = vectors.pacing;
  assert.deepEqual(allocateDurations(vector.wordCounts, vector.totalSeconds), vector.expectedDurations);
  const pace = evaluatePace(vector.elapsedSeconds, vector.plannedSeconds);
  assert.equal(pace.varianceSeconds, vector.expectedVarianceSeconds);
  assert.equal(pace.rating, vector.expectedRating);
  assert.deepEqual(allocateDurations([1, 1], 10), [20, 20]);
});

test('tallies local poll results and rejects invalid votes', () => {
  const vector = vectors.poll;
  const result = tallyVotes(vector.optionCount, vector.votes);
  assert.deepEqual(result.counts, vector.expectedCounts);
  assert.deepEqual(result.percentages, vector.expectedPercentages);
  assert.equal(result.margin, vector.expectedMargin);
  assert.throws(() => tallyVotes(2, [2]), RangeError);
});

test('hashes votes and safely embeds a standalone slide deck', async () => {
  const hash = await hashVote(1, 'audience-1', '00000000');
  assert.equal(hash.length, 64);
  const slide = parseDeck('# <img src=x onerror=alert(1)>').slides[0];
  const html = buildStandaloneHtml('Test deck', [slide], [], {
    background: '#0d1117',
    accent: '#00e5ff'
  });
  assert.match(html, /&lt;img src=x onerror=alert\(1\)&gt;/);
  assert.doesNotMatch(html, /<img src=x/);
  assert.match(html, /querySelectorAll\('\.slide'\)/);
});
