/**
 * Texts in any language, in MapLibre's own format: one flat dictionary with dotted keys. MapLibre's `locale` map option
 * takes the same object (it reads its keys, `NavigationControl.ZoomIn`, …, and ignores ours), so one dictionary
 * translates the map's controls and the library's parts together.
 *
 * A text is a template: `{name}` is a parameter, `{count, plural, one {# km} few {# km} other {# km}}` picks the
 * language's plural form (Intl.PluralRules; `=0 {…}` an exact number; `#` the number). Numbers are formatted by
 * Intl.NumberFormat in the language. Keys missing from the dictionary fall back to English one by one; a `format`
 * function can hand every key to another i18n library instead.
 */

/** The library's English texts: every key it reads, the type of a complete locale pack. */
export const ROUTE_MAP_EN = {
  'RouteMap.Region': 'Map of the route',
  'RouteMap.Whole': 'Whole route',
  'RouteMap.Note.start': 'Start and finish',
  'RouteMap.Note.food': 'Refreshments',
  'RouteMap.Note.drink': 'Water',
  'RouteMap.Note.caution': 'Caution',
  'RouteMap.Note.info': 'Information',
  'RouteMarkers.Km': '{km} km',
  'ElevationProfile.Label': 'Elevation profile, {min}–{max} m',
  'ElevationProfile.Axis': '{km}',
  'ElevationProfile.AxisLast': '{km} km',
  'ElevationProfile.Hover': '{km} km · {ele} m',
  'ElevationProfile.HoverNote': '{km} km · {ele} m · {note}',
  'ElevationProfile.HintMouse': 'Drag along the profile to pick a stretch.',
  'ElevationProfile.HintMouseStops': 'Drag along the profile to pick a stretch, or click between two refreshment stops (the dotted lines).',
  'ElevationProfile.HintTouch': 'Pick a stretch with two fingers on the profile.',
  'ElevationProfile.HintTouchStops': 'Pick a stretch with two fingers on the profile, or tap between two refreshment stops (the dotted lines).',
  'ElevationProfile.Keyboard': 'Arrow keys move along the route; with Shift they pick a stretch. Enter picks the stretch between two stops, Esc drops it.',
  'ElevationProfile.Stretch': '{from} → {to}',
  'ElevationProfile.Range': '{from}–{to} km',
  'ElevationProfile.Length': '{km} km',
  'ElevationProfile.Ascent': '↑ {m} m',
  'ElevationProfile.Descent': '↓ {m} m',
  'ElevationProfile.ClimbValue': '{km} km',
  'ElevationProfile.SteepValue': 'max. {grade} %',
  'ElevationProfile.ClimbStatus': '↑ {gain} m · Ø {avg} %',
  'ElevationProfile.SteepStatus': '{km} km · max. {grade} %',
  'ElevationProfile.LabelLength': 'length',
  'ElevationProfile.LabelAscent': 'climbing',
  'ElevationProfile.LabelDescent': 'descent',
  'ElevationProfile.LabelClimb': 'longest climb',
  'ElevationProfile.LabelMax': 'steepest',
  'ElevationProfile.TipStretch': 'The stretch between two stops on the route (start, refreshments, finish)',
  'ElevationProfile.TipRange': 'Where the stretch starts and ends, km from the start',
  'ElevationProfile.TipLength': 'Length of the stretch',
  'ElevationProfile.TipAscent': 'Climbing in the stretch: all its ascents added up',
  'ElevationProfile.TipDescent': 'Descent in the stretch: all its descents added up',
  'ElevationProfile.TipClimb': 'The longest climb in the stretch',
  'ElevationProfile.TipSteepest': 'The steepest climb in the stretch',
  'ElevationProfile.TipWhere': 'where',
  'ElevationProfile.TipGain': 'gain',
  'ElevationProfile.TipAverage': 'average gradient',
  'ElevationProfile.TipGrade': 'gradient over {window} m',
  'ElevationProfile.ClimbRule': 'A climb is a stretch averaging at least {min} %.',
  'ElevationProfile.ShowOnMap': 'Click to show it on the map.',
  'ElevationProfile.Spoken': '{title}: {rows}. {note}',
  'ElevationProfile.Clear': 'Show the whole route',
} as const;

export type RouteMapKey = keyof typeof ROUTE_MAP_EN;
/** A complete pack of the library's texts. */
export type RouteMapLocale = Record<RouteMapKey, string>;
/** Any flat dictionary: MapLibre's keys, the library's, your own. */
export type Locale = Record<string, string>;
export type Params = Record<string, string | number>;

export interface TranslatorOptions {
  /** The texts, MapLibre's format; missing keys fall back to English. */
  locale?: Locale;
  /** BCP 47 (cs, de-AT, …; cs_CZ is taken too): numbers and plural forms. Default: <html lang>, else en. */
  language?: string;
  /** Hand a key to your own i18n (i18next, FormatJS, …); undefined falls back to the dictionary. */
  format?: (key: string, params: Params) => string | undefined;
}

