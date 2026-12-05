import { HttpClient, provideHttpClient } from '@angular/common/http';
import { Injectable, inject, isDevMode, provideBrowserGlobalErrorListeners } from '@angular/core';
import type { ApplicationConfig } from '@angular/core';
import { SwRegistrationOptions, provideServiceWorker } from '@angular/service-worker';
import { provideTransloco } from '@jsverse/transloco';
import type { Translation, TranslocoLoader } from '@jsverse/transloco';
import { SUPPORTED_LOCALES } from '@strategist/core';

import { needsServiceWorker } from './service-worker';

@Injectable({ providedIn: 'root' })
class TranslationLoader implements TranslocoLoader {
  private readonly http = inject(HttpClient);

  getTranslation(language: string) {
    return this.http.get<Translation>(`i18n/${language}.json`);
  }
}

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideHttpClient(),
    provideTransloco({
      config: {
        availableLangs: [...SUPPORTED_LOCALES],
        defaultLang: 'en',
        fallbackLang: 'en',
        reRenderOnLangChange: true,
        prodMode: !isDevMode(),
      },
      loader: TranslationLoader,
    }),
    provideServiceWorker('ngsw-worker.js'),
    // The development server builds no worker.
    {
      provide: SwRegistrationOptions,
      useFactory: () => ({ enabled: !isDevMode() && needsServiceWorker(window) }),
    },
  ],
};
