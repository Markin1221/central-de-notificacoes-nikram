# Central de Notificações Nikram

Uma central própria de notificações e conversas para os seus projetos: cada projeto vira um **bot** que manda mensagens (com botões) para o seu celular e recebe suas respostas, numa API no estilo do Telegram. Open source e self-host.

> Servidor + app (PWA) prontos. Abra o endereço do servidor no celular para usar o app. Design: `docs/superpowers/specs/`.

## Rodar

```bash
cp .env.example .env          # ajuste se quiser
docker compose up -d --build  # sobe Postgres + servidor em http://localhost:3000
```

### No seu PC, acessível de fora (sem abrir porta)

1. Crie um túnel em Cloudflare Zero Trust › Networks › Tunnels e aponte o hostname público para `http://server:3000`.
2. Coloque o token em `CLOUDFLARE_TUNNEL_TOKEN` no `.env` e o endereço público em `PUBLIC_URL`.
3. `docker compose --profile tunnel up -d --build`

HTTPS é obrigatório para o push funcionar no iPhone; o túnel já entrega isso.

### Na cloud

Qualquer VPS com Docker: mesmo `docker compose up -d --build`, atrás de um proxy com HTTPS (Caddy, Traefik) ou do mesmo túnel.

## Primeiro uso

```bash
# o primeiro usuário vira admin
curl -c cj -H 'content-type: application/json' -d '{"email":"voce@ex.com","password":"uma-senha-boa","name":"Você"}' localhost:3000/api/v1/auth/register
curl -b cj -H 'content-type: application/json' -d '{"name":"Deploy bot"}' localhost:3000/api/v1/bots   # guarde o "token"
curl "localhost:3000/bot<TOKEN>/sendMessage?text=Funcionou"
```

Referência completa: [`docs/api.md`](docs/api.md). Pra ver e testar no navegador: **http://localhost:3000/docs** (Swagger). Faça login em `POST /api/v1/auth/login` ali mesmo (o cookie fica salvo) ou use "Authorize" com o token de `/api/v1/auth/token`.

## Configuração

Tudo por variável de ambiente; veja `.env.example`. Limites com `0` = ilimitado (padrão para self-host). `REGISTRATION=invite|closed` fecha o cadastro na sua instância.

## Instalar no celular

- **iPhone (iOS 16.4+):** abra o endereço no Safari › Compartilhar › **Adicionar à Tela de Início**. Abra pelo ícone e ative as notificações em Ajustes.
- **Android:** abra no Chrome › menu › **Instalar app**.

## Desenvolvimento

```bash
pnpm install
pnpm -F server dev                     # precisa de DATABASE_URL
pnpm -F web dev                        # app em http://localhost:5173 (proxy para o servidor)
TEST_DATABASE_URL=postgres://postgres@localhost:5432/postgres pnpm test
```

Os testes criam um banco temporário por arquivo no Postgres de `TEST_DATABASE_URL`.

## App Android (APK)

O APK abre o seu servidor publicado (ex.: o Render), então ele se atualiza sozinho a cada deploy, igual ao app instalado pelo navegador.

### Gerar o APK (sem Android Studio)

1. No GitHub do projeto: **Settings › Secrets and variables › Actions › Variables › New variable**: `CENTRAL_URL` = `https://<seu-servico>.onrender.com`.
2. **Actions › Android APK › Run workflow**.
3. Quando terminar, baixe o artefato **central-android**, descompacte e abra o `.apk` no celular (permita "instalar apps desconhecidos" quando o Android pedir).

### Notificações nativas (opcional, Firebase — grátis)

Sem isso o APK funciona normalmente, só não recebe push nativo (use o app pelo navegador para avisos).

1. Em console.firebase.google.com, crie um projeto e **adicione um app Android** com o pacote `com.nikram.central`. Baixe o `google-services.json`.
2. Em **Configurações do projeto › Contas de serviço › Gerar nova chave privada**, baixe o JSON da conta de serviço.
3. Converta os dois para base64 (PowerShell: `[Convert]::ToBase64String([IO.File]::ReadAllBytes("arquivo.json"))`).
4. No GitHub, crie o segredo `GOOGLE_SERVICES_JSON_B64` com o primeiro; no Render, a variável `FCM_SERVICE_ACCOUNT` com o segundo.
5. Rode o workflow de novo, instale o APK novo e ative as notificações em **Ajustes**.

Para publicar na Play Store, gere uma keystore e coloque `ANDROID_KEYSTORE_B64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS` e `ANDROID_KEY_PASSWORD` nos segredos: o workflow passa a gerar também o APK assinado (release).
