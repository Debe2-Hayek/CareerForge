import type { ComponentType } from "react";
import type { BuilderState, PublishedState } from "@/lib/portfolio-site";

/** Type boundary for the owner's supplied JSX component (plus CareerForge's optional save hooks). */
declare const PortfolioBuilder: ComponentType<{
  initialState?: BuilderState;
  onStateChange?: (state: BuilderState) => void;
  notesCollapsed?: boolean;
  /** Which side is open first. */
  initialView?: "portfolio" | "cv";
}>;
export default PortfolioBuilder;

/** Read-only published website view of the builder's portfolio. */
export declare const PublishedPortfolio: ComponentType<{ state: PublishedState }>;

/** Read-only view of a kept version of the CV, exactly as it prints. */
export declare const SavedCV: ComponentType<{ state: BuilderState }>;
