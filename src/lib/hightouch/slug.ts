/**
 * Generate a URL-safe slug from a sync name.
 * Matches the pattern Hightouch uses internally.
 */
export function generateSlug(name: string): string {
  return name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .substring(0, 100)
}

/**
 * Generate a unique slug by appending a short random suffix.
 */
export function generateUniqueSlug(name: string): string {
  const base = generateSlug(name)
  const suffix = Math.random().toString(36).substring(2, 6)
  return `${base}-${suffix}`
}
