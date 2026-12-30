import React, { useState } from "react";
import { Text, View, Share, Platform } from "react-native";
import { Receipt, money, amount } from "./store";
import { Button, css, Row } from "./ui";
import { report } from "./sync";
export function receiptText(r: Receipt) {
  return [
    "PayFlow · Simulation",
    r.key,
    r.created,
    ...r.lines.map(
      (l) =>
        l.quantity + " × " + l.name + "   " + money(l.priceCents * l.quantity),
    ),
    "Subtotal " + money(amount(r.lines)),
    "Discount " + r.discount + "%",
    "Total " + money(r.total),
    r.refunded ? "Refunded" : "Approved",
  ].join("\n");
}
export function ReceiptCard({
  receipt: r,
  refund,
  disabled,
}: {
  receipt: Receipt;
  refund: () => void;
  disabled: boolean;
}) {
  const [confirm, ask] = useState(false),
    [printed, print] = useState(false);
  const message = receiptText(r);
  return (
    <View style={css.card}>
      <Text style={css.eyebrow}>
        {r.refunded ? "REFUNDED" : "APPROVED"} · SIMULATION
      </Text>
      <Text selectable>{message}</Text>
      <Row>
        <Button label="Print simulation" press={() => print(true)} />
        {Platform.OS !== "web" && (
          <Button
            label="Share receipt"
            press={() => void Share.share({ message }).catch(report)}
          />
        )}
        {!r.refunded && (
          <Button
            disabled={disabled}
            label={confirm ? "Confirm full refund" : "Refund"}
            press={() => {
              if (confirm) refund();
              ask(!confirm);
            }}
          />
        )}
        {confirm && <Button label="Cancel" press={() => ask(false)} />}
      </Row>
      {printed && (
        <View style={{ backgroundColor: "#fff7dd", padding: 16, gap: 10 }}>
          <Text>Printer simulation · Preview</Text>
          <Text
            style={{
              fontFamily: Platform.OS === "ios" ? "Courier" : "monospace",
            }}
          >
            {message}
          </Text>
          <Button label="Close preview" press={() => print(false)} />
        </View>
      )}
    </View>
  );
}
