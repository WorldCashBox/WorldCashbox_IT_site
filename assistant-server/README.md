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
| GET | `/api/health` | Health-check для Content Hub |
| GET | `/api/assistant/suggestions` | Быстрые темы для виджета (из `faq.json`) |
| POST | `/api/assistant/chat` | `{ "message": "..." }` → ответ LLM + озвучка |
| POST | `/api/contact` | Заявка с формы → Bitrix24 / webhook |
| POST | `/api/content/publish` | Приём статей из Content Hub (Bearer `CONTENT_HUB_API_KEY`) |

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
CONTACT_TO=vl@worldcashbox.ru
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
| `CONTENT_HUB_API_KEY` | Bearer-токен для `POST /api/content/publish` (Content Hub) |
| `CONTENT_MAX_BODY_BYTES` | Лимит тела статьи (по умолчанию 1048576) |

Локально значения читаются из `.env` в корне проекта (без префикса `PUBLIC_`).

## База знаний

- Исходники: `faq.json`, `src/data/faq.ts`, `src/data/site.ts`, `src/data/landings.ts`
- Сборка: `npm run assistant:knowledge` → `knowledge-base.md`
- Системный промпт: `prompt.mjs`

## Деплой: два VPS (сайт + Ollama отдельно)

Схема:

```
[VPS 1 — сайт]                    [VPS 2 — Ollama]
  nginx + dist/                     qwen2.5:3b :11434
  assistant-server :3100  ───────►  155.212.132.213
```

### На VPS с Ollama (`155.212.132.213`)

**Быстрая настройка** (на Ollama-VPS, подставьте IP VPS с сайтом):

```bash
git pull
sudo bash scripts/ollama-vps-setup.sh IP_VPS_С_САЙТОМ
```

Скрипт: `OLLAMA_HOST=0.0.0.0:11434`, ufw для порта 11434 только с IP сайта.

**Чеклист вручную:**

1. Ollama слушает все интерфейсы (`ss -tlnp | grep 11434` → `0.0.0.0:11434`, не `127.0.0.1`)
2. `curl http://127.0.0.1:11434/api/tags` на Ollama-VPS — JSON со списком моделей
3. **Firewall ufw** — порт 11434 только для IP VPS с сайтом
4. **Firewall Beget** (панель → VPS → Сеть) — если ufw настроен, а с сайта всё равно `ECONNREFUSED`, открыть TCP 11434 там
5. Проверка **с VPS сайта** (не с ПК): `curl http://155.212.132.213:11434/api/tags`

**Лучше:** в Beget подключить **приватную сеть** между двумя VPS → в `.env` использовать `OLLAMA_URL=http://10.x.x.x:11434` (приватный IP Ollama-VPS). Порт 11434 в интернет не открывать.

### На VPS с сайтом

1. `git clone` → `npm install` → `npm run build`
2. Скопировать `.env.example` → `.env`, заполнить:

```env
OLLAMA_URL=http://155.212.132.213:11434
OLLAMA_MODEL=qwen2.5:3b
ASSISTANT_ORIGINS=https://digital.worldcashbox.ru
SMTP_USER=worldcashbox24@mail.ru
SMTP_PASS=пароль_приложения
CONTACT_TO=vl@worldcashbox.ru
```

3. nginx: статика из `dist/`, прокси `/api/assistant` и `/api/contact` → `127.0.0.1:3100`
4. systemd для `assistant-server` (см. ниже)

### Локальная разработка

На своём ПК в `.env` тот же `OLLAMA_URL=http://155.212.132.213:11434` (если firewall на Ollama-VPS разрешает ваш IP или 0.0.0.0/0 временно для теста).

---

## Деплой на одном VPS

Если Ollama и сайт на одной машине — `OLLAMA_URL=http://127.0.0.1:11434`, порт 11434 наружу не открывать.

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
WorkingDirectory=/var/www/digital.worldcashbox.ru
EnvironmentFile=/var/www/digital.worldcashbox.ru/.env
ExecStart=/usr/bin/node assistant-server/server.mjs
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

## Заявки Office

При наличии DIGITAL_OFFICE_TOKEN в серверном .env форма и конструктор добавляют обращения в очередь data/office-outbox на том же сервере, где работает API Office (127.0.0.1:8020). Значение должно совпадать с отдельным ключом wcb/digital в настройках Office. При ротации заменить ключ в обоих сервисах и перезапустить процессы. Не передавать ключ в Astro или клиентский код.

Письма и CRM работают независимо. Для конструктора отправляются только сессии с контактом, включая сохранённые при первом включении. Успех канала office на сайте означает запись в локальную очередь. Запись удаляется после подтверждения Office. Повторы каждые 30 секунд используют тот же external_id. При сообщениях Office delivery pending проверить доступность API, регистрацию сайта и ключ. Файлы содержат персональные данные, не публиковать, не удалять при выкладке, сохранять каталог data между релизами.
