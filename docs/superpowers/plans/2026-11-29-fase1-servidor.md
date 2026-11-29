# Fase 1 — Servidor da Central Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Servidor completo da Central (Bot API estilo Telegram + Client API + entregas + push + limites) rodando em Docker, usável via `curl` antes de existir qualquer front.

**Architecture:** Monorepo pnpm. `apps/server` é um app Hono em Node com Drizzle sobre Postgres; tipos e schemas zod ficam em `packages/shared` para o PWA (Fase 2) e o SDK reutilizarem. Worker de entregas roda no mesmo processo usando fila no Postgres (`FOR UPDATE SKIP LOCKED`). Push passa por uma interface `PushProvider` (Web Push agora, FCM na Fase 4).

**Tech Stack:** Node 22, TypeScript 5 (strict, ESM), pnpm workspaces, Hono + `@hono/node-server` + `@hono/node-ws`, Drizzle ORM + `postgres` (postgres.js) + drizzle-kit, zod, `@node-rs/argon2`, `web-push`, Vitest + `@testcontainers/postgresql`, Docker Compose.

**Spec:** `docs/superpowers/specs/2026-11-29-central-de-notificacoes-design.md`

**Planos seguintes (fora deste):** Fase 2 PWA estilo A + Web Push no cliente; Fase 3 editor de layout, `user_layouts`, presets B e C; Fase 4 Capacitor/Android + provedor FCM; SDK `packages/sdk` na Fase 2.

## Global Constraints

- Só Postgres. Nada de SQLite, nada de Redis na v1.
- **Não fazer commits.** O dono do repositório commita; ao fim de cada task, parar e listar os arquivos alterados.
- Bot API: envelope `{ok:true,result}` / `{ok:false,error_code,description}`; nomes de campos do Telegram (`chat_id`, `message_id`, `reply_markup`, `update_id`, `callback_query`); aceita GET (query), JSON e `application/x-www-form-urlencoded` (campos objeto vêm como string JSON).
- Rota bot: `/bot<token>/<método>`; token `<bot_id>:<segredo>`, só o hash (sha256) é guardado.
- `chat_id` opcional (padrão = dono do bot); `text` sempre obrigatório (fallback de tipos desconhecidos).
- Tipos nativos `notification` | `conversation` (padrão `conversation`); `payload` JSON livre, só tamanho validado.
- `priority`: `low | normal | high` (padrão `normal`); `low` ≡ silencioso.
- `parse_mode`: `Markdown` (subset) e `HTML` básico aceitos e guardados; renderização é do front.
- Webhook: header `X-Central-Secret`; até 8 tentativas, backoff exponencial até ~1h; depois o update continua disponível via `getUpdates`.
- 429 com `parameters.retry_after` (segundos), como o Telegram.
- Limites: valor `0` = ilimitado (padrão self-host).
- Auth: email + senha argon2; cookie httpOnly **e** Bearer (`POST /api/v1/auth/token`); primeiro usuário vira admin; `REGISTRATION=open|invite|closed`.
- `MONETIZATION=off` por padrão; `users.plan` `free|premium`.
- Toda config por env (`.env.example`).

## Review Focus

1. Token de bot de outro usuário, token malformado ou segredo errado → 401 `Unauthorized` sem revelar se o bot existe; Client API nunca devolve bots/mensagens de outro usuário (teste na Task 4 e Task 6).
2. `getUpdates` com `offset` confirma (remove) updates anteriores; duas chamadas long-poll simultâneas não recebem o mesmo update duas vezes (teste na Task 7).
3. Webhook fora do ar → retries com backoff, depois o update aparece em `getUpdates` e `getWebhookInfo` mostra `pending_update_count` e `last_error_message` (teste na Task 7).
4. Texto vazio, ausente ou maior que `MAX_TEXT_LENGTH` (padrão 4096), e `reply_markup` inválido → 400 com `description` claro; emoji/acentos preservados byte a byte (teste na Task 5).
5. Rajada acima do rate limit → 429 com `retry_after`, e a mensagem não é gravada nem dispara push (teste na Task 10).

---

## Estrutura de arquivos

