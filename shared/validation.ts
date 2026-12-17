import { z } from 'zod';

export const email = z.email('Введите корректный email').max(254).transform(value => value.toLowerCase());
const password = z.string().min(8, 'Минимум 8 символов')
  .refine(value => new TextEncoder().encode(value).length <= 72, 'Пароль слишком длинный');
export const profileSchema = z.object({
  name: z.string().trim().min(2, 'Введите имя').max(80),
  email,
});
export const registrationSchema = profileSchema.extend({
  password,
  confirmPassword: z.string().min(1, 'Повторите пароль'),
  consent: z.literal(true, { error: 'Подтвердите ознакомление с политикой' }),
}).refine(value => value.password === value.confirmPassword, {
  path: ['confirmPassword'], message: 'Пароли не совпадают',
});
export const loginSchema = z.object({ email, password });
export const passwordSchema = z.object({ oldPassword: password, password });
export const feedbackSchema = z.object({
  subject: z.string().trim().min(1, 'Введите тему').max(100),
  message: z.string().trim().min(10, 'Сообщение должно содержать минимум 10 символов').max(1000),
  rating: z.number().int().min(1).max(5).optional(),
});
export const searchSchema = z.string().trim().max(100, 'Запрос слишком длинный');
export const objectId = z.string().regex(/^[a-f\d]{24}$/i, 'Некорректный идентификатор');
export const cartSchema = z.record(objectId, z.number().int().min(1).max(99))
  .refine(value => Object.keys(value).length <= 100, 'Слишком много позиций');
export const statuses = ['new', 'in_progress', 'resolved'] as const;
export const roles = ['user', 'admin'] as const;
export const productSchema = z.object({
  name: z.string().trim().min(2, 'Введите название').max(100),
  categoryId: z.string().min(1, 'Выберите категорию').pipe(objectId),
  shortDescription: z.string().trim().min(3, 'Введите краткое описание от 3 символов').max(160),
  description: z.string().trim().min(3, 'Введите описание от 3 символов').max(1200),
  price: z.number({ error: 'Введите цену' }).int('Введите целое число')
    .min(1, 'Цена должна быть от 1 ₽').max(1000000, 'Цена должна быть не выше 1 000 000 ₽'),
  available: z.boolean(),
});

export type Cart = z.infer<typeof cartSchema>;
export type Role = typeof roles[number];
export type Status = typeof statuses[number];
