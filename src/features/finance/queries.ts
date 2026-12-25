/**
 * Keuangan · Tarif (kontrak tarif.md). Satu snapshot tarif ("TariffVersion")
 * menyimpan semua harga pasangan program x level + biaya lain, berlaku mulai
 * tanggal 1. Status dihitung backend: terjadwal / berlaku / selesai / dibatalkan.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { apiClient } from '@/shared/api/client'
import type { ApiSuccess } from '@/shared/api/types'

/** Backend menghitung status, selalu dalam huruf besar (app.api.v1.finance.service). */
export type TariffStatus = 'TERJADWAL' | 'BERLAKU' | 'SELESAI' | 'DIBATALKAN'

export interface TariffPrice {
  class_level_id: string
  program_id: string
  amount: number
}

/** Hanya biaya yang bisa diubah & tersimpan di versi; sisanya (pendaftaran,
 *  uji level, sesi pengganti) terkunci "Gratis" dan tidak pernah dikirim. */
export interface TariffFees {
  privat_sesi: number
  fun_holiday: number
  street_rolling: number
  /** Opsional: null = tidak ada denda. */
  denda: number | null
}

/** schemas.finance.VersionOut — tidak membawa daftar harga; harga hanya ada
 *  di current/pairs (pairs bawa current_price & scheduled_price). */
export interface TariffVersion {
  id: string
  /** ISO, selalu tanggal 1, mis. "2027-02-01". */
  effective_month: string
  status: TariffStatus
  fees: TariffFees
  notify_parents: boolean
  /** Jumlah keluarga yang diberi notifikasi saat dijadwalkan. */
  notified_count: number
  created_at: string
  cancelled_at: string | null
  /** Hanya versi TERJADWAL yang bisa dibatalkan (backend menghitung ini). */
  can_cancel: boolean
}

export interface TariffPair {
  program_id: string
  program_name: string
  class_level_id: string
  class_level_name: string
  /** Program ini dibuka untuk level ini (diatur di Kelola pelatihan). */
  open: boolean
  /** Atlet aktif dengan pasangan (program, level) ini, untuk hitung tagihan. */
  active_count: number
  current_price: number | null
  scheduled_price: number | null
}

export interface TariffKpis {
  active_athletes: number
  monthly_billing_now: number
  avg_per_athlete: number
  cheapest_price: number | null
  most_expensive_price: number | null
}

export interface TariffsResponse {
  current: TariffVersion | null
  scheduled: TariffVersion | null
  /** Semua versi, termasuk current/scheduled, terbaru dulu. */
  history: TariffVersion[]
  pairs: TariffPair[]
  /** Pilihan "Berlaku mulai", ISO tanggal 1, sudah difilter aturan H-30. */
  effective_options: string[]
  kpis: TariffKpis
}

export interface ScheduleTariffInput {
  effective_month: string
  prices: TariffPrice[]
  fees: TariffFees
  notify_parents: boolean
}

export const EMPTY_FEES: TariffFees = { privat_sesi: 0, fun_holiday: 0, street_rolling: 0, denda: null }

const KEY = ['finance', 'tariffs']

export function useTariffs() {
  return useQuery({
    queryKey: KEY,
    queryFn: async () => (await apiClient.get<ApiSuccess<TariffsResponse>>('/finance/tariffs')).data.data,
  })
}

export function useScheduleTariff() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (body: ScheduleTariffInput) =>
      (await apiClient.post<ApiSuccess<TariffVersion>>('/finance/tariffs', body)).data.data,
    onSuccess: () => qc.invalidateQueries({ queryKey: KEY }),
  })
}

export function useCancelTariff() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => {
      await apiClient.post(`/finance/tariffs/${id}/cancel`)
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: KEY }),
  })
}