```
package.json, pnpm-workspace.yaml, tsconfig.base.json, .env.example, docker-compose.yml
packages/shared/src/{index.ts, bot-api.ts, client-api.ts, errors.ts}
apps/server/
  src/index.ts                 boot (http + ws + worker)
  src/app.ts                   createApp(deps) — monta rotas
  src/config.ts                loadConfig(env)
  src/db/{client.ts, schema.ts}   drizzle
  src/auth/{password.ts, sessions.ts, middleware.ts, routes.ts}
  src/bots/{tokens.ts, routes.ts}               Client API de bots
  src/botapi/{parse.ts, envelope.ts, routes.ts, methods/*.ts}
  src/messages/{service.ts, routes.ts}          Client API de conversas
  src/updates/{queue.ts, polling.ts, webhook-worker.ts}
  src/realtime/{hub.ts, ws.ts}
  src/push/{provider.ts, webpush.ts, vapid.ts, dispatch.ts, routes.ts}
  src/limits/{ratelimit.ts, quotas.ts, entitlements.ts}
  drizzle/                     migrações geradas
  test/helpers.ts              testcontainer + createTestApp + fixtures
  test/*.test.ts
  Dockerfile
```

---

### Task 1: Monorepo e schemas compartilhados

**Files:**
- Create: `package.json`, `pnpm-workspace.yaml`, `tsconfig.base.json`, `packages/shared/package.json`, `packages/shared/src/{index.ts,bot-api.ts,client-api.ts,errors.ts}`
- Test: `packages/shared/test/bot-api.test.ts`

**Interfaces:**
- Produces (em `@central/shared`):
  - `Priority = z.enum(['low','normal','high'])`, `MessageType = z.string().min(1).max(64)` com `BUILTIN_TYPES = ['notification','conversation']`
  - `InlineButton = { text: string } & ({ callback_data: string /*≤64 bytes*/ } | { url: string })`, `InlineKeyboardMarkup = { inline_keyboard: InlineButton[][] }`
  - `SendMessageParams = { chat_id?: number|string, text: string, parse_mode?: 'Markdown'|'HTML', type?: string, payload?: unknown, priority?: Priority, disable_notification?: boolean, reply_markup?: InlineKeyboardMarkup, reply_to_message_id?: number }`
  - `Message = { message_id: number, date: number /*unix s*/, text: string, type: string, payload: unknown|null, priority: Priority, reply_markup: InlineKeyboardMarkup|null, from: { id: number, is_bot: boolean, name: string }, edit_date?: number }`
  - `Update = { update_id: number } & ({ message: Message } | { callback_query: { id: string, data: string, message: Message } })`
  - `ApiOk<T>`, `ApiErr = { ok:false, error_code:number, description:string, parameters?:{ retry_after?: number } }`
  - `makeSendMessageSchema(maxText: number)`

- [ ] **Step 1: Write failing tests** `bot-api.test.ts`: `makeSendMessageSchema(4096)` aceita `{text:'Olá 🚀'}` com defaults `type:'conversation'`, `priority:'normal'`; rejeita `{text:''}`, `{}` e `'a'.repeat(4097)`; rejeita botão com `callback_data` de 65 bytes; aceita `{text:'x', reply_markup:{inline_keyboard:[[{text:'Sim',callback_data:'y'}]]}}`.
- [ ] **Step 2: Run** `pnpm -F @central/shared test` → FAIL (módulo inexistente).
- [ ] **Step 3: Implement** schemas acima com zod; `index.ts` reexporta tudo.
- [ ] **Step 4: Run** `pnpm -F @central/shared test` → PASS; `pnpm -r typecheck` → sem erros.
- [ ] **Step 5: Parar e listar arquivos para o commit do dono.**

### Task 2: Esqueleto do servidor, config, banco e harness de teste

**Files:**
- Create: `apps/server/{package.json,tsconfig.json,drizzle.config.ts}`, `src/{index.ts,app.ts,config.ts}`, `src/db/{client.ts,schema.ts}`, `test/helpers.ts`, `.env.example`
- Test: `apps/server/test/health.test.ts`

