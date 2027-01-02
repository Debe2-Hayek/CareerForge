import { insightsHandlers } from "@/lib/application-insights/handlers";
import { authorizeInsights } from "@/lib/application-insights/server";

export const { POST, PUT, PATCH, DELETE } = insightsHandlers(authorizeInsights);
