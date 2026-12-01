# Central de Notificações Nikram — Design

Data: 2026-11-29

## Intenção e porquê

Uma alternativa própria ao Telegram/WhatsApp para receber notificações e conversar com os próprios projetos pelo celular (iPhone), sem pagar API do WhatsApp nem conta de desenvolvedor Apple. Cada projeto vira um **bot** que manda mensagens e recebe respostas, no estilo da Bot API do Telegram. Projeto **open source**: qualquer um pode hospedar a própria instância (cloud ou PC de casa) ou usar a instância pública do autor.

## Objetivos

- API HTTP estilo Telegram Bot API, chamável de qualquer projeto/linguagem com `curl`/`fetch`.
- App PWA instalável no iPhone (iOS 16.4+) com Web Push real.
- Conversas bidirecionais: texto, botões inline, respostas livres.
- Multiusuário com cadastro/login; cada usuário tem seus bots isolados.
- Limites (rate limit e cotas) configuráveis por instância — a instância pública usa limites, uma self-host pode desligar.
- Rodar idêntico na cloud ou no PC (Docker Compose), com acesso externo via túnel.
- **Modularidade total**, principalmente no front: layout, telas, tipos de mensagem e funções trocáveis/extensíveis.

## Não-objetivos (v1)

- App nativo iOS (exige conta Apple paga). Android nativo vem na fase 2 (ver Android).
- Grupos, chat entre usuários humanos, chamadas.
- Criptografia ponta a ponta.
- Cobrança/planos pagos e anúncios **implementados** na v1 — mas a arquitetura já deixa espaço (ver Monetização).
- SQLite (o autor não quer).

## Anti-objetivos

- Front acoplado ao backend de forma que trocar layout exija mexer no servidor.
- Depender de serviço pago para funcionar.
- Instância pública sem limites (abuso).

## Restrições

- Web Push no iOS exige HTTPS e o PWA adicionado à tela inicial.
- Precisa rodar em máquina doméstica atrás de NAT sem abrir portas.
- Só Postgres como banco.

## Abordagens consideradas

1. **TypeScript em tudo (escolhida)** — Hono + Drizzle + Postgres no back, React + Vite no front, monorepo com tipos e SDK compartilhados. Uma linguagem, fácil para contribuidores, SDK e plugins naturais. Custo: um pouco mais de memória que Go.
2. Go no back + React no front — binário leve, mas duas linguagens e sem tipos compartilhados.
3. Python (FastAPI) + React — duas linguagens, deploy mais pesado.

NestJS (back) e Next.js (front) foram discutidos; escolhido Hono (enxuto) e Vite (front estático, qualquer um hospeda ou substitui).

## Decisões do autor

- Stack: Hono, Drizzle, Postgres, React + Vite PWA, monorepo TypeScript.
- Multiusuário com cadastro; open source self-host + instância pública opcional com limites.
- API no formato Telegram; mensagens com tipos (notificação simples vs. conversa com botões/resposta).
- Deploy: cloud ou PC, acessível de fora da rede de casa.
- Front totalmente modular; cada usuário personaliza o layout (tamanhos, posições, tema) ao vivo, sem reiniciar/rebuildar o front.
- Android como app nativo/APK via Capacitor (fase 2).
- Possibilidade futura de anúncios com plano pago que os remove.

## Arquitetura

```
 [Projetos/Bots] --HTTP (token do bot)--> [server: Hono API] <--HTTP/WS (sessão)--> [web: PWA React]
        ^                                     |   |                                     ^
        |-- webhook / getUpdates / WS --------'   '-- Web Push (VAPID) -----------------'
                                              |
                                          [Postgres]
```

### Monorepo (pnpm workspaces)

```
apps/server     API Hono (bot API + client API + WS + push + workers)
apps/web        PWA oficial (React + Vite)
apps/mobile     (fase 2) Capacitor para Android
packages/shared tipos e schemas (zod) compartilhados: Message, Update, Button...
packages/sdk    SDK TypeScript para bots (npm)
packages/web-plugin-api  contrato de plugins do front
docker/         Dockerfile(s), docker-compose.yml (server + web + postgres + cloudflared opcional)
docs/           documentação da API e de plugins
```

