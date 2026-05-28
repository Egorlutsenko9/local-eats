export const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.trim() || 'http://localhost:5000'

export const ENABLE_FALLBACK_MOCKS =
  ((import.meta.env.VITE_ENABLE_FALLBACK_MOCKS as string | undefined)?.trim() ?? 'false').toLowerCase() !==
  'false'

