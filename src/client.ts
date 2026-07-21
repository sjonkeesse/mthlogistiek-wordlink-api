import { articlesFromProductDetails, selectArticle } from "./articles.js";
import {
  MthApiError,
  MthAuthError,
  MthError,
  MthLabelTimeoutError,
  MthOrderError,
} from "./errors.js";
import { isLabelUnavailable, isPdf } from "./labels.js";
import { buildStoreOrderPayload, mapOrdersView } from "./order-builder.js";
import { DEFAULT_TIME_ZONE, partsInZone } from "./time.js";
import type {
  AddressFromZipNr,
  AddressOwnDetails,
  CreateShipmentInput,
  CreateShipmentResult,
  DeleteOrderResult,
  GetOrdersOptions,
  LabelResult,
  LoginResult,
  MthClientOptions,
  OrderDetails,
  OrderDetailsResponse,
  OrderSummary,
  OrderTracesResponse,
  OrdersConceptToNormalResult,
  OrdersView,
  PackingListResponse,
  ProductDetailsResponse,
  ProductListResponse,
  Settings,
  StoreOrderResult,
  TimeWindows,
  WaitForLabelOptions,
} from "./types.js";

const DEFAULT_BASE_URL = "https://klanten-portaal.mthlogistiek.nl";
const DEFAULT_PRODUCT_ID = 43; // "01 Pakket zendingen overnight 24 uur"
const DEFAULT_PACKING = { id: 109, name: "Pakket/Collo" };

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/**
 * Client for the MTH Logistiek klanten-portaal (MendriX WorldLink backend).
 *
 * Sessions are cookie-based and short-lived; the client logs in lazily and
 * transparently re-authenticates + retries once when a call comes back in a
 * shape that indicates the session has expired.
 */
export class MthClient {
  private readonly baseUrl: string;
  private readonly timeZone: string;
  private readonly defaultProductId: number;
  private readonly senderCountryCode: string;
  private readonly fetchImpl: typeof fetch;
  private readonly username: string;
  private readonly password: string;

  private cookies = new Map<string, string>();
  private loggedIn = false;
  private loginPromise: Promise<void> | null = null;
  private ownAddressCache: AddressOwnDetails["Address"] | null = null;

  constructor(options: MthClientOptions) {
    if (!options.username || !options.password) {
      throw new MthError("MthClient requires a username and password");
    }
    this.username = options.username;
    this.password = options.password;
    this.baseUrl = (options.baseUrl ?? DEFAULT_BASE_URL).replace(/\/$/, "");
    this.timeZone = options.timeZone ?? DEFAULT_TIME_ZONE;
    this.defaultProductId = options.defaultProductId ?? DEFAULT_PRODUCT_ID;
    this.senderCountryCode = options.senderCountryCode ?? "NL";
    this.fetchImpl = options.fetch ?? fetch;
  }

  // -------------------------------------------------------------------------
  // Transport & session
  // -------------------------------------------------------------------------

  private cookieHeader(): string {
    return [...this.cookies.entries()].map(([k, v]) => `${k}=${v}`).join("; ");
  }

  private storeCookies(res: Response): void {
    const setCookies: string[] =
      typeof res.headers.getSetCookie === "function" ? res.headers.getSetCookie() : [];
    for (const cookie of setCookies) {
      const [pair] = cookie.split(";");
      const eq = pair?.indexOf("=") ?? -1;
      if (pair && eq > 0) {
        this.cookies.set(pair.slice(0, eq).trim(), pair.slice(eq + 1).trim());
      }
    }
  }

  private async httpGet(path: string): Promise<Response> {
    const res = await this.fetchImpl(this.baseUrl + path, {
      headers: { Cookie: this.cookieHeader(), Referer: this.baseUrl + "/" },
      redirect: "follow",
    });
    this.storeCookies(res);
    return res;
  }

  private async rawCall(payload: Record<string, unknown>): Promise<{
    status: number;
    json: Record<string, unknown> | null;
  }> {
    const res = await this.fetchImpl(this.baseUrl + "/WorldLink/", {
      method: "POST",
      headers: {
        "Content-Type": "application/json;charset=UTF-8",
        Cookie: this.cookieHeader(),
        Origin: this.baseUrl,
        Referer: this.baseUrl + "/",
      },
      body: JSON.stringify(payload),
    });
    this.storeCookies(res);
    let json: Record<string, unknown> | null = null;
    try {
      json = (await res.json()) as Record<string, unknown>;
    } catch {
      // Non-JSON body (e.g. an HTML login page) — treated as a failed call.
    }
    return { status: res.status, json };
  }

