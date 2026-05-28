/**
 * NextAuth API Route Handler
 *
 * Maps GET and POST requests to NextAuth handlers.
 * This is the main entry point for authentication requests.
 */
import { handlers } from "@/lib/auth";

export const { GET, POST } = handlers;
