# API da Central

Base: `PUBLIC_URL` (ex.: `https://central.seudominio.com`). OpenAPI completo em `GET /api/v1/openapi.json`.

## Bot API (estilo Telegram)

Chame `https://<servidor>/bot<TOKEN>/<método>` com GET (query), JSON ou form. A resposta é sempre `{"ok":true,"result":...}` ou `{"ok":false,"error_code":400,"description":"..."}`.

| Método | Parâmetros | Retorno |
|---|---|---|
| `getMe` | — | `{id, is_bot, name}` |
| `sendMessage` | `text` (obrigatório), `type` (`conversation` padrão, `notification`, ou seu tipo), `payload` (JSON), `priority` (`low`/`normal`/`high`), `parse_mode` (`Markdown`/`HTML`), `disable_notification`, `reply_markup` (`{inline_keyboard:[[{text, callback_data}]]}`), `reply_to_message_id` | `Message` |
| `editMessageText` | `message_id`, `text`, `reply_markup?` | `Message` |
| `deleteMessage` | `message_id` | `true` |
| `answerCallbackQuery` | `callback_query_id`, `text?` | `true` |
| `getUpdates` | `offset?`, `limit` (1–100), `timeout` (0–50 s) | `Update[]` |
| `setWebhook` | `url` (https), `secret_token?` (vem no header `X-Central-Secret`) | `true` |
| `deleteWebhook` / `getWebhookInfo` | — | `true` / `{url, pending_update_count, last_error_*}` |

Updates: `{update_id, message}` quando você responde no app, `{update_id, callback_query:{id, data, message}}` quando aperta um botão. Também dá pra receber em tempo real por WebSocket: `wss://<servidor>/bot<TOKEN>/ws`.

Limites estourados respondem `429` com `parameters.retry_after` (segundos).

### Exemplos

```bash
# notificação simples
curl "https://central.exemplo.com/bot$TOKEN/sendMessage?text=Deploy%20ok&type=notification"

# pergunta com botões
curl -X POST "https://central.exemplo.com/bot$TOKEN/sendMessage" \
  -H 'content-type: application/json' \
  -d '{"text":"Build #42 falhou. Refazer?","priority":"high","reply_markup":{"inline_keyboard":[[{"text":"Refazer","callback_data":"redo"},{"text":"Ignorar","callback_data":"skip"}]]}}'
```

```python
import requests, time
API = f"https://central.exemplo.com/bot{TOKEN}"
requests.post(f"{API}/sendMessage", json={"text": "Servidor reiniciado"})

offset = None
while True:  # long polling
    r = requests.get(f"{API}/getUpdates", params={"timeout": 30, "offset": offset}).json()
    for u in r["result"]:
        offset = u["update_id"] + 1
        if "callback_query" in u:
            print("botão:", u["callback_query"]["data"])
        else:
            print("resposta:", u["message"]["text"])
```

## Client API (usada pelo app e por fronts alternativos)

Auth por cookie (`POST /api/v1/auth/login`) ou Bearer (`POST /api/v1/auth/token`).

- `POST /api/v1/auth/register|login|token|logout`, `GET /api/v1/me`
- `GET|POST /api/v1/bots`, `PATCH|DELETE /api/v1/bots/:id`, `POST /api/v1/bots/:id/token`
- `GET /api/v1/conversations`
- `GET|POST /api/v1/bots/:id/messages`, `POST /api/v1/bots/:id/callback`, `POST /api/v1/bots/:id/read`
- `GET /api/v1/push/vapid`, `POST|DELETE /api/v1/push/subscriptions`
- `POST /api/v1/admin/invites`, `POST /api/v1/admin/users/:id/password` (admin)
- WebSocket `GET /api/v1/ws` (cookie ou `?token=`): eventos `message.new`, `message.edited`, `message.deleted`, `callback.answered`, `read`