**Interfaces:**
- Produces:
  - `loadConfig(env): Config` com `DATABASE_URL`, `PORT=3000`, `PUBLIC_URL`, `REGISTRATION='open'`, `MAX_TEXT_LENGTH=4096`, `MAX_PAYLOAD_BYTES=16384`, `BOT_RATE_PER_MIN=0`, `USER_RATE_PER_MIN=0`, `MAX_BOTS_PER_USER=0`, `MAX_MSGS_PER_DAY=0`, `RETENTION_DAYS=0`, `MONETIZATION='off'`, `CORS_ORIGINS=''`, `VAPID_PUBLIC_KEY?`, `VAPID_PRIVATE_KEY?`, `VAPID_SUBJECT`, `WEBHOOK_MAX_ATTEMPTS=8`
  - `createApp(deps: { db: Db, config: Config, push: PushProvider[], hub: Hub, clock?: () => Date }): Hono`
  - Tabelas Drizzle (spec, seção Modelo de dados): `users(id serial, email unique, password_hash, name, role 'admin'|'user', plan 'free'|'premium', created_at)`, `sessions(id text pk, user_id, expires_at, user_agent, kind 'cookie'|'bearer')`, `invites(code pk, created_by, used_by?, expires_at)`, `bots(id serial, owner_id, name, avatar?, token_hash unique, webhook_url?, webhook_secret?, delivery_mode 'webhook'|'polling'|'ws' default 'polling', muted bool, default_priority, last_error_message?, last_error_at?, created_at)`, `messages(id serial, bot_id, direction 'bot_to_user'|'user_to_bot', type, text, parse_mode?, payload jsonb, priority, reply_markup jsonb, reply_to_id?, edited_at?, deleted_at?, read_at?, created_at)`, `updates(id bigserial, bot_id, kind 'message'|'callback_query', payload jsonb, delivered_at?, attempts int 0, next_attempt_at, created_at)`, `push_subscriptions(id serial, user_id, provider 'webpush'|'fcm', endpoint, keys jsonb?, token?, created_at)`, `server_settings(key pk, value jsonb)`
  - `test/helpers.ts`: `startDb(): Promise<{ url, stop }>` (testcontainers `postgres:16`), `createTestApp(overrides?)` → `{ app, db, hub, fakePush, clock }`, `registerUser(app, email?)` → `{ cookie, bearer, userId }`, `createBot(app, auth)` → `{ botId, token }`
- [ ] **Step 1: Write failing test** `GET /health` → 200 `{ok:true}`; migrações aplicadas (tabela `bots` existe).
- [ ] **Step 2: Run** `pnpm -F server test health` → FAIL.
- [ ] **Step 3: Implement** config (zod sobre `process.env`), `db/client.ts` com `migrate()` do drizzle no boot, `app.ts` com `/health`; gerar migração com `drizzle-kit generate`.
- [ ] **Step 4: Run** → PASS.
- [ ] **Step 5: Parar e listar arquivos.**

### Task 3: Autenticação de usuário

**Files:**
- Create: `src/auth/{password.ts,sessions.ts,middleware.ts,routes.ts}`
- Test: `test/auth.test.ts`

**Interfaces:**
- Produces:
  - `POST /api/v1/auth/register {email,password(min 8),name,invite?}` → 201 `{user}` + cookie `central_session` (httpOnly, SameSite=Lax, Secure se `PUBLIC_URL` https)
  - `POST /api/v1/auth/login {email,password}` → 200 `{user}` + cookie; `POST /api/v1/auth/logout` → 204
  - `POST /api/v1/auth/token {email,password}` → 200 `{token, expires_at}` (sessão `kind:'bearer'`, 30 dias)
  - `GET /api/v1/me` → `{id,email,name,role,plan}`
  - `POST /api/v1/admin/invites` (admin) → `{code, url}` (expira em 7 dias)
  - `requireUser` middleware: aceita cookie ou `Authorization: Bearer`; põe `c.var.user`
- [ ] **Step 1: Write failing tests:** primeiro registro vira `role:'admin'`, segundo `'user'`; login errado → 401 `{ok:false,error_code:401}`; `/me` funciona com cookie e com bearer; `REGISTRATION=closed` → 403 no register (exceto o primeiro usuário); `invite` exige código válido não usado e o marca como usado; email duplicado → 409.
- [ ] **Step 2: Run** `pnpm -F server test auth` → FAIL.
- [ ] **Step 3: Implement** com `@node-rs/argon2` (`hash`/`verify`), ids de sessão `crypto.randomBytes(32).toString('base64url')`; CORS por `CORS_ORIGINS` com `credentials:true`.
- [ ] **Step 4: Run** → PASS.
- [ ] **Step 5: Parar e listar arquivos.**

### Task 4: Bots (Client API) e tokens

**Files:**
- Create: `src/bots/{tokens.ts,routes.ts}`
- Test: `test/bots.test.ts`

