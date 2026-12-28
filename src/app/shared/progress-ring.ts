import { Component, computed, input } from '@angular/core';

const LENGTH = 2 * Math.PI * 6;

@Component({
  selector: 'app-progress-ring',
  host: { class: 'inline-flex shrink-0', 'aria-hidden': 'true' },
  template: `
    <svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke-width="2">
      <circle cx="8" cy="8" r="6" stroke="currentColor" opacity="0.2" />
      @if (!waiting()) {
        <g [class.spin]="value() === null" class="origin-center">
          <circle
            cx="8"
            cy="8"
            r="6"
            class="text-accent"
            stroke="currentColor"
            stroke-linecap="round"
            transform="rotate(-90 8 8)"
            [attr.stroke-dasharray]="dash()"
          />
        </g>
      }
    </svg>
  `,
})
export class ProgressRing {
  /** 0..1, or null when nobody knows. */
  readonly value = input.required<number | null>();
  readonly waiting = input(false);
  protected readonly dash = computed(() => `${(this.value() ?? 0.25) * LENGTH} ${LENGTH}`);
}
