import { useEffect, useState } from 'react';
import type { Category, Product, ProductDetail } from '../shared/types';
import { searchSchema } from '../shared/validation';
import { money, useData } from './api';

const slides = [
  { title: 'Характер\nв каждой бутылке', text: 'Вино, игристое и крепкие напитки в одной коллекции.', image: '/images/hero.webp', alias: '', label: 'Весь каталог' },
  { title: 'Коллекция\nигристых', text: 'Белый брют и розовое игристое.', image: '/images/product-5.webp', alias: 'sparkling', label: 'Игристое' },
  { title: 'Выдержка\nи характер', text: 'Виски, коньяк, джин и водка.', image: '/images/product-7.webp', alias: 'spirits', label: 'Крепкие напитки' },
];

export function Hero({ categories }: { categories: Category[] }) {
  const [current, setCurrent] = useState(0);
  const [paused, setPaused] = useState(() => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    if (paused || hovered || focused) return;
    const timer = window.setTimeout(() => setCurrent(index => (index + 1) % slides.length), 5000);
    return () => window.clearTimeout(timer);
  }, [current, paused, hovered, focused]);

  return <section className="hero" aria-roledescription="слайдер" aria-label="Подборки каталога"
    onMouseEnter={() => setHovered(true)} onMouseLeave={() => setHovered(false)}
    onFocus={event => setFocused(event.target.matches(':focus-visible'))} onBlur={event => {
      if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false);
    }}>
    {slides.map((slide, index) => {
      const active = index === current;
      const category = categories.find(item => item.alias === slide.alias);
      return <div className={`hero-slide hero-${index}${active ? ' active' : ''}`} key={slide.label}
        aria-hidden={!active} inert={!active}>
        <img className="hero-image" src={slide.image} alt="" fetchPriority={index === 0 ? 'high' : 'auto'} />
        <div className="hero-copy">
          <p className="kicker hero-kicker">Коллекция «Бархат»</p>
          <h1>{slide.title}</h1>
          <p>{slide.text}</p>
          <a className="button light" href={`#/catalog${category ? `?category=${category._id}` : ''}`}>{slide.label}</a>
        </div>
      </div>;
    })}
    <div className="slide-controls">
      {slides.map((item, index) => <button key={item.label} type="button"
        className="slide-dot"
        aria-label={item.label} aria-pressed={current === index} onClick={() => setCurrent(index)} />)}
      <button className="slide-toggle" type="button" onClick={() => {
        setPaused(value => !value);
        setFocused(false);
      }}>
        {paused ? 'Включить прокрутку' : 'Приостановить'}
      </button>
    </div>
  </section>;
}

export function ProductPhoto({ product, lazy = true }: { product: Product; lazy?: boolean }) {
  const [broken, setBroken] = useState(false);
  return <div className="product-photo">
    {product.image && !broken
      ? <img src={product.image} alt={product.name} loading={lazy ? 'lazy' : 'eager'} onError={() => setBroken(true)} />
      : <span>Фото недоступно</span>}
  </div>;
}

type CatalogProps = { categories: Category[]; params: URLSearchParams; add: (id: string) => void; busy: boolean };

