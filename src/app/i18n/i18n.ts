import { Injectable, computed, effect, signal } from '@angular/core';
import { de } from './de';
import { en } from './en';

@Injectable({ providedIn: 'root' })
export class I18n {
  /** Display language of Windows; the WebView's own language until the status is known. */
  readonly locale = signal(navigator.language);
  readonly lang = computed(() => (/^de\b/i.test(this.locale()) ? 'de' : 'en'));
  readonly t = computed(() => (this.lang() === 'de' ? de : en));
  /** For numbers and times: the region counts only if we speak its language. */
  readonly region = computed(() =>
    this.locale().toLowerCase().startsWith(this.lang()) ? this.locale() : this.lang(),
  );

  constructor() {
    effect(() => {
      document.documentElement.lang = this.lang();
    });
  }
}
