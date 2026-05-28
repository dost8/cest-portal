"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

interface MaintenanceScreenProps {
  messages?: string[];
}

const defaultMessages = [
  "We are performing scheduled maintenance.",
  "Your records remain safe while checks are running.",
  "Access will return once maintenance is complete.",
  "Thank you for waiting while we prepare the portal.",
];

export function MaintenanceScreen({
  messages = defaultMessages,
}: MaintenanceScreenProps) {
  const router = useRouter();
  const [messageIndex, setMessageIndex] = useState(0);
  const activeMessage = messages[messageIndex] ?? defaultMessages[0];

  useEffect(() => {
    if (messages.length <= 1) return;

    const timer = window.setInterval(() => {
      setMessageIndex((current) => (current + 1) % messages.length);
    }, 9000);

    return () => window.clearInterval(timer);
  }, [messages.length]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "F8") return;

      event.preventDefault();
      router.push("/login?callbackUrl=/settings");
    };

    window.addEventListener("keydown", handleKeyDown);

    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [router]);

  return (
    <main className="min-h-screen bg-background text-foreground">
      <section className="mx-auto flex min-h-screen w-full max-w-4xl flex-col items-center justify-center px-6 py-10 text-center">
        <img
          src="/cest_logo.png"
          alt="CEST logo"
          className="mb-6 h-16 w-auto"
        />

        <img
          src="/maintenance.png"
          alt="System maintenance illustration"
          className="mb-8 h-auto w-full max-w-md"
        />

        <h1 className="max-w-3xl text-3xl font-semibold leading-tight tracking-normal text-foreground sm:text-4xl">
          CEST Monitoring Portal is under maintenance
        </h1>

        <p
          key={activeMessage}
          className="mt-4 min-h-16 max-w-2xl text-base leading-relaxed text-muted-foreground sm:text-lg"
          aria-live="polite"
        >
          {activeMessage}
        </p>

        <div className="mt-1 flex items-center gap-1.5" aria-hidden="true">
          <span className="h-2 w-2 animate-pulse rounded-full bg-primary" />
          <span className="h-2 w-2 animate-pulse rounded-full bg-primary [animation-delay:150ms]" />
          <span className="h-2 w-2 animate-pulse rounded-full bg-primary [animation-delay:300ms]" />
        </div>

        <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="inline-flex h-10 items-center justify-center rounded-md bg-primary px-5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
          >
            Refresh page
          </button>
        </div>
      </section>
    </main>
  );
}
