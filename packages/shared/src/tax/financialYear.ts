export function financialYear(date: string | Date): string {
  let year: number;
  let month: number;

  if (typeof date === 'string') {
    const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(date);
    if (!match) throw new Error(`Invalid date: ${date}`);
    year = Number(match[1]);
    month = Number(match[2]);
  } else {
    year = date.getUTCFullYear();
    month = date.getUTCMonth() + 1;
  }

  const startYear = month >= 4 ? year : year - 1;
  const endYear = startYear + 1;
  const start = String(startYear % 100).padStart(2, '0');
  const end = String(endYear % 100).padStart(2, '0');
  return `${start}-${end}`;
}
