import { Component, inject } from '@angular/core';
import { FilterStore } from '../core/filter-store';
import { PresetMenu } from './preset-menu';
import { SyncControl } from './sync-control';

@Component({
  selector: 'app-top-bar',
  imports: [PresetMenu, SyncControl],
  template: `
    @let f = store.filters();
    <h1>Hubertech <span>SteamFinder</span></h1>
    <input #search class="field search" type="search" placeholder="Search names and descriptions"
      aria-label="Search names and descriptions" [value]="f.text" (input)="store.patch({ text: search.value })" />
    <app-preset-menu />
    <div class="group">
      <button type="button" class="btn" [attr.aria-pressed]="f.hideOwned"
        (click)="store.patch({ hideOwned: !f.hideOwned })">Hide owned</button>
      <button type="button" class="btn" [attr.aria-pressed]="f.showHidden"
        (click)="store.patch({ showHidden: !f.showHidden })">Show hidden</button>
      <button type="button" class="btn" [attr.aria-pressed]="f.shortlistedOnly"
        (click)="store.patch({ shortlistedOnly: !f.shortlistedOnly })">Shortlisted only</button>
    </div>
    <div class="group" role="group" aria-label="View">
      <button type="button" class="btn" [attr.aria-pressed]="store.view() === 'split'"
        (click)="store.view.set('split')">Scatter + grid</button>
      <button type="button" class="btn" [attr.aria-pressed]="store.view() === 'grid'"
        (click)="store.view.set('grid')">Grid only</button>
    </div>
    <app-sync-control />
  `,
  styles: `
    :host { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 14px; padding: 10px 18px; background: var(--surface); border-bottom: 1px solid var(--line); }
    h1 { font-size: 15px; font-weight: 600; }
    h1 span { color: var(--include); }
    .search { flex: 1 1 220px; max-width: 480px; }
    .group { display: flex; gap: 6px; }
  `,
})
export class TopBar {
  protected readonly store = inject(FilterStore);
}
