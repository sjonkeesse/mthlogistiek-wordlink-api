/**
 * Wire types for the MendriX WorldLink API used by the MTH Logistiek
 * klanten-portaal, plus the friendly types this package exposes on top.
 *
 * Every WorldLink call is a POST to /WorldLink/ with a JSON body containing a
 * `type` discriminator; the response JSON carries its own `type` field.
 */

// ---------------------------------------------------------------------------
// Wire types (as sent/received by the portal)
// ---------------------------------------------------------------------------

export interface LoginResult {
  type: "LoginResult";
  Authenticated: boolean;
  AuthError: unknown;
  ChangePasswordRequired: boolean;
  Data: string;
}

export interface Settings {
  type: "Settings";
  MendriXVersion: string;
  DefaultCountry: string;
  DefaultProductId: number;
  BringTimeBegin: string;
  BringTimeEnd: string;
  LanguageCode: string;
  AmountSearchResults: number;
  [key: string]: unknown;
}

export interface Product {
  Id: number;
  Description: string;
  NeedsDrivingTime: boolean;
  AllowedCharacteristics: string;
}

export interface ProductListResponse {
  type: "ProductList";
  ProductList: { Items: Product[] };
}

export interface Packing {
  Id: number;
  Name: string;
}

export interface PackingListResponse {
  type: "PackingList";
  PackingList: { Items: Packing[] };
}

export interface ProductArticle {
  Id: number;
  Description: string;
}

export interface ProductDetailsResponse {
  type: "ProductDetails";
  Id: number;
  CutoffTime: string;
  OrderRequirements: {
    MinWeight: number | null;
    MaxWeight: number | null;
    MinWeightSingleGood: number | null;
    MaxWeightSingleGood: number | null;
  };
  OptionGroupList: {
    Items: Array<{ Code: string; Articles: { Items: ProductArticle[] } }>;
  };
}

export interface WireAddress {
  Name: string;
  Premise?: string;
  Street: string;
  Number: string;
  PostalCode: string;
  Place: string;
  CountryCode?: string;
}

export interface AddressOwnDetails {
  type: "AddressOwnDetails";
  Address: {
    Id: number;
    Name: string;
    Contact: string;
    Premise: string;
    Street: string;
    Number: string;
    PostalCode: string;
    Place: string;
    CountryName: string;
    CountryCode: string;
    Phone: string;
    Mobile: string;
    Email: string;
    Instructions: string;
    [key: string]: unknown;
  };
}

export interface AddressFromZipNr {
  type: "AddressFromZipNr";
  Found: boolean;
  Street: string;
  City: string;
}

export interface TimeWindows {
  type: "TimeWindows";
  LoadDate: string;
  LoadTimeBegin: string;
  LoadTimeEnd: string;
  LoadMinDate: string;
  LoadMinTime: string;
  LoadDateReadOnly: boolean;
  LoadTimesReadOnly: boolean;
  UnloadDate: string;
  UnloadTimeBegin: string;
  UnloadTimeEnd: string;
  UnloadMinDate: string;
  UnloadMinTime: string;
  UnloadDateReadOnly: boolean;
  UnloadTimesReadOnly: boolean;
}

export interface OrdersViewItem {
  OrderId: number;
  /** 100 = concept, 400 = confirmed order. */
  OrderType: number;
  TaskIds: number[];
  /** Positional values; the meaning of each slot is given by OrdersView.Fields. */
  Values: unknown[];
  InvoiceId: number | null;
}

export interface OrdersView {
  type: "OrdersView";
  OrdersList: { Items: OrdersViewItem[] };
  Fields: string[];
}

export interface StoreOrderResult {
  type: "StoreOrderResult";
  OrderId: number;
  Success: boolean;
  ErrorDetails: string;
  ErrorRequiredFieldsMissing: string[];
  ErrorType: number;
}

export interface OrdersConceptToNormalResult {
  type: "OrdersConceptToNormalResult";
  Success: boolean;
  ErrorDetails: string;
  FailedOrderIdsCsv: string;
  TimewindowsAdjustedOrderIdsCsv: string;
  ErrorCode: number;
}

export interface DeleteOrderResult {
  type: "DeleteOrderResult";
  Success: boolean;
  ErrorDetails: string;
  ErrorRequiredFieldsMissing: string[];
  ErrorType: number;
}

export interface OrderDetailsTask {
  TaskId: number;
  /** 1 = pickup (laden), 2 = delivery (lossen). */
  TaskType: number;
  Name: string;
  ContactName: string;
  Premise: string;
  Street: string;
  Number: string;
  PostalCode: string;
  Place: string;
  Country: string;
  Phone: string;
  Mobile: string;
  Email: string;
  ReferenceYour: string;
  ReferenceOur: string;
  Instructions: string;
  Tracecode: string;
  RequestedBegin: string;
  RequestedEnd: string;
  CashOnDelivery: number;
  Completion: {
    DateTimeActualBegin: string | null;
    DateTimeActualEnd: string | null;
    SignedName: string;
    Signature: string;
    Notified: string;
    Comments: string;
    Position: { Latitude: number; Longitude: number };
  };
  [key: string]: unknown;
}

export interface OrderDetailsGood {
  GoodId: number;
  Barcode: string;
  Packing: string;
  PackingId: number;
  Parts: number;
  Weight: number;
  /** Length of the longest side, in cm (portal calls this Depth). */
  Depth: number;
  Width: number;
  Height: number;
  Volume: number;
  Surface: number;
  Comments: string;
  [key: string]: unknown;
}

