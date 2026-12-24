import { Component, DestroyRef, ElementRef, afterNextRender, effect, inject, signal, viewChild } from '@angular/core';
import { ScatterPoint } from '../core/api';
import { CatalogStore } from '../core/catalog-store';
import type { ECharts } from '../core/echarts';
import { FilterStore } from '../core/filter-store';
import { Range, isOpen } from '../core/filters';
import { formatCompact, formatCount, formatPercent, formatPrice } from '../core/format';

const HIT_RADIUS = 14;
const CLICK_TOLERANCE = 4;
const X_MIN = 2.3;
const Y_MIN = 64;
const Y_MAX = 100;

interface Hover {
  point: ScatterPoint;
  x: number;
  y: number;
  below: boolean;
  shift: number;
}

interface PointerPosition {
  offsetX: number;
  offsetY: number;
}

/** Every match by review volume and rating. Its brush is the rating and reviews filter itself. */
@Component({
  selector: 'app-scatter-plot',
  template: `
    <header>
      <h2 class="label">Rating by review count</h2>
      <span class="key"><i style="background: var(--point)"></i>Full price</span>
      <span class="key"><i style="background: var(--discount)"></i>On sale</span>
      <span class="hint">Drag to filter, click a dot for details</span>
      @if (brushed()) {
        <button type="button" class="btn" (click)="clear()">Clear selection</button>
      }
    </header>
    <div class="stage" (pointerleave)="hover.set(null)">
      <div #canvas class="canvas" role="img"
        [attr.aria-label]="'Scatter plot of ' + catalog.points().length + ' games by review count and rating. The same games are listed in the grid below.'"></div>
      @if (hover(); as h) {
        <div class="ring" [style.left.px]="h.x" [style.top.px]="h.y"></div>
        <div class="capsule" [class.below]="h.below" [style.left.px]="h.x" [style.top.px]="h.y"
          [style.--shift]="h.shift + '%'">
          <strong>{{ h.point.name }}</strong>
          <span class="num">{{ percent(h.point.positivePct) }}</span>
          <span class="num">{{ count(h.point.totalReviews) }} reviews</span>
          <span class="num">{{ price(h.point.priceCents) }}</span>
          @if (h.point.discountPct > 0) { <span class="discount num">−{{ h.point.discountPct }}%</span> }
        </div>
      }
    </div>
  `,
  styles: `
    :host { display: block; padding: 10px 14px 6px; background: var(--surface); border: 1px solid var(--line); border-radius: var(--radius); }
    header { display: flex; align-items: center; gap: 14px; height: 28px; }
    .key { display: inline-flex; align-items: center; gap: 6px; font-size: 12px; }
    .key i { width: 8px; height: 8px; border-radius: 50%; }
    .hint { color: var(--muted); font-size: 11px; }
    .btn { height: 26px; margin-left: auto; }
    .stage { position: relative; }
    .canvas { height: clamp(260px, 38vh, 420px); }
    .ring { position: absolute; width: 14px; height: 14px; margin: -7px; border: 2px solid var(--text); border-radius: 50%; pointer-events: none; }
    .capsule {
      position: absolute; z-index: 5; display: flex; align-items: center; gap: 10px;
      padding: 5px 14px; border: 1px solid var(--line); border-radius: 999px; background: var(--raised);
      box-shadow: 0 8px 24px rgb(0 0 0 / 50%); white-space: nowrap; pointer-events: none;
      transform: translate(var(--shift), calc(-100% - 14px));
    }
    .capsule.below { transform: translate(var(--shift), 14px); }
    .capsule strong { max-width: 260px; overflow: hidden; text-overflow: ellipsis; }
  `,
})
export class ScatterPlot {
  protected readonly catalog = inject(CatalogStore);
  private readonly store = inject(FilterStore);
  private readonly canvas = viewChild.required<ElementRef<HTMLElement>>('canvas');

