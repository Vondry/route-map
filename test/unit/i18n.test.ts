import { describe, expect, it } from 'vitest';
import { createTranslator, formatMessage, noteTitle, ROUTE_MAP_EN } from '../../src/i18n.js';
import cs from '../../src/locales/cs.js';
import de from '../../src/locales/de.js';
import en from '../../src/locales/en.js';
import pl from '../../src/locales/pl.js';
import sk from '../../src/locales/sk.js';
import { MAPLIBRE_EN } from '../../src/locales/maplibre.js';

const KM = '{count, plural, =0 {no km} one {# kilometr} few {# kilometry} many {# kilometru} other {# kilometrů}}';

describe('formatMessage', () => {
  const plain = (n: number) => String(n);
  it('fills named parameters, keeps unknown ones', () => {
    expect(formatMessage('{km} km · {ele} m', { km: '12,5', ele: 412 }, 'cs', plain)).toBe('12,5 km · 412 m');
    expect(formatMessage('{missing}!', {}, 'en', plain)).toBe('{missing}!');
  });

  it('plural forms by Intl.PluralRules, exact numbers first, # the number', () => {
    const t = (count: number) => formatMessage(KM, { count }, 'cs', plain);
    expect([0, 1, 2, 5, 1.5].map(t)).toEqual(['no km', '1 kilometr', '2 kilometry', '5 kilometrů', '1.5 kilometru']);
    expect(formatMessage('{n, plural, one {# map} other {# maps on {sheets} sheets}}', { n: 6, sheets: 2 }, 'en', plain)).toBe('6 maps on 2 sheets');
    expect(formatMessage('{n, plural, one {# map}}', { n: 3 }, 'en', plain)).toBe('');
  });

  it('broken templates are returned as they are', () => {
    expect(formatMessage('{open', {}, 'en', plain)).toBe('{open');
    expect(formatMessage('{n, plural, one {x', { n: 1 }, 'en', plain)).toBe('{n, plural, one {x');
    expect(formatMessage('{n, plural, one {x} other}', { n: 2 }, 'en', plain)).toBe('');
  });
});

describe('createTranslator', () => {
  it('the dictionary, then English key by key, then the key itself', () => {
    const t = createTranslator({ locale: { 'RouteMap.Whole': 'Celá trasa' }, language: 'cs' });
    expect(t.t('RouteMap.Whole')).toBe('Celá trasa');
    expect(t.t('RouteMap.Region')).toBe(ROUTE_MAP_EN['RouteMap.Region']);
    expect(t.t('My.Own')).toBe('My.Own');
    expect(t.locale).toEqual({ 'RouteMap.Whole': 'Celá trasa' });
  });

  it('numbers in the language', () => {
    expect(createTranslator({ language: 'cs' }).number(12.53, 1)).toBe('12,5');
    expect(createTranslator({ language: 'en' }).number(12.53, 1)).toBe('12.5');
    expect(createTranslator({ language: 'de' }).number(1234)).toBe('1.234');
    expect(createTranslator({ language: 'cs' }).t('RouteMarkers.Km', { km: 10 })).toBe('10 km');
  });

  it('a format hook first, the dictionary when it gives nothing', () => {
    const t = createTranslator({ format: (key, params) => (key === 'RouteMarkers.Km' ? `${params.km} kilometres` : undefined) });
    expect(t.t('RouteMarkers.Km', { km: 20 })).toBe('20 kilometres');
    expect(t.t('RouteMap.Whole')).toBe('Whole route');
  });

  it('the language of the page by default, English without one', () => {
    expect(createTranslator().language).toBe('en');
    expect(createTranslator({ language: ' ' }).language).toBe('en');
  });

  it('a language tag Intl refuses does not stop the map: cs_CZ is cs-CZ, else its language, else English', () => {
    const t = createTranslator({ language: 'cs_CZ' });
    expect(t.language).toBe('cs-CZ');
    expect(t.number(12.53, 1)).toBe('12,5');
    expect(createTranslator({ language: 'cs_CZ.UTF-8' }).language).toBe('cs');
    expect(createTranslator({ language: 'de-AT' }).language).toBe('de-AT');
    for (const language of ['C', '!', '_']) expect(createTranslator({ language }).language).toBe('en');
    expect(formatMessage(KM, { count: 2 }, 'cs_CZ', String)).toBe('2 kilometry');
  });
});

describe('locale packs', () => {
  const packs = { cs, de, en, pl, sk };
  const keys = [...Object.keys(MAPLIBRE_EN), ...Object.keys(ROUTE_MAP_EN)].sort();
  it.each(Object.entries(packs))('%s has every key of MapLibre and the library, none empty', (_, pack) => {
    expect(Object.keys(pack).sort()).toEqual(keys);
    for (const [key, value] of Object.entries(pack)) expect(value.trim(), key).not.toBe('');
  });

  it.each(Object.entries(packs))('%s keeps the parameters of every English text', (_, pack) => {
    const params = (text: string) => [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
    for (const [key, english] of Object.entries(ROUTE_MAP_EN)) expect(params((pack as Record<string, string>)[key]!), key).toEqual(params(english));
  });
});

describe('formatMessage edge cases', () => {
  const plain = (n: number) => String(n);
  it('takes only the given parameters, never Object.prototype\'s', () => {
    expect(formatMessage('{toString} {constructor}', {}, 'en', plain)).toBe('{toString} {constructor}');
    expect(formatMessage('{toString}', { toString: 'x' } as never, 'en', plain)).toBe('x');
  });

  it('# in a nested plural is the nested number', () => {
    const message = '{a, plural, one {# item ({b, plural, one {# sub} other {# subs}})} other {# items}}';
    expect(formatMessage(message, { a: 1, b: 2 }, 'en', plain)).toBe('1 item (2 subs)');
    expect(formatMessage(message, { a: 3, b: 1 }, 'en', plain)).toBe('3 items');
  });
});

describe('noteTitle', () => {
  it('its title, its type\'s text, else the type itself: never a key', () => {
    const tr = createTranslator({ language: 'en' });
    expect(noteTitle(tr, { type: 'food', title: 'Pyšel' })).toBe('Pyšel');
    expect(noteTitle(tr, { type: 'food' })).toBe('Refreshments');
    expect(noteTitle(tr, { type: 'Summit' })).toBe('Summit');
    expect(noteTitle(tr, { type: '' })).toBe('Information');
  });

  it('a type is the route\'s data, never a template', () => {
    const tr = createTranslator({ language: 'en' });
    for (const type of ['{a, plural, other {many #}}', '{km}', '{', '{a,plural,other{'.repeat(20_000) + '}}'.repeat(20_000)]) {
      expect(noteTitle(tr, { type }) === type, type.slice(0, 40)).toBe(true);
    }
  });
});