### Duas APIs no servidor

1. **Bot API** (`/bot<token>/<método>`), estilo Telegram:
   - `sendMessage` (chat_id implícito = dono do bot; `text`, `parse_mode` markdown, `priority`, `silent`, `reply_markup` com botões inline `{text, callback_data}` ou `{text, url}`, `type`)
   - `editMessageText`, `deleteMessage`, `answerCallbackQuery`
   - `getUpdates` (long polling, `offset`, `timeout`)
   - `setWebhook` / `deleteWebhook` / `getWebhookInfo` (com `secret_token` enviado em header)
   - `getMe`
   - Updates: `message` (usuário respondeu texto), `callback_query` (usuário apertou botão).
   - WebSocket opcional para bots: `/bot<token>/ws` recebe updates em tempo real.
2. **Client API** (`/api/v1/...`) usada pelo PWA e por qualquer front alternativo: auth, CRUD de bots, listar conversas/mensagens, enviar resposta, apertar botão, marcar lido, assinaturas push, preferências. WebSocket `/api/v1/ws` para tempo real. Documentada em OpenAPI (gerada a partir dos schemas zod) — isso é o que torna o front substituível.

### Modelo de dados (Postgres, Drizzle)

- `users` (id, email, password_hash, name, created_at, role: admin|user)
- `sessions` (id, user_id, expires_at, user_agent)
- `bots` (id, owner_id, name, avatar, token_hash, webhook_url, webhook_secret, delivery_mode: webhook|polling|ws, muted, default_priority, created_at)
- `messages` (id, bot_id, direction: bot_to_user|user_to_bot, type, text, payload jsonb, reply_markup jsonb, reply_to_id, edited_at, read_at, created_at)
- `updates` (id serial por bot, bot_id, kind, payload jsonb, delivered_at, attempts) — fila de entrega para o bot
- `push_subscriptions` (id, user_id, endpoint, keys jsonb, created_at)
- `rate_limit` em memória (ou tabela) — ver Limites

Token do bot: formato `<bot_id>:<segredo>`, só o hash é guardado.

### Entrega das respostas ao bot

Cada resposta/clique do usuário vira linha em `updates`. Conforme `delivery_mode`:

- **webhook**: worker faz POST com retry exponencial (até N tentativas), header `X-Central-Secret`.
- **polling**: `getUpdates` lê a fila a partir do `offset`.
- **ws**: empurra se conectado; senão fica na fila para polling.

Worker roda no mesmo processo (fila no Postgres com `SELECT ... FOR UPDATE SKIP LOCKED`) — sem Redis na v1.

### Push

Web Push com chaves VAPID geradas no primeiro boot (ou via env). Ao chegar mensagem de bot: grava, emite por WS ao PWA aberto e envia push para as assinaturas do usuário. Bot `muted` ou `silent` não gera push. Título = nome do bot, corpo = texto truncado.

### Autenticação

- Usuário: email + senha (argon2), sessão em cookie httpOnly. Primeiro usuário cadastrado vira admin.
- Config `REGISTRATION=open|invite|closed` para a instância controlar cadastro.
- Bot: token no path (como Telegram).

### Limites (configuráveis por env/painel admin)

- Rate limit por bot (ex.: 30 msg/min) e por usuário na client API.
- Cotas por usuário: máx. bots, máx. mensagens/dia, retenção de mensagens (dias).
- Tamanho máx. de texto.
- Valor `0` = ilimitado (padrão em self-host); instância pública define os seus.
- Respostas 429 com `retry_after`, como o Telegram.

### Front modular (PWA oficial)

- React + Vite + vite-plugin-pwa (service worker para push e offline do shell).
- Separação em camadas: `core` (cliente da API, estado, WS, push) sem UI → `ui` (componentes) → `layouts` (estrutura de telas).
- **Sistema de plugins** (`packages/web-plugin-api`): um plugin registra
  - renderizadores de tipo de mensagem (`type` da mensagem → componente),
  - telas/rotas novas,
  - itens de menu/ações na conversa,
  - temas (tokens CSS).
