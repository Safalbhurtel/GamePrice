// Use the same price lifetime across PostgreSQL, provider requests, the worker and the browser.
export const priceMinutes = 10
export const priceSeconds = priceMinutes * 60
export const priceMs = priceSeconds * 1000
export const spotlightMs = 5000
