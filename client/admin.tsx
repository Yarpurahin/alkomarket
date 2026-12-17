import { useState } from 'react';
import type { Category, Feedback, Product, User } from '../shared/types';
import { productSchema, roles, statuses } from '../shared/validation';
import { api, date, message, money, useData } from './api';
import { Field, Form, Loading, statusLabels } from './forms';

function ManageProducts({ categories }: { categories: Category[] }) {
  const [sort, setSort] = useState('name');
  const [revision, setRevision] = useState(0);
  const [editing, setEditing] = useState<Product | null>();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const result = useData<Product[]>(`/products?sort=${sort}`, revision);
  return <div className="two-columns admin-columns">
    <section className="panel">
      <div className="panel-heading"><h2>Товары</h2><button className="button" onClick={() => setEditing(null)}>Добавить товар</button></div>
      <label className="inline-field">Сортировка <select value={sort} onChange={event => setSort(event.target.value)}>
        <option value="name">По названию</option><option value="cheap">По возрастанию цены</option><option value="expensive">По убыванию цены</option>
      </select></label>
      <Loading busy={!result.data} error={result.error} />
      {error && <p className="alert" role="alert">{error}</p>}
      {result.data?.map(product => <article className="record admin-product" key={product._id}>
        <div><strong>{product.name}</strong><small>{money(product.price)} · {product.available ? 'В наличии' : 'Нет в наличии'}</small></div>
        <div className="actions">
          <button className="text-button" onClick={() => setEditing(product)}>Изменить</button>
          <button className="text-button danger" disabled={busy} onClick={async () => {
            if (!window.confirm(`Удалить товар «${product.name}»?`)) return;
            setError('');
            setBusy(true);
            try {
              await api(`/admin/products/${product._id}`, 'DELETE');
              if (editing?._id === product._id) setEditing(undefined);
              setRevision(value => value + 1);
            } catch (failure) {
              setError(message(failure));
            } finally {
              setBusy(false);
            }
          }}>Удалить</button>
        </div>
      </article>)}
      {result.data?.length === 0 && <p>Товаров пока нет.</p>}
    </section>
    {editing !== undefined && <section className="panel" key={editing?._id ?? 'new'}>
      <div className="panel-heading"><h2>{editing ? 'Изменить товар' : 'Новый товар'}</h2>
        <button className="text-button" onClick={() => setEditing(undefined)}>Закрыть</button></div>
      <Form label="Сохранить товар" submit={async form => {
        const data = productSchema.parse({ ...Object.fromEntries(form), price: Number(form.get('price') || NaN), available: form.has('available') });
        await api(editing ? `/admin/products/${editing._id}` : '/admin/products', editing ? 'PUT' : 'POST', data);
        setEditing(undefined);
        setRevision(value => value + 1);
      }}>
        <Field label="Название"><input name="name" defaultValue={editing?.name} minLength={2} maxLength={100} required /></Field>
        <Field label="Категория"><select name="categoryId" defaultValue={editing?.categoryId ?? ''} required>
          <option value="" disabled>Выберите категорию</option>
          {categories.map(item => <option value={item._id} key={item._id}>{item.name}</option>)}
        </select></Field>
        <Field label="Краткое описание"><input name="shortDescription" defaultValue={editing?.shortDescription} minLength={3} maxLength={160} required /></Field>
        <Field label="Описание"><textarea name="description" defaultValue={editing?.description} minLength={3} maxLength={1200} rows={4} required /></Field>
        <Field label="Цена, ₽"><input name="price" type="number" defaultValue={editing?.price} min={1} max={1000000} required /></Field>
        <label className="checkbox"><input name="available" type="checkbox" defaultChecked={editing?.available ?? true} />В наличии</label>
      </Form>
    </section>}
  </div>;
}

function ManageUsers({ self }: { self: User }) {
  const [revision, setRevision] = useState(0);
  const { data, error } = useData<User[]>('/admin/users', revision);
  return <section className="panel"><h2>Пользователи</h2>
    <Loading busy={!data} error={error} />
    {data?.map(user => <article key={user._id} className="record admin-product">
      <div><strong>{user.name}</strong><small>{user.email}</small></div>
      {self._id === user._id ? <span>Ваш аккаунт · Администратор</span> :
        <Form className="inline-form" label="Сохранить роль" done="Роль обновлена" submit={async form => {
          await api(`/admin/users/${user._id}`, 'PATCH', { role: form.get('role') });
          setRevision(value => value + 1);
        }}>
          <select name="role" defaultValue={user.role} aria-label={`Роль пользователя ${user.name}`}>
            {roles.map(role => <option value={role} key={role}>{role === 'admin' ? 'Администратор' : 'Пользователь'}</option>)}
          </select>
        </Form>}
    </article>)}
  </section>;
}

function ModerateFeedback() {
  const [revision, setRevision] = useState(0);
  const { data, error } = useData<Feedback[]>('/admin/feedback', revision);
  return <section className="panel"><h2>Модерация обращений</h2>
    <Loading busy={!data} error={error} />
    {data?.length === 0 && <p>Обращений пока нет.</p>}
    {data?.map(item => <article key={item._id} className="record admin-product">
      <div><h3>{item.subject}</h3><p>{item.message}</p>
        <small>{date(item.createdAt)}{item.rating && ` · Оценка ${item.rating}/5`}</small></div>
      <Form className="inline-form" label="Сохранить статус" done="Статус обновлён" submit={async form => {
        await api(`/admin/feedback/${item._id}`, 'PATCH', { status: form.get('status') });
        setRevision(value => value + 1);
      }}>
        <select name="status" defaultValue={item.status} aria-label={`Статус обращения ${item.subject}`}>
          {statuses.map(status => <option key={status} value={status}>{statusLabels[status]}</option>)}
        </select>
      </Form>
    </article>)}
  </section>;
}

const tabs = { products: 'Товары', users: 'Пользователи', feedback: 'Обращения' };

export function AdminPage({ tab, user, categories }: { tab: string; user: User; categories: Category[] }) {
  return <section className="page"><h1>Администрирование</h1>
    <nav className="chips page-tabs" aria-label="Администрирование">
      {Object.entries(tabs).map(([key, label]) => <a key={key} className={tab === key ? 'selected' : ''}
        href={`#/admin/${key}`}>{label}</a>)}
    </nav>
    {tab === 'users' ? <ManageUsers self={user} /> :
      tab === 'feedback' ? <ModerateFeedback /> : <ManageProducts categories={categories} />}
  </section>;
}