- Plugins locais em `apps/web/src/plugins/*` habilitados por arquivo de config (`central.config.ts`): escolhe layout, tema, plugins ativos.
- Temas via CSS variables; layout padrão: lista de conversas (um bot = uma conversa) + tela de chat estilo mensageiro.
- Qualquer um pode ignorar o PWA oficial e escrever outro front só com a Client API.

### Personalização ao vivo por usuário

- O layout é descrito por um **JSON de layout** (`LayoutConfig`, schema em `packages/shared`): regiões/slots, quais blocos aparecem, ordem/posição, tamanhos (fonte, espaçamento, densidade, larguras), tema (tokens de cor, fonte, raio) e plugins ligados/desligados.
- O front renderiza a partir desse JSON em tempo de execução; mudar a config re-renderiza na hora (sem reload, sem rebuild).
- **Modo "editar layout"** no app: arrastar blocos para mudar de lugar, sliders para tamanhos, seletor de tema, toggles de plugins.
- Salvo no servidor por usuário (`user_layouts`: user_id, scope: `account|device`, device_id, config jsonb, updated_at). Config da conta sincroniza entre aparelhos; override por aparelho é opcional. Mudança propaga por WS para os outros aparelhos abertos.
- Botão "restaurar padrão". Config inválida (versão antiga/plugin ausente) cai no padrão do bloco sem quebrar o app; `LayoutConfig` tem campo `version` com migração.
- Fora do escopo ao vivo: plugins com **código novo** exigem rebuild (carregar código remoto em runtime foi descartado por segurança).

### Visual: três estilos nativos (escolha do usuário)

