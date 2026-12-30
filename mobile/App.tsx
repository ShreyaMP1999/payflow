import React, { useState, useEffect } from "react";
import {
  View,
  ScrollView,
  Text,
  useWindowDimensions,
  Platform,
} from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { Provider, useSelector } from "react-redux";
import { randomUUID } from "expo-crypto";
import {
  actions,
  store,
  persist,
  restore,
  State,
  amount,
  money,
} from "./src/store";
import { Session, login, base } from "./src/api";
import { sync, report } from "./src/sync";
import { Button, Input, css, Row, ink } from "./src/ui";
import { Catalog, Cart } from "./src/Sale";
import { ReceiptCard } from "./src/Receipts";
const { dispatch } = store;
function SignIn({ start }: { start: (api: Session) => void }) {
  const [email, setEmail] = useState(""),
    [password, setPassword] = useState(""),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  async function submit() {
    setBusy(true);
    setError("");
    try {
      const api = await login(email.trim(), password);
      const snapshot = await api.load();
      await restore(api.email);
      dispatch(
        actions.synced({
          ...snapshot,
          completed: [],
          lastSync: new Date().toISOString(),
        }),
      );
      start(api);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Cannot sign in");
      setBusy(false);
    }
  }
  return (
    <ScrollView
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={{
        flexGrow: 1,
        justifyContent: "center",
        padding: 20,
      }}
    >
      <View
        style={[
          css.card,
          {
            width: "100%",
            maxWidth: 420,
            alignSelf: "center",
            padding: 26,
            gap: 18,
          },
        ]}
      >
        <Text style={css.eyebrow}>PAYFLOW / REGISTER</Text>
        <Text style={css.title}>Cashier sign in</Text>
        <Input
          placeholder="Email"
          value={email}
          onChangeText={setEmail}
          keyboardType="email-address"
        />
        <Input
          placeholder="Password"
          secureTextEntry
          value={password}
          onChangeText={setPassword}
          onSubmitEditing={() => {
            if (!busy) void submit();
          }}
        />
        <Button
          label="Open register"
          disabled={!email || !password || busy}
          primary
          press={submit}
        />
        {!!error && <Text accessibilityRole="alert">{error}</Text>}
        <Text style={css.sub}>Simulated payments · No real charges</Text>
      </View>
    </ScrollView>
  );
}
function Register({ api, exit }: { api: Session; exit: () => void }) {
  const s = useSelector((state: State) => state);
  const [tab, select] = useState("Sale");
  const wide = useWindowDimensions().width >= 800;
  useEffect(() => {
    let previous = store.getState();
    const unsubscribe = store.subscribe(() => {
      const next = store.getState();
      if (
        previous.cart !== next.cart ||
        previous.discount !== next.discount ||
        previous.queue !== next.queue
      )
        void persist(api.email).catch(report);
      previous = next;
    });
    const retry = () => {
      if (store.getState().queue.length) void sync(api);
    };
    retry();
    const timer = setInterval(retry, 30000);
    return () => {
      unsubscribe();
      clearInterval(timer);
    };
  }, [api]);
  return (
    <>
      <View
        style={{
          paddingHorizontal: 18,
          paddingVertical: 14,
          backgroundColor: ink,
        }}
      >
        <Row>
          <Text style={[css.title, { color: "white", flex: 1 }]}>PayFlow</Text>
          <Text style={{ color: "#bdebd9" }}>
            {s.busy
              ? "Syncing…"
              : s.offline
                ? "Offline"
                : s.queue.length + " pending"}
          </Text>
          <Button
            label={s.offline ? "Reconnect" : "Sync"}
            disabled={s.busy}
            press={() => {
              dispatch(actions.offline(false));
              void sync(api);
            }}
          />
        </Row>
      </View>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          width: "100%",
          maxWidth: 1240,
          alignSelf: "center",
          padding: wide ? 28 : 14,
          gap: 18,
          paddingBottom: 70,
        }}
      >
        <Row>
          {["Sale", "Inventory", "Receipts", "System"].map((t) => (
            <Button
              key={t}
              label={t}
              primary={tab === t}
              press={() => select(t)}
            />
          ))}
        </Row>
        {!!s.error && (
          <Text accessibilityRole="alert" style={{ color: "#9b3021" }}>
            {s.error} · Check System or retry Sync.
          </Text>
        )}
        {tab === "Sale" && (
          <View style={{ flexDirection: wide ? "row" : "column", gap: 20 }}>
            <Catalog />
            <View style={wide ? { width: 350 } : undefined}>
              <Cart
                approve={() => {
                  if (store.getState().busy) return;
                  dispatch(actions.enqueue(randomUUID()));
                  void sync(api);
                }}
              />
            </View>
          </View>
        )}
        {tab === "Inventory" && (
          <>
            <Text style={css.sub}>
              Sync pending sales before changing stock.
            </Text>
            <Catalog
              key="inventory"
              count={(p, n) => void sync(api, () => api.count(p, n))}
            />
          </>
        )}
        {tab === "Receipts" && (
          <>
            <Text style={css.title}>Digital receipts</Text>
            {!s.receipts.length && <Text>No confirmed sales yet.</Text>}
            {s.receipts.map((r) => (
              <ReceiptCard
                key={r.key}
                receipt={r}
                disabled={s.busy || s.offline}
                refund={() => void sync(api, () => api.refund(r.key))}
              />
            ))}
          </>
        )}
        {tab === "System" && (
          <View style={css.card}>
            <Text style={css.title}>Diagnostics</Text>
            <Text selectable>
              {Platform.OS} · {base}
            </Text>
            <Text>Last refresh · {s.lastSync}</Text>
            <Text>
              {s.products.length} products · {s.queue.length} pending
            </Text>
            {s.queue.map((t) => (
              <Text selectable key={t.key}>
                {t.key} · {money(amount(t.lines, t.discount))} ·{" "}
                {t.lines.map((l) => l.quantity + " × " + l.name).join(", ")}
              </Text>
            ))}
            {!!s.rejected && (
              <>
                <Text>Stock or price conflict · {s.rejected}</Text>
                <Button
                  label="Cancel rejected sale"
                  disabled={s.busy}
                  press={() => dispatch(actions.cancelRejected())}
                />
              </>
            )}
            <Button
              label="Work offline"
              disabled={s.busy || s.offline}
              press={() => dispatch(actions.offline(true))}
            />
            <Button
              label="Sign out"
              disabled={s.busy}
              press={() => void persist(api.email).then(exit).catch(report)}
            />
          </View>
        )}
      </ScrollView>
    </>
  );
}
export default function App() {
  const [api, set] = useState<Session>();
  return (
    <Provider store={store}>
      <SafeAreaProvider>
        <SafeAreaView style={css.screen}>
          {api ? (
            <Register api={api} exit={() => set(undefined)} />
          ) : (
            <SignIn start={set} />
          )}
        </SafeAreaView>
      </SafeAreaProvider>
    </Provider>
  );
}
