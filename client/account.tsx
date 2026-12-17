import { useState } from 'react';
import type { Action, Feedback, Order, User } from '../shared/types';
import {
  feedbackSchema, loginSchema, passwordSchema, profileSchema, registrationSchema,
} from '../shared/validation';
import { api, date, money, useData } from './api';
import { Field, Form, Loading, statusLabels } from './forms';

export function AuthPage({ register, onLogin }: { register: boolean; onLogin: (user: User) => Promise<void> }) {
  return <section className="page narrow">
    <h1>{register ? 'Регистрация' : 'Вход'}</h1>
    <div className="panel">
      <Form label={register ? 'Создать аккаунт' : 'Войти'} submit={async form => {
        const data = Object.fromEntries(form);
        if (register) {
          await api('/register', 'POST', registrationSchema.parse({ ...data, consent: form.has('consent') }));
          window.location.hash = '#/login?registered=1';
        } else {
          const user = await api<User>('/login', 'POST', loginSchema.parse(data));
          await onLogin(user);
        }
      }}>
        {register && <Field label="Имя"><input name="name" autoComplete="name" minLength={2} maxLength={80} required /></Field>}
        <Field label="Email"><input name="email" type="email" autoComplete="email" maxLength={254} required /></Field>
        <Field label="Пароль"><input name="password" type="password" autoComplete={register ? 'new-password' : 'current-password'}
          minLength={8} maxLength={72} required /></Field>
        {register && <>
          <Field label="Подтверждение пароля"><input name="confirmPassword" type="password" autoComplete="new-password" minLength={8} required /></Field>
          <Field className="checkbox" label={
            <span>Я ознакомился с <a href="/privacy.html" target="_blank" rel="noreferrer">политикой конфиденциальности</a></span>
          }>
            <input name="consent" type="checkbox" required />
          </Field>
        </>}
      </Form>
      <p><a className="text-link" href={register ? '#/login' : '#/register'}>{register ? 'Уже есть аккаунт' : 'Создать аккаунт'}</a></p>
    </div>
  </section>;
}

function Profile({ user, onUpdate }: { user: User; onUpdate: (value: User) => void }) {
  return <div className="two-columns">
    <section className="panel"><h2>Профиль</h2>
      {user.last_login && <p className="muted">Последний вход {date(user.last_login)}</p>}
      <Form label="Сохранить профиль" done="Профиль обновлён" submit={async data => {
        onUpdate(await api<User>('/profile', 'PUT', profileSchema.parse(Object.fromEntries(data))));
      }}>
        <Field label="Имя"><input name="name" defaultValue={user.name} minLength={2} maxLength={80} autoComplete="name" required /></Field>
        <Field label="Email"><input name="email" type="email" defaultValue={user.email} maxLength={254} autoComplete="email" required /></Field>
      </Form>
    </section>
    <section className="panel"><h2>Смена пароля</h2>
      <Form label="Обновить пароль" done="Пароль изменён" submit={async data => {
        await api('/profile/password', 'PUT', passwordSchema.parse(Object.fromEntries(data)));
      }}>
        <Field label="Старый пароль"><input name="oldPassword" type="password" autoComplete="current-password" minLength={8} required /></Field>
        <Field label="Новый пароль"><input name="password" type="password" autoComplete="new-password" minLength={8} required /></Field>
      </Form>
    </section>
  </div>;
}

function FeedbackPanel() {
  const [revision, setRevision] = useState(0);
  const result = useData<Feedback[]>('/feedback', revision);
  return <div className="two-columns">
    <section className="panel"><h2>Новое обращение</h2>
      <Form key={revision} label="Отправить" submit={async fields => {
        const { subject, message, rating } = Object.fromEntries(fields);
        await api('/feedback', 'POST', feedbackSchema.parse({ subject, message, rating: rating ? Number(rating) : undefined }));
        setRevision(value => value + 1);
      }}>
        <Field label="Тема"><input name="subject" maxLength={100} required /></Field>
        <Field label="Сообщение"><textarea name="message" rows={4} minLength={10} maxLength={1000} required /></Field>
        <Field label="Оценка"><select name="rating"><option value="">Без оценки</option>
          {[1, 2, 3, 4, 5].map(value => <option key={value}>{value}</option>)}</select></Field>
      </Form>
    </section>
    <section className="panel"><h2>Мои обращения</h2>
      {revision > 0 && <p className="success" role="status">Обращение отправлено</p>}
      <Loading busy={!result.data} error={result.error} />
      {result.data?.length === 0 && <p>Обращений пока нет.</p>}
      {result.data?.map(item => <article className="record" key={item._id}>
        <h3>{item.subject}</h3><p>{item.message}</p>
        <small>{statusLabels[item.status]} · {date(item.createdAt)}{item.rating && ` · Оценка ${item.rating}/5`}</small>
      </article>)}
    </section>
  </div>;
}

function OrdersPanel() {
  const { data, error } = useData<Order[]>('/orders');
  return <section className="panel"><h2>История заказов</h2>
    <Loading busy={!data} error={error} />
    {data?.length === 0 && <p>Заказов пока нет.</p>}
    {data?.map(order => <article className="record" key={order._id}>
      <h3>Заказ № {order._id.slice(-6)}</h3><small>{date(order.createdAt)}</small>
      <ul>{order.items.map(item => <li key={item.productId}>{item.name} × {item.quantity}</li>)}</ul>
      <strong>{money(order.total)}</strong>
    </article>)}
  </section>;
}

type Recent = { recent: { _id: string; name: string }[]; searches: string[] };

function ActivityPanel() {
  const history = useData<Action[]>('/actions');
  const recent = useData<Recent>('/activity');
  return <div className="two-columns">
    <section className="panel"><h2>Журнал действий</h2>
      <Loading busy={!history.data} error={history.error} />
      {history.data?.length === 0 && <p>Журнал пока пуст.</p>}
      {history.data?.map(entry => <div className="record" key={entry._id}>
        <strong>{entry.action}</strong><small>{date(entry.createdAt)}</small>
      </div>)}
    </section>
    <section className="panel"><h2>Недавнее</h2>
      <Loading busy={!recent.data} error={recent.error} />
      {recent.data && <>
        <h3>Просмотренные товары</h3>
        {recent.data.recent.length ? <ul>{recent.data.recent.map(item =>
          <li key={item._id}><a href={`#/product/${item._id}`}>{item.name}</a></li>)}</ul> : <p>Просмотров пока нет.</p>}
        <h3>Поисковые запросы</h3>
        {recent.data.searches.length ? <ul>{recent.data.searches.map(term =>
          <li key={term}><a href={`#/catalog?q=${encodeURIComponent(term)}`}>{term}</a></li>)}</ul> : <p>Запросов пока нет.</p>}
      </>}
    </section>
  </div>;
}

const tabs = { profile: 'Профиль', orders: 'Заказы', feedback: 'Обращения', activity: 'Действия' } as const;

export function AccountPage({ user, onUpdate, tab }: { user: User; onUpdate: (value: User) => void; tab: string }) {
  return <section className="page">
    <h1>Личный кабинет</h1>
    <nav className="chips page-tabs" aria-label="Личный кабинет">
      {Object.entries(tabs).map(([key, title]) => <a className={tab === key ? 'selected' : ''} key={key}
        href={`#/account/${key}`}>{title}</a>)}
    </nav>
    {tab === 'orders' ? <OrdersPanel /> : tab === 'feedback' ? <FeedbackPanel /> : tab === 'activity'
      ? <ActivityPanel /> : <Profile user={user} onUpdate={onUpdate} />}
  </section>;
}
