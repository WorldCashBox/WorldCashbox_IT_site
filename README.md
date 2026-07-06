# WorldCashBox24

Статический сайт компании WorldCashBox24 на Astro + Tailwind CSS. Миграция с Bitrix Landing на самостоятельный хостинг.

## Стек

- [Astro 7](https://astro.build/) — SSG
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

Статические файлы появятся в папке `dist/`.

## Структура URL

| Страница | URL |
|----------|-----|
| Главная | `/` |
| Проекты сайтов | `/projects/websites` |
| Кейсы CRM | `/projects/crm` |
| Кейс | `/cases/[slug]` |
| Cookie policy | `/privacy` |

## SEO и аналитика

- Meta-теги, Open Graph, canonical на каждой странице
- JSON-LD: LocalBusiness, Article, BreadcrumbList
- `robots.txt`, sitemap через `@astrojs/sitemap`
- Яндекс.Метрика: `PUBLIC_YANDEX_METRIKA_ID` в `.env`

## Деплой на VPS (nginx)

1. Соберите проект: `npm run build`
2. Скопируйте `dist/` на сервер
3. Используйте [`nginx.conf.example`](nginx.conf.example) как основу
4. Настройте SSL (Let's Encrypt)
5. Добавьте 301-редиректы со старых Bitrix URL (см. `public/_redirects`)

## Контент

- Кейсы CRM: `src/content/cases/*.md`
- Проекты сайтов: `src/content/projects/websites/*.md`
- Отзывы: `src/data/reviews.json`
- Константы сайта: `src/data/site.ts`

## Форма заявки

Форма на всех страницах («Контакты» / «Оставить заявку») отправляет заявку на почту одним из способов:

1. **Web3Forms** (рекомендуется, если корпоративная почта без SMTP) — ключ в `.env`:
   ```env
   PUBLIC_WEB3FORMS_ACCESS_KEY=ваш_ключ_с_web3forms.com
   ```
   Получатель настраивается в [личном кабинете Web3Forms](https://web3forms.com) (укажите почту, подключённую к СБИС).

2. **Свой backend** — POST `/api/contact` → SMTP (`CONTACT_TO` в `.env`). См. [`assistant-server/README.md`](assistant-server/README.md).

При наличии `PUBLIC_WEB3FORMS_ACCESS_KEY` используется Web3Forms; иначе — backend.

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
# --- Форма заявки (Web3Forms — письмо на почту без SMTP) ---
# PUBLIC_WEB3FORMS_ACCESS_KEY=

# --- Backend (assistant-server/server.mjs) ---
# BITRIX24_WEBHOOK_URL=
# CONTACT_WEBHOOK_URL=
# OLLAMA_URL=http://127.0.0.1:11434
# OLLAMA_MODEL=gemma4-ru:latest
# TTS_ENABLED=true
# TTS_VOICE=ru-RU-SvetlanaNeural
```
