import { HttpClient } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { Observable } from 'rxjs';
import { SyncStatus } from './api';
import { CatalogStore } from './catalog-store';

const POLL_MS = 1500;

/** Starts and follows the background refresh of the games already in the catalog. */
@Injectable({ providedIn: 'root' })
export class SyncStore {
  private readonly http = inject(HttpClient);
  private readonly catalog = inject(CatalogStore);
  private timer: ReturnType<typeof setTimeout> | undefined;

  readonly status = signal<SyncStatus | undefined>(undefined);
  readonly unreachable = signal(false);

  constructor() {
    this.follow(this.http.get<SyncStatus>('/api/sync'));
  }

  start(): void {
    this.follow(this.http.put<SyncStatus>('/api/sync', null));
  }

  stop(): void {
    this.follow(this.http.delete<SyncStatus>('/api/sync'));
  }

  private follow(request: Observable<SyncStatus>): void {
    clearTimeout(this.timer);
    request.subscribe({
      next: (status) => {
        const before = this.status();
        this.status.set(status);
        this.unreachable.set(false);
        // Show the new data once the prices are in, and again at the end.
        if (before?.running && before.phase !== status.phase) this.catalog.retry();
        if (status.running) this.poll();
      },
      error: () => {
        this.unreachable.set(true);
        if (this.status()?.running) this.poll();
      },
    });
  }

  private poll(): void {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.follow(this.http.get<SyncStatus>('/api/sync')), POLL_MS);
  }
}
