import { describe, it, expect } from 'vitest'
import { evaluatePermission, postAuthDestination, toAuthUser } from '@/features/auth/usePermission'

/**
 * The stub this replaces treated every active user as all-powerful, so no
 * permission check in the UI ever denied anything.
 */

const base = { id: '1', name: 'A', email: 'a@b.c', status: 'active' }

describe('evaluatePermission', () => {
  it('grants a permission the user actually holds', () => {
    const user = { ...base, permissions: ['users.read', 'menu.read'] }
    expect(evaluatePermission(user, 'users.read')).toBe(true)
  })

  it('denies a permission the user does not hold', () => {
    const user = { ...base, permissions: ['users.read'] }
    expect(evaluatePermission(user, 'roles.read')).toBe(false)
  })

  it('denies an active user who holds nothing', () => {
    // The exact regression: "active" must not imply "everything".
    const user = { ...base, permissions: [] }
    expect(evaluatePermission(user, 'users.read')).toBe(false)
  })

  it('still lets super admin through', () => {
    const user = { ...base, permissions: [], roles: [{ slug: 'super-admin', name: 'Super Admin' }] }
    expect(evaluatePermission(user, 'anything.at.all')).toBe(true)
  })

  it('denies when there is no user', () => {
    expect(evaluatePermission(null, 'users.read')).toBe(false)
  })

  it('denies when permissions are missing from the payload', () => {
    // An older backend that does not send the field must fail closed, not open.
    expect(evaluatePermission({ ...base }, 'users.read')).toBe(false)
  })
})

describe('toAuthUser', () => {
  const me = {
    id: '1',
    name: 'A',
    email: 'a@b.c',
    status: 'active',
    roles: [{ id: 'r1', name: 'Super Admin', slug: 'super-admin' }],
    permissions: ['users.read'],
  }

  it('keeps roles and permissions when storing the session', () => {
    // AuthProvider used to copy only id/name/email/status, dropping both
    // fields — which left super admin with zero visible admin tabs.
    const stored = toAuthUser(me)
    expect(stored.permissions).toEqual(['users.read'])
    expect(stored.roles?.[0].slug).toBe('super-admin')
  })

  it('produces a value usable by evaluatePermission', () => {
    expect(evaluatePermission(toAuthUser(me), 'anything')).toBe(true)
  })

  it('tolerates a payload without roles or permissions', () => {
    const stored = toAuthUser({ id: '1', name: 'A', email: 'a@b.c', status: 'active' })
    expect(stored.permissions).toEqual([])
    expect(stored.roles).toEqual([])
  })
})

describe('postAuthDestination', () => {
  // The single rule both src/pages/login and src/pages/oauth-callback rely
  // on: a staff account goes to the console, a parent/athlete account (no
  // dashboard.read) goes to their own registration instead of /forbidden.
  it('sends a staff account (dashboard.read) to /dashboard', () => {
    const user = { ...base, permissions: ['dashboard.read'] }
    expect(postAuthDestination(user)).toBe('/dashboard')
  })

  it('sends a parent/athlete account (no dashboard.read) to /daftar', () => {
    const user = { ...base, permissions: ['registration.read'] }
    expect(postAuthDestination(user)).toBe('/daftar')
  })

  it('sends super admin to /dashboard even without an explicit grant', () => {
    const user = { ...base, permissions: [], roles: [{ slug: 'super-admin', name: 'Super Admin' }] }
    expect(postAuthDestination(user)).toBe('/dashboard')
    // super-admin bypasses evaluatePermission's explicit-grant check
    expect(evaluatePermission(user, 'dashboard.read')).toBe(true)
  })

  it('sends no user (fails closed) to /daftar', () => {
    expect(postAuthDestination(null)).toBe('/daftar')
  })

  it('review item 6: sends a coach account to /coach (Beranda), not /dashboard', () => {
    const user = { ...base, permissions: ['sessions.read', 'sessions.update', 'dashboard.read'], roles: [{ slug: 'coach', name: 'Pelatih' }] }
    expect(postAuthDestination(user)).toBe('/coach')
  })

  it('review item 6: sends a head-coach account to /coach too', () => {
    const user = { ...base, permissions: ['sessions.read', 'sessions.manage', 'dashboard.read'], roles: [{ slug: 'head-coach', name: 'Head Coach' }] }
    expect(postAuthDestination(user)).toBe('/coach')
  })

  it('sabotage: super admin stays on /dashboard even if it also carries a coach role', () => {
    const user = { ...base, permissions: [], roles: [{ slug: 'super-admin', name: 'Super Admin' }, { slug: 'coach', name: 'Pelatih' }] }
    expect(postAuthDestination(user)).toBe('/dashboard')
  })
})
