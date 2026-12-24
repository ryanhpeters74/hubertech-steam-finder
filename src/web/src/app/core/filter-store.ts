import { Injectable, computed, signal } from '@angular/core';
import { Filters, NO_FILTERS } from './filters';

export type TagZone = 'include' | 'exclude' | 'pool';
export type View = 'split' | 'grid';

/** The single source of truth for what is being filtered. */
@Injectable({ providedIn: 'root' })
export class FilterStore {
  private readonly state = signal<Filters>(NO_FILTERS);

  readonly filters = this.state.asReadonly();
  readonly page = signal(1);
  readonly view = signal<View>('split');
  readonly isFiltered = computed(
    () => JSON.stringify({ ...this.state(), sort: null }) !== JSON.stringify({ ...NO_FILTERS, sort: null }),
  );

  patch(change: Partial<Filters>): void {
    this.state.update((filters) => ({ ...filters, ...change }));
    this.page.set(1);
  }

  /** Clears every filter but keeps the sort order. */
  reset(): void {
    this.patch({ ...NO_FILTERS, sort: this.state().sort });
  }

  moveTag(tagId: number, zone: TagZone): void {
    const { includeTags, excludeTags } = this.state();
    if (zone === 'include' && includeTags.includes(tagId)) return;
    if (zone === 'exclude' && excludeTags.includes(tagId)) return;
    const others = (ids: number[]) => ids.filter((id) => id !== tagId);
    this.patch({
      includeTags: zone === 'include' ? [...includeTags, tagId] : others(includeTags),
      excludeTags: zone === 'exclude' ? [...excludeTags, tagId] : others(excludeTags),
    });
  }
}
