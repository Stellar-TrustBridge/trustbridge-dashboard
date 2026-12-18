# Documentation

This directory contains the project documentation. Start with the top-level [README](../README.md) for setup and usage.

## Guides

- [Architecture](./ARCHITECTURE.md) — system overview and module boundaries.
- [API Keys](./API_KEYS.md) — key management and authentication.
- [CSRF](./CSRF.md) — cross-site request forgery protections.
- [Audit Bundle Hashing](./AUDIT_BUNDLE_HASHING.md) — tamper-evident audit bundles.
- [Registration Retention](./REGISTRATION_RETENTION.md) — registration data lifecycle.

## Docs path checker

A vitest check verifies that every relative link and backticked `src/` path referenced in `docs/` resolves to a file that exists on `main`. Run it with:

```bash
npx vitest run src/lib/__tests__/docs.paths.test.ts
```

When you add or rename a doc or source file, update the references in this directory so the checker stays green.
