import { bindings, defineConfig } from 'cf/config';
import * as entrypoint from './backend/src/worker.js' with { type: 'cf-worker' };

export default defineConfig({
  worker: {
    name: 'briefready',
    entrypoint,
    compatibilityDate: '2026-12-30',
    compatibilityFlags: ['nodejs_compat'],
    observability: {
      enabled: true,
      logs: { enabled: true },
      traces: { enabled: true, headSamplingRate: 0.05 },
      issues: { enabled: true }
    },
    env: {
      ASSETS: bindings.assets()
    }
  }
});
