import { partsInZone, zonedIso, zonedToUtcIso } from "./time.js";
import type {
  AddressOwnDetails,
  ColloInput,
  CreateShipmentInput,
  OrderSummary,
  OrdersView,
  ReceiverInput,
  TimeWindows,
} from "./types.js";

/**
 * Pure construction of the StoreOrder payload, mirroring what the portal's
 * order form submits. Negative TaskIds/GoodIds mark new records; the pickup
 * task is always the sender's own address, the delivery task the receiver.
 */

const round6 = (n: number) => Math.round(n * 1e6) / 1e6;

function buildGood(collo: ColloInput, index: number, packing: { id: number; name: string }) {
  return {
    GoodId: -(index + 1),
    Depth: collo.lengthCm,
    Width: collo.widthCm,
    Height: collo.heightCm,
    Packing: packing.name,
    PackingId: String(packing.id),
    Parts: collo.quantity ?? 1,
    Weight: collo.weightKg,
    Volume: round6((collo.lengthCm * collo.widthCm * collo.heightCm) / 1e6),
    Surface: round6((collo.lengthCm * collo.widthCm) / 1e4),
    CharacteristicsIds: [] as number[],
    TemperatureCharacteristicId: 0,
    PieceWeight: 0,
    VolumeManual: false,
    SurfaceManual: false,
  };
}

export interface BuildOrderContext {
  input: CreateShipmentInput;
  /** Receiver with street/place resolved. */
  receiver: Required<Pick<ReceiverInput, "street" | "place">> & ReceiverInput;
  ownAddress: AddressOwnDetails["Address"];
  timeWindows: TimeWindows;
  productId: number;
  articleId: number | null;
  packing: { id: number; name: string };
  now: Date;
  timeZone: string;
  senderCountryCode: string;
}

export function buildStoreOrderPayload(ctx: BuildOrderContext) {
  const { input, receiver, ownAddress, timeWindows: tw, timeZone } = ctx;
  const requestedMin = zonedToUtcIso(tw.LoadMinDate, tw.LoadMinTime, timeZone);

  const pickupTask = {
    TaskId: -1,
    Name: ownAddress.Name,
    Premise: ownAddress.Premise,
    Street: ownAddress.Street,
    Number: ownAddress.Number,
    PostalCode: ownAddress.PostalCode,
    Place: ownAddress.Place,
    Country: ownAddress.CountryName,
    CashOnDelivery: 0,
    Email: ownAddress.Email,
    Phone: ownAddress.Phone,
    ContactName: ownAddress.Contact,
    RequestedBegin: zonedIso(tw.LoadDate, tw.LoadTimeBegin, timeZone),
    RequestedEnd: zonedIso(tw.LoadDate, tw.LoadTimeEnd, timeZone),
    NoValidTimeWindow: false,
    TaskType: 1,
    addressViewMode: 1,
    RequestedMinDateTime: requestedMin,
    CountryCode: ownAddress.CountryCode || ctx.senderCountryCode,
  };

  const deliveryTask = {
    TaskId: -2,
    Name: receiver.name,
    Street: receiver.street,
    Number: receiver.number,
    PostalCode: receiver.postalCode,
    Place: receiver.place,
    Country: receiver.country ?? "Nederland",
    CashOnDelivery: 0,
    Email: receiver.email ?? "",
    Phone: receiver.phone ?? "",
    ContactName: receiver.contactName ?? "",
    ...(receiver.instructions ? { Instructions: receiver.instructions } : {}),
    ...(input.reference ? { ReferenceYour: input.reference } : {}),
    RequestedBegin: zonedIso(tw.UnloadDate, tw.UnloadTimeBegin, timeZone),
    RequestedEnd: zonedIso(tw.UnloadDate, tw.UnloadTimeEnd, timeZone),
    NoValidTimeWindow: false,
    TaskType: 2,
    addressViewMode: 1,
    RequestedMinDateTime: requestedMin,
    CountryCode: receiver.countryCode ?? "NL",
  };

  const goods = input.colli.map((c, i) => buildGood(c, i, ctx.packing));

  return {
    Order: {
      Moment: partsInZone(ctx.now, timeZone).iso,
      ContactName: ownAddress.Contact,
      ProductId: ctx.productId,
      InsuranceValue: (input.insuranceValue ?? 0).toFixed(2),
      Articles: {
        Items: ctx.articleId === null ? [] : [{ ArticleIdForeign: String(ctx.articleId) }],
      },
      Goods: { Items: goods },
      Tasks: { Items: [pickupTask, deliveryTask] },
      GoodsToTasks: {
        Items: goods.flatMap((g) => [
          { TaskId: -1, GoodId: g.GoodId },
          { TaskId: -2, GoodId: g.GoodId },
        ]),
      },
      selectedCharacteristicsIds: [] as number[],
    },
    type: "StoreOrder",
    Origin: 1,
  };
}

/**
 * GetOrdersView returns positional rows: each item has a Values array whose
 * slots are described by the top-level Fields array; "Task.*" slots hold one
 * value per task, aligned with TaskIds. Map that into named objects.
 */
export function mapOrdersView(view: OrdersView): OrderSummary[] {
  const idx = (name: string) => view.Fields.indexOf(name);
  const statusI = idx("Status");
  const momentI = idx("OrderMoment");
  const taskFields = {
    taskType: idx("Task.TaskType"),
    name: idx("Task.Name"),
    place: idx("Task.Place"),
    referenceYour: idx("Task.ReferenceYour"),
    requestedBegin: idx("Task.RequestedBegin"),
    completedEnd: idx("Task.CompletedEnd"),
  };

  const taskValue = <T>(values: unknown[], fieldIdx: number, taskIdx: number): T | null => {
    if (fieldIdx === -1) return null;
    const column = values[fieldIdx];
    return Array.isArray(column) ? ((column[taskIdx] ?? null) as T | null) : null;
  };

  return view.OrdersList.Items.map((item) => ({
    orderId: item.OrderId,
    orderType: item.OrderType,
    isConcept: item.OrderType === 100,
    status: statusI === -1 ? -1 : Number(item.Values[statusI] ?? -1),
    orderMoment: momentI === -1 ? null : ((item.Values[momentI] ?? null) as string | null),
    invoiceId: item.InvoiceId,
    tasks: item.TaskIds.map((taskId, i) => ({
      taskId,
      taskType: taskValue<number>(item.Values, taskFields.taskType, i) ?? 0,
      name: taskValue<string>(item.Values, taskFields.name, i),
      place: taskValue<string>(item.Values, taskFields.place, i),
      referenceYour: taskValue<string>(item.Values, taskFields.referenceYour, i),
      requestedBegin: taskValue<string>(item.Values, taskFields.requestedBegin, i),
      completedEnd: taskValue<string>(item.Values, taskFields.completedEnd, i),
    })),
  }));
}
