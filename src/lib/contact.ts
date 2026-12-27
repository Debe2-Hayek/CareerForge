/** The public contact address, set in the deployment (NEXT_PUBLIC_CONTACT_EMAIL). Null until it is set or when it is not an address. */
export function resolveContactEmail(value = process.env.NEXT_PUBLIC_CONTACT_EMAIL): string | null {
  const address = value?.trim() ?? "";
  return /^[^\s@<>"?&]+@[^\s@<>"?&]+\.[a-z]{2,}$/i.test(address) && address.length <= 254 ? address : null;
}
export const contactEmail = resolveContactEmail();
