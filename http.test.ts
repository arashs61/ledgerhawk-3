// @polsia:user-owned
// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest';
import { billingInput } from '../../../src/lib/business/subscription-http';

afterEach(() => vi.unstubAllEnvs());
function request(body = '{}', headers: Record<string, string> = {}) {
  return new Request('https://ledgerhawk.example/api/subscription/invoices', {
    method: 'POST',
    body,
    headers: {
      'content-type': 'application/json',
      origin: 'https://ledgerhawk.example',
      'x-ledgerhawk-billing': '1',
      ...headers,
    },
  });
}
describe('billing request boundary', () => {
  it('requires exact trusted origin and the custom JSON header', async () => {
    vi.stubEnv('NEXT_PUBLIC_APP_URL', 'https://ledgerhawk.example');
    await expect(billingInput(request())).resolves.toEqual({});
    await expect(
      billingInput(request('{}', { origin: 'https://attacker.example' })),
    ).rejects.toMatchObject({ status: 403 });
    await expect(billingInput(request('{}', { origin: '' }))).rejects.toMatchObject({
      status: 403,
    });
    await expect(billingInput(request('{}', { 'x-ledgerhawk-billing': '' }))).rejects.toMatchObject(
      { status: 403 },
    );
    await expect(
      billingInput(request('{}', { 'content-type': 'text/plain' })),
    ).rejects.toMatchObject({ status: 403 });
  });
  it('rejects oversized and malformed JSON bodies', async () => {
    vi.stubEnv('NEXT_PUBLIC_APP_URL', 'https://ledgerhawk.example');
    await expect(billingInput(request('x'.repeat(5000)))).rejects.toMatchObject({ status: 413 });
    await expect(billingInput(request('{broken'))).rejects.toMatchObject({ status: 400 });
  });
  it('fails closed when the trusted application origin is absent', async () => {
    vi.stubEnv('NEXT_PUBLIC_APP_URL', '');
    await expect(billingInput(request())).rejects.toMatchObject({ status: 503 });
  });
});
