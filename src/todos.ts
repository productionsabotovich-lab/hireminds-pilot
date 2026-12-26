/**
 * Хранилище списка дел в памяти процесса.
 *
 * Данные не переживают перезапуск сервиса — персистентность вне объёма пилота.
 */

export interface Todo {
  id: number;
  title: string;
  done: boolean;
}

export interface TodoStore {
  /** Текущий список задач в порядке добавления. */
  list(): Todo[];
  /** Добавляет задачу; идентификатор выдаётся последовательно, начиная с 1. */
  add(title: string): Todo;
}

export function createTodoStore(): TodoStore {
  const todos: Todo[] = [];
  let nextId = 1;

  return {
    list(): Todo[] {
      return todos.map((todo) => ({ ...todo }));
    },
    add(title: string): Todo {
      const todo: Todo = { id: nextId, title: title.trim(), done: false };
      nextId += 1;
      todos.push(todo);
      return { ...todo };
    },
  };
}
