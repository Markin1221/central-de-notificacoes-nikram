# Fase 2 — App PWA (estilo A), push e SDK Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** App instalável no iPhone/Android (PWA) para ler, responder e apertar botões das mensagens dos bots, com push real; servidor entregando o app; SDK TypeScript para os projetos.

**Architecture:** `apps/web` é React + Vite + `vite-plugin-pwa` (service worker próprio via `injectManifest`). Camadas: `core/` (cliente da API, sessão, WebSocket, push — sem UI) → `plugins/` (registro de renderizadores por tipo de mensagem) → `ui/` (componentes do estilo A) → `screens/`. O servidor serve o build em `/` com fallback de SPA. `packages/sdk` embrulha a Bot API.

**Tech Stack:** React 19, Vite 6, `vite-plugin-pwa`, React Router 7, TanStack Query 5, Zustand 5, Vitest + Testing Library + jsdom, `dompurify` + `marked`, `@hono/node-server/serve-static`, `nodemailer`.

**Spec:** `docs/superpowers/specs/2026-11-29-central-de-notificacoes-design.md` (visual: seção "Visual: três estilos nativos", preset A; mockup `EstiloA` no canvas).

**Fora desta fase:** editor de layout, `user_layouts`, presets B e C (Fase 3); Capacitor/FCM (Fase 4).

## Global Constraints

- Não fazer commits; o dono commita. Arquivos novos sincronizados no repositório dele ao fim.
- Visual estilo A: fundo `#000`, superfícies `#0B141A`/`#1F2C34`, borda `#1F2C34`/`#2A3942`, texto `#E9EDEF`, secundário `#8696A0`, destaque `#25D366` (texto sobre ele `#002B12`), alerta `#FF5C5C`; fonte Plus Jakarta Sans; cantos 24px em cards, 23px em botões, balões `0 16px 16px 16px`; barra inferior translúcida; padrão sutil de fundo (opacidade 0.06).
- Todas as cores, fontes, raios via CSS variables em `apps/web/src/ui/theme/a.css` (a Fase 3 troca presets trocando variáveis).
- Toque ≥ 44px, contraste ≥ 4.5:1, feedback ao tocar, `env(safe-area-inset-*)` respeitado.
- Textos da interface em português do Brasil.
- Nenhum HTML de mensagem é inserido sem sanitizar; links só `http:`/`https:`.
- O app só fala com o servidor pela Client API pública (`/api/v1`) e `/api/v1/ws` — nada de atalho interno.
- Testes do `core` rodam contra o servidor real (`createApp` da Fase 1) via um `fetch` adaptado, com o Postgres de `TEST_DATABASE_URL`.

## Review Focus

1. Mensagem com `<script>`, `<img onerror>`, `[x](javascript:alert(1))` ou botão `url: "javascript:..."` → aparece como texto inerte; nada executa (teste na Task 4).
2. Celular dorme e o WebSocket cai → ao voltar reconecta, refaz a busca e não duplica nem perde mensagens (teste na Task 3).
3. Sessão expira no meio do uso (401) → vai para o login com aviso, nunca tela branca (teste na Task 2).
4. iPhone sem o app instalado na Tela de Início → botão de ativar notificações explica como instalar em vez de falhar calado (teste na Task 9).
5. Texto enorme sem espaços, emoji, 8 linhas de botões → nada estoura a largura; botões continuam ≥ 44px (teste na Task 7).

---

## Estrutura de arquivos

```
apps/web/
  index.html, vite.config.ts, tsconfig.json, package.json
  public/icons/*  (gerados na Task 1)
  src/main.tsx, src/App.tsx (rotas)
  src/sw.ts                      service worker (push + click)
  src/core/{api.ts, session.ts, queries.ts, realtime.ts, push.ts}
  src/plugins/{registry.ts, builtin.tsx, format.ts}
  src/ui/theme/a.css, src/ui/{Avatar,Button,Bubble,Card,BottomNav,Screen,Sheet}.tsx
  src/screens/{Login,Register,Home,Conversations,Chat,Bots,Settings}.tsx
  test/setup.ts, test/server.ts (servidor real p/ testes), test/*.test.tsx
apps/server/src/static.ts        servir apps/web/dist
apps/server/src/mail/{mailer.ts, routes.ts}
packages/sdk/src/{index.ts, client.ts, webhook.ts}, packages/sdk/test/*.test.ts
```

