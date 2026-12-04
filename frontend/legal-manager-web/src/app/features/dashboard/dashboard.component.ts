import { DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { ApiError } from '../../core/models/api-error';
import { ChartSeries, DashboardResponse, monthLabel, toStats } from '../../core/models/dashboard.models';
import { DEADLINE_KIND_LABEL, dueLabel } from '../../core/models/deadline.models';
import { TASK_PRIORITY_LABEL } from '../../core/models/task.models';
import { DashboardApiService } from '../../core/services/dashboard-api.service';
import { ChartComponent } from '../../shared/components/chart.component';
import { StatCardComponent } from '../../shared/components/stat-card.component';

type State = { kind: 'loading' } | { kind: 'error'; message: string } | { kind: 'ready'; data: DashboardResponse };

@Component({
  selector: 'app-dashboard',
  imports: [DatePipe, RouterLink, MatButtonModule, MatIconModule, StatCardComponent, ChartComponent],
  templateUrl: './dashboard.component.html',
  styleUrl: './dashboard.component.scss',
})
export class DashboardComponent {
  private readonly api = inject(DashboardApiService);

  protected readonly state = signal<State>({ kind: 'loading' });
  protected readonly skeletons = Array.from({ length: 8 });
  protected readonly kindLabel = DEADLINE_KIND_LABEL;
  protected readonly priorityLabel = TASK_PRIORITY_LABEL;
  protected readonly dueLabel = dueLabel;

  protected readonly data = computed(() => {
    const s = this.state();
    return s.kind === 'ready' ? s.data : null;
  });
  protected readonly stats = computed(() => {
    const d = this.data();
    return d ? toStats(d.counts) : [];
  });
  protected readonly monthsChart = computed<ChartSeries>(() => {
    const d = this.data();
    return d ? { labels: d.movements_by_month.labels.map(monthLabel), values: d.movements_by_month.values } : { labels: [], values: [] };
  });
  protected readonly hasMonths = computed(() => (this.data()?.movements_by_month.values ?? []).some((v) => v > 0));
  protected readonly hasAreas = computed(() => (this.data()?.cases_by_area.values.length ?? 0) > 0);

  constructor() {
    this.load();
  }

  protected load(): void {
    this.state.set({ kind: 'loading' });
    this.api.get().subscribe({
      next: (data) => this.state.set({ kind: 'ready', data }),
      error: (e: ApiError) => this.state.set({ kind: 'error', message: e.message }),
    });
  }
}
