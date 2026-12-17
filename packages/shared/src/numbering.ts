export type NumberSequenceKey = 'QTN' | 'SO' | 'INV' | 'CN';

export function formatDocumentNumber(
  key: NumberSequenceKey,
  financialYear: string,
  sequence: number,
): string {
  const padded = String(sequence).padStart(4, '0');
  return `${key}/${financialYear}/${padded}`;
}
