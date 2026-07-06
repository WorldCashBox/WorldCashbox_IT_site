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
# CONTACT_TO=worldcashbox24@mail.ru
# OLLAMA_URL=http://155.212.132.213:11434
# OLLAMA_MODEL=qwen2.5:3b
```
