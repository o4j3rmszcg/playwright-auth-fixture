import { expect, test as base, type Page } from '@playwright/test';
import { seedStorageState, type Account, type SeedOptions } from './session.js';

export type { Account } from './session.js';

interface AuthFixtures {
  account: [Account, { option: true }];
  authLoginPath: [string, { option: true }];
  authCacheDir: [string, { option: true }];
  storageStateFile: [string, { scope: 'worker' }];
  authPage: Page;
  login: (override?: Partial<Account>) => Promise<void>;
}

/**
 * `authPage` starts already authenticated: the worker seeds storage state once
 * per account and every page in the worker reuses it. Use `login` for the rare
 * test that must drive the form itself.
 */
export const test = base.extend<AuthFixtures>({
  account: [
    {
      email: process.env.AUTH_EMAIL ?? 'qa@example.test',
      password: process.env.AUTH_PASSWORD ?? 'qa-password',
    },
    { option: true },
  ],

  authLoginPath: [process.env.AUTH_LOGIN_PATH ?? '/api/auth/login', { option: true }],

  authCacheDir: [process.env.AUTH_CACHE_DIR ?? '.auth', { option: true }],

  storageStateFile: [
    async ({ playwright, baseURL, authLoginPath, authCacheDir, account }, use) => {
      if (!baseURL) throw new Error('auth fixture needs use.baseURL');
      const options: SeedOptions = { baseURL, loginPath: authLoginPath, cacheDir: authCacheDir };

      const request = await playwright.request.newContext({ baseURL });
      try {
        await use(await seedStorageState(request, options, account));
      } finally {
        await request.dispose();
      }
    },
    { scope: 'worker' },
  ],

  authPage: async ({ browser, storageStateFile, baseURL }, use) => {
    const context = await browser.newContext({ storageState: storageStateFile, baseURL });
    const page = await context.newPage();
    await use(page);
    await context.close();
  },

  login: async ({ authPage, authLoginPath, account }, use) => {
    await use(async (override = {}) => {
      await authPage.goto(authLoginPath);
      await authPage.getByLabel('Email').fill(override.email ?? account.email);
      await authPage.getByLabel('Password').fill(override.password ?? account.password);
      await authPage.getByRole('button', { name: 'Sign in' }).click();
      await expect(authPage.getByRole('button', { name: 'Account menu' })).toBeVisible();
    });
  },
});

export { expect };
