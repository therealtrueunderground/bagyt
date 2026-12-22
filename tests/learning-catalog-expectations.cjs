const assert = require('node:assert/strict');
const original = [
  'moon-phases', 'earth-layers', 'station-scale', 'station-volume', 'station-resources', 'signal-delay',
  'observation-data', 'sorter-observation', 'virtual-circuit', 'logic-condition', 'reading-evidence', 'cover-contrast',
  'conveyor-motion', 'history-draft', 'history-label', 'sample-variation', 'stellar-distance', 'stellar-background',
];
const engineering = [
  'choose-resistor', 'two-loads', 'motor-power', 'gear-ratio', 'line-rate', 'sensor-threshold', 'sensor-sampling',
  'logic-gates', 'logic-memory', 'logic-timer', 'feedback-speed', 'fault-finding', 'line-project',
];
const subjects = {
  'water-changes': ['water-phases', 'salt-in-water', 'water-ledger'],
  'season-signals': ['calendar-gap', 'season-overlap', 'green-map'],
  'clear-writing': ['notice-facts', 'clear-actor', 'two-language-poster'],
  'city-geography': ['plan-scale', 'route-length', 'map-limits'],
  'time-economics': ['time-limit', 'opportunity-cost', 'last-half-hour'],
};
const continued = {
  programming: ['variable-trace', 'branch-order', 'loop-total', 'list-count', 'function-reuse', 'find-bug'],
  russian: ['main-idea', 'fact-opinion', 'cause-order', 'between-lines', 'two-sources', 'exact-summary'],
  'clear-writing': ['plain-words', 'notice-numbers', 'reader-first'],
};
function expectCatalog(ids) {
  const expected = [...original, ...engineering, ...Object.values(subjects).flat(), ...Object.values(continued).flat()];
  assert.deepEqual([...ids].sort(), expected.sort(), 'Published lessons must be unique and accounted for');
}
module.exports = {expectCatalog, subjects, engineering, continued};