  protected readonly hover = signal<Hover | null>(null);
  protected readonly percent = formatPercent;
  protected readonly count = formatCount;
  protected readonly price = formatPrice;

  private readonly chart = signal<ECharts | null>(null);
  private xMax = 6;
  private pressedAt: PointerPosition | null = null;

  protected brushed(): boolean {
    const { rating, reviews } = this.store.filters();
    return !isOpen(rating) || !isOpen(reviews);
  }

  constructor() {
    const destroyed = inject(DestroyRef);
    afterNextRender(async () => {
      const { init } = await import('../core/echarts');
      if (destroyed.destroyed) return;
      const element = this.canvas().nativeElement;
      const chart = init(element, null, { renderer: 'canvas' });
      const resize = new ResizeObserver(() => {
        chart.resize();
        this.hover.set(null);
      });
      resize.observe(element);
      destroyed.onDestroy(() => {
        resize.disconnect();
        chart.dispose();
      });
      this.setUp(chart);
      this.chart.set(chart);
    });

    effect(() => {
      const chart = this.chart();
      if (chart) this.drawPoints(chart, this.catalog.points());
    });
    effect(() => {
      const chart = this.chart();
      const { rating, reviews } = this.store.filters();
      this.catalog.points(); // The brush is applied again after the points are redrawn.
      if (chart) this.drawBrush(chart, rating, reviews);
    });
  }

  protected clear(): void {
    this.store.patch({ rating: { min: null, max: null }, reviews: { min: null, max: null } });
  }

  private setUp(chart: ECharts): void {
    const axis = {
      type: 'value',
      axisLine: { show: false },
      axisTick: { show: false },
      splitLine: { lineStyle: { color: '#232d39' } },
      nameLocation: 'middle',
      nameTextStyle: { color: '#9aa8b8', fontSize: 11 },
    };
    const label = { color: '#9aa8b8', fontSize: 11, fontFamily: 'Cascadia Mono, Consolas, monospace' };
    const dots = { type: 'scatter', symbolSize: 8, clip: false, silent: true, animation: false, data: [] };
    chart.setOption({
      grid: { left: 52, right: 22, top: 12, bottom: 44 },
      xAxis: {
        ...axis,
        min: X_MIN,
        max: this.xMax,
        name: 'Reviews (log scale)',
        nameGap: 26,
        axisLabel: {
          ...label,
          customValues: [3, 4, 5, 6, 7],
          formatter: (power: number) => formatCompact(10 ** power),
        },
        splitLine: { show: false },
      },
      yAxis: {
        ...axis,
        min: Y_MIN,
        max: Y_MAX,
        name: 'Positive reviews',
        nameGap: 38,
        axisLabel: { ...label, customValues: [70, 80, 90, 100], formatter: '{value}%' },
        axisTick: { show: false, customValues: [70, 80, 90, 100] },
      },
      brush: {
        xAxisIndex: 0,
        yAxisIndex: 0,
        brushType: 'rect',
        brushMode: 'single',
        transformable: true,
        removeOnClick: false,
        brushStyle: { color: 'rgba(34, 197, 94, 0.08)', borderColor: '#22c55e', borderWidth: 1 },
        inBrush: { opacity: 0.85 },
        outOfBrush: { opacity: 0.12 },
        toolbox: [],
      },
      series: [
        { ...dots, itemStyle: { color: '#4a90d9', opacity: 0.8 } },
        { ...dots, itemStyle: { color: '#f59e0b', opacity: 0.8 } },
      ],
    });
    chart.on('brushEnd', (event) => {
      const areas = (event as { areas?: { coordRange?: [[number, number], [number, number]] }[] }).areas;
      const range = areas?.[0]?.coordRange;
      if (range) this.applyBrush(range[0], range[1]);
    });

    // Hits are tested here because the brush covers the dots, and so that small dots are easy to reach.
    const surface = chart.getZr();
    surface.on('mousemove', (event: PointerPosition) => this.hover.set(this.nearest(chart, event)));
    surface.on('mousedown', (event: PointerPosition) => {
      this.pressedAt = { offsetX: event.offsetX, offsetY: event.offsetY };
    });
    surface.on('mouseup', (event: PointerPosition) => {
      const from = this.pressedAt;
      this.pressedAt = null;
      if (!from || Math.hypot(event.offsetX - from.offsetX, event.offsetY - from.offsetY) > CLICK_TOLERANCE) return;
      const hit = this.nearest(chart, event);
      if (hit) this.catalog.open(hit.point.appId);
    });
  }

