import { describe, it, expect } from 'vitest'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'

/**
 * The API declares these collections as "/" under their prefix. Called
 * without the slash, it answers 307 with an http:// Location (it sits behind
 * nginx), which a page served over https refuses to follow: the request
 * fails and the page shows nothing. Menu Management showed "No menus found"
 * on dev this way. Call them with the slash.
 */
const SLASH_ROUTES = [
  'users', 'roles', 'permissions', 'menus', 'notifications', 'audit-logs', 'settings', 'profile', 'categories',
]

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) return name === 'test' ? [] : sources(path)
    return /\.(ts|tsx)$/.test(name) && !/\.test\.tsx?$/.test(name) ? [path] : []
  })
}

describe('API collection calls', () => {
  it('use the trailing slash the API declares', () => {
    const call = new RegExp(
      String.raw`apiClient\.(get|post|put|patch|delete)\s*(<[^(]*>)?\(\s*['\`]/(${SLASH_ROUTES.join('|')})(['\`?])`,
      'g',
    )
    const offenders = sources(join(process.cwd(), 'src')).flatMap((file) =>
      [...readFileSync(file, 'utf8').matchAll(call)].map((m) => `${file.replace(process.cwd() + '/', '')}: ${m[0]}`),
    )
    expect(offenders).toEqual([])
  })
})