export interface OrderDetails {
  OrderId: number;
  ProductId: number;
  Moment: string;
  ContactName: string;
  Reference: string;
  Notes: string;
  InsuranceValue: number;
  Articles: { Items: Array<{ ArticleId: number; ArticleIdForeign: number }> };
  Goods: { Items: OrderDetailsGood[] };
  Tasks: { Items: OrderDetailsTask[] };
  GoodsToTasks: { Items: Array<{ TaskId: number; GoodId: number }> };
  [key: string]: unknown;
}

export interface OrderDetailsResponse {
  type: "OrderDetails";
  Orders: { Items: OrderDetails[] };
}

export interface OrderTrace {
  TraceTypeId: number;
  Description: string;
  GoodId: number;
  Moment: string;
  Percentage: number;
  Color: string;
  City: string;
  Country: string;
}

export interface OrderTracesResponse {
  type: "OrderTraces";
  OrderTraces: {
    Items: Array<{ OrderId: number; Traces: { Items: OrderTrace[] } }>;
  };
}

export interface CountryListResponse {
  type: "CountryList";
  CountryList: { Items: Array<{ Name: string; Code: string }> };
}

// ---------------------------------------------------------------------------
// Friendly types exposed by this package
// ---------------------------------------------------------------------------

export interface MthClientOptions {
  username: string;
  password: string;
  /** Defaults to https://klanten-portaal.mthlogistiek.nl */
  baseUrl?: string;
  /**
   * Product used when createShipment is called without an explicit productId.
   * Defaults to 43 ("01 Pakket zendingen overnight 24 uur").
   */
  defaultProductId?: number;
  /** Defaults to Europe/Amsterdam. */
  timeZone?: string;
  /** Country code used for the sender address. Defaults to "NL". */
  senderCountryCode?: string;
  /** Custom fetch implementation (for testing). */
  fetch?: typeof fetch;
}

/** One parcel line on a shipment. */
export interface ColloInput {
  weightKg: number;
  /** Longest side, in cm. */
  lengthCm: number;
  widthCm: number;
  heightCm: number;
  /** Number of identical parcels for this line (portal "aantal"). Default 1. */
  quantity?: number;
}

export interface ReceiverInput {
  name: string;
  postalCode: string;
  /** House number (may include suffix, e.g. "31-6"). */
  number: string;
  /** Auto-resolved from postalCode+number when omitted (NL only). */
  street?: string;
  /** Auto-resolved from postalCode+number when omitted (NL only). */
  place?: string;
  /** Defaults to "Nederland". */
  country?: string;
  /** Defaults to "NL". */
  countryCode?: string;
  contactName?: string;
  email?: string;
  phone?: string;
  instructions?: string;
}

export interface CreateShipmentInput {
  receiver: ReceiverInput;
  colli: ColloInput[];
  /** Your own reference; shows up on the label and in the order list. */
  reference?: string;
  /** Overrides the client's defaultProductId. */
  productId?: number;
  /**
   * Shipment size category (article). When omitted, the smallest "Colli"
   * category that fits all colli (by weight, girth and length) is selected
   * automatically.
   */
  articleId?: number;
  /** Packing type. Defaults to { id: 109, name: "Pakket/Collo" }. */
  packing?: { id: number; name: string };
  insuranceValue?: number;
  /**
   * Confirm the concept order right after creating it (portal step
   * "concept bevestigen"). Defaults to true.
   */
  confirm?: boolean;
}

export interface CreateShipmentResult {
  orderId: number;
  confirmed: boolean;
  /** The size category that was used (auto-selected or given). */
  article: { id: number; description: string } | null;
  /** Pickup window as returned by the portal. */
  pickup: { date: string; timeBegin: string; timeEnd: string };
  /** Delivery window as returned by the portal. */
  delivery: { date: string; timeBegin: string; timeEnd: string };
}

/** A task (stop) within an order summary row. */
export interface OrderSummaryTask {
  taskId: number;
  /** 1 = pickup, 2 = delivery. */
  taskType: number;
  name: string | null;
  place: string | null;
  referenceYour: string | null;
  requestedBegin: string | null;
  completedEnd: string | null;
}

export interface OrderSummary {
  orderId: number;
  /** 100 = concept, 400 = confirmed. */
  orderType: number;
  isConcept: boolean;
  /** Raw portal status column (observed: 0 = concept, 4 = active, 6 = completed). */
  status: number;
  orderMoment: string | null;
  invoiceId: number | null;
  tasks: OrderSummaryTask[];
}

export interface GetOrdersOptions {
  /** Date filter, "YYYY-MM-DD". Defaults to today. */
  date?: string;
  /** When true (default), the portal returns the most recent orders. */
  lastOrders?: boolean;
  searchText?: string;
  /** 1-based row range; defaults to 1..50. */
  firstRow?: number;
  lastRow?: number;
}

export interface LabelResult {
  pdf: Buffer;
  /** False when the portal returned the "STICKER NOG NIET BESCHIKBAAR" placeholder. */
  ready: boolean;
}

export interface WaitForLabelOptions {
  /** Overall timeout in ms. Default 300 000 (5 minutes). */
  timeoutMs?: number;
  /** Poll interval in ms. Default 5 000. */
  intervalMs?: number;
}
