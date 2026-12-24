import { CdkDrag, CdkDragDrop, CdkDropList, CdkDropListGroup } from '@angular/cdk/drag-drop';
import { Component, computed, inject, signal } from '@angular/core';
import { CatalogStore } from '../core/catalog-store';
import { FilterStore, TagZone } from '../core/filter-store';

const POOL_LIMIT = 120;

@Component({
  selector: 'app-tag-workbench',
  imports: [CdkDrag, CdkDropList, CdkDropListGroup],
  template: `
    <div class="bench" cdkDropListGroup>
      @for (bucket of buckets(); track bucket.zone) {
        <section [class]="'bucket ' + bucket.zone">
          <h2 class="label">{{ bucket.title }}</h2>
          <ul class="chips" cdkDropList cdkDropListOrientation="mixed" cdkDropListSortingDisabled
            (cdkDropListDropped)="drop($event, bucket.zone)">
            @for (tag of bucket.tags; track tag.tagId) {
              <li class="chip" cdkDrag [cdkDragData]="tag.tagId">
                <button type="button" class="name" (click)="click($event, tag.tagId)"
                  (contextmenu)="exclude($event, tag.tagId)">{{ tag.name }}</button>
                <button type="button" class="remove" [attr.aria-label]="'Remove ' + tag.name"
                  (click)="store.moveTag(tag.tagId, 'pool')">×</button>
              </li>
            } @empty {
              <li class="hint">{{ bucket.hint }}</li>
            }
          </ul>
        </section>
      }
      <section class="pool">
        <div class="pool-head">
          <h2 class="label">Available tags</h2>
          <input #quick class="field" type="search" placeholder="Find a tag" aria-label="Find a tag"
            [value]="query()" (input)="query.set(quick.value)" />
          <span class="hint">Click includes, right-click excludes, or drag</span>
          @if (pool().more > 0) { <span class="hint num">+{{ pool().more }} not shown</span> }
        </div>
        <ul class="chips cloud" cdkDropList cdkDropListOrientation="mixed" cdkDropListSortingDisabled
          (cdkDropListDropped)="drop($event, 'pool')">
          @for (tag of pool().tags; track tag.tagId) {
            <li class="chip" cdkDrag [cdkDragData]="tag.tagId" [style.font-size.px]="tag.size">
              <button type="button" class="name" (click)="click($event, tag.tagId)"
                (contextmenu)="exclude($event, tag.tagId)">{{ tag.name }}
                <span class="count num">{{ tag.count }}</span></button>
            </li>
          } @empty {
            <li class="hint">No tags match.</li>
          }
        </ul>
      </section>
    </div>
  `,
  styles: `
    .bench { display: grid; grid-template-columns: minmax(150px, 1fr) minmax(150px, 1fr) 3fr; gap: 10px; height: 138px; }
    section { display: flex; flex-direction: column; min-height: 0; min-width: 0; padding: 8px 10px; background: var(--surface); border: 1px solid var(--line); border-radius: var(--radius); }
    .include { border-color: color-mix(in srgb, var(--include) 45%, var(--line)); }
    .include h2 { color: var(--include); }
    .exclude { border-color: color-mix(in srgb, var(--exclude) 45%, var(--line)); }
    .exclude h2 { color: #f87171; }
    .chips { flex: 1; display: flex; flex-wrap: wrap; align-content: flex-start; align-items: center; gap: 5px; min-height: 0; margin-top: 6px; overflow-y: auto; border-radius: 6px; }
    .chips.cdk-drop-list-receiving, .chips.cdk-drop-list-dragging { background: color-mix(in srgb, var(--text) 4%, transparent); }
    .chip { display: inline-flex; border: 1px solid var(--line); border-radius: 999px; background: var(--raised); cursor: grab; }
    .chip:hover { border-color: var(--muted); }
    .name { padding: 2px 9px; cursor: inherit; }
    .include .chip { border-color: var(--include); color: #86efac; }
    .exclude .chip { border-color: var(--exclude); color: #fca5a5; }
    .exclude .name { text-decoration: line-through; }
    .remove { padding: 0 9px 0 2px; font-size: 15px; line-height: 1; }
    .count { color: var(--muted); font-size: 10px; }
    .cdk-drag-placeholder { opacity: 0.35; }
    .pool-head { display: flex; align-items: center; gap: 10px; overflow: hidden; white-space: nowrap; }
    .pool-head .field { width: 150px; height: 24px; flex-shrink: 0; }
    .hint { color: var(--muted); font-size: 11px; }
    @media (max-width: 1150px) { .pool-head .hint { display: none; } }
  `,
})
export class TagWorkbench {
  protected readonly store = inject(FilterStore);
  private readonly catalog = inject(CatalogStore);

  protected readonly query = signal('');

  protected readonly buckets = computed(() => {
    const { includeTags, excludeTags } = this.store.filters();
    const names = this.catalog.tagNames();
    const named = (ids: number[]) => ids.map((tagId) => ({ tagId, name: names.get(tagId) ?? `Tag ${tagId}` }));
    return [
      { zone: 'include' as const, title: '+ Include', hint: 'Games must have every tag here', tags: named(includeTags) },
      { zone: 'exclude' as const, title: '− Exclude', hint: 'Games with any tag here are left out', tags: named(excludeTags) },
    ];
  });

  protected readonly pool = computed(() => {
    const { includeTags, excludeTags } = this.store.filters();
    const used = new Set([...includeTags, ...excludeTags]);
    const query = this.query().trim().toLowerCase();
    const free = (this.catalog.facets()?.tags ?? []).filter(
      (tag) => !used.has(tag.tagId) && tag.name.toLowerCase().includes(query),
    );
    const top = Math.log1p(free[0]?.count ?? 1);
    return {
      tags: free.slice(0, POOL_LIMIT).map((tag) => ({ ...tag, size: 11 + 3 * (Math.log1p(tag.count) / top) })),
      more: Math.max(0, free.length - POOL_LIMIT),
    };
  });

  /** Shift+click also excludes, so that keyboard users can (Shift+Enter). */
  protected click(event: MouseEvent, tagId: number): void {
    this.store.moveTag(tagId, event.shiftKey ? 'exclude' : 'include');
  }

  protected exclude(event: Event, tagId: number): void {
    event.preventDefault();
    this.store.moveTag(tagId, 'exclude');
  }

  protected drop(event: CdkDragDrop<unknown>, zone: TagZone): void {
    if (event.previousContainer !== event.container) this.store.moveTag(event.item.data as number, zone);
  }
}
