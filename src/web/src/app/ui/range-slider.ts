import { Component, computed, input, output } from '@angular/core';
import { Range } from '../core/filters';

/** A compact linear range. With minOnly it has one thumb and no upper limit. */
@Component({
  selector: 'app-range-slider',
  template: `
    <div class="head">
      <h3 class="label">{{ label() }}</h3>
      <span class="num">{{ summary() }}</span>
    </div>
    <div class="rail">
      <div class="fill" [style.left.%]="percent(low())" [style.right.%]="100 - percent(high())"></div>
      <input type="range" [class.front]="low() > (min() + max()) / 2" [attr.aria-label]="label() + ' minimum'"
        [min]="min()" [max]="max()" [step]="step()" [value]="low()" (input)="setLow($event)" />
      @if (!minOnly()) {
        <input type="range" [attr.aria-label]="label() + ' maximum'"
          [min]="min()" [max]="max()" [step]="step()" [value]="high()" (input)="setHigh($event)" />
      }
    </div>
  `,
  styles: `
    :host { display: block; }
    .head { display: flex; justify-content: space-between; align-items: baseline; }
    .rail { position: relative; height: 20px; margin-top: 4px; }
    .rail::before, .fill { content: ''; position: absolute; top: 8px; height: 4px; border-radius: 2px; }
    .rail::before { left: 0; right: 0; background: var(--raised); }
    .fill { background: var(--include); }
    input {
      position: absolute; inset: 0; width: 100%; height: 20px; margin: 0;
      appearance: none; background: none; pointer-events: none;
    }
    input.front { z-index: 1; }
    input::-webkit-slider-thumb {
      appearance: none; width: 14px; height: 14px; border-radius: 50%;
      background: var(--text); border: 2px solid var(--bg); pointer-events: auto; cursor: grab;
    }
    input::-moz-range-thumb {
      width: 10px; height: 10px; border-radius: 50%;
      background: var(--text); border: 2px solid var(--bg); pointer-events: auto; cursor: grab;
    }
  `,
})
export class RangeSlider {
  readonly label = input.required<string>();
  readonly min = input.required<number>();
  readonly max = input.required<number>();
  readonly step = input(1);
  readonly value = input.required<Range>();
  readonly minOnly = input(false);
  readonly format = input<(value: number) => string>(String);
  readonly valueChange = output<Range>();

  protected readonly low = computed(() => this.clamp(this.value().min ?? this.min()));
  protected readonly high = computed(() => this.clamp(this.value().max ?? this.max()));

  protected readonly summary = computed(() => {
    const { min, max } = this.value();
    const format = this.format();
    if (min === null && max === null) return 'Any';
    if (max === null) return `${format(min!)}+`;
    return min === null ? `Up to ${format(max)}` : `${format(min)} – ${format(max)}`;
  });

  protected percent(value: number): number {
    const span = this.max() - this.min();
    return span > 0 ? ((value - this.min()) / span) * 100 : 0;
  }

  protected setLow(event: Event): void {
    const slider = event.target as HTMLInputElement;
    const value = Math.min(slider.valueAsNumber, this.high());
    slider.valueAsNumber = value; // Holds the thumb at the other one instead of letting it pass.
    this.valueChange.emit({ ...this.value(), min: value <= this.min() ? null : value });
  }

  protected setHigh(event: Event): void {
    const slider = event.target as HTMLInputElement;
    const value = Math.max(slider.valueAsNumber, this.low());
    slider.valueAsNumber = value;
    this.valueChange.emit({ ...this.value(), max: value >= this.max() ? null : value });
  }

  private clamp(value: number): number {
    return Math.min(this.max(), Math.max(this.min(), value));
  }
}
