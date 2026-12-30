import { ApolloClient, InMemoryCache, gql } from "@apollo/client";
import { Product, Receipt, Ticket } from "./store";
export const base = process.env.EXPO_PUBLIC_API_URL || "http://localhost:8080";
const fields = gql`
  fragment Details on Receipt {
    key
    created
    discount
    total
    refunded
    lines {
      id
      name
      quantity
      priceCents
    }
  }
`;
const snapshot = gql`
  query Register {
    products {
      id
      name
      priceCents
      stock
      barcode
    }
    receipts {
      ...Details
    }
  }
  ${fields}
`;
export async function login(email: string, password: string) {
  const response = await fetch(base + "/api/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  if (!response.ok) throw Error("Sign-in failed. Check your credentials.");
  const { token } = await response.json();
  const client = new ApolloClient({
    uri: base + "/graphql",
    headers: { authorization: "Bearer " + token },
    cache: new InMemoryCache({ addTypename: false }),
    defaultOptions: {
      query: { fetchPolicy: "no-cache" },
      mutate: { fetchPolicy: "no-cache" },
    },
  });
  return {
    email,
    async load() {
      return (
        await client.query<{ products: Product[]; receipts: Receipt[] }>({
          query: snapshot,
        })
      ).data;
    },
    sell(t: Ticket) {
      return client.mutate({
        mutation: gql`
          mutation Sell($key: String!, $items: [SaleItem!]!, $discount: Int!) {
            sell(key: $key, items: $items, discount: $discount) {
              key
            }
          }
        `,
        variables: {
          key: t.key,
          discount: t.discount,
          items: t.lines.map(({ id, quantity, priceCents }) => ({
            id,
            quantity,
            priceCents,
          })),
        },
      });
    },
    refund(key: string) {
      return client.mutate({
        mutation: gql`
          mutation Refund($key: String!) {
            refund(key: $key) {
              refunded
            }
          }
        `,
        variables: { key },
      });
    },
    count(p: Product, stock: number) {
      return client.mutate({
        mutation: gql`
          mutation Count($id: ID!, $expected: Int!, $stock: Int!) {
            setStock(id: $id, expected: $expected, stock: $stock) {
              stock
            }
          }
        `,
        variables: { id: p.id, expected: p.stock, stock },
      });
    },
  };
}
export type Session = Awaited<ReturnType<typeof login>>;
