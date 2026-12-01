# Fase 4 — Android nativo (Capacitor + FCM) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** APK Android da Central com push nativo (Firebase Cloud Messaging), instalável direto (sideload) ou pela Play Store, reaproveitando o app web.

**Architecture:** `apps/mobile` é um projeto Capacitor em **modo remoto**: o APK abre o site publicado (`CENTRAL_URL`, ex. o Render), então o app atualiza sozinho a cada deploy e o login continua no mesmo domínio. Plugins nativos (push, status bar) funcionam por cima. O app web detecta `Capacitor.isNativePlatform()` e troca o adaptador de push (Web Push → FCM). O servidor ganha o provedor `fcm` na camada `PushProvider`. O APK é gerado por GitHub Actions (sem precisar do Android Studio).

**Tech Stack:** Capacitor 7+ (`@capacitor/core`, `@capacitor/android`, `@capacitor/push-notifications`, `@capacitor/status-bar`, `@capacitor/assets`), `firebase-admin` (servidor), GitHub Actions (`actions/setup-java`, Gradle).

**Spec:** `docs/superpowers/specs/2026-11-29-central-de-notificacoes-design.md` (seção "Android (fase 2) — Capacitor").

## Global Constraints

- Não fazer commits; o dono commita.
- `appId`: `com.nikram.central`; nome: `Central`.
- Credenciais nunca no repositório: `google-services.json` e a conta de serviço do Firebase entram por segredo (GitHub Actions secrets / variável do Render `FCM_SERVICE_ACCOUNT` em base64).
- Sem FCM configurado no servidor, tudo continua funcionando com Web Push (o provedor `fcm` simplesmente não é registrado).
- Canal de notificação Android `mensagens` com importância alta; prioridade `high` da mensagem → `priority: 'high'` no FCM; `low`/silenciado → não envia (mesmas regras do Web Push).
- Passos manuais do dono (criar projeto Firebase, baixar arquivos, colocar segredos) documentados em português no README.

## Review Focus

1. Token FCM inválido/desinstalado (`messaging/registration-token-not-registered`) → assinatura removida, sem erro para o bot (teste na Task 1).
2. Usuário nega permissão de notificação no Android 13+ → Ajustes mostra como liberar, nada quebra (teste na Task 3).
3. Tocar numa notificação com o app fechado abre a conversa certa (teste na Task 3).
4. App aberto no navegador comum continua usando Web Push (não tenta carregar plugin nativo) (teste na Task 3).
5. Sem internet ao abrir o APK → tela de erro amigável com "Tentar de novo" em vez de página em branco (Task 2).

---

### Task 1: Provedor FCM no servidor

**Files:** Create `apps/server/src/push/fcm.ts`; Modify `config.ts` (`FCM_SERVICE_ACCOUNT?` base64 JSON), `index.ts`, `push/dispatch.ts` (payload por provedor); Test `apps/server/test/fcm.test.ts`

**Interfaces:**
- `createFcmProvider(send: (msg: FcmMessage) => Promise<void>): PushProvider` e `fcmFromServiceAccount(b64): PushProvider` (usa `firebase-admin` `getMessaging().send`)
- `FcmMessage = { token, notification?: { title, body }, data: Record<string,string>, android: { priority: 'high'|'normal', notification?: { channelId: 'mensagens', tag: 'bot-<id>' } } }`
- erro `registration-token-not-registered` / `invalid-registration-token` → `'gone'`
- [ ] Testes (send falso): mensagem normal → `priority:'normal'`, `channelId:'mensagens'`, `data.botId`; `high` → `priority:'high'`; erro de token → assinatura apagada; sem `FCM_SERVICE_ACCOUNT` o provedor não é criado. RED → GREEN.

### Task 2: Projeto Capacitor

**Files:** Create `apps/mobile/{package.json,capacitor.config.ts,README.md}`, `apps/mobile/offline/index.html` (tela "Sem conexão" + Tentar de novo), `apps/mobile/assets/` (ícone/splash a partir de `apps/web/scripts/icon.svg`); gerar `apps/mobile/android/` com `npx cap add android`

**Interfaces:** `capacitor.config.ts`: `appId:'com.nikram.central'`, `appName:'Central'`, `webDir:'offline'`, `server: { url: process.env.CENTRAL_URL, cleartext: false, errorPath: 'index.html' }`, `plugins.PushNotifications.presentationOptions: ['badge','sound','alert']`; `AndroidManifest`: permissão `POST_NOTIFICATIONS`; canal `mensagens` criado no `MainActivity`.
- [ ] `npx cap sync android` sem erro; `CENTRAL_URL` ausente → script falha com mensagem clara.

### Task 3: Push nativo no app web

**Files:** Create `apps/web/src/core/native.ts`; Modify `core/push.ts`, `main.tsx`; Test `apps/web/test/native-push.test.ts`

**Interfaces:**
- `isNative(): boolean` (via `Capacitor.isNativePlatform()`, import dinâmico só quando `window.Capacitor` existe)
- `nativePushEnv(): PushEnv`-equivalente: `pushSupport()` → `'ok' | 'denied'`; `enablePush(api)` → `requestPermissions` → `register` → evento `registration` → `api.push.subscribe({provider:'fcm', token})` (ajustar `api.push.subscribe` para aceitar `{provider:'fcm', token}`)
- `listenNotificationTaps(navigate)` → `pushNotificationActionPerformed` com `data.botId` → `navigate('/c/<id>')`
- [ ] Testes com Capacitor falso: nativo + permitido → assina com `provider:'fcm'`; negado → `'denied'` e nada é enviado; toque com `botId:7` navega para `/c/7`; navegador comum continua no caminho Web Push. RED → GREEN.

### Task 4: Build do APK no GitHub Actions

**Files:** Create `.github/workflows/android.yml`; Modify `README.md` (seção Android)

**Interfaces:** gatilho manual (`workflow_dispatch`) e tags `android-v*`; passos: checkout → Node + pnpm → `pnpm -F mobile sync` (com `CENTRAL_URL` de `vars.CENTRAL_URL`) → escreve `google-services.json` a partir de `secrets.GOOGLE_SERVICES_JSON_B64` → Java 21 → `./gradlew assembleDebug` (e `assembleRelease` assinado se existir `secrets.ANDROID_KEYSTORE_B64`) → artefato `central-android.apk`.
- [ ] Workflow válido (`actionlint` se disponível); README explica: criar projeto Firebase, adicionar app Android `com.nikram.central`, baixar `google-services.json`, gerar conta de serviço, colocar os segredos no GitHub e no Render, rodar o workflow e instalar o APK.

### Task 5: Verificar e entregar

- [ ] Suítes `server`, `web`, `shared`, `sdk` verdes; `vite build` ok; `cap sync` ok.
- [ ] Copiar arquivos para o repositório do dono (caminho novo por envio) e conferir no aparelho.
- [ ] Atualizar o Status do spec.
