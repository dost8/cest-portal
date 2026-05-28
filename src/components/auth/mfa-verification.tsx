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
import { Shield, Smartphone, AlertTriangle } from "lucide-react";

interface MfaVerificationProps {
  onVerify: (code: string) => Promise<boolean>;
  onCancel: () => void;
  email: string;
}

export function MfaVerification({
  onVerify,
  onCancel,
  email,
}: MfaVerificationProps) {
  const [isVerifying, setIsVerifying] = useState(false);
  const [verificationError, setVerificationError] = useState("");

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
      if (!isValid) {
        setVerificationError("Invalid authentication code. Please try again.");
      }
    } catch {
      setVerificationError("Verification failed. Please try again.");
    } finally {
      setIsVerifying(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="text-center">
        <Shield className="h-12 w-12 text-primary mx-auto mb-4" />
        <h2 className="text-2xl font-bold text-foreground mb-2">
          Two-Factor Authentication
        </h2>
        <p className="text-muted-foreground">
          Enter your authentication code to complete sign in for{" "}
          <strong>{email}</strong>
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Smartphone className="h-5 w-5" />
            Enter Authentication Code
          </CardTitle>
          <CardDescription>
            Enter the 6-digit code from your authenticator app
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            {verificationError && (
              <Alert className="border-destructive/20 bg-destructive/5">
                <AlertTriangle className="h-4 w-4 text-destructive" />
                <AlertDescription className="text-destructive">
                  {verificationError}
                </AlertDescription>
              </Alert>
            )}

            <div className="space-y-2">
              <Label htmlFor="verification-code">Authentication Code</Label>
              <Input
                id="verification-code"
                type="text"
                placeholder="Enter your 6-digit code"
                className="text-center text-lg font-mono tracking-widest"
                maxLength={6}
                {...register("code")}
                autoComplete="one-time-code"
              />
              {errors.code && (
                <p className="text-xs text-destructive">
                  {errors.code.message}
                </p>
              )}
            </div>

            <div className="flex flex-col gap-2">
              <Button type="submit" className="w-full" disabled={isVerifying}>
                {isVerifying ? "Verifying..." : "Verify"}
              </Button>

              <Button
                type="button"
                variant="ghost"
                className="w-full"
                onClick={onCancel}
              >
                Cancel
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <div className="text-center">
        <p className="text-xs text-muted-foreground">
          Having trouble? Contact your system administrator.
        </p>
      </div>
    </div>
  );
}
