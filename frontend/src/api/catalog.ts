import { ApolloClient, InMemoryCache, gql } from "@apollo/client";
import { API_BASE } from "./client";

const client = new ApolloClient({
  uri: API_BASE + "/graphql",
  cache: new InMemoryCache(),
});

export type Product = {
  id: number;
  name: string;
  description: string;
  priceCents: number;
  stock: number;
};

export async function loadProducts(): Promise<Product[]> {
  const { data } = await client.query<{
    products: (Omit<Product, "id"> & { id: string })[];
  }>({
    query: gql`query Catalog { products { id name description priceCents stock } }`,
    fetchPolicy: "network-only",
  });
  return data.products.map(p => ({ ...p, id: Number(p.id) }));
}
