/**
 * 🚀 Advanced Browser Pool Manager
 * Reuses browser instances for efficiency and better anti-detection
 * Implements connection pooling pattern for Puppeteer
 */

import puppeteer from 'puppeteer-extra';
import StealthPlugin from 'puppeteer-extra-plugin-stealth';
import { delay } from '../utils/helpers.js';

puppeteer.use(StealthPlugin());

class BrowserPool {
    constructor(maxSize = 3, maxAge = 30 * 60 * 1000) {
        this.maxSize = maxSize; // Maximum browsers in pool
        this.maxAge = maxAge; // Maximum browser age (30 minutes default)
        this.pool = [];
        this.activeCount = 0;
        this.cleanupInterval = null;
        
        // Start cleanup interval
        this.startCleanup();
        
        console.log(`🏊 Browser pool initialized (max: ${maxSize}, age: ${maxAge / 60000}min)`);
    }

    /**
     * Get a browser from the pool or create a new one
     */
    async acquire(headless = true) {
        console.log(`📥 Acquiring browser from pool (${this.pool.length} available, ${this.activeCount} active)...`);
        
        // Try to get a healthy browser from pool
        while (this.pool.length > 0) {
            const instance = this.pool.shift();
            
            // Check if browser is still healthy
            try {
                const pages = await instance.browser.pages();
                const age = Date.now() - instance.createdAt;
                
                // If browser is too old or unhealthy, close it
                if (age > this.maxAge || !instance.browser.isConnected()) {
                    console.log(`♻️  Browser too old (${Math.floor(age / 60000)}min) or disconnected - closing...`);
                    await this.closeBrowser(instance.browser);
                    continue;
                }
                
                // Browser is healthy, return it
                this.activeCount++;
                console.log(`✅ Reusing browser from pool (age: ${Math.floor(age / 60000)}min)`);
                return instance.browser;
            } catch (error) {
                // Browser is broken, close it
                console.log(`⚠️  Broken browser detected, closing...`);
                await this.closeBrowser(instance.browser);
                continue;
            }
        }
        
        // No healthy browser available, create new one
        console.log('🆕 Creating new browser instance...');
        const browser = await this.createBrowser(headless);
        this.activeCount++;
        
        return browser;
    }

    /**
     * Create a new browser with optimized settings
     */
    async createBrowser(headless = true) {
        const browser = await puppeteer.launch({
            headless: headless ? 'new' : false,
            args: [
                // Security & sandboxing
                '--no-sandbox',
                '--disable-setuid-sandbox',
                
                // Performance optimizations
                '--disable-dev-shm-usage',
                '--disable-gpu',
                '--disable-software-rasterizer',
                '--disable-extensions',
                
                // Anti-detection
                '--disable-blink-features=AutomationControlled',
                '--disable-features=IsolateOrigins,site-per-process',
                '--disable-web-security',
                '--disable-features=BlockInsecurePrivateNetworkRequests',
                
                // Stealth measures
                '--disable-infobars',
                '--disable-notifications',
                '--disable-default-apps',
                '--no-first-run',
                '--no-default-browser-check',
                '--disable-background-timer-throttling',
                '--disable-backgrounding-occluded-windows',
                '--disable-renderer-backgrounding',
                
                // Window settings
                '--window-size=1920,1080',
                '--start-maximized',
                
                // Memory optimization
                '--single-process',
                '--disable-background-networking'
            ],
            defaultViewport: { width: 1920, height: 1080 },
            ignoreHTTPSErrors: true,
            protocolTimeout: 180000,
            slowMo: 0,
            ignoreDefaultArgs: ['--enable-automation'],
            pipe: true
        });

        console.log(`✅ New browser created (PID: ${browser.process()?.pid})`);
        return browser;
    }

