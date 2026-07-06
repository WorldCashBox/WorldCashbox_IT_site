# Assistant API (Ollama + Edge TTS)

Node.js-сервер для AI-консультанта: **Ollama `qwen2.5:3b`** + fallback FAQ + Edge TTS.

## Требования

1. [Ollama](https://ollama.com/) запущена
2. `ollama pull qwen2.5:3b` (основная), опционально `qwen2.5:1.5b`
3. Интернет для Edge TTS

### Если Ollama падает с CUDA

```powershell
.\scripts\start-ollama-cpu.ps1
```

Скрипт выставляет `OLLAMA_LLM_LIBRARY=cpu_avx2` — без этого Ollama лезет на GTX 1060 и падает с CUDA.

Пока Ollama недоступна — чат работает по FAQ (быстрые ответы + озвучка).

## Локальный запуск

```bash
npm run assistant:knowledge   # пересобрать knowledge-base.md (после правок контента)
npm run assistant:dev         # API на :3100
npm run dev                   # Astro + прокси /api/assistant
```

## Эндпоинты

| Метод | URL | Описание |
|-------|-----|----------|
| GET | `/health` | Проверка сервера и Ollama |
| GET | `/api/assistant/suggestions` | Быстрые темы для виджета (из `faq.json`) |
| POST | `/api/assistant/chat` | `{ "message": "..." }` → ответ LLM + озвучка |
| POST | `/api/contact` | Заявка с формы → Bitrix24 / webhook |

## Заявки с формы (`POST /api/contact`)

Форма уже на сайте (`Contact.astro`). Backend отправляет заявку **на email** (SMTP).

| Канал | Переменные | Что делает |
|-------|------------|------------|
| **Email** | `SMTP_*`, `CONTACT_TO` | Письмо на вашу почту |
| Bitrix24 | `BITRIX24_WEBHOOK_URL` | Опционально |
| Webhook | `CONTACT_WEBHOOK_URL` | Опционально |

### Почта (SMTP)

1. Скопируйте `.env.example` → `.env`
2. Заполните SMTP и `CONTACT_TO`
3. Перезапустите `npm run assistant:dev`

```env
CONTACT_TO=worldcashbox24@mail.ru
SMTP_HOST=smtp.mail.ru
SMTP_PORT=465
SMTP_USER=worldcashbox24@mail.ru
SMTP_PASS=пароль_приложения
```

Для Mail.ru / Yandex создайте **пароль приложения** в настройках почты (не основной пароль).

СБИС подключайте отдельно — например, через синхронизацию почтового ящика или правила в CRM.

## Переменные окружения

| Переменная | Описание |
|------------|----------|
| `ASSISTANT_PORT` | Порт (по умолчанию 3100) |
| `ASSISTANT_ORIGINS` | CORS origins через запятую |
| `OLLAMA_URL` | URL Ollama (по умолчанию `http://127.0.0.1:11434`) |
| `OLLAMA_MODEL` | Модель (по умолчанию `qwen2.5:3b`) |
| `OLLAMA_FALLBACK_MODEL` | Запасная модель (по умолчанию `qwen2.5:1.5b`) |
| `OLLAMA_TIMEOUT_MS` | Таймаут запроса к Ollama (по умолчанию 180000) |
| `OLLAMA_NUM_CTX` | Размер контекста (по умолчанию 4096) |
| `OLLAMA_NUM_PREDICT` | Макс. длина ответа в токенах (по умолчанию 280) |
| `OLLAMA_WARMUP` | Прогрев модели при старте сервера (`true`/`false`) |
| `KNOWLEDGE_MAX_CHARS` | Лимит базы знаний в промпте (по умолчанию 7000) |
| `TTS_ENABLED` | `true` / `false` — динамическая озвучка |
| `TTS_VOICE` | Голос Edge TTS (по умолчанию `ru-RU-SvetlanaNeural`) |
| `CONTACT_TO` | Email получателей заявок |
| `SMTP_HOST` / `SMTP_USER` / `SMTP_PASS` | SMTP для отправки писем |
| `BITRIX24_WEBHOOK_URL` | Опционально: Bitrix24 |
| `CONTACT_WEBHOOK_URL` | Альтернативный JSON webhook |
| `API_MAX_BODY_BYTES` | Лимит тела запроса (по умолчанию 65536) |

Локально значения читаются из `.env` в корне проекта (без префикса `PUBLIC_`).

## База знаний

- Исходники: `faq.json`, `src/data/faq.ts`, `src/data/site.ts`, `src/data/landings.ts`
- Сборка: `npm run assistant:knowledge` → `knowledge-base.md`
- Системный промпт: `prompt.mjs`

## Деплой на VPS

Для production без локальной Ollama чат вернёт 503. На VPS нужно отдельно установить Ollama или отключить LLM-режим.

1. Скопируйте папку `assistant-server` и `node_modules` (или `npm install` на сервере).
2. Настройте nginx-прокси (см. `nginx.conf.example` в корне проекта).
3. Запустите через systemd:

```ini
# /etc/systemd/system/worldcashbox-assistant.service
[Unit]
Description=WorldCashbox Assistant API
After=network.target

[Service]
Type=simple
WorkingDirectory=/var/www/worldcashbox24
ExecStart=/usr/bin/node assistant-server/server.mjs
Environment=ASSISTANT_PORT=3100
Environment=ASSISTANT_ORIGINS=https://worldcashbox24.ru
Environment=OLLAMA_URL=http://127.0.0.1:11434
Environment=OLLAMA_MODEL=gemma4-ru:latest
Environment=BITRIX24_WEBHOOK_URL=https://your.bitrix24.ru/rest/1/xxxxx/
Restart=on-failure
User=www-data

[Install]
WantedBy=multi-user.target
```

```bash
sudo systemctl daemon-reload
sudo systemctl enable --now worldcashbox-assistant
```

## Bitrix24 (заявки)

Форма отправляет POST на `/api/contact`. Сервер проксирует заявку в Bitrix24 — webhook хранится только в env backend (`BITRIX24_WEBHOOK_URL`), не в браузере.
