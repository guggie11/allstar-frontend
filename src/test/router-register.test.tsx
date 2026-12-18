import { describe, it, expect } from 'vitest'
import { isValidElement } from 'react'
import { router } from '@/app/router'

describe('/register route', () => {
  it('no longer loads a sign-up page and sends old links to /daftar', () => {
    const route = router.routes.find((r) => r.path === '/register')
    expect(route).toBeDefined()
    expect(route?.lazy).toBeUndefined()
    const el = route?.element
    expect(isValidElement(el)).toBe(true)
    expect((el as { props: { to?: string } }).props.to).toBe('/daftar')
  })
})

