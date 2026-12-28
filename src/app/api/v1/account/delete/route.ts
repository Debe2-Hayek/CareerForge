import { deleteAccountHandler } from "@/lib/account/delete-handler";
import { authorizeDeletion } from "@/lib/account/delete-server";

export const POST = deleteAccountHandler(authorizeDeletion);
