import { model, Schema } from 'mongoose';
import { roles, statuses } from '../shared/validation';

const id = Schema.Types.ObjectId;
const userId = { type: id, ref: 'User', required: true, index: true } as const;
const productId = { type: id, ref: 'Product', required: true, index: true } as const;

export const Category = model('Category', new Schema({
  name: { type: String, required: true },
  alias: { type: String, required: true, unique: true },
}), 'categories');

export const Product = model('Product', new Schema({
  categoryId: { type: id, ref: 'Category', required: true, index: true },
  manufacturerId: String,
  name: { type: String, required: true },
  alias: { type: String, required: true, unique: true },
  shortDescription: { type: String, required: true },
  description: { type: String, required: true },
  price: { type: Number, min: 1, required: true },
  image: String,
  available: { type: Boolean, default: true },
  metaKeywords: String,
  metaDescription: String,
  metaTitle: String,
}), 'products');

export const ProductProperty = model('ProductProperty', new Schema({
  productId,
  propertyName: { type: String, required: true },
  propertyValue: { type: String, required: true },
  propertyPrice: Number,
}), 'product_properties');

export const ProductImage = model('ProductImage', new Schema({
  productId,
  image: { type: String, required: true },
  title: String,
}), 'product_images');

export const User = model('User', new Schema({
  name: { type: String, required: true },
  email: { type: String, required: true, unique: true },
  password_hash: { type: String, required: true, select: false },
  role: { type: String, enum: roles, default: 'user', required: true },
  last_login: Date,
  consentAt: Date,
}, { timestamps: true }), 'users');

export const Feedback = model('Feedback', new Schema({
  userId,
  subject: { type: String, required: true },
  message: { type: String, required: true },
  rating: { type: Number, min: 1, max: 5 },
  status: { type: String, enum: statuses, default: 'new' },
}, { timestamps: true }), 'feedback');

export const UserAction = model('UserAction', new Schema({
  userId,
  action: { type: String, required: true },
  page: { type: String, required: true },
}, { timestamps: true }), 'user_actions');

export const CartModel = model('Cart', new Schema({
  userId: { ...userId, unique: true },
  items: { type: Map, of: Number, default: {} },
  revision: { type: String, required: true },
}), 'carts');

export const Order = model('Order', new Schema({
  userId,
  checkoutKey: { type: String, required: true, unique: true },
  items: [{
    _id: false,
    productId: id,
    name: String,
    price: Number,
    quantity: Number,
  }],
  total: Number,
}, { timestamps: true }), 'orders');
