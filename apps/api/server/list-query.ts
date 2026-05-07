import type express from "express";

export class ValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ValidationError";
  }
}

export type Order = "asc" | "desc";

export type ParsedListQuery = {
  page: number;
  pageSize: number;
  sortBy?: string;
  order: Order;
  search?: string;
};

export type PageParams = {
  page?: number;
  pageSize?: number;
};

export type PageMeta = {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
};

function parsePositiveInt(input: unknown, fallback: number): number {
  const n = Number(input);
  if (!Number.isFinite(n) || n <= 0) return fallback;
  return Math.floor(n);
}

export function parseListQuery(req: express.Request): ParsedListQuery {
  return {
    page: parsePositiveInt(req.query.page, 1),
    pageSize: parsePositiveInt(req.query.pageSize, 20),
    sortBy: req.query.sortBy ? String(req.query.sortBy) : undefined,
    order: req.query.order === "asc" ? "asc" : "desc",
    search: req.query.search ? String(req.query.search) : undefined,
  };
}

export function parseScopedListQuery(req: express.Request, scope: string): ParsedListQuery {
  return {
    page: parsePositiveInt(req.query[`${scope}Page`], 1),
    pageSize: parsePositiveInt(req.query[`${scope}PageSize`], 20),
    sortBy: req.query[`${scope}SortBy`] ? String(req.query[`${scope}SortBy`]) : undefined,
    order: req.query[`${scope}Order`] === "asc" ? "asc" : "desc",
    search: req.query[`${scope}Search`] ? String(req.query[`${scope}Search`]) : undefined,
  };
}

export function assertAllowedSortBy(value: string | undefined, allowed: string[], fallback: string): string {
  const out = value ?? fallback;
  if (!allowed.includes(out)) {
    throw new ValidationError(`invalid sortBy '${out}', allowed: ${allowed.join(", ")}`);
  }
  return out;
}

export function normalizePage(input: PageParams) {
  const page = Math.max(1, input.page ?? 1);
  const pageSize = Math.min(100, Math.max(1, input.pageSize ?? 20));
  const offset = (page - 1) * pageSize;
  return { page, pageSize, offset };
}

export function buildPageMeta(page: number, pageSize: number, total: number): PageMeta {
  return {
    page,
    pageSize,
    total,
    totalPages: Math.max(1, Math.ceil(total / pageSize)),
  };
}
