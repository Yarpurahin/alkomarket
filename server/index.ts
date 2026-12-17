import path from 'node:path';
import express, { type ErrorRequestHandler } from 'express';
import session from 'express-session';
import helmet from 'helmet';
import mongoose from 'mongoose';
import MongoStore from 'connect-mongo';
import { connectDatabase, mongoUri, port } from './config';
import { account } from './account';
import { admin } from './admin';
import { catalog } from './catalog';
import { shop } from './shop';
import { HttpError, errorDetails } from './http';
import { CartModel, Category, Order, Product, User } from './models';

const development = process.argv.includes('--dev');
const production = process.env.NODE_ENV === 'production';
const host = process.env.HOST || (production ? '0.0.0.0' : '127.0.0.1');

async function start() {
  if (production && !process.env.MONGODB_URI) {
    throw new Error('Задайте MONGODB_URI для развёрнутого приложения.');
  }
  const secret = process.env.SESSION_SECRET;
  if (!secret || secret.length < 24 || secret === 'replace-with-a-long-random-string') {
    throw new Error('Задайте SESSION_SECRET длиной от 24 символов в .env.');
  }
  await connectDatabase();
  await Promise.all([CartModel.init(), Category.init(), Order.init(), Product.init(), User.init()]);

  const app = express();
  app.disable('x-powered-by');
  if (process.env.TRUST_PROXY_HOPS === '1') app.set('trust proxy', 1);
  app.use(helmet({
    contentSecurityPolicy: development ? false : {
      directives: { upgradeInsecureRequests: production ? [] : null },
    },
    strictTransportSecurity: production ? undefined : false,
    xFrameOptions: { action: 'deny' },
  }));
  app.get('/healthz', (_req, res) => {
    const ready = mongoose.connection.readyState === 1;
    res.set('Cache-Control', 'no-store').status(ready ? 200 : 503).json({ ok: ready });
  });
  app.use('/api', (req, res, next) => {
    res.set('Cache-Control', 'no-store');
    const origin = req.get('origin');
    if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method) && origin && origin !== `${req.protocol}://${req.get('host')}`) {
      throw new HttpError(403, 'Запрос с другого сайта');
    }
    next();
  });
  app.use('/api', express.json({ limit: '32kb' }), session({
    secret,
    name: 'alkomarket.sid',
    store: MongoStore.create({
      mongoUrl: mongoUri,
      collectionName: 'user_sessions',
    }),
    resave: false,
    saveUninitialized: false,
    cookie: { httpOnly: true, secure: production, sameSite: 'lax', maxAge: 7 * 24 * 60 * 60 * 1000 },
  }));
  app.use('/api/admin', admin);
  app.use('/api', catalog, account, shop);
  app.use('/api', (_req, res) => res.status(404).json({ error: 'Маршрут не найден' }));

  if (development) {
    const { createServer } = await import('vite');
    const vite = await createServer({ server: { middlewareMode: true, hmr: { port: port + 1 } } });
    app.use(vite.middlewares);
  } else {
    app.use(express.static('dist'));
    app.get('/{*page}', (_req, res) => res.sendFile(path.resolve('dist/index.html')));
  }

  const fail: ErrorRequestHandler = (error, _req, res, next) => {
    if (res.headersSent) return next(error);
    const { status, error: message } = errorDetails(error);
    res.status(status).json({ error: message });
  };
  app.use(fail);
  app.listen(port, host, () => console.log(`Алкомаркет: http://127.0.0.1:${port}`));
}

start().catch(error => {
  console.error(error.message);
  process.exit(1);
});
