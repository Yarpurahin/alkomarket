import { Router } from 'express';
import bcrypt from 'bcryptjs';
import {
  feedbackSchema, loginSchema, passwordSchema, profileSchema, registrationSchema,
} from '../shared/validation';
import { HttpError, logAction, requireUser } from './http';
import { Feedback, Product, User, UserAction } from './models';

export const account = Router();

account.get('/session', async (req, res) => {
  const user = req.session.userId ? await User.findById(req.session.userId).lean() : null;
  res.json(user);
});

// Регистрация и вход
account.post('/register', async (req, res) => {
  const { name, email, password } = registrationSchema.parse(req.body);
  await User.create({ name, email, password_hash: await bcrypt.hash(password, 12), consentAt: new Date() });
  res.status(201).end();
});

account.post('/login', async (req, res) => {
  const { email, password } = loginSchema.parse(req.body);
  const user = await User.findOne({ email }).select('+password_hash');
  if (!user || !await bcrypt.compare(password, user.password_hash)) {
    throw new HttpError(401, 'Неверный email или пароль');
  }
  const { recent, searches, cart } = req.session;
  await new Promise<void>((resolve, reject) => req.session.regenerate(error => error ? reject(error) : resolve()));
  Object.assign(req.session, { userId: String(user.id), recent, searches, cart });
  user.last_login = new Date();
  await user.save();
  await logAction(user.id, 'Вход', '/login');
  res.json({ _id: user.id, name: user.name, email: user.email, role: user.role, last_login: user.last_login });
});

account.post('/logout', async (req, res) => {
  if (req.session.userId) await logAction(req.session.userId, 'Выход', '/account');
  await new Promise<void>((resolve, reject) => req.session.destroy(error => error ? reject(error) : resolve()));
  res.clearCookie('alkomarket.sid').status(204).end();
});

account.get('/profile', requireUser, (_req, res) => res.json(res.locals.user));

account.put('/profile', requireUser, async (req, res) => {
  const updated = await User.findByIdAndUpdate(res.locals.user._id, profileSchema.parse(req.body), { returnDocument: 'after' });
  await logAction(res.locals.user._id, 'Изменение профиля', '/account');
  res.json(updated);
});

account.put('/profile/password', requireUser, async (req, res) => {
  const { oldPassword, password } = passwordSchema.parse(req.body);
  const user = await User.findById(res.locals.user._id).select('+password_hash');
  if (!user || !await bcrypt.compare(oldPassword, user.password_hash)) {
    throw new HttpError(400, 'Старый пароль введён неверно');
  }
  user.password_hash = await bcrypt.hash(password, 12);
  await user.save();
  await logAction(user.id, 'Смена пароля', '/account');
  res.status(204).end();
});

account.route('/feedback')
  .get(requireUser, async (_req, res) => {
    res.json(await Feedback.find({ userId: res.locals.user._id }).sort({ createdAt: -1 }).lean());
  })
  .post(requireUser, async (req, res) => {
    const feedback = await Feedback.create({ ...feedbackSchema.parse(req.body), userId: res.locals.user._id });
    await logAction(res.locals.user._id, 'Отправка обращения', '/account');
    res.status(201).json(feedback);
  });

account.get('/actions', requireUser, async (_req, res) => {
  res.json(await UserAction.find({ userId: res.locals.user._id }).sort({ createdAt: -1 }).limit(25).lean());
});

account.get('/activity', requireUser, async (req, res) => {
  const ids = req.session.recent ?? [];
  const products = await Product.find({ _id: { $in: ids } }).select('name').lean();
  const byId = new Map(products.map(product => [String(product._id), product]));
  res.json({ recent: ids.flatMap(id => byId.get(id) ?? []), searches: req.session.searches ?? [] });
});
