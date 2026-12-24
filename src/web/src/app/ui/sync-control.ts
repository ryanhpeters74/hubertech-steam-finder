import { Component, computed, inject } from '@angular/core';
import { formatCount } from '../core/format';
import { SyncStore } from '../core/sync-store';

@Component({
  selector: 'app-sync-control',
  template: `
    @if (sync.status()?.running) {
      <button type="button" class="btn" (click)="sync.stop()">Stop sync</button>
    } @else {
      <button type="button" class="btn" title="Update prices, details and review counts from Steam"
        (click)="sync.start()">Sync now</button>
    }
    <span class="text" [class.failed]="sync.unreachable() || sync.status()?.failed">{{ text() }}</span>
    <span class="announce" role="status">{{ sync.status()?.running ? '' : sync.status()?.message }}</span>
  `,
  styles: `
    :host { position: relative; display: flex; align-items: center; gap: 8px; }
    .text { max-width: 300px; color: var(--muted); font-size: 12px; }
    .failed { color: var(--exclude); }
    .announce { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
  `,
})
export class SyncControl {
  protected readonly sync = inject(SyncStore);

  protected readonly text = computed(() => {
    const status = this.sync.status();
    if (this.sync.unreachable()) return 'Sync status unavailable.';
    if (!status) return '';
    if (status.running) {
      const label = status.phase === 'reviews' ? 'Reviews' : 'Prices';
      return status.total === 0 ? 'Starting…' : `${label}: ${formatCount(status.done)} / ${formatCount(status.total)}`;
    }
    if (status.message) return status.message;
    return status.pricesSyncedUtc ? `Prices synced ${new Date(status.pricesSyncedUtc).toLocaleString()}` : '';
  });
}
