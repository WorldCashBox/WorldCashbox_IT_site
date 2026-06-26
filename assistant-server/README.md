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

## Bitrix24 (позже)

Точка расширения: в `server.mjs` после `matchMessage` можно отправлять лиды в webhook Bitrix24.
