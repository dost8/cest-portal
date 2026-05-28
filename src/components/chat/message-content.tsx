"use client";

import { useEffect, useState } from "react";
import DOMPurify from "isomorphic-dompurify";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { cn } from "@/lib/utils";
import { ExternalLink } from "lucide-react";
import { logger } from "@/lib/logger";

interface MessageContentProps {
  content: string;
  className?: string;
}

interface LinkPreviewData {
  title: string;
  description?: string;
  image?: string;
  siteName?: string;
  url: string;
}

const ALLOWED_HTML_TAGS = [
  "a",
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
  "li",
  "ol",
  "p",
  "pre",
  "s",
  "span",
  "strong",
  "u",
  "ul",
];

function getSafeHref(href: string) {
  const trimmed = href.trim();

  if (!trimmed) return undefined;
  if (trimmed.startsWith("/") && !trimmed.startsWith("//")) return trimmed;
  if (trimmed.startsWith("#")) return trimmed;

  try {
    const parsed = new URL(trimmed);
    return ["http:", "https:", "mailto:", "tel:"].includes(parsed.protocol)
      ? parsed.toString()
      : undefined;
  } catch {
    return undefined;
  }
}

function getHostname(value: string) {
  try {
    return new URL(value).hostname;
  } catch {
    return "";
  }
}

function sanitizeHtmlContent(html: string) {
  return DOMPurify.sanitize(html, {
    ALLOWED_TAGS: ALLOWED_HTML_TAGS,
    ALLOWED_ATTR: ["href"],
    ALLOW_DATA_ATTR: false,
  });
}

