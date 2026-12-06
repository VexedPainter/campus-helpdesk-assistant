import fs from 'node:fs';
import path from 'node:path';
import { FactsError, validateFacts } from 'jks-engine';

let cachedFacts = null;

function resolveFactsPath() {
  const direct = path.join(process.cwd(), 'FACTS.json');
  if (fs.existsSync(direct)) return direct;
  return path.join(process.cwd(), 'helpdesk-web', 'FACTS.json');
}

function loadFacts() {
  if (cachedFacts) return cachedFacts;
  const raw = fs.readFileSync(resolveFactsPath(), 'utf8');
  const parsed = JSON.parse(raw);
  const issues = validateFacts(parsed);
  if (issues.length > 0) {
    throw new FactsError(issues);
  }
  cachedFacts = parsed;
  return cachedFacts;
}

/**
 * Return the verified value for a fact id.
 * Throws FactsError naming the id if missing, unverified, or retracted.
 */
export function fact(id) {
  const data = loadFacts();
  const entry = data?.facts?.[id];
  if (!entry) {
    throw new FactsError([`Fact "${id}" does not exist in FACTS.json`]);
  }
  if (entry.status !== 'verified') {
    throw new FactsError([`Fact "${id}" is ${entry.status}; cannot render unverified fact`]);
  }
  return entry.value;
}

export function getAllVerifiedFacts() {
  const data = loadFacts();
  const out = {};
  for (const [id, entry] of Object.entries(data.facts || {})) {
    if (entry?.status === 'verified') {
      out[id] = entry.value;
    }
  }
  return out;
}
