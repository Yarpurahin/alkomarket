import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { email, loginSchema } from '../shared/validation';
import { connectDatabase } from './config';
import { Category, Product, ProductImage, ProductProperty, User } from './models';

const categories = [
  ['wine', 'Вино'],
  ['sparkling', 'Игристое'],
  ['spirits', 'Крепкое'],
  ['beer', 'Пиво и сидр'],
] as const;

const assortment = [
  ['valle-rosso', 'Valle Rosso', 'wine', 'Красное сухое · Италия', 'Вишня, слива и лёгкая пряность во вкусе.', 1190, '0,75 л', '13%'],
  ['lago-bianco', 'Lago Bianco', 'wine', 'Белое сухое · Италия', 'Белые цветы, груша и свежий цитрус.', 1090, '0,75 л', '12%'],
  ['jardin-rose', 'Jardin Rosé', 'wine', 'Розовое сухое · Франция', 'Садовая клубника и освежающая кислинка.', 1390, '0,75 л', '12%'],
  ['night-stout', 'Night Stout', 'beer', 'Тёмное пиво · Россия', 'Кофейный аромат и оттенок какао.', 320, '0,5 л', '6%'],
  ['alta-brut', 'Alta Brut', 'sparkling', 'Белое брют · Италия', 'Зелёное яблоко, лимон и мелкие пузырьки.', 1590, '0,75 л', '11%'],
  ['rose-perle', 'Rosé Perle', 'sparkling', 'Розовое брют · Франция', 'Малина, красная смородина и сухое послевкусие.', 1790, '0,75 л', '12%'],
  ['oak-row', 'Oak Row', 'spirits', 'Виски · Шотландия', 'Дуб, ваниль и оттенок поджаренного зерна.', 2490, '0,7 л', '40%'],
  ['maison-ambre', 'Maison Ambré', 'spirits', 'Коньяк · Франция', 'Сухофрукты, орех и мягкая древесная нота.', 2890, '0,5 л', '40%'],
  ['north-garden', 'North Garden', 'spirits', 'Джин · Великобритания', 'Можжевельник, кориандр и цедра лимона.', 2090, '0,7 л', '40%'],
  ['sever', 'Север', 'spirits', 'Водка · Россия', 'Мягкий вкус с чистым сухим послевкусием.', 990, '0,5 л', '40%'],
  ['apple-yard', 'Apple Yard', 'beer', 'Яблочный сидр · Россия', 'Спелое яблоко и лёгкая терпкость.', 350, '0,5 л', '5%'],
  ['green-hop', 'Green Hop', 'beer', 'Светлое пиво · Чехия', 'Цветочный хмель и мягкая солодовая основа.', 290, '0,5 л', '4,8%'],
] as const;

async function seed() {
  const adminEmail = email.parse(process.env.ADMIN_EMAIL ?? 'admin@example.test');
  const { password } = loginSchema.parse({ email: adminEmail, password: process.env.ADMIN_PASSWORD });
  if (password === 'replace-with-a-demo-password') throw new Error('Задайте свой ADMIN_PASSWORD в .env.');
  await connectDatabase();
  await Promise.all([Category.init(), Product.init(), User.init()]);
  const categoryIds = new Map<string, mongoose.Types.ObjectId>();
  for (const [alias, name] of categories) {
    const category = await Category.findOneAndUpdate({ alias }, { name }, { upsert: true, returnDocument: 'after' });
    categoryIds.set(alias, category._id);
  }
  for (const [index, row] of assortment.entries()) {
    const [alias, name, category, shortDescription, description, price, volume, strength] = row;
    const image = `/images/product-${index + 1}.webp`;
    const product = await Product.findOneAndUpdate({ alias }, {
      $setOnInsert: {
        name, categoryId: categoryIds.get(category), shortDescription, description, price, image,
        manufacturerId: alias, metaTitle: name, metaDescription: description, metaKeywords: shortDescription,
      },
    }, { upsert: true, returnDocument: 'after' });
    for (const [propertyName, propertyValue] of [['Объём', volume], ['Крепость', strength]]) {
      await ProductProperty.updateOne({ productId: product._id, propertyName }, { propertyValue }, { upsert: true });
    }
    await ProductImage.updateOne({ productId: product._id, image }, { title: name }, { upsert: true });
  }
  await User.updateOne({ email: adminEmail, role: 'admin' }, {
    $setOnInsert: { name: 'Администратор' },
    $set: { password_hash: await bcrypt.hash(password, 12) },
  }, { upsert: true });
  console.log(`Готово: ${assortment.length} товаров. Администратор: ${adminEmail}`);
}

seed().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
}).finally(() => mongoose.disconnect());
