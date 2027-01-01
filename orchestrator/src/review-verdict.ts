/**
 * Parsing of the verdict of a `review` task (done_comment → pass / changes_requested
 * / unknown).
 *
 * A separate module WITHOUT runtime imports: this parser is consumed both by
 * the verification-loop (which decides on a code respawn or a merge) and by the
 * dispatcher (dispatch gate of pre-created merge tasks). Moving it out of
 * `verification-loop.ts` avoids creating an import cycle there and allows
 * testing it without opening the SQLite database.
 */

export type Verdict = 'pass' | 'changes_requested' | 'unknown';
export type ParsedReview = { verdict: Verdict; feedback: string | null };

/** Normalises a verdict token, tolerating the common synonyms a
 *  reviewer may produce despite the contract (approved/lgtm = pass;
 *  request(s)_changes / needs_changes / changes_needed = changes_requested).
 *  Reduces the number of `unknown` verdicts (which stall the chain). */
function normalizeVerdict(raw: unknown): Verdict {
  const v = String(raw ?? '').toLowerCase().trim().replace(/[\s-]+/g, '_');
  if (v === 'pass' || v === 'approved' || v === 'approve' || v === 'lgtm' || v === 'ok') return 'pass';
  if (
    v === 'changes_requested' || v === 'request_changes' || v === 'requests_changes' ||
    v === 'needs_changes' || v === 'changes_needed' || v === 'rejected' || v === 'reject'
  ) {
    return 'changes_requested';
  }
  return 'unknown';
}

/** The structured details of a review comment. Both null when it carries
 *  nothing usable. */
export type ReviewDetails = { findings: string[] | null; suggested_fixes: string | null };

/** Reads `findings` / `suggested_fixes` from the first JSON object of the
 *  comment that carries either, whatever surrounds it (prose, a Markdown
 *  fence). An object the comment cuts short gets a minimal repair (closing the
 *  open braces/brackets).
 *
 *  Only a brace followed by a quote starts a candidate, which leaves out the
 *  `{braces}` of the prose. A candidate is read whole or not at all: an object
 *  nested in a broken report is one finding, not the report. */
