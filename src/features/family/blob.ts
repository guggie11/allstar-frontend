// Gambar/berkas (dokumen & foto galeri) disimpan privat dan hanya bisa
// diambil lewat apiClient berautentikasi (bearer token) — <img src> biasa
// TIDAK BISA membawa header Authorization, jadi kita ambil sebagai blob lalu
// buat object URL, dan WAJIB mencabutnya (URL.revokeObjectURL) begitu
// komponen lepas atau url berubah, supaya tidak bocor memori (kontrak FE).
import { useEffect, useState } from 'react'
import { apiClient } from '@/shared/api/client'

export interface AuthedBlob {
  /** Object URL siap pakai di <img src>, atau null selagi memuat/gagal. */
  url: string | null
  loading: boolean
  error: string | null
  retry: () => void
}

/** Ambil `path` (relatif ke apiClient baseURL) sebagai blob terautentikasi dan ubah jadi object URL. */
export function useAuthedBlobUrl(path: string | null): AuthedBlob {
  const [objectUrl, setObjectUrl] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    if (!path) {
      setObjectUrl(null)
      setError(null)
      setLoading(false)
      return
    }
    let cancelled = false
    let created: string | null = null
    setLoading(true)
    setError(null)
    apiClient
      .get(path, { responseType: 'blob' })
      .then((res) => {
        if (cancelled) return
        created = URL.createObjectURL(res.data as Blob)
        setObjectUrl(created)
      })
      .catch(() => {
        if (!cancelled) setError('Gagal memuat gambar.')
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
      // Pencabutan ini WAJIB (lihat catatan sabotase di report): tanpa ini,
      // tiap ganti foto/dokumen membocorkan satu object URL permanen.
      if (created) URL.revokeObjectURL(created)
    }
  }, [path, attempt])

  return { url: objectUrl, loading, error, retry: () => setAttempt((a) => a + 1) }
}

/**
 * Buka berkas privat (dokumen PDF/gambar) di tab baru. Tab dibuka SEGERA
 * (synchronous, dari dalam pointer event) supaya tidak diblokir popup
 * blocker, lalu diarahkan ke object URL begitu blob datang. Object URL
 * dicabut setelah jeda (tab sudah sempat memuatnya) — bukan segera, karena
 * tab lain yang sedang menampilkannya.
 */
export async function openAuthedFileInNewTab(path: string): Promise<void> {
  const win = window.open('', '_blank')
  try {
    const res = await apiClient.get(path, { responseType: 'blob' })
    const url = URL.createObjectURL(res.data as Blob)
    if (win) win.location.href = url
    else window.open(url, '_blank')
    setTimeout(() => URL.revokeObjectURL(url), 60_000)
  } catch (err) {
    win?.close()
    throw err
  }
}
