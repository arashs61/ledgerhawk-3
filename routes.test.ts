// @polsia:user-owned
// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  auth: vi.fn(),
  create: vi.fn(),
  verify: vi.fn(),
  state: vi.fn(),
}));
vi.mock('@/lib/require-auth', () => ({ requireAuth: mocks.auth }));
vi.mock('@/lib/business/subscriptions', () => ({
  createSubscriptionInvoice: mocks.create,
  verifySubscriptionInvoice: mocks.verify,
  subscriptionState: mocks.state,
}));

import { POST as create } from '../../../src/app/api/subscription/invoices/route';
import { GET } from '../../../src/app/api/subscription/route';
import { POST as verify } from '../../../src/app/api/subscription/verify/route';

function req(body: unknown) {
  return new Request('https://ledgerhawk.example/api/subscription', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Origin: 'https://ledgerhawk.example',
      'X-Ledgerhawk-Billing': '1',
    },
    body: JSON.stringify(body),
  });
}
beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv('NEXT_PUBLIC_APP_URL', 'https://ledgerhawk.example');
  mocks.auth.mockResolvedValue({ id: 'session-user' });
});
afterEach(() => vi.unstubAllEnvs());

describe('authenticated subscription routes', () => {
  it('uses only the server session user for invoice creation', async () => {
    mocks.create.mockResolvedValue({});
    expect((await create(req({ planId: 'monthly' }))).status).toBe(201);
    expect(mocks.create).toHaveBeenCalledWith('session-user', 'monthly');
    expect((await create(req({ planId: 'monthly', userId: 'victim' }))).status).toBe(400);
    expect(mocks.create).toHaveBeenCalledTimes(1);
  });
  it('accepts only invoice and hash, never uploaded evidence', async () => {
    mocks.verify.mockResolvedValue({ status: 'pending', grantedUntil: null });
    const body = { invoiceId: 'owned-invoice', txId: 'a'.repeat(64) };
    expect((await verify(req(body))).status).toBe(200);
    expect(mocks.verify).toHaveBeenCalledWith('session-user', body.invoiceId, body.txId);
    expect((await verify(req({ ...body, receipt: { result: 'SUCCESS' } }))).status).toBe(400);
    expect(mocks.verify).toHaveBeenCalledTimes(1);
  });
  it('blocks anonymous reads and mutations before entering the service', async () => {
    mocks.auth.mockRejectedValue(new Response(null, { status: 401 }));
    expect((await GET(new Request('https://ledgerhawk.example/api/subscription'))).status).toBe(
      401,
    );
    expect((await create(req({ planId: 'monthly' }))).status).toBe(401);
    expect((await verify(req({ invoiceId: 'i', txId: 'a'.repeat(64) }))).status).toBe(401);
    expect(mocks.create).not.toHaveBeenCalled();
    expect(mocks.verify).not.toHaveBeenCalled();
    expect(mocks.state).not.toHaveBeenCalled();
  });
  it('never exposes internal exceptions and disables response caching', async () => {
    mocks.state.mockRejectedValue(new Error('private database detail'));
    const response = await GET(new Request('https://ledgerhawk.example/api/subscription'));
    expect(response.status).toBe(503);
    expect(response.headers.get('cache-control')).toContain('no-store');
    expect(await response.text()).not.toContain('private database detail');
  });
});
