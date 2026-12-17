import { format } from 'date-fns';
import { TZDate } from '@date-fns/tz';

export const DISPLAY_TIMEZONE = 'Asia/Kolkata';

export function today(): string {
  return format(new TZDate(new Date(), DISPLAY_TIMEZONE), 'yyyy-MM-dd');
}

export function addDays(date: string, days: number): string {
  const parsed = new Date(`${date}T00:00:00.000Z`);
  if (Number.isNaN(parsed.getTime())) throw new Error(`Invalid date: ${date}`);
  parsed.setUTCDate(parsed.getUTCDate() + days);
  return parsed.toISOString().slice(0, 10);
}
