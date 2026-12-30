import React, { useState, useRef } from "react";
import { View, Text, Pressable } from "react-native";
import { CameraView, useCameraPermissions } from "expo-camera";
import { useSelector } from "react-redux";
import {
  State,
  Product,
  available,
  store,
  actions,
  money,
  amount,
} from "./store";
import { Button, Row, css, Input } from "./ui";
const { dispatch } = store;
function Scanner({
  scan,
  close,
}: {
  scan: (code: string) => void;
  close: () => void;
}) {
  const [permission, ask] = useCameraPermissions();
  const used = useRef(false);
  return (
    <View style={css.card}>
      {permission?.granted ? (
        <CameraView
          style={{ height: 230 }}
          facing="back"
          onBarcodeScanned={({ data }) => {
            if (!used.current) {
              used.current = true;
              scan(data);
              close();
            }
          }}
        />
      ) : (
        <>
          <Text>Allow camera access or enter the barcode manually.</Text>
          <Button
            label="Allow camera"
            press={() =>
              void ask().catch(() =>
                dispatch(actions.error("Camera unavailable")),
              )
            }
          />
        </>
      )}
      <Button label="Close scanner" press={close} />
    </View>
  );
}
export function Catalog({
  count,
}: {
  count?: (p: Product, n: number) => void;
}) {
  const { products, queue, busy, offline } = useSelector((s: State) => s);
  const [query, set] = useState(""),
    [camera, show] = useState(false);
  const change = (p: Product) =>
    dispatch(actions.change({ product: p, delta: 1 }));
  function scan(code: string) {
    const p = products.find((p) => p.barcode === code.trim());
    if (!p) {
      dispatch(actions.error("Unknown barcode"));
      return;
    }
    if (count) set(p.barcode);
    else {
      change(p);
      set("");
    }
  }
  return (
    <View style={{ gap: 14, flexGrow: 1, flexShrink: 1 }}>
      <Text style={css.title}>{count ? "Inventory" : "Products"}</Text>
      <Row>
        <Input
          style={{ flex: 1, minWidth: 130 }}
          value={query}
          onChangeText={set}
          placeholder="Search or enter barcode"
          onSubmitEditing={() => scan(query)}
        />
        <Button label="Scan" press={() => show(true)} />
      </Row>
      {camera && <Scanner scan={scan} close={() => show(false)} />}
      <Row>
        {products
          .filter((p) =>
            (p.name + " " + p.barcode)
              .toLowerCase()
              .includes(query.toLowerCase()),
          )
          .map((p, i) => {
            const stock = available(p, queue);
            return count ? (
              <Count
                key={p.id + ":" + p.stock}
                product={p}
                save={count}
                disabled={busy || offline || !!queue.length}
              />
            ) : (
              <Pressable
                key={p.id}
                accessibilityRole="button"
                accessibilityLabel={"Add " + p.name}
                disabled={stock <= 0}
                onPress={() => change(p)}
                style={({ pressed }) => [
                  css.card,
                  {
                    flexBasis: "46%",
                    flexGrow: 1,
                    minWidth: 145,
                    opacity: pressed || stock <= 0 ? 0.55 : 1,
                  },
                ]}
              >
                <Row>
                  <View
                    style={{
                      backgroundColor: [
                        "#cceee1",
                        "#ffe3c1",
                        "#dae4ff",
                        "#ede2f7",
                      ][i % 4],
                      padding: 12,
                      borderRadius: 12,
                    }}
                  >
                    <Text style={css.label}>
                      {p.name.slice(0, 2).toUpperCase()}
                    </Text>
                  </View>
                  <Text style={css.sub}>{p.barcode}</Text>
                </Row>
                <Text style={css.label}>{p.name}</Text>
                <Row>
                  <Text style={[css.label, { flex: 1 }]}>
                    {money(p.priceCents)}
                  </Text>
                  <Text style={css.sub}>{stock} left</Text>
                </Row>
              </Pressable>
            );
          })}
      </Row>
      {!products.length && (
        <Text>Catalog empty. Add products via the REST API.</Text>
      )}
    </View>
  );
}
function Count({
  product: p,
  save,
  disabled,
}: {
  product: Product;
  save: (p: Product, n: number) => void;
  disabled: boolean;
}) {
  const [value, set] = useState(String(p.stock));
  return (
    <View style={[css.card, { flexGrow: 1 }]}>
      <Text style={css.label}>
        {p.name} · {p.barcode}
      </Text>
      <Text style={css.sub}>On hand · {p.stock}</Text>
      <Row>
        <Input
          placeholder={"Count " + p.name}
          keyboardType="number-pad"
          value={value}
          onChangeText={set}
          style={{ minWidth: 80 }}
        />
        <Button
          label="Save count"
          disabled={
            disabled ||
            !/^\d+$/.test(value) ||
            Number(value) > 2147483647 ||
            Number(value) === p.stock
          }
          press={() => save(p, Number(value))}
        />
      </Row>
    </View>
  );
}
export function Cart({ approve }: { approve: () => void }) {
  const { cart, products, discount, payment, busy } = useSelector(
    (s: State) => s,
  );
  const subtotal = amount(cart),
    total = amount(cart, discount);
  return (
    <View style={css.card}>
      <Text style={css.eyebrow}>CURRENT SALE</Text>
      {!cart.length && (
        <Text style={css.sub}>Scan or tap a product to begin.</Text>
      )}
      {cart.map((l) => {
        const product = products.find((p) => p.id === l.id) ?? {
          ...l,
          stock: 0,
          barcode: "",
        };
        return (
          <View key={l.id} style={{ gap: 6 }}>
            <Text style={css.label}>{l.name}</Text>
            <Row>
              <Button
                label="−"
                press={() => dispatch(actions.change({ product, delta: -1 }))}
              />
              <Text>{l.quantity}</Text>
              <Button
                label="+"
                press={() => dispatch(actions.change({ product, delta: 1 }))}
              />
              <Text style={[css.label, { marginLeft: "auto" }]}>
                {money(l.quantity * l.priceCents)}
              </Text>
            </Row>
          </View>
        );
      })}
      {!!cart.length && (
        <>
          <Text style={css.sub}>Discount</Text>
          <Row>
            {[0, 5, 10, 20].map((d) => (
              <Button
                key={d}
                label={d + "%"}
                primary={discount === d}
                press={() => dispatch(actions.discount(d))}
              />
            ))}
          </Row>
          <Text style={css.sub}>
            Subtotal {money(subtotal)} · Saved {money(subtotal - total)}
          </Text>
        </>
      )}
      <Row>
        <Text style={[css.title, { flex: 1 }]}>Total</Text>
        <Text style={css.title}>{money(total)}</Text>
      </Row>
      {payment === "review" ? (
        <>
          <Text style={css.label}>Payment terminal · Simulation</Text>
          <Button
            label={"Approve " + money(total)}
            primary
            disabled={busy}
            press={approve}
          />
          <Button
            label="Decline"
            press={() => dispatch(actions.payment("declined"))}
          />
        </>
      ) : (
        <Button
          primary
          disabled={
            busy || !cart.length || subtotal > 2147483647 || cart.length > 100
          }
          label="Checkout"
          press={() => dispatch(actions.payment("review"))}
        />
      )}
      {payment === "declined" && (
        <Text>Simulation declined · Cart retained</Text>
      )}
      {payment === "queued" && <Text>Pending sync · No receipt yet</Text>}
      {payment === "approved" && (
        <Text>Simulation approved · See Receipts</Text>
      )}
    </View>
  );
}