**Interfaces:**
- Produces:
  - `generateToken(botId): { token: string, hash: string }`; `hashToken(secret): string`; `resolveBot(db, rawToken): Promise<Bot|null>` (parse `id:segredo`, compara hash com `timingSafeEqual`)
  - `POST /api/v1/bots {name, avatar?}` → 201 `{bot, token}` (token só aparece aqui); `GET /api/v1/bots`; `PATCH /api/v1/bots/:id {name?,avatar?,muted?,default_priority?}`; `POST /api/v1/bots/:id/token` (regenera) → `{token}`; `DELETE /api/v1/bots/:id` → 204
- [ ] **Step 1: Write failing tests:** criar devolve token no formato `^\d+:[A-Za-z0-9_-]{32,}$`; `GET` lista só bots do usuário; usuário B recebe 404 em `PATCH/DELETE` do bot de A; regenerar invalida o token antigo (`resolveBot` antigo → null); `MAX_BOTS_PER_USER=1` → segundo bot 403.
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** → PASS.
- [ ] **Step 5: Parar e listar arquivos.**

### Task 5: Bot API — envio e edição

**Files:**
- Create: `src/botapi/{parse.ts,envelope.ts,routes.ts}`, `src/botapi/methods/{getMe.ts,sendMessage.ts,editMessageText.ts,deleteMessage.ts}`, `src/messages/service.ts`
- Test: `test/botapi-send.test.ts`

**Interfaces:**
- Consumes: `resolveBot` (Task 4), schemas (Task 1)
- Produces:
  - `parseParams(c): Promise<Record<string, unknown>>` — junta query, JSON e form; campos `reply_markup`/`payload` em string são `JSON.parse`ados
  - `ok(c, result)`, `fail(c, code, description, parameters?)`
  - `messagesService.createFromBot(bot, params): Promise<Message>` — grava, chama `hub.toUser(ownerId, {kind:'message.new', botId, message})` e `pushDispatch.onBotMessage(bot, message)` (Task 9 liga o dispatch; até lá um no-op injetado)
  - `messagesService.toApiMessage(row, bot): Message`
  - Métodos: `getMe` → `{id, is_bot:true, name}`; `sendMessage` → `Message`; `editMessageText {message_id, text, reply_markup?}` → `Message` com `edit_date`; `deleteMessage {message_id}` → `true`
- [ ] **Step 1: Write failing tests:** `POST /bot<token>/sendMessage` JSON `{text:'Deploy ok ✅'}` → `ok:true`, `result.text === 'Deploy ok ✅'`, `type:'conversation'`; GET `?text=oi` funciona; form-encoded com `reply_markup` em string JSON funciona; token inválido e token de bot apagado → 401 `{ok:false,error_code:401,description:'Unauthorized'}`; `chat_id` diferente do dono → 400 `chat not found`; `text` vazio/ausente → 400 `Bad Request: message text is empty`; 4097 chars → 400 `Bad Request: message is too long`; `payload` acima de `MAX_PAYLOAD_BYTES` → 400; método desconhecido → 404 `Not Found`; editar mensagem de outro bot → 400 `message to edit not found`.
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** → PASS.
- [ ] **Step 5: Parar e listar arquivos.**

### Task 6: Conversas e respostas (Client API)

**Files:**
- Create: `src/messages/routes.ts`; Modify: `src/messages/service.ts`
- Test: `test/conversations.test.ts`

**Interfaces:**
- Consumes: `messagesService`, `updatesQueue.enqueue` (Task 7 — nesta task, implementar `enqueue(botId, kind, payload): Promise<number>` em `src/updates/queue.ts`)
- Produces:
  - `GET /api/v1/conversations` → `[{ bot:{id,name,avatar,muted}, last_message: Message|null, unread: number, pending_actions: number }]` ordenado pela última mensagem (`pending_actions` = mensagens do bot com `reply_markup` ou `type:'conversation'` sem resposta posterior do usuário)
  - `GET /api/v1/bots/:id/messages?before=<id>&limit=50` → `Message[]` (mais novas primeiro; `from.is_bot` distingue lados)
  - `POST /api/v1/bots/:id/messages {text, reply_to_message_id?}` → `Message` (direção `user_to_bot`) + update `message`; rejeita 400 se `reply_to` for `type:'notification'`
  - `POST /api/v1/bots/:id/callback {message_id, data}` → `{callback_query_id}` + update `callback_query`; `data` precisa existir nos botões da mensagem
  - `POST /api/v1/bots/:id/read {up_to_message_id}` → 204
  - Bot API `answerCallbackQuery {callback_query_id, text?}` → `true` e evento WS `callback.answered`
