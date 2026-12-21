# End-to-end testing

The browser suite uses Playwright and runs against the local Next.js development
server. It mocks application APIs so tests do not require GitHub OAuth, Horizon,
Soroban RPC, or a populated database.

## Run locally

```bash
npm ci
npx playwright install chromium
npm run test:e2e
```

`playwright.config.ts` starts the app at `http://127.0.0.1:3000`. It supplies
local placeholder values for `DATABASE_URL`, `NEXTAUTH_URL`,
`NEXTAUTH_SECRET`, `GITHUB_CLIENT_ID`, and `GITHUB_CLIENT_SECRET` if they are
not already set. E2E authentication cookies are signed with `NEXTAUTH_SECRET`;
do not use production credentials for browser tests.

The `profile.spec.ts` cases mock the public profile API for public, private, and
unknown users. `maintainer.spec.ts` mocks the contributors API to cover metrics
loading, empty, populated, and failure states, plus authorization denial. The
shared `axe-baseline.ts` helper fails on serious or critical accessibility
violations.

CI installs Chromium with `npx playwright install --with-deps chromium`, then
runs `npm run test:e2e`.
