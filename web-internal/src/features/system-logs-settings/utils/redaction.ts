import type {
  DemoDiffPath,
  DemoDiffSide,
  DemoJsonDiffEntry,
  DemoJsonValue,
  DemoSanitizedJson,
} from "../types/system-logs-settings.types.ts";

// Demo display protection only: not server-side redaction or a basis for enabling real APIs.
// Sensitive keys and free-text secrets cannot be detected exhaustively.
const MAX_DEPTH = 20;
const MAX_NODES = 1500;
const MAX_TEXT_LENGTH = 4096;
const MAX_KEY_LENGTH = 256;
const MAX_TOTAL_TEXT = 100_000;
const MAX_DIFF_ENTRIES = 500;
const MAX_DIFF_VISITS = 6000;

const SENSITIVE_PATTERNS = [
  ["password"],
  ["passwd"],
  ["token"],
  ["authorization"],
  ["api", "key"],
  ["apikey"],
  ["secret"],
  ["private", "key"],
  ["privatekey"],
  ["cookie"],
  ["connection", "string"],
  ["connectionstring"],
  ["database", "url"],
  ["databaseurl"],
  ["credentials"],
  ["credential"],
  ["session", "id"],
  ["sessionid"],
  ["email"],
  ["phone"],
  ["address"],
  ["identity", "number"],
  ["identitynumber"],
] as const;

export function isSensitiveDemoKey(key: string): boolean {
  if (key === "__proto__" || key === "constructor" || key === "prototype") {
    return true;
  }
  const words = key
    .replace(/([A-Z]+)([A-Z][a-z])/g, "$1 $2")
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean);

  return SENSITIVE_PATTERNS.some((pattern) =>
    words.some((_, index) =>
      pattern.every((part, offset) => words[index + offset] === part),
    ),
  );
}

export function sanitizeDemoJson(input: DemoJsonValue): DemoSanitizedJson {
  const ancestors = new WeakSet<object>();
  let nodes = 0;
  let totalText = 0;

  function accountText(length: number): void {
    totalText += length;
    if (totalText > MAX_TOTAL_TEXT) throw new RangeError("Demo text limit");
  }

  function redactedLeaf(): DemoSanitizedJson {
    nodes += 1;
    if (nodes > MAX_NODES) throw new RangeError("Demo node limit");
    return { kind: "redacted" };
  }

  function sanitize(value: unknown, depth: number): DemoSanitizedJson {
    nodes += 1;
    if (nodes > MAX_NODES) throw new RangeError("Demo node limit");
    if (depth > MAX_DEPTH) return { kind: "redacted" };

    if (value === null || typeof value === "boolean") {
      return { kind: "scalar", value };
    }
    if (typeof value === "number") {
      return Number.isFinite(value)
        ? { kind: "scalar", value }
        : { kind: "redacted" };
    }
    if (typeof value === "string") {
      if (value.length > MAX_TEXT_LENGTH) return { kind: "redacted" };
      accountText(value.length);
      if (/[{}[\]]/.test(value)) {
        let parsed: unknown;
        try {
          parsed = JSON.parse(value);
        } catch {
          return { kind: "redacted" };
        }
        if (typeof parsed === "string" || (typeof parsed === "object" && parsed !== null)) {
          return sanitize(parsed, depth + 1);
        }
        return { kind: "redacted" };
      }
      return { kind: "scalar", value };
    }
    if (typeof value !== "object") return { kind: "redacted" };
    if (ancestors.has(value)) return { kind: "redacted" };

    const isArray = Array.isArray(value);
    const prototype: unknown = Object.getPrototypeOf(value);
    if (isArray ? prototype !== Array.prototype : prototype !== Object.prototype && prototype !== null) {
      return { kind: "redacted" };
    }

    ancestors.add(value);
    try {
      const keys = Object.keys(value);
      if (keys.length > MAX_NODES) throw new RangeError("Demo node limit");

      if (isArray) {
        const length = value.length;
        if (length > MAX_NODES) throw new RangeError("Demo node limit");
        if (keys.length !== length) return { kind: "redacted" };
        const items: DemoSanitizedJson[] = [];
        for (let index = 0; index < length; index += 1) {
          const descriptor = Object.getOwnPropertyDescriptor(value, String(index));
          if (!descriptor || !descriptor.enumerable || !("value" in descriptor)) {
            return { kind: "redacted" };
          }
          items.push(sanitize(descriptor.value, depth + 1));
        }
        return { kind: "array", items };
      }

      const entries: Record<string, DemoSanitizedJson> = Object.create(null);
      for (const key of keys) {
        if (key.length > MAX_KEY_LENGTH) return { kind: "redacted" };
        accountText(key.length);
        const descriptor = Object.getOwnPropertyDescriptor(value, key);
        entries[key] =
          isSensitiveDemoKey(key) || !descriptor || !("value" in descriptor)
            ? redactedLeaf()
            : sanitize(descriptor.value, depth + 1);
      }
      return { kind: "object", entries };
    } finally {
      ancestors.delete(value);
    }
  }

  try {
    return sanitize(input, 0);
  } catch {
    return { kind: "redacted" };
  }
}

