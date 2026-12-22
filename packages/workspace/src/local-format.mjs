// Chromium ships without Kazakh date and number data and silently falls back to English.
const days = ['жс', 'дс', 'сс', 'ср', 'бс', 'жм', 'сб'];
const months = ['қаңтар', 'ақпан', 'наурыз', 'сәуір', 'мамыр', 'маусым', 'шілде', 'тамыз', 'қыркүйек', 'қазан', 'қараша', 'желтоқсан'];
/** Decimal comma and thin groups are the same in Russian and Kazakh. */
export const localNumber = (value, digits = 2) => new Intl.NumberFormat('ru-RU', { maximumFractionDigits: digits }).format(value);
export const localWeekday = (date, locale) => locale === 'kk' ? days[date.getUTCDay()] : new Intl.DateTimeFormat('ru-RU', { weekday: 'short', timeZone: 'UTC' }).format(date);
export const localDate = (date, locale) => locale === 'kk' ? `${date.getUTCDate()} ${months[date.getUTCMonth()]}` : new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'long', timeZone: 'UTC' }).format(date);
