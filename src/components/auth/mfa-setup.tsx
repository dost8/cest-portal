"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { mfaVerificationSchema, type MfaVerificationData } from "@/lib/types";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Shield, Key, Copy, Check } from "lucide-react";
import { logger } from "@/lib/logger";

interface MfaSetupProps {
  secret: string;
  qrCode: string;
  onVerify: (code: string) => Promise<boolean>;
  onComplete: () => void;
}

export function MfaSetup({
  secret,
  qrCode,
  onVerify,
  onComplete,
}: MfaSetupProps) {
  const [isVerifying, setIsVerifying] = useState(false);
  const [verificationError, setVerificationError] = useState("");
  const [copiedSecret, setCopiedSecret] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<MfaVerificationData>({
    resolver: zodResolver(mfaVerificationSchema),
  });

  const onSubmit = async (data: MfaVerificationData) => {
    setIsVerifying(true);
    setVerificationError("");

    try {
      const isValid = await onVerify(data.code);
      if (isValid) {
        onComplete();
      } else {
        setVerificationError("Invalid verification code. Please try again.");
      }
    } catch {
      setVerificationError("Verification failed. Please try again.");
    } finally {
      setIsVerifying(false);
    }
  };

  const copySecret = async () => {
    try {
      await navigator.clipboard.writeText(secret);
      setCopiedSecret(true);
      setTimeout(() => setCopiedSecret(false), 2000);
    } catch {
      logger.error("Failed to copy secret");
    }
  };

  return (
    <div className="space-y-6">
      <div className="text-center">
        <Shield className="h-12 w-12 text-primary mx-auto mb-4" />
        <h2 className="text-2xl font-bold text-foreground mb-2">
          Set Up Two-Factor Authentication
        </h2>
        <p className="text-muted-foreground">
          Scan the QR code below with your authenticator app or enter the secret
          key manually.
        </p>
      </div>

      <div className="grid md:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Key className="h-5 w-5" />
              QR Code
            </CardTitle>
            <CardDescription>
              Scan this with Google Authenticator, Authy, or similar apps
            </CardDescription>
          </CardHeader>
          <CardContent className="text-center">
            <div className="bg-white p-4 rounded-lg inline-block">
              <img src={qrCode} alt="QR Code" className="w-48 h-48" />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Secret Key</CardTitle>
            <CardDescription>
              Enter this manually if you can't scan the QR code
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              <div className="rounded-lg bg-muted p-3 font-mono text-sm break-all">
                {secret}
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={copySecret}
                className="w-full"
              >
                {copiedSecret ? (
                  <>
                    <Check className="h-4 w-4 mr-2" />
                    Copied!
                  </>
                ) : (
                  <>
                    <Copy className="h-4 w-4 mr-2" />
                    Copy Secret
                  </>
                )}
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Verify Setup</CardTitle>
          <CardDescription>
            Enter the 6-digit code from your authenticator app to complete setup
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            {verificationError && (
              <Alert className="border-destructive/20 bg-destructive/5">
                <AlertDescription className="text-destructive">
                  {verificationError}
                </AlertDescription>
              </Alert>
            )}

            <div className="space-y-2">
              <Label htmlFor="verification-code">Verification Code</Label>
              <Input
                id="verification-code"
                type="text"
                placeholder="Enter your 6-digit code"
                className="text-center text-lg font-mono tracking-widest"
                maxLength={6}
                {...register("code")}
              />
              {errors.code && (
                <p className="text-xs text-destructive">
                  {errors.code.message}
                </p>
              )}
            </div>

            <Button type="submit" className="w-full" disabled={isVerifying}>
              {isVerifying ? "Verifying..." : "Verify and Enable 2FA"}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