---

### Task 1: Esqueleto do app, tema A e PWA

**Files:** Create `apps/web/{package.json,index.html,vite.config.ts,tsconfig.json}`, `src/{main.tsx,App.tsx,sw.ts}`, `src/ui/theme/a.css`, `src/ui/Screen.tsx`, `test/setup.ts`, `public/icons/icon-{192,512}.png`, `public/icons/apple-touch-icon.png`
**Test:** `apps/web/test/app.test.tsx`

**Interfaces:**
- Produces: manifest (`name: "Central"`, `display: "standalone"`, `background_color/theme_color: "#000000"`, ícones 192/512/maskable); `<Screen title? actions?>` com área segura; rotas `/login`, `/register`, `/`, `/conversas`, `/c/:botId`, `/bots`, `/ajustes`
- [ ] **Step 1: teste** renderiza `<App/>` sem sessão → mostra a tela de login (texto "Entrar"); `a.css` define `--bg:#000`, `--accent:#25D366`, `--radius-card:24px`.
- [ ] **Step 2: Run** `pnpm -F web test app` → FAIL.
- [ ] **Step 3: Implement** scaffold Vite + `vite-plugin-pwa` (`strategies:'injectManifest'`, `srcDir:'src'`, `filename:'sw.ts'`); ícones gerados com `sharp` a partir de um SVG simples (balão verde com "C"); `index.html` com `apple-mobile-web-app-capable`, `viewport-fit=cover`, `theme-color`.
- [ ] **Step 4: Run** test → PASS; `pnpm -F web build` gera `dist/sw.js` e `dist/manifest.webmanifest`.

### Task 2: Cliente da API e sessão

**Files:** Create `src/core/{api.ts,session.ts}`, `test/server.ts` **Test:** `test/api.test.ts`

**Interfaces:**
- Produces:
  - `createApi(opts: { baseUrl?: string; fetch?: typeof fetch; onUnauthorized?: () => void })` → `{ login(email,pw), register(email,pw,name,invite?), logout(), me(), bots.list/create/update/regenerate/remove, conversations(), messages(botId,{before?,limit?}), reply(botId,text,replyTo?), press(botId,messageId,data), read(botId,upTo), push.vapid(), push.subscribe(sub), push.unsubscribe(endpoint) }` com tipos de `@central/shared`; erros viram `ApiError {status, description}`; 401 chama `onUnauthorized`
  - `useSession()` (Zustand): `{ user: UserDto|null, status: 'loading'|'in'|'out', expired: boolean, refresh(), signOut() }`
  - `test/server.ts`: `startTestServer()` → `{ fetch, close }` usando `createTestApp` da Fase 1 (fetch que repassa ao `app.request` mantendo cookies)
- [ ] **Step 1: testes** contra servidor real: register → me; bots.create devolve token; reply/press/read funcionam; erro 409 vira `ApiError` com `description`; 401 (sessão apagada) chama `onUnauthorized` e `useSession` fica `status:'out', expired:true`.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement** (`credentials:'include'`). **Step 4: Run** → PASS.

### Task 3: Dados ao vivo (TanStack Query + WebSocket)

**Files:** Create `src/core/{queries.ts,realtime.ts}` **Test:** `test/realtime.test.ts`

**Interfaces:**
- Produces:
  - Query keys: `['conversations']`, `['messages', botId]`, `['bots']`, `['me']`; hooks `useConversations()`, `useMessages(botId)` (infinite, `before`), `useBots()`
  - `startRealtime(qc: QueryClient, opts: { url: string; WebSocketImpl?: typeof WebSocket; backoffMs?: (attempt)=>number })` → `{ stop() }`: `message.new` adiciona em `['messages',botId]` sem duplicar `message_id` e invalida `['conversations']`; `message.edited/deleted/read` atualizam cache; reconexão com backoff 1s→30s; ao reconectar e em `visibilitychange` → `invalidateQueries()`
