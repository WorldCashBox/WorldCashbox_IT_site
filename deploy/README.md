# Деплой digital.worldcashbox.ru

**Production:** https://digital.worldcashbox.ru

## SSH-профиль

| Параметр | Значение |
|----------|----------|
| Host | `45.11.92.217` |
| User | `root` |
| Alias | `wcb-digital` |
| App dir | `/var/www/digital.worldcashbox.ru` |

```bash
ssh -F deploy/ssh-config wcb-digital
```

Ключ: `deploy/keys/deploy_key` (приватный — в `.gitignore`).

Локальные секреты: `deploy/server-credentials.local.txt`, `deploy/content-hub-api-key.local.txt`.

## Ручной деплой с ПК

```bash
npm run build
tar -czf deploy.tar.gz dist data assistant-server package.json package-lock.json scripts/ci-deploy.sh scripts/worldcashbox-web.service.example
python scripts/upload_production.py
python scripts/bootstrap_production.py   # nginx, API key, systemd (при первой настройке)
```

## GitHub Actions secrets

| Secret | Значение |
|--------|----------|
| `DEPLOY_HOST` | `45.11.92.217` |
| `DEPLOY_USER` | `root` |
| `DEPLOY_SSH_KEY` | содержимое `deploy/keys/deploy_key` |

## Content Hub

Сайт в Hub: slug `digital`, adapter `worldcashbox_json`.

```bash
# из репозитория Content Hub
python scripts/upsert_digital_site.py
```

API key на сервере: `CONTENT_HUB_API_KEY` в `/var/www/digital.worldcashbox.ru/.env`.

## Сервисы на VPS

| Unit | Порт | Назначение |
|------|------|------------|
| `worldcashbox-assistant` | 3100 | API: assistant, contact, health, publish |
| `worldcashbox-web` | 4321 | SSR блог `/blog` |
