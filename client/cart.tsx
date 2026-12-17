import type { Product, User } from '../shared/types';
import type { Cart } from '../shared/validation';
import { money, useData } from './api';
import { ProductPhoto } from './catalog';
import { Loading } from './forms';

export function CartPage({ cart, user, busy, change, checkout }: {
  cart: Cart; user: User | null; busy: boolean;
  change: (id: string, quantity: number) => void;
  checkout: () => void;
}) {
  const { data, error } = useData<Product[]>('/products');
  const products = new Map(data?.map(product => [product._id, product]));
  const entries = Object.entries(cart);
  const total = entries.reduce((sum, [id, quantity]) => sum + (products.get(id)?.price ?? 0) * quantity, 0);
  const hasUnavailable = entries.some(([id]) => !products.get(id)?.available);
  return <section className="page"><h1>Корзина</h1>
    <Loading busy={!data} error={error} />
    {data && !entries.length && <div className="panel"><p>Корзина пока пуста.</p><a className="button" href="#/catalog">Выбрать напитки</a></div>}
    {data && entries.length > 0 && <div className="cart-layout">
      <section className="panel cart-items">
        {entries.map(([id, quantity]) => {
          const product = products.get(id);
          return <article className="cart-item" key={id}>
            {product && <div className="cart-image"><ProductPhoto product={product} /></div>}
            <div className="cart-item-title">
              <h3>{product ? <a href={`#/product/${id}`}>{product.name}</a> : 'Товар удалён'}</h3>
              {product ? <p>{product.available ? money(product.price) : 'Нет в наличии'}</p> : null}
              <button className="text-button" disabled={busy} onClick={() => change(id, 0)}>Удалить</button>
            </div>
            <div className="quantity">
              <button aria-label="Уменьшить количество" disabled={busy} onClick={() => change(id, quantity - 1)}>−</button>
              <output aria-label="Количество">{quantity}</output>
              <button aria-label="Увеличить количество" disabled={busy || quantity >= 99 || !product?.available}
                onClick={() => change(id, quantity + 1)}>+</button>
            </div>
          </article>;
        })}
      </section>
      <aside className="panel cart-summary"><h2>Итого</h2><p className="detail-price">{money(total)}</p>
        {hasUnavailable && <p className="alert">Удалите недоступные товары перед оформлением.</p>}
        {user ? <button className="button" disabled={busy || hasUnavailable} onClick={checkout}>Оформить заказ</button> :
          <a className="button" href="#/login?return=cart">Войти для оформления</a>}
        <small>Учебный заказ без оплаты и доставки</small>
      </aside>
    </div>}
  </section>;
}
