/**
 * Instagram Cookie Manager
 * Handles saving and loading Instagram cookies in a clean, organized format
 * Port of: instagram_cookie_manager.py
 */

import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

/**
 * Save Instagram cookies in a clean format with username identification
 * 
 * Format:
 * {
 *   "accounts": {
 *     "username1": {
 *       "cookies": { "sessionid": "value1", ... },
 *       "timestamp": "2023-01-01T00:00:00"
 *     }
 *   }
 * }
 */
export async function saveInstagramCookies(username, cookies, filename = 'instagram_cookies.json') {
    try {
        // Save to data/cookies directory
        const dataDir = path.join(__dirname, '..', '..', 'data', 'cookies');
        await fs.mkdir(dataDir, { recursive: true });
        
        const cookieFilePath = path.join(dataDir, filename);
        
        // Load existing data if file exists
        let accountsData = {};
        try {
            const existingData = await fs.readFile(cookieFilePath, 'utf-8');
            const data = JSON.parse(existingData);
            accountsData = data.accounts || {};
        } catch (err) {
            // File doesn't exist or corrupted, start fresh
            accountsData = {};
        }
        
        // Save all cookies, but highlight essential ones
        const essentialCookies = {};
        const allCookies = {};
        const essentialCookieNames = ['sessionid', 'csrftoken', 'ds_user_id', 'ig_did', 'mid'];
        
        // Save all cookies
        for (const [name, value] of Object.entries(cookies)) {
            allCookies[name] = value;
            // Also track essential cookies specifically
            if (essentialCookieNames.includes(name.toLowerCase())) {
                essentialCookies[name] = value;
            }
        }
        
        // If we're missing essential cookies, log a warning
        const missingEssentials = essentialCookieNames.filter(name => !cookies[name]);
        if (missingEssentials.length > 0) {
            console.log(`⚠️  Missing essential cookies: ${missingEssentials.join(', ')}`);
            console.log('💡 This may affect authorization. All available cookies will be saved.');
        }
        
        // Add account data
        accountsData[username] = {
            cookies: allCookies,
            timestamp: new Date().toISOString(),
            essential_cookies_count: Object.keys(essentialCookies).length
        };
        
        // Save to file
        const dataToSave = {
            accounts: accountsData
        };
        
        await fs.writeFile(cookieFilePath, JSON.stringify(dataToSave, null, 2), 'utf-8');
        
        console.log(`✅ Cookies saved for account '${username}' to ${filename}`);
        return true;
    } catch (error) {
        console.log(`❌ Failed to save cookies: ${error.message}`);
        return false;
    }
}

/**
 * Load Instagram cookies for a specific username or the first available account
 */
export async function loadInstagramCookies(username = null, filename = 'instagram_cookies.json') {
    try {
        // Load from data/cookies directory
        const cookieFilePath = path.join(__dirname, '..', '..', 'data', 'cookies', filename);
        
        const fileContent = await fs.readFile(cookieFilePath, 'utf-8');
        const data = JSON.parse(fileContent);
        
        const accounts = data.accounts || {};
        
        // If username specified, load that account
        if (username && accounts[username]) {
            return accounts[username].cookies;
        }
        
        // If no username specified, return the first account
        const accountKeys = Object.keys(accounts);
        if (accountKeys.length > 0) {
            const firstUsername = accountKeys[0];
            console.log(`ℹ️  Loading cookies for account '${firstUsername}'`);
            return accounts[firstUsername].cookies;
        }
        
        console.log(`❌ No accounts found in ${filename}`);
        return null;
    } catch (error) {
        console.log(`❌ Error loading cookies: ${error.message}`);
        return null;
    }
}

/**
 * List all Instagram accounts in the cookie file
 */
export async function listInstagramAccounts(filename = 'instagram_cookies.json') {
    try {
        // List from data/cookies directory
        const cookieFilePath = path.join(__dirname, '..', '..', 'data', 'cookies', filename);
        
        const fileContent = await fs.readFile(cookieFilePath, 'utf-8');
        const data = JSON.parse(fileContent);
        
        const accounts = data.accounts || {};
        return Object.keys(accounts);
    } catch (error) {
        console.log(`❌ Error listing accounts: ${error.message}`);
        return [];
    }
}

/**
 * Delete a specific Instagram account from the cookie file
 */
export async function deleteInstagramAccount(username, filename = 'instagram_cookies.json') {
    try {
        // Delete from data/cookies directory
        const cookieFilePath = path.join(__dirname, '..', '..', 'data', 'cookies', filename);
        
        const fileContent = await fs.readFile(cookieFilePath, 'utf-8');
        const data = JSON.parse(fileContent);
        
        const accounts = data.accounts || {};
        if (accounts[username]) {
            delete accounts[username];
            data.accounts = accounts;
            
            await fs.writeFile(cookieFilePath, JSON.stringify(data, null, 2), 'utf-8');
            
            console.log(`✅ Account '${username}' deleted from ${filename}`);
            return true;
        } else {
            console.log(`❌ Account '${username}' not found in ${filename}`);
            return false;
        }
    } catch (error) {
        console.log(`❌ Error deleting account: ${error.message}`);
        return false;
    }
}

// For backward compatibility
export function loadInstagramCookiesFromFile(filename = 'instagram_cookies.json') {
    return loadInstagramCookies(null, filename);
}


