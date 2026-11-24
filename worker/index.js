/**
 * The only route: validate a candidate snapshot against the input it claims to
 * describe. Nothing is stored, nothing is decided, no model is called.
 *
 * The harness is unchanged. This entry reuses `canonicalizeSnapshot` and
 * `validateSnapshot` as-is; it deliberately does not import `run.js`, which
 * runs a CLI at module scope and reads fixtures from disk.
 */

import { canonicalizeSnapshot } from '../src/spans.js';
import { validateInput, validateSnapshot } from '../src/validate.js';

const ROUTE = 'POST /validate';

function json(body, status = 200) {
  return new Response(JSON.stringify(body, null, 2) + '\n', {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8' },
  });
}

export default {
  async fetch(request) {
    const { pathname } = new URL(request.url);
    if (pathname !== '/validate') return json({ error: 'not found', route: ROUTE }, 404);
    if (request.method !== 'POST') return json({ error: 'method not allowed', route: ROUTE }, 405);

    let body;
    try {
      body = await request.json();
    } catch {
      return json({ ok: false, stage: 'request', errors: ['request body is not JSON'] }, 400);
    }

    const input = body?.input;
    const candidate = body?.snapshot;

    const inputCheck = validateInput(input);
    if (!inputCheck.ok) return json({ ok: false, stage: 'input', errors: inputCheck.errors }, 422);

    if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate)) {
      return json({ ok: false, stage: 'snapshot', errors: ['snapshot is required and must be an object'] }, 422);
    }

    const { snapshot } = canonicalizeSnapshot(input, candidate);
    const result = validateSnapshot(input, snapshot);

    return json(
      { ok: result.ok, stage: 'snapshot', errors: result.errors, stats: result.stats, snapshot },
      result.ok ? 200 : 422
    );
  },
};
