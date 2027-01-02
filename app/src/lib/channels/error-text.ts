/**
 * The reason of a failure, for a log line: the message alone (never the error
 * object, whose cause may hold a request), on one line, without credentials. A
 * Telegram URL carries the bot token in its path.
 */
export function errorText(err: unknown): string {
  return (err instanceof Error ? err.message : String(err))
    .replace(/\bbot\d+(?::|%3A)[^\s/"'?]+/gi, 'bot***')
    .replace(/\b\d{6,}(?::|%3A)[\w-]{20,}/gi, '***')
    .replace(/\bBearer\s+\S+/gi, 'Bearer ***')
    .replace(/\s+/g, ' ').trim().slice(0, 300);
}
