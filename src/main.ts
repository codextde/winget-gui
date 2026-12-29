import { bootstrapApplication } from '@angular/platform-browser';
import { isTauri } from '@tauri-apps/api/core';
import { App } from './app/app';
import { appConfig } from './app/app.config';
import { Backend } from './app/core/api';
import { TauriBackend } from './app/core/tauri-backend';

async function connect(): Promise<Backend> {
  if (isTauri()) return new TauriBackend();
  const { DemoBackend } = await import('./app/core/demo-backend');
  return new DemoBackend(new URLSearchParams(location.search));
}

connect()
  .then((backend) =>
    bootstrapApplication(App, {
      providers: [...appConfig.providers, { provide: Backend, useValue: backend }],
    }),
  )
  .catch((error: unknown) => console.error(error));
