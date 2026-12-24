import { Sort, SORTS } from './api';

/** A null end is open: it sends no limit to the API. */
export interface Range {
  min: number | null;
  max: number | null;
}

export interface Filters {
  text: string;
  includeTags: number[];
  excludeTags: number[];
  rating: Range;
  reviews: Range;
  priceCents: Range;
  year: Range;
  minDiscountPct: number | null;
  hideOwned: boolean;
  showHidden: boolean;
  shortlistedOnly: boolean;
  sort: Sort;
}

export type QueryParams = Record<string, string | number | boolean | number[]>;

const OPEN: Range = { min: null, max: null };

export const NO_FILTERS: Filters = {
  text: '',
  includeTags: [],
  excludeTags: [],
  rating: OPEN,
  reviews: OPEN,
  priceCents: OPEN,
  year: OPEN,
  minDiscountPct: null,
  hideOwned: false,
  showHidden: false,
  shortlistedOnly: false,
  sort: 'score',
};

export const isOpen = (range: Range): boolean => range.min === null && range.max === null;

/** Every filter the search, scatter and facet endpoints share. */
export function toParams(f: Filters): QueryParams {
  const params: Record<string, QueryParams[string] | null> = {
    text: f.text.trim() || null,
    includeTags: f.includeTags.length ? f.includeTags : null,
    excludeTags: f.excludeTags.length ? f.excludeTags : null,
    minRating: f.rating.min,
    maxRating: f.rating.max,
    minReviews: f.reviews.min,
    maxReviews: f.reviews.max,
    minPriceCents: f.priceCents.min,
    maxPriceCents: f.priceCents.max,
    minYear: f.year.min,
    maxYear: f.year.max,
    minDiscountPct: f.minDiscountPct,
    owned: f.hideOwned ? false : null,
    includeHidden: f.showHidden || null,
    shortlisted: f.shortlistedOnly || null,
  };
  return Object.fromEntries(Object.entries(params).filter(([, value]) => value !== null)) as QueryParams;
}

/** Reads a saved preset, falling back to "no filter" for anything missing or malformed. */
export function fromPayload(payload: unknown): Filters {
  const p = (typeof payload === 'object' && payload !== null ? payload : {}) as Record<string, unknown>;
  const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
  const ids = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is number => Number.isInteger(x)) : []);
  const range = (v: unknown): Range => {
    const r = (typeof v === 'object' && v !== null ? v : {}) as Record<string, unknown>;
    return { min: num(r['min']), max: num(r['max']) };
  };
  const include = ids(p['includeTags']);
  return {
    text: typeof p['text'] === 'string' ? p['text'] : '',
    includeTags: include,
    excludeTags: ids(p['excludeTags']).filter((id) => !include.includes(id)),
    rating: range(p['rating']),
    reviews: range(p['reviews']),
    priceCents: range(p['priceCents']),
    year: range(p['year']),
    minDiscountPct: num(p['minDiscountPct']),
    hideOwned: p['hideOwned'] === true,
    showHidden: p['showHidden'] === true,
    shortlistedOnly: p['shortlistedOnly'] === true,
    sort: SORTS.find((s) => s.value === p['sort'])?.value ?? 'score',
  };
}