export function diffSanitizedDemoJson(
  before: DemoSanitizedJson,
  after: DemoSanitizedJson,
): DemoJsonDiffEntry[] {
  const result: DemoJsonDiffEntry[] = [];
  let visits = 0;

  function visit(depth: number): void {
    visits += 1;
    if (visits > MAX_DIFF_VISITS || depth > MAX_DEPTH) {
      throw new RangeError("Demo diff limit");
    }
  }

  function add(entry: DemoJsonDiffEntry): void {
    if (result.length >= MAX_DIFF_ENTRIES) throw new RangeError("Demo diff limit");
    result.push(entry);
  }

  function containsRedacted(value: DemoSanitizedJson, depth: number): boolean {
    visit(depth);
    if (value.kind === "redacted") return true;
    if (value.kind === "array") {
      if (value.items.length > MAX_NODES) throw new RangeError("Demo diff limit");
      return value.items.some((item) => containsRedacted(item, depth + 1));
    }
    if (value.kind === "object") {
      const keys = Object.keys(value.entries);
      if (keys.length > MAX_NODES) throw new RangeError("Demo diff limit");
      return keys.some((key) => containsRedacted(value.entries[key], depth + 1));
    }
    return false;
  }

  function walk(left: DemoDiffSide, right: DemoDiffSide, path: DemoDiffPath): void {
    visit(path.length);
    const a = left.state === "present" ? left.value : undefined;
    const b = right.state === "present" ? right.value : undefined;
    if (a?.kind === "redacted" || b?.kind === "redacted") {
      add({ status: "redacted", path });
      return;
    }

    if ((!a || a.kind === "object") && (!b || b.kind === "object") && (a || b)) {
      const leftEntries = a?.kind === "object" ? a.entries : undefined;
      const rightEntries = b?.kind === "object" ? b.entries : undefined;
      const keys = [...new Set([
        ...Object.keys(leftEntries ?? {}),
        ...Object.keys(rightEntries ?? {}),
      ])].sort();
      if (keys.length > MAX_NODES) throw new RangeError("Demo diff limit");
      if (keys.length > 0) {
        for (const key of keys) {
          walk(
            leftEntries && Object.hasOwn(leftEntries, key)
              ? { state: "present", value: leftEntries[key] }
              : { state: "missing" },
            rightEntries && Object.hasOwn(rightEntries, key)
              ? { state: "present", value: rightEntries[key] }
              : { state: "missing" },
            [...path, key],
          );
        }
        return;
      }
    }

    if ((!a || a.kind === "array") && (!b || b.kind === "array") && (a || b)) {
      const leftItems = a?.kind === "array" ? a.items : [];
      const rightItems = b?.kind === "array" ? b.items : [];
      const length = Math.max(leftItems.length, rightItems.length);
      if (length > MAX_NODES) throw new RangeError("Demo diff limit");
      if (length > 0) {
        for (let index = 0; index < length; index += 1) {
          walk(
            index < leftItems.length
              ? { state: "present", value: leftItems[index] }
              : { state: "missing" },
            index < rightItems.length
              ? { state: "present", value: rightItems[index] }
              : { state: "missing" },
            [...path, index],
          );
        }
        return;
      }
    }

    if (left.state === "missing" && right.state === "present") {
      add({ status: "added", path, before: left, after: right });
    } else if (left.state === "present" && right.state === "missing") {
      add({ status: "removed", path, before: left, after: right });
    } else if (left.state === "present" && right.state === "present") {
      if (left.value.kind !== right.value.kind &&
          (containsRedacted(left.value, path.length) || containsRedacted(right.value, path.length))) {
        add({ status: "redacted", path });
        return;
      }
      const unchanged =
        left.value.kind === "scalar" && right.value.kind === "scalar"
          ? left.value.value === right.value.value
          : left.value.kind === right.value.kind;
      add({ status: unchanged ? "unchanged" : "modified", path, before: left, after: right });
    }
  }

  try {
    walk({ state: "present", value: before }, { state: "present", value: after }, []);
    return result;
  } catch {
    return [{ status: "redacted", path: [] }];
  }
}