- [ ] **Step 1: testes** com WebSocket falso: evento `message.new` aparece no cache; mesmo `message_id` duas vezes não duplica; fechar o socket → reconecta após backoff e invalida tudo; `message.deleted` remove.
- [ ] **Step 2–4:** RED → implementar → GREEN.

### Task 4: Plugins de mensagem e formatação segura

**Files:** Create `src/plugins/{registry.ts,builtin.tsx,format.ts}` **Test:** `test/plugins.test.tsx`

**Interfaces:**
- Produces:
  - `registerMessageRenderer(type: string, C: ComponentType<{ message: Message; botId: number }>)`, `getRenderer(type)` → renderizador ou o padrão (`TextMessage`)
  - Nativos: `notification`, `conversation` (ambos mostram texto formatado + botões; só `conversation` permite responder — exposto como `allowsReply(message): boolean`)
  - `formatText(text, parseMode): string` → HTML sanitizado com DOMPurify (tags permitidas: `b,strong,i,em,u,s,code,pre,a,br`; `a` só `http/https`, `target=_blank rel=noopener noreferrer`); `Markdown` via `marked` (subset); sem parse_mode → texto escapado com quebras de linha
  - `safeUrl(u): string|null`
- [ ] **Step 1: testes:** `<script>` e `<img onerror>` somem; `[x](javascript:alert(1))` vira texto sem link; `*negrito*` vira `<strong>`; tipo desconhecido `"grafico"` usa o padrão e mostra o `text`; `registerMessageRenderer('grafico', X)` passa a usar X; botão `url:"javascript:..."` não renderiza como link.
- [ ] **Step 2–4:** RED → implementar → GREEN.

### Task 5: Entrar e criar conta

**Files:** Create `src/screens/{Login,Register}.tsx`, `src/ui/{Button,Card}.tsx` **Test:** `test/auth-screens.test.tsx`

**Interfaces:** Consumes `createApi`, `useSession`. Rotas protegidas redirecionam para `/login`; `?invite=` preenche o convite; `expired` mostra "Sua sessão expirou. Entre de novo."
- [ ] **Step 1: testes:** login certo vai para `/`; senha errada mostra "Email ou senha incorretos" perto do campo; `/register?invite=abc` preenche o convite; com `expired:true` o aviso aparece; campos com `<label>` visível.
- [ ] **Step 2–4:** RED → implementar (visual do mockup A: título grande, inputs 52px arredondados, botão verde) → GREEN.

### Task 6: Início e lista de conversas

**Files:** Create `src/screens/{Home,Conversations}.tsx`, `src/ui/{Avatar,BottomNav}.tsx` **Test:** `test/home.test.tsx`

**Interfaces:** Consumes `useConversations`, `getRenderer`, `api.press`.
- Início (mockup `EstiloA`): "Precisam de você · N" com cards das conversas com `pending_actions > 0` (avatar, nome, tempo relativo, ponto vermelho se a última for `high`, balão com o texto, botões da última mensagem); depois "Conversas" (as demais). Estado vazio: "Nenhum bot ainda" + botão "Criar bot" → `/bots`.
- Conversas: lista estilo WhatsApp (avatar, nome, prévia, hora, contador verde de não lidas, ícone de silenciado).
- BottomNav: Início, Conversas, Bots, Ajustes; item ativo verde; `aria-current="page"`.
- [ ] **Step 1: testes** com API falsa: conversa pendente aparece em "Precisam de você"; apertar botão chama `press(botId, messageId, data)` e mostra estado de carregando; contador de não lidas aparece; estado vazio leva a `/bots`.
- [ ] **Step 2–4:** RED → implementar → GREEN.

### Task 7: Tela de conversa

**Files:** Create `src/screens/Chat.tsx`, `src/ui/{Bubble,Sheet}.tsx` **Test:** `test/chat.test.tsx`

