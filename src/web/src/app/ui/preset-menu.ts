import { Component, ElementRef, inject, signal } from '@angular/core';
import { Preset } from '../core/api';
import { PresetStore } from '../core/preset-store';

@Component({
  selector: 'app-preset-menu',
  host: {
    '(document:pointerdown)': 'closeIfOutside($event)',
    '(keydown.escape)': 'open.set(false)',
  },
  template: `
    <button type="button" class="btn" [attr.aria-expanded]="open()" (click)="toggle()">Presets ▾</button>
    @if (open()) {
      <div class="menu">
        <ul>
          @for (preset of store.presets(); track preset.id) {
            <li>
              <button type="button" class="load" (click)="load(preset)">{{ preset.name }}</button>
              <button type="button" class="minor" (click)="store.overwrite(preset)"
                [attr.aria-label]="'Update ' + preset.name + ' to the current filters'">Update</button>
              <button type="button" class="minor" [class.sure]="deleting() === preset.id" (click)="remove(preset)"
                [attr.aria-label]="'Delete ' + preset.name">{{ deleting() === preset.id ? 'Confirm' : 'Delete' }}</button>
            </li>
          } @empty {
            <li class="empty">No presets yet. Set some filters, then save them here.</li>
          }
        </ul>
        <form (submit)="add($event, name)">
          <input #name class="field" placeholder="Name for current filters" aria-label="Preset name" maxlength="80" />
          <button type="submit" class="btn">Save</button>
        </form>
        @if (store.message(); as message) { <p role="status">{{ message }}</p> }
      </div>
    }
  `,
  styles: `
    :host { position: relative; }
    .menu { position: absolute; z-index: 20; top: 38px; left: 0; width: 320px; padding: 10px; background: var(--raised); border: 1px solid var(--line); border-radius: var(--radius); box-shadow: 0 12px 32px rgb(0 0 0 / 50%); }
    ul { max-height: 260px; overflow-y: auto; }
    li { display: flex; align-items: center; gap: 10px; }
    .load { flex: 1; min-width: 0; padding: 7px 6px; border-radius: 6px; text-align: left; overflow-wrap: anywhere; }
    .load:hover { background: var(--line); }
    .minor { color: var(--muted); font-size: 12px; }
    .minor:hover { color: var(--text); }
    .minor.sure { color: #f87171; }
    .empty, p { padding: 6px; color: var(--muted); }
    form { display: flex; gap: 6px; margin-top: 8px; }
    form input { flex: 1; min-width: 0; }
  `,
})
export class PresetMenu {
  protected readonly store = inject(PresetStore);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  protected readonly open = signal(false);
  protected readonly deleting = signal<number | null>(null);

  protected toggle(): void {
    this.open.update((open) => !open);
    this.deleting.set(null);
    this.store.message.set(null);
  }

  protected load(preset: Preset): void {
    this.store.apply(preset);
    this.open.set(false);
  }

  protected add(event: Event, input: HTMLInputElement): void {
    event.preventDefault();
    const name = input.value.trim();
    if (!name) return;
    this.store.add(name);
    input.value = '';
  }

  protected remove(preset: Preset): void {
    if (this.deleting() !== preset.id) {
      this.deleting.set(preset.id);
      return;
    }
    this.deleting.set(null);
    this.store.remove(preset);
  }

  protected closeIfOutside(event: Event): void {
    if (!this.host.nativeElement.contains(event.target as Node)) this.open.set(false);
  }
}