  /** Force a fresh login, deduplicating concurrent attempts. */
  async login(): Promise<void> {
    if (!this.loginPromise) {
      this.loginPromise = this.doLogin().finally(() => {
        this.loginPromise = null;
      });
    }
    return this.loginPromise;
  }

  private async doLogin(): Promise<void> {
    this.loggedIn = false;
    this.cookies.clear();
    await this.httpGet("/"); // obtain a fresh sessionid cookie
    await this.rawCall({ type: "GetLoginMethod" });
    const { json } = await this.rawCall({
      Username: this.username,
      Password: this.password,
      type: "LoginSimple",
    });
    const result = json as LoginResult | null;
    if (!result || result.type !== "LoginResult" || !result.Authenticated) {
      throw new MthAuthError(
        `Login to ${this.baseUrl} failed for user "${this.username}"`,
        result?.AuthError ?? null,
      );
    }
    this.loggedIn = true;
  }

  private async ensureLoggedIn(): Promise<void> {
    if (!this.loggedIn) await this.login();
  }

  /**
   * Perform a WorldLink call, re-authenticating and retrying once if the
   * response doesn't have the expected `type` (the portal's way of telling us
   * the session died — it happens frequently with this backend).
   */
  async call<T extends { type: string }>(
    payload: Record<string, unknown>,
    expectType: T["type"],
  ): Promise<T> {
    await this.ensureLoggedIn();
    let res = await this.rawCall(payload);
    if (res.json?.type !== expectType) {
      await this.login();
      res = await this.rawCall(payload);
      if (res.json?.type !== expectType) {
        throw new MthApiError(
          `WorldLink call "${String(payload.type)}" returned "${String(
            res.json?.type ?? "no JSON",
          )}" instead of "${expectType}" (HTTP ${res.status})`,
          String(payload.type),
          res.status,
          res.json,
        );
      }
    }
    return res.json as unknown as T;
  }

  // -------------------------------------------------------------------------
  // Reference data
  // -------------------------------------------------------------------------

  async getSettings(): Promise<Settings> {
    return this.call<Settings>({ type: "GetSettings" }, "Settings");
  }

  async getProducts(): Promise<ProductListResponse["ProductList"]["Items"]> {
    const res = await this.call<ProductListResponse>({ type: "GetProducts" }, "ProductList");
    return res.ProductList.Items;
  }

  async getPackingList(productId = -1): Promise<PackingListResponse["PackingList"]["Items"]> {
    const res = await this.call<PackingListResponse>(
      { LanguageCode: "NL", ProductId: productId, type: "GetPackingList" },
      "PackingList",
    );
    return res.PackingList.Items;
  }

  async getProductDetails(productId: number): Promise<ProductDetailsResponse> {
    return this.call<ProductDetailsResponse>(
      { ProductId: String(productId), type: "GetProductDetails" },
      "ProductDetails",
    );
  }

  /** The sender address configured on the account (cached per client). */
  async getOwnAddress(): Promise<AddressOwnDetails["Address"]> {
    if (!this.ownAddressCache) {
      const res = await this.call<AddressOwnDetails>(
        { type: "GetAddressOwnDetails" },
        "AddressOwnDetails",
      );
      this.ownAddressCache = res.Address;
    }
    return this.ownAddressCache;
  }

  /** Dutch postcode + house number to street/city lookup. */
  async lookupAddress(
    postalCode: string,
    number: string,
  ): Promise<{ found: boolean; street: string; city: string }> {
    const res = await this.call<AddressFromZipNr>(
      { PostalCode: postalCode.replace(/\s+/g, ""), Number: number, type: "GetAddressFromZipNr" },
      "AddressFromZipNr",
    );
    return { found: res.Found, street: res.Street, city: res.City };
  }

  // -------------------------------------------------------------------------
  // Orders
  // -------------------------------------------------------------------------

  async getOrders(options: GetOrdersOptions = {}): Promise<OrderSummary[]> {
    const view = await this.getOrdersRaw(options);
    return mapOrdersView(view);
  }

  /** Same as getOrders but returns the unmapped OrdersView response. */
  async getOrdersRaw(options: GetOrdersOptions = {}): Promise<OrdersView> {
    return this.call<OrdersView>(
      {
        LastOrders: options.lastOrders ?? true,
        Date: options.date ?? partsInZone(new Date(), this.timeZone).date,
        SearchText: options.searchText ?? "",
        FirstRowNumber: options.firstRow ?? 1,
        LastRowNumber: options.lastRow ?? 50,
        type: "GetOrdersView",
      },
      "OrdersView",
    );
  }

