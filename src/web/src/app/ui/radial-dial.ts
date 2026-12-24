import { Component, ElementRef, computed, input, output, signal, viewChild } from '@angular/core';
import { DialScale, parseAmount } from '../core/dial-scale';
import { Range } from '../core/filters';

type End = 'min' | 'max';

const CENTER = 100;
const START_DEG = 135;
const SWEEP_DEG = 270;

function pointAt(position: number, radius: number): { x: number; y: number } {
  const angle = ((START_DEG + position * SWEEP_DEG) * Math.PI) / 180;
  return { x: CENTER + radius * Math.cos(angle), y: CENTER + radius * Math.sin(angle) };
}

function arc(from: number, to: number, radius: number): string {
  const a = pointAt(from, radius);
  const b = pointAt(to, radius);
  const large = (to - from) * SWEEP_DEG > 180 ? 1 : 0;
  return `M ${a.x} ${a.y} A ${radius} ${radius} 0 ${large} 1 ${b.x} ${b.y}`;
}

const clamp = (value: number, low = 0, high = 1): number => Math.min(high, Math.max(low, value));

/**
 * A 270° dial. The outer arc is the selected range with a thumb at each end;
 * the thin inner arc spans what the current matches actually cover.
 */
@Component({
  selector: 'app-radial-dial',
  template: `
    <div class="dial">
      <svg #svg viewBox="0 0 200 178" role="group" [attr.aria-label]="label()"
        (pointerdown)="startDrag($event)" (pointermove)="drag($event)"
        (pointerup)="dragging.set(null)" (pointercancel)="dragging.set(null)">
        <path class="hit" [attr.d]="track" />
        <path class="track" [attr.d]="track" />
        <path class="inner-track" [attr.d]="innerTrack" />
        @if (matchArc(); as d) { <path class="matches" [attr.d]="d" /> }
        <path class="range" [attr.d]="rangeArc()" />
        @for (thumb of thumbs(); track thumb.end) {
          <circle class="thumb" r="9" role="slider" tabindex="0"
            [class.active]="dragging() === thumb.end"
            [attr.cx]="thumb.x" [attr.cy]="thumb.y"
            [attr.aria-label]="label() + (thumb.end === 'min' ? ' minimum' : ' maximum')"
            [attr.aria-valuemin]="scale().min" [attr.aria-valuemax]="scale().max"
            [attr.aria-valuenow]="thumb.now" [attr.aria-valuetext]="text(thumb.end)"
            (keydown)="nudge($event, thumb.end)" />
        }
      </svg>
      <div class="readout num">
        @for (end of ends; track end) {
          @if (editing() === end) {
            <input #editor [value]="text(end)" [attr.aria-label]="label() + ' ' + end"
              (keydown.enter)="finishEdit(end, editor.value)" (keydown.escape)="editing.set(null)"
              (blur)="finishEdit(end, editor.value)" />
          } @else {
            <button type="button" title="Click to type a value" (click)="edit(end)">{{ text(end) }}</button>
          }
          @if (end === 'min') { <span class="to">to</span> }
        }
      </div>
      <h3 class="label">{{ label() }}</h3>
    </div>
  `,
  styles: `
    .dial { position: relative; width: 206px; margin: 0 auto; }
    svg { display: block; width: 100%; touch-action: none; user-select: none; }
    path { fill: none; stroke-linecap: round; }
    .hit { stroke: transparent; stroke-width: 34; pointer-events: stroke; cursor: pointer; }
    .track { stroke: var(--raised); stroke-width: 11; pointer-events: none; }
    .inner-track { stroke: var(--raised); stroke-width: 3; pointer-events: none; }
    .matches { stroke: var(--point); stroke-width: 3; pointer-events: none; }
    .range { stroke: var(--include); stroke-width: 11; pointer-events: none; }
    .thumb { fill: var(--text); stroke: var(--bg); stroke-width: 3; cursor: grab; }
    .thumb.active { cursor: grabbing; fill: #fff; }
    .thumb:focus-visible { outline: none; stroke: var(--include); }
    .readout {
      position: absolute; inset: 50px 44px auto; display: grid; justify-items: center; gap: 1px;
    }
    .readout button, .readout input {
      width: 100%; height: 30px; font-size: 19px; font-weight: 600; text-align: center;
    }
    .readout button { border-radius: 6px; border-bottom: 1px dashed transparent; }
    .readout button:hover { background: var(--raised); }
    .readout input { background: var(--bg); border: 1px solid var(--include); border-radius: 6px; padding: 0; outline: 0; }
    .to { color: var(--muted); font-size: 11px; }
    h3 { position: absolute; bottom: 4px; width: 100%; text-align: center; pointer-events: none; }
  `,
})
export class RadialDial {
  readonly label = input.required<string>();
  readonly scale = input.required<DialScale>();
  readonly value = input.required<Range>();
  /** The span of the current matches, drawn as the inner arc. */
  readonly matches = input<Range>();
  readonly valueChange = output<Range>();

