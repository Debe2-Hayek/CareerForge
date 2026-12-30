import { cvVersionHandlers } from "@/lib/cv-versions-handlers";
import { authorizeCvVersions } from "@/lib/cv-versions-server";
export const { GET, POST } = cvVersionHandlers(authorizeCvVersions);
