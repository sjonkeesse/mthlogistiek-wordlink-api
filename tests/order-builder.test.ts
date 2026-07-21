import { describe, expect, it } from "vitest";
import { buildStoreOrderPayload, mapOrdersView } from "../src/order-builder.js";
import type { AddressOwnDetails, OrdersView, TimeWindows } from "../src/types.js";

const OWN_ADDRESS: AddressOwnDetails["Address"] = {
  Id: 0,
  Name: "123raamdoek.nl",
  Contact: "Robin Jansen",
  Premise: "Harderwijk",
  Street: "Nobelstraat",
  Number: "31-6",
  PostalCode: "3846 CE",
  Place: "Harderwijk",
  CountryName: "Nederland",
  CountryCode: "",
  Phone: "0681803022",
  Mobile: "",
  Email: "robin@example.com",
  Instructions: "",
};

const TIME_WINDOWS: TimeWindows = {
  type: "TimeWindows",
  LoadDate: "2026-07-21",
  LoadTimeBegin: "08:00",
  LoadTimeEnd: "18:00",
  LoadMinDate: "2026-07-21",
  LoadMinTime: "08:00",
  LoadDateReadOnly: false,
  LoadTimesReadOnly: true,
  UnloadDate: "2026-07-22",
  UnloadTimeBegin: "08:00",
  UnloadTimeEnd: "17:00",
  UnloadMinDate: "2026-07-21",
  UnloadMinTime: "08:00",
  UnloadDateReadOnly: false,
  UnloadTimesReadOnly: true,
};

describe("buildStoreOrderPayload", () => {
  const payload = buildStoreOrderPayload({
    input: {
      receiver: { name: "Company Name 123", postalCode: "3843EZ", number: "101" },
      colli: [{ weightKg: 3, lengthCm: 150, widthCm: 10, heightCm: 10 }],
      reference: "test-ref-123",
    },
    receiver: {
      name: "Company Name 123",
      postalCode: "3843EZ",
      number: "101",
      street: "Piet Heinlaan",
      place: "Harderwijk",
      email: "receiver@example.com",
      phone: "0612345678",
      contactName: "Contact Name 456",
    },
    ownAddress: OWN_ADDRESS,
    timeWindows: TIME_WINDOWS,
    productId: 43,
    articleId: 164,
    packing: { id: 109, name: "Pakket/Collo" },
    now: new Date("2026-07-21T16:22:14Z"),
    timeZone: "Europe/Amsterdam",
    senderCountryCode: "NL",
  });

  it("mirrors the portal's StoreOrder shape", () => {
    expect(payload.type).toBe("StoreOrder");
    expect(payload.Origin).toBe(1);
    expect(payload.Order.ProductId).toBe(43);
    expect(payload.Order.InsuranceValue).toBe("0.00");
    expect(payload.Order.Articles.Items).toEqual([{ ArticleIdForeign: "164" }]);
    expect(payload.Order.Moment).toBe("2026-07-21T18:22:14+02:00");
  });

  it("computes volume and surface like the portal", () => {
    const good = payload.Order.Goods.Items[0]!;
    expect(good.Volume).toBe(0.015); // 150*10*10 cm³ in m³
    expect(good.Surface).toBe(0.15); // 150*10 cm² in m²
    expect(good.Depth).toBe(150);
    expect(good.PackingId).toBe("109");
    expect(good.Parts).toBe(1);
  });

  it("builds pickup and delivery tasks with local-time windows", () => {
    const [pickup, delivery] = payload.Order.Tasks.Items;
    expect(pickup!.TaskType).toBe(1);
    expect(pickup!.RequestedBegin).toBe("2026-07-21T08:00:00+02:00");
    expect(pickup!.RequestedEnd).toBe("2026-07-21T18:00:00+02:00");
    expect(pickup!.RequestedMinDateTime).toBe("2026-07-21T06:00:00.000Z");
    expect(pickup!.CountryCode).toBe("NL");

    expect(delivery!.TaskType).toBe(2);
    expect(delivery!.Name).toBe("Company Name 123");
    expect(delivery!.Street).toBe("Piet Heinlaan");
    expect((delivery as Record<string, unknown>).ReferenceYour).toBe("test-ref-123");
    expect(delivery!.RequestedBegin).toBe("2026-07-22T08:00:00+02:00");
    expect(delivery!.RequestedEnd).toBe("2026-07-22T17:00:00+02:00");
  });

  it("links every good to both tasks", () => {
    expect(payload.Order.GoodsToTasks.Items).toEqual([
      { TaskId: -1, GoodId: -1 },
      { TaskId: -2, GoodId: -1 },
    ]);
  });

  it("creates one good per collo line for multi-collo shipments", () => {
    const multi = buildStoreOrderPayload({
      input: {
        receiver: { name: "X", postalCode: "1234AB", number: "1" },
        colli: [
          { weightKg: 1, lengthCm: 73, widthCm: 11, heightCm: 11 },
          { weightKg: 1, lengthCm: 73, widthCm: 11, heightCm: 11 },
        ],
      },
      receiver: { name: "X", postalCode: "1234AB", number: "1", street: "S", place: "P" },
      ownAddress: OWN_ADDRESS,
      timeWindows: TIME_WINDOWS,
      productId: 43,
      articleId: 166,
      packing: { id: 109, name: "Pakket/Collo" },
      now: new Date("2026-07-21T16:22:14Z"),
      timeZone: "Europe/Amsterdam",
      senderCountryCode: "NL",
    });
    expect(multi.Order.Goods.Items.map((g) => g.GoodId)).toEqual([-1, -2]);
    expect(multi.Order.Goods.Items[0]!.Volume).toBe(0.008833);
    expect(multi.Order.GoodsToTasks.Items).toHaveLength(4);
  });
});

