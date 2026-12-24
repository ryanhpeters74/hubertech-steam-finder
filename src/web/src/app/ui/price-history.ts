import { Component, DestroyRef, ElementRef, afterNextRender, effect, inject, input, signal, viewChild } from '@angular/core';
import { GameDetails } from '../core/api';
import type { ECharts } from '../core/echarts';
import { formatPrice } from '../core/format';

type History = GameDetails['priceHistory'];

@Component({
  selector: 'app-price-history',
  template: `
    <div #canvas class="canvas" role="img" [attr.aria-label]="summary()" (pointerleave)="picked.set(null)"></div>
    <p class="num">{{ picked() ?? summary() }}</p>
  `,
  styles: `
    .canvas { height: 72px; }
    p { color: var(--muted); font-size: 12px; }
  `,
})
export class PriceHistory {
  readonly history = input.required<History>();
  protected readonly picked = signal<string | null>(null);
  private readonly canvas = viewChild.required<ElementRef<HTMLElement>>('canvas');
  private readonly chart = signal<ECharts | null>(null);

  constructor() {
    const destroyed = inject(DestroyRef);
    afterNextRender(async () => {
      const { init } = await import('../core/echarts');
      if (destroyed.destroyed) return;
      const element = this.canvas().nativeElement;
      const chart = init(element, null, { renderer: 'canvas' });
      const resize = new ResizeObserver(() => chart.resize());
      resize.observe(element);
      destroyed.onDestroy(() => {
        resize.disconnect();
        chart.dispose();
      });
      chart.getZr().on('mousemove', (event: { offsetX: number }) => this.pick(chart, event.offsetX));
      this.chart.set(chart);
    });
    effect(() => {
      const chart = this.chart();
      if (chart) this.draw(chart, this.history());
    });
  }

  protected summary(): string {
    const history = this.history();
    if (history.length === 0) return 'No prices recorded yet.';
    if (history.length === 1) return `${this.describe(history[0])}. Each sync adds a day to this chart.`;
    const prices = history.map((p) => p.priceCents);
    return `Low ${formatPrice(Math.min(...prices))}, high ${formatPrice(Math.max(...prices))} since ${history[0].dateUtc}`;
  }

  private describe(point: History[number]): string {
    const discount = point.discountPct > 0 ? ` (−${point.discountPct}%)` : '';
    return `${point.dateUtc}: ${formatPrice(point.priceCents)}${discount}`;
  }

  private pick(chart: ECharts, offsetX: number): void {
    const history = this.history();
    if (history.length === 0) return;
    const time = chart.convertFromPixel({ xAxisIndex: 0 }, offsetX) as unknown as number;
    const away = (point: History[number]) => Math.abs(Date.parse(point.dateUtc) - time);
    this.picked.set(this.describe(history.reduce((best, p) => (away(p) < away(best) ? p : best))));
  }

  private draw(chart: ECharts, history: History): void {
    chart.setOption({
      animation: false,
      grid: { left: 6, right: 6, top: 8, bottom: 8 },
      xAxis: { type: 'time', show: false },
      yAxis: { type: 'value', show: false, min: 0 },
      series: [
        {
          type: 'line',
          step: 'end',
          silent: true,
          symbol: 'circle',
          symbolSize: 8,
          showSymbol: history.length < 12,
          lineStyle: { color: '#4a90d9', width: 2 },
          itemStyle: { color: '#4a90d9' },
          data: history.map((p) => [Date.parse(p.dateUtc), p.priceCents / 100]),
        },
      ],
    });
  }
}
