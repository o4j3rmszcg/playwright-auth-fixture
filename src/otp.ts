import type { APIRequestContext } from '@playwright/test';

export interface MailboxOptions {
  baseURL: string;
  inbox: string;
  /** Poll interval in milliseconds. */
  pollMs?: number;
  /** Overall deadline in milliseconds. */
  timeoutMs?: number;
  /** Override when the product sends something other than a six-digit code. */
  pattern?: RegExp;
}

interface InboxMessage {
  subject: string;
  body: string;
  receivedAt: string;
}

function sleep(ms: number): Promise<void> {
  const { promise, resolve } = Promise.withResolvers<void>();
  setTimeout(resolve, ms);
  return promise;
}

/**
 * Poll the test inbox until a one-time code arrives. Only test environments
 * expose `/__test__/inbox/...`; production mailboxes are out of scope.
 */
export async function waitForCode(
  request: APIRequestContext,
  options: MailboxOptions,
): Promise<string> {
  const {
    baseURL,
    inbox,
    pollMs = 500,
    timeoutMs = 10_000,
    pattern = /\b(\d{6})\b/,
  } = options;

  const deadline = Date.now() + timeoutMs;
  let lastStatus = 0;

  while (Date.now() < deadline) {
    const response = await request.get(
      `${baseURL}/__test__/inbox/${encodeURIComponent(inbox)}`,
    );
    lastStatus = response.status();
    if (response.ok()) {
      const messages = (await response.json()) as InboxMessage[];
      for (const message of messages) {
        const match = `${message.subject}\n${message.body}`.match(pattern);
        if (match?.[1]) return match[1];
      }
    }
    await sleep(pollMs);
  }

  throw new Error(`no code for ${inbox} within ${timeoutMs}ms (last status ${lastStatus})`);
}

/** Empty an inbox before a test so stale codes cannot match. */
export async function clearInbox(request: APIRequestContext, options: MailboxOptions): Promise<void> {
  const response = await request.delete(
    `${options.baseURL}/__test__/inbox/${encodeURIComponent(options.inbox)}`,
  );
  if (!response.ok()) {
    throw new Error(`inbox reset failed: ${response.status()} ${await response.text()}`);
  }
}
