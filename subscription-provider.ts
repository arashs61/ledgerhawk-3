// @polsia:user-owned — read-only Nile API. No signing or broadcast operations.
import 'server-only';
import { z } from 'zod';
import { BillingError, NILE_ENDPOINT, NILE_RECIPIENT, NILE_TOKEN } from './subscription-rules';

const NILE_ENDPOINTS = [NILE_ENDPOINT, 'https://api.nileex.io'] as const;

async function queryNile(route: string, body: Record<string, unknown>): Promise<unknown> {
  for (const endpoint of NILE_ENDPOINTS) {
    try {
      const response = await fetch(endpoint + route, {
        method: 'POST',
        redirect: 'error',
        cache: 'no-store',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(8000),
      });
      if ([401, 403, 429].includes(response.status))
        throw new BillingError(
          'PROVIDER_LIMIT',
          'The Nile provider declined this check. Wait a minute before retrying.',
          503,
        );
      if (!response.ok || !response.body) throw new Error('Provider unavailable');
      const reader = response.body.getReader();
      const chunks: Uint8Array[] = [];
      let size = 0;
      try {
        while (true) {
          const chunk = await reader.read();
          if (chunk.done) break;
          size += chunk.value.byteLength;
          if (size > 1_000_000) throw new Error('Oversized receipt');
          chunks.push(chunk.value);
        }
      } finally {
        await reader.cancel();
      }
      const result: unknown = JSON.parse(Buffer.concat(chunks).toString('utf8'));
      if (
        !result ||
        typeof result !== 'object' ||
        Array.isArray(result) ||
        ['Error', 'error', 'code'].some((key) => key in result)
      )
        throw new Error('Unexpected provider data');
      return result;
    } catch (error) {
      if (error instanceof BillingError) throw error;
      // Retry transport, 5xx and malformed responses against the second official host.
    }
  }
  throw new BillingError(
    'PROVIDER_UNAVAILABLE',
    'Nile did not respond with valid data. No payment was approved. Keep your transaction hash and try again later.',
    503,
  );
}

export async function checkNileToken(): Promise<void> {
  const raw = await queryNile('/wallet/triggerconstantcontract', {
    owner_address: NILE_RECIPIENT,
    contract_address: NILE_TOKEN,
    visible: true,
    function_selector: 'decimals()',
    parameter: '',
  });
  const precision = z
    .object({
      result: z.object({ result: z.literal(true) }),
      constant_result: z.tuple([z.string().regex(/^[0-9a-f]{64}$/i)]),
    })
    .safeParse(raw);
  if (!precision.success || BigInt(`0x${precision.data.constant_result[0]}`) !== 6n)
    throw new BillingError('TOKEN_UNAVAILABLE', 'Could not confirm the Nile test USDT token.', 503);
}

export async function readNileReceipt(txId: string): Promise<unknown> {
  if (!/^[0-9a-f]{64}$/.test(txId))
    throw new BillingError('TX_ID', 'Invalid transaction hash.', 400);
  await checkNileToken();
  return queryNile('/walletsolidity/gettransactioninfobyid', { value: txId });
}
