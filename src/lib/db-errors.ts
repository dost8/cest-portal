const TRANSIENT_DATABASE_ERROR_CODES = new Set([
  "P1001",
  "P1002",
  "P1008",
  "P1017",
  "P2024",
  "ECONNRESET",
  "ECONNREFUSED",
  "ETIMEDOUT",
]);

const TRANSIENT_DATABASE_MESSAGE_PARTS = [
  "connection terminated due to connection timeout",
  "connection terminated unexpectedly",
  "timeout exceeded when trying to connect",
  "can't reach database server",
  "can not reach database server",
  "server closed the connection unexpectedly",
  "terminating connection due to administrator command",
  "connection timed out",
  "connect etimedout",
  "read econnreset",
];

type ErrorLike = {
  code?: string;
  errno?: string;
  name?: string;
  message?: string;
  cause?: unknown;
};

function getErrorChain(error: unknown): ErrorLike[] {
  const chain: ErrorLike[] = [];
  let current = error;

  while (current && typeof current === "object") {
    const errorLike = current as ErrorLike;
    chain.push(errorLike);
    current = errorLike.cause;
  }

  return chain;
}

export function isDatabaseConnectionError(error: unknown): boolean {
  return getErrorChain(error).some((item) => {
    const code = item.code || item.errno;
    if (code && TRANSIENT_DATABASE_ERROR_CODES.has(code)) return true;

    const message = item.message?.toLowerCase() ?? "";
    return TRANSIENT_DATABASE_MESSAGE_PARTS.some((part) =>
      message.includes(part),
    );
  });
}

export function getDatabaseErrorLogContext(error: unknown) {
  const first = getErrorChain(error)[0];

  return {
    code: first?.code ?? first?.errno,
    name: first?.name,
    message: first?.message,
  };
}
