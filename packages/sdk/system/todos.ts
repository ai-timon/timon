/**
 * System area `todos`: the TO DO notebook, for a package that adds fields to
 * its ideas, and the outcomes stored beside them. A read goes through a viewer:
 * an idea nobody may see answers like a missing one.
 */
import type { ProjectTodoRow } from './rows.js';
import type { DbViewer, TodoExtensionError } from './shared.js';

export type TodosViewer = DbViewer | null;

export type TodoExtension = {
  /** Owner, for errors and for unregistering. */
  id: string;
  /** PATCH keys this extension owns. */
  fields: readonly string[];
  /** Validates the extension's part of `body`; nothing is written yet. */
  prepare: (existing: ProjectTodoRow, body: Readonly<Record<string, unknown>>, core: TodoCoreIntent) => TodoExtensionPlan | null;
};

/** What the core part of the same write asks for, as the route parsed it. */
export type TodoCoreIntent = Readonly<{
  progress?: string;
  status?: string;
}>;

export type TodoExtensionPlan = {
  /** Close the idea (progress `done`). */
  close?: boolean;
  commit: (updated: ProjectTodoRow, existing: ProjectTodoRow) => void;
};

export type TodoOutcome = {
  /** One of the package's closed list, which checks it before it writes. */
  resolution: string | null;
  public_note: string | null;
  /** `TIM-…` / `SUG-…` this idea duplicates; only with resolution `duplicate`. */
  duplicate_of: string | null;
};

/** What `timon.todos` holds. */
export interface SystemTodos {
  get: (viewer: TodosViewer, id: number) => ProjectTodoRow | null;
  /** Fields of an idea the package owns, until it unloads. */
  registerExtension: (extension: TodoExtension) => void;
  /** A refusal the route turns into `status` with `message` as the error. */
  TodoExtensionError: typeof TodoExtensionError;
  getOutcome: (todoId: number) => TodoOutcome;
  putOutcome: (todoId: number, outcome: TodoOutcome) => void;
}
