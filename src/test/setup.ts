import '@testing-library/jest-dom'
import { server } from './mocks/server'

// jsdom tidak mengimplementasikan createObjectURL/revokeObjectURL (dipakai
// untuk menampilkan berkas privat lewat blob — lihat features/family/blob.ts).
// Polyfill GLOBAL di sini (bukan lokal per file test) supaya SEMUA test yang
// merender <AuthedImage>/<img> dari blob (termasuk yang merender banyak
// sekaligus, mis. galeri 20 foto) benar-benar lolos lewat jalur sukses, bukan
// diam-diam jatuh ke cabang error "Gagal memuat gambar." lalu lolos test
// hanya karena testnya sendiri tidak memeriksa jumlah <img>.
let objectUrlSeq = 0
if (typeof URL.createObjectURL !== 'function') {
  URL.createObjectURL = () => `blob:test-${++objectUrlSeq}`
}
if (typeof URL.revokeObjectURL !== 'function') {
  URL.revokeObjectURL = () => {}
}

beforeAll(() => server.listen())
afterEach(() => server.resetHandlers())
afterAll(() => server.close())
