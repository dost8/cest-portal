"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/components/ui/card";
import { ArrowLeft, Loader2, FileText } from "lucide-react";
import { useToast } from "@/hooks/use-toast";

export function TrackerNewClient() {
  const router = useRouter();
  const { toast } = useToast();
  const [title, setTitle] = useState("");
  const [formLink, setFormLink] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      toast({ title: "Title is required", variant: "destructive" });
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/tracker", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: title.trim(),
          formLink: formLink.trim() || null,
        }),
      });

      if (!res.ok) {
        const data = await res.json();
        toast({
          title: "Error",
          description: data.message || "Failed to create document",
          variant: "destructive",
        });
        return;
      }

      const data = await res.json();
      toast({
        title: "Document registered",
        description: `Document No: ${data.document_no}`,
      });
      router.push(`/tracker/${data.document_no}`);
    } catch {
      toast({
        title: "Error",
        description: "Failed to create document",
        variant: "destructive",
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      <div className="flex items-center gap-4">
        <Link href="/tracker">
          <Button variant="ghost" size="icon">
            <ArrowLeft className="h-4 w-4" />
          </Button>
        </Link>
        <div>
          <h1 className="text-2xl font-bold tracking-tight">
            Register New Document
          </h1>
          <p className="text-muted-foreground text-sm">
            Register a QR-tracked document
          </p>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <FileText className="h-5 w-5" />
            Document Information
          </CardTitle>
          <CardDescription>
            The document number follows the format CEST-YYYY-NNN and will be
            automatically assigned.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-6">
            <div className="space-y-2">
              <Label>Document No.</Label>
              <Input
                value="Auto-generated document number"
                disabled
                className="bg-muted font-mono"
              />
              <p className="text-xs text-muted-foreground">
                Will be assigned automatically based on the current year and
                sequence
              </p>
            </div>

            <div className="space-y-2">
              <Label htmlFor="title">Title of Document *</Label>
              <Textarea
                id="title"
                placeholder="Enter the document title or description..."
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                rows={3}
                className="resize-none"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="formLink">
                Linked Form URL{" "}
                <span className="text-muted-foreground font-normal">
                  (optional)
                </span>
              </Label>
              <Input
                id="formLink"
                type="url"
                placeholder="Paste the linked form URL"
                value={formLink}
                onChange={(e) => setFormLink(e.target.value)}
              />
              <p className="text-xs text-muted-foreground">
                Attach a Google Form, SharePoint link, or any related URL
              </p>
            </div>

            <div className="flex justify-end gap-3">
              <Link href="/tracker">
                <Button type="button" variant="outline">
                  Cancel
                </Button>
              </Link>
              <Button type="submit" disabled={submitting || !title.trim()}>
                {submitting && (
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                )}
                Register Document
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
