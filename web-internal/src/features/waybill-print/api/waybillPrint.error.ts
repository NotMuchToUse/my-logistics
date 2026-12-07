export class WaybillError extends Error {
  readonly code: string;
  readonly details: Record<string, string[]>;

  constructor(
    code: string,
    message: string,
    details: Record<string, string[]> = {},
  ) {
    super(message);
    this.name = "WaybillError";
    this.code = code;
    this.details = details;
  }
}
