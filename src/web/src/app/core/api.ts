/** Shapes returned by the SteamFinder API. */
export interface GameFlags {
  isOwned: boolean;
  isHidden: boolean;
  isShortlisted: boolean;
}

export interface GameSummary {
  appId: number;
  name: string;
  releaseYear: number | null;
  priceCents: number | null;
  discountPct: number;
  totalReviews: number;
  positivePct: number;
  wilsonScore: number;
  headerImage: string | null;
  trailerUrl: string | null;
  topTags: string[];
  flags: GameFlags;
}

export interface SearchResult {
  total: number;
  page: number;
  pageSize: number;
  items: GameSummary[];
}

export interface ScatterPoint {
  appId: number;
  name: string;
  totalReviews: number;
  positivePct: number;
  priceCents: number | null;
  discountPct: number;
}

export interface TagFacet {
  tagId: number;
  name: string;
  count: number;
}

export interface Facets {
  total: number;
  onSale: number;
  minPriceCents: number | null;
  maxPriceCents: number | null;
  minReviews: number | null;
  maxReviews: number | null;
  minRating: number | null;
  maxRating: number | null;
  tags: TagFacet[];
  years: { year: number; count: number }[];
}

export interface GameDetails {
  appId: number;
  name: string;
  releaseDate: string | null;
  priceCents: number | null;
  discountPct: number;
  totalReviews: number;
  totalPositive: number;
  positivePct: number;
  wilsonScore: number;
  shortDescription: string | null;
  headerImage: string | null;
  trailerUrl: string | null;
  lastSyncedUtc: string;
  tags: { tagId: number; name: string; weight: number }[];
  priceHistory: { dateUtc: string; priceCents: number; discountPct: number }[];
  flags: GameFlags;
}

export interface Preset {
  id: number;
  name: string;
  payload: unknown;
}

export interface SyncStatus {
  running: boolean;
  phase: 'prices' | 'reviews' | null;
  done: number;
  total: number;
  message: string | null;
  failed: boolean;
  pricesSyncedUtc: string | null;
}

export const SORTS = [
  { value: 'score', label: 'Best score' },
  { value: 'rating', label: 'Highest rating' },
  { value: 'reviews', label: 'Most reviews' },
  { value: 'newest', label: 'Newest' },
  { value: 'discount', label: 'Biggest discount' },
  { value: 'price', label: 'Lowest price' },
  { value: 'name', label: 'Name A–Z' },
] as const;

export type Sort = (typeof SORTS)[number]['value'];
