import { randomUUID } from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { objectId, productSchema, roles, statuses } from '../shared/validation';
import { HttpError, requireAdmin, requireUser } from './http';
import { Category, Feedback, Product, ProductImage, ProductProperty, User } from './models';

export const admin = Router();
admin.use(requireUser, requireAdmin);

async function productData(data: unknown) {
  const product = productSchema.parse(data);
  if (!await Category.exists({ _id: product.categoryId })) throw new HttpError(400, 'Категория не найдена');
  return product;
}

admin.post('/products', async (req, res) => {
  const product = await productData(req.body);
  res.status(201).json(await Product.create({ ...product, alias: randomUUID() }));
});

admin.put('/products/:id', async (req, res) => {
  const product = await Product.findByIdAndUpdate(
    objectId.parse(req.params.id), await productData(req.body), { returnDocument: 'after', runValidators: true },
  );
  if (!product) throw new HttpError(404, 'Товар не найден');
  res.json(product);
});

admin.delete('/products/:id', async (req, res) => {
  const productId = objectId.parse(req.params.id);
  await Product.deleteOne({ _id: productId });
  await Promise.all([ProductProperty.deleteMany({ productId }), ProductImage.deleteMany({ productId })]);
  res.status(204).end();
});

admin.get('/users', async (_req, res) => res.json(await User.find().sort('name').lean()));

admin.patch('/users/:id', async (req, res) => {
  const id = objectId.parse(req.params.id);
  const { role } = z.object({ role: z.enum(roles) }).parse(req.body);
  if (id === String(res.locals.user._id)) throw new HttpError(400, 'Свою роль изменить нельзя');
  const user = await User.findByIdAndUpdate(id, { role }, { returnDocument: 'after', runValidators: true });
  if (!user) throw new HttpError(404, 'Пользователь не найден');
  res.json(user);
});

admin.get('/feedback', async (_req, res) => res.json(await Feedback.find().sort({ createdAt: -1 }).lean()));

admin.patch('/feedback/:id', async (req, res) => {
  const id = objectId.parse(req.params.id);
  const { status } = z.object({ status: z.enum(statuses) }).parse(req.body);
  const feedback = await Feedback.findByIdAndUpdate(id, { status }, { returnDocument: 'after', runValidators: true });
  if (!feedback) throw new HttpError(404, 'Сообщение не найдено');
  res.json(feedback);
});
