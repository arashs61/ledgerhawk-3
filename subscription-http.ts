// @polsia:user-owned
import 'server-only';
import { NextResponse } from 'next/server';
import { BillingError } from './subscription-rules';

export function billingJson(body: unknown, status = 200) {
  return NextResponse.json(body, {
    status,
    headers: { 'Cache-Control': 'private, no-store', Vary: 'Cookie' },
  });
}

export function billingFailure(error: unknown) {
  if (error instanceof Response) {
    return billingJson(
      { code: 'AUTH_REQUIRED', error: 'Sign in to manage your subscription.' },
      error.status,
    );
  }
  if (error instanceof BillingError)
    return billingJson({ code: error.code, error: error.message }, error.status);
  // Never return provider internals, database URLs, SQL or credentials.
  return billingJson(
    {
      code: 'BILLING_UNAVAILABLE',
      error: 'Subscription service is unavailable. No payment was approved. Try again later.',
    },
    503,
  );
}

export async function billingInput(req: Request): Promise<unknown> {
  let origin: string;
  try {
    origin = new URL(process.env.NEXT_PUBLIC_APP_URL ?? '').origin;
  } catch {
    throw new BillingError('BILLING_UNAVAILABLE', 'The application origin is not configured.', 503);
  }
  if (
    req.headers.get('origin') !== origin ||
    req.headers.get('x-ledgerhawk-billing') !== '1' ||
    req.headers.get('content-type')?.split(';')[0]?.trim() !== 'application/json'
  ) {
    throw new BillingError(
      'FORBIDDEN',
      'This request must be sent from the subscription page.',
      403,
    );
  }
  if (!req.body) throw new BillingError('INPUT', 'Request body is missing.', 400);
  const reader = req.body.getReader();
  const chunks: Uint8Array[] = [];
  let length = 0;
  try {
    while (true) {
      const chunk = await reader.read();
      if (chunk.done) break;
      length += chunk.value.byteLength;
      if (length > 4096) throw new BillingError('INPUT', 'Request is too large.', 413);
      chunks.push(chunk.value);
    }
  } finally {
    await reader.cancel();
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8')) as unknown;
  } catch {
    throw new BillingError('INPUT', 'Enter valid invoice details.', 400);
  }
}
