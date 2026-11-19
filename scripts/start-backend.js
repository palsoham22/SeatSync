/**
 * SeatSync Multi-Service Production Orchestrator for Render
 *
 * Runs Inventory Service, Booking Service, and API Gateway
 * inside a single Render Free Web Service container.
 *
 * Sequence:
 * 1. Launch Inventory Service (:3003 HTTP, :50053 gRPC)
 * 2. Wait for Inventory Service HTTP & gRPC ports to become ready
 * 3. Launch Booking Service (:3002 HTTP -> connects to Inventory gRPC)
 * 4. Wait for Booking Service HTTP port to become ready
 * 5. Launch API Gateway (binds to Render's public $PORT, routing to :3002 & :3003)
 */

const { spawn, execSync } = require('child_process');
const path = require('path');
const net = require('net');
const fs = require('fs');

// Configuration with defaults for internal communication
const BOOKING_SERVICE_PORT = process.env.BOOKING_SERVICE_PORT || '3002';
const INVENTORY_SERVICE_PORT = process.env.INVENTORY_SERVICE_PORT || '3003';
const INVENTORY_GRPC_PORT = process.env.INVENTORY_GRPC_PORT || '50053';

const BOOKING_SERVICE_URL = process.env.BOOKING_SERVICE_URL || `http://127.0.0.1:${BOOKING_SERVICE_PORT}`;
const INVENTORY_SERVICE_URL = process.env.INVENTORY_SERVICE_URL || `http://127.0.0.1:${INVENTORY_SERVICE_PORT}`;
const INVENTORY_GRPC_URL = process.env.INVENTORY_GRPC_URL || `127.0.0.1:${INVENTORY_GRPC_PORT}`;

// Render injects PORT for the public web endpoint
const PUBLIC_PORT = process.env.PORT || process.env.API_GATEWAY_PORT || '3011';

const children = [];
let isShuttingDown = false;

function log(message) {
  const ts = new Date().toISOString();
  console.log(`[orchestrator ${ts}] ${message}`);
}

function logError(message) {
  const ts = new Date().toISOString();
  console.error(`[orchestrator ${ts}] ERROR: ${message}`);
}

/**
 * Checks whether a TCP port is open and accepting connections
 */
function checkPort(port, host = '127.0.0.1') {
  return new Promise((resolve) => {
    const socket = new net.Socket();
    socket.setTimeout(1000);

    socket.once('connect', () => {
      socket.destroy();
      resolve(true);
    });

    socket.once('timeout', () => {
      socket.destroy();
      resolve(false);
    });

    socket.once('error', () => {
      socket.destroy();
      resolve(false);
    });

    socket.connect(Number(port), host);
  });
}

/**
 * Polls until a port is ready or timeout is reached
 */
async function waitForPort(port, serviceName, timeoutMs = 30000) {
  const start = Date.now();
  log(`Waiting for ${serviceName} on 127.0.0.1:${port}...`);

  while (Date.now() - start < timeoutMs) {
    if (isShuttingDown) return;
    const isReady = await checkPort(port);
    if (isReady) {
      log(`✓ ${serviceName} on 127.0.0.1:${port} is ready`);
      return;
    }
    await new Promise((r) => setTimeout(r, 250));
  }

  throw new Error(`Timeout after ${timeoutMs}ms waiting for ${serviceName} on port ${port}`);
}

/**
 * Spawns a child process and pipes formatted logs
 */
