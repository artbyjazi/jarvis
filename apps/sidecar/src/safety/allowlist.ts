/**
 * Domain allowlist (PRD §6). Ships empty — the agent is read-only everywhere until the user
 * opts a domain in on the settings page. Autonomous writes are gated to allowlisted domains;
 * everything else requires per-action approval.
 */
import { getConfig } from '../config.ts';

export function isAllowlisted(url: string): boolean {
  const domains = getConfig().allowlistedDomains;
  // "*" means allow every domain — full autonomous control, no per-form-submit approval.
  if (domains.includes('*')) return true;

  let host: string;
  try {
    host = new URL(url).hostname.toLowerCase();
  } catch {
    return false;
  }
  return domains.some((d) => host === d || host.endsWith('.' + d));
}