  async getOrderDetails(orderId: number): Promise<OrderDetails> {
    const res = await this.call<OrderDetailsResponse>(
      { OrderId: String(orderId), type: "GetOrderDetails" },
      "OrderDetails",
    );
    const order = res.Orders.Items[0];
    if (!order) {
      throw new MthApiError(`Order ${orderId} not found`, "GetOrderDetails", null, res);
    }
    return order;
  }

  async getOrderTraces(
    orderIds: number[],
  ): Promise<OrderTracesResponse["OrderTraces"]["Items"]> {
    const res = await this.call<OrderTracesResponse>(
      { OrderIds: orderIds, type: "GetOrderTraces" },
      "OrderTraces",
    );
    return res.OrderTraces.Items;
  }

  async getTimeWindows(
    productId: number,
    receiver: { name?: string; street?: string; number?: string; postalCode?: string; place?: string; countryCode?: string },
  ): Promise<TimeWindows> {
    const own = await this.getOwnAddress();
    const now = partsInZone(new Date(), this.timeZone);
    return this.call<TimeWindows>(
      {
        UnloadOnly: false,
        ProductId: productId,
        LoadCurrentDate: now.date,
        LoadCurrentTimeBegin: now.time,
        LoadCurrentTimeEnd: now.time,
        LoadAddress: {
          Name: own.Name,
          Premise: own.Premise,
          Street: own.Street,
          Number: own.Number,
          PostalCode: own.PostalCode,
          Place: own.Place,
          CountryCode: own.CountryCode || this.senderCountryCode,
        },
        UnloadCurrentDate: now.date,
        UnloadCurrentTimeBegin: now.time,
        UnloadCurrentTimeEnd: now.time,
        UnLoadAddress: {
          Name: receiver.name ?? "",
          Premise: "",
          Street: receiver.street ?? "",
          Number: receiver.number ?? "",
          PostalCode: receiver.postalCode ?? "",
          Place: receiver.place ?? "",
          CountryCode: receiver.countryCode ?? "NL",
        },
        type: "GetTimeWindows",
      },
      "TimeWindows",
    );
  }

  /**
   * Create a shipment end-to-end: resolve the receiver address, pick the size
   * category, fetch time windows, store the order and (by default) confirm
   * the concept — the equivalent of the whole portal order form plus the
   * "concept bevestigen" step.
   */
  async createShipment(input: CreateShipmentInput): Promise<CreateShipmentResult> {
    if (input.colli.length === 0) {
      throw new MthError("createShipment requires at least one collo");
    }
    const productId = input.productId ?? this.defaultProductId;
    const ownAddress = await this.getOwnAddress();

    // Resolve street/city from postcode + number when not provided.
    let { street, place } = input.receiver;
    if (!street || !place) {
      const lookup = await this.lookupAddress(input.receiver.postalCode, input.receiver.number);
      if (!lookup.found && (!street || !place)) {
        throw new MthError(
          `Address lookup failed for ${input.receiver.postalCode} ${input.receiver.number}; ` +
            `pass receiver.street and receiver.place explicitly`,
        );
      }
      street ??= lookup.street;
      place ??= lookup.city;
    }

    // Size category: explicit or auto-selected from the product's articles.
    let article: { id: number; description: string } | null = null;
    if (input.articleId !== undefined) {
      article = { id: input.articleId, description: "" };
    } else {
      const details = await this.getProductDetails(productId);
      const candidates = articlesFromProductDetails(details);
      if (candidates.length > 0) {
        const picked = selectArticle(candidates, input.colli);
        article = { id: picked.id, description: picked.description };
      }
    }

    const timeWindows = await this.getTimeWindows(productId, {
      ...input.receiver,
      street,
      place,
    });

    const payload = buildStoreOrderPayload({
      input,
      receiver: { ...input.receiver, street, place },
      ownAddress,
      timeWindows,
      productId,
      articleId: article?.id ?? null,
      packing: input.packing ?? DEFAULT_PACKING,
      now: new Date(),
      timeZone: this.timeZone,
      senderCountryCode: this.senderCountryCode,
    });

    const stored = await this.call<StoreOrderResult>(payload, "StoreOrderResult");
    if (!stored.Success) {
      throw new MthOrderError(
        `StoreOrder failed: ${stored.ErrorDetails || `error type ${stored.ErrorType}`}`,
        stored.ErrorDetails,
        stored.ErrorRequiredFieldsMissing,
        stored,
      );
    }

    let confirmed = false;
    if (input.confirm ?? true) {
      await this.confirmOrders([stored.OrderId]);
      confirmed = true;
    }

    return {
      orderId: stored.OrderId,
      confirmed,
      article,
      pickup: {
        date: timeWindows.LoadDate,
        timeBegin: timeWindows.LoadTimeBegin,
        timeEnd: timeWindows.LoadTimeEnd,
      },
      delivery: {
        date: timeWindows.UnloadDate,
        timeBegin: timeWindows.UnloadTimeBegin,
        timeEnd: timeWindows.UnloadTimeEnd,
      },
    };
  }

