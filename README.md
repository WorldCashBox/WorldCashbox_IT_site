# WorldCashbox Digital

Сайт IT-направления WorldCashbox на **digital.worldcashbox.ru** — Astro + Tailwind CSS. CRM, разработка, боты, ИИ-ассистент.

## Стек

- [Astro 7](https://astro.build/) — SSG + SSR (блог)
- Tailwind CSS 4
- TypeScript
- Lucide Icons

## Разработка

```bash
npm install
npm run dev
```

Сайт будет доступен на `http://localhost:4321`.

## Сборка

```bash
npm run build
npm run preview
```

Статические файлы — в `dist/client/`, SSR-блог — в `dist/server/`.

## Content Hub (публикация статей)

Сайт принимает статьи push-методом из Content Hub:

| Endpoint | Описание |
|----------|----------|
| `GET /api/health` | Проверка связи (без авторизации) |
| `POST /api/content/publish` | Приём статьи (`Authorization: Bearer CONTENT_HUB_API_KEY`) |

Статьи сохраняются в `data/articles/{slug}.json`. Блог (`/blog`, `/blog/[slug]`) рендерится на сервере — новые материалы видны сразу, без пересборки.

### Настройка в Hub

| Поле | Значение |
|------|----------|
| `name` | WorldCashbox Digital |
| `slug` | `digital` |
| `base_url` | `https://digital.worldcashbox.ru` |
| `publish_endpoint` | `/api/content/publish` |
| `api_key` | тот же, что `CONTENT_HUB_API_KEY` в `.env` |
| `adapter_type` | `worldcashbox_json` |

### Production (дополнительно к assistant)

1. В `.env` на VPS: `CONTENT_HUB_API_KEY=<длинный-секрет>`
2. Обновить nginx по [`nginx.conf.example`](nginx.conf.example) — прокси `/blog` → `:4321`, `/api/health`, `/api/content/publish`
3. Включить SSR-сервис блога:

```bash
sudo cp scripts/worldcashbox-web.service.example /etc/systemd/system/worldcashbox-web.service
sudo systemctl daemon-reload
sudo systemctl enable --now worldcashbox-web
```

### Тест вручную

```bash
curl -X POST https://digital.worldcashbox.ru/api/content/publish \
  -H "Authorization: Bearer YOUR_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"slug":"test","title":"Тест","description":"Проверка","sections":[{"type":"p","content":"Текст"}]}'
```

Ожидаемый ответ: `{"ok":true,"url":"/blog/test"}`.

## Структура URL

| Страница | URL |
|----------|-----|
| Главная | `/` |
| Проекты сайтов | `/projects/websites` |
| Кейсы CRM | `/projects/crm` |
| Кейс | `/cases/[slug]` |
| Полезные материалы | `/blog` |
| Статья | `/blog/[slug]` |
| Cookie policy | `/privacy` |

## SEO и аналитика

- Meta-теги, Open Graph, canonical на каждой странице
- JSON-LD: LocalBusiness, Article, BreadcrumbList
- `robots.txt`, sitemap через `@astrojs/sitemap`
- Яндекс.Метрика: `PUBLIC_YANDEX_METRIKA_ID` в `.env` (грузится всегда — для Директа/Вебмастера)
- Google Analytics: `PUBLIC_GA_MEASUREMENT_ID` — только после согласия в cookie-баннере

## Деплой на VPS (digital.worldcashbox.ru)

1. DNS: A-запись `digital.worldcashbox.ru` → IP VPS с сайтом
2. На сервере: `git clone` → `npm install` → `cp .env.example .env` → заполнить SMTP и Ollama
3. `npm run build` — статика в `dist/`
4. [`nginx.conf.example`](nginx.conf.example) — root `dist/client`, прокси `/api/*` → `:3100`, `/blog` → `:4321`
5. SSL: `certbot --nginx -d digital.worldcashbox.ru`
6. systemd: `worldcashbox-assistant` + `worldcashbox-web` (SSR блог)
7. Ollama на отдельном VPS: `sudo bash scripts/ollama-vps-setup.sh IP_ЭТОГО_VPS`

## Автодеплой (GitHub Actions)

При каждом `push` в `main` workflow [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml):

1. Собирает сайт на Node 22 (GitHub)
2. Заливает `dist/` + `assistant-server/` на VPS
3. Перезапускает `worldcashbox-assistant`

Ручной запуск: GitHub → Actions → **Deploy to production** → Run workflow.

### Однократная настройка секретов

На своём ПК:

```bash
ssh-keygen -t ed25519 -C "github-actions-deploy" -f deploy_key -N ""
```

Публичный ключ на VPS (`45.11.92.217`):

```bash
ssh root@45.11.92.217 "mkdir -p ~/.ssh && chmod 700 ~/.ssh"
type deploy_key.pub | ssh root@45.11.92.217 "cat >> ~/.ssh/authorized_keys"
```

В репозитории GitHub → **Settings → Secrets and variables → Actions**:

| Secret | Значение |
|--------|----------|
| `DEPLOY_HOST` | `45.11.92.217` |
| `DEPLOY_USER` | `root` |
| `DEPLOY_SSH_KEY` | содержимое файла `deploy_key` (приватный ключ) |

Файл `.env` на сервере **не трогается** при автодеплое.

### Ручной деплой (если Actions недоступен)

```bash
npm run build
# DEPLOY_SSH_PASS в окружении
python scripts/deploy-dist.py
```

## Контент

- Кейсы CRM: `src/content/cases/*.md`
- Проекты сайтов: `src/content/projects/websites/*.md`
- Отзывы: `src/data/reviews.json`
- Константы сайта: `src/data/site.ts`

## Форма заявки

Форма → POST `/api/contact` → **письмо на почту** через SMTP Mail.ru (`SMTP_*` в `.env`).

Настройка: [`assistant-server/README.md`](assistant-server/README.md).

## AI-консультант

Виджет «Задать вопрос»: 3D-аватар + **Ollama qwen2.5:3b** (или FAQ, если Ollama недоступна) + Edge TTS.

1. Ollama запущена: `ollama list` (нужна `qwen2.5:3b`)
2. При ошибке CUDA: `.\scripts\start-ollama-cpu.ps1`

```bash
npm run assistant:dev
npm run dev
```

**Если чат пишет «нет связи с сервером»:** не запущен `npm run assistant:dev`, или Ollama упала (CUDA). Запустите backend и Ollama в CPU-режиме.

### Деплой на Beget

| Что | Рекомендация |
|-----|--------------|
| **Статика сайта** (`npm run build` → `dist/`) | Обычный хостинг Beget — достаточно |
| **Форма → email** | Node.js на VPS Beget **или** PHP-скрипт на shared-хостинге |
| **AI-чат (Ollama)** | **Не на shared-хостинге.** Нужен VPS (от 4 GB RAM) или чат только локально / без AI на проде |

Оптимально для Beget: **VPS Cloud 4 GB** — сайт + Node API + почта; Ollama `qwen2.5:3b` (~2 GB) потянет на CPU.

После правок контента сайта: `npm run assistant:knowledge`

На VPS: nginx проксирует `/api/assistant/` → порт 3100 (см. `nginx.conf.example` и `assistant-server/README.md`). Для production нужна Ollama на сервере.

## Переменные окружения

Скопируйте `.env.example` в `.env`:

```env
# SMTP_USER=worldcashbox24@mail.ru
# SMTP_PASS=пароль_приложения_mail.ru
# CONTACT_TO=vl@worldcashbox.ru
# OLLAMA_URL=http://155.212.132.213:11434
# OLLAMA_MODEL=qwen2.5:3b
```
