import { afterEach, describe, expect, it } from "vitest";
import type { Server } from "node:http";

import { createTodoServer } from "../src/server.js";
import { createTodoStore, type TodoStore } from "../src/todos.js";

const servers: Server[] = [];

afterEach(async () => {
  await Promise.all(servers.splice(0).map((server) => new Promise<void>((resolve) => {
    server.close(() => resolve());
  })));
});

/** Поднимает отдельный экземпляр сервера на свободном порту. */
async function startServer(store?: TodoStore): Promise<string> {
  const server = createTodoServer(store);
  servers.push(server);

  await new Promise<void>((resolve) => {
    server.listen(0, "127.0.0.1", resolve);
  });

  const address = server.address();
  const port = typeof address === "object" && address !== null ? address.port : 0;
  return `http://127.0.0.1:${port}`;
}

describe("GET /health", () => {
  it("возвращает статус ok", async () => {
    const baseUrl = await startServer();

    const response = await fetch(`${baseUrl}/health`);

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("application/json; charset=utf-8");
    await expect(response.json()).resolves.toEqual({ status: "ok" });
  });
});

describe("GET /todos", () => {
  it("возвращает пустой список, когда задач ещё нет", async () => {
    const baseUrl = await startServer();

    const response = await fetch(`${baseUrl}/todos`);

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual([]);
  });

  it("возвращает созданные задачи в порядке добавления", async () => {
    const store = createTodoStore();
    store.add("Купить хлеб");
    store.add("Позвонить врачу");
    const baseUrl = await startServer(store);

    const response = await fetch(`${baseUrl}/todos`);

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual([
      { id: 1, title: "Купить хлеб", done: false },
      { id: 2, title: "Позвонить врачу", done: false },
    ]);
  });
});

describe("POST /todos", () => {
  it("создаёт задачу и возвращает её с новым идентификатором", async () => {
    const baseUrl = await startServer();

    const response = await fetch(`${baseUrl}/todos`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: " Купить хлеб " }),
    });

    expect(response.status).toBe(201);
    await expect(response.json()).resolves.toEqual({
      id: 1,
      title: "Купить хлеб",
      done: false,
    });
  });

  it("выдаёт последовательные идентификаторы следующим задачам", async () => {
    const baseUrl = await startServer();

    const first = await fetch(`${baseUrl}/todos`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: "Первая" }),
    });
    const second = await fetch(`${baseUrl}/todos`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: "Вторая" }),
    });

    await expect(first.json()).resolves.toMatchObject({ id: 1 });
    await expect(second.json()).resolves.toMatchObject({ id: 2 });
  });

  it("отклоняет некорректный JSON", async () => {
    const baseUrl = await startServer();

    const response = await fetch(`${baseUrl}/todos`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{ Это не JSON",
    });

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toEqual({ error: "title is required" });
  });

  it("отклоняет запрос без поля title", async () => {
    const baseUrl = await startServer();

    const response = await fetch(`${baseUrl}/todos`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ description: "без заголовка" }),
    });

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toEqual({ error: "title is required" });
  });

  it("отклоняет нестроковый title", async () => {
    const baseUrl = await startServer();

    const response = await fetch(`${baseUrl}/todos`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: 42 }),
    });

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toEqual({ error: "title is required" });
  });

  it("отклоняет пустой title", async () => {
    const baseUrl = await startServer();

    const response = await fetch(`${baseUrl}/todos`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: "" }),
    });

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toEqual({ error: "title is required" });
  });

  it("отклоняет title из одних пробелов", async () => {
    const baseUrl = await startServer();

    const response = await fetch(`${baseUrl}/todos`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: "   " }),
    });

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toEqual({ error: "title is required" });
  });

  it("не принимает поля id и done от клиента", async () => {
    const baseUrl = await startServer();

    const response = await fetch(`${baseUrl}/todos`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: 99, title: "Задача", done: true }),
    });

    expect(response.status).toBe(201);
    await expect(response.json()).resolves.toEqual({
      id: 1,
      title: "Задача",
      done: false,
    });
  });
});

describe("неизвестные маршруты", () => {
  it("возвращает ошибку для неизвестного пути", async () => {
    const baseUrl = await startServer();

    const response = await fetch(`${baseUrl}/unknown`);

    expect(response.status).toBe(404);
    expect(response.headers.get("content-type")).toBe("application/json; charset=utf-8");
    await expect(response.json()).resolves.toEqual({ error: "not found" });
  });

  it("возвращает ошибку для неподдержанного метода на известном пути", async () => {
    const baseUrl = await startServer();

    const response = await fetch(`${baseUrl}/todos`, { method: "DELETE" });

    expect(response.status).toBe(404);
    await expect(response.json()).resolves.toEqual({ error: "not found" });
  });

  it("возвращает ошибку для пути с завершающим слэшем", async () => {
    const baseUrl = await startServer();

    const response = await fetch(`${baseUrl}/todos/`);

    expect(response.status).toBe(404);
    await expect(response.json()).resolves.toEqual({ error: "not found" });
  });
});
