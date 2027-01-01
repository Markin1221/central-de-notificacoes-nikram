import { Hono } from 'hono';
import { requireUser, type AuthEnv } from '../auth/middleware.ts';
import { imageResponse } from './images.ts';

export const imageRoutes = new Hono<AuthEnv>();
imageRoutes.get('/images/:id', requireUser, (c) => imageResponse(c.get('deps').db, c.req.param('id'), c.get('user').id));
