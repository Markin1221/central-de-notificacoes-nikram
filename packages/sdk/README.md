# @central/sdk

```ts
import { CentralBot } from '@central/sdk';

const bot = new CentralBot(process.env.CENTRAL_TOKEN!, { baseUrl: 'https://central.seudominio.com' });

await bot.notify('Deploy concluído ✅');                       // só avisa
const q = await bot.ask('Build #42 falhou. Refazer?', [['Refazer', 'Ignorar']], { priority: 'high' });

bot.onCallback(async (cb) => {                                 // botão apertado no celular
  if (cb.data === 'Refazer') { await bot.answer(cb.id, 'Refazendo…'); /* ... */ }
});
bot.onMessage((m) => console.log('você respondeu:', m.text));

bot.startPolling();                                            // ou use webhook:
// app.post('/central', (c) => bot.webhookHandler(process.env.CENTRAL_SECRET)(c.req.raw));
```

Qualquer outra linguagem: é só HTTP — veja `docs/api.md`.
