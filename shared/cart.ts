import type { Cart } from './validation';

export function mergeCart(saved: Cart, local: Cart): Cart {
  const merged = { ...saved };
  for (const [id, quantity] of Object.entries(local)) {
    merged[id] = Math.max(merged[id] ?? 0, quantity);
  }
  return merged;
}

export function orderTotal(items: { price: number; quantity: number }[]) {
  return items.reduce((sum, { price, quantity }) => sum + price * quantity, 0);
}
