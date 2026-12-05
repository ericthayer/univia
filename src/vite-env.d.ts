/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_APP_VERSION?: string;
  /** Sentry DSN for browser error reporting. Unset = reporting off. */
  readonly VITE_SENTRY_DSN?: string;
  /** Netlify deploy context (production, deploy-preview, branch-deploy), set at build time. */
  readonly VITE_DEPLOY_CONTEXT?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
