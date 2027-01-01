import { and, eq, sql } from 'drizzle-orm';
import { randomBytes } from 'node:crypto';
import type { Photo } from '@central/shared';
import type { Config } from '../config.ts';
import type { Db } from '../db/client.ts';
import { images } from '../db/schema.ts';
import { ApiError } from '../http.ts';

type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];
export interface Picture { data: Buffer; mime: string; width: number; height: number }

const URL_PREFIX = '/api/v1/images/';

/** Reads type and size from the file's own header; the sender's file name and content type are never trusted. */
export function sniff(b: Buffer): Omit<Picture, 'data'> | null {
  try {
    if (b.readUInt32BE(0) === 0x89504e47) return { mime: 'image/png', width: b.readUInt32BE(16), height: b.readUInt32BE(20) };
    if (/^GIF8[79]a$/.test(b.toString('latin1', 0, 6))) return { mime: 'image/gif', width: b.readUInt16LE(6), height: b.readUInt16LE(8) };
    if (b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP') {
      const mime = 'image/webp';
      const kind = b.toString('latin1', 12, 16);
      if (kind === 'VP8X') return { mime, width: b.readUIntLE(24, 3) + 1, height: b.readUIntLE(27, 3) + 1 };
      if (kind === 'VP8L') { const n = b.readUInt32LE(21); return { mime, width: (n & 0x3fff) + 1, height: ((n >>> 14) & 0x3fff) + 1 }; }
      if (kind === 'VP8 ') return { mime, width: b.readUInt16LE(26) & 0x3fff, height: b.readUInt16LE(28) & 0x3fff };
      return null;
    }
    if (b.readUInt16BE(0) !== 0xffd8) return null;
    for (let i = 2; ;) {
      if (b.readUInt8(i) !== 0xff) return null;
      const marker = b.readUInt8(i + 1);
      if (marker === 0xff) { i++; continue; }
      // SOF0..SOF15 carry the size; C4, C8 and CC are other tables.
      if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) return { mime: 'image/jpeg', width: b.readUInt16BE(i + 7), height: b.readUInt16BE(i + 5) };
      i += 2 + b.readUInt16BE(i + 2);
    }
  } catch { return null; } // ran past the end: not a whole image
}

/** Accepts an uploaded file or base64 (with or without the data: prefix). */
export async function readPicture(input: unknown, config: Pick<Config, 'MAX_PHOTO_BYTES'>, prefix = ''): Promise<Picture> {
  const max = config.MAX_PHOTO_BYTES;
  const fail = (m: string) => new ApiError(400, prefix + m);
  const tooBig = () => fail(`photo is too big (max ${max} bytes)`);
  let data: Buffer;
  if (input instanceof File) {
    if (max > 0 && input.size > max) throw tooBig();
    data = Buffer.from(await input.arrayBuffer());
  } else if (typeof input === 'string' && input) {
    if (/^https?:/i.test(input)) throw fail('photo must be a file or base64, not a URL');
    if (max > 0 && input.length > max * 1.4 + 100) throw tooBig();
    data = Buffer.from(input.replace(/^data:[^,]*,/, ''), 'base64');
  } else throw fail('photo is required');
  if (max > 0 && data.length > max) throw tooBig();
  const info = sniff(data);
  if (!info || !info.width || !info.height) throw fail('photo must be a JPEG, PNG, WebP or GIF image');
  return { data, ...info };
}

export const newPhoto = (p: Picture): Photo => ({ id: randomBytes(16).toString('hex'), mime: p.mime, size: p.data.length, width: p.width, height: p.height });

/** Stores a message's photo and drops the owner's oldest ones above the limit, so photos can never fill the database. */
export async function saveMessagePhoto(tx: Tx, ownerId: number, messageId: number, photo: Photo, data: Buffer, maxTotal: number) {
  await tx.insert(images).values({ id: photo.id, ownerId, messageId, mime: photo.mime, size: photo.size, data });
  if (maxTotal > 0) await tx.execute(sql`
    delete from images where id in (
      select id from (select id, message_id, sum(size) over (order by message_id desc) as total from images where owner_id = ${ownerId} and message_id is not null) t
      where total > ${maxTotal} and message_id <> ${messageId})`);
}

/** Saves the new profile picture (or none), deletes the old one and returns the value for the `avatar` column. */
export async function replaceAvatar(tx: Tx, ownerId: number, old: string | null, pic: Picture | null): Promise<string | null> {
  if (old?.startsWith(URL_PREFIX)) await tx.delete(images).where(and(eq(images.id, old.slice(URL_PREFIX.length)), eq(images.ownerId, ownerId)));
  if (!pic) return null;
  const p = newPhoto(pic);
  await tx.insert(images).values({ id: p.id, ownerId, mime: p.mime, size: p.size, data: pic.data });
  return URL_PREFIX + p.id;
}

export async function imageResponse(db: Db, id: string, ownerId: number) {
  const [img] = await db.select().from(images).where(and(eq(images.id, id), eq(images.ownerId, ownerId)));
  if (!img) throw new ApiError(404, 'Photo not found');
  return new Response(new Uint8Array(img.data), { headers: { 'content-type': img.mime, 'content-length': String(img.size), 'cache-control': 'private, max-age=31536000, immutable', 'x-content-type-options': 'nosniff' } });
}
