// @polsia:user-owned — disposable PostgreSQL-compatible integration test database.
import { spawn } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { PGlite } from '@electric-sql/pglite';
import { PGLiteSocketServer } from '@electric-sql/pglite-socket';

const root = fileURLToPath(new URL('../../', import.meta.url));
const db = await PGlite.create();
// Prisma may open more than one protocol connection during startup; the
// single PGlite database still serializes queries, while the socket multiplexer
// lets the client complete its normal handshake.
const server = new PGLiteSocketServer({ db, host: '127.0.0.1', port: 0, maxConnections: 8 });
try {
  await db.exec(
    await readFile(
      new URL('../../db/subscription-migrations/001_nile_subscriptions.sql', import.meta.url),
      'utf8',
    ),
  );
  await server.start();
  const address = server.getServerConn();
  const match = /127\.0\.0\.1:(\d+)/.exec(address);
  if (!match || match[1] === '0')
    throw new Error(`Could not resolve the ephemeral loopback database: ${address}`);
  const url = `postgresql://postgres:postgres@127.0.0.1:${match[1]}/postgres?sslmode=disable&connection_limit=1`;
  const child = spawn(
    process.execPath,
    [
      'node_modules/vitest/vitest.mjs',
      'run',
      '--config',
      'vitest.local.config.ts',
      '--configLoader',
      'runner',
      'tests/unit/subscription/store.test.ts',
    ],
    {
      cwd: root,
      stdio: 'inherit',
      windowsHide: true,
      env: {
        ...process.env,
        DATABASE_URL: url,
        BILLING_TEST_DATABASE_URL: url,
        BILLING_MODE: 'nile',
      },
    },
  );
  process.exitCode = await new Promise((resolve, reject) => {
    child.once('error', reject);
    child.once('exit', (code) => resolve(code ?? 1));
  });
} finally {
  await server.stop();
  await db.close();
}
