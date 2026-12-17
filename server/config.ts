import 'dotenv/config';
import mongoose from 'mongoose';

export const mongoUri = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/alkomarket';
export const port = Number(process.env.PORT || 3000);
export let supportsTransactions = false;

export async function connectDatabase() {
  try {
    await mongoose.connect(mongoUri, { serverSelectionTimeoutMS: 5000 });
    const topology = await mongoose.connection.db!.command({ hello: 1 });
    supportsTransactions = Boolean(topology.setName || topology.msg === 'isdbgrid');
  } catch (error) {
    await mongoose.disconnect();
    throw new Error('Нет подключения к MongoDB. Проверьте MONGODB_URI и запустите базу.', { cause: error });
  }
}
