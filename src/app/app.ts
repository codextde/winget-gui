import { ChangeDetectionStrategy, Component } from '@angular/core';

@Component({
  selector: 'app-root',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<h1 class="p-6 text-xl">Winget GUI</h1>`,
})
export class App {}
