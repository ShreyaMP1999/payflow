import React from "react";
import { render, screen, fireEvent } from "@testing-library/react-native";
import { Provider } from "react-redux";
import { Cart, Catalog } from "../src/Sale";
import { ReceiptCard } from "../src/Receipts";
import { store, actions, amount, restore, persist } from "../src/store";
import { sync } from "../src/sync";
import type { Session } from "../src/api";
jest.mock("@react-native-async-storage/async-storage", () =>
  require("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);
jest.mock("expo-camera", () => ({}));
const product = {
  id: "1",
  stock: 1,
  barcode: "PF-1",
  name: "Beans",
  priceCents: 525,
};
const snapshot = {
  cart: [],
  queue: [],
  products: [product],
  discount: 0,
  receipts: [],
  lastSync: "",
};
const { dispatch, getState } = store;
beforeEach(() => {
  dispatch(actions.restore(snapshot));
});
function add() {
  dispatch(actions.change({ product, delta: 1 }));
}
test("manual scan enforces stock, decline keeps cart and half cents round up", () => {
  render(
    <Provider store={store}>
      <Catalog />
      <Cart approve={jest.fn()} />
    </Provider>,
  );
  fireEvent(
    screen.getByPlaceholderText("Search or enter barcode"),
    "submitEditing",
    { nativeEvent: { text: "PF-1" } },
  );
  const input = screen.getByPlaceholderText("Search or enter barcode");
  fireEvent.changeText(input, "PF-1");
  fireEvent(input, "submitEditing");
  fireEvent.press(screen.getByText("+"));
  expect(getState().error).toMatch(/stock/);
  fireEvent.press(screen.getByText("10%"));
  expect(screen.getByText("$4.73")).toBeTruthy();
  fireEvent.press(screen.getByText("Checkout"));
  fireEvent.press(screen.getByText("Decline"));
  expect(getState().cart).toHaveLength(1);
});
test("restore isolates cashiers and retry reuses the durable key after response loss", async () => {
  add();
  dispatch(actions.payment("review"));
  dispatch(actions.enqueue("key-1234"));
  await persist("a");
  await restore("b");
  expect(getState().queue).toHaveLength(0);
  await restore("a");
  const sell = jest
    .fn()
    .mockRejectedValueOnce(Error("offline"))
    .mockResolvedValue({});
  const api = {
    email: "a",
    sell,
    load: async () => snapshot,
  } as unknown as Session;
  await sync(api);
  expect(getState().queue[0].key).toBe("key-1234");
  await sync(api);
  expect(sell.mock.calls[1]).toEqual(sell.mock.calls[0]);
  expect(getState().queue).toHaveLength(0);
});
test("printer is a preview and refunds require confirmation", () => {
  const refund = jest.fn();
  add();
  const lines = getState().cart;
  render(
    <ReceiptCard
      disabled={false}
      refund={refund}
      receipt={{
        lines,
        discount: 0,
        total: amount(lines),
        created: "today",
        key: "sample-1",
        refunded: false,
      }}
    />,
  );
  fireEvent.press(screen.getByText("Print simulation"));
  expect(screen.getByText(/Printer simulation/)).toBeTruthy();
  fireEvent.press(screen.getByText("Refund"));
  expect(refund).not.toHaveBeenCalled();
  fireEvent.press(screen.getByText("Confirm full refund"));
  expect(refund).toHaveBeenCalledTimes(1);
});

test("a timeout cannot unlock cancellation", async () => {
  add();
  dispatch(actions.payment("review"));
  dispatch(actions.enqueue("timeout-id"));
  await sync({
    email: "a",
    sell: async () => {
      throw Error("timeout");
    },
    load: async () => snapshot,
  } as unknown as Session);
  dispatch(actions.cancelRejected());
  expect(getState().queue).toHaveLength(1);
});
