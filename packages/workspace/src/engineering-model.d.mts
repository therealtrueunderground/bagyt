export type Block = 'battery' | 'switch' | 'motor' | 'belt' | 'sensor' | 'rule' | 'sorter'
export type Puzzle = { fault: Block; volts: number; speed: number; size: number; threshold: number }
export type Reading = { value: number | 'A' | 'B' | null; norm: number | 'A' | 'B'; unit: 'volt' | 'ampere' | 'speed' | 'cm' | 'command'; tray?: 'A' | 'B' | null }
export const blocks: readonly Block[]
export function probe(puzzle: Puzzle, block: Block): Reading
export function symptom(puzzle: Puzzle): 'stopped' | 'wrong-tray'
export function dayNumber(date?: Date): number
