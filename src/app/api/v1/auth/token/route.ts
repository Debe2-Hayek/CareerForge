import { tokenHandler } from "@/lib/account/token-handlers";
import { tokenProvider } from "@/lib/account/token-provider";

/** POST /api/v1/auth/token: sign-in and renewal for the phone app. See docs/TOKEN_SIGN_IN.md. */
export const POST = tokenHandler(tokenProvider);
