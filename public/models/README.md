# 3D-аватар консультанта (Елена)

Модель и озвучка перенесены из прототипа `test_3d_avatar`.

| Файл | Описание |
|------|----------|
| `avatar.glb` | Ready Player Me — реалистичный 3D-аватар |
| `../animations/Idle.fbx` | Idle-анимация |
| `../audio/*.mp3` | Голос Edge TTS (ru-RU-SvetlanaNeural) |
| `../audio/*.json` | Lip-sync данные для губ |

## Перегенерация озвучки

Если меняете тексты в `assistant-server/faq.json`, скопируйте и запустите скрипт из прототипа:

```bash
cd ../test_3d_avatar
python scripts/generate_audio.py
```

Затем скопируйте `public/audio/*` в `worldcashbox24/public/audio/`.

## Замена аватара

1. Создайте аватар на [readyplayer.me](https://readyplayer.me/)
2. Скачайте GLB → сохраните как `avatar.glb`
3. Пересоберите сайт
