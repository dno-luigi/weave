#!/usr/bin/env node
/**
 * The survey's half of an input.
 *
 * weave authors its fixtures by searching for a quote and computing the span, so
 * that no span is ever typed. The survey already knows where everything is: a
 * unit carries the exact UTF-16 offsets of the slice it came from. This tool
 * takes those two facts and checks them against each other — the survey's span
 * must slice the specimen to the text the survey reported, in the same text
 * weave is about to hash — and writes the input document weave reads.
 *
 * It authors no claims and no ground truth. What the material states is a
 * question for a model and a person; this only says where the material is.
 *
 *   node tools/from-survey.js \
 *     --extract extract.json --text petition.html \
 *     --question "What does this petition ask for?" \
 *     --out fixtures/survey-petition
 *
 * `--extract` is the body of a survey `/api/extract` answer, or the rows of a
 * `/api/extract/log?per=unit` answer (they carry the same offsets).
 */

import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { basename, join } from 'node:path';

import { hashSource } from '../src/canonical.js';

const AT = '2026-11-18T00:00:00.000Z';

function arg(name, fallback = null) {
  const at = process.argv.indexOf(`--${name}`);
  if (at < 0 || at === process.argv.length - 1) return fallback;
  return process.argv[at + 1];
}

function usage(problem) {
  process.stderr.write(`${problem}\n`);
  process.stderr.write(
    'usage: node tools/from-survey.js --extract <json> --text <file> --question <text> --out <dir> [--id F9] [--kind document] [--label <name>] [--at <iso>]\n',
  );
  process.exit(2);
}

/** The extract answer, or the rows of a per-unit log, as one list of units. */
function unitsOf(document) {
  if (Array.isArray(document?.units)) return document.units;
  if (Array.isArray(document?.rows)) {
    return document.rows.map((row) => {
      let detail = {};
      try {
        detail = JSON.parse(row?.extracted ?? '{}');
      } catch {
        detail = {};
      }
      return {
        unit: row?.unit ?? detail.unit ?? null,
        kind: row?.domain ? `row.${row.domain}` : null,
        start: row?.start ?? null,
        end: row?.end ?? null,
        text: detail.text ?? null,
      };
    });
  }
  return null;
}

async function main() {
  const extractPath = arg('extract');
  const textPath = arg('text');
  const question = arg('question');
  const out = arg('out');
  if (!extractPath || !textPath || !question || !out) usage('An extract, a text, a question and an out are required.');

  const [raw, text] = await Promise.all([readFile(extractPath, 'utf8'), readFile(textPath, 'utf8')]);
  const document = JSON.parse(raw);
  const units = unitsOf(document);
  if (!units) usage('That file is neither a survey extract nor a per-unit log.');

  const label = arg('label') ?? basename(textPath);
  const at = arg('at') ?? AT;
  const kind = arg('kind') ?? 'document';

  // Every offset the survey reported is checked against the text weave hashes.
  // A span that does not slice to its own text is a survey bug or a different
  // specimen, and either way the input would carry a citation nobody can find.
  const spans = [];
  const mismatched = [];
  for (const unit of units) {
    const start = Number(unit?.start);
    const end = Number(unit?.end);
    const recorded = unit?.text ?? null;
    const sliced = Number.isFinite(start) && Number.isFinite(end) ? text.slice(start, end) : null;
    const matches = sliced !== null && recorded !== null && sliced === recorded;
    if (Number.isFinite(start) && Number.isFinite(end) && !matches) mismatched.push({ unit: unit?.name ?? unit?.unit ?? null, start, end });
    // A quote is only usable as a citation if it is found once: weave rejects a
    // quote that cannot be found, and this says when it could be found twice.
    const first = recorded ? text.indexOf(recorded) : -1;
    const unique = Boolean(recorded) && first >= 0 && text.indexOf(recorded, first + 1) < 0 && first === start;
    spans.push({
      unit: unit?.name ?? unit?.unit ?? null,
      kind: unit?.kind ?? null,
      start,
      end,
      text: recorded,
      verified: matches,
      unique,
    });
  }

  const source = {
    id: 's1',
    kind,
    label,
    media_type: kind === 'image' ? 'image/png' : 'text/plain',
    status: 'ready',
    content: { text, data_url: null },
    origin: { supplied_by: 'operator', method: 'host_export', captured_at: at, app: 'blox-survey', surface: 'extract' },
    observation: 'observed',
  };
  source.hash = hashSource(source);

  const input = {
    schema: 'gca-input/v1',
    run: { id: `fx-${arg('id') ?? basename(out)}`, at, operator_ref: arg('operator-ref') ?? 'operator' },
    task: { question, deliverable: 'snapshot' },
    sources: [source],
    budgets: { max_input_tokens: 200000, max_sources: 6, max_bytes: 4000000 },
  };

  await mkdir(out, { recursive: true });
  await writeFile(join(out, 'input.json'), `${JSON.stringify(input, null, 2)}\n`);
  await writeFile(
    join(out, 'spans.json'),
    `${JSON.stringify({ schema: 'gca-spans/v1', source_id: source.id, hash: source.hash, units: spans.length, spans }, null, 2)}\n`,
  );

  const verified = spans.filter((span) => span.verified).length;
  const uniques = spans.filter((span) => span.unique).length;
  process.stdout.write(
    `${out}: ${spans.length} units, ${verified} verified against the text, ${uniques} unique, ${mismatched.length} mismatched\n`,
  );
  if (mismatched.length) {
    for (const bad of mismatched) process.stderr.write(`  span does not slice to its text: ${bad.unit} ${bad.start}-${bad.end}\n`);
    process.exit(1);
  }
}

await main();
