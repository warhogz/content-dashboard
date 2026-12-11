# Офис Pinterest (секретная страница)

Живой 3D-офис команды агентов, которые ведут Pinterest NOBÉL. Кнопки на сайте нет: страница открывается только по секретной ссылке.

## Где ссылка

Админка → **/admin/agents** → блок «Офис Pinterest · секретная ссылка». Вид: `https://nobel-content.vercel.app/office/<токен>`.

Токен берётся из переменной Vercel `OFFICE_VIEW_TOKEN` (минимум 16 знаков), а если её нет, вычисляется из первого ключа в `AGENT_API_KEYS`.
Чтобы сменить ссылку, задай или поменяй `OFFICE_VIEW_TOKEN` и сделай Redeploy. С неверным токеном страница отвечает 404.

## Как данные попадают на сайт

Компьютер команды отправляет три файла тем же ключом агента, что и у коннектора:

```
POST /api/office/push
Authorization: Bearer <ключ из AGENT_API_KEYS>
{"files": {"office/status.json": "...", "office/stats.json": "...", "pinterest-team/data/pins_log.csv": "..."}}
```

Файлы, которых нет в запросе, остаются прежними. JSON проверяется перед сохранением. Хранится всё в `ui_preferences` под ключом `office_live`, новая таблица не нужна.

Страница опрашивает `GET /api/office/state?t=<токен>` раз в 15 секунд. Формат файлов описан в README офиса (папка команды `office/README.md`).

На компьютере это делает `scripts/push_office.py` из папки команды (`python scripts/push_office.py` или `--watch`).

## Файлы в репозитории

- `office/scene.html` — сама сцена (three.js с CDN, модели внутри файла). Лежит вне `public/`, отдельно не раздаётся.
- `app/office/[token]/route.ts` — отдаёт сцену по секретной ссылке.
- `app/api/office/push`, `app/api/office/state`, `lib/office/store.ts` — приём и выдача данных.
