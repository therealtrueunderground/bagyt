export type Span = { from: number; to: number }
export type Review = 'luck' | 'halves' | 'steps'
export const LAMPS: 16
export const ENOUGH: number
export const reaches: (burnt: number, lamp: number) => boolean
export function search(burnt: number, path: readonly number[]): Span
export const useful: (span: Span, lamp: number) => boolean
export function honest(burnt: number, path: unknown): boolean
export const review: (path: readonly number[]) => Review
