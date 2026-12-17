import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';

test('целостность данных, защита API, администрирование', async ({ request, playwright }) => {
  const baseURL = 'http://127.0.0.1:' + (process.env.E2E_PORT || 3110);
  const mongo = new mongoose.mongo.MongoClient(process.env.E2E_MONGODB_URI!);
  const admin = await playwright.request.newContext({ baseURL });
  const email = 'db-' + randomUUID() + '@example.test';
  const password = 'E2E-only-password-123';
  try {
    const response = await request.get('/');
    expect(response.headers()['content-security-policy']).toContain("default-src 'self'");
    expect(response.headers()['x-frame-options']).toBe('DENY');
    expect(response.headers()['x-content-type-options']).toBe('nosniff');
    expect((await request.get('/api/orders')).status()).toBe(401);
    expect((await request.post('/api/register', { data: { email } })).status()).toBe(400);
    expect((await request.post('/api/register', {
      headers: { Origin: 'https://other.example.test' }, data: { email },
    })).status()).toBe(403);

    const data = { name: 'Проверка', email, password, confirmPassword: password, consent: true };
    expect((await request.post('/api/register', { data })).status()).toBe(201);
    expect((await request.post('/api/register', { data })).status()).toBe(409);
    const wrong = await request.post('/api/login', { data: { email, password: 'Invalid-password-123' } });
    expect(wrong.status()).toBe(401);
    expect(await wrong.json()).toEqual({ error: 'Неверный email или пароль' });
    const logged = await request.post('/api/login', { data: { email, password } });
    expect(logged.ok()).toBe(true);
    expect(logged.headers()['set-cookie']).toMatch(/HttpOnly/i);
    expect(logged.headers()['set-cookie']).toMatch(/SameSite=Lax/i);
    expect((await request.get('/api/admin/users')).status()).toBe(403);

    await mongo.connect();
    const db = mongo.db();
    const savedUser = await db.collection('users').findOne({ email });
    expect(savedUser).toBeTruthy();
    expect(savedUser!.password_hash).not.toBe(password);
    expect(await bcrypt.compare(password, savedUser!.password_hash)).toBe(true);
    expect(await db.collection('users').countDocuments({ email })).toBe(1);
    expect((await db.collection('users').indexes()).some(index => index.key.email === 1 && index.unique)).toBe(true);

    const product = await db.collection('products').findOne({ alias: 'valle-rosso' });
    expect(product).toBeTruthy();
    expect(await db.collection('categories').findOne({ _id: product!.categoryId })).toBeTruthy();
    expect(await db.collection('product_images').countDocuments({ productId: product!._id })).toBeGreaterThan(0);
    expect(await db.collection('product_properties').countDocuments({ productId: product!._id })).toBeGreaterThan(0);
    const cart = { [String(product!._id)]: 2 };
    expect((await request.put('/api/cart', { data: cart })).ok()).toBe(true);
    await db.command({ collMod: 'user_actions', validator: { action: { $ne: 'Оформление заказа' } } });
    try {
      const rejected = await request.post('/api/orders');
      expect(rejected.status()).toBe(500);
      expect(await rejected.json()).toEqual({ error: 'Внутренняя ошибка сервера' });
      expect(await db.collection('orders').countDocuments({ userId: savedUser!._id })).toBe(0);
      expect(await (await request.get('/api/cart')).json()).toEqual(cart);
    } finally {
      await db.command({ collMod: 'user_actions', validator: {} });
    }
    const order = await request.post('/api/orders');
    expect(order.status()).toBe(201);
    const purchase = await order.json();
    expect(purchase.total).toBe(2 * product!.price);
    expect(await (await request.get('/api/cart')).json()).toEqual({});
    expect((await request.post('/api/orders')).status()).toBe(400);
    expect(await db.collection('orders').countDocuments({ userId: savedUser!._id })).toBe(1);

    const subject = 'Проверка ' + randomUUID();
    const message = 'Итог содержит специальные символы < и >.';
    const feedback = await request.post('/api/feedback', { data: { subject, message, rating: 4 } });
    expect(feedback.status()).toBe(201);
    const entry = await feedback.json();
    expect(entry.message).toBe(message);
    expect((await admin.post('/api/login', {
      data: { email: process.env.E2E_ADMIN_EMAIL, password: process.env.E2E_ADMIN_PASSWORD },
    })).ok()).toBe(true);
    expect((await admin.patch('/api/admin/feedback/' + entry._id, { data: { status: 'resolved' } })).ok()).toBe(true);
    expect((await (await request.get('/api/feedback')).json()).find((item: { _id: string }) => item._id === entry._id).status)
      .toBe('resolved');
    expect((await request.post('/api/logout')).ok()).toBe(true);
    expect((await request.get('/api/profile')).status()).toBe(401);
  } finally {
    await mongo.close();
    await admin.dispose();
  }
});
