import { randomUUID } from 'node:crypto';
import { Router } from 'express';
import mongoose, { type ClientSession } from 'mongoose';
import { supportsTransactions } from './config';
import { cartSchema, type Cart } from '../shared/validation';
import { mergeCart, orderTotal } from '../shared/cart';
import { HttpError, logAction, requireUser } from './http';
import { CartModel, Order, Product } from './models';

export const shop = Router();

async function availableItems(items: Cart): Promise<Cart> {
  const products = await Product.find({ _id: { $in: Object.keys(items) }, available: true }).select('_id').lean();
  return Object.fromEntries(products.map(product => [String(product._id), items[String(product._id)]]));
}

async function saveCart(userId: string, items: Cart) {
  return CartModel.findOneAndUpdate({ userId }, { items, revision: randomUUID() }, {
    upsert: true, returnDocument: 'after',
  });
}

shop.get('/cart', requireUser, async (req, res) => {
  const cart = await CartModel.findOne({ userId: res.locals.user._id });
  const items = await availableItems(Object.fromEntries(cart?.items ?? []));
  req.session.cart = items;
  res.json(items);
});

shop.put('/cart', requireUser, async (req, res) => {
  const items = await availableItems(cartSchema.parse(req.body));
  await saveCart(res.locals.user._id, items);
  req.session.cart = items;
  res.json(items);
});

shop.post('/cart/merge', requireUser, async (req, res) => {
  const local = cartSchema.parse(req.body);
  const userId = res.locals.user._id;
  const cart = await CartModel.findOne({ userId });
  const merged = mergeCart(Object.fromEntries(cart?.items ?? []), local);
  const items = await availableItems(merged);
  await saveCart(userId, items);
  req.session.cart = items;
  res.json(items);
});

shop.get('/orders', requireUser, async (_req, res) => {
  res.json(await Order.find({ userId: res.locals.user._id }).sort({ createdAt: -1 }).lean());
});

// Учебный заказ
async function checkout(userId: string, session?: ClientSession) {
  const cart = await CartModel.findOne({ userId }).session(session ?? null);
  if (!cart?.items?.size) throw new HttpError(400, 'Корзина пуста');
  const products = await Product.find({ _id: { $in: [...cart.items.keys()] }, available: true })
    .session(session ?? null).lean();
  if (products.length !== cart.items.size) throw new HttpError(409, 'Состав корзины изменился. Обновите её.');
  const items = products.map(product => ({
    productId: product._id,
    name: product.name,
    price: product.price,
    quantity: cart.items!.get(String(product._id))!,
  }));
  const total = orderTotal(items);
  const result = await Order.findOneAndUpdate({ checkoutKey: cart.revision }, {
    $setOnInsert: { userId, items, total },
  }, { returnDocument: 'after', upsert: true, includeResultMetadata: true, session });
  const cleared = await CartModel.updateOne({ userId, revision: cart.revision },
    { items: {}, revision: randomUUID() }, { session });
  if (result.lastErrorObject?.upserted) await logAction(userId, 'Оформление заказа', '/cart', session);
  return { order: result.value, cleared: Boolean(cleared.modifiedCount) };
}

shop.post('/orders', requireUser, async (req, res) => {
  const userId: string = res.locals.user._id;
  const result = supportsTransactions
    ? await mongoose.connection.transaction(session => checkout(userId, session))
    : await checkout(userId);
  if (result.cleared) req.session.cart = {};
  res.status(201).json(result.order);
});
