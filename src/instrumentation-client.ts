// Runs in the browser before anything else. The form library would try once to build code from text;
// the script rule (src/lib/security-policy.ts) forbids that and would report it, so the attempt is switched off.
import { config } from "zod/v4/core";

config({ jitless: true });
