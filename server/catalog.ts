import { Router } from 'express';
import { z } from 'zod';
import { objectId, searchSchema } from '../shared/validation';
import { Category, Product, ProductImage, ProductProperty } from './models';
import { HttpError } from './http';

export const catalog = Router();

const sorts = {
  name: { name: 1 },
  cheap: { price: 1, name: 1 },
  expensive: { price: -1, name: 1 },
} as const;

catalog.get('/categories', async (_req, res) => {
  res.json(await Category.find().sort('name').lean());
});

catalog.get(['/products', '/search'], async (req, res) => {
  const query = searchSchema.parse(req.query.q ?? '');
  const categoryId = objectId.optional().parse(req.query.category);
  const sort = z.enum(['name', 'cheap', 'expensive']).default('name').parse(req.query.sort);
  const escaped = query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const filter = {
    ...(categoryId && { categoryId }),
    ...(query && {
      $or: ['name', 'shortDescription', 'description'].map(field => ({
        [field]: { $regex: escaped, $options: 'i' },
      })),
    }),
  };
  if (query && req.path === '/search') {
    req.session.searches = [query, ...(req.session.searches ?? []).filter(item => item !== query)].slice(0, 5);
  }
  res.json(await Product.find(filter).collation({ locale: 'ru' }).sort(sorts[sort]).lean());
});

catalog.get('/products/:id', async (req, res) => {
  const id = objectId.parse(req.params.id);
  const product = await Product.findById(id).lean();
  if (!product) throw new HttpError(404, 'Товар не найден');
  req.session.recent = [id, ...(req.session.recent ?? []).filter(item => item !== id)].slice(0, 5);
  const [properties, images] = await Promise.all([
    ProductProperty.find({ productId: id }).lean(),
    ProductImage.find({ productId: id }).lean(),
  ]);
  res.json({ ...product, properties, images });
});
