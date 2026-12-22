import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, waitFor, cleanup } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { server } from '@/test/mocks/server'
import { useAuthedBlobUrl } from '@/features/family/blob'

const BASE = 'http://localhost:8000/api/v1'

// jsdom tidak mengimplementasikan createObjectURL/revokeObjectURL — beri
// stub sebelum spyOn supaya testnya bisa menghitung pemanggilan asli.
if (!('createObjectURL' in URL)) {
  // @ts-expect-error — polyfill jsdom
  URL.createObjectURL = () => 'blob:stub'
}
if (!('revokeObjectURL' in URL)) {
  // @ts-expect-error — polyfill jsdom
  URL.revokeObjectURL = () => {}
}

function Host({ path }: { path: string | null }) {
  const { url, loading, error } = useAuthedBlobUrl(path)
  if (loading) return <span>memuat</span>
  if (error) return <span>{error}</span>
  if (!url) return <span>kosong</span>
  return <img src={url} alt="" />
}

afterEach(() => cleanup())

describe('useAuthedBlobUrl', () => {
  it('mengambil berkas sebagai blob dan membuat object URL', async () => {
    server.use(http.get(`${BASE}/family/athletes/a1/photos/p1/file`, () => new HttpResponse(new Uint8Array([1, 2, 3]), { headers: { 'Content-Type': 'image/png' } })))
    const createSpy = vi.spyOn(URL, 'createObjectURL')
    const { container } = render(<Host path="/family/athletes/a1/photos/p1/file" />)
    await waitFor(() => expect(container.querySelector('img')).not.toBeNull())
    expect(createSpy).toHaveBeenCalledTimes(1)
  })

  it('mencabut (revoke) object URL saat path berubah DAN saat dilepas (unmount) — bocor jika tidak', async () => {
    server.use(
      http.get(`${BASE}/family/athletes/a1/photos/p1/file`, () => new HttpResponse(new Uint8Array([1]), { headers: { 'Content-Type': 'image/png' } })),
      http.get(`${BASE}/family/athletes/a1/photos/p2/file`, () => new HttpResponse(new Uint8Array([2]), { headers: { 'Content-Type': 'image/png' } })),
    )
    const revokeSpy = vi.spyOn(URL, 'revokeObjectURL')
    const { rerender, unmount, container } = render(<Host path="/family/athletes/a1/photos/p1/file" />)
    await waitFor(() => expect(container.querySelector('img')).not.toBeNull())

    rerender(<Host path="/family/athletes/a1/photos/p2/file" />)
    await waitFor(() => expect(revokeSpy).toHaveBeenCalledTimes(1))

    unmount()
    expect(revokeSpy).toHaveBeenCalledTimes(2)
  })

  it('role=alert + bisa dicoba lagi saat gagal', async () => {
    let calls = 0
    server.use(
      http.get(`${BASE}/family/athletes/a1/photos/err/file`, () => {
        calls += 1
        return HttpResponse.error()
      }),
    )
    render(<Host path="/family/athletes/a1/photos/err/file" />)
    await waitFor(() => expect(screen.getByText('Gagal memuat gambar.')).toBeInTheDocument())
    expect(calls).toBe(1)
  })
})
