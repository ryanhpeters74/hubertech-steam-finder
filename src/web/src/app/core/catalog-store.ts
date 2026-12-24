import { HttpClient } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { toObservable } from '@angular/core/rxjs-interop';
import { EMPTY, catchError, debounceTime, switchMap, tap } from 'rxjs';
import { Facets, GameDetails, GameFlags, ScatterPoint, SearchResult } from './api';
import { FilterStore } from './filter-store';
import { NO_FILTERS, QueryParams, toParams } from './filters';

const PAGE_SIZE = 48;
const UNREACHABLE = 'The SteamFinder API did not respond. Check that it is still running.';

interface Request {
  url: string;
  params: QueryParams;
}

/** Loads whatever the current filters ask for. Earlier results stay visible until new ones arrive. */
@Injectable({ providedIn: 'root' })
export class CatalogStore {
  private readonly http = inject(HttpClient);
  private readonly store = inject(FilterStore);
  private readonly revision = signal(0);

  readonly results = signal<SearchResult | undefined>(undefined);
  readonly points = signal<ScatterPoint[]>([]);
  readonly facets = signal<Facets | undefined>(undefined);
  /** Facets of the whole catalog. They give the sliders fixed ranges and every tag a name. */
  readonly catalog = signal<Facets | undefined>(undefined);
  readonly details = signal<GameDetails | undefined>(undefined);
  readonly selectedId = signal<number | null>(null);
  readonly busy = signal(true);
  readonly error = signal<string | null>(null);

  readonly pageCount = computed(() => Math.max(1, Math.ceil((this.results()?.total ?? 0) / PAGE_SIZE)));
  readonly tagNames = computed(() => new Map(this.catalog()?.tags.map((tag) => [tag.tagId, tag.name])));

  constructor() {
    this.load<Facets>(
      () => ({ url: '/api/facets', params: { includeHidden: true } }),
      (facets) => this.catalog.set(facets),
    );
    this.load<Facets>(
      () => ({ url: '/api/facets', params: toParams(this.store.filters()) }),
      (facets) => this.facets.set(facets),
    );
    // Rating and reviews are left out: the chart shows them as its brush, over all other matches.
    this.load<ScatterPoint[]>(
      () => ({
        url: '/api/games/scatter',
        params: toParams({
          ...this.store.filters(),
          rating: NO_FILTERS.rating,
          reviews: NO_FILTERS.reviews,
        }),
      }),
      (points) => this.points.set(points),
    );
    this.load<SearchResult>(
      () => ({
        url: '/api/games/search',
        params: {
          ...toParams(this.store.filters()),
          sort: this.store.filters().sort,
          page: this.store.page(),
          pageSize: PAGE_SIZE,
        },
      }),
      (results) => {
        this.results.set(results);
        this.busy.set(false);
        // Hiding the last game of the last page leaves that page empty.
        if (this.store.page() > this.pageCount()) this.store.page.set(this.pageCount());
      },
      () => this.busy.set(true),
    );
    this.load<GameDetails>(
      () => (this.selectedId() === null ? null : { url: `/api/games/${this.selectedId()}`, params: {} }),
      (details) => this.details.set(details),
      undefined,
      0,
    );
  }

  retry(): void {
    this.revision.update((n) => n + 1);
  }

  open(appId: number): void {
    if (this.details()?.appId !== appId) this.details.set(undefined);
    this.selectedId.set(appId);
  }

  close(): void {
    this.selectedId.set(null);
  }

  setFlags(appId: number, change: Partial<GameFlags>): void {
    this.http.patch<GameFlags>(`/api/games/${appId}/flags`, change).subscribe({
      next: (flags) => {
        this.results.update(
          (r) => r && { ...r, items: r.items.map((g) => (g.appId === appId ? { ...g, flags } : g)) },
        );
        this.details.update((d) => (d?.appId === appId ? { ...d, flags } : d));
        this.revision.update((n) => n + 1);
      },
      error: () => this.error.set('That change was not saved. ' + UNREACHABLE),
    });
  }

  private load<T>(
    request: () => Request | null,
    accept: (value: T) => void,
    started: () => void = () => {},
    debounceMs = 150,
  ): void {
    const pending = computed(() => ({ request: request(), revision: this.revision() }), {
      equal: (a, b) => JSON.stringify(a) === JSON.stringify(b),
    });
    toObservable(pending)
      .pipe(
        tap(started),
        debounceTime(debounceMs),
        // A null request still passes through switchMap so that it cancels one in flight.
        switchMap(({ request }) =>
          request === null
            ? EMPTY
            : this.http.get<T>(request.url, { params: request.params }).pipe(
                tap(() => this.error.set(null)),
                catchError(() => {
                  this.error.set(UNREACHABLE);
                  this.busy.set(false);
                  return EMPTY;
                }),
              ),
        ),
      )
      .subscribe(accept);
  }
}
