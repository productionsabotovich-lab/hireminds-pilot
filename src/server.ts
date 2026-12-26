import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";

import { createTodoStore, type TodoStore } from "./todos.js";

/** Технический предел размера тела запроса (~1 МиБ). */
const MAX_BODY_BYTES = 1024 * 1024;

const TITLE_REQUIRED_ERROR = { error: "title is required" };
const NOT_FOUND_ERROR = { error: "not found" };
const INTERNAL_ERROR = { error: "internal server error" };

/**
 * HTTP-сервис списка дел на встроенном `node:http`.
 *
 * @param store хранилище задач; если не передано, создаётся собственное пустое.
 */
export function createTodoServer(store: TodoStore = createTodoStore()): Server {
  return createServer((req, res) => {
    void handleRequest(req, res, store).catch(() => {
      sendJson(res, 500, INTERNAL_ERROR);
    });
  });
}

async function handleRequest(
  req: IncomingMessage,
  res: ServerResponse,
  store: TodoStore,
): Promise<void> {
  const pathname = readPathname(req.url);
  const method = req.method ?? "";

  if (method === "GET" && pathname === "/health") {
    sendJson(res, 200, { status: "ok" });
    return;
  }

  if (method === "GET" && pathname === "/todos") {
    sendJson(res, 200, store.list());
    return;
  }

  if (method === "POST" && pathname === "/todos") {
    await handleCreateTodo(req, res, store);
    return;
  }

  sendJson(res, 404, NOT_FOUND_ERROR);
}

async function handleCreateTodo(
  req: IncomingMessage,
  res: ServerResponse,
  store: TodoStore,
): Promise<void> {
  const body = await readBody(req);
  if (body === undefined) {
    sendJson(res, 400, TITLE_REQUIRED_ERROR);
    return;
  }

  let payload: unknown;
  try {
    payload = JSON.parse(body);
  } catch {
    sendJson(res, 400, TITLE_REQUIRED_ERROR);
    return;
  }

  if (typeof payload !== "object" || payload === null || Array.isArray(payload)) {
    sendJson(res, 400, TITLE_REQUIRED_ERROR);
    return;
  }

  const title = (payload as { title?: unknown }).title;
  if (typeof title !== "string" || title.trim().length === 0) {
    sendJson(res, 400, TITLE_REQUIRED_ERROR);
    return;
  }

  sendJson(res, 201, store.add(title));
}

/** Читает тело запроса; `undefined` — тело отсутствует, повреждено или превышает лимит. */
function readBody(req: IncomingMessage): Promise<string | undefined> {
  return new Promise((resolve) => {
    const chunks: Buffer[] = [];
    let size = 0;
    let tooLarge = false;
    let settled = false;

    const finish = (value: string | undefined): void => {
      if (settled) {
        return;
      }
      settled = true;
      resolve(value);
    };

    req.on("data", (chunk: Buffer) => {
      if (tooLarge) {
        // Тело превышает лимит: продолжаем читать, чтобы не разрывать соединение.
        return;
      }
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        tooLarge = true;
        chunks.length = 0;
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      finish(tooLarge ? undefined : Buffer.concat(chunks).toString("utf8"));
    });
    req.on("error", () => {
      finish(undefined);
    });
  });
}

function readPathname(requestUrl: string | undefined): string {
  try {
    return new URL(requestUrl ?? "/", "http://localhost").pathname;
  } catch {
    return "/";
  }
}

function sendJson(res: ServerResponse, status: number, payload: unknown): void {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": Buffer.byteLength(body),
  });
  res.end(body);
}
