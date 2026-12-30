import { createApp } from './app';
import { loadConfig } from './config';
import { prisma } from './lib/prisma';

const REQUEST_TIMEOUT_MS = 30_000;
const KEEP_ALIVE_TIMEOUT_MS = 61_000;
// Node requires headersTimeout to be strictly greater than keepAliveTimeout.
const HEADERS_TIMEOUT_MS = 65_000;
const SHUTDOWN_TIMEOUT_MS = 10_000;

const config = loadConfig();
const app = createApp(config);

const server = app.listen(config.port, () => {
  console.log(`clivora-api listening on port ${config.port} (${config.nodeEnv})`);
});

server.requestTimeout = REQUEST_TIMEOUT_MS;
server.keepAliveTimeout = KEEP_ALIVE_TIMEOUT_MS;
server.headersTimeout = HEADERS_TIMEOUT_MS;

let shuttingDown = false;

function shutdown(signal: string): void {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`${signal} received, shutting down`);

  const forceTimer = setTimeout(() => {
    console.error('[api] shutdown_timeout_forced_exit');
    process.exit(1);
  }, SHUTDOWN_TIMEOUT_MS);
  forceTimer.unref();

  server.close((closeErr) => {
    if (closeErr) {
      console.error('[api] server_close_error', { errorName: closeErr.name });
    }
    prisma
      .$disconnect()
      .catch(() => {})
      .finally(() => {
        clearTimeout(forceTimer);
        process.exit(closeErr ? 1 : 0);
      });
  });
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
