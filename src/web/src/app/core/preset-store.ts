import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { Observable } from 'rxjs';
import { Preset } from './api';
import { FilterStore } from './filter-store';
import { fromPayload } from './filters';

@Injectable({ providedIn: 'root' })
export class PresetStore {
  private readonly http = inject(HttpClient);
  private readonly store = inject(FilterStore);

  readonly presets = signal<Preset[]>([]);
  readonly message = signal<string | null>(null);

  constructor() {
    this.refresh();
  }

  apply(preset: Preset): void {
    this.store.patch(fromPayload(preset.payload));
  }

  add(name: string): void {
    this.save(this.http.post('/api/presets', { name, payload: this.store.filters() }), `Saved “${name}”.`);
  }

  overwrite(preset: Preset): void {
    this.save(
      this.http.put(`/api/presets/${preset.id}`, { name: preset.name, payload: this.store.filters() }),
      `Updated “${preset.name}”.`,
    );
  }

  remove(preset: Preset): void {
    this.save(this.http.delete(`/api/presets/${preset.id}`), `Deleted “${preset.name}”.`);
  }

  private save(request: Observable<unknown>, done: string): void {
    request.subscribe({
      next: () => {
        this.message.set(done);
        this.refresh();
      },
      error: (error: HttpErrorResponse) =>
        this.message.set(
          error.status === 409
            ? 'That name is taken. Use Update on the existing preset instead.'
            : 'The preset was not changed. Check that the API is still running.',
        ),
    });
  }

  private refresh(): void {
    this.http.get<Preset[]>('/api/presets').subscribe({
      next: (presets) => this.presets.set(presets),
      error: () => this.message.set('Presets could not be loaded.'),
    });
  }
}
