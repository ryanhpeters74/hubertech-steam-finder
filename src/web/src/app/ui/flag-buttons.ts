import { Component, inject, input } from '@angular/core';
import { GameFlags } from '../core/api';
import { CatalogStore } from '../core/catalog-store';

@Component({
  selector: 'app-flag-buttons',
  template: `
    @let f = flags();
    <button type="button" class="btn" [attr.aria-pressed]="f.isOwned"
      (click)="catalog.setFlags(appId(), { isOwned: !f.isOwned })">Owned</button>
    <button type="button" class="btn" [attr.aria-pressed]="f.isHidden"
      (click)="catalog.setFlags(appId(), { isHidden: !f.isHidden })">{{ f.isHidden ? 'Hidden' : 'Hide' }}</button>
    <button type="button" class="btn" [attr.aria-pressed]="f.isShortlisted"
      (click)="catalog.setFlags(appId(), { isShortlisted: !f.isShortlisted })">{{ f.isShortlisted ? 'Shortlisted' : 'Shortlist' }}</button>
  `,
  styles: `
    :host { display: flex; gap: 6px; }
    .btn { flex: 1 1 auto; height: 26px; padding: 0 6px; font-size: 12px; }
  `,
})
export class FlagButtons {
  readonly appId = input.required<number>();
  readonly flags = input.required<GameFlags>();
  protected readonly catalog = inject(CatalogStore);
}
