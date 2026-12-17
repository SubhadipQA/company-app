export const GSTIN_REGEX =
  /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;

export function normalizeGstin(gstin: string): string {
  return gstin.trim().toUpperCase();
}

export function isValidGstin(gstin: string, stateCode: string | null | undefined): boolean {
  if (!stateCode) return false;
  const normalized = normalizeGstin(gstin);
  return GSTIN_REGEX.test(normalized) && normalized.slice(0, 2) === stateCode;
}
