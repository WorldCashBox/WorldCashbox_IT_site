# Assistant API (FAQ)

Лёгкий Node.js-сервер без внешних зависимостей. Отвечает по жёсткому FAQ из `faq.json`.

## Локальный запуск

```bash
node assistant-server/server.mjs
```

Порт по умолчанию: `3100` (`ASSISTANT_PORT`).

## Эндпоинты

| Метод | URL | Описание |
|-------|-----|----------|
| GET | `/health` | Проверка работы |
| GET | `/api/assistant/suggestions` | Быстрые темы для виджета |
| POST | `/api/assistant/chat` | `{ "message": "..." }` → ответ |
| POST | `/api/contact` | Заявка с формы → Bitrix24 / webhook |

## Переменные окружения

| Переменная | Описание |
|------------|----------|
| `ASSISTANT_PORT` | Порт (по умолчанию 3100) |
| `ASSISTANT_ORIGINS` | CORS origins через запятую |
| `BITRIX24_WEBHOOK_URL` | Incoming webhook Bitrix24 (секрет, только на сервере) |
| `CONTACT_WEBHOOK_URL` | Альтернативный JSON webhook |
| `API_MAX_BODY_BYTES` | Лимит тела запроса (по умолчанию 65536) |

Локально значения читаются из `.env` в корне проекта (без префикса `PUBLIC_`).

## Деплой на VPS

1. Скопируйте папку `assistant-server` на сервер.
2. Настройте nginx-прокси (см. `nginx.conf.example` в корне проекта).
3. Запустите через systemd:

```ini
# /etc/systemd/system/worldcashbox-assistant.service
[Unit]
Description=WorldCashbox Assistant API
After=network.target

[Service]
Type=simple
WorkingDirectory=/var/www/worldcashbox24/assistant-server
ExecStart=/usr/bin/node server.mjs
Environment=ASSISTANT_PORT=3100
Environment=ASSISTANT_ORIGINS=https://worldcashbox24.ru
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

## Редактирование ответов

Меняйте `faq.json` и перезапускайте сервис:

```bash
sudo systemctl restart worldcashbox-assistant
```

## Bitrix24 (заявки)

Форма отправляет POST на `/api/contact`. Сервер проксирует заявку в Bitrix24 — webhook хранится только в env backend (`BITRIX24_WEBHOOK_URL`), не в браузере.
