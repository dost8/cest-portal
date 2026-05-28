const SAFE_REDIRECT_ORIGIN = "https://cest.local";

function isUnsafeRedirectPath(path: string) {
  return (
    !path.startsWith("/") ||
    path.startsWith("//") ||
    path.startsWith("/\\") ||
    /[\u0000-\u001f\u007f]/.test(path)
  );
}

export function getSafeInternalRedirectPath(
  value: string | null | undefined,
  fallback = "/dashboard",
) {
  const rawValue = value?.trim();
  if (!rawValue || isUnsafeRedirectPath(rawValue)) {
    return fallback;
  }

  try {
    const parsed = new URL(rawValue, SAFE_REDIRECT_ORIGIN);
    if (parsed.origin !== SAFE_REDIRECT_ORIGIN) {
      return fallback;
    }

    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return fallback;
  }
}

export function getSafeAuthRedirectUrl(
  value: string,
  baseUrl: string,
  fallback = "/dashboard",
) {
  try {
    const parsed = new URL(value, baseUrl);
    if (parsed.origin !== baseUrl) {
      return new URL(fallback, baseUrl).toString();
    }

    return new URL(
      getSafeInternalRedirectPath(
        `${parsed.pathname}${parsed.search}${parsed.hash}`,
        fallback,
      ),
      baseUrl,
    ).toString();
  } catch {
    return new URL(fallback, baseUrl).toString();
  }
}
