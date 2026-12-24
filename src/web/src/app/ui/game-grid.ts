import { Component, ElementRef, inject } from '@angular/core';
import { CatalogStore } from '../core/catalog-store';
import { FilterStore } from '../core/filter-store';
import { formatCount } from '../core/format';
import { GameCard } from './game-card';

@Component({
  selector: 'app-game-grid',
  imports: [GameCard],
  template: `
    @if (catalog.results(); as results) {
      <h2 class="label" aria-live="polite">{{ count(results.total) }} {{ results.total === 1 ? 'game' : 'games' }}</h2>
      <div class="cards" [class.stale]="catalog.busy()">
        @for (game of results.items; track game.appId) {
          <app-game-card [game]="game" />
        }
      </div>
      @if (results.total === 0) {
        <div class="empty">
          @if (store.isFiltered()) {
            <p>No games match these filters.</p>
            <button type="button" class="btn" (click)="store.reset()">Clear all filters</button>
          } @else {
            <p>The catalog is empty. Run the ingester to fill it, then reload this page.</p>
          }
        </div>
      }
      @if (catalog.pageCount() > 1) {
        <nav aria-label="Pages">
          <button type="button" class="btn" [disabled]="store.page() === 1" (click)="go(-1)">Previous</button>
          <span class="num">{{ store.page() }} / {{ catalog.pageCount() }}</span>
          <button type="button" class="btn" [disabled]="store.page() >= catalog.pageCount()" (click)="go(1)">Next</button>
        </nav>
      }
    }
  `,
  styles: `
    :host { display: block; scroll-margin-top: 10px; }
    .cards { display: grid; grid-template-columns: repeat(auto-fill, minmax(236px, 1fr)); gap: 12px; margin-top: 8px; transition: opacity 120ms; }
    .stale { opacity: 0.6; }
    .empty { display: grid; justify-items: center; gap: 12px; padding: 48px 0; color: var(--muted); }
    nav { display: flex; align-items: center; justify-content: center; gap: 14px; padding: 18px 0 6px; }
  `,
})
export class GameGrid {
  protected readonly catalog = inject(CatalogStore);
  protected readonly store = inject(FilterStore);
  protected readonly count = formatCount;
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  protected go(step: number): void {
    this.store.page.update((page) => page + step);
    this.host.nativeElement.scrollIntoView();
  }
}
