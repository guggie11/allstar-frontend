import { describe, it, expect, vi, afterEach } from 'vitest'
import { renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { apiClient } from '@/shared/api/client'
import { useUpdateDocument, useUploadPhoto, useUploadRaceFile } from '@/features/family/queries'

// Pengingat (lihat laporan): pola unggah multipart di app ini mengirim
// header 'Content-Type': 'multipart/form-data' secara eksplisit per
// request (sama seperti features/profile & features/settings) — axios
// yang menambahkan ";boundary=..."-nya saat body adalah FormData. Dua tes
// di bawah membuktikan PANGGILAN ke apiClient benar (body = FormData berisi
// file asli, BUKAN JSON) tanpa bergantung pada bagaimana jsdom/XHR
// menyerialisasi FormData di jaringan (itu limitasi lingkungan tes, bukan
// perilaku app — dibuktikan lewat Playwright/browser sungguhan di e2e).

function wrapper({ children }: { children: ReactNode }) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
  return <QueryClientProvider client={qc}>{children}</QueryClientProvider>
}

afterEach(() => {
  vi.restoreAllMocks()
})

describe('useUpdateDocument', () => {
  it('mengirim body FormData berisi file asli (bukan JSON) + header multipart', async () => {
    const spy = vi.spyOn(apiClient, 'put').mockResolvedValue({
      data: { data: { key: 'birth_cert', label: 'Akta kelahiran', required: true, status: 'uploaded', file: null }, message: 'OK' },
    } as never)
    const { result } = renderHook(() => useUpdateDocument('medina'), { wrapper })
    const file = new File(['x'], 'akta.jpg', { type: 'image/jpeg' })
    result.current.mutate({ key: 'birth_cert', file })
    await waitFor(() => expect(result.current.isSuccess).toBe(true))

    expect(spy).toHaveBeenCalledTimes(1)
    const [url, body, config] = spy.mock.calls[0]
    expect(url).toBe('/family/athletes/medina/documents/birth_cert')
    expect(body).toBeInstanceOf(FormData)
    expect((body as FormData).get('file')).toBe(file)
    expect((config as { headers?: Record<string, string> })?.headers?.['Content-Type']).toBe('multipart/form-data')
  })

  it('menyertakan valid_until di FormData ketika diberikan (surat sehat)', async () => {
    const spy = vi.spyOn(apiClient, 'put').mockResolvedValue({
      data: { data: { key: 'health_letter', label: 'Surat keterangan sehat', required: true, status: 'uploaded', file: null }, message: 'OK' },
    } as never)
    const { result } = renderHook(() => useUpdateDocument('medina'), { wrapper })
    const file = new File(['x'], 'surat.jpg', { type: 'image/jpeg' })
    result.current.mutate({ key: 'health_letter', file, validUntil: '2027-06-01' })
    await waitFor(() => expect(result.current.isSuccess).toBe(true))

    const [, body] = spy.mock.calls[0]
    expect((body as FormData).get('valid_until')).toBe('2027-06-01')
  })
})

describe('useUploadPhoto', () => {
  it('mengirim body FormData berisi file asli (bukan JSON) + header multipart', async () => {
    const spy = vi.spyOn(apiClient, 'post').mockResolvedValue({
      data: { data: { id: 'p1', uploaded_at: '2026-01-01T00:00:00Z', is_cover: true, width: 800, height: 800 }, message: 'OK' },
    } as never)
    const { result } = renderHook(() => useUploadPhoto('medina'), { wrapper })
    const file = new File(['x'], 'a.jpg', { type: 'image/jpeg' })
    result.current.mutate(file)
    await waitFor(() => expect(result.current.isSuccess).toBe(true))

    expect(spy).toHaveBeenCalledTimes(1)
    const [url, body, config] = spy.mock.calls[0]
    expect(url).toBe('/family/athletes/medina/photos')
    expect(body).toBeInstanceOf(FormData)
    expect((body as FormData).get('file')).toBe(file)
    expect((config as { headers?: Record<string, string> })?.headers?.['Content-Type']).toBe('multipart/form-data')
  })
})

describe('useUploadRaceFile — Riwayat lomba (papan 3.6)', () => {
  it('mengirim body FormData berisi file asli (bukan JSON) + header multipart ke /races/{raceId}/files', async () => {
    const spy = vi.spyOn(apiClient, 'post').mockResolvedValue({
      data: { data: { id: 'r1', name: 'Lomba', date: '2026-01-01', location: null, discipline: 'Speed', coach_note: null, best_label: '—', results: [], files: [] }, message: 'OK' },
    } as never)
    const { result } = renderHook(() => useUploadRaceFile('medina'), { wrapper })
    const file = new File(['x'], 'sertifikat.jpg', { type: 'image/jpeg' })
    result.current.mutate({ raceId: 'r1', file })
    await waitFor(() => expect(result.current.isSuccess).toBe(true))

    expect(spy).toHaveBeenCalledTimes(1)
    const [url, body, config] = spy.mock.calls[0]
    expect(url).toBe('/family/athletes/medina/races/r1/files')
    expect(body).toBeInstanceOf(FormData)
    expect((body as FormData).get('file')).toBe(file)
    expect((config as { headers?: Record<string, string> })?.headers?.['Content-Type']).toBe('multipart/form-data')
  })
})
