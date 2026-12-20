import { create } from "zustand";
import type { Photo } from "@/lib/image";
export type Slot = "front" | "back" | "portrait";
type Photos = Record<Slot, Photo | null>;
type Editor = Photos & {
  put: (slot: Slot, photo: Photo | null) => void;
  swap: () => void;
  clear: (slots: Slot[]) => void;
};
export const useEditor = create<Editor>((set, get) => ({
  front: null,
  back: null,
  portrait: null,
  put(slot, photo) {
    const old = get()[slot];
    if (old) URL.revokeObjectURL(old.url);
    set({ [slot]: photo });
  },
  swap() {
    set(({ front, back }) => ({ front: back, back: front }));
  },
  clear(slots) {
    slots.forEach((slot) => get().put(slot, null));
  },
}));
