/** Base error for everything thrown by this package. */
export class MthError extends Error {
  constructor(message: string) {
    super(message);
    this.name = new.target.name;
  }
}

/** Login was rejected by the portal (wrong credentials, locked account, ...). */
export class MthAuthError extends MthError {
  constructor(
    message: string,
    public readonly authError: unknown = null,
  ) {
    super(message);
  }
}

/** A WorldLink call returned an unexpected or error response. */
export class MthApiError extends MthError {
  constructor(
    message: string,
    public readonly requestType: string,
    public readonly httpStatus: number | null = null,
    public readonly response: unknown = null,
  ) {
    super(message);
  }
}

/** StoreOrder / confirm / delete reported a failure. */
export class MthOrderError extends MthError {
  constructor(
    message: string,
    public readonly errorDetails: string = "",
    public readonly missingFields: string[] = [],
    public readonly response: unknown = null,
  ) {
    super(message);
  }
}

/** waitForLabel gave up before the label became available. */
export class MthLabelTimeoutError extends MthError {
  constructor(public readonly orderId: number, timeoutMs: number) {
    super(
      `Label for order ${orderId} was still not available after ${Math.round(timeoutMs / 1000)}s`,
    );
  }
}

/** No shipment size category (article) fits the given colli. */
export class MthNoFittingArticleError extends MthError {}
