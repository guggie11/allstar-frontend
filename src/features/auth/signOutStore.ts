import { create } from 'zustand'

/** One sign-out confirmation for the whole app; any "Keluar" button opens it. */
export const useSignOutDialog = create<{ open: boolean; show: () => void; hide: () => void }>()((set) => ({
  open: false,
  show: () => set({ open: true }),
  hide: () => set({ open: false }),
}))
