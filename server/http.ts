import type { RequestHandler } from 'express';
import type { ClientSession } from 'mongoose';
import { ZodError } from 'zod';
import type { Cart } from '../shared/validation';
import { User, UserAction } from './models';

declare module 'express-session' {
  interface SessionData {
    userId?: string;
    recent?: string[];
    searches?: string[];
    cart?: Cart;
  }
}

export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export const requireUser: RequestHandler = async (req, res, next) => {
  const user = req.session.userId && await User.findById(req.session.userId).lean();
  if (!user) throw new HttpError(401, 'Войдите в аккаунт');
  res.locals.user = user;
  next();
};

export const requireAdmin: RequestHandler = (_req, res, next) => {
  if (res.locals.user.role !== 'admin') throw new HttpError(403, 'Доступ только для администратора');
  next();
};

export function logAction(userId: string, action: string, page: string, session?: ClientSession) {
  return new UserAction({ userId, action, page }).save({ session });
}

export function errorDetails(error: unknown) {
  if (error instanceof HttpError) return { status: error.status, error: error.message };
  if (error instanceof ZodError) return { status: 400, error: error.issues[0]?.message ?? 'Проверьте данные' };
  if (typeof error === 'object' && error && 'code' in error && error.code === 11000) {
    return { status: 409, error: 'Запись с такими данными уже существует' };
  }
  if (typeof error === 'object' && error && 'type' in error) {
    if (error.type === 'entity.parse.failed') return { status: 400, error: 'Некорректный JSON' };
    if (error.type === 'entity.too.large') return { status: 413, error: 'Слишком большой запрос' };
  }
  console.error(error);
  return { status: 500, error: 'Внутренняя ошибка сервера' };
}
