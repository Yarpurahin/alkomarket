import type { Role, Status } from './validation';

export type Category = { _id: string; name: string; alias: string };
export type Product = {
  _id: string;
  name: string;
  categoryId: string;
  shortDescription: string;
  description: string;
  price: number;
  available: boolean;
  image?: string;
};
export type ProductDetail = Product & {
  properties: { propertyName: string; propertyValue: string }[];
  images: { image: string; title: string }[];
};
export type User = {
  _id: string;
  name: string;
  email: string;
  role: Role;
  last_login?: string;
};
export type Feedback = {
  _id: string;
  userId: string;
  subject: string;
  message: string;
  rating?: number;
  status: Status;
  createdAt: string;
};
export type Action = { _id: string; action: string; page: string; createdAt: string };
export type Order = {
  _id: string;
  items: { productId: string; name: string; price: number; quantity: number }[];
  total: number;
  createdAt: string;
};
