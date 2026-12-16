import { format } from 'date-fns';
import { TZDate } from '@date-fns/tz';

export const DISPLAY_TIMEZONE = 'Asia/Kolkata';

export function today(): string {
  return format(new TZDate(new Date(), DISPLAY_TIMEZONE), 'yyyy-MM-dd');
}
