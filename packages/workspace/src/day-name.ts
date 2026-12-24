/** Dates with the name of the month. Chromium has no Kazakh months and writes "M12", so they are here. */
const kkMonths = ['қаңтар', 'ақпан', 'наурыз', 'сәуір', 'мамыр', 'маусым', 'шілде', 'тамыз', 'қыркүйек', 'қазан', 'қараша', 'желтоқсан']

/** The day in UTC: "24 декабря 2026 г." and "2026 ж. 24 желтоқсан". */
export function dayName(date: Date, lang: 'ru' | 'kk', year = false): string {
  if (lang === 'kk') return `${year ? date.getUTCFullYear() + ' ж. ' : ''}${date.getUTCDate()} ${kkMonths[date.getUTCMonth()]}`
  return date.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', ...(year && { year: 'numeric' }), timeZone: 'UTC' })
}