export interface Translator {
  readonly language: string;
  /** The dictionary as given (pass it to MapLibre's `locale` option: it translates the map's controls). */
  readonly locale: Locale;
  t(key: RouteMapKey | (string & {}), params?: Params): string;
  /** A number in the language with this many decimals. */
  number(value: number, digits?: number): string;
}

const documentLanguage = () => (typeof document !== 'undefined' && document.documentElement.lang) || 'en';

/**
 * A language tag `Intl` takes, whatever the page gives: `cs_CZ` (as PHP and POSIX write it) is `cs-CZ`, `cs_CZ.UTF-8` is
 * `cs`; English when there is no language in it. `Intl` throws on such a tag, and a page's <html lang> must not stop the map.
 */
export function languageTag(language: string): string {
  const tag = language.trim().replace(/_/g, '-');
  for (const candidate of [tag, tag.split(/[^a-z]/i)[0]!]) {
    try {
      Intl.getCanonicalLocales(candidate);
      return candidate;
    } catch { /* not a language tag */ }
  }
  return 'en';
}

/** Finds the `}` closing the `{` at `start`, counting nested braces. */
function closing(text: string, start: number): number {
  let depth = 0;
  for (let i = start; i < text.length; i++) {
    if (text[i] === '{') depth++;
    else if (text[i] === '}' && --depth === 0) return i;
  }
  return -1;
}

const plurals = new Map<string, Intl.PluralRules>();
/** One PluralRules per language: making one is costly, a message may be formatted on every move of the pointer. */
const pluralRules = (language: string) => {
  let rules = plurals.get(language);
  if (!rules) plurals.set(language, (rules = new Intl.PluralRules(languageTag(language))));
  return rules;
};

/** `#` in a plural branch is its number — but not inside a nested plural, whose own `#` is its own number. */
function hashes(branch: string, value: string): string {
  let depth = 0;
  let out = '';
  for (const c of branch) {
    if (c === '{') depth++;
    else if (c === '}') depth--;
    out += c === '#' && depth === 0 ? value : c;
  }
  return out;
}

export function formatMessage(template: string, params: Params, language: string, number: (n: number) => string): string {
  let out = '';
  let i = 0;
  while (i < template.length) {
    const open = template.indexOf('{', i);
    if (open < 0) { out += template.slice(i); break; }
    const end = closing(template, open);
    if (end < 0) { out += template.slice(i); break; }
    out += template.slice(i, open);
    const body = template.slice(open + 1, end);
    const plural = body.match(/^\s*(\w+)\s*,\s*plural\s*,([\s\S]*)$/);
    if (plural) {
      const value = Number(params[plural[1]!]);
      const branches = new Map<string, string>();
      const options = plural[2]!;
      for (let j = 0; j < options.length;) {
        const key = options.slice(j).match(/^\s*(=\d+|\w+)\s*\{/);
        if (!key) break;
        const from = j + key[0].length - 1;
        const to = closing(options, from);
        if (to < 0) break;
        branches.set(key[1]!, options.slice(from + 1, to));
        j = to + 1;
      }
      const branch = branches.get(`=${value}`) ?? branches.get(pluralRules(language).select(value)) ?? branches.get('other') ?? '';
      out += formatMessage(hashes(branch, number(value)), params, language, number);
    } else {
      const name = body.trim();
      out += Object.prototype.hasOwnProperty.call(params, name) ? String(params[name]) : `{${body}}`;
    }
    i = end + 1;
  }
  return out;
}

export function createTranslator(options: TranslatorOptions = {}): Translator {
  const language = languageTag(options.language ?? documentLanguage());
  const locale = options.locale ?? {};
  const formats = new Map<number, Intl.NumberFormat>();
  const number = (value: number, digits = 0) => {
    let format = formats.get(digits);
    if (!format) formats.set(digits, (format = new Intl.NumberFormat(language, { minimumFractionDigits: digits, maximumFractionDigits: digits })));
    return format.format(value);
  };
  const plainFormat = new Intl.NumberFormat(language);
  const plain = (n: number) => plainFormat.format(n);
  return {
    language,
    locale,
    number,
    t(key, params = {}) {
      const own = options.format?.(key, params);
      if (own !== undefined) return own;
      const template = locale[key] ?? (ROUTE_MAP_EN as Locale)[key];
      // a key without a text is given back as it is, never read as a template: a note's type (a GPX file's) is in it
      return template === undefined ? key : formatMessage(template, params, language, plain);
    },
  };
}

/** What a note is called: its title, else its type's text, else (a type without one, say a GPX file's) the type itself. */
export function noteTitle(tr: Pick<Translator, 't'>, note: { type: string; title?: string | null }): string {
  if (note.title) return note.title;
  const key = `RouteMap.Note.${note.type}`;
  const text = tr.t(key);
  return text === key ? note.type || tr.t('RouteMap.Note.info') : text;
}
