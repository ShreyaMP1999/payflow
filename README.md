# PayFlow | Retail POS and e-commerce

PayFlow shares one PostgreSQL catalog between a React storefront and an Expo register for phones, tablets and browsers. A shopper checks out through Stripe. A cashier can scan a product, apply a discount, simulate a terminal response and issue a digital receipt. **The register changes real database stock but never moves money.** Use a demo database for simulations.

![Tablet-width Expo web register with two items and a 10% discount](docs/register.png)

## Architecture

```mermaid
flowchart LR
  Web[React and Vite] -->|Apollo catalog| G[Spring GraphQL]
  Web -->|JWT and checkout| REST[Spring REST]
  POS[Expo and Redux Toolkit] -->|Apollo sales and counts| G
  POS -->|Login| REST
  POS <--> Store[AsyncStorage]
  G --> DB[(PostgreSQL)]
  REST --> DB
  REST --> Stripe[Stripe Checkout]
  Stripe -->|Signed webhook| REST
```

The public GraphQL catalog uses the existing product service. Both checkout paths lock rows through ProductRepository. REST authentication and the Stripe order, reservation and webhook flow remain in place. POS writes use a separate receipt ledger so simulated sales cannot mark Stripe orders paid.

```mermaid
sequenceDiagram
  participant C as Cashier
  participant R as Register
  participant S as Spring
  participant D as PostgreSQL
  C->>R: Approve simulated terminal
  R->>R: Save cart snapshot and sale UUID
  R->>S: sell on sync
  S->>D: Lock cashier and check UUID
  alt Existing matching request
    D-->>S: Original receipt
  else New sale
    S->>D: Lock products in ID order and verify price and stock
    S->>D: Commit counts and receipt together or roll back
  end
  S-->>R: Receipt or rejection
  R->>R: Refresh catalog and remove confirmed entries
```

## Run locally

Use Docker Compose and Node 22. For a standalone backend use Java 21, Maven and PostgreSQL as described in [DEVELOPMENT.md](DEVELOPMENT.md).