  private drawPoints(chart: ECharts, points: ScatterPoint[]): void {
    const most = points.reduce((max, p) => Math.max(max, p.totalReviews), 0);
    this.xMax = Math.max(5, Math.log10(Math.max(most, 1)) + 0.1);
    const at = (p: ScatterPoint) => [Math.log10(p.totalReviews), p.positivePct];
    chart.setOption({
      xAxis: { max: this.xMax },
      series: [
        { data: points.filter((p) => p.discountPct === 0).map(at) },
        { data: points.filter((p) => p.discountPct > 0).map(at) },
      ],
    });
    this.hover.set(null);
  }

  private drawBrush(chart: ECharts, rating: Range, reviews: Range): void {
    const x = [reviews.min, reviews.max].map((v, i) =>
      v === null ? [X_MIN, this.xMax][i] : Math.min(this.xMax, Math.max(X_MIN, Math.log10(Math.max(v, 1)))),
    );
    const areas =
      isOpen(rating) && isOpen(reviews)
        ? []
        : [
            {
              brushType: 'rect',
              xAxisIndex: 0,
              yAxisIndex: 0,
              coordRange: [x, [rating.min ?? Y_MIN, rating.max ?? Y_MAX]],
            },
          ];
    chart.dispatchAction({ type: 'brush', areas });
    // Keeps the pointer in brush mode without needing the toolbox button.
    chart.dispatchAction({
      type: 'takeGlobalCursor',
      key: 'brush',
      brushOption: { brushType: 'rect', brushMode: 'single' },
    });
  }

  /** An edge dragged to the end of an axis leaves that end open. */
  private applyBrush(x: [number, number], y: [number, number]): void {
    const tenth = (value: number) => Math.round(value * 10) / 10;
    this.store.patch({
      reviews: {
        min: 10 ** x[0] <= 250 ? null : Math.round(10 ** x[0]),
        max: x[1] >= this.xMax - 0.01 ? null : Math.round(10 ** x[1]),
      },
      rating: {
        min: y[0] <= 65 ? null : tenth(y[0]),
        max: y[1] >= 99.95 ? null : tenth(y[1]),
      },
    });
  }

  private nearest(chart: ECharts, { offsetX, offsetY }: PointerPosition): Hover | null {
    // Both axes are linear in these units, so two corners give the position of every dot.
    const [left, bottom] = chart.convertToPixel('grid', [X_MIN, Y_MIN]);
    const [right, top] = chart.convertToPixel('grid', [this.xMax, Y_MAX]);
    let best: Hover | null = null;
    let bestDistance = HIT_RADIUS;
    for (const point of this.catalog.points()) {
      const x = left + ((Math.log10(point.totalReviews) - X_MIN) / (this.xMax - X_MIN)) * (right - left);
      const y = bottom + ((point.positivePct - Y_MIN) / (Y_MAX - Y_MIN)) * (top - bottom);
      const distance = Math.hypot(x - offsetX, y - offsetY);
      if (distance < bestDistance) {
        bestDistance = distance;
        // Slides the capsule sideways near the edges so that it stays inside the chart.
        const shift = -10 - 80 * ((x - left) / (right - left));
        best = { point, x, y, below: y < 60, shift };
      }
    }
    return best;
  }
}
