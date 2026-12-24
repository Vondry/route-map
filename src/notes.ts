import type { RouteNote } from './types.js';

export interface NoteTypes { stops?: string[]; cautions?: string[]; start?: string }

/** Which note types are stops, cautions, the start. */
export const noteTypesOf = (types: NoteTypes = {}): Required<NoteTypes> =>
  ({ stops: types.stops ?? ['food', 'drink'], cautions: types.cautions ?? ['caution'], start: types.start ?? 'start' });

/** Pins at most by default: each is an element the browser moves with the map, and a visitor's file may have any number. */
export const MAX_PINS = 1000;

/**
 * The notes with a place on the map, by index: those that get a pin, and those left for the map to draw as points when
 * there are over `most`. The start, the stops and the cautions get their pins first.
 */
export function placeNotes(notes: readonly RouteNote[], most: number, types?: NoteTypes): { pins: number[]; points: number[] } {
  const placed = notes.flatMap((n, i) => (n.lat == null || n.lng == null ? [] : [i]));
  if (placed.length <= most) return { pins: placed, points: [] };
  const { stops, cautions, start } = noteTypesOf(types);
  const first = new Set([start, ...stops, ...cautions]);
  const matters = (i: number) => first.has(notes[i]!.type);
  const pins = new Set([...placed.filter(matters), ...placed.filter((i) => !matters(i))].slice(0, Math.max(0, most)));
  return { pins: placed.filter((i) => pins.has(i)), points: placed.filter((i) => !pins.has(i)) };
}
