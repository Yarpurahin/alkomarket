import { spawn, type ChildProcess } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { existsSync, mkdtempSync, readFileSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import { createConnection, createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import mongoose from 'mongoose';

export async function freePort() {
  const probe = createServer().listen(0, '127.0.0.1');
  await once(probe, 'listening');
  const address = probe.address();
  if (!address || typeof address === 'string') throw new Error('Не удалось выделить тестовый порт');
  await new Promise<void>(resolve => probe.close(() => resolve()));
  return address.port;
}

async function ready(check: () => Promise<unknown>, label: string) {
  const deadline = Date.now() + 25_000;
  let cause: unknown;
  while (Date.now() < deadline) {
    try {
      if (await check()) return;
    } catch (error) {
      cause = error;
    }
    await delay(300);
  }
  throw new Error('Не удалось запустить ' + label, { cause });
}

export default async function setup() {
  const dbName = 'alkomarket_e2e_' + randomBytes(8).toString('hex');
  const dir = mkdtempSync(join(process.env.E2E_TMP_ROOT || tmpdir(), 'alkomarket-e2e-'));
  const children: ChildProcess[] = [];
  let client: InstanceType<typeof mongoose.mongo.MongoClient> | undefined;
  const run = (file: string, args: string[], env: NodeJS.ProcessEnv = process.env) => {
    const child = spawn(file, args, { env, stdio: 'inherit', windowsHide: true });
    child.on('error', error => console.error(error.message));
    children.push(child);
    return child;
  };
  const cleanup = async () => {
    for (const child of [...children].reverse()) {
      if (child.exitCode !== null || !child.pid) continue;
      const ended = once(child, 'exit');
      child.kill();
      await Promise.race([ended, delay(3000, undefined, { ref: false })]);
    }
    await rm(dir, { recursive: true, force: true, maxRetries: 4 });
  };
  try {
    const existingMongo = process.env.MONGODB_TEST_ORIGIN;
    const mongoPort = existingMongo ? new URL(existingMongo).port || '27017' : String(await freePort());
    if (existingMongo && !/^mongodb:\/\/127\.0\.0\.1(?::\d+)?\/?$/.test(existingMongo)) {
      throw new Error('MONGODB_TEST_ORIGIN должен указывать на отдельную локальную MongoDB.');
    }
    if (!existingMongo) {
      const windowsDefault = 'C:/Program Files/MongoDB/Server/9.0/bin/mongod.exe';
      const mongod = process.env.MONGOD_BINARY || (existsSync(windowsDefault) ? windowsDefault : 'mongod');
      run(mongod, ['--dbpath', dir, '--bind_ip', '127.0.0.1', '--port', mongoPort, '--replSet', 'alkomarket-test', '--logpath', join(dir, 'mongod.log')]);
    }
    const mongoUri = 'mongodb://127.0.0.1:' + mongoPort + '/' + dbName + '?directConnection=true';
    await ready(async () => {
      const socket = createConnection({ host: '127.0.0.1', port: Number(mongoPort) });
      try {
        await once(socket, 'connect', { signal: AbortSignal.timeout(750) });
        return true;
      } finally {
        socket.destroy();
      }
    }, 'порт тестовой MongoDB');
    client = new mongoose.mongo.MongoClient(mongoUri, { serverSelectionTimeoutMS: 500 });
    await client.connect();
    if (!existingMongo) {
      await client.db('admin').command({ replSetInitiate: {
        _id: 'alkomarket-test',
        members: [{ _id: 0, host: '127.0.0.1:' + mongoPort }],
      } });
    }
    await ready(async () => {
      const topology = await client!.db('admin').command({ hello: 1 });
      return Boolean(topology.setName && topology.isWritablePrimary);
    }, 'основной узел тестового replica set');
    const adminPassword = randomBytes(24).toString('hex');
    const port = process.env.E2E_PORT || '3110';
    const env = {
      ...process.env,
      PORT: port, HOST: '127.0.0.1', NODE_ENV: 'test',
      MONGODB_URI: mongoUri, SESSION_SECRET: randomBytes(32).toString('hex'),
      ADMIN_EMAIL: 'e2e-admin@example.test', ADMIN_PASSWORD: adminPassword,
    };
    process.env.E2E_MONGODB_URI = mongoUri;
    process.env.E2E_ADMIN_EMAIL = env.ADMIN_EMAIL;
    process.env.E2E_ADMIN_PASSWORD = adminPassword;
    const [seedExit] = await once(run(process.execPath, ['--import', 'tsx', 'server/seed.ts'], env), 'exit');
    if (seedExit !== 0) throw new Error('Подготовка данных Playwright завершилась с ошибкой');
    run(process.execPath, ['--import', 'tsx', 'server/index.ts'], env);
    await ready(async () => (await fetch('http://127.0.0.1:' + port + '/healthz', { signal: AbortSignal.timeout(1000) })).ok, 'тестовый сайт');
    return async () => {
      try {
        if (existingMongo) await client!.db(dbName).dropDatabase();
      } finally {
        await client!.close();
        await cleanup();
      }
    };
  } catch (error) {
    const log = join(dir, 'mongod.log');
    if (existsSync(log)) console.error(readFileSync(log, 'utf8').trim().split('\n').slice(-5).join('\n'));
    await client?.close();
    await cleanup();
    throw error;
  }
}
