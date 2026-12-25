import { test, expect } from '@playwright/test'

test('rekening pembayaran card renders on /keuangan/tarif', async ({ page }) => {
  await page.route('**/api/v1/auth/refresh', (route) => route.fulfill({ json: { data: { access_token: 't' }, message: 'OK' } }))
  await page.route('**/api/v1/auth/me', (route) => route.fulfill({ json: { data: { id: 'u1', name: 'Admin', email: 'a@a.id', status: 'active', roles: [], permissions: ['finance.read', 'finance.update'] }, message: 'OK' } }))
  await page.route('**/api/v1/settings/public', (route) => route.fulfill({ json: { data: [], message: 'OK' } }))
  await page.route('**/api/v1/menus/my-menu**', (route) => route.fulfill({ json: { data: [], message: 'OK' } }))
  await page.route('**/api/v1/notifications/**', (route) => route.fulfill({ json: { data: [], message: 'OK' } }))
  await page.route('**/api/v1/training/class-levels', (route) => route.fulfill({ json: { data: [], message: 'OK' } }))
  await page.route('**/api/v1/training/tiers', (route) => route.fulfill({ json: { data: [], message: 'OK' } }))
  await page.route('**/api/v1/training/programs', (route) => route.fulfill({ json: { data: [], message: 'OK' } }))
  await page.route('**/api/v1/finance/tariffs', (route) =>
    route.fulfill({ json: { data: { current: null, scheduled: null, history: [], pairs: [], effective_options: [], kpis: { active_athletes: 0, monthly_billing_now: 0, avg_per_athlete: 0, cheapest_price: null, most_expensive_price: null } }, message: 'OK' } }),
  )
  await page.route('**/api/v1/finance/bank-account', (route) =>
    route.fulfill({ json: { data: { bank_name: 'BCA', account_number: '1234567890', account_holder: 'Allstar Inline Skate' }, message: 'OK' } }),
  )
  await page.setViewportSize({ width: 1440, height: 1000 })
  await page.goto('/keuangan/tarif')
  await expect(page.getByRole('heading', { name: 'Rekening pembayaran' })).toBeVisible()
  await expect(page.getByText('BCA · 1234567890')).toBeVisible()
  await page.getByRole('heading', { name: 'Rekening pembayaran' }).scrollIntoViewIfNeeded()
  await page.screenshot({ path: test.info().outputPath('tf-bank.png') })
  await page.getByRole('button', { name: 'Ubah rekening' }).click()
  await expect(page.getByRole('button', { name: 'Simpan' })).toBeVisible()
})