describe("mapOrdersView", () => {
  // Trimmed version of a captured GetOrdersView response.
  const view: OrdersView = {
    type: "OrdersView",
    Fields: [
      "Status",
      "OrderId",
      "OrderMoment",
      "Task.TaskType",
      "Task.Name",
      "Task.Place",
      "Task.ReferenceYour",
      "Task.RequestedBegin",
      "Task.CompletedEnd",
    ],
    OrdersList: {
      Items: [
        {
          TaskIds: [1155010, 1155011],
          OrderId: 590689,
          OrderType: 400,
          InvoiceId: null,
          Values: [
            4,
            590689,
            "2026-07-21T16:44:52+02:00",
            [1, 2],
            ["123raamdoek.nl", "Mannes Kruithof"],
            ["Harderwijk", "Nijverdal"],
            [null, "00333"],
            ["2026-07-21T08:00:00+02:00", "2026-07-22T08:00:00+02:00"],
            [null, null],
          ],
        },
        {
          TaskIds: [1155025, 1155026],
          OrderId: 590696,
          OrderType: 100,
          InvoiceId: null,
          Values: [
            0,
            590696,
            "2026-07-21T18:22:14+02:00",
            [1, 2],
            ["123raamdoek.nl", "Company Name 123"],
            ["Harderwijk", "Harderwijk"],
            [null, "test-ref-123"],
            ["2026-07-21T08:00:00+02:00", "2026-07-22T08:00:00+02:00"],
            [null, null],
          ],
        },
      ],
    },
  };

  it("maps positional values to named fields", () => {
    const [confirmed, concept] = mapOrdersView(view);
    expect(confirmed).toMatchObject({
      orderId: 590689,
      orderType: 400,
      isConcept: false,
      status: 4,
      orderMoment: "2026-07-21T16:44:52+02:00",
    });
    expect(confirmed!.tasks[1]).toEqual({
      taskId: 1155011,
      taskType: 2,
      name: "Mannes Kruithof",
      place: "Nijverdal",
      referenceYour: "00333",
      requestedBegin: "2026-07-22T08:00:00+02:00",
      completedEnd: null,
    });
    expect(concept).toMatchObject({ orderId: 590696, isConcept: true, status: 0 });
  });
});
