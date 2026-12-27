import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

/** Joins class names; a later Tailwind class replaces an earlier one for the same property. */
export const cn = (...inputs: ClassValue[]) => twMerge(clsx(inputs));
