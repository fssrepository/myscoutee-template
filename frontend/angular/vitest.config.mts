import { defineConfig } from 'vitest/config';

// Firebase mocks and page-bootstrap module state must not leak across spec files.
export default defineConfig({ test: { server: { deps: { inline: ['@fssrepository/myscoutee-base'] } }, isolate: true, maxWorkers: 4, coverage: { reportOnFailure: true, allowExternal: true } } });
