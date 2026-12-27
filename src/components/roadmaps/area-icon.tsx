import { AppIcon, type IconName } from "../app-icons";
import type { RoadmapArea } from "@/lib/roadmaps/schema";

const icons: Record<RoadmapArea, IconName> = {
  web: "portfolio", programming: "code", data: "database", ai: "brain", cloud: "cloud", security: "shield",
  mobile: "mobile", design: "design", product: "compass", cs: "cpu", games: "games"
};

export const AreaIcon = ({ area }: { area: RoadmapArea }) => <AppIcon name={icons[area]} />;
