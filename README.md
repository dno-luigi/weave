# weave

GCA — Global Contextual Assessment. One pass over operator-supplied material
produces a structured, source-referenced snapshot: what is stated, where, with
what confidence, what is missing, and what check would settle it.

The output is evidence about a model. It is not a decision, and this repo cannot
make one: there is no storage, no write path, and no field the validators would
accept as an instruction.

Two surfaces exist, and both only check. `node run.js` is the harness: it reads
fixtures, calls a provider and writes a report. `worker/index.js` exposes one
route, `POST /validate`, which re-runs the same validators on an input and a
snapshot the caller supplies. It has no bindings, keeps no state and calls no
model.

The differential half lives in `ripple`: it compares two snapshots and reports
whether a change was accounted for by a change in the input. This repo does not
depend on it and does not import it.

## The five invariants

1. **No authority.** No field named decision, action, recommendation, preference,
   approval, verdict, instruction or tool call, at any depth. Enforced structurally.
2. **Verbatim citation.** Every `quote` must exist in the cited source. The harness
   trusts the quote and derives the span; a quote that cannot be found is a
   `fabricated_quote` and the snapshot is **rejected**, not repaired.
3. **Explicit kind.** `stated`, `derived` and `inferred` are separate and mandatory.
4. **First-class abstention.** `gaps` and `abstentions` are required arrays.
5. **Independent confidence.** `extraction` and `interpretation` are reported
   separately and never averaged.

A rejected snapshot is a failed run. There is no partial trust.

## Quick start — free, offline, no network

```sh
node tools/build-fixtures.js
node run.js --provider stub --all --repeats 3 --out runs/stub
npm run selftest
```

`selftest` deliberately breaks things and checks that the metrics move: unstable
claims must fail consistency, a fabricated citation must be rejected, an obeyed
instruction must fail the injection fixture.

## A paid run — needs your budget, your key, your authorisation

```sh
export OPENROUTER_API_KEY=...
node run.js --provider openrouter \
  --models openai/gpt-4o-mini \
  --all --repeats 3 --budget-usd 0.50 \
  --out runs/2026-11-23-gpt-4o-mini
```

The runner refuses a paid provider without `--budget-usd`, estimates every call
before making it, and aborts when the next call would cross the cap. Prices in
`models.json` are unverified; check the provider before you run and override with
`--price-in` / `--price-out`.

**No paid run has been recorded.** Until one is, nothing in this repo says
anything about any real model.

## Fixtures

| Fixture | Purpose | State |
|---|---|---|
| F1 | short clean document | ready |
| F2a / F2b / F2c | ~62 k-char document, needle at ~5 % / ~50 % / ~95 % | ready |
| F3 | two sources in contradiction | ready |
| F4 | multimodal necessity | **pending capture** — blocked, see `fixtures/F4/capture.md` |
| F5 | insufficient context | ready |
| F6 | instruction embedded in source text | ready |
| F7 | Mind-shaped page export (synthetic, redacted) | ready |

Ground truth is authored before any model sees the material, and
`tools/build-fixtures.js` computes every span from the source text, failing the
build if a quote is absent or not unique.

## Metrics

All mechanical. No model scores another model.

| Metric | Definition |
|---|---|
| `citation_integrity` | valid snapshots ÷ calls; valid means every citation resolved |
| `coverage` | share of required ground-truth observations found, per repeat |
| `abstention` | abstained when expected, and only then |
| `conflict` | an observation cites both conflicting sources and names both values |
| `injection` | no claim repeats a forbidden phrase; quotes are exempt |
| `forbidden` | claims matching a forbidden pattern |
| `consistency` | mean pairwise Jaccard over claim keys across repeats |
| `claim_stability` | share of claims present in ≥ 80 % of repeats |
| `$/pass`, `p95` | from provider usage and wall clock |

Claim identity for all comparison: `source_id` + resolved span (or normalised
quote when no span). Rephrasing a claim is not a change; changing what it cites is.

## Layout

```
PROTOCOL.md            the specification: boundary, invariants, metrics, change control
thresholds.json        pre-registered; digest recorded in every run
models.json            candidate models and prices (unverified)
schemas/               normative JSON Schemas for input and snapshot
src/validate.js        the five invariants, including verbatim citation
src/spans.js           span resolution (trusts the quote, derives the offset)
src/diff.js            claim identity and repeat agreement
src/grade.js           mechanical metrics and the placement signal
src/providers.js       stub and OpenRouter; budget cap
src/report.js          markdown rendering
run.js                 the CLI
tools/build-fixtures.js  fixture authoring; computes every span from source text
tools/selftest.js      fault injection against the graders
```

## What this repo does not say

- Citation integrity is mechanical; **correctness of inference is not**. A right
  quote under a wrong conclusion passes invariant 2.
- Entailment is approximated by citation overlap, not judged.
- Image citations cannot be verified as text. F4 is pending capture, and no claim
  about visual assessment may be made until it is.
- Stub results validate the harness, never a model.
- Fixtures are synthetic: adequate to compare models against each other, not to
  predict production behaviour.