export function parseReviewJsonDetails(comment: string): ReviewDetails {
  const opening = /\{\s*"/g;
  for (let m = opening.exec(comment); m; m = opening.exec(comment)) {
    const end = findObjectEnd(comment, m.index);
    const text = end === null ? repairTruncatedJson(comment.slice(m.index)) : comment.slice(m.index, end);
    const details = text ? readDetails(text) : null;
    if (details) return details;
    if (end === null) break;
    opening.lastIndex = end;
  }
  return { findings: null, suggested_fixes: null };
}

/** The details of one JSON object. Null if it does not parse or has neither. */
function readDetails(text: string): ReviewDetails | null {
  try {
    const j = JSON.parse(text) as { suggested_fixes?: unknown; findings?: unknown };
    const fix = typeof j.suggested_fixes === 'string' && j.suggested_fixes.trim()
      ? j.suggested_fixes.trim() : null;
    const findings = Array.isArray(j.findings)
      ? j.findings.map((f) => (typeof f === 'string' ? f : JSON.stringify(f)))
      : null;
    return fix !== null || (findings !== null && findings.length > 0) ? { findings, suggested_fixes: fix } : null;
  } catch {
    return null; // not JSON after all: the caller tries the next object
  }
}

/** The index just after the brace that closes the object opened at `start`.
 *  Ignores braces inside strings. Null if the text ends before it. */
function findObjectEnd(text: string, start: number): number | null {
  let depth = 0;
  let inStr = false;
  for (let i = start; i < text.length; i++) {
    const ch = text[i];
    if (inStr) {
      if (ch === '\\') i++;
      else if (ch === '"') inStr = false;
    } else if (ch === '"') inStr = true;
    else if (ch === '{') depth++;
    else if (ch === '}' && --depth === 0) return i + 1;
  }
  return null;
}

/** The plain-text `suggested_fixes:` paragraph, the fallback when the JSON
 *  block is missing or unusable. */
export function parsePlainSuggestedFixes(comment: string): string | null {
  const m = /suggested[ _-]?fixes\s*[:=]\s*([\s\S]+?)(?:\n\s*\n|$)/i.exec(comment);
  return m ? m[1]!.trim() : null;
}

/** The feedback a JSON block gives the coder: the suggested fixes, else the
 *  findings as a list. Null if nothing usable. */
function extractJsonFeedback(comment: string): string | null {
  const { findings, suggested_fixes: fix } = parseReviewJsonDetails(comment);
  if (fix !== null) return fix;
  return findings && findings.length > 0 ? findings.map((f) => `- ${f}`).join('\n') : null;
}

/** Closes the strings/arrays/objects left open by a truncation, to
 *  make a partial JSON parsable "best effort". Ignores braces
 *  inside strings. Returns null if there is nothing to repair (already balanced). */
function repairTruncatedJson(text: string): string | null {
  const stack: string[] = [];
  let inStr = false;
  let escaped = false;
  for (const ch of text) {
    if (inStr) {
      if (escaped) escaped = false;
      else if (ch === '\\') escaped = true;
      else if (ch === '"') inStr = false;
      continue;
    }
    if (ch === '"') inStr = true;
    else if (ch === '{') stack.push('}');
    else if (ch === '[') stack.push(']');
    else if (ch === '}' || ch === ']') stack.pop();
  }
  if (!inStr && stack.length === 0) return null;
  let out = text;
  if (inStr) out += '"';
  for (let i = stack.length - 1; i >= 0; i--) out += stack[i];
  return out;
}

/**
 * Extracts the verdict from a review done_comment. Robust to truncation
 * (broken shell arg, the model's max_tokens, etc.): the contract now requires
 * a plain 1st line `verdict: pass|changes_requested`, which survives
 * any cut of the optional JSON that follows. Order of attempts:
 *   1. a `verdict:` token anywhere in the text (tolerant regex) — covers
 *      the plain 1st line AND a verdict inline in the JSON;
 *   2. strict JSON if the comment starts with `{` (legacy / rich feedback);
 *   3. otherwise `unknown` → the chain escalates (BLOCKED + notify).
 * The `changes_requested` feedback is taken from the JSON (repaired if truncated) then,
 * failing that, from the raw text.
 */
export function parseReviewVerdict(comment: string | null): ParsedReview {
  if (!comment) return { verdict: 'unknown', feedback: null };
  const trimmed = comment.trim();

  // 1. Plain verdict token, anywhere (1st line of the new contract, or
  //    inline in a JSON, even truncated, as long as the key survives).
  // `"?` before the separator tolerates the JSON key form `"verdict":` (closing
  // quote between the word and the `:`) as much as the free form `verdict:`;
  // `\**` tolerates a key in Markdown bold.
  // The value must be a whole token (`ok_with_changes` is not `ok`), and a
  // quoted one must fill its quotes, unless the comment is cut right there.
  const m = /verdict\**\s*"?\s*[:=]\s*("?)(pass|approved?|lgtm|ok|changes[ _-]?requested|requests?[ _-]?changes|needs[ _-]?changes|changes[ _-]?needed|rejected?)(?!-?\w)(?:\1|$)/i.exec(comment);
  if (m) {
    const v = normalizeVerdict(m[2]);
    if (v === 'pass') return { verdict: 'pass', feedback: null };
    if (v === 'changes_requested') {
      return {
        verdict: 'changes_requested',
        feedback: extractJsonFeedback(comment) ?? parsePlainSuggestedFixes(comment) ?? trimmed,
      };
    }
  }

  // 2. Strict JSON (legacy 100% JSON comment without an isolated verdict line).
  if (trimmed.startsWith('{')) {
    try {
      const j = JSON.parse(trimmed) as { verdict?: unknown };
      const v = normalizeVerdict(j.verdict);
      if (v === 'pass') return { verdict: 'pass', feedback: null };
      if (v === 'changes_requested') {
        return { verdict: 'changes_requested', feedback: extractJsonFeedback(comment) ?? trimmed };
      }
    } catch { /* broken JSON and no recoverable verdict token → unknown */ }
  }

  return { verdict: 'unknown', feedback: null };
}
