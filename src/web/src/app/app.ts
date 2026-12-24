import { Component, inject } from '@angular/core';
import { CatalogStore } from './core/catalog-store';
import { FilterStore } from './core/filter-store';
import { DetailDrawer } from './ui/detail-drawer';
import { GameGrid } from './ui/game-grid';
import { InstrumentRail } from './ui/instrument-rail';
import { ScatterPlot } from './ui/scatter-plot';
import { TagWorkbench } from './ui/tag-workbench';
import { TopBar } from './ui/top-bar';

@Component({
  selector: 'app-root',
  imports: [DetailDrawer, GameGrid, InstrumentRail, ScatterPlot, TagWorkbench, TopBar],
  template: `
    <app-top-bar />
    <app-instrument-rail />
    <main>
      @if (catalog.error(); as error) {
        <div class="error" role="alert">
          {{ error }} <button type="button" class="btn" (click)="catalog.retry()">Try again</button>
        </div>
      }
      <app-tag-workbench />
      <div class="stage">
        @if (store.view() === 'split') { <app-scatter-plot /> }
        <app-game-grid />
      </div>
    </main>
    @if (catalog.selectedId() !== null) { <app-detail-drawer /> }
  `,
  styles: `
    :host { display: grid; grid-template: auto minmax(0, 1fr) / 300px minmax(0, 1fr); height: 100vh; }
    app-top-bar { grid-column: 1 / -1; }
    main { display: flex; flex-direction: column; min-height: 0; padding: 12px 0 0 14px; gap: 12px; }
    app-tag-workbench { padding-right: 14px; }
    .stage { flex: 1; display: grid; gap: 14px; align-content: start; min-height: 0; overflow-y: auto; padding: 0 14px 14px 0; }
    .error { display: flex; align-items: center; justify-content: space-between; margin-right: 14px; padding: 8px 12px; border: 1px solid var(--exclude); border-radius: var(--radius); }
  `,
})
export class App {
  protected readonly catalog = inject(CatalogStore);
  protected readonly store = inject(FilterStore);
}
