import { describe, expect, test } from '@jest/globals';
import { cartSchema, feedbackSchema, loginSchema, passwordSchema, productSchema, profileSchema, registrationSchema, searchSchema } from '../../shared/validation';

const profile = { name: ' Анна ', email: 'ANNA@EXAMPLE.TEST' };
const registration = { ...profile, password: 'Demo-1234', confirmPassword: 'Demo-1234', consent: true };
const id = '60d3909b734d8d10dc39c1ae';

describe('аккаунт', () => {
  test('нормализует имя и почту', () => {
    expect(profileSchema.parse(profile)).toEqual({ name: 'Анна', email: 'anna@example.test' });
    expect(registrationSchema.safeParse(registration).success).toBe(true);
  });

  test.each([
    { email: 'почта' }, { name: ' ' }, { password: 'short' },
    { confirmPassword: 'другое' }, { consent: false }, { password: 'я'.repeat(37) },
  ])('отклоняет некорректную регистрацию: %j', changes => {
    expect(registrationSchema.safeParse({ ...registration, ...changes }).success).toBe(false);
  });

  test('отклоняет пустой пароль и принимает корректную смену пароля', () => {
    expect(loginSchema.safeParse({ email: profile.email, password: '' }).success).toBe(false);
    expect(passwordSchema.safeParse({ oldPassword: 'Demo-1234', password: 'Demo-5678' }).success).toBe(true);
  });
});

test('поиск ограничивает длину и удаляет пробелы', () => {
  expect(searchSchema.parse('  вино  ')).toBe('вино');
  expect(searchSchema.safeParse('а'.repeat(101)).success).toBe(false);
});

test('корзина проверяет идентификаторы, количество и число позиций', () => {
  expect(cartSchema.parse({ [id]: 3 })).toEqual({ [id]: 3 });
  for (const invalid of [{ unknown: 1 }, { [id]: 0 }, { [id]: 100 }, { [id]: 1.5 }]) {
    expect(cartSchema.safeParse(invalid).success).toBe(false);
  }
  const many = Object.fromEntries(Array.from({ length: 101 }, (_, i) => [i.toString(16).padStart(24, '0'), 1]));
  expect(cartSchema.safeParse(many).success).toBe(false);
});

test('обращение допускает необязательную оценку от 1 до 5', () => {
  const input = { subject: 'Заказ', message: 'Проверка обращения' };
  expect(feedbackSchema.safeParse(input).success).toBe(true);
  expect(feedbackSchema.safeParse({ ...input, rating: 5 }).success).toBe(true);
  expect(feedbackSchema.safeParse({ ...input, rating: 6 }).success).toBe(false);
  expect(feedbackSchema.safeParse({ ...input, message: 'коротко' }).success).toBe(false);
});

test('товар требует корректную категорию и положительную целую цену', () => {
  const input = { categoryId: id, name: 'Вино', shortDescription: 'Игристое', description: 'Сухое', price: 120, available: true };
  expect(productSchema.safeParse(input).success).toBe(true);
  expect(productSchema.safeParse({ ...input, categoryId: '' }).success).toBe(false);
  expect(productSchema.safeParse({ ...input, price: 1.5 }).success).toBe(false);
});
