# Central de Notificações — API de bots

Guia de referência para mandar notificações e conversar com o app a partir de qualquer projeto. A API segue o formato da Bot API do Telegram, então quem já fez bot de Telegram reconhece quase tudo.

> Nos exemplos, `https://SEU-SERVIDOR` é o endereço da sua instância e `TOKEN` é o token do seu bot — troque pelo seu.

## Sumário

1. [Começo rápido](#começo-rápido)
2. [Como chamar a API](#como-chamar-a-api)
3. [Respostas e erros](#respostas-e-erros)
4. [Mensagens](#mensagens)
5. [Botões](#botões)
6. [Receber respostas do usuário](#receber-respostas-do-usuário)
7. [Referência dos métodos](#referência-dos-métodos)
8. [Objetos](#objetos)
9. [Limites](#limites)
10. [SDK para Node](#sdk-para-node)
11. [Receitas](#receitas)

---

## Começo rápido

1. No app, abra **Bots › Novo bot**, dê um nome e copie o token. Ele aparece uma vez só. Se perder, use **Gerar novo token**.
2. Mande a primeira notificação:

```bash
curl -X POST "https://SEU-SERVIDOR/botTOKEN/sendMessage" \
  -H "content-type: application/json" \
  -d '{"text":"✅ Deploy concluído","type":"notification"}'
```

3. A mensagem aparece na conversa do bot e, se as notificações estiverem ativadas no aparelho, chega como push.

---

## Como chamar a API

```
POST https://SEU-SERVIDOR/bot<TOKEN>/<método>
```

- O token tem o formato `123:AbCdEf...`. Quem tem o token controla o bot, então guarde-o como senha (variável de ambiente, nunca no código).
- Os parâmetros podem ir como **JSON** (`content-type: application/json`), **formulário** (`application/x-www-form-urlencoded` ou `multipart/form-data`) ou **query string**. Se o mesmo parâmetro vier em mais de um lugar, o corpo vence.
- `GET` também funciona, útil para testar no navegador: `https://SEU-SERVIDOR/botTOKEN/getMe`.
- Documentação interativa (Swagger) da instância: `https://SEU-SERVIDOR/docs`.

---

## Respostas e erros

Sucesso:

```json
{ "ok": true, "result": { ... } }
```

Erro:

```json
{ "ok": false, "error_code": 400, "description": "Bad Request: message text is empty" }
```

| Código | Quando acontece |
|---|---|
| 400 | Parâmetro faltando ou inválido. A `description` diz qual. |
| 401 | Token errado, bot apagado ou conta do dono desativada. |
| 404 | Método não existe. |
| 409 | Conflito de modo de entrega (ex.: `getUpdates` com webhook ativo). |
| 429 | Limite de envio atingido. Espere `parameters.retry_after` segundos. |

Exemplo de 429:

```json
{ "ok": false, "error_code": 429, "description": "Too Many Requests: retry after 12", "parameters": { "retry_after": 12 } }
```

---

## Mensagens

### Tipos

| `type` | Para quê | Como aparece |
|---|---|---|
| `notification` | Avisos do sistema: deploy, erro, alerta | Cartão de notificação; entra em "Precisam de você" quando tem botões |
| `conversation` (padrão) | Papo com o usuário | Balão de conversa; o usuário pode responder |
| outro texto | Tipos próprios (até 64 caracteres) | Balão comum, ou o renderizador de um plugin com esse nome |

### Prioridade

| `priority` | Push | Visual |
|---|---|---|
| `low` | Não toca | Esmaecida |
| `normal` (padrão do bot) | Toca | Normal |
| `high` | Toca com urgência alta | Destaque vermelho e selo "Alta prioridade" |

A prioridade padrão de cada bot pode ser trocada no app. `disable_notification: true` entrega sem push em qualquer prioridade.

### Alarme para urgentes

Em **Bots › Ligar alarme**, as mensagens com `priority: "high"` daquele bot viram alarme:

- **App aberto (iPhone, Android, PC):** tela vermelha em cheio com som até tocar em "Vi" ou "Abrir conversa".
- **App Android (APK):** toca como despertador, com som em loop e tela cheia mesmo com o celular bloqueado (precisa do Firebase configurado).
- **iPhone e navegadores:** a notificação se repete a cada 15 s por 3 min, depois a cada minuto até 30 min e a cada 5 min até 2 h.
- **E-mail:** se o servidor tiver e-mail configurado, manda um aviso depois de 3 min sem resposta.

O alarme para quando você abre a conversa (ou toca em "Vi"), quando a prioridade baixa de `high`, quando o bot apaga a mensagem, ou quando o bot é silenciado. Nada muda na chamada da API: basta mandar com prioridade alta.

### Formatação

`parse_mode` aceita `Markdown` ou `HTML`. Sem ele, o texto vai puro. Tudo é higienizado no app, então scripts e atributos perigosos são removidos.

```json
{ "text": "*Build #42* falhou em `checkout`", "parse_mode": "Markdown" }
```

### Responder a uma mensagem

Use `reply_to_message_id` com o id de uma mensagem da mesma conversa. O app mostra a citação acima do balão.

### Dados extras

`payload` aceita qualquer JSON (até `MAX_PAYLOAD_BYTES`, padrão 16 KB; acima disso a API responde 400). Ele não aparece para o usuário, mas volta junto da mensagem e é útil para plugins ou para o próprio bot.

---

## Botões

Botões ficam embaixo da mensagem (teclado inline), em até 10 linhas de até 8 botões.

```json
{
  "text": "🚨 O build #42 falhou. Refazer?",
  "type": "notification",
  "priority": "high",
  "reply_markup": {
    "inline_keyboard": [
      [ { "text": "🔁 Refazer", "callback_data": "redo:42" }, { "text": "Ignorar", "callback_data": "skip:42" } ],
      [ { "text": "Ver log", "url": "https://ci.exemplo.com/42" } ]
    ]
  }
}
```

- `callback_data`: até 64 bytes. Quando o usuário toca, o bot recebe um `callback_query` (veja abaixo).
- `url`: abre o link no navegador. Não gera update.
- Texto do botão: até 64 caracteres.

Depois de tratar o toque, chame `answerCallbackQuery` (o app mostra "Enviado" ao usuário) e, se quiser, `editMessageText` para mostrar o resultado na própria mensagem.

---

## Receber respostas do usuário

Quando o usuário escreve na conversa ou toca num botão, a Central cria um **update** para o bot. Há três jeitos de recebê-los; escolha um por bot.

### 1. Long polling (`getUpdates`) — o mais simples

O bot pergunta de tempos em tempos. Funciona atrás de NAT, sem servidor público.

```bash
curl "https://SEU-SERVIDOR/botTOKEN/getUpdates?timeout=30"
```

- `timeout` (0–50 s): segura a requisição até chegar algo.
- `offset`: mande `último update_id + 1` para confirmar os anteriores. Update entregue e não confirmado volta depois de 30 segundos.
- `limit` (1–100, padrão 100).

### 2. Webhook (`setWebhook`) — a Central chama você

```bash
curl -X POST "https://SEU-SERVIDOR/botTOKEN/setWebhook" \
  -H "content-type: application/json" \
  -d '{"url":"https://meuapp.com/central","secret_token":"um-segredo-forte"}'
```

- A URL precisa ser `https` e pública.
- Cada update chega como `POST` com o JSON do update. Com `secret_token`, vem o cabeçalho `X-Central-Secret` — confira antes de aceitar.
- Responda `2xx` em até 10 segundos. Se falhar, a Central tenta de novo com espera crescente (2 s, 4 s, 8 s… até 1 h) por até 8 tentativas (configurável). Erros aparecem em `getWebhookInfo` e no app.
- Com webhook ativo, `getUpdates` responde 409. Use `deleteWebhook` para voltar ao polling.

### 3. WebSocket — tempo real

```
wss://SEU-SERVIDOR/botTOKEN/ws
```

Cada update chega como uma mensagem de texto JSON. Os pendentes são enviados ao conectar. Não funciona com webhook ativo (fecha com código `4409`); token inválido fecha com `4401`.

---

## Referência dos métodos

### getMe

Confere o token. Sem parâmetros.

```json
{ "ok": true, "result": { "id": 7, "is_bot": true, "name": "Deploy bot" } }
```

### sendMessage

Envia uma mensagem para o dono do bot. Retorna o [`Message`](#message) criado.

| Parâmetro | Tipo | Obrigatório | Descrição |
|---|---|---|---|
| `text` | string | sim | 1 até o limite da instância (padrão 4096 caracteres) |
| `type` | string | não | `notification`, `conversation` (padrão) ou tipo próprio |
| `priority` | `low` \| `normal` \| `high` | não | Padrão: prioridade do bot |
| `parse_mode` | `Markdown` \| `HTML` | não | Formatação do texto |
| `reply_markup` | [InlineKeyboardMarkup](#inlinekeyboardmarkup) | não | Botões |
| `reply_to_message_id` | integer | não | Mensagem citada |
| `disable_notification` | boolean | não | Entrega sem push |
| `payload` | qualquer JSON | não | Dados extras |
| `chat_id` | number \| string | não | Aceito por compatibilidade com o Telegram e ignorado (a conversa é sempre com o dono) |

### sendPhoto

Envia uma foto, com legenda opcional. Aceita JPEG, PNG, WebP e GIF. Retorna o [`Message`](#message) criado.

| Parâmetro | Tipo | Obrigatório | Descrição |
|---|---|---|---|
| `photo` | arquivo ou base64 | sim | Arquivo em `multipart/form-data`, ou texto base64 no JSON. Link (URL) não é aceito. |
| `caption` | string | não | Legenda |

Os outros parâmetros (`type`, `priority`, `parse_mode`, `reply_markup`, `reply_to_message_id`, `disable_notification`, `payload`) são os mesmos do `sendMessage`.

```bash
curl "https://SEU-SERVIDOR/botTOKEN/sendPhoto" -F "photo=@grafico.png" -F "caption=Vendas de hoje"
```

### getPhoto

Baixa uma foto da conversa, como a que o usuário mandou. Parâmetro: `photo_id` (o `photo.id` da mensagem). Responde com a imagem, não com JSON.

```bash
curl -o foto.jpg "https://SEU-SERVIDOR/botTOKEN/getPhoto?photo_id=ID"
```

### editMessageText

Troca o texto (e opcionalmente os botões) de uma mensagem do bot. O app marca como "editada".

| Parâmetro | Tipo | Obrigatório |
|---|---|---|
| `message_id` | integer | sim |
| `text` | string | sim |
| `reply_markup` | InlineKeyboardMarkup | não — sem ele, mantém os botões atuais; mande `{"inline_keyboard":[]}` para tirar |
| `priority` | `low` \| `normal` \| `high` | não — muda a prioridade junto (veja `setMessagePriority`) |

### setMessagePriority

Muda a prioridade de uma mensagem que já chegou, sem marcar como "editada". Útil para escalar um aviso que piorou.

| Parâmetro | Tipo | Obrigatório |
|---|---|---|
| `message_id` | integer | sim |
| `priority` | `low` \| `normal` \| `high` | sim |

Se o bot tem **alarme** ligado e a mensagem ainda não foi lida, subir para `high` começa o alarme na hora. Baixar de `high` para outra prioridade para o alarme. O usuário também pode mudar a prioridade no app (tocar na mensagem › Baixa, Normal ou Alta).

```bash
curl -X POST "https://SEU-SERVIDOR/botTOKEN/setMessagePriority" \
  -H "content-type: application/json" -d '{"message_id":42,"priority":"high"}'
```

### deleteMessage

Apaga uma mensagem do bot. Parâmetro: `message_id`. Retorna `true`.

### answerCallbackQuery

Confirma o toque num botão.

| Parâmetro | Tipo | Obrigatório | Descrição |
|---|---|---|---|
| `callback_query_id` | string | sim | O `id` do `callback_query` recebido |
| `text` | string | não | Até 200 caracteres, mostrado ao usuário |

### getUpdates

Veja [long polling](#1-long-polling-getupdates--o-mais-simples). Retorna uma lista de [`Update`](#update).

### setWebhook

| Parâmetro | Tipo | Obrigatório | Descrição |
|---|---|---|---|
| `url` | string | sim | URL `https` pública |
| `secret_token` | string | não | 1–256 caracteres `A-Z a-z 0-9 _ -`; volta no cabeçalho `X-Central-Secret` |

### deleteWebhook

Desliga o webhook e volta ao modo polling. Os updates pendentes continuam na fila.

### getWebhookInfo

```json
{ "ok": true, "result": { "url": "https://meuapp.com/central", "pending_update_count": 0, "last_error_date": 1764700000, "last_error_message": "HTTP 502" } }
```

---

## Objetos

### Message

```json
{
  "message_id": 42,
  "date": 1764700000,
  "text": "✅ Deploy concluído",
  "photo": null,
  "parse_mode": null,
  "type": "notification",
  "payload": null,
  "priority": "normal",
  "reply_markup": null,
  "reply_to_message_id": null,
  "from": { "id": 7, "is_bot": true, "name": "Deploy bot" },
  "edit_date": 1764700100
}
```

`date` e `edit_date` são Unix timestamp em segundos. Em mensagens do usuário, `from.is_bot` é `false`.

Quando há foto, `photo` é `{ "id", "mime", "size", "width", "height" }` e `text` é a legenda, que pode vir vazia. Baixe a imagem com [`getPhoto`](#getphoto).

### Update

Sempre tem `update_id` e **um** destes campos:

Mensagem do usuário:

```json
{ "update_id": 1001, "message": { "message_id": 43, "text": "manda o status", "from": { "id": 3, "is_bot": false, "name": "Nikram" }, "...": "..." } }
```

Toque em botão:

```json
{ "update_id": 1002, "callback_query": { "id": "42:9f1c", "data": "redo:42", "message": { "message_id": 42, "...": "..." } } }
```

### InlineKeyboardMarkup

```json
{ "inline_keyboard": [ [ { "text": "Sim", "callback_data": "yes" }, { "text": "Abrir", "url": "https://..." } ] ] }
```

Cada botão tem `text` e **um** entre `callback_data` e `url`.

---

## Limites

Cada instância define os seus (o admin vê em **Ajustes › Administração › Limites**). `0` quer dizer sem limite.

| Variável | Padrão | O que limita |
|---|---|---|
| `MAX_TEXT_LENGTH` | 4096 | Caracteres por mensagem |
| `MAX_PAYLOAD_BYTES` | 16384 | Tamanho do `payload` (JSON) de cada mensagem |
| `MAX_PHOTO_BYTES` | 3000000 | Tamanho de cada foto (3 MB) |
| `PHOTO_STORAGE_BYTES` | 200000000 | Total de fotos por conta (200 MB). Passou disso, as mais antigas são apagadas; a mensagem fica. |
| `BOT_RATE_PER_MIN` | 0 | `sendMessage` + `sendPhoto` + `editMessageText` por minuto, por bot |
| `MAX_MSGS_PER_DAY` | 0 | Mensagens por dia, somando os bots da conta |
| `MAX_BOTS_PER_USER` | 0 | Bots por conta |
| `WEBHOOK_MAX_ATTEMPTS` | 8 | Tentativas de entrega do webhook |
| `RETENTION_DAYS` | 0 | Dias que as mensagens ficam guardadas |

---

## SDK para Node

O pacote `@central/sdk` (pasta `packages/sdk` do repositório) não tem dependências e roda em Node 18+, Bun, Deno e Workers.

```ts
import { CentralBot } from '@central/sdk';

const bot = new CentralBot(process.env.CENTRAL_TOKEN!, { baseUrl: process.env.CENTRAL_URL });

await bot.notify('✅ Deploy concluído');
await bot.send('Oi!', { priority: 'low' });
await bot.ask('Refazer o deploy?', [['Refazer', 'Ignorar'], [{ text: 'Ver log', url: 'https://ci.exemplo.com/42' }]]);

bot.onMessage(async (m) => { await bot.send(`Você disse: ${m.text}`, { reply_to_message_id: m.message_id }); });
bot.onCallback(async (q) => {
  await bot.answer(q.id, 'Ok!');
  if (q.data === 'Refazer') await bot.edit(q.message.message_id, '🔁 Refazendo…');
});

const polling = bot.startPolling(); // ou use bot.webhookHandler('segredo') num servidor HTTP
// await polling.stop();
```

| Método do SDK | Equivale a |
|---|---|
| `send(text, opts)` | `sendMessage` |
| `notify(text, opts)` | `sendMessage` com `type: "notification"` |
| `ask(text, botões, opts)` | `sendMessage` com teclado; string vira botão com `callback_data` igual ao texto |
| `edit(id, text, opts)` | `editMessageText` |
| `delete(id)` | `deleteMessage` |
| `call('setMessagePriority', { message_id, priority })` | `setMessagePriority` |
| `answer(id, text?)` | `answerCallbackQuery` |
| `call(método, params)` | Qualquer método |
| `startPolling({ timeout })` | Loop de `getUpdates` com `offset` |
| `webhookHandler(secret?)` | Handler `Request → Response` que confere `X-Central-Secret` |

Erros viram `CentralError` com `code`, `description` e `retryAfter`.

---

## Receitas

**Shell / cron — avisar quando um backup termina**

```bash
#!/bin/sh
if ./backup.sh; then MSG="✅ Backup ok"; P=normal; else MSG="❌ Backup falhou"; P=high; fi
curl -s -X POST "$CENTRAL_URL/bot$CENTRAL_TOKEN/sendMessage" \
  -H "content-type: application/json" \
  -d "{\"text\":\"$MSG\",\"type\":\"notification\",\"priority\":\"$P\"}" > /dev/null
```

**GitHub Actions — avisar no fim do deploy**

```yaml
- name: Avisar na Central
  if: always()
  run: |
    curl -s -X POST "${{ secrets.CENTRAL_URL }}/bot${{ secrets.CENTRAL_TOKEN }}/sendMessage" \
      -H "content-type: application/json" \
      -d '{"text":"Deploy ${{ job.status }} em ${{ github.repository }}","type":"notification","priority":"${{ job.status == 'success' && 'normal' || 'high' }}"}'
```

**Python — sem bibliotecas**

```python
import json, os, urllib.request

def central(method, **params):
    url = f"{os.environ['CENTRAL_URL']}/bot{os.environ['CENTRAL_TOKEN']}/{method}"
    req = urllib.request.Request(url, json.dumps(params).encode(), {"content-type": "application/json"})
    with urllib.request.urlopen(req) as r:
        return json.load(r)["result"]

central("sendMessage", text="🐍 Script terminou", type="notification")
```

**Barra de progresso com uma mensagem só**

```js
const m = await bot.send('⏳ Processando… 0%');
for (const p of [25, 50, 75]) await bot.edit(m.message_id, `⏳ Processando… ${p}%`);
await bot.edit(m.message_id, '✅ Pronto!');
```