**Interfaces:** Consumes `useMessages`, `api.reply/press/read`, `getRenderer`, `allowsReply`.
- Cabeçalho com avatar, nome e modo de entrega; separador de dia ("Hoje", "Ontem", data); balões do bot à esquerda (`#1F2C34`) e seus à direita (verde escuro `#005C4B`), hora e "editada"; botões inline abaixo do balão (callback → `press`; url → abre em nova aba); prioridade `high` com borda/etiqueta "Alta"; resposta citada quando `reply_to_message_id`.
- Campo de mensagem fixo embaixo (some quando a última mensagem do bot é `notification` e o bot nunca aceitou resposta? — não: o campo sempre existe; responder **a** uma notification é que é bloqueado). Toque longo num balão `conversation` → "Responder" (cita).
- Ao abrir e ao chegar mensagem com a tela visível → `read(botId, últimoId)`.
- Rolar ao topo carrega mais antigas (`before`).
- [ ] **Step 1: testes:** enviar texto chama `reply` e o balão aparece (otimista) e não duplica quando o evento WS chega; botão callback chama `press`; notification não oferece "Responder"; abrir marca lido; texto de 5.000 caracteres sem espaço quebra linha (`overflow-wrap:anywhere`); 8 linhas de botões cada uma com altura ≥ 44px.
- [ ] **Step 2–4:** RED → implementar → GREEN.

### Task 8: Gerenciar bots

**Files:** Create `src/screens/Bots.tsx` **Test:** `test/bots-screen.test.tsx`

**Interfaces:** Consumes `useBots`, `api.bots.*`.
- Lista de bots; "Novo bot" (nome) → mostra o token **uma vez** num cartão com botão "Copiar" e exemplo `curl` pronto com `PUBLIC_URL` (`location.origin`); ações: renomear, silenciar, gerar novo token (confirmação: "O token antigo para de funcionar"), apagar (confirmação com o nome do bot).
- [ ] **Step 1: testes:** criar mostra token e exemplo `curl …/bot<token>/sendMessage?text=Olá`; após fechar o cartão o token não aparece mais; apagar exige confirmação; silenciar alterna o ícone.
- [ ] **Step 2–4:** RED → implementar → GREEN.

### Task 9: Notificações push no app

**Files:** Create `src/core/push.ts`, `src/screens/Settings.tsx`; Modify `src/sw.ts` **Test:** `test/push.test.ts`

**Interfaces:**
- `pushSupport(): 'ok' | 'needs-install' | 'unsupported' | 'denied'` (iOS sem `display-mode: standalone` → `needs-install`)
- `enablePush(api): Promise<'ok'|'denied'|'needs-install'|'unsupported'>` — pede permissão, `pushManager.subscribe({ userVisibleOnly:true, applicationServerKey: vapid })`, `api.push.subscribe`
- `disablePush(api)`
- `sw.ts`: `push` → `showNotification(title, { body, tag: 'bot-'+botId, data, renotify:true, silent })`; `notificationclick` → foca janela aberta ou abre `/c/<botId>`
- Ajustes: ativar/desativar notificações (com o estado de `pushSupport`; `needs-install` mostra o passo a passo "Compartilhar → Adicionar à Tela de Início" com ilustração simples), sair da conta, versão.
- [ ] **Step 1: testes** com `navigator`/`PushManager` falsos: iOS fora do modo standalone → `needs-install` e tela mostra o passo a passo; permissão negada → mensagem de como liberar; sucesso chama `api.push.subscribe` com endpoint e chaves; handler `notificationclick` abre `/c/7` para `data.botId=7`.
- [ ] **Step 2–4:** RED → implementar → GREEN.

### Task 10: Servidor entrega o app

**Files:** Create `apps/server/src/static.ts`; Modify `apps/server/src/app.ts`, `apps/server/src/config.ts` (`WEB_DIST`, padrão `../web/dist`), `apps/server/Dockerfile` (build do web incluído), `README.md` **Test:** `apps/server/test/static.test.ts`