export function Catalog({ categories, params, add, busy }: CatalogProps) {
  const query = params.get('q') ?? '';
  const category = params.get('category') ?? '';
  const sort = params.get('sort') ?? 'name';
  const [error, setError] = useState('');
  const result = useData<Product[]>(`${query ? '/search' : '/products'}?${params}`);
  const catalogLink = (changes: Record<string, string>) => {
    const next = new URLSearchParams(params);
    Object.entries(changes).forEach(([key, value]) => value ? next.set(key, value) : next.delete(key));
    return `#/catalog${next.size ? '?' + next : ''}`;
  };

  return <section className="catalog" aria-labelledby="catalog-title">
    <div className="section-heading">
      <div><h2 id="catalog-title">Каталог напитков</h2><p>{result.data && <>Позиций: {result.data.length}</>}</p></div>
      <form className="search" key={query} noValidate onChange={() => setError('')} onSubmit={event => {
        event.preventDefault();
        const value = new FormData(event.currentTarget).get('q');
        const parsed = searchSchema.safeParse(value);
        if (parsed.success) {
          setError('');
          window.location.hash = catalogLink({ q: parsed.data });
        } else setError(parsed.error.issues[0].message);
      }}>
        <input name="q" aria-label="Поиск по каталогу" placeholder="Название или описание" defaultValue={query}
          aria-invalid={error ? true : undefined} aria-describedby={error ? 'search-error' : undefined} />
        <button className="button" type="submit">Найти</button>
        {error && <p id="search-error" className="field-error" role="alert">{error}</p>}
      </form>
    </div>
    <div className="catalog-filters">
      <nav className="chips" aria-label="Категории">
        <a className={!category ? 'selected' : ''} href={catalogLink({ category: '' })}>Все напитки</a>
        {categories.map(item => <a className={category === item._id ? 'selected' : ''} key={item._id}
          href={catalogLink({ category: item._id })}>{item.name}</a>)}
      </nav>
      <select aria-label="Сортировка" value={sort} onChange={event => { window.location.hash = catalogLink({ sort: event.target.value }); }}>
        <option value="name">По названию</option><option value="cheap">Сначала дешевле</option><option value="expensive">Сначала дороже</option>
      </select>
    </div>
    {result.error && <p className="alert" role="alert">{result.error}</p>}
    {!result.data && !result.error && <p role="status">Загрузка каталога…</p>}
    {result.data?.length === 0 && <p className="empty">По этому запросу ничего не найдено.</p>}
    <div className="product-grid">
      {result.data?.map(product => <article className="product-card" key={product._id}>
        <a href={`#/product/${product._id}`} aria-label={`Открыть ${product.name}`}>
          <ProductPhoto product={product} />
        </a>
        <div className="product-content">
          <p className="product-type">{product.shortDescription}</p>
          <h3><a href={`#/product/${product._id}`}>{product.name}</a></h3>
          <div className="product-bottom"><strong>{money(product.price)}</strong>
            <button className="button compact" type="button" disabled={busy || !product.available}
              aria-label={product.available ? `В корзину: ${product.name}` : undefined}
              onClick={() => add(product._id)}>{product.available ? 'В корзину' : 'Нет в наличии'}</button>
          </div>
        </div>
      </article>)}
    </div>
  </section>;
}

export function ProductPage({ id, add, busy }: { id: string; add: (id: string) => void; busy: boolean }) {
  const { data, error } = useData<ProductDetail>(`/products/${id}`);
  const [selected, setSelected] = useState('');
  if (error) return <p className="alert" role="alert">{error}</p>;
  if (!data) return <p role="status">Загрузка товара…</p>;
  const photos = [...new Set([data.image, ...data.images.map(item => item.image)].filter((item): item is string => Boolean(item)))];
  return <section className="page">
    <a className="text-link back-link" href="#/catalog">К каталогу</a>
    <div className="product-detail">
      <div>
        <ProductPhoto key={selected || data._id} product={{ ...data, image: selected || data.image || photos[0] }} lazy={false} />
        {photos.length > 1 && <div className="chips detail-photos">{photos.map((photo, index) =>
          <button className="button outline" key={photo} onClick={() => setSelected(photo)}>Фото {index + 1}</button>)}</div>}
      </div>
      <div>
        <p className="kicker">{data.shortDescription}</p><h1>{data.name}</h1>
        <p>{data.description}</p>
        {data.properties.length > 0 && <dl className="properties">{data.properties.map(item =>
          <div key={item.propertyName}><dt>{item.propertyName}</dt><dd>{item.propertyValue}</dd></div>)}</dl>}
        <p className="detail-price">{money(data.price)}</p>
        <button className="button" disabled={busy || !data.available} onClick={() => add(data._id)}>
          {data.available ? 'В корзину' : 'Нет в наличии'}
        </button>
      </div>
    </div>
  </section>;
}
