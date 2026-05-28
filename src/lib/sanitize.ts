import { load, type CheerioAPI, type Cheerio } from "cheerio";
import type { AnyNode, Element } from "domhandler";
import { stripHtml as stripHtmlToPlainText } from "@/lib/plain-text";

const ALLOWED_HTML_TAGS = new Set([
  "a",
  "b",
  "blockquote",
  "br",
  "code",
  "em",
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
  "i",
  "li",
  "ol",
  "p",
  "pre",
  "span",
  "strong",
  "ul",
]);

const DROP_CONTENT_TAGS = new Set([
  "script",
  "style",
  "iframe",
  "object",
  "embed",
  "noscript",
]);

function stripDangerousProtocols(value: string): string | null {
  const normalized = value.trim();

  if (!normalized) return null;
  if (
    normalized.startsWith("/") ||
    normalized.startsWith("#") ||
    normalized.startsWith("mailto:") ||
    normalized.startsWith("tel:")
  ) {
    return normalized;
  }

  try {
    const url = new URL(normalized);
    return url.protocol === "http:" || url.protocol === "https:"
      ? normalized
      : null;
  } catch {
    return null;
  }
}

function sanitizeLinkAttributes(node: Element) {
  const href =
    typeof node.attribs.href === "string"
      ? stripDangerousProtocols(node.attribs.href)
      : null;
  const target = node.attribs.target === "_blank" ? "_blank" : undefined;

  node.attribs = {};

  if (href) {
    node.attribs.href = href;
  }

  if (target) {
    node.attribs.target = target;
    node.attribs.rel = "noopener noreferrer";
  }
}

function sanitizeElement($: CheerioAPI, node: AnyNode) {
  if (node.type === "script" || node.type === "style") {
    $(node).remove();
    return;
  }

  if (node.type !== "tag") {
    return;
  }

  const element = node as Element;
  const tagName = element.name.toLowerCase();

  if (DROP_CONTENT_TAGS.has(tagName)) {
    $(element).remove();
    return;
  }

  if (!ALLOWED_HTML_TAGS.has(tagName)) {
    $(element).replaceWith($(element).contents());
    return;
  }

  if (tagName === "a") {
    sanitizeLinkAttributes(element);
  } else {
    element.attribs = {};
  }

  $(element)
    .contents()
    .each((_, child) => {
      sanitizeElement($, child);
    });
}

function createHtmlDocument(input: string): {
  $: CheerioAPI;
  root: Cheerio<AnyNode>;
} {
  const $ = load(`<div id="__sanitize_root__">${input}</div>`);

  const root = $("#__sanitize_root__");

  root.contents().each((_, child) => {
    sanitizeElement($, child);
  });

  return { $, root };
}

export function sanitizeString(input: string, maxLength = 1000): string {
  if (typeof input !== "string") return "";

  const { root } = createHtmlDocument(input);
  const text = root.text().replace(/\s+/g, " ").trim();

  return text.slice(0, maxLength);
}

export function sanitizeHtml(input: string): string {
  if (typeof input !== "string") return "";

  const { root } = createHtmlDocument(input);
  return root.html() ?? "";
}

export function sanitizeEmail(email: string): string {
  if (typeof email !== "string") return "";
  const trimmed = email.trim().toLowerCase().slice(0, 254);
  const emailRegex =
    /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)*$/;
  return emailRegex.test(trimmed) ? trimmed : "";
}

export function sanitizeId(id: string): string {
  if (typeof id !== "string") return "";
  return id.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 128);
}

export function sanitizeFilename(filename: string): string {
  if (typeof filename !== "string") return "";
  return filename
    .replace(/\.\./g, "")
    .replace(/[\\/:"*?<>|]/g, "_")
    .replace(/[^a-zA-Z0-9._-]/g, "_")
    .slice(0, 255);
}

export function sanitizeSearchQuery(query: string, maxLength = 200): string {
  if (typeof query !== "string") return "";
  return query
    .trim()
    .slice(0, maxLength)
    .replace(/[\\%_]/g, (char) => `\\${char}`);
}

export function stripHtml(input: string | null | undefined): string {
  return stripHtmlToPlainText(input);
}

export function validatePhoneNumber(phone: string): boolean {
  if (!phone) return false;
  const phoneRegex = /^(09|\+639)\d{9}$/;
  return phoneRegex.test(phone.replace(/\s/g, ""));
}
