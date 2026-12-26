# hireminds-pilot

Открытый пилотный репозиторий для сквозной разработки агентами платформы Hireminds с нуля.

## HTTP-сервис списка дел

Базовый HTTP-сервис списка дел: **Node.js 22**, **TypeScript** (строгий режим), **Vitest**,
без внешних веб-фреймворков — только встроенный `node:http`.

Требуется **Node.js 22** (актуальная ветка 22.x) и npm.

### Установка и проверки

```bash
npm ci            # установка зависимостей по package-lock.json
npm run check     # проверка типов (tsc --noEmit)
npm run build     # сборка в каталог dist/
npm test          # однократный прогон тестов (vitest run)
```

Скрипт `npm run build` собирает только исходники сервиса в `dist/`; тесты проверяются типами, но в `dist/` не публикуются.

### Запуск сервиса

Сервис поднимается собственным экземпляром HTTP-сервера:

```ts
import { createTodoServer } from "./src/server.js";

const server = createTodoServer();
server.listen(3000);
```

### Маршруты API

Все ответы — JSON с заголовком `Content-Type: application/json; charset=utf-8`.
Хранение задач — в памяти процесса: данные не переживают перезапуск сервиса.

| Метод и путь | Назначение | Успех | Ошибка |
| --- | --- | --- | --- |
| `GET /health` | Проверка готовности сервиса | `200` `{"status":"ok"}` | — |
| `GET /todos` | Текущий список задач | `200` `[{"id":1,"title":"Купить хлеб","done":false}]` | — |
| `POST /todos` | Создание задачи | `201` `{"id":1,"title":"Купить хлеб","done":false}` | `400` `{"error":"title is required"}` |
| Любой другой метод и путь | Неизвестный маршрут | — | `404` `{"error":"not found"}` |

#### Примеры запросов и ответов

Проверка готовности:

```bash
curl -i http://localhost:3000/health
# HTTP/1.1 200 OK
# {"status":"ok"}
```

Список задач:

```bash
curl -i http://localhost:3000/todos
# HTTP/1.1 200 OK
# [{"id":1,"title":"Купить хлеб","done":false}]
```

Создание задачи (название обрезается от пробелов по краям, `id` выдаётся последовательно, `done` всегда `false`):

```bash
curl -i -X POST http://localhost:3000/todos \
  -H 'Content-Type: application/json' \
  -d '{"title":" Купить хлеб "}'
# HTTP/1.1 201 Created
# {"id":1,"title":"Купить хлеб","done":false}
```

Ошибка валидации (некорректный JSON, отсутствующий, нестроковый или пустой `title`):

```bash
curl -i -X POST http://localhost:3000/todos \
  -H 'Content-Type: application/json' \
  -d '{"title":"   "}'
# HTTP/1.1 400 Bad Request
# {"error":"title is required"}
```

Неизвестный маршрут:

```bash
curl -i http://localhost:3000/unknown
# HTTP/1.1 404 Not Found
# {"error":"not found"}
```