- [ ] **Step 1: Write failing tests:** fluxo completo bot envia → usuário lista conversa com `unread:1` → responde → update `message` enfileirado com `from.is_bot:false`; clique em botão gera `callback_query` com o `data` certo; `data` inexistente → 400; usuário B não vê nem responde conversa de A (404); marcar lido zera `unread`.
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** → PASS.
- [ ] **Step 5: Parar e listar arquivos.**

### Task 7: Entrega de updates — polling e webhook

**Files:**
- Create: `src/updates/{polling.ts,webhook-worker.ts}`, `src/botapi/methods/{getUpdates.ts,setWebhook.ts,deleteWebhook.ts,getWebhookInfo.ts}`; Modify: `src/updates/queue.ts`
- Test: `test/updates.test.ts`

**Interfaces:**
- Consumes: `enqueue` (Task 6)
- Produces:
  - `getUpdates {offset?, limit=100 (1–100), timeout=0 (0–50 s)}` → `Update[]`; `offset` apaga updates com `id < offset` do bot; long poll acorda via `hub.wakeBot(botId)`
  - `claimUpdates(db, botId, limit): Promise<Row[]>` com `SELECT … FOR UPDATE SKIP LOCKED` marcando `delivered_at`
  - `setWebhook {url (https, ou http em NODE_ENV=test), secret_token?}` → `true` e `delivery_mode:'webhook'`; `deleteWebhook` → `true` e volta a `'polling'`; `getWebhookInfo` → `{url, pending_update_count, last_error_date?, last_error_message?}`
  - `startWebhookWorker({db, fetch, clock, intervalMs=1000}): { stop() }` — POST do `Update` com `X-Central-Secret`; 2xx marca entregue; erro → `attempts+1`, `next_attempt_at = now + min(2^attempts s, 3600 s)`, grava `last_error_message`; após `WEBHOOK_MAX_ATTEMPTS` para de tentar mas mantém o update para `getUpdates`
  - `getUpdates` com webhook ativo → 409 `Conflict: can't use getUpdates method while webhook is active`
- [ ] **Step 1: Write failing tests:** long poll com `timeout:5` retorna logo quando chega update; `offset` remove anteriores; duas chamadas paralelas não recebem o mesmo `update_id`; webhook recebe POST com header de segredo; webhook respondendo 500 → `attempts` sobe com backoff (clock fake), após 8 tentativas `getWebhookInfo.pending_update_count === 1` e `deleteWebhook` + `getUpdates` devolve o update.
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** → PASS.
- [ ] **Step 5: Parar e listar arquivos.**

### Task 8: Tempo real (WebSocket)

**Files:**
- Create: `src/realtime/{hub.ts,ws.ts}`
- Test: `test/realtime.test.ts`

**Interfaces:**
- Produces:
  - `Hub` com `toUser(userId, event)`, `toBot(botId, update)`, `wakeBot(botId)`, `onUser(userId, fn) → unsubscribe`, `onBot(botId, fn) → unsubscribe`, `waitBot(botId, ms): Promise<void>` (em memória; um processo)
  - `GET /api/v1/ws` (auth cookie ou `?token=` bearer) — eventos JSON `{kind:'message.new'|'message.edited'|'message.deleted'|'callback.answered'|'read', ...}`
  - `GET /bot<token>/ws` — recebe `Update`s; com bot conectado e `delivery_mode:'ws'`, updates enviados são marcados entregues; sem conexão ficam na fila
- [ ] **Step 1: Write failing tests:** cliente WS recebe `message.new` ao bot enviar; bot WS recebe o update da resposta do usuário e `getUpdates` depois não o repete; WS sem auth fecha com código 4401.
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement** com `@hono/node-ws`.
- [ ] **Step 4: Run** → PASS.
- [ ] **Step 5: Parar e listar arquivos.**

### Task 9: Push (camada de provedores + Web Push)

**Files:**
- Create: `src/push/{provider.ts,webpush.ts,vapid.ts,dispatch.ts,routes.ts}`
- Test: `test/push.test.ts`

