import { Component, DestroyRef, inject, input, signal } from '@angular/core';
import { GameSummary } from '../core/api';
import { CatalogStore } from '../core/catalog-store';
import { formatCount, formatPercent, formatPrice } from '../core/format';
import { FlagButtons } from './flag-buttons';

const HOVER_DELAY_MS = 400;

@Component({
  selector: 'app-game-card',
  imports: [FlagButtons],
  host: {
    '[class.hidden-game]': 'game().flags.isHidden',
    '(mouseenter)': 'startPreview()',
    '(mouseleave)': 'stopPreview()',
  },
  template: `
    @let g = game();
    <div class="media" (click)="catalog.open(g.appId)">
      @if (g.headerImage && !imageFailed()) {
        <img [src]="g.headerImage" alt="" loading="lazy" (error)="imageFailed.set(true)" />
      }
      @if (previewing()) {
        <video [class.playing]="playing()" [src]="g.trailerUrl" [muted]="true" autoplay loop playsinline
          (playing)="playing.set(true)" (error)="stopPreview()"></video>
      }
      @if (g.discountPct > 0) { <span class="discount num">−{{ g.discountPct }}%</span> }
    </div>
    <div class="body">
      <h3><button type="button" (click)="catalog.open(g.appId)" [title]="g.name">{{ g.name }}</button></h3>
      <div class="bar" aria-hidden="true"><div [style.width.%]="g.positivePct"></div></div>
      <div class="stats num">
        <span>{{ percent(g.positivePct) }}</span>
        <span class="muted">{{ count(g.totalReviews) }} reviews</span>
        <span class="price">{{ price(g.priceCents) }}</span>
      </div>
      <p class="tags">{{ g.topTags.slice(0, 3).join(' · ') }}</p>
      <app-flag-buttons [appId]="g.appId" [flags]="g.flags" />
    </div>
  `,
  styles: `
    :host { display: flex; flex-direction: column; overflow: hidden; background: var(--surface); border: 1px solid var(--line); border-radius: var(--radius); }
    :host(:hover) { border-color: var(--muted); }
    :host(.hidden-game) { opacity: 0.55; }
    .media { position: relative; aspect-ratio: 16 / 9; background: var(--raised); cursor: pointer; }
    img, video { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
    video { opacity: 0; transition: opacity 250ms ease; }
    video.playing { opacity: 1; }
    .discount { position: absolute; top: 8px; right: 8px; }
    .body { display: grid; gap: 6px; padding: 9px 11px 11px; }
    h3 { font-size: 14px; font-weight: 600; min-width: 0; }
    h3 button { display: block; width: 100%; overflow: hidden; text-align: left; text-overflow: ellipsis; white-space: nowrap; }
    .bar { height: 4px; border-radius: 2px; background: var(--raised); overflow: hidden; }
    .bar div { height: 100%; background: var(--include); }
    .stats { display: flex; gap: 8px; font-size: 12px; }
    .price { margin-left: auto; font-weight: 600; }
    .muted, .tags { color: var(--muted); }
    .tags { font-size: 12px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  `,
})
export class GameCard {
  readonly game = input.required<GameSummary>();
  protected readonly catalog = inject(CatalogStore);

  protected readonly percent = formatPercent;
  protected readonly count = formatCount;
  protected readonly price = formatPrice;
  protected readonly imageFailed = signal(false);
  protected readonly previewing = signal(false);
  protected readonly playing = signal(false);
  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    inject(DestroyRef).onDestroy(() => clearTimeout(this.timer));
  }

  protected startPreview(): void {
    if (!this.game().trailerUrl) return;
    this.timer = setTimeout(() => this.previewing.set(true), HOVER_DELAY_MS);
  }

  protected stopPreview(): void {
    clearTimeout(this.timer);
    this.previewing.set(false);
    this.playing.set(false);
  }
}
