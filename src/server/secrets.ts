const SECRET_ENV_KEYS = ["XAI_API_KEY", "SANTAOPS_MCP_TOKEN"] as const;
const MIN_SECRET_LENGTH = 12;

export function secretValues(): string[] {
  const values: string[] = [];
  for (const key of SECRET_ENV_KEYS) {
    const value = process.env[key];
    if (value && value.trim().length >= MIN_SECRET_LENGTH) values.push(value);
  }
  return values;
}

export function redactString(input: string): { text: string; leaked: boolean } {
  let text = input;
  let leaked = false;
  for (const secret of secretValues()) {
    if (text.includes(secret)) {
      leaked = true;
      text = text.split(secret).join("[REDACTED]");
    }
  }
  return { text, leaked };
}

export function redactValue<T>(value: T): { value: T; leaked: boolean } {
  let leaked = false;
  const walk = (current: unknown): unknown => {
    if (typeof current === "string") {
      const result = redactString(current);
      if (result.leaked) leaked = true;
      return result.text;
    }
    if (Array.isArray(current)) return current.map((item) => walk(item));
    if (current && typeof current === "object") {
      const copy: Record<string, unknown> = {};
      for (const [key, nested] of Object.entries(current)) {
        copy[key] = walk(nested);
      }
      return copy;
    }
    return current;
  };
  return { value: walk(value) as T, leaked };
}
