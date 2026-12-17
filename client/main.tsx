import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import type { Category, User } from '../shared/types';
import { cartSchema, type Cart } from '../shared/validation';
import { AccountPage, AuthPage } from './account';
import { AdminPage } from './admin';
import { api, message, useData } from './api';
import { CartPage } from './cart';
import { Catalog, Hero, ProductPage } from './catalog';
import './style.css';

const guestKey = 'barhat.cart.guest';
const userKey = (user: User) => `barhat.cart.${user._id}`;

function readCart(key: string): Cart {
  try {
    return cartSchema.parse(JSON.parse(localStorage.getItem(key) ?? '{}'));
  } catch {
    return {};
  }
}

function storeCart(key: string, cart: Cart) {
  try {
    localStorage.setItem(key, JSON.stringify(cart));
  } catch {
    // Хранилище недоступно
  }
}

function App() {
  const [route, setRoute] = useState(window.location.hash.slice(1) || '/');
  const [user, setUser] = useState<User | null>(null);
  const [cart, setCart] = useState<Cart>(() => readCart(guestKey));
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuButton = useRef<HTMLButtonElement>(null);
  const [notice, setNotice] = useState<{ text: string; error?: boolean }>();
  const categoryRequest = useData<Category[]>('/categories');
  const categories = categoryRequest.data ?? [];
  const [pathname, query] = route.split('?', 2);
  const [, page, detail] = pathname.split('/');
  const params = new URLSearchParams(query);
  const count = Object.values(cart).reduce((sum, qty) => sum + qty, 0);

  useEffect(() => {
    const routeChanged = () => {
      setRoute(window.location.hash.slice(1) || '/');
      setMenuOpen(false);
      window.scrollTo({ top: 0 });
    };
    window.addEventListener('hashchange', routeChanged);
    return () => window.removeEventListener('hashchange', routeChanged);
  }, []);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(undefined), notice.error ? 9000 : 3500);
    return () => window.clearTimeout(timer);
  }, [notice]);

  async function loadCart(account: User) {
    const guestCart = readCart(guestKey);
    const merged = Object.keys(guestCart).length
      ? await api<Cart>('/cart/merge', 'POST', guestCart) : await api<Cart>('/cart');
    storeCart(guestKey, {});
    storeCart(userKey(account), merged);
    setCart(merged);
  }

  useEffect(() => {
    api<User | null>('/session').then(async account => {
      setUser(account);
      if (account) {
        setCart(readCart(userKey(account)));
        await loadCart(account);
      }
    }).catch(error => setNotice({ text: message(error), error: true })).finally(() => setLoading(false));
  }, []);

  async function change(id: string, quantity: number, notify = false) {
    if (busy || loading) return;
    const updated = { ...cart };
    if (quantity > 0) updated[id] = Math.min(99, quantity);
    else delete updated[id];
    setBusy(true);
    try {
      const checked = cartSchema.parse(updated);
      const saved = user ? await api<Cart>('/cart', 'PUT', checked) : checked;
      storeCart(user ? userKey(user) : guestKey, saved);
      setCart(saved);
      if (notify) {
        setNotice(saved[id] ? { text: 'Товар в корзине' } : { text: 'Товар недоступен', error: true });
      }
    } catch (error) {
      setNotice({ text: message(error), error: true });
    } finally {
      setBusy(false);
    }
  }

  async function onLogin(account: User) {
    setUser(account);
    setBusy(true);
    try {
      await loadCart(account);
    } catch (error) {
      setCart(readCart(userKey(account)));
      setNotice({ text: message(error), error: true });
    } finally {
      setBusy(false);
    }
    window.location.hash = params.get('return') === 'cart' ? '#/cart' : '#/account';
  }

  async function logout() {
    setBusy(true);
    try {
      await api('/logout', 'POST');
      setUser(null);
      setCart(readCart(guestKey));
      window.location.hash = '#/';
    } catch (error) {
      setNotice({ text: message(error), error: true });
    } finally {
      setBusy(false);
    }
  }

  async function checkout() {
    if (busy || !user) return;
    setBusy(true);
    try {
      await api('/orders', 'POST');
      await loadCart(user);
      setNotice({ text: 'Учебный заказ оформлен' });
      window.location.hash = '#/account/orders';
    } catch (error) {
      setNotice({ text: message(error), error: true });
    } finally {
      setBusy(false);
    }
  }

  const add = (id: string) => void change(id, (cart[id] ?? 0) + 1, true);
  const locked = loading || busy;
  let content: ReactNode;
  if (page === '' || page === 'catalog') {
    content = <>{page === '' && <Hero categories={categories} />}
      {categoryRequest.error && <p className="alert" role="alert">{categoryRequest.error}</p>}
      <Catalog categories={categories} params={params} add={add} busy={locked} />
    </>;
  } else if (page === 'product' && detail) {
    content = <ProductPage key={detail} id={detail} add={add} busy={locked} />;
  } else if (page === 'cart') {
    content = <CartPage cart={cart} user={user} busy={locked} change={change} checkout={checkout} />;
  } else if (page === 'login' || page === 'register') {
    content = <>{params.has('registered') && <p className="success auth-message" role="status">Аккаунт создан. Теперь можно войти.</p>}
      <AuthPage key={page} register={page === 'register'} onLogin={onLogin} />
    </>;
  } else if (page === 'account' || page === 'admin') {
    if (loading) content = <p role="status">Загрузка…</p>;
    else if (!user) content = <div className="page"><h1>Войдите в аккаунт</h1><a className="button" href="#/login">Войти</a></div>;
    else if (page === 'account') content = <AccountPage user={user} onUpdate={setUser} tab={detail || 'profile'} />;
    else if (user.role === 'admin') content = <AdminPage user={user} categories={categories} tab={detail || 'products'} />;
    else content = <p className="alert" role="alert">Доступ только для администратора.</p>;
  } else content = <section className="page"><h1>Страница не найдена</h1><a href="#/catalog">Вернуться в каталог</a></section>;

  return <>
    <header className="site-header" onKeyDown={event => {
      if (event.key === 'Escape' && menuOpen) {
        setMenuOpen(false);
        menuButton.current?.focus();
      }
    }}><div className="shell header-layout">
      <a className="wordmark" href="#/" aria-label="Бархат, главная">бархат<span>.</span></a>
      <nav id="site-nav" aria-label="Основное меню" data-open={menuOpen}
        onClick={event => { if ((event.target as Element).closest('a')) setMenuOpen(false); }}>
        <a href="#/catalog" aria-current={page === 'catalog' ? 'page' : undefined}>Каталог</a>
        {user?.role === 'admin' && <a href="#/admin">Админка</a>}
        {user ? <><a href="#/account">Кабинет</a>
          <button className="text-button header-logout" disabled={locked} onClick={logout}>Выйти</button>
        </> : <a href="#/login">Войти</a>}
      </nav>
      <div className="header-controls">
        <a className="cart-link" href="#/cart">Корзина <span>{count}</span></a>
        <button className="button outline mobile-menu" type="button" ref={menuButton}
          aria-expanded={menuOpen} aria-controls="site-nav" onClick={() => setMenuOpen(open => !open)}>Меню</button>
      </div>
    </div></header>
    <main className="shell main">{content}</main>
    <footer className="site-footer"><div className="shell footer-layout">
      <div><a className="wordmark" href="#/">бархат<span>.</span></a><p>Учебный каталог напитков · 18+</p></div>
      <div><a href="/privacy.html" target="_blank" rel="noreferrer">Политика конфиденциальности</a>
        <a href="/privacy.html" download="privacy.html">Скачать политику</a></div>
    </div></footer>
    {notice && <div className={`toast ${notice.error ? 'toast-error' : ''}`} role={notice.error ? 'alert' : 'status'}>{notice.text}</div>}
  </>;
}

createRoot(document.getElementById('root')!).render(<App />);
