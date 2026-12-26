import { sendingHandlers } from "@/lib/application-agent/sending-handlers";
import { authorizeSending } from "@/lib/application-agent/sending-server";

export const { PUT } = sendingHandlers(authorizeSending);