  protected readonly ends: End[] = ['min', 'max'];
  protected readonly track = arc(0, 1, 84);
  protected readonly innerTrack = arc(0, 1, 72);
  protected readonly dragging = signal<End | null>(null);
  protected readonly editing = signal<End | null>(null);

  private readonly svg = viewChild.required<ElementRef<SVGSVGElement>>('svg');
  private readonly editor = viewChild<ElementRef<HTMLInputElement>>('editor');

  private readonly positions = computed(() => {
    const { min, max } = this.value();
    const scale = this.scale();
    return {
      min: min === null ? 0 : clamp(scale.toPosition(min)),
      max: max === null ? 1 : clamp(scale.toPosition(max)),
    };
  });

  protected readonly rangeArc = computed(() => arc(this.positions().min, this.positions().max, 84));

  protected readonly matchArc = computed(() => {
    const span = this.matches();
    if (!span || span.min === null || span.max === null) return null;
    const scale = this.scale();
    return arc(clamp(scale.toPosition(span.min)), clamp(scale.toPosition(span.max)), 72);
  });

  protected readonly thumbs = computed(() =>
    this.ends.map((end) => ({
      end,
      ...pointAt(this.positions()[end], 84),
      now: clamp(this.value()[end] ?? this.scale()[end], this.scale().min, this.scale().max),
    })),
  );

  protected text(end: End): string {
    const value = this.value()[end];
    if (value !== null) return this.scale().format(value);
    return end === 'min' ? this.scale().format(this.scale().min) : this.scale().maxLabel;
  }

  protected startDrag(event: PointerEvent): void {
    if (event.button !== 0) return;
    const position = this.positionOf(event);
    const { min, max } = this.positions();
    // Thumbs that overlap are told apart by the side the pointer is on.
    const nearerMin = Math.abs(position - min) - Math.abs(position - max);
    const end = nearerMin === 0 ? (position < min || min === 1 ? 'min' : 'max') : nearerMin < 0 ? 'min' : 'max';
    this.svg().nativeElement.setPointerCapture(event.pointerId);
    this.dragging.set(end);
    this.moveTo(end, position);
  }

  protected drag(event: PointerEvent): void {
    const end = this.dragging();
    if (!end) return;
    const current = this.positions()[end];
    const position = this.positionOf(event);
    // Crossing the gap at the bottom must not throw the thumb to the other end.
    this.moveTo(end, Math.abs(position - current) > 0.5 ? Math.round(current) : position);
  }

  protected nudge(event: KeyboardEvent, end: End): void {
    const step = this.scale().step;
    const current = this.positions()[end];
    const target = {
      ArrowRight: current + step,
      ArrowUp: current + step,
      ArrowLeft: current - step,
      ArrowDown: current - step,
      PageUp: current + step * 5,
      PageDown: current - step * 5,
      Home: 0,
      End: 1,
    }[event.key];
    if (target === undefined) return;
    event.preventDefault();
    this.moveTo(end, clamp(target));
  }

  protected edit(end: End): void {
    this.editing.set(end);
    // The input exists only after the next render.
    setTimeout(() => this.editor()?.nativeElement.select());
  }

  protected finishEdit(end: End, text: string): void {
    if (this.editing() !== end) return; // Enter closes the editor, which also blurs it.
    this.editing.set(null);
    if (text === this.text(end)) return;
    const typed = text.trim() === '' ? this.scale()[end] : parseAmount(text);
    if (typed !== undefined) this.commit(end, typed);
  }

  private moveTo(end: End, position: number): void {
    const { min, max } = this.positions();
    const limited = end === 'min' ? Math.min(position, max) : Math.max(position, min);
    this.commit(end, limited <= 0 ? this.scale().min : limited >= 1 ? this.scale().max : this.scale().toValue(limited));
  }

  private commit(end: End, value: number): void {
    const { min, max } = this.scale();
    const next = { ...this.value() };
    if (end === 'min') next.min = value <= min ? null : Math.min(value, next.max ?? Infinity);
    else next.max = value === max ? null : Math.max(value, next.min ?? min);
    if (next.min !== this.value().min || next.max !== this.value().max) this.valueChange.emit(next);
  }

  private positionOf(event: PointerEvent): number {
    const box = this.svg().nativeElement.getBoundingClientRect();
    const unit = box.width / 200;
    const x = (event.clientX - box.left) / unit - CENTER;
    const y = (event.clientY - box.top) / unit - CENTER;
    const degrees = ((Math.atan2(y, x) * 180) / Math.PI - START_DEG + 720) % 360;
    if (degrees <= SWEEP_DEG) return degrees / SWEEP_DEG;
    return degrees - SWEEP_DEG < (360 - SWEEP_DEG) / 2 ? 1 : 0;
  }
}
