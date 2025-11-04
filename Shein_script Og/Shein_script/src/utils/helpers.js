/**
 * Helper utility functions
 */

/**
 * Sleep/delay function
 * @param {number} ms - Milliseconds to sleep
 */
export function delay(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}

/**
 * Generate random integer between min and max (inclusive)
 * @param {number} min 
 * @param {number} max 
 */
export function randomInt(min, max) {
    return Math.floor(Math.random() * (max - min + 1)) + min;
}

/**
 * Generate random string
 * @param {number} length 
 */
export function randomString(length = 16) {
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
    let result = '';
    for (let i = 0; i < length; i++) {
        result += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return result;
}

/**
 * Generate random choices from array
 * @param {Array} array 
 * @param {number} count 
 */
export function randomChoices(array, count) {
    const result = [];
    for (let i = 0; i < count; i++) {
        result.push(array[Math.floor(Math.random() * array.length)]);
    }
    return result;
}

/**
 * Human-like delay with random variance
 * @param {number} minMs 
 * @param {number} maxMs 
 */
export async function humanDelay(minMs, maxMs) {
    const delayMs = randomInt(minMs, maxMs);
    await delay(delayMs);
}