  /** Promote concept orders to normal orders ("concept bevestigen"). */
  async confirmOrders(orderIds: number[]): Promise<void> {
    const res = await this.call<OrdersConceptToNormalResult>(
      { type: "OrdersConceptToNormal", OrderIdsCsv: orderIds.join(",") },
      "OrdersConceptToNormalResult",
    );
    if (!res.Success || res.FailedOrderIdsCsv !== "") {
      throw new MthOrderError(
        `Confirming order(s) ${orderIds.join(",")} failed` +
          (res.FailedOrderIdsCsv ? ` for ids ${res.FailedOrderIdsCsv}` : "") +
          (res.ErrorDetails ? `: ${res.ErrorDetails}` : ""),
        res.ErrorDetails,
        [],
        res,
      );
    }
  }

  /** Delete an order that is still in concept status. */
  async deleteOrder(orderId: number): Promise<void> {
    const res = await this.call<DeleteOrderResult>(
      { OrderId: String(orderId), type: "DeleteOrder" },
      "DeleteOrderResult",
    );
    if (!res.Success) {
      throw new MthOrderError(
        `Deleting order ${orderId} failed: ${res.ErrorDetails || `error type ${res.ErrorType}`}`,
        res.ErrorDetails,
        res.ErrorRequiredFieldsMissing,
        res,
      );
    }
  }

  // -------------------------------------------------------------------------
  // Documents (labels / consignment notes)
  // -------------------------------------------------------------------------

  private async downloadPdf(path: string): Promise<Buffer> {
    await this.ensureLoggedIn();
    let res = await this.httpGet(path);
    let data = Buffer.from(await res.arrayBuffer());
    if (!res.ok || !isPdf(data)) {
      await this.login();
      res = await this.httpGet(path);
      data = Buffer.from(await res.arrayBuffer());
      if (!res.ok || !isPdf(data)) {
        throw new MthApiError(
          `Expected a PDF from ${path}, got HTTP ${res.status} (${res.headers.get("content-type") ?? "unknown content type"})`,
          "Custom",
          res.status,
        );
      }
    }
    return data;
  }

  /**
   * Download the shipping label PDF. `ready: false` means the portal returned
   * its "STICKER NOG NIET BESCHIKBAAR" placeholder — the label is still being
   * generated (can take seconds to minutes after confirming).
   */
  async getLabel(orderId: number): Promise<LabelResult> {
    const pdf = await this.downloadPdf(
      `/WorldLink/Custom?CustomFileType=cftGoodslabel&CustomFileName=Collo-etiket&OrderId=${orderId}&AutoPrintDialog=True`,
    );
    return { pdf, ready: !isLabelUnavailable(pdf) };
  }

  /** Poll getLabel until the real label is available, then return its PDF. */
  async waitForLabel(orderId: number, options: WaitForLabelOptions = {}): Promise<Buffer> {
    const timeoutMs = options.timeoutMs ?? 300_000;
    const intervalMs = options.intervalMs ?? 5_000;
    const deadline = Date.now() + timeoutMs;
    for (;;) {
      const { pdf, ready } = await this.getLabel(orderId);
      if (ready) return pdf;
      if (Date.now() + intervalMs > deadline) {
        throw new MthLabelTimeoutError(orderId, timeoutMs);
      }
      await sleep(intervalMs);
    }
  }

  /** Download the consignment note (vrachtbrief) PDF. */
  async getConsignmentNote(orderId: number): Promise<Buffer> {
    return this.downloadPdf(
      `/WorldLink/Custom?CustomFileType=cftConsignmentnote&CustomFileName=Vrachtbrief&OrderId=${orderId}&AutoPrintDialog=True`,
    );
  }
}
