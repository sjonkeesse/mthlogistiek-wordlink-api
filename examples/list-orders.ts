/**
 * Read-only smoke test: logs in and lists recent orders. Creates nothing.
 *
 * Run with:
 *   MTH_USERNAME=... MTH_PASSWORD=... npx tsx examples/list-orders.ts
 */
import { MthClient } from "../src/index.js";

const client = new MthClient({
  username: process.env.MTH_USERNAME!,
  password: process.env.MTH_PASSWORD!,
});

const settings = await client.getSettings();
console.log(`Logged in. MendriX version: ${settings.MendriXVersion}`);

const own = await client.getOwnAddress();
console.log(`Sender address: ${own.Name}, ${own.Street} ${own.Number}, ${own.Place}`);

const orders = await client.getOrders({ lastRow: 10 });
for (const order of orders) {
  const delivery = order.tasks.find((t) => t.taskType === 2);
  console.log(
    `#${order.orderId}  ${order.isConcept ? "CONCEPT " : "confirmed"}  ` +
      `${delivery?.name ?? "?"} (${delivery?.place ?? "?"})  ref=${delivery?.referenceYour ?? "-"}  ` +
      `delivered=${delivery?.completedEnd ?? "no"}`,
  );
}

const confirmed = orders.find((o) => !o.isConcept);
if (confirmed) {
  const traces = await client.getOrderTraces([confirmed.orderId]);
  const events = traces[0]?.Traces.Items ?? [];
  console.log(`\nTraces for #${confirmed.orderId}:`);
  for (const e of events) console.log(`  ${e.Moment}  ${e.Description} (${e.Percentage}%)`);
}
