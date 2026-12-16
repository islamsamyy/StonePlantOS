import { NextResponse } from "next/server";
import { AuthError, ForbiddenError } from "./auth";

export class BadRequestError extends Error {
  status = 400;
  constructor(message = "Bad request.") {
    super(message);
    this.name = "BadRequestError";
  }
}

/**
 * Maps thrown API route errors to consistent JSON NextResponse objects.
 * AuthError -> 401, ForbiddenError -> 403, BadRequestError -> 400, unexpected -> 500.
 */
export function handleApiError(
  err: unknown,
  fallbackMessage = "Internal server error",
  fallbackStatus = 500
): NextResponse {
  if (err instanceof AuthError) {
    return NextResponse.json({ error: err.message }, { status: 401 });
  }
  if (err instanceof ForbiddenError) {
    return NextResponse.json({ error: err.message }, { status: 403 });
  }
  if (err instanceof BadRequestError) {
    return NextResponse.json({ error: err.message }, { status: 400 });
  }
  const message = err instanceof Error ? err.message : fallbackMessage;
  return NextResponse.json({ error: message }, { status: fallbackStatus });
}