**Interfaces:** `mountStatic(app, dir)` — serve arquivos; qualquer GET fora de `/api`, `/bot*`, `/docs`, `/health` sem arquivo → `index.html`; `sw.js` com `Cache-Control: no-cache`; sem `dist` → `/` responde 404 JSON (como hoje).
- [ ] **Step 1: teste** com pasta temporária: `/` → `index.html`; `/c/5` → `index.html`; `/assets/x.js` → arquivo; `/sw.js` com `no-cache`; `/api/v1/nada` continua 404 JSON.
- [ ] **Step 2–4:** RED → implementar → GREEN; `docker compose up --build` (no PC do dono) serve o app em `/`.

### Task 11: SDK para os projetos

**Files:** Create `packages/sdk/{package.json,tsconfig.json,README.md}`, `src/{index.ts,client.ts,webhook.ts}` **Test:** `packages/sdk/test/sdk.test.ts`

**Interfaces:**
- `new CentralBot(token: string, opts?: { baseUrl?: string; fetch?: typeof fetch })`
- `send(text: string, opts?: Omit<SendMessageParams,'text'>): Promise<Message>`; `notify(text, opts?)` = `send` com `type:'notification'`; `ask(text, buttons: (string|{text,data})[][], opts?)` = `send` com teclado; `edit(id, text, opts?)`, `delete(id)`, `answer(callbackId, text?)`
- `onMessage(fn: (m: Message) => void|Promise<void>)`, `onCallback(fn: (q: CallbackQuery) => void|Promise<void>)`
- `startPolling({ timeout?: number = 30 }): { stop() }` — reconecta com backoff em erro de rede, respeita `retry_after` em 429
- `webhookHandler(secret?: string): (req: Request) => Promise<Response>` (Request/Response padrão — funciona em Hono, Next, Bun, Deno; checa `X-Central-Secret`)
- erros da API viram `CentralError { code, description, retryAfter? }`
- [ ] **Step 1: testes** contra servidor real: `notify` cria mensagem `notification`; `ask` com `['Sim','Não']` gera `callback_data` igual ao texto; `startPolling` recebe resposta do usuário em `onMessage` e clique em `onCallback`, e confirma (`offset`); `webhookHandler` rejeita segredo errado com 401 e entrega update certo; 429 vira `CentralError.retryAfter`.
- [ ] **Step 2–4:** RED → implementar → GREEN.

### Task 12: Email opcional (verificação e recuperação de senha)

**Files:** Create `apps/server/src/mail/{mailer.ts,routes.ts}`; Modify `config.ts` (`SMTP_URL?`, `MAIL_FROM`), schema (`users.email_verified_at`, tabela `email_tokens(token pk, user_id, kind 'verify'|'reset', expires_at)` + migração), `src/screens/{Login,Register}.tsx` (link "Esqueci a senha" só se `GET /api/v1/features` diz `mail:true`) **Test:** `apps/server/test/mail.test.ts`, `apps/web/test/forgot.test.tsx`

**Interfaces:**
- `GET /api/v1/features` → `{ mail: boolean, registration: 'open'|'invite'|'closed' }`
- `POST /api/v1/auth/forgot {email}` → 204 sempre (não revela se existe); envia link `PUBLIC_URL/reset?token=…` (1 h)
- `POST /api/v1/auth/reset {token, password}` → 204, derruba sessões
- `POST /api/v1/auth/verify {token}` → 204; ao registrar com SMTP, envia link de verificação (não bloqueia o uso na v1)
- `Mailer { send(to, subject, text): Promise<void> }` — `nodemailer` com `SMTP_URL`; sem SMTP as rotas respondem 404
- [ ] **Step 1: testes** com mailer falso: forgot de email existente envia 1 email com link; inexistente → 204 sem email; reset com token válido troca senha e invalida token; expirado → 400; sem SMTP `features.mail=false` e `forgot` → 404; tela mostra "Esqueci a senha" só com `mail:true`.
- [ ] **Step 2–4:** RED → implementar → GREEN.
