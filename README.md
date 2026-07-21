# MTH Logisitiek worldlink

TypeScript client for the MTH Logistiek klanten-portaal
(<https://klanten-portaal.mthlogistiek.nl>, a MendriX WorldLink backend).
It automates the full portal workflow: create a shipment, confirm the concept,
poll until the label is generated, and download the PDFs — so a webshop can
create shipments without copy/paste.

Framework-agnostic, zero runtime dependencies, Node ≥ 18.17 (uses built-in
`fetch`). Works in Next.js server code (API routes, server actions, route
handlers) — **server-side only**; never expose the credentials to the browser.

## Install / build

```bash
npm install       # dev dependencies
npm run build     # emits dist/ (ESM + CJS + .d.ts)
npm test          # unit tests (offline, use captured portal responses)
```

Use it from your webshop as a git dependency (the `prepare` script builds
`dist/` automatically on install), or publish it to a registry:

```jsonc
// webshop package.json
"dependencies": {
  "mthlogistiek-worldlink-api": "git+https://github.com/<your-username>/mthlogistiek-wordlink-api.git"
}
```

## Quick start

```ts
import { MthClient } from "mthlogistiek-worldlink-api";

const mth = new MthClient({
  username: process.env.MTH_USERNAME!,
  password: process.env.MTH_PASSWORD!,
});

const shipment = await mth.createShipment({
  receiver: {
    name: "Bob Jansen",
    postalCode: "1234AZ",
    number: "123",          // street + place auto-resolved via the portal
    email: "jan@example.com",
    phone: "0612345678",
  },
  colli: [{ weightKg: 3, lengthCm: 150, widthCm: 10, heightCm: 10 }],
  reference: "webshop-order-1234",
});
// -> { orderId, confirmed: true, article, pickup, delivery }

const labelPdf = await mth.waitForLabel(shipment.orderId); // Buffer
```

`createShipment` performs the whole portal flow in one call:

1. logs in (lazily; sessions expire fast, the client re-logins + retries automatically),
2. loads your own (sender) address,
3. resolves the receiver street/city from postcode + house number,
4. **auto-selects the shipment size category** (e.g. "Colli <10 kg Gordel
   250cm, Lengte 150cm") from the actual weight/dimensions — pass `articleId`
   to override (needed for Brievenbuspost/Export),
5. fetches valid pickup/delivery time windows for the product,
6. submits the order (`StoreOrder`) and
7. confirms the concept (`OrdersConceptToNormal`) — pass `confirm: false` to
   keep it as a concept (concepts can still be deleted with `deleteOrder`).

## Labels

Labels take seconds to minutes to generate after confirming. The portal
returns a placeholder PDF ("STICKER NOG NIET BESCHIKBAAR") until then; this
client detects that:

```ts
const { pdf, ready } = await mth.getLabel(orderId);      // single check
const pdf = await mth.waitForLabel(orderId, {            // poll until ready
  timeoutMs: 300_000,
  intervalMs: 5_000,
});
const note = await mth.getConsignmentNote(orderId);      // vrachtbrief PDF
```

## Orders

```ts
const orders = await mth.getOrders();            // parsed summaries (see OrderSummary)
const details = await mth.getOrderDetails(id);   // full order incl. Tracecode + Barcode per collo
const traces = await mth.getOrderTraces([id]);   // track & trace events (Aangemeld ... Afgeleverd)
await mth.confirmOrders([id]);                   // concept -> normal
await mth.deleteOrder(id);                       // concepts only
```

Reference data: `getProducts()`, `getPackingList(productId)`,
`getProductDetails(productId)`, `getOwnAddress()`,
`lookupAddress(postalCode, number)`, `getSettings()`.

Escape hatch for anything not wrapped yet:

```ts
await mth.call({ type: "GetCountryList" }, "CountryList");
```

## Defaults

| Option (constructor)  | Default                                          |
| --------------------- | ------------------------------------------------ |
| `baseUrl`             | `https://klanten-portaal.mthlogistiek.nl`        |
| `defaultProductId`    | `43` — "01 Pakket zendingen overnight 24 uur"    |
| `timeZone`            | `Europe/Amsterdam`                               |
| `senderCountryCode`   | `NL`                                             |

Per shipment: packing defaults to `Pakket/Collo` (109), insurance `0.00`,
`confirm: true`.

## Next.js integration sketch

```ts
// lib/mth.ts — one shared instance so the session cookie is reused
import { MthClient } from "mthlogistiek-worldlink-api";
export const mth = new MthClient({
  username: process.env.MTH_USERNAME!,
  password: process.env.MTH_PASSWORD!,
});

// app/api/shipments/route.ts
import { mth } from "@/lib/mth";
export async function POST(req: Request) {
  const { receiver, colli, reference } = await req.json();
  const result = await mth.createShipment({ receiver, colli, reference });
  return Response.json(result);
}
```

Tip: don't block the checkout response on `waitForLabel` (it can take
minutes) — create the shipment, store the `orderId`, and fetch/print the label
from a separate request or background job.

## Notes & caveats

- This talks to the same private endpoints as the portal UI; MendriX updates
  (current: 2025.3.61) may change payloads. The wire types, documented from
  captured portal traffic, live in [src/types.ts](src/types.ts).
- Cutoff time for product 43 is 19:00 (`getProductDetails(43).CutoffTime`);
  orders after cutoff get the next day's pickup window automatically via
  `GetTimeWindows`.
- Status codes observed: `OrderType` 100 = concept, 400 = confirmed;
  status column 0 = concept, 4 = active, 6 = completed.
- `examples/create-shipment.ts` creates a **real, confirmed order** — only run
  it when you mean it.

## License

[MIT](LICENCE)