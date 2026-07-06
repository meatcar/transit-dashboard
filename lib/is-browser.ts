// Replaces Fresh's `IS_BROWSER`. True only in the hydrated client, where a
// `document` exists; false during server-side rendering.
export const IS_BROWSER = typeof document !== "undefined";
