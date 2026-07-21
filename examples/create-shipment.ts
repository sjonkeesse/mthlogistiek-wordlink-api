/**
 * End-to-end example: create a shipment, wait for the label, save the PDFs.
 *
 * Run with:
 *   MTH_USERNAME=... MTH_PASSWORD=... npx tsx examples/create-shipment.ts
 *
 * NOTE: this creates (and confirms!) a real order on your account.
 */
import { writeFileSync } from "node:fs";
import { MthClient } from "../src/index.js";

const client = new MthClient({
  username: process.env.MTH_USERNAME!,
  password: process.env.MTH_PASSWORD!,
});

// List recent orders first — a harmless read-only call to verify login works.
const orders = await client.getOrders({ lastRow: 5 });
console.log(
  "Recent orders:",
  orders.map((o) => `${o.orderId} (${o.isConcept ? "concept" : "confirmed"})`).join(", "),
);

const result = await client.createShipment({
  receiver: {
    name: "Company Name 123",
    postalCode: "1234AB",
    number: "123",
    // street/place are resolved automatically from postalCode + number
    email: "receiver@example.com",
    phone: "0612345678",
    contactName: "Contact Name 456",
  },
  colli: [{ weightKg: 3, lengthCm: 150, widthCm: 10, heightCm: 10 }],
  reference: "webshop-order-1234",
  // confirm: false, // uncomment to leave it as a deletable concept
});

console.log(`Created order ${result.orderId}`, result);

const label = await client.waitForLabel(result.orderId, { timeoutMs: 300_000 });
writeFileSync(`label-${result.orderId}.pdf`, label);
console.log(`Label saved to label-${result.orderId}.pdf`);

const note = await client.getConsignmentNote(result.orderId);
writeFileSync(`vrachtbrief-${result.orderId}.pdf`, note);
console.log(`Consignment note saved to vrachtbrief-${result.orderId}.pdf`);
