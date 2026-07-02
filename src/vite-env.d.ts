/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_FOUNDER_KEY: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}