export function MessageContent({ content, className }: MessageContentProps) {
  const [previews, setPreviews] = useState<LinkPreviewData[]>([]);

  // Pre-process content to turn @mentions into bold text or links
  // This is a simple visual hack. Ideally we use a proper parser.
  // We also now support HTML content from Tiptap.
  // If content starts with <p, it's likely HTML.
  const isHtml = content.trim().startsWith("<");

  const processedContent = !isHtml
    ? content.replace(
        /@(ai|cestbot|cest-ai|cest\s+ai|[A-Za-z0-9_.-]+)/gi,
        "**@$1**",
      )
    : sanitizeHtmlContent(content);

  useEffect(() => {
    // Extract URLs (simple regex for text, or DOM parsing for HTML)
    let firstUrl = "";
    if (isHtml) {
      const match = content.match(/href=["'](https?:\/\/[^"']+)["']/);
      if (match) firstUrl = match[1];
      else {
        // Fallback to text search in HTML
        const urlRegex = /(https?:\/\/[^\s<"]+)/g;
        const urls = content.match(urlRegex);
        if (urls) firstUrl = urls[0];
      }
    } else {
      const urlRegex = /(https?:\/\/[^\s]+)/g;
      const urls = content.match(urlRegex);
      if (urls) firstUrl = urls[0];
    }

    if (firstUrl) {
      const fetchPreview = async () => {
        try {
          const res = await fetch(
            `/api/chat/link-preview?url=${encodeURIComponent(firstUrl)}`,
          );
          if (res.ok) {
            const data = await res.json();
            setPreviews([data]);
          }
        } catch (e) {
          logger.error(e);
        }
      };

      fetchPreview();
    }
  }, [content, isHtml]);

  if (isHtml) {
    // Basic HTML rendering for Tiptap content
    // We rely on Tiptap's output structure
    return (
      <div className={cn("flex flex-col gap-2", className)}>
        <div
          className="prose prose-sm max-w-none break-words font-sans dark:prose-invert [&>ol]:list-decimal [&>ol]:pl-4 [&>p:last-child]:mb-0 [&>p]:mb-1 [&>pre]:overflow-x-auto [&>pre]:rounded-md [&>pre]:bg-muted [&>pre]:p-2 [&>ul]:list-disc [&>ul]:pl-4 [&_a]:break-all [&_a]:text-primary [&_a]:underline"
          dangerouslySetInnerHTML={{ __html: processedContent }}
        />
        {/* Link Previews */}
        {previews.map((preview, i) => (
          <a
            key={i}
            href={preview.url}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-1 block max-w-full overflow-hidden rounded-md border bg-background/50 transition-colors hover:bg-muted/50 sm:max-w-sm"
          >
            {preview.image && (
              <div className="h-32 w-full relative overflow-hidden bg-muted">
                <img
                  src={preview.image}
                  alt=""
                  className="w-full h-full object-cover"
                />
              </div>
            )}
            <div className="p-2 text-left">
              <h4 className="font-semibold text-sm truncate">
                {preview.title}
              </h4>
              {preview.description && (
                <p className="text-xs text-muted-foreground line-clamp-2 mt-0.5">
                  {preview.description}
                </p>
              )}
              <div className="flex items-center gap-1 mt-1 text-[10px] text-muted-foreground">
                <ExternalLink className="h-3 w-3" />
                <span className="truncate">{getHostname(preview.url)}</span>
              </div>
            </div>
          </a>
        ))}
      </div>
    );
  }

  return (
    <div className={cn("flex flex-col gap-2", className)}>
      <div className="prose prose-sm max-w-none break-words dark:prose-invert [&_a]:break-all [&_table]:block [&_table]:max-w-full [&_table]:overflow-x-auto">
        <ReactMarkdown
          remarkPlugins={[remarkGfm]}
          components={{
            a: ({ node: _node, ...props }) => {
              const href = String(props.href || "");
              const safeHref = getSafeHref(href);
              if (!safeHref) {
                return (
                  <span className="text-muted-foreground">
                    {props.children}
                  </span>
                );
              }
              const isInternalMeet =
                href.startsWith("/meet") || href.includes("/meet/");
              const rel = isInternalMeet ? undefined : "noopener noreferrer";
              return (
                <a
                  {...props}
                  href={safeHref}
                  target="_blank"
                  rel={rel}
                  className="break-all text-primary underline hover:opacity-80"
                />
              );
            },
            p: ({ node: _node, ...props }) => {
              // Keep pre-bolded @mentions intact.
              // We can add custom styling to strong tags that start with @
              return <p {...props} className="mb-1 last:mb-0" />;
            },
            strong: ({ node: _node, ...props }) => {
              // If text starts with @, style it as a mention
              // This is a heuristic, assuming processedContent used **@name**
              // We can't easily check content here without deeper inspection
              return (
                <strong
                  {...props}
                  className="font-bold text-primary bg-primary/10 px-1 rounded"
                />
              );
            },
            ul: ({ node: _node, ...props }) => (
              <ul {...props} className="list-disc pl-4 mb-1" />
            ),
            ol: ({ node: _node, ...props }) => (
              <ol {...props} className="list-decimal pl-4 mb-1" />
            ),
            li: ({ node: _node, ...props }) => (
              <li {...props} className="mb-0" />
            ),
            code: ({
              node: _node,
              inline,
              className: _className,
              children,
              ...props
            }: any) => {
              return inline ? (
                <code
                  {...props}
                  className="bg-muted px-1 py-0.5 rounded text-xs font-mono"
                >
                  {children}
                </code>
              ) : (
                <pre
                  {...props}
                  className="my-1 max-w-full overflow-x-auto rounded-md bg-muted p-2 text-xs font-mono"
                >
                  <code>{children}</code>
                </pre>
              );
            },
            blockquote: ({ node: _node, ...props }) => (
              <blockquote
                {...props}
                className="border-l-2 border-muted-foreground/50 pl-2 italic my-1"
              />
            ),
          }}
        >
          {processedContent}
        </ReactMarkdown>
      </div>

      {/* Link Previews */}
      {previews.map((preview, i) => {
        const isInternalMeet = preview.url.includes("/meet/");
        const rel = isInternalMeet ? undefined : "noopener noreferrer";
        return (
          <a
            key={i}
            href={preview.url}
            target="_blank"
            rel={rel}
            className="mt-1 block max-w-full overflow-hidden rounded-md border bg-background/50 transition-colors hover:bg-muted/50 sm:max-w-sm"
          >
            {preview.image && (
              <div className="h-32 w-full relative overflow-hidden bg-muted">
                <img
                  src={preview.image}
                  alt=""
                  className="w-full h-full object-cover"
                />
              </div>
            )}
            <div className="p-2 text-left">
              <h4 className="font-semibold text-sm truncate">
                {preview.title}
              </h4>
              {preview.description && (
                <p className="text-xs text-muted-foreground line-clamp-2 mt-0.5">
                  {preview.description}
                </p>
              )}
              <div className="flex items-center gap-1 mt-1 text-[10px] text-muted-foreground">
                <ExternalLink className="h-3 w-3" />
                <span className="truncate">{getHostname(preview.url)}</span>
              </div>
            </div>
          </a>
        );
      })}
    </div>
  );
}
