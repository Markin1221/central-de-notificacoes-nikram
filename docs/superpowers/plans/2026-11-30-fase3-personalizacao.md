# Fase 3 — Personalização ao vivo e estilos B/C Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Cada usuário escolhe um estilo pronto (A WhatsApp premium, B Neon, C Tátil) e ajusta cores, tamanhos, cantos, densidade, navegação e ordem do Início ao vivo, sem recarregar; a escolha sincroniza entre aparelhos.

**Architecture:** `LayoutConfig` (zod, versionado) em `packages/shared` descreve tema + layout. Servidor guarda por usuário (`user_layouts`, conta ou aparelho) e avisa os outros aparelhos por WS. No app, um `ThemeProvider` aplica tokens como CSS variables em `:root` e carrega fontes sob demanda; o `AppShell` e o Início leem o layout da config. O editor muda a config em memória (prévia instantânea) e salva com debounce.

**Tech Stack:** o mesmo da Fase 2 (React, TanStack Query, Zustand, Hono, Drizzle, zod, Vitest).

**Spec:** `docs/superpowers/specs/2026-11-29-central-de-notificacoes-design.md` (seções "Personalização ao vivo por usuário" e "Visual: três estilos nativos"; mockups A/B/C no canvas).

## Global Constraints

- Não fazer commits; o dono commita.
- Presets (valores do canvas): **A** fundo `#08110D`, destaque `#25D366`, fonte Plus Jakarta Sans, nav inferior; **B** fundo `#07080D`, superfícies `#0E1018/#11131D`, destaque `#7C5CFF`, secundário `#7CF5FF`, brilho (`glow`), títulos Space Grotesk + corpo Inter + mono JetBrains Mono, **trilho lateral de bots** no celular; **C** fundo `#1C1A1F`, superfícies `#27242B/#2B272F`, destaque `#FFB547`, relevo (`depth`) com botões que afundam, Nunito 900 + DM Sans.
- Mudança de config aplica em < 100 ms sem recarregar a página.
- Config inválida, de versão antiga ou com plugin ausente → cai no padrão do preset sem quebrar o app.
- Contraste ≥ 4.5:1 é verificado ao escolher cor de destaque personalizada; se falhar, o texto sobre o destaque troca para preto ou branco automaticamente.
- Plugins com código novo continuam exigindo rebuild (fora do escopo ao vivo).

## Review Focus

1. Config salva por um app antigo (versão anterior ou campos faltando) → app abre no padrão do preset, nunca tela branca (teste na Task 1).
2. Dois aparelhos abertos: mudar no celular atualiza o PC ao vivo; override "só neste aparelho" não vaza para o outro (teste na Task 2 e 6).
3. Cor de destaque clara (amarelo) → texto dos botões continua legível (teste na Task 3).
4. Arrastar slider rápido não dispara dezenas de PUTs (debounce) e a última posição é a que fica salva (teste na Task 6).
5. Trocar de preset com tela de conversa aberta mantém a rolagem e o texto digitado (teste na Task 4).

---

### Task 1: `LayoutConfig` e presets compartilhados

**Files:** Create `packages/shared/src/layout.ts`, Modify `packages/shared/src/index.ts`; Test `packages/shared/test/layout.test.ts`

**Interfaces:**
- `LayoutConfig = { version: 1, preset: 'A'|'B'|'C', theme: { accent?: string /*#RRGGBB*/, fontScale: number /*0.85–1.3*/, radius: number /*0.5–1.5 multiplicador*/, density: 'compact'|'normal'|'comfortable' }, nav: 'bottom'|'rail'|'auto', home: { sections: ('pending'|'conversations'|'stats')[], hidden: string[] }, plugins: { disabled: string[] } }`
- `PRESETS: Record<'A'|'B'|'C', { tokens: Record<string,string>; fonts: { heading: string; body: string; mono?: string; href: string }; effects: { glow: boolean; depth: boolean }; defaultNav: 'bottom'|'rail' }>`
- `defaultLayout(preset?)`, `parseLayout(raw: unknown): LayoutConfig` (nunca lança: corrige/completa campos, migra versões, cai no padrão)
- [ ] Testes: `parseLayout(null)` → padrão A; `{preset:'B'}` → completa o resto com padrão B; `{version:0, ...}` → migra; `fontScale: 9` → limitado a 1.3; `accent:'vermelho'` → ignorado. RED → implementar → GREEN.

### Task 2: Guardar o layout no servidor

**Files:** Modify `apps/server/src/db/schema.ts` (+ migração), Create `apps/server/src/layout/routes.ts`; Test `apps/server/test/layout.test.ts`

**Interfaces:**
- Tabela `user_layouts(user_id, scope 'account'|'device', device_id text default '', config jsonb, updated_at)`, PK `(user_id, scope, device_id)`
- `GET /api/v1/layout?device=<id>` → `{ account: LayoutConfig|null, device: LayoutConfig|null }`
- `PUT /api/v1/layout {scope, device_id?, config}` → 204; valida com `parseLayout` e limita a 16 KB; emite WS `{kind:'layout.changed', scope, device_id}` para o usuário
- `DELETE /api/v1/layout?scope=device&device=<id>` → 204 (volta a seguir a conta)
- [ ] Testes: PUT conta e GET devolve; override de aparelho separado por `device_id`; outro usuário não lê; config gigante → 413; evento WS chega. RED → GREEN.

