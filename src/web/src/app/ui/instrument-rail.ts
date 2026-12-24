import { Component, computed, inject } from '@angular/core';
import { SORTS, Sort } from '../core/api';
import { CatalogStore } from '../core/catalog-store';
import { RATING_SCALE, REVIEWS_SCALE } from '../core/dial-scale';
import { FilterStore } from '../core/filter-store';
import { formatPrice } from '../core/format';
import { RadialDial } from './radial-dial';
import { RangeSlider } from './range-slider';

@Component({
  selector: 'app-instrument-rail',
  imports: [RadialDial, RangeSlider],
  template: `
    @let f = store.filters();
    <app-radial-dial label="Rating" [scale]="ratingScale" [value]="f.rating" [matches]="matchedRating()"
      (valueChange)="store.patch({ rating: $event })" />
    <app-radial-dial label="Reviews" [scale]="reviewsScale" [value]="f.reviews" [matches]="matchedReviews()"
      (valueChange)="store.patch({ reviews: $event })" />
    <p class="key"><span></span>Range covered by current matches</p>

    @if (bounds(); as b) {
      <app-range-slider label="Price" [min]="0" [max]="b.maxPrice" [step]="100" [format]="price"
        [value]="f.priceCents" (valueChange)="store.patch({ priceCents: $event })" />
      <app-range-slider label="Min discount" [min]="0" [max]="100" [step]="5" [format]="percent" [minOnly]="true"
        [value]="{ min: f.minDiscountPct, max: null }" (valueChange)="store.patch({ minDiscountPct: $event.min })" />
      <app-range-slider label="Release year" [min]="b.minYear" [max]="b.maxYear"
        [value]="f.year" (valueChange)="store.patch({ year: $event })" />
    }

    <label class="sort">
      <span class="label">Sort by</span>
      <select class="field" (change)="setSort($event)">
        @for (sort of sorts; track sort.value) {
          <option [value]="sort.value" [selected]="sort.value === f.sort">{{ sort.label }}</option>
        }
      </select>
    </label>
    <button type="button" class="btn" [disabled]="!store.isFiltered()" (click)="store.reset()">Clear all filters</button>
  `,
  styles: `
    :host { display: flex; flex-direction: column; gap: 12px; padding: 14px 18px; overflow-y: auto; background: var(--surface); border-right: 1px solid var(--line); }
    :host > * { flex-shrink: 0; }
    .key { display: flex; align-items: center; justify-content: center; gap: 6px; color: var(--muted); font-size: 11px; }
    .key span { width: 14px; height: 3px; border-radius: 2px; background: var(--point); }
    .sort { display: grid; gap: 4px; }
  `,
})
export class InstrumentRail {
  protected readonly store = inject(FilterStore);
  private readonly catalog = inject(CatalogStore);

  protected readonly ratingScale = RATING_SCALE;
  protected readonly reviewsScale = REVIEWS_SCALE;
  protected readonly sorts = SORTS;
  protected readonly price = (cents: number): string => formatPrice(cents);
  protected readonly percent = (value: number): string => `${value}%`;

  protected readonly matchedRating = computed(() => {
    const facets = this.catalog.facets();
    return { min: facets?.minRating ?? null, max: facets?.maxRating ?? null };
  });
  protected readonly matchedReviews = computed(() => {
    const facets = this.catalog.facets();
    return { min: facets?.minReviews ?? null, max: facets?.maxReviews ?? null };
  });

  protected readonly bounds = computed(() => {
    const all = this.catalog.catalog();
    if (!all || all.total === 0) return null;
    return {
      maxPrice: Math.max(100, Math.ceil((all.maxPriceCents ?? 0) / 100) * 100),
      minYear: all.years.at(0)?.year ?? 0,
      maxYear: all.years.at(-1)?.year ?? 0,
    };
  });

  protected setSort(event: Event): void {
    this.store.patch({ sort: (event.target as HTMLSelectElement).value as Sort });
  }
}
