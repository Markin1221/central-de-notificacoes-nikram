import { describe, it, expect } from 'vitest';
import { vapidSubject } from '../src/push/vapid.ts';

const base = { VAPID_SUBJECT: '', ADMIN_EMAILS: '', PUBLIC_URL: 'http://localhost:3000' };

describe('vapidSubject (Apple recusa localhost)', () => {
  it('usa o VAPID_SUBJECT quando é válido', () => {
    expect(vapidSubject({ ...base, VAPID_SUBJECT: 'mailto:eu@x.com' })).toBe('mailto:eu@x.com');
  });
  it('troca localhost pelo primeiro ADMIN_EMAILS', () => {
    expect(vapidSubject({ ...base, VAPID_SUBJECT: 'mailto:admin@localhost', ADMIN_EMAILS: 'a@x.com, b@x.com' })).toBe('mailto:a@x.com');
  });
  it('sem email, usa a PUBLIC_URL https', () => {
    expect(vapidSubject({ ...base, PUBLIC_URL: 'https://central.onrender.com' })).toBe('https://central.onrender.com');
  });
  it('nunca devolve localhost', () => {
    expect(vapidSubject(base)).not.toMatch(/localhost/);
  });
});
