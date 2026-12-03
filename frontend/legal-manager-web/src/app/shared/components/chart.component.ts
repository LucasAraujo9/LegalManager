import { Component, ElementRef, OnDestroy, effect, inject, input, viewChild } from '@angular/core';
import {
  ArcElement, BarController, BarElement, CategoryScale, Chart, ChartConfiguration,
  DoughnutController, Legend, LinearScale, Tooltip,
} from 'chart.js';
import { ThemeService } from '../../core/services/theme.service';
import { ChartSeries } from '../../core/models/dashboard.models';

Chart.register(ArcElement, BarController, BarElement, CategoryScale, DoughnutController, Legend, LinearScale, Tooltip);

/** Wrapper do Chart.js que acompanha o tema claro/escuro. */
@Component({
  selector: 'app-chart',
  template: `<div class="wrap"><canvas #canvas></canvas></div>`,
  styles: `.wrap { position: relative; height: 260px; }`,
})
export class ChartComponent implements OnDestroy {
  readonly type = input.required<'bar' | 'doughnut'>();
  readonly data = input.required<ChartSeries>();
  readonly label = input<string>('');

  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');
  private readonly theme = inject(ThemeService);
  private chart?: Chart;

  constructor() {
    effect(() => {
      this.theme.theme(); // recria o gráfico quando o tema muda (cores vêm das variáveis CSS)
      this.render(this.type(), this.data(), this.label());
    });
  }

  ngOnDestroy(): void {
    this.chart?.destroy();
  }

  private css(name: string): string {
    return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  }

  private render(type: 'bar' | 'doughnut', series: ChartSeries, label: string): void {
    this.chart?.destroy();
    const text = this.css('--lm-muted');
    const grid = this.css('--lm-border');
    const palette = [this.css('--lm-primary'), '#06b6d4', '#8b5cf6', this.css('--lm-warning'), this.css('--lm-success')];

    const config: ChartConfiguration = {
      type,
      data: {
        labels: series.labels,
        datasets: [{
          label,
          data: series.values,
          backgroundColor: type === 'bar' ? this.css('--lm-primary') : palette,
          borderColor: type === 'doughnut' ? this.css('--lm-surface') : undefined,
          borderWidth: type === 'doughnut' ? 2 : 0,
          borderRadius: type === 'bar' ? 6 : 0,
        }],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: type === 'doughnut', position: 'bottom', labels: { color: text } },
        },
        scales: type === 'bar'
          ? {
              x: { ticks: { color: text }, grid: { display: false } },
              y: { ticks: { color: text }, grid: { color: grid }, beginAtZero: true },
            }
          : {},
      },
    };
    this.chart = new Chart(this.canvas().nativeElement, config);
  }
}