function spawnService(name, scriptPath, customEnv = {}) {
  const env = {
    ...process.env,
    ...customEnv,
  };

  log(`Spawning ${name} (${scriptPath})...`);
  const child = spawn(process.execPath, [scriptPath], {
    env,
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  child.serviceName = name;
  children.push(child);

  child.stdout.on('data', (data) => {
    const lines = data.toString().trim().split('\n');
    lines.forEach((line) => {
      if (line.trim()) {
        console.log(`[${name}] ${line}`);
      }
    });
  });

  child.stderr.on('data', (data) => {
    const lines = data.toString().trim().split('\n');
    lines.forEach((line) => {
      if (line.trim()) {
        console.error(`[${name}] ${line}`);
      }
    });
  });

  child.on('error', (err) => {
    logError(`${name} failed to spawn: ${err.message}`);
    triggerShutdown(1);
  });

  child.on('exit', (code, signal) => {
    if (!isShuttingDown) {
      logError(`${name} exited unexpectedly with code ${code ?? signal}`);
      triggerShutdown(1);
    } else {
      log(`${name} stopped (code: ${code ?? signal})`);
    }
  });

  return child;
}

/**
 * Graceful termination of all spawned processes
 */
function triggerShutdown(exitCode = 0) {
  if (isShuttingDown) return;
  isShuttingDown = true;
  log(`Shutting down all backend services...`);

  const killPromises = children.map((child) => {
    return new Promise((resolve) => {
      if (!child || child.killed || child.exitCode !== null) {
        return resolve();
      }

      const timeout = setTimeout(() => {
        try {
          child.kill('SIGKILL');
        } catch {}
        resolve();
      }, 5000);

      child.once('exit', () => {
        clearTimeout(timeout);
        resolve();
      });

      try {
        child.kill('SIGTERM');
      } catch {
        resolve();
      }
    });
  });

  Promise.all(killPromises).then(() => {
    log('All backend services terminated.');
    setTimeout(() => {
      process.exit(exitCode);
    }, 500);
  });
}

// Trap termination signals
process.on('SIGTERM', () => {
  log('Received SIGTERM signal.');
  triggerShutdown(0);
});

process.on('SIGINT', () => {
  log('Received SIGINT signal.');
  triggerShutdown(0);
});

process.on('uncaughtException', (err) => {
  logError(`Uncaught exception in orchestrator: ${err.message}`);
  triggerShutdown(1);
});

/**
 * Runs a CLI command with real-time log streaming, explicit timeout, and Promise handling.
 */
function runCommand(command, args, options = {}) {
  return new Promise((resolve, reject) => {
    const cwdDesc = options.cwd ? ` in ${options.cwd}` : '';
    log(`Executing: ${command} ${args.join(' ')}${cwdDesc}`);

    const timeoutMs = options.timeout || 120000;
    let stdoutData = '';
    let stderrData = '';
    let isSettled = false;
    let killTimer = null;

    // Filter out timeout from spawn options since we manage the timer explicitly
    const { timeout: _, ...spawnOptions } = options;

    const child = spawn(command, args, {
      ...spawnOptions,
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    const timer = setTimeout(() => {
      if (isSettled) return;
      isSettled = true;
      logError(`${command} timed out after ${timeoutMs}ms. Terminating child process...`);

      // Attempt graceful termination first
      try {
        child.kill('SIGTERM');
      } catch {}

      // Force kill after 3 seconds if process did not exit
      killTimer = setTimeout(() => {
        try {
          child.kill('SIGKILL');
        } catch {}
      }, 3000);

      const err = new Error(`${command} timed out after ${timeoutMs}ms`);
      err.code = 'ETIMEDOUT';
      err.stdout = stdoutData;
      err.stderr = stderrData;
      reject(err);
    }, timeoutMs);

    function cleanup() {
      clearTimeout(timer);
      if (killTimer) clearTimeout(killTimer);
    }

    child.stdout.on('data', (data) => {
      const text = data.toString();
      stdoutData += text;
      text.trim().split('\n').forEach((line) => {
        if (line.trim()) log(`[prisma] ${line}`);
      });
    });

    child.stderr.on('data', (data) => {
      const text = data.toString();
      stderrData += text;
      text.trim().split('\n').forEach((line) => {
        if (line.trim()) logError(`[prisma] ${line}`);
      });
    });

    child.on('error', (err) => {
      cleanup();
      if (isSettled) return;
      isSettled = true;
      logError(`Failed to spawn ${command}: ${err.message}`);
      reject(err);
    });

    child.on('close', (code, signal) => {
      cleanup();
      if (isSettled) return;
      isSettled = true;

      if (code === 0) {
        resolve({ stdout: stdoutData, stderr: stderrData });
      } else {
        const exitDesc = signal ? `with signal ${signal}` : `with code ${code}`;
        const err = new Error(`${command} exited ${exitDesc}`);
        err.code = code;
        err.signal = signal;
        err.stdout = stdoutData;
        err.stderr = stderrData;
        reject(err);
      }
    });
  });
}

/**
 * Verifies and applies database migrations, and initializes the catalog
 * with seed data if the database is newly provisioned (0 movies).
 */
async function ensureDatabaseReady() {
  if (!process.env.DATABASE_URL) {
    log('DATABASE_URL not set; skipping automated database migration check.');
    return;
  }

  log('==================================================================');
  log('Checking database readiness and applying migrations...');

  // Ensure Prisma does not hang on advisory locks on TiDB/distributed databases
  process.env.PRISMA_SCHEMA_DISABLE_ADVISORY_LOCK = 'true';

  const dbDir = path.resolve(__dirname, '../packages/database');
  const schemaPath = path.resolve(dbDir, 'prisma/schema.prisma');
  const prismaLocalCli = path.resolve(dbDir, 'node_modules/prisma/build/index.js');
  const prismaRootCli = path.resolve(__dirname, '../node_modules/prisma/build/index.js');

  let prismaBin = null;
  if (fs.existsSync(prismaLocalCli)) {
    prismaBin = prismaLocalCli;
  } else if (fs.existsSync(prismaRootCli)) {
    prismaBin = prismaRootCli;
  }

  // Run Prisma migrate deploy with real-time log streaming
  const cliArgs = prismaBin
    ? [prismaBin, 'migrate', 'deploy', `--schema=${schemaPath}`]
    : ['prisma', 'migrate', 'deploy', `--schema=${schemaPath}`];
  const executable = prismaBin ? process.execPath : 'npx';

  try {
    await runCommand(executable, cliArgs, {
      cwd: dbDir,
      env: process.env,
      timeout: 120000,
    });
    log('✓ Prisma migrations deployed successfully.');
  } catch (migrateErr) {
    logError(`Database migration deployment failed: ${migrateErr.message}`);

    const errText = `${migrateErr.stdout || ''} ${migrateErr.stderr || ''}`;
    if (errText.includes('P3009') || errText.includes('failed migrations')) {
      const match = errText.match(/The migration `([^`]+)` failed/);
      const failedName = match && match[1] ? match[1] : 'unknown';
      logError(
        `CRITICAL: Detected failed migration "${failedName}" recorded in _prisma_migrations (P3009). ` +
        `Automatic rollback resolution is disabled. Please inspect database state and resolve manually with ` +
        `"prisma migrate resolve". Startup stopped.`
      );
    } else if (errText.includes('P1003') || errText.includes('does not exist')) {
      logError(
        `CRITICAL: Target database does not exist on server (P1003). ` +
        `The production database must be provisioned explicitly in TiDB Cloud. Startup stopped.`
      );
    }

    throw migrateErr;
  }

  // Check if movie catalog is empty, and seed if needed
  try {
    const dbPkg = require(path.resolve(dbDir, 'dist/index.js'));
    const prisma = new dbPkg.PrismaClient();
    await prisma.$connect();
    const movieCount = await prisma.movie.count();

    if (movieCount === 0) {
      log('Database has 0 movies. Populating initial catalog seed data...');
      if (typeof dbPkg.runSeed === 'function') {
        await dbPkg.runSeed(prisma);
      } else {
        const seedScript = path.resolve(dbDir, 'dist/seed.js');
        if (fs.existsSync(seedScript)) {
          await runCommand(process.execPath, [seedScript], { cwd: dbDir, env: process.env });
        }
      }
      log('✓ Database catalog seeded successfully!');
    } else {
      log(`✓ Database catalog already populated (${movieCount} movies found).`);
    }

    await prisma.$disconnect();
  } catch (seedErr) {
    logError(`Database seed check/execution failed: ${seedErr.message}`);
    throw seedErr;
  }

  log('==================================================================');
}

async function main() {
  log(`Starting SeatSync multi-service backend orchestrator...`);
  log(`Target Public Port: ${PUBLIC_PORT}`);
  log(`Internal Booking Port: ${BOOKING_SERVICE_PORT}`);
  log(`Internal Inventory Port: ${INVENTORY_SERVICE_PORT}`);
  log(`Internal Inventory gRPC: ${INVENTORY_GRPC_PORT}`);

  const inventoryDist = path.resolve(__dirname, '../apps/inventory-service/dist/main.js');
  const bookingDist = path.resolve(__dirname, '../apps/booking-service/dist/main.js');
  const gatewayDist = path.resolve(__dirname, '../apps/api-gateway/dist/main.js');

  try {
    // 0. Ensure database migrations and initial seed catalog
    await ensureDatabaseReady();

    // 1. Start Inventory Service
    spawnService('inventory-service', inventoryDist, {
      INVENTORY_SERVICE_PORT,
      INVENTORY_GRPC_PORT,
      PORT: INVENTORY_SERVICE_PORT,
    });

    // 2. Wait for Inventory HTTP & gRPC ports
    await waitForPort(INVENTORY_SERVICE_PORT, 'Inventory HTTP');
    await waitForPort(INVENTORY_GRPC_PORT, 'Inventory gRPC');

    // 3. Start Booking Service
    spawnService('booking-service', bookingDist, {
      BOOKING_SERVICE_PORT,
      PORT: BOOKING_SERVICE_PORT,
      INVENTORY_SERVICE_URL,
      INVENTORY_GRPC_URL,
      INVENTORY_GRPC_PORT,
    });

    // 4. Wait for Booking Service HTTP port
    await waitForPort(BOOKING_SERVICE_PORT, 'Booking Service HTTP');

    // 5. Start API Gateway (listens on public Render $PORT)
    spawnService('api-gateway', gatewayDist, {
      PORT: PUBLIC_PORT,
      BOOKING_SERVICE_URL,
      INVENTORY_SERVICE_URL,
    });

    log(`==================================================================`);
    log(`✓ SeatSync Backend stack successfully initialized on Render!`);
    log(`✓ Public Gateway is active on port ${PUBLIC_PORT}`);
    log(`✓ Health endpoint: http://0.0.0.0:${PUBLIC_PORT}/health`);
    log(`==================================================================`);
  } catch (err) {
    logError(`Startup failed: ${err.message}`);
    triggerShutdown(1);
  }
}

main();
