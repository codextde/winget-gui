import { Component, computed, inject, input } from '@angular/core';
import { BrandIcons } from '../core/brand-icons';
import { Library } from '../core/library';

@Component({
  selector: 'app-app-icon',
  host: {
    class: 'flex shrink-0 items-center justify-center overflow-hidden rounded-card',
    'aria-hidden': 'true',
    '[class]': 'large() ? "size-12 text-xl" : "size-8 text-sm"',
    '[class.tile]': '!image()',
  },
  template: `
    @if (image(); as src) {
      <img [src]="src" alt="" draggable="false" class="size-full object-contain" />
    } @else {
      {{ letter() }}
    }
  `,
})
export class AppIcon {
  private readonly library = inject(Library);
  private readonly brands = inject(BrandIcons);
  readonly appId = input.required<string>();
  readonly name = input.required<string>();
  readonly large = input(false);

  protected readonly image = computed(
    () => this.library.icons()[this.appId()] ?? this.brands.url(this.appId()),
  );
  protected readonly letter = computed(() =>
    (/[\p{L}\p{N}]/u.exec(this.name())?.[0] ?? '?').toUpperCase(),
  );
}
