import nodemailer from 'nodemailer';

export interface Mailer { send(to: string, subject: string, text: string): Promise<void> }

export function createSmtpMailer(url: string, from: string): Mailer {
  const t = nodemailer.createTransport(url);
  return { send: async (to, subject, text) => { await t.sendMail({ from, to, subject, text }); } };
}
