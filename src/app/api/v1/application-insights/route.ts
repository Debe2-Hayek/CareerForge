import { insightsHandlers } from "@/lib/application-insights/handlers";
import { authorizeInsights } from "@/lib/application-insights/server";

export const { PUT, DELETE } = insightsHandlers(authorizeInsights);
