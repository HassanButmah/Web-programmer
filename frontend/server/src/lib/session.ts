import { createHmac } from 'node:crypto';

export function sessionKey() {
  if (process.env.JWT_SECRET) return process.env.JWT_SECRET;
  const password = new URL(process.env.DATABASE_URL!).password;
  if (!password) throw new Error('Set JWT_SECRET for passwordless databases');
  return createHmac('sha256',password).update('baladverse:session:v1').digest();
}
