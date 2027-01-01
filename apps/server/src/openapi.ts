import { OpenAPIRegistry, OpenApiGeneratorV3, extendZodWithOpenApi } from '@asteasolutions/zod-to-openapi';
import { z } from 'zod';
import { makeSendMessageSchema, makeSendPhotoSchema } from '@central/shared';

extendZodWithOpenApi(z);

let cached: unknown;

/** OpenAPI document for alternative fronts and bot authors (Client API + main Bot API methods). */
export function openApiDocument(maxText: number) {
  if (cached) return cached;
  const r = new OpenAPIRegistry();
  const json = (schema: z.ZodTypeAny) => ({ content: { 'application/json': { schema } } });
  const any = z.object({}).passthrough();
  const ok = { 200: { description: 'OK', ...json(any) } };
  const id = z.object({ id: z.string() });
  const auth: Record<string, string[]>[] = [{ cookie: [] }, { bearer: [] }];
  r.registerComponent('securitySchemes', 'cookie', { type: 'apiKey', in: 'cookie', name: 'central_session' });
  r.registerComponent('securitySchemes', 'bearer', { type: 'http', scheme: 'bearer' });

  r.registerPath({ method: 'post', path: '/api/v1/auth/register', request: { body: json(z.object({ email: z.string(), password: z.string(), name: z.string(), invite: z.string().optional() })) }, responses: { 201: { description: 'Created' } } });
  r.registerPath({ method: 'post', path: '/api/v1/auth/login', request: { body: json(z.object({ email: z.string(), password: z.string() })) }, responses: ok });
  r.registerPath({ method: 'post', path: '/api/v1/auth/token', request: { body: json(z.object({ email: z.string(), password: z.string() })) }, responses: ok });
  r.registerPath({ method: 'get', path: '/api/v1/me', security: auth, responses: ok });
  r.registerPath({ method: 'get', path: '/api/v1/bots', security: auth, responses: ok });
  r.registerPath({ method: 'post', path: '/api/v1/bots', security: auth, request: { body: json(z.object({ name: z.string(), avatar: z.string().optional() })) }, responses: { 201: { description: 'Created (token only shown here)' } } });
  r.registerPath({ method: 'patch', path: '/api/v1/bots/{id}', security: auth, request: { params: id, body: json(z.object({ name: z.string().optional(), photo: z.string().nullable().optional(), muted: z.boolean().optional(), default_priority: z.enum(['low', 'normal', 'high']).optional() })) }, responses: ok });
  r.registerPath({ method: 'get', path: '/api/v1/conversations', security: auth, responses: ok });
  r.registerPath({ method: 'get', path: '/api/v1/bots/{id}/messages', security: auth, request: { params: id, query: z.object({ before: z.number().optional(), limit: z.number().optional() }) }, responses: ok });
  r.registerPath({ method: 'post', path: '/api/v1/bots/{id}/messages', security: auth, request: { params: id, body: json(z.object({ text: z.string().optional(), photo: z.string().optional(), reply_to_message_id: z.number().optional() })) }, responses: { 201: { description: 'Created' } } });
  r.registerPath({ method: 'post', path: '/api/v1/bots/{id}/callback', security: auth, request: { params: id, body: json(z.object({ message_id: z.number(), data: z.string() })) }, responses: ok });
  r.registerPath({ method: 'post', path: '/api/v1/bots/{id}/read', security: auth, request: { params: id, body: json(z.object({ up_to_message_id: z.number() })) }, responses: { 204: { description: 'Read' } } });
  r.registerPath({ method: 'get', path: '/api/v1/push/vapid', responses: ok });
  r.registerPath({ method: 'post', path: '/api/v1/push/subscriptions', security: auth, request: { body: json(any) }, responses: { 201: { description: 'Created' } } });
  r.registerPath({ method: 'post', path: '/bot{token}/sendMessage', request: { params: z.object({ token: z.string() }), body: json(makeSendMessageSchema(maxText)) }, responses: ok });
  r.registerPath({ method: 'post', path: '/bot{token}/sendPhoto', request: { params: z.object({ token: z.string() }), body: json(makeSendPhotoSchema(maxText).extend({ photo: z.string() })) }, responses: ok });
  r.registerPath({ method: 'get', path: '/bot{token}/getPhoto', request: { params: z.object({ token: z.string() }), query: z.object({ photo_id: z.string() }) }, responses: { 200: { description: 'The image file' } } });
  r.registerPath({ method: 'get', path: '/api/v1/images/{id}', security: auth, request: { params: id }, responses: { 200: { description: 'The image file' } } });
  r.registerPath({ method: 'patch', path: '/api/v1/me', security: auth, request: { body: json(z.object({ photo: z.string().nullable() })) }, responses: ok });
  r.registerPath({ method: 'post', path: '/bot{token}/getUpdates', request: { params: z.object({ token: z.string() }), body: json(z.object({ offset: z.number().optional(), limit: z.number().optional(), timeout: z.number().optional() })) }, responses: ok });

  cached = new OpenApiGeneratorV3(r.definitions).generateDocument({ openapi: '3.0.3', info: { title: 'Central de Notificações', version: '0.1.0' } });
  return cached;
}
