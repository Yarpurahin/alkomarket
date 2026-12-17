import { expect, test } from '@jest/globals';
import { mergeCart, orderTotal } from '../../shared/cart';

const saved = { a: 3, b: 1 };

test('при объединении сохраняется большее количество и новые позиции', () => {
  const local = { a: 2, b: 4, c: 1 };
  expect(mergeCart(saved, local)).toEqual({ a: 3, b: 4, c: 1 });
  expect(saved).toEqual({ a: 3, b: 1 });
  expect(mergeCart(mergeCart(saved, local), local)).toEqual(mergeCart(saved, local));
});

test('стоимость считается по количеству и цене каждой позиции', () => {
  expect(orderTotal([])).toBe(0);
  expect(orderTotal([{ price: 120, quantity: 2 }, { price: 350, quantity: 1 }])).toBe(590);
});
