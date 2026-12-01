// Bot de teste da Central — sem dependências (Node 18+).
// Uso (PowerShell):
//   $env:CENTRAL_URL="https://SEU-SERVICO.onrender.com"; $env:CENTRAL_TOKEN="123:abc..."; node examples/bot-teste.mjs
// Uso (bash):
//   CENTRAL_URL=https://SEU-SERVICO.onrender.com CENTRAL_TOKEN=123:abc... node examples/bot-teste.mjs

const BASE = (process.env.CENTRAL_URL || '').replace(/\/$/, '');
const TOKEN = process.env.CENTRAL_TOKEN || '';
if (!BASE || !TOKEN) {
  console.error('Defina CENTRAL_URL e CENTRAL_TOKEN (o token aparece ao criar o bot na aba Bots).');
  process.exit(1);
}

async function call(method, params = {}) {
  const res = await fetch(`${BASE}/bot${TOKEN}/${method}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(params),
  });
  const json = await res.json();
  if (!json.ok) throw new Error(`${method}: ${json.error_code} ${json.description}`);
  return json.result;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const kb = (...rows) => ({ inline_keyboard: rows.map((r) => r.map(([text, data]) => (data.startsWith('http') ? { text, url: data } : { text, callback_data: data }))) });

async function demo() {
  const me = await call('getMe');
  console.log(`Conectado como "${me.name}" (bot ${me.id}). Mandando a demonstração…`);

  await call('sendMessage', { type: 'notification', text: '✅ Deploy da *api-loja* concluído em produção.', parse_mode: 'Markdown' });
  await sleep(1500);

  await call('sendMessage', { type: 'notification', priority: 'low', text: 'CPU do servidor voltou ao normal (12%). Esta é de prioridade baixa: não toca.' });
  await sleep(1500);

  await call('sendMessage', {
    priority: 'high',
    text: '🚨 O build #42 falhou no teste de pagamento. Quer refazer o deploy?',
    reply_markup: kb([['Refazer', 'redo'], ['Ignorar', 'skip']], [['Ver log', 'https://example.com']]),
  });
  await sleep(1500);

  await call('sendMessage', {
    text: 'Me responde qualquer coisa por aqui que eu repito de volta. Comandos: /status, /progresso, /enquete',
  });
}

async function onCallback(cq) {
  console.log('Botão apertado:', cq.data);
  await call('answerCallbackQuery', { callback_query_id: cq.id, text: 'Recebido!' });
  if (cq.data === 'redo') {
    const m = await call('sendMessage', { text: '🔄 Refazendo o deploy… 0%' });
    for (const p of [25, 50, 75]) { await sleep(1200); await call('editMessageText', { message_id: m.message_id, text: `🔄 Refazendo o deploy… ${p}%` }); }
    await sleep(1200);
    await call('editMessageText', { message_id: m.message_id, text: '✅ Deploy refeito com sucesso.' });
  } else if (cq.data === 'skip') {
    await call('sendMessage', { type: 'notification', text: 'Ok, ignorado. Não vou insistir.' });
  } else if (cq.data.startsWith('voto:')) {
    await call('sendMessage', { type: 'notification', text: `Você votou em: ${cq.data.slice(5)}` });
  }
}

async function onMessage(m) {
  console.log('Você escreveu:', m.text);
  const t = m.text.trim().toLowerCase();
  if (t === '/status') {
    await call('sendMessage', { text: `🟢 Tudo no ar.\nUptime: ${Math.round(process.uptime())}s\nHora do bot: ${new Date().toLocaleTimeString('pt-BR')}` });
  } else if (t === '/progresso') {
    const msg = await call('sendMessage', { text: 'Baixando… ▱▱▱▱▱ 0%' });
    for (let i = 1; i <= 5; i++) { await sleep(800); await call('editMessageText', { message_id: msg.message_id, text: `Baixando… ${'▰'.repeat(i)}${'▱'.repeat(5 - i)} ${i * 20}%` }); }
  } else if (t === '/enquete') {
    await call('sendMessage', { text: 'Qual estilo você prefere?', reply_markup: kb([['A · WhatsApp', 'voto:A'], ['B · Neon', 'voto:B'], ['C · Tátil', 'voto:C']]) });
  } else {
    await call('sendMessage', { text: `Você disse: "${m.text}"`, reply_to_message_id: m.message_id });
  }
}

async function poll() {
  let offset;
  console.log('Escutando respostas (Ctrl+C para sair)…');
  for (;;) {
    try {
      const updates = await call('getUpdates', { timeout: 30, offset });
      for (const u of updates) {
        offset = u.update_id + 1;
        try {
          if (u.callback_query) await onCallback(u.callback_query);
          else if (u.message) await onMessage(u.message);
        } catch (e) { console.error('Erro tratando update:', e.message); }
      }
    } catch (e) {
      console.error('Falha ao buscar updates, tentando de novo em 3s:', e.message);
      await sleep(3000);
    }
  }
}

await call('deleteWebhook').catch(() => {});
await demo();
await poll();
