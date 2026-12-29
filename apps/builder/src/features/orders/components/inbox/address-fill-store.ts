import { create } from "zustand"

/** A customer's message an agent asked to read as a shipping address. */
type AddressFillStore = {
  request: { conversationId: string; text: string } | null
  ask: (request: { conversationId: string; text: string }) => void
  clear: () => void
}

export const useAddressFillStore = create<AddressFillStore>((set) => ({
  request: null,
  ask: (request) => set({ request }),
  clear: () => set({ request: null }),
}))
