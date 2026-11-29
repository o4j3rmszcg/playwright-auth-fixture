import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, unlinkSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import type { APIRequestContext } from '@playwright/test';

export interface Account {
  email: string;
  password: string;
}

export interface SeedOptions {
  baseURL: string;
  loginPath: string;
  cacheDir: string;
}

/**
 * Cache path for an account. Keyed on base URL and email so a staging run
 * never reuses a production session.
 */
export function cacheFile(options: SeedOptions, account: Account): string {
  const digest = createHash('sha256')
    .update(`${options.baseURL}\n${account.email}`)
    .digest('hex')
    .slice(0, 16);
  return path.join(options.cacheDir, `${digest}.json`);
}

/**
 * Log in once through the API and persist the resulting storage state.
 * Returns the existing cache file untouched when one is present.
 */
export async function seedStorageState(
  request: APIRequestContext,
  options: SeedOptions,
  account: Account,
): Promise<string> {
  const file = cacheFile(options, account);
  if (existsSync(file)) return file;

  const context = await request.newContext({ baseURL: options.baseURL });
  try {
    const response = await context.post(options.loginPath, {
      data: { email: account.email, password: account.password },
    });
    if (!response.ok()) {
      throw new Error(
        `auth seed failed for ${account.email}: ${response.status()} ${await response.text()}`,
      );
    }
    const state = await context.storageState();
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, JSON.stringify(state, null, 2));
    return file;
  } finally {
    await context.dispose();
  }
}

/** Drop a cached session, e.g. after the backend rotated its cookie. */
export function clearStorageState(options: SeedOptions, account: Account): void {
  const file = cacheFile(options, account);
  if (existsSync(file)) unlinkSync(file);
}
