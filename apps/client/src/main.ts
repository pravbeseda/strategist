import { bootstrapApplication } from '@angular/platform-browser';
import { appConfig } from './app/app.config';
import { App } from './app/app';
import { holdBack } from './app/back-gesture';

holdBack(window);
bootstrapApplication(App, appConfig).catch((error: unknown) => {
  console.error(error);
});
