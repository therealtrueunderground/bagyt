// The arithmetic behind the models and the answers of the quantitative lessons.
export const sum = list => list.reduce((a, b) => a + b, 0);
export const mean = list => sum(list) / list.length;
export function median(list) { const a = [...list].sort((x, y) => x - y), m = a.length >> 1; return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2; }
export const pocket = last => [500, 700, 800, 1000, last];
/** A school of 300: 60 use the library and 54 of them read for pleasure; of the other 240 it is 96. */
export const school = Object.freeze({ library: [54, 60], stadium: [16, 40], list: [25, 50], everyone: [150, 300] });
export const share = ([part, all]) => part / all * 100;
export const afterTwo = (price, off, on) => price * (1 - off / 100) * (1 + on / 100);
/** Minutes on the way: metres, km/h and minutes of waiting. */
export const minutes = (metres, speed, wait = 0) => metres / 1000 / speed * 60 + wait;
export const back = azimuth => (azimuth + 180) % 360;
export const profit = (count, price, cost, rent) => count * (price - cost) - rent;
export const breakEven = (price, cost, rent) => Math.ceil(rent / (price - cost));
export const perHundred = (price, grams) => price / grams * 100;
export const strength = (salt, water) => salt / (salt + water) * 100;
/** Years between two dates; a negative number is a year BCE. There was no year zero. */
export const between = (a, b) => b - a - (a < 0 && b > 0 ? 1 : 0);
const lengths = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
export const dayOfYear = (day, month) => day + sum(lengths.slice(0, month - 1));
/** Hours between sunrise and sunset for a latitude; refraction is left out. */
export function daylight(day, latitude) {
  const tilt = -23.44 * Math.cos(2 * Math.PI * (day + 10) / 365), rad = Math.PI / 180, x = -Math.tan(latitude * rad) * Math.tan(tilt * rad);
  return 24 * Math.acos(Math.min(1, Math.max(-1, x))) / Math.PI;
}
export const dimmer = times => times * times;
export const dip = ratio => ratio * ratio * 100;
/** Wavelength of the brightest colour in nanometres, by Wien's law. */
export const peak = kelvin => 2897772 / kelvin;
/** Invented series of the first flowering day: single years jump by a week, the whole drifts earlier. */
export const flowering = Object.freeze([112, 118, 109, 115, 111, 106, 114, 108, 103, 110, 105, 111, 102, 107, 100, 108, 104, 98, 105, 101]);
