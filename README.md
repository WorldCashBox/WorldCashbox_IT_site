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

Клиентская валидация + POST на `/api/contact` (backend `assistant-server`). Webhook Bitrix24 хранится в `BITRIX24_WEBHOOK_URL` на сервере, не в фронтенде.

```bash
npm run assistant:dev   # API на :3100
npm run dev             # прокси /api/contact и /api/assistant
```

На VPS: nginx проксирует `/api/contact` → порт 3100 (см. `nginx.conf.example`).

## AI-консультант

Виджет на всех страницах: FAQ + 3D-аватар Елена + предзаписанная озвучка (Edge TTS) + lip-sync.

| Часть | Где |
|-------|-----|
| Виджет UI | `src/components/assistant/AssistantWidget.astro` |
| 3D + lip-sync | `src/scripts/assistant/avatar.ts` (из `test_3d_avatar`) |
| Голос | `public/audio/*.mp3` + `*.json` |
| FAQ API | `assistant-server/` |
| Модель | `public/models/avatar.glb` |
| Idle | `public/animations/Idle.fbx` |

Прототип-источник: `../test_3d_avatar`

Локально запустите API в отдельном терминале:

```bash
npm run assistant:dev
npm run dev
```

На VPS: nginx проксирует `/api/assistant/` → порт 3100 (см. `nginx.conf.example` и `assistant-server/README.md`).

## Переменные окружения

Скопируйте `.env.example` в `.env`:

```env
PUBLIC_YANDEX_METRIKA_ID=105653350
# PUBLIC_ASSISTANT_API_URL=/api/assistant
# PUBLIC_ASSISTANT_MODEL_URL=/models/avatar.glb
# PUBLIC_ASSISTANT_AUDIO_URL=/audio
```