### Task 3: Motor de tema no app

**Files:** Create `apps/web/src/theme/{engine.ts,ThemeProvider.tsx,contrast.ts}`, `apps/web/src/ui/theme/{b.css,c.css}` (efeitos `glow`/`depth`); Modify `main.tsx`, `a.css` (tokens viram defaults do preset A); Test `apps/web/test/theme.test.tsx`

**Interfaces:**
- `applyLayout(cfg: LayoutConfig, root = document.documentElement)` — escreve tokens do preset + overrides como CSS vars, `--font-scale`, `--radius-scale`, `--density`; `data-preset`, `data-glow`, `data-depth` no `<html>`; injeta `<link>` da fonte do preset uma vez
- `onAccentText(hex): '#000'|'#fff'` e `contrast(a,b): number` (WCAG)
- `useLayout()` (Zustand): `{ effective: LayoutConfig, account, device, setDraft(cfg), save(scope) }`; efetivo = device ?? account ?? padrão
- [ ] Testes: aplicar B escreve `--accent:#7C5CFF` e `data-glow=true`; `accent:#FFE14D` → `--on-accent:#000`; aplicar duas vezes não duplica `<link>` de fonte. RED → GREEN.

### Task 4: Layout B (trilho de bots) e efeitos C

**Files:** Modify `apps/web/src/ui/AppShell.tsx`; Create `apps/web/src/ui/BotRail.tsx`; Test `apps/web/test/rail.test.tsx`

**Interfaces:** `nav:'rail'` (ou `auto` com preset B) no celular → coluna esquerda de 72px com avatar de cada bot + contador de não lidas + "+" (novo bot), e a navegação principal vira ícones no topo do trilho; tocar num bot abre `/c/:id`. No PC, `rail` fica entre a barra lateral e o conteúdo. Efeitos `depth` (C): botões com sombra inferior que some no `:active`.
- [ ] Testes: preset B mostra trilho com contadores e navega; preset A não mostra; trocar preset com o chat aberto mantém o texto digitado no campo. RED → GREEN.

### Task 5: Início configurável

**Files:** Modify `apps/web/src/screens/Home.tsx`; Create `apps/web/src/screens/home/StatsSection.tsx`; Test `apps/web/test/home-layout.test.tsx`

**Interfaces:** seções renderizadas na ordem de `home.sections`, ocultando `home.hidden`; nova seção `stats` (contadores: precisam de você, mensagens hoje, alertas altos — calculados de `useConversations`).
- [ ] Testes: ordem `['stats','pending']` renderiza nessa ordem; `hidden:['conversations']` some. RED → GREEN.

### Task 6: Tela "Aparência" (editor ao vivo)

**Files:** Create `apps/web/src/screens/Appearance.tsx`; Modify `App.tsx` (rota `/ajustes/aparencia`), `Settings.tsx` (link); Test `apps/web/test/appearance.test.tsx`

**Interfaces:**
- Cartões de preset A/B/C com miniatura; cor de destaque (6 sugestões + seletor livre, com aviso de contraste); sliders: tamanho do texto, cantos; densidade (3 opções); navegação (Automática, Barra inferior, Trilho de bots); Início: subir/descer/ocultar seções; plugins: liga/desliga tipos registrados; "Só neste aparelho" (switch); "Restaurar padrão".
- Cada mudança: `setDraft` (prévia instantânea) + `save` com debounce de 600 ms; `device_id` gerado uma vez e guardado em `localStorage` (try/catch).
- Evento WS `layout.changed` → refaz GET e aplica (se não houver override local).
- [ ] Testes: trocar para C aplica na hora; 20 mudanças de slider em 100 ms → 1 PUT com o último valor; "Só neste aparelho" salva com `scope:'device'`; "Restaurar padrão" faz DELETE/PUT padrão; evento WS de outro aparelho atualiza. RED → GREEN.

### Task 7: Convites pelo app e ajustes pequenos

**Files:** Modify `apps/web/src/screens/Settings.tsx`, `apps/web/src/screens/Login.tsx`, `apps/web/src/core/api.ts`; Test `apps/web/test/settings-admin.test.tsx`

**Interfaces:** `api.admin.invite(): Promise<{code,url}>`; em Ajustes, só para `role:'admin'`, cartão "Convidar alguém" → gera link com botão Copiar; `/login` com sessão ativa redireciona para `/`.
- [ ] Testes: admin vê e gera convite (mostra `url`); usuário comum não vê; logado em `/login` vai para `/`. RED → GREEN.

### Task 8: Sincronizar e entregar

- [ ] Suíte inteira (`server`, `web`, `shared`, `sdk`) verde; `vite build` ok.
- [ ] Copiar arquivos para o repositório do dono (caminho novo por envio) e conferir no aparelho que gravou a versão nova.
- [ ] Atualizar o spec: marcar Fase 3 entregue e decisões tomadas.
