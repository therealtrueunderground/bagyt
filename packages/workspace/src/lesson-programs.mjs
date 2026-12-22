// Small programs that a learner runs line by line. Each one really runs: `run` calls `at`
// with the number of the line and the variables after it, so the screen cannot disagree with the code.
const trace = (lines, run) => ({ lines, frames: (...input) => { const frames = []; run((line, vars) => frames.push({ line, vars: { ...vars } }), ...input); return frames; } });
export const boxes = Object.freeze([30, 70, 55, 80]);
const list = '[' + boxes.join(', ') + ']';

export const assignment = (a, b, c) => trace([`count = ${a}`, `count = count + ${b}`, `count = count * ${c}`], at => {
  let count = a; at(0, { count }); count += b; at(1, { count }); count *= c; at(2, { count });
});
const branches = (first, second) => trace([`if size > ${first[0]}:`, `    tray = "${first[1]}"`, `elif size > ${second[0]}:`, `    tray = "${second[1]}"`, 'else:', '    tray = "S"'], (at, size) => {
  at(0, { size }); if (size > first[0]) return at(1, { size, tray: first[1] });
  at(2, { size }); if (size > second[0]) return at(3, { size, tray: second[1] });
  at(4, { size }); at(5, { size, tray: 'S' });
});
export const branchWrong = branches([20, 'M'], [60, 'L']), branchRight = branches([60, 'L'], [20, 'M']);
export const adding = trace(['total = 0', 'for i in 1..n:', '    total = total + 2'], (at, n) => {
  let total = 0; at(0, { n, total }); for (let i = 1; i <= n; i++) { at(1, { n, i, total }); total += 2; at(2, { n, i, total }); }
});
export const counting = trace([`sizes = ${list}`, 'big = 0', 'for size in sizes:', '    if size >= limit:', '        big = big + 1'], (at, limit) => {
  let big = 0; at(0, { limit }); at(1, { limit, big });
  for (const size of boxes) { at(2, { limit, size, big }); at(3, { limit, size, big }); if (size >= limit) { big++; at(4, { limit, size, big }); } }
});
export const functions = trace(['def time(path, speed):', '    return path / speed', '', 'a = time(6, 2)', 'b = time(9, 3)', 'print(a + b)'], at => {
  at(3, {}); at(1, { path: 6, speed: 2 }); at(3, { a: 3 }); at(1, { path: 9, speed: 3 }); at(4, { a: 3, b: 3 }); at(5, { a: 3, b: 3, print: 6 });
});
const largest = last => trace([`sizes = ${list}`, 'best = 0', `for i in 0..${last}:`, '    if sizes[i] > best:', '        best = sizes[i]'], at => {
  let best = 0; at(0, {}); at(1, { best });
  for (let i = 0; i <= last; i++) { at(2, { i, best }); at(3, { i, 'sizes[i]': boxes[i], best }); if (boxes[i] > best) { best = boxes[i]; at(4, { i, 'sizes[i]': boxes[i], best }); } }
});
export const largestWrong = largest(2), largestRight = largest(3);
export const outcome = (program, ...input) => program.frames(...input).at(-1).vars;
