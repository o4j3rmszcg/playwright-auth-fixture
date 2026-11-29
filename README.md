# playwright-auth-fixture

Playwright fixtures for deterministic authentication in end-to-end suites.

## Why

Logging in through the UI before every test costs seconds and is the single
biggest source of flakes in our suites: throttling, OTP delivery, animation
timing, and A/B copy changes all leak into tests that are not about login.
This package seeds a storage state once per worker through the real login API,
reuses it, and exposes a `login()` helper for the handful of cases that must
exercise the form itself.

It also ships a small inbox client for one-time codes, so MFA flows can be
tested without a mail server in the loop.

## Install

```sh
npm install --save-dev playwright-auth-fixture
```

Requires `@playwright/test` 1.40 or newer.

## Usage

```ts
// playwright.config.ts
import { defineConfig } from '@playwright/test';

export default defineConfig({
  use: {
    baseURL: 'https://app.example.test',
    authLoginPath: '/api/auth/login',
    authCacheDir: '.auth',
  },
});
```

```ts
// tests/dashboard.spec.ts
import { test, expect } from 'playwright-auth-fixture';

test.use({ account: { email: 'qa+fixture@example.test', password: 'fixture-pass' } });

test('dashboard renders the seeded project', async ({ authPage }) => {
  await authPage.goto('/projects');
  await expect(authPage.getByRole('heading', { name: 'Seeded project' })).toBeVisible();
});
```

Storage state is written to `<authCacheDir>/<sha256(account, baseURL)>.json`
and reused by every test in the worker. Delete the directory or set
`authCacheDir` to a per-run path when the backend rotates sessions; the
fixture re-authenticates on a 401 from the login probe.

### One-time codes

```ts
const code = await waitForCode(request, { baseURL, inbox: 'qa+fixture' });
await authPage.getByLabel('Code').fill(code);
```

The inbox endpoints are expected under `/__test__/inbox/<inbox>` and are only
enabled on test environments.

### Authenticator-app codes

Accounts enrolled in TOTP instead of email get a code from the seed secret:

```ts
import { generateTotp } from 'playwright-auth-fixture/mfa/totp';

await authPage.getByLabel('Code').fill(generateTotp(process.env.TOTP_SECRET!));
```

`verifyTotp(secret, code, options, window, at)` is available for asserting
server-side validation; `window` counts 30 second steps either side, and
`at` is an epoch-ms override so tests need no clock mocking.

## Layout

```
src/session.ts   storage-state seeding and on-disk cache
src/fixture.ts   Playwright fixtures: account, storageState, authPage, login
src/otp.ts       polling client for one-time codes
src/mfa/totp.ts  RFC 6238 code generation and windowed verification
```

## Coverage policy

Login itself is covered once per worker in `session.ts`; anything else goes
through `authPage`. Do not assert on redirect URLs — assert on the
authenticated surface.

## Quarantine policy

A test that fails twice in a row on `main` for a reason outside its own diff
gets `test.fixme(true, '<issue link>')` and an issue with the failing run id.
It leaves quarantine only with a green run on the fix commit; silent skips are
not accepted.
