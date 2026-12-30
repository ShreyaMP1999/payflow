import { configureStore, createSlice, PayloadAction } from "@reduxjs/toolkit";
import AsyncStorage from "@react-native-async-storage/async-storage";

export type Product = {
  id: string;
  barcode: string;
  name: string;
  stock: number;
  priceCents: number;
};
export type Line = Pick<Product, "id" | "name" | "priceCents"> & {
  quantity: number;
};
export type Ticket = { key: string; discount: number; lines: Line[] };
export type Receipt = Ticket & {
  total: number;
  created: string;
  refunded: boolean;
};
export const amount = (lines: Line[], discount = 0) =>
  Math.round(
    (lines.reduce((sum, l) => sum + l.quantity * l.priceCents, 0) *
      (100 - discount)) /
      100,
  );
export const money = (cents: number) => "$" + (cents / 100).toFixed(2);
export function available(p: Product, queue: Ticket[]) {
  return (
    p.stock -
    queue.reduce(
      (n, t) => n + (t.lines.find((l) => l.id === p.id)?.quantity ?? 0),
      0,
    )
  );
}
const empty = {
  cart: [] as Line[],
  discount: 0,
  queue: [] as Ticket[],
  products: [] as Product[],
  receipts: [] as Receipt[],
  lastSync: "",
};
export type Snapshot = typeof empty;
const initialState = {
  ...empty,
  payment: "idle" as "idle" | "review" | "declined" | "queued" | "approved",
  rejected: "",
  error: "",
  busy: false,
  offline: false,
};
const register = createSlice({
  name: "register",
  initialState,
  reducers: {
    restore: (_, a: PayloadAction<Snapshot>) => ({
      ...initialState,
      ...a.payload,
    }),
    change(s, a: PayloadAction<{ product: Product; delta: number }>) {
      const { product: p, delta } = a.payload;
      const line = s.cart.find((l) => l.id === p.id);
      if (delta > 0 && (line?.quantity ?? 0) >= available(p, s.queue)) {
        s.error = "No more stock for " + p.name;
        return;
      }
      if (line) {
        line.quantity += delta;
        if (line.quantity <= 0) s.cart = s.cart.filter((l) => l.id !== p.id);
      } else if (delta > 0)
        s.cart.push({
          id: p.id,
          name: p.name,
          priceCents: p.priceCents,
          quantity: 1,
        });
      s.payment = "idle";
      s.error = "";
      if (!s.cart.length) s.discount = 0;
    },
    discount(s, a: PayloadAction<number>) {
      s.discount = a.payload;
      s.payment = "idle";
    },
    payment(s, a: PayloadAction<typeof initialState.payment>) {
      s.payment = a.payload;
    },
    enqueue(s, a: PayloadAction<string>) {
      if (!s.cart.length || s.payment !== "review") return;
      s.queue.push({ key: a.payload, lines: s.cart, discount: s.discount });
      s.cart = [];
      s.discount = 0;
      s.payment = "queued";
    },
    synced(
      s,
      a: PayloadAction<
        Pick<Snapshot, "products" | "receipts" | "lastSync"> & {
          completed: string[];
        }
      >,
    ) {
      const { completed, products, receipts, lastSync } = a.payload;
      s.products = products;
      s.receipts = receipts;
      s.lastSync = lastSync;
      s.queue = s.queue.filter((t) => !completed.includes(t.key));
      if (completed.length && !s.queue.length && s.payment === "queued")
        s.payment = "approved";
    },
    rejected(s, a: PayloadAction<string>) {
      s.rejected = a.payload;
    },
    cancelRejected(s) {
      if (!s.rejected || s.busy) return;
      s.queue = s.queue.filter((t) => t.key !== s.rejected);
      s.rejected = "";
      s.error = "";
      s.payment = "idle";
    },
    busy(s, a: PayloadAction<boolean>) {
      s.busy = a.payload;
    },
    error(s, a: PayloadAction<string>) {
      s.error = a.payload;
    },
    offline(s, a: PayloadAction<boolean>) {
      s.offline = a.payload;
    },
  },
});
export const actions = register.actions;
export const store = configureStore({ reducer: register.reducer });
export type State = ReturnType<typeof store.getState>;
export const storageKey = (email: string) => "payflow:register:v1:" + email;
// Serialize writes so a delayed cart save cannot overwrite a later checkout.
let pending = Promise.resolve();
export function persist(email: string) {
  const { cart, discount, queue, products, receipts, lastSync } =
    store.getState();
  const value = JSON.stringify({
    cart,
    discount,
    queue,
    products,
    receipts,
    lastSync,
  });
  pending = pending
    .catch(() => {})
    .then(() => AsyncStorage.setItem(storageKey(email), value));
  return pending;
}
export async function restore(email: string) {
  await pending.catch(() => {});
  const saved = await AsyncStorage.getItem(storageKey(email));
  store.dispatch(actions.restore(saved ? JSON.parse(saved) : empty));
}