**Interfaces:**
- Produces:
  - `interface PushProvider { name: 'webpush'|'fcm'; send(sub: PushSubscriptionRow, n: PushNotification): Promise<'ok'|'gone'> }`
  - `PushNotification = { title: string /*nome do bot*/, body: string /*text truncado em 140*/, urgency: 'low'|'normal'|'high', data: { botId: number, messageId: number }, silent: boolean }`
  - `ensureVapidKeys(db, config): Promise<{publicKey, privateKey}>` — usa env ou gera com `web-push.generateVAPIDKeys()` e guarda em `server_settings`
  - `pushDispatch.onBotMessage(bot, message)` — não envia se `bot.muted`, `priority:'low'` ou `disable_notification`; `high` → `urgency:'high'`; `'gone'` apaga a assinatura
  - `GET /api/v1/push/vapid` → `{publicKey}`; `POST /api/v1/push/subscriptions {provider:'webpush', endpoint, keys}` → 201; `DELETE /api/v1/push/subscriptions {endpoint}` → 204
- [ ] **Step 1: Write failing tests** (com `fakePush` do helper): mensagem normal → 1 envio com título = nome do bot e body truncado; `muted`/`low`/`disable_notification` → 0 envios; `high` → `urgency:'high'`; provedor responde `'gone'` → assinatura removida; chaves VAPID persistem entre dois `createTestApp` no mesmo banco.
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement** `webpush.ts` com `web-push.sendNotification` (410/404 → `'gone'`) e ligar `dispatch` no `messagesService`.
- [ ] **Step 4: Run** → PASS.
- [ ] **Step 5: Parar e listar arquivos.**

### Task 10: Limites, cotas e entitlements

**Files:**
- Create: `src/limits/{ratelimit.ts,quotas.ts,entitlements.ts}`; Modify: `src/botapi/routes.ts`, `src/app.ts`
- Test: `test/limits.test.ts`

**Interfaces:**
- Produces:
  - `createRateLimiter({ perMinute, clock }): { hit(key): { allowed: boolean, retryAfter: number } }` (janela deslizante em memória; `perMinute=0` sempre permite)
  - Bot API: chave `bot:<id>` com `BOT_RATE_PER_MIN`; Client API: `user:<id>` com `USER_RATE_PER_MIN`; excedeu → 429 `{ok:false,error_code:429,description:'Too Many Requests: retry after N',parameters:{retry_after:N}}`
  - `checkDailyQuota(db, ownerId)` com `MAX_MSGS_PER_DAY` (contagem de `bot_to_user` desde 00:00 UTC) → 429 igual
  - `entitlements.can(user, feature: 'no_ads'|'unlimited'): boolean` — `MONETIZATION=off` → sempre `true`; `on` → `plan === 'premium'`
  - `GET /api/v1/me` passa a incluir `entitlements: { no_ads: boolean }`
  - Job diário `pruneRetention(db, RETENTION_DAYS)` apaga mensagens e updates mais antigos (0 = nunca)
- [ ] **Step 1: Write failing tests:** `BOT_RATE_PER_MIN=2` → 3ª mensagem 429 com `retry_after>0`, não grava e `fakePush` sem envio; avançar clock 60 s libera; `MAX_MSGS_PER_DAY=1` → 2ª 429; `MONETIZATION=on` e plano free → `no_ads:false`, premium → `true`; `RETENTION_DAYS=1` remove mensagem de 2 dias atrás.
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** → PASS (e suíte inteira `pnpm -F server test`).
- [ ] **Step 5: Parar e listar arquivos.**

### Task 11: Docker, túnel e documentação de uso

**Files:**
- Create: `apps/server/Dockerfile`, `docker-compose.yml`, `docs/api.md`; Modify: `README.md`, `.env.example`

**Interfaces:**
- Produces:
  - `docker-compose.yml`: serviços `postgres` (16, volume `pgdata`), `server` (porta `${PORT:-3000}`, depende de postgres healthy), `cloudflared` no profile `tunnel` (`cloudflare/cloudflared`, `tunnel run --token ${CLOUDFLARE_TUNNEL_TOKEN}`)
  - Dockerfile multi-stage (`node:22-alpine`, `pnpm deploy --prod`), roda migrações no boot
  - `docs/api.md`: métodos da Bot API com exemplos `curl` e Python `requests`, e a Client API resumida
- [ ] **Step 1: Verificar build:** `docker compose up -d --build` → `curl localhost:3000/health` retorna `{"ok":true}`.
- [ ] **Step 2: Fumaça ponta a ponta:** registrar via `curl`, criar bot, `curl "localhost:3000/bot$TOKEN/sendMessage?text=oi"` → `"ok":true`; `GET /api/v1/conversations` mostra `unread:1`.
- [ ] **Step 3: README:** como rodar na cloud, no PC com `docker compose --profile tunnel up -d` e variáveis obrigatórias.
- [ ] **Step 4: Parar e listar arquivos.**