1. Copy `.env.example` to `.env`. Set a random JWT_SECRET of at least 32 bytes. Set Stripe test keys for the storefront payment flow. Leave the Stripe variables empty for POS-only demos.
2. Run `docker compose up --build`. Open [the storefront](http://localhost:5173/login) and register a demo account. Choose a password and use the same email in the SQL below.
3. In a second terminal give just that account cashier access and add demo products. Confirm the update affected one account. New registrations have no cashier privileges.

```sh
docker compose exec -T postgres psql -U payflow -d payflow <<'SQL'
UPDATE users SET cashier=true WHERE email='cashier@example.test';
INSERT INTO products(name,price_cents,stock,barcode) VALUES
 ('House blend',1450,12,'871201'), ('Oat latte',525,18,'871202')
ON CONFLICT (barcode) DO NOTHING;
SQL
```

4. Start the [browser register](http://localhost:8081) from the repository root.

```sh
cd mobile
npm ci
npm run web
```

For native development run `EXPO_PUBLIC_API_URL=https://your-development-api.example npm start` in mobile and open with an Expo SDK 54 compatible client. Use a reachable development host on physical devices. Localhost on a phone points to the phone. Allow camera permission for scanning. Browser camera access requires localhost or HTTPS. The backend defaults to port 8080. APP_URL controls the storefront origin and Stripe redirects. POS_URL controls the register web origin.

### Try a sale

- Enter barcode `871201` and press Return, then tap Oat latte. Existing products without assigned barcodes use `PF-<id>`. For physical labels assign the unique barcode in PostgreSQL.
- Choose 10% and Checkout. The $19.75 subtotal rounds to $17.78. Decline retains the cart. Approve queues a sale. USD totals use integer cents and round half up after the order discount.
- Under **System**, choose **Work offline** to suspend requests. Reconnect to replay the queue. With network interruptions, online mode retries pending transactions every 30 seconds while mounted. An online sign-in is required after restart. The cart and queue restore per email. Use one register tab per cashier and a trusted device. AsyncStorage is unencrypted and holds cached receipts, never passwords or tokens.
- Open **Receipts** for the cashier’s latest 50 sales. Select the receipt text, share on native, or preview the simulated printer. A confirmed full refund restores inventory once. Inventory counts and refunds require connectivity.

<img src="docs/receipt.png" width="320" alt="Phone-width digital receipt and simulated print preview">

### Interfaces and limits

[GraphQL schema](backend/src/main/resources/graphql/retail.graphqls) at `POST /graphql` exposes products publicly. Supply the login bearer token for receipts, sell, setStock and refund. A database cashier check protects each register operation. The original REST endpoints include `/api/auth/register`, `/api/auth/login`, `/api/products`, `/api/checkout/session` and `/api/webhooks/stripe`. For local Stripe testing forward signed events to the webhook and set STRIPE_WEBHOOK_SECRET before starting the backend.

This is a demo. The existing REST product creation endpoint accepts authenticated users. Restrict catalog administration before production use. The existing webhook consumes active reservations by user, so isolate concurrent storefront checkouts per account. No tax engine, partial refunds, hardware drivers or background service is included.

## Troubleshooting

| Symptom | Action |
| --- | --- |
| Cashier access required | Check the exact registered email and cashier flag. Sign in again if the JWT expired. |
| Cannot connect | Verify API host, port, and the browser origin. Restart Expo after changing EXPO_PUBLIC_API_URL. |
| Sale stays pending | Check System for transaction keys and last refresh. Retry Sync with the same queue. Never re-enter an uncertain sale. |
| Stock or price rejection | Sync to refresh counts. Under System cancel the explicitly rejected sale, correct stock if needed, and re-enter it. Timeouts cannot unlock cancellation. |
| Count changed elsewhere | Sync and recount. The mutation checks the expected count under a row lock. |
| Scanner unavailable | Allow camera access or enter the exact barcode and press Return. |
| Rate limited | Wait for the Retry-After interval. Check server logs for event, cashier and reference fields and client logs for register.sync or register.error. |

## Local verification

The following results were observed locally with Node 24, JDK 24 targeting Java 21, and PostgreSQL 15. CI targets Node 22, Java 21 and PostgreSQL 16.

| Check | Observed result |
| --- | --- |
| Maven clean verify | 7 passed including the original 6, plus cashier authorization, price validation, replay and refund assertions |
| Flyway | V1 through V3 applied on fresh PostgreSQL |
| Storefront TypeScript and Vite | Passed |
| Expo TypeScript and export | Passed for web, iOS and Android bundles |
| Jest and React Native Testing Library | 4 passed covering manual scan, stock, discounts, decline, recovery, retry, receipt preview, confirmation and timeouts |
| Playwright in Chrome | 2 passed against Spring and PostgreSQL, including offline checkout, stock conflict recovery, refunds, counts and storefront cart persistence |

Screenshots come from the Expo web Playwright run. Exports validate bundling only. No signed mobile builds, device camera, native sharing, real printer, terminal or live Stripe payment was verified.

### Reproduce

```sh
mvn -B -f backend/pom.xml clean verify
npm ci --prefix frontend
npm ci --prefix mobile
npm --prefix mobile run typecheck
npm --prefix mobile test
(cd mobile && npx playwright install chromium)
```

The browser test creates users and **changes inventory**. Use only a disposable database. Install psql and Python 3, free ports 5173, 18080 and 18081, then run the following from the repository root.

```sh
docker run --rm -d --name payflow-browser-db -p 127.0.0.1:55482:5432 \
  -e POSTGRES_USER=payflow -e POSTGRES_PASSWORD=payflow -e POSTGRES_DB=payflow postgres:16
# Wait until pg_isready reports accepting connections
docker exec payflow-browser-db pg_isready -U payflow
PGPASSWORD=payflow scripts/check-browser.sh
docker stop payflow-browser-db
```

Set SCREENSHOTS=1 to refresh the screenshots. The [GitHub Actions workflow](.github/workflows/ci.yml) runs the checks on pushes and pull requests and uploads integration builds for successful main pushes. Those artifacts use local test URLs.
