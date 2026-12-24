import { CdkTrapFocus } from '@angular/cdk/a11y';
import { Component, inject } from '@angular/core';
import { CatalogStore } from '../core/catalog-store';
import { FilterStore } from '../core/filter-store';
import { formatCount, formatPercent, formatPrice } from '../core/format';
import { FlagButtons } from './flag-buttons';
import { PriceHistory } from './price-history';

@Component({
  selector: 'app-detail-drawer',
  imports: [CdkTrapFocus, FlagButtons, PriceHistory],
  host: { '(document:keydown.escape)': 'catalog.close()' },
  template: `
    <div class="backdrop" (click)="catalog.close()"></div>
    <aside role="dialog" aria-modal="true" aria-label="Game details" cdkTrapFocus cdkTrapFocusAutoCapture>
      <button type="button" class="btn close" aria-label="Close details" (click)="catalog.close()">×</button>
      @if (catalog.details(); as g) {
        @if (g.headerImage) { <img [src]="g.headerImage" alt="" /> }
        <div class="content">
          <h2>{{ g.name }}</h2>
          <div class="price">
            <strong class="num">{{ price(g.priceCents) }}</strong>
            @if (g.discountPct > 0) { <span class="discount num">−{{ g.discountPct }}%</span> }
            <a class="btn" [href]="'steam://store/' + g.appId">Open in Steam</a>
          </div>
          <app-flag-buttons [appId]="g.appId" [flags]="g.flags" />
          @if (g.shortDescription) { <p>{{ g.shortDescription }}</p> }
          <dl class="num">
            <div><dt>Positive</dt><dd>{{ percent(g.positivePct) }}</dd></div>
            <div><dt>Reviews</dt><dd>{{ count(g.totalReviews) }}</dd></div>
            <div><dt>Score</dt><dd>{{ percent(g.wilsonScore * 100) }}</dd></div>
            <div><dt>Released</dt><dd>{{ g.releaseDate ?? 'Unknown' }}</dd></div>
          </dl>
          <section>
            <h3 class="label">Price history</h3>
            <app-price-history [history]="g.priceHistory" />
          </section>
          <section>
            <h3 class="label">Tags</h3>
            <ul>
              @for (tag of g.tags; track tag.tagId) {
                <li><button type="button" title="Click to include, right-click to exclude"
                  [class.in]="store.filters().includeTags.includes(tag.tagId)"
                  [class.out]="store.filters().excludeTags.includes(tag.tagId)"
                  (click)="store.moveTag(tag.tagId, $event.shiftKey ? 'exclude' : 'include')"
                  (contextmenu)="$event.preventDefault(); store.moveTag(tag.tagId, 'exclude')">{{ tag.name }}</button></li>
              }
            </ul>
          </section>
          <p class="synced">Last synced {{ g.lastSyncedUtc.slice(0, 10) }}</p>
        </div>
      } @else {
        <p class="content">Loading…</p>
      }
    </aside>
  `,
  styles: `
    .backdrop { position: fixed; z-index: 30; inset: 0; background: rgb(0 0 0 / 45%); animation: fade 160ms ease; }
    aside { position: fixed; z-index: 31; inset: 0 0 0 auto; width: min(440px, 100vw); overflow-y: auto; background: var(--surface); border-left: 1px solid var(--line); animation: slide 200ms ease-out; }
    @keyframes fade { from { opacity: 0; } }
    @keyframes slide { from { transform: translateX(100%); } }
    img { display: block; width: 100%; }
    .close { position: absolute; z-index: 1; top: 10px; right: 10px; width: 32px; padding: 0; font-size: 18px; }
    .content { display: grid; gap: 14px; padding: 16px 18px 24px; }
    h2 { font-size: 20px; line-height: 1.25; }
    .price { display: flex; align-items: center; gap: 10px; }
    .price strong { font-size: 18px; }
    .price a { display: inline-flex; align-items: center; margin-left: auto; color: #0b1a10; background: var(--include); border-color: var(--include); font-weight: 600; text-decoration: none; }
    dl { display: grid; grid-template-columns: repeat(4, auto); gap: 8px; margin: 0; }
    dt { color: var(--muted); font-size: 11px; font-family: 'Segoe UI', system-ui, sans-serif; }
    dd { margin: 0; }
    ul { display: flex; flex-wrap: wrap; gap: 5px; margin-top: 6px; }
    li button { padding: 2px 9px; border: 1px solid var(--line); border-radius: 999px; background: var(--raised); }
    li button:hover { border-color: var(--muted); }
    li button.in { border-color: var(--include); color: #86efac; }
    li button.out { border-color: var(--exclude); color: #fca5a5; text-decoration: line-through; }
    .synced { color: var(--muted); font-size: 11px; }
  `,
})
export class DetailDrawer {
  protected readonly catalog = inject(CatalogStore);
  protected readonly store = inject(FilterStore);
  protected readonly percent = formatPercent;
  protected readonly count = formatCount;
  protected readonly price = formatPrice;
}
