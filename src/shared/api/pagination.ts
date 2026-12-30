import type { PaginatedResponse } from './types'

export interface PageMeta {
  page: number
  per_page: number
  total: number
  total_pages: number
}

/**
 * The backend list endpoints (users, roles, audit-logs, notifications) answer
 * with `total`, `page` and `per_page` at the top level — not under `meta`.
 * Normalise either shape so pagination controls always get real numbers.
 */
export function pageMeta<T>(res: PaginatedResponse<T> | undefined): PageMeta | undefined {
  if (!res) return undefined
  const total = res.total ?? res.meta?.total
  const page = res.page ?? res.meta?.page ?? 1
  const perPage = res.per_page ?? res.meta?.per_page
  if (total == null || !perPage) return undefined
  return { page, per_page: perPage, total, total_pages: Math.max(1, Math.ceil(total / perPage)) }
}
