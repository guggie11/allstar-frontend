import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

/**
 * nginx serves `try_files $uri $uri/ /index.html`: a folder in public/ with
 * the same name as a page wins over the app. /daftar once answered with a
 * 301 to /daftar/ and then 403, because its photos lived in public/daftar/.
 */
describe('public folders', () => {
  it('never share a name with a page route', () => {
    const root = join(__dirname, '..', '..')
    const folders = readdirSync(join(root, 'public'), { withFileTypes: true })
      .filter((d) => d.isDirectory())
      .map((d) => d.name)
    const router = readFileSync(join(root, 'src', 'app', 'router.tsx'), 'utf8')
    const pages = [...router.matchAll(/path:\s*'\/([^/'?]+)/g)].map((m) => m[1])

    expect(pages).toContain('daftar')
    expect(folders.filter((f) => pages.includes(f))).toEqual([])
  })
})