    /**
     * Return a browser to the pool
     */
    async release(browser) {
        try {
            this.activeCount = Math.max(0, this.activeCount - 1);
            
            // Check if browser is still healthy
            if (!browser || !browser.isConnected()) {
                console.log('⚠️  Cannot release - browser is disconnected');
                return;
            }

            // Check pool size
            if (this.pool.length >= this.maxSize) {
                console.log(`🚫 Pool full (${this.pool.length}/${this.maxSize}) - closing browser instead of pooling`);
                await this.closeBrowser(browser);
                return;
            }

            // Close all pages except the first one (clean slate)
            const pages = await browser.pages();
            for (let i = 1; i < pages.length; i++) {
                await pages[i].close().catch(() => {});
            }

            // Navigate first page to blank to clear state
            if (pages[0]) {
                await pages[0].goto('about:blank').catch(() => {});
            }

            // Add to pool
            this.pool.push({
                browser,
                createdAt: Date.now(),
                releasedAt: Date.now()
            });

            console.log(`♻️  Browser returned to pool (${this.pool.length} available, ${this.activeCount} active)`);
        } catch (error) {
            console.log(`⚠️  Error releasing browser: ${error.message}`);
            await this.closeBrowser(browser);
        }
    }

    /**
     * Safely close a browser
     */
    async closeBrowser(browser) {
        try {
            if (browser && browser.isConnected()) {
                await browser.close();
            }
        } catch (error) {
            // Ignore close errors
        }
    }

    /**
     * Start automatic cleanup of old browsers
     */
    startCleanup() {
        // Run cleanup every 5 minutes
        this.cleanupInterval = setInterval(async () => {
            await this.cleanup();
        }, 5 * 60 * 1000);
    }

    /**
     * Clean up old browsers from pool
     */
    async cleanup() {
        const now = Date.now();
        const beforeCount = this.pool.length;
        
        const healthyInstances = [];
        
        for (const instance of this.pool) {
            const age = now - instance.createdAt;
            
            // Check if browser is too old
            if (age > this.maxAge) {
                console.log(`♻️  Removing old browser (age: ${Math.floor(age / 60000)}min)`);
                await this.closeBrowser(instance.browser);
                continue;
            }
            
            // Check if browser is still connected
            try {
                if (instance.browser.isConnected()) {
                    healthyInstances.push(instance);
                } else {
                    console.log(`♻️  Removing disconnected browser`);
                    await this.closeBrowser(instance.browser);
                }
            } catch (error) {
                await this.closeBrowser(instance.browser);
            }
        }
        
        this.pool = healthyInstances;
        
        const removed = beforeCount - this.pool.length;
        if (removed > 0) {
            console.log(`🧹 Cleanup: Removed ${removed} browsers (${this.pool.length} remaining)`);
        }
    }

    /**
     * Destroy all browsers and stop cleanup
     */
    async destroy() {
        console.log('🛑 Destroying browser pool...');
        
        // Stop cleanup interval
        if (this.cleanupInterval) {
            clearInterval(this.cleanupInterval);
            this.cleanupInterval = null;
        }
        
        // Close all pooled browsers
        for (const instance of this.pool) {
            await this.closeBrowser(instance.browser);
        }
        
        this.pool = [];
        this.activeCount = 0;
        
        console.log('✅ Browser pool destroyed');
    }

    /**
     * Get pool statistics
     */
    getStats() {
        return {
            pooled: this.pool.length,
            active: this.activeCount,
            maxSize: this.maxSize,
            maxAge: this.maxAge
        };
    }
}

// Global browser pool instance (singleton)
let globalPool = null;

/**
 * Get the global browser pool instance
 */
export function getBrowserPool() {
    if (!globalPool) {
        globalPool = new BrowserPool(3, 30 * 60 * 1000); // 3 browsers, 30 min max age
    }
    return globalPool;
}

/**
 * Destroy the global browser pool
 */
export async function destroyBrowserPool() {
    if (globalPool) {
        await globalPool.destroy();
        globalPool = null;
    }
}

export { BrowserPool };

