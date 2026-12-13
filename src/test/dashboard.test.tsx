import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { DashboardPage } from '@/pages/dashboard'
import { useAuthStore } from '@/features/auth/store'

function renderDashboard() {
  return render(<DashboardPage />)
}

describe('athlete dashboard', () => {
  beforeEach(() => {
    useAuthStore.setState({ user: { id: '1', name: 'Medina Putri', email: 'm@example.com', status: 'active' } as never })
  })

  it('greets the signed-in user by first name', () => {
    renderDashboard()
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Selamat datang, Medina')
  })

  it('tells the user the numbers are sample data', () => {
    renderDashboard()
    expect(screen.getByRole('note')).toHaveTextContent(/data contoh/i)
  })

  it('does not offer actions that do nothing yet', () => {
    renderDashboard()
    expect(screen.getByRole('button', { name: /lihat detail jam latihan/i })).toBeDisabled()
  })

  it('shows every card from the design', () => {
    renderDashboard()
    for (const name of ['Jam latihan', 'Latihan hari ini', 'Menuju Level 5', 'Tugas latihan', 'Jadwal · Desember 2026']) {
      expect(screen.getByRole('heading', { name })).toBeInTheDocument()
    }
    expect(screen.getByRole('img', { name: /komposisi latihan/i })).toBeInTheDocument()
  })

  it('ticks a training task and updates the count', async () => {
    renderDashboard()
    const user = userEvent.setup()
    expect(screen.getByLabelText('2 dari 6 selesai')).toBeInTheDocument()
    const sprint = screen.getByRole('button', { name: 'Tandai selesai: Sprint 200 m × 4' })
    expect(sprint).toHaveAttribute('aria-pressed', 'false')
    await user.click(sprint)
    expect(sprint).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByLabelText('3 dari 6 selesai')).toBeInTheDocument()
  })

  it('opens one record at a time', async () => {
    renderDashboard()
    const user = userEvent.setup()
    const gear = screen.getByRole('button', { name: /perlengkapan/i })
    const pay = screen.getByRole('button', { name: /pembayaran/i })
    expect(gear).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByText('Sepatu Allstar 3×110 mm')).toBeInTheDocument()
    await user.click(pay)
    expect(pay).toHaveAttribute('aria-expanded', 'true')
    expect(gear).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByText('Sepatu Allstar 3×110 mm')).toBeNull()
    expect(screen.getByText('Kelas Reguler · Lunas')).toBeInTheDocument()
  })

  describe('training stopwatch', () => {
    beforeEach(() => vi.useFakeTimers({ shouldAdvanceTime: true }))
    afterEach(() => vi.useRealTimers())

    it('starts, pauses and resets', async () => {
      renderDashboard()
      const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
      const clock = screen.getByRole('timer')
      expect(clock).toHaveTextContent('35:20')
      await user.click(screen.getByRole('button', { name: 'Mulai latihan' }))
      act(() => {
        vi.advanceTimersByTime(3000)
      })
      expect(clock).toHaveTextContent('35:23')
      expect(screen.getByText('BERJALAN')).toBeInTheDocument()
      await user.click(screen.getByRole('button', { name: 'Jeda latihan' }))
      act(() => {
        vi.advanceTimersByTime(3000)
      })
      expect(clock).toHaveTextContent('35:23')
      await user.click(screen.getByRole('button', { name: 'Ulang dari nol' }))
      expect(clock).toHaveTextContent('00:00')
      expect(within(clock.closest('section')!).getByText('DIJEDA')).toBeInTheDocument()
    })
  })
})