Mockups: canvas "Central de Notificações Nikram - telas" (https://claude.ai/artifact/LLmDjmUf4TycxpupCmm2b2), artboards A, B e C. Base comum: tema escuro, tudo bem arredondado, rico (não minimalista), inspirado no WhatsApp.

O app vem com **três presets** (`LayoutConfig` prontos = tema + layout), trocáveis ao vivo em Ajustes › Aparência, e o usuário pode partir de qualquer um para personalizar:

1. **WhatsApp premium (padrão)** — fundo preto OLED com padrão sutil de "papel de parede", uma só cor de destaque (verde #25D366), cards com borda fina, balões com cauda, barra inferior translúcida. Fonte: Plus Jakarta Sans.
2. **Neon** — layout diferente: **trilho lateral** com um ícone por bot (estilo servidores do Discord, com contador de não lidas) + conteúdo à direita. Roxo #7C5CFF e ciano #7CF5FF com brilho, detalhes mono (JetBrains Mono), títulos Space Grotesk.
3. **Tátil** — grafite quente, cards em relevo, botões com "profundidade" que afundam ao tocar, destaque âmbar #FFB547. Fontes Nunito 900 + DM Sans.

Implicações: o layout precisa suportar ao menos dois arranjos de navegação (barra inferior e trilho lateral); tokens de tema por preset (cores, fontes, raios, sombras, efeitos como brilho/relevo); fontes carregadas sob demanda pelo preset ativo. Regras de app em todos: alvos de toque ≥44px, contraste ≥4.5:1, feedback ao tocar, área segura do iPhone respeitada.

Telas desenhadas até agora: Início (nos três estilos) e Conversa (versão anterior, a refazer no estilo A). As demais telas (lista de conversas, ajustes, editor de layout, criar bot, login) ficam para o construtor seguir os presets.

### Monetização (só ganchos na v1)

- `users.plan` (`free|premium`, padrão `free`) e um serviço de **entitlements** no servidor (`can(user, 'no_ads')`, limites por plano). Em self-host tudo liberado por padrão (`MONETIZATION=off`).
- Front tem um **slot de anúncio** como plugin desligado por padrão; só aparece se a instância ativar e o usuário não tiver `no_ads`.
- Rede de anúncios e gateway de pagamento: decididos quando for lançar a instância pública.

### Android (fase 2) — Capacitor

- `apps/mobile`: Capacitor empacotando o build de `apps/web` (mesmo código React) em APK; instalação direta (sideload) ou Play Store (taxa única US$25, opcional).
- Push nativo via **Firebase Cloud Messaging** (grátis). O servidor tem uma camada de **provedores de push** (`PushProvider`: `webpush`, `fcm`; APNs no futuro se houver conta Apple). `push_subscriptions` ganha `provider` e `token`.
- O `core` do front abstrai push/armazenamento/plataforma para que web e Capacitor compartilhem tudo menos esse adaptador.
- Na v1 o Android já usa o PWA (Chrome suporta Web Push e instalação).

### SDK

`packages/sdk` (TypeScript): `new CentralBot(token, { baseUrl })`, `send()`, `onMessage()`, `onCallback()`, suporta polling, webhook (handler para Hono/Express) e WS. Outras linguagens usam HTTP direto (docs com exemplos curl/Python).

### Deploy

- `docker compose up` sobe postgres + server (servindo também o build do web) — mesmo arquivo na cloud e no PC.
- Acesso externo no PC: serviço opcional `cloudflared` no compose (Cloudflare Tunnel, grátis, HTTPS). Alternativa documentada: Tailscale Funnel.
- Configuração toda por variáveis de ambiente (`.env.example`).

### Testes

Vitest no back e front; testes de integração da Bot API contra Postgres real (container de teste).

## Decisões tomadas pelo Claude (revisar)

1. **Compatibilidade com Telegram:** alta nos métodos implementados — envelope `{ok, result}` / `{ok:false, error_code, description}`, nomes de campos do Telegram (`chat_id`, `message_id`, `reply_markup`, `update_id`...), aceita GET, JSON e form-encoded. `chat_id` é opcional (padrão = dono do bot). Meta: libs como python-telegram-bot/telegraf funcionarem nos métodos básicos só trocando a base URL. `parse_mode`: `Markdown` (subset) e `HTML` básico; MarkdownV2 fica para depois.
2. **Tipos de mensagem:** `sendMessage` aceita `type` e `payload` (JSON). Tipos nativos: `notification` (sem campo de resposta, só botões se houver) e `conversation` (permite resposta livre, padrão). Servidor guarda `type`/`payload` sem validar além de tamanho; plugins do front validam e renderizam. Tipo desconhecido → front mostra o `text` como fallback (por isso `text` é sempre obrigatório).
3. **Auth de fronts alternativos:** dois modos — cookie httpOnly (PWA no mesmo domínio) e **Bearer token** (`POST /api/v1/auth/token`) para fronts em outro domínio/clientes nativos. CORS configurável por env (`CORS_ORIGINS`).
4. **Contas na instância pública:** SMTP **opcional**. Com SMTP: verificação de email e reset de senha. Sem SMTP: reset feito pelo admin. `REGISTRATION=invite`: admin gera links de convite no painel (tabela `invites`: code, created_by, used_by, expires_at).
5. **`priority`:** enum `low | normal | high`. `high` → push com `urgency: high` e destaque visual; `low` → sem som/push só aparece no app (equivale a `silent`).
6. **Webhook falhou:** após esgotar retries (padrão 8, backoff exponencial até ~1h) o update continua na fila disponível via `getUpdates`, e `getWebhookInfo` e o painel do bot mostram `last_error_message`/`pending_update_count`. Updates expiram junto com a retenção.

## Deixado para quem construir

- Bibliotecas exatas de UI/estado/estilo no front (sugestão: TanStack Query + Zustand + CSS modules/Tailwind).
- Formato de migrações e seeds.
- Layout visual detalhado do PWA.
- Detalhes do painel admin (pode ser simples na v1).

## Status

- **Fase 1 (servidor)** — entregue.
- **Fase 2 (app PWA estilo A, push, SDK, email opcional)** — entregue.
- **Fase 3 (personalização ao vivo)** — entregue: presets A/B/C, cor de destaque com checagem de contraste, tamanho do texto (zoom da área de conteúdo), cantos, espaçamento, navegação (barra inferior / trilho de bots / barra lateral no PC), ordem e visibilidade das seções do Início, liga/desliga tipos de mensagem, "só neste aparelho" e sincronização ao vivo entre aparelhos; convites pelo app (admin).
- **Fase 4 (Android nativo)** — entregue: projeto Capacitor 7 em modo remoto (`apps/mobile`, abre o servidor publicado), push nativo via FCM opcional (`FCM_SERVICE_ACCOUNT` no servidor, `google-services.json` no build), APK gerado por GitHub Actions. Sem Firebase, o APK funciona e o push segue pelo navegador.
