/**
 * 🚀 ENHANCED Combined Instagram Automation with Puppeteer
 * Complete rewrite with advanced techniques for maximum reliability
 * 
 * Key Improvements:
 * - XPath support for text-based element finding
 * - Multiple selector strategies with fallbacks
 * - Advanced element detection and waiting
 * - JavaScript click fallbacks
 * - Better stealth measures
 * - Improved error handling
 * - Performance optimizations
 * - Comprehensive consent handling
 * 
 * Port of: combined_instagram_automation.py (Python Playwright + Selenium)
 * Enhanced for: Maximum speed, reliability, and error-free execution
 */

import puppeteer from 'puppeteer-extra';
import StealthPlugin from 'puppeteer-extra-plugin-stealth';
import { authenticator } from 'otplib';
import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';
import { delay, randomInt, humanDelay } from '../utils/helpers.js';
import { saveInstagramCookies } from './CookieManager.js';
import { getBrowserPool } from './BrowserPool.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Use stealth plugin to avoid detection
puppeteer.use(StealthPlugin());

// Define data directories
const JSON_DATA_DIR = path.join(__dirname, '..', '..', 'data', 'json');
const SCREENSHOT_DIR = path.join(__dirname, '..', '..', 'data', 'screenshots');

export class CombinedInstagramAutomation {
    constructor(headless = true, useBrowserPool = true) {
        this.headless = headless;
        this.browser = null;
        this.page = null;
        this.useBrowserPool = useBrowserPool; // Enable browser pooling by default

        // Realistic user agents - Expanded pool for better randomization (2024/2025 versions)
        this.userAgents = [
            // Chrome on Windows
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/119.0.0.0 Safari/537.36',
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/121.0.0.0 Safari/537.36',
            'Mozilla/5.0 (Windows NT 11.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
            // Chrome on macOS
            'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
            'Mozilla/5.0 (Macintosh; Intel Mac OS X 13_5_1) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
            'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/119.0.0.0 Safari/537.36',
            // Chrome on Linux
            'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
            'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/119.0.0.0 Safari/537.36',
            // Edge on Windows
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36 Edg/120.0.0.0',
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/119.0.0.0 Safari/537.36 Edg/119.0.0.0'
        ];
        
        // Store session-specific random values for consistency within a session
        this.sessionConfig = null;
        this.isPooledBrowser = false; // Track if browser is from pool

        // 🚀 SMART SELECTOR LEARNING - Remember what worked!
        this.successfulSelectors = {
            usernameField: null,
            passwordField: null,
            loginButton: null,
            twoFAInput: null,
            confirmButton: null,
            creatorButton: null,
            nextButton: null,
            categoryInput: null
        };

        // Create directories
        this._createDirectories();
    }

    async _createDirectories() {
        await fs.mkdir(JSON_DATA_DIR, { recursive: true });
        await fs.mkdir(SCREENSHOT_DIR, { recursive: true });
    }

    /**
     * Save error screenshot for debugging (only called on errors)
     */
    async saveErrorScreenshot(page, errorContext = 'unknown') {
        try {
            const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
            const filename = `error-${errorContext}-${timestamp}.png`;
            const filepath = path.join(SCREENSHOT_DIR, filename);
            await page.screenshot({ path: filepath, fullPage: true });
            console.log(`📸 Error screenshot saved: ${filepath}`);
            return filepath;
        } catch (err) {
            console.log(`⚠️  Failed to save error screenshot: ${err.message}`);
            return null;
        }
    }

    getRandomUserAgent() {
        return this.userAgents[randomInt(0, this.userAgents.length - 1)];
    }

    getRandomViewport() {
        const viewports = [
            // Most common desktop resolutions (2024)
            { width: 1920, height: 1080 },
            { width: 1366, height: 768 },
            { width: 1536, height: 864 },
            { width: 1440, height: 900 },
            { width: 1600, height: 900 },
            { width: 1280, height: 720 },
            { width: 1920, height: 1200 },
            { width: 2560, height: 1440 },
            { width: 1680, height: 1050 }
        ];
        return viewports[randomInt(0, viewports.length - 1)];
    }
    
    /**
     * Get random Accept-Language header (varies per session)
     */
    getRandomLanguage() {
        const languages = [
            'en-US,en;q=0.9',
            'en-US,en;q=0.9,es;q=0.8',
            'en-GB,en;q=0.9',
            'en-US,en;q=0.9,fr;q=0.8'
        ];
        return languages[randomInt(0, languages.length - 1)];
    }
    
    /**
     * Get randomized delay multiplier (varies per session to avoid patterns)
     */
    getDelayMultiplier() {
        // Random multiplier between 0.8 and 1.2 to vary delays slightly
        return 0.8 + Math.random() * 0.4;
    }

    log(message) {
        console.log(message);
    }

    async setupBrowser() {
        console.log('🔧 Setting up optimized Puppeteer browser...');

        try {
            // Initialize session config once per browser setup (for consistency within session)
            this.sessionConfig = {
                userAgent: this.getRandomUserAgent(),
                viewport: this.getRandomViewport(),
                language: this.getRandomLanguage(),
                delayMultiplier: this.getDelayMultiplier(),
                platform: Math.random() > 0.5 ? 'Win32' : 'MacIntel',
                timezone: Math.random() > 0.5 ? 'America/New_York' : 'America/Los_Angeles'
            };
            
            console.log(`📱 Using user agent: ${this.sessionConfig.userAgent.substring(0, 50)}...`);
            console.log(`🖥️  Using viewport: ${this.sessionConfig.viewport.width}x${this.sessionConfig.viewport.height}`);
            console.log(`🌐 Using language: ${this.sessionConfig.language}`);
            console.log(`⏱️  Delay multiplier: ${this.sessionConfig.delayMultiplier.toFixed(2)}`);

            // Try to get browser from pool (if enabled)
            if (this.useBrowserPool) {
                try {
                    const pool = getBrowserPool();
                    this.browser = await pool.acquire(this.headless);
                    this.isPooledBrowser = true;
                    console.log('🏊 Using browser from pool');
                } catch (poolError) {
                    console.log(`⚠️  Pool error, creating new browser: ${poolError.message}`);
                    this.useBrowserPool = false; // Disable pool for this instance
                }
            }

            // If not using pool or pool failed, launch new browser
            if (!this.browser) {
                this.browser = await puppeteer.launch({
                    headless: this.headless ? 'new' : false,
                    args: [
                        // Security & sandboxing (required for most environments)
                        '--no-sandbox',
                        '--disable-setuid-sandbox',
                        
                        // Performance optimizations
                        '--disable-dev-shm-usage',
                        '--disable-gpu',
                        '--disable-software-rasterizer',
                        '--disable-extensions',
                        
                        // Anti-detection (critical for Instagram)
                        '--disable-blink-features=AutomationControlled',
                        '--disable-features=IsolateOrigins,site-per-process',
                        '--disable-web-security',
                        '--disable-features=BlockInsecurePrivateNetworkRequests',
                        
                        // Additional stealth measures
                        '--disable-infobars',
                        '--disable-notifications',
                        '--disable-default-apps',
                        '--no-first-run',
                        '--no-default-browser-check',
                        '--disable-background-timer-throttling',
                        '--disable-backgrounding-occluded-windows',
                        '--disable-renderer-backgrounding',
                        
                        // Window settings
                        `--window-size=${this.sessionConfig.viewport.width},${this.sessionConfig.viewport.height}`,
                        '--start-maximized',
                        
                        // Memory optimization
                        '--single-process',
                        '--disable-background-networking'
                    ],
                    defaultViewport: this.sessionConfig.viewport,
                    ignoreHTTPSErrors: true,
                    protocolTimeout: 180000, // 3 minutes
                    slowMo: 0, // No slow motion for maximum speed
                    
                    // Additional optimizations
                    ignoreDefaultArgs: ['--enable-automation'],
                    pipe: true // Use pipe for better performance
                });
            }

            // Create page
            this.page = await this.browser.newPage();

            // 🚀 OPTIMIZATION: Block unnecessary resources for 2-3x faster page loads
            await this.page.setRequestInterception(true);
            this.page.on('request', (request) => {
                const resourceType = request.resourceType();
                // Block images, fonts, and other heavy resources (Instagram still works!)
                if (['image', 'font', 'media', 'manifest', 'other'].includes(resourceType)) {
                    request.abort();
                } else {
                    request.continue();
                }
            });

            // Optimal timeouts (not too short, not too long)
            this.page.setDefaultTimeout(45000); // 45 seconds (optimized from 60)
            this.page.setDefaultNavigationTimeout(45000);

            // Set user agent
            await this.page.setUserAgent(this.sessionConfig.userAgent);
            
            // Set timezone (randomized per session)
            await this.page.emulateTimezone(this.sessionConfig.timezone);

            // Set extra HTTP headers (with randomized language)
            await this.page.setExtraHTTPHeaders({
                'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8',
                'Accept-Language': this.sessionConfig.language,
                'Accept-Encoding': 'gzip, deflate, br',
                'Connection': 'keep-alive',
                'Upgrade-Insecure-Requests': '1',
                'Sec-Fetch-Dest': 'document',
                'Sec-Fetch-Mode': 'navigate',
                'Sec-Fetch-Site': 'none',
                'Sec-Fetch-User': '?1',
                'Cache-Control': 'max-age=0'
            });

            // 🛡️ ENHANCED: Advanced stealth measures (2024/2025 best practices)
            // Capture platform for use in evaluateOnNewDocument
            const sessionPlatform = this.sessionConfig.platform;
            const sessionLanguage = this.sessionConfig.language;
            
            await this.page.evaluateOnNewDocument((platform, language) => {
                // Override webdriver detection
                Object.defineProperty(navigator, 'webdriver', {
                    get: () => undefined,
                });

                // Override automation flags
                delete navigator.__proto__.webdriver;

                // Override plugins (make it look like a real browser with realistic plugins)
                Object.defineProperty(navigator, 'plugins', {
                    get: () => {
                        const pluginArray = [
                            { name: 'Chrome PDF Plugin', filename: 'internal-pdf-viewer', description: 'Portable Document Format' },
                            { name: 'Chrome PDF Viewer', filename: 'mhjfbmdgcfjbbpaeojofohoefgiehjai', description: '' },
                            { name: 'Native Client', filename: 'internal-nacl-plugin', description: '' }
                        ];
                        return pluginArray;
                    },
                });

                // Override languages (use session-specific)
                const languages = language.split(',').map(l => l.split(';')[0].trim());
                Object.defineProperty(navigator, 'languages', {
                    get: () => languages,
                });

                // Override chrome object (critical for detection)
                window.chrome = {
                    runtime: {},
                    loadTimes: function() {},
                    csi: function() {},
                    app: {
                        isInstalled: false,
                        InstallState: { DISABLED: 'disabled', INSTALLED: 'installed', NOT_INSTALLED: 'not_installed' },
                        RunningState: { CANNOT_RUN: 'cannot_run', READY_TO_RUN: 'ready_to_run', RUNNING: 'running' }
                    }
                };

                // Override permissions
                const originalQuery = window.navigator.permissions.query;
                window.navigator.permissions.query = (parameters) => (
                    parameters.name === 'notifications' ?
                        Promise.resolve({ state: Notification.permission }) :
                        originalQuery(parameters)
                );

                // Override platform (randomized per session)
                Object.defineProperty(navigator, 'platform', {
                    get: () => platform,
                });

                // Override vendor
                Object.defineProperty(navigator, 'vendor', {
                    get: () => 'Google Inc.',
                });

                // Override connection (make it look like real network)
                Object.defineProperty(navigator, 'connection', {
                    get: () => ({
                        effectiveType: '4g',
                        rtt: 50,
                        downlink: 10,
                        saveData: false
                    })
                });

                // Override hardwareConcurrency (make it realistic)
                Object.defineProperty(navigator, 'hardwareConcurrency', {
                    get: () => 4
                });

                // Override deviceMemory
                Object.defineProperty(navigator, 'deviceMemory', {
                    get: () => 8
                });

                // 🎯 ADVANCED: Canvas fingerprinting protection
                const originalToDataURL = HTMLCanvasElement.prototype.toDataURL;
                const originalToBlob = HTMLCanvasElement.prototype.toBlob;
                const originalGetImageData = CanvasRenderingContext2D.prototype.getImageData;
                
                // Add small noise to canvas operations
                const addCanvasNoise = (imageData) => {
                    const data = imageData.data;
                    for (let i = 0; i < data.length; i += 4) {
                        // Add minimal random noise (±1-2) that's imperceptible but changes fingerprint
                        const noise = Math.random() > 0.5 ? 1 : -1;
                        data[i] = Math.min(255, Math.max(0, data[i] + noise));
                        data[i + 1] = Math.min(255, Math.max(0, data[i + 1] + noise));
                        data[i + 2] = Math.min(255, Math.max(0, data[i + 2] + noise));
                    }
                    return imageData;
                };

                CanvasRenderingContext2D.prototype.getImageData = function(...args) {
                    const imageData = originalGetImageData.apply(this, args);
                    return addCanvasNoise(imageData);
                };

                // 🎯 ADVANCED: WebGL fingerprinting protection
                const getParameter = WebGLRenderingContext.prototype.getParameter;
                WebGLRenderingContext.prototype.getParameter = function(parameter) {
                    // Randomize WebGL parameters slightly
                    if (parameter === 37445) { // UNMASKED_VENDOR_WEBGL
                        return 'Intel Inc.';
                    }
                    if (parameter === 37446) { // UNMASKED_RENDERER_WEBGL
                        return 'Intel Iris OpenGL Engine';
                    }
                    return getParameter.apply(this, arguments);
                };

                // 🎯 ADVANCED: AudioContext fingerprinting protection
                const AudioContext = window.AudioContext || window.webkitAudioContext;
                if (AudioContext) {
                    const originalCreateOscillator = AudioContext.prototype.createOscillator;
                    AudioContext.prototype.createOscillator = function() {
                        const oscillator = originalCreateOscillator.apply(this, arguments);
                        const originalStart = oscillator.start;
                        oscillator.start = function(...args) {
                            // Add tiny random frequency shift
                            if (oscillator.frequency) {
                                oscillator.frequency.value += Math.random() * 0.0001;
                            }
                            return originalStart.apply(this, args);
                        };
                        return oscillator;
                    };
                }

                // 🎯 ADVANCED: Battery API blocking (used for fingerprinting)
                if (navigator.getBattery) {
                    navigator.getBattery = undefined;
                }

                // 🎯 ADVANCED: Media device enumeration noise
                if (navigator.mediaDevices && navigator.mediaDevices.enumerateDevices) {
                    const originalEnumerateDevices = navigator.mediaDevices.enumerateDevices;
                    navigator.mediaDevices.enumerateDevices = function() {
                        return originalEnumerateDevices.apply(this, arguments).then(devices => {
                            // Return realistic but slightly randomized device list
                            return devices.map(device => ({
                                ...device,
                                deviceId: device.deviceId.substring(0, 20) + Math.random().toString(36).substring(2, 15)
                            }));
                        });
                    };
                }

                // 🎯 ADVANCED: Modernizr/feature detection protection
                Object.defineProperty(navigator, 'maxTouchPoints', {
                    get: () => 0 // Desktop device
                });

                // 🎯 ADVANCED: Screen resolution consistency
                Object.defineProperty(screen, 'availWidth', {
                    get: () => window.screen.width
                });
                Object.defineProperty(screen, 'availHeight', {
                    get: () => window.screen.height - 40 // Taskbar height
                });
            }, sessionPlatform, sessionLanguage);

            // 🚨 IMPORTANT: Add error handlers to prevent crashes
            this.page.on('error', error => {
                console.log('❌ Page crashed:', error.message);
            });

            // Filter out CSP errors and other harmless errors
            this.page.on('pageerror', error => {
                const errorMsg = error.message || String(error);
                // Ignore CSP errors (they're harmless noise from Instagram)
                if (errorMsg.includes('Content Security Policy') || 
                    errorMsg.includes('unsafe-eval') ||
                    errorMsg.includes('Refused to evaluate')) {
                    return; // Skip CSP errors
                }
                console.log('⚠️  Page error:', errorMsg);
            });

            // Handle failed requests gracefully (only log critical ones)
            this.page.on('requestfailed', request => {
                const resourceType = request.resourceType();
                const url = request.url();
                // Only log critical failures (not images, fonts, media, manifests, icons)
                if (!['image', 'font', 'media', 'manifest', 'other'].includes(resourceType) &&
                    !url.includes('.png') && !url.includes('.jpg') && !url.includes('.ico') &&
                    !url.includes('manifest.json')) {
                    console.log(`⚠️  Request failed: ${url} - ${request.failure().errorText}`);
                }
            });

            console.log('✅ Advanced Puppeteer browser setup successfully');
            return true;
        } catch (error) {
            console.log(`❌ Failed to setup browser: ${error.message}`);
            return false;
        }
    }

    async cleanup() {
        console.log('🧹 Cleaning up browser resources...');
        try {
            if (this.page) {
                await this.page.close().catch(() => {});
                this.page = null;
            }
            
            if (this.browser) {
                // If browser is from pool, return it; otherwise close it
                if (this.useBrowserPool && this.isPooledBrowser) {
                    console.log('♻️  Returning browser to pool...');
                    const pool = getBrowserPool();
                    await pool.release(this.browser);
                } else {
                    await this.browser.close().catch(() => {});
                }
                this.browser = null;
            }
            
            console.log('✅ Browser resources cleaned up successfully');
        } catch (error) {
            console.log(`⚠️  Error during cleanup: ${error.message}`);
        }
    }

    /**
     * 🚀 NEW: Retry mechanism for flaky operations (2024 best practice)
     * Automatically retries failed operations with exponential backoff
     */
    async retryOperation(operation, maxRetries = 3, operationName = 'operation') {
        for (let attempt = 1; attempt <= maxRetries; attempt++) {
            try {
                return await operation();
            } catch (error) {
                if (attempt === maxRetries) {
                    console.log(`❌ ${operationName} failed after ${maxRetries} attempts: ${error.message}`);
                    throw error;
                }
                
                const waitTime = Math.min(1000 * Math.pow(2, attempt - 1), 5000); // Exponential backoff (max 5s)
                console.log(`⚠️  ${operationName} attempt ${attempt} failed, retrying in ${waitTime}ms...`);
                await delay(waitTime);
            }
        }
    }

    /**
     * 🚀 OPTIMIZED: Safe page navigation with retry logic
     * Using 'domcontentloaded' instead of 'networkidle2' for 3-5x faster navigation
     */
    async safeGoto(url, options = {}) {
        return await this.retryOperation(async () => {
            return await this.page.goto(url, {
                waitUntil: 'domcontentloaded', // ⚡ MUCH FASTER than networkidle2!
                timeout: 30000, // Reduced from 45s
                ...options
            });
        }, 2, `Navigation to ${url.substring(0, 50)}`);
    }

    /**
     * 🚀 NEW: Safe element interaction with retry
     */
    async safeClick(selector, options = {}) {
        return await this.retryOperation(async () => {
            return await this.clickElement(selector, options);
        }, 2, `Click on ${typeof selector === 'string' ? selector.substring(0, 30) : 'element'}`);
    }

    async humanLikeDelay(minDelay = 500, maxDelay = 1500) {
        // Smart delay with session-specific multiplier for unpredictability
        const baseDelay = randomInt(minDelay, maxDelay);
        const adjustedDelay = Math.floor(baseDelay * (this.sessionConfig?.delayMultiplier || 1));
        await delay(adjustedDelay);
    }

    /**
     * 🎯 HUMAN-LIKE: Simulate realistic mouse movement to element
     */
    async moveMouseToElement(element) {
        try {
            const box = await element.boundingBox();
            if (!box) return;

            // Get current mouse position (start from random position for first move)
            const currentPos = await this.page.evaluate(() => {
                return { x: window.innerWidth / 2, y: window.innerHeight / 2 };
            });

            // Calculate target with small random offset (humans don't click exact center)
            const targetX = box.x + box.width / 2 + randomInt(-5, 5);
            const targetY = box.y + box.height / 2 + randomInt(-5, 5);

            // Move mouse in curved path (more human-like)
            const steps = randomInt(10, 20);
            for (let i = 0; i <= steps; i++) {
                const progress = i / steps;
                // Ease-in-out curve
                const easedProgress = progress < 0.5 
                    ? 2 * progress * progress 
                    : 1 - Math.pow(-2 * progress + 2, 2) / 2;
                
                const x = currentPos.x + (targetX - currentPos.x) * easedProgress;
                const y = currentPos.y + (targetY - currentPos.y) * easedProgress;
                
                await this.page.mouse.move(x, y);
                await delay(randomInt(5, 15)); // Small delay between moves
            }
        } catch (error) {
            // Mouse movement is optional, continue without it
        }
    }

    /**
     * 🎯 HUMAN-LIKE: Realistic typing with natural patterns
     */
    async humanLikeTyping(selector, text) {
        try {
            // Move mouse to element first (human behavior)
            const element = await this.page.$(selector);
            if (element) {
                await this.moveMouseToElement(element);
                await this.humanLikeDelay(200, 400);
            }

            // Click the element
            await this.clickElement(selector);
            await this.humanLikeDelay(300, 600);

            // Clear existing text
            await this.page.evaluate((sel) => {
                const el = document.querySelector(sel);
                if (el) el.value = '';
            }, selector);

            // Type with realistic patterns
            for (let i = 0; i < text.length; i++) {
                const char = text[i];
                
                // Occasional typo simulation (5% chance)
                if (Math.random() < 0.05 && i < text.length - 1) {
                    const wrongChar = String.fromCharCode(char.charCodeAt(0) + 1);
                    await this.page.keyboard.type(wrongChar);
                    await delay(randomInt(100, 200));
                    await this.page.keyboard.press('Backspace');
                    await delay(randomInt(50, 150));
                }

                // Type character
                await this.page.keyboard.type(char);
                
                // Variable typing speed (faster for common words, slower for complex)
                let typingDelay;
                if (char === ' ') {
                    typingDelay = randomInt(100, 200); // Pause at spaces
                } else if (/[A-Z]/.test(char)) {
                    typingDelay = randomInt(80, 150); // Slower for capitals
                } else if (/[0-9]/.test(char)) {
                    typingDelay = randomInt(120, 200); // Slower for numbers
                } else {
                    typingDelay = randomInt(50, 120); // Normal speed
                }
                
                await delay(typingDelay);
            }

            // Small pause after typing (human behavior)
            await this.humanLikeDelay(200, 500);
        } catch (error) {
            console.log(`⚠️  Error in humanLikeTyping: ${error.message}`);
            throw error;
        }
    }

    /**
     * 🎯 HUMAN-LIKE: Realistic scrolling behavior
     */
    async humanLikeScroll(direction = 'down', distance = null) {
        try {
            const scrollDistance = distance || randomInt(200, 600);
            const steps = randomInt(5, 10);
            const stepDistance = scrollDistance / steps;

            for (let i = 0; i < steps; i++) {
                await this.page.evaluate((step, dir) => {
                    window.scrollBy(0, dir === 'down' ? step : -step);
                }, stepDistance, direction);
                
                await delay(randomInt(50, 150));
            }

            // Pause after scroll (human behavior)
            await this.humanLikeDelay(300, 700);
        } catch (error) {
            // Scroll is optional
        }
    }

    /**
     * 🎯 SMART WAITING: Wait for selector with intelligent fallback
     * Combines fast element detection with patience for slow pages
     */
    async smartWaitForSelector(selector, options = {}) {
        const {
            timeout = 15000,
            visible = true,
            hidden = false,
            polling = 100 // Check every 100ms
        } = options;

        const startTime = Date.now();

        while (Date.now() - startTime < timeout) {
            try {
                // Try to find element
                let element;
                if (selector.startsWith('//')) {
                    const elements = await this.page.$x(selector);
                    element = elements[0];
                } else {
                    element = await this.page.$(selector);
                }

                if (element) {
                    // Check visibility if required
                    if (visible) {
                        const isVisible = await element.evaluate(el => {
                            const rect = el.getBoundingClientRect();
                            const style = window.getComputedStyle(el);
                            return rect.width > 0 && rect.height > 0 && 
                                   style.visibility !== 'hidden' && 
                                   style.display !== 'none';
                        });
                        
                        if (isVisible) return element;
                    } else if (hidden) {
                        const isHidden = await element.evaluate(el => {
                            const style = window.getComputedStyle(el);
                            return style.visibility === 'hidden' || style.display === 'none';
                        });
                        
                        if (isHidden) return element;
                    } else {
                        return element;
                    }
                }

                // Wait before next poll
                await delay(polling);
            } catch (error) {
                // Continue polling
                await delay(polling);
            }
        }

        throw new Error(`Timeout waiting for selector: ${selector.substring(0, 50)}`);
    }

    /**
     * 🚀 ENHANCED: Advanced element finder with SMART PRIORITIZATION
     * Remembers successful selectors and tries them first!
     */
    async findElement(selectors, options = {}) {
        const {
            timeout = 10000, // ⚡ Reduced default from 15s to 10s
            visible = true,
            returnAll = false,
            selectorKey = null // Key to remember successful selector
        } = options;

        if (!Array.isArray(selectors)) {
            selectors = [selectors];
        }

        // 🎯 SMART: If we know what worked before, try it FIRST!
        if (selectorKey && this.successfulSelectors[selectorKey]) {
            const lastSuccessful = this.successfulSelectors[selectorKey];
            // Move successful selector to front of array
            const index = selectors.indexOf(lastSuccessful);
            if (index > 0) {
                selectors.splice(index, 1);
                selectors.unshift(lastSuccessful);
                this.log(`🎯 Prioritizing last successful selector for ${selectorKey}`);
            }
        }

        this.log(`🔍 Finding element (${selectors.length} selectors)...`);

        const startTime = Date.now();
        const elements = [];

        while (Date.now() - startTime < timeout) {
            for (const selector of selectors) {
                try {
                    let foundElements = [];

                    // Strategy 1: XPath (starts with //)
                    if (selector.startsWith('//')) {
                        foundElements = await this.page.$x(selector);
                    }
                    // Strategy 2: CSS selector
                    else {
                        const element = await this.page.$(selector);
                        if (element) foundElements = [element];
                    }

                    // Check visibility if required
                    if (foundElements.length > 0 && visible) {
                        const visibleElements = [];
                        for (const el of foundElements) {
                            const isVisible = await el.evaluate(elem => {
                                if (!elem) return false;
                                const rect = elem.getBoundingClientRect();
                                const style = window.getComputedStyle(elem);
                                return rect.width > 0 && 
                                       rect.height > 0 && 
                                       style.visibility !== 'hidden' && 
                                       style.display !== 'none' &&
                                       style.opacity !== '0';
                            });
                            if (isVisible) visibleElements.push(el);
                        }
                        foundElements = visibleElements;
                    }

                    if (foundElements.length > 0) {
                        // 🎯 LEARN: Remember what worked!
                        if (selectorKey) {
                            this.successfulSelectors[selectorKey] = selector;
                        }
                        
                        this.log(`✅ Found ${foundElements.length} element(s) with: ${selector.substring(0, 60)}...`);
                        if (returnAll) {
                            elements.push(...foundElements);
                        } else {
                            return foundElements[0];
                        }
                    }
                } catch (err) {
                    // Continue to next selector
                    continue;
                }
            }

            if (returnAll && elements.length > 0) {
                return elements;
            }

            // ⚡ FASTEST: Minimal delay for performance
            await delay(100);
        }

        if (returnAll) {
            return elements;
        }

        throw new Error(`Timeout: Could not find element after ${timeout}ms with ${selectors.length} selectors`);
    }

    /**
     * 🚀 ENHANCED: Find element by text content (powerful for buttons/links)
     */
    async findElementByText(text, options = {}) {
        const {
            tag = '*',
            timeout = 10000,
            exact = false,
            caseSensitive = false,
            returnAll = false
        } = options;

        this.log(`🔍 Finding element by text: "${text}"...`);

        const startTime = Date.now();

        while (Date.now() - startTime < timeout) {
            try {
                const elements = await this.page.evaluate((tag, text, exact, caseSensitive) => {
                    const allElements = Array.from(document.querySelectorAll(tag));
                    const matchedElements = [];
                    
                    for (const el of allElements) {
                        const elText = (el.textContent || el.innerText || '').trim();
                        const compareText = caseSensitive ? elText : elText.toLowerCase();
                        const searchText = caseSensitive ? text : text.toLowerCase();
                        
                        const matches = exact ? 
                            compareText === searchText : 
                            compareText.includes(searchText);
                        
                        if (matches) {
                            // Check if element is visible
                            const rect = el.getBoundingClientRect();
                            const style = window.getComputedStyle(el);
                            const isVisible = rect.width > 0 && 
                                            rect.height > 0 && 
                                            style.visibility !== 'hidden' && 
                                            style.display !== 'none';
                            
                            if (isVisible) {
                                matchedElements.push({
                                    xpath: getXPath(el),
                                    text: elText
                                });
                            }
                        }
                    }
                    
                    function getXPath(element) {
                        if (element.id) return `//*[@id="${element.id}"]`;
                        if (element === document.body) return '/html/body';
                        
                        let ix = 0;
                        const siblings = element.parentNode ? element.parentNode.children : [];
                        for (let i = 0; i < siblings.length; i++) {
                            const sibling = siblings[i];
                            if (sibling === element) {
                                return getXPath(element.parentNode) + '/' + element.tagName.toLowerCase() + '[' + (ix + 1) + ']';
                            }
                            if (sibling.nodeType === 1 && sibling.tagName === element.tagName) {
                                ix++;
                            }
                        }
                    }
                    
                    return matchedElements;
                }, tag, text, exact, caseSensitive);

                if (elements.length > 0) {
                    this.log(`✅ Found ${elements.length} element(s) containing text: "${text}"`);
                    
                    if (returnAll) {
                        const puppeteerElements = [];
                        for (const elInfo of elements) {
                            const el = await this.page.$x(elInfo.xpath);
                            if (el.length > 0) puppeteerElements.push(el[0]);
                        }
                        return puppeteerElements;
                    } else {
                        const el = await this.page.$x(elements[0].xpath);
                        if (el.length > 0) return el[0];
                    }
                }
            } catch (err) {
                this.log(`⚠️  Error finding by text: ${err.message}`);
            }

            await delay(150); // ⚡ Reduced delay
        }

        throw new Error(`Timeout: Could not find element by text "${text}" after ${timeout}ms`);
    }

    /**
     * 🚀 ENHANCED: Click element with JavaScript fallback
     */
    async clickElement(selector, options = {}) {
        const { timeout = 10000, scroll = true } = options;
        
        this.log(`👆 Clicking element: ${typeof selector === 'string' ? selector.substring(0, 60) : 'element object'}...`);

        try {
            let element;
            if (typeof selector === 'string') {
                element = await this.findElement(selector, { timeout });
            } else {
                element = selector;
            }

            // Scroll into view if needed
            if (scroll) {
                await element.evaluate(el => {
                    el.scrollIntoView({ block: 'center', behavior: 'smooth' });
                });
                await delay(500);
            }

            // Try normal click first
            try {
                await element.click();
                this.log('✅ Click successful (normal)');
                return true;
            } catch (clickErr) {
                // Fallback to JavaScript click
                this.log('⚠️  Normal click failed, trying JavaScript click...');
                await element.evaluate(el => el.click());
                this.log('✅ Click successful (JavaScript)');
                return true;
            }
        } catch (error) {
            console.log(`❌ Failed to click element: ${error.message}`);
            throw error;
        }
    }

    /**
     * 🚀 ENHANCED: Handle consent dialogs with comprehensive selectors
     */
    async handleConsentAndAds(username = 'unknown') {
        try {
            await delay(500); // ⚡ Reduced delay

            const currentUrl = this.page.url();
            const pageText = await this.page.evaluate(() => document.body.innerText.toLowerCase());

            const isConsentPage = currentUrl.toLowerCase().includes('consent') ||
                pageText.includes('cookie') ||
                pageText.includes('allow all cookies') ||
                pageText.includes('accept all') ||
                pageText.includes('get started') ||
                pageText.includes('process your data for ads') ||
                pageText.includes('choose if we process');

            if (isConsentPage) {
                this.log('📋 Consent page detected');
            }

            // Comprehensive XPath selectors for consent buttons
            const consentXPaths = [
                // "Get started" button (most common)
                "//button[contains(translate(text(), 'ABCDEFGHIJKLMNOPQRSTUVWXYZ', 'abcdefghijklmnopqrstuvwxyz'), 'get started')]",
                "//div[@role='button' and contains(translate(text(), 'ABCDEFGHIJKLMNOPQRSTUVWXYZ', 'abcdefghijklmnopqrstuvwxyz'), 'get started')]",
                // "Allow" buttons
                "//button[contains(translate(text(), 'ABCDEFGHIJKLMNOPQRSTUVWXYZ', 'abcdefghijklmnopqrstuvwxyz'), 'allow')]",
                "//button[contains(translate(text(), 'ABCDEFGHIJKLMNOPQRSTUVWXYZ', 'abcdefghijklmnopqrstuvwxyz'), 'allow all cookies')]",
                // "Accept" buttons
                "//button[contains(translate(text(), 'ABCDEFGHIJKLMNOPQRSTUVWXYZ', 'abcdefghijklmnopqrstuvwxyz'), 'accept')]",
                "//button[contains(translate(text(), 'ABCDEFGHIJKLMNOPQRSTUVWXYZ', 'abcdefghijklmnopqrstuvwxyz'), 'accept all')]",
                // "Continue" buttons
                "//button[contains(translate(text(), 'ABCDEFGHIJKLMNOPQRSTUVWXYZ', 'abcdefghijklmnopqrstuvwxyz'), 'continue')]",
                // Specific IDs
                "//button[@id='accept']",
                "//button[@id='allow']",
                "//button[@data-cookiebanner='accept_button']"
            ];

            // Try XPath selectors
            for (const xpath of consentXPaths) {
                try {
                    const elements = await this.page.$x(xpath);
                    if (elements && elements.length > 0) {
                        const element = elements[0];
                        const isVisible = await element.evaluate(el => {
                            const rect = el.getBoundingClientRect();
                            return rect.width > 0 && rect.height > 0;
                        });
                        
                        if (isVisible) {
                            await this.clickElement(element);
                            this.log(`✅ Consent button clicked (XPath)`);
                            await delay(1000); // ⚡ Reduced delay
                            return true;
                        }
                    }
                } catch (err) {
                    continue;
                }
            }

            // Fallback: Try attribute selectors
            const consentSelectors = [
                "button[aria-label*='Get started' i]",
                "button[aria-label*='get started' i]",
                "button[data-cookiebanner='accept_button']",
                "button[id*='accept' i]",
                "div[role='button'][aria-label*='Get started' i]"
            ];

            for (const selector of consentSelectors) {
                try {
                    const element = await this.page.waitForSelector(selector, { timeout: 2000, visible: true });
                    if (element) {
                        await this.clickElement(element);
                        this.log(`✅ Consent button clicked (CSS)`);
                        await delay(1000); // ⚡ Reduced delay
                        return true;
                    }
                } catch (err) {
                    continue;
                }
            }

            // Handle subscription dialog (Meta ads)
            const adXPaths = [
                "//button[contains(translate(text(), 'ABCDEFGHIJKLMNOPQRSTUVWXYZ', 'abcdefghijklmnopqrstuvwxyz'), 'not now')]",
                "//button[contains(translate(text(), 'ABCDEFGHIJKLMNOPQRSTUVWXYZ', 'abcdefghijklmnopqrstuvwxyz'), 'skip')]"
            ];

            for (const xpath of adXPaths) {
                try {
                    const elements = await this.page.$x(xpath);
                    if (elements && elements.length > 0) {
                        await this.clickElement(elements[0]);
                        this.log(`✅ Ad dialog handled`);
                        await delay(800); // ⚡ Reduced delay
                        return true;
                    }
                } catch (err) {
                    continue;
                }
            }

            return false;
        } catch (error) {
            this.log(`⚠️  Error handling consent: ${error.message}`);
            return false;
        }
    }

    /**
     * 🚀 ENHANCED: Instagram login with advanced field detection
     */
    async loginToInstagram(username, password, totpSecret = null) {
        console.log('🔐 Logging in to Instagram with enhanced detection...');

        try {
            console.log('🔗 Navigating to Instagram login page...');
            
            // Use safe navigation with automatic retry
            await this.safeGoto('https://www.instagram.com/accounts/login/');
            
            console.log('✅ Page loaded');
            await this.humanLikeDelay(1000, 2000); // ⚡ Reduced delay

            // Handle consent
            console.log('🔍 Checking for consent dialogs...');
            await this.handleConsentAndAds(username);

            // Wait for login form with SMART SELECTORS
            console.log('🔍 Waiting for login form...');
            
            const usernameSelectors = [
                "input[name='username']",
                "input[type='text']",
                "input[autocomplete='username']",
                "input[aria-label*='Phone' i]",
                "input[aria-label*='username' i]",
                "input[placeholder*='Phone' i]",
                "input[placeholder*='username' i]",
                "//input[@name='username']",
                "//input[@type='text']",
                "//input[contains(@aria-label, 'Phone')]",
                "//input[contains(@aria-label, 'username')]"
            ];

            // 🎯 SMART: Remember which username selector worked
            const             usernameField = await this.findElement(usernameSelectors, { 
                timeout: 15000, // ⚡ Reduced from 30s to 15s
                selectorKey: 'usernameField'
            });
            console.log('✅ Username field found');
            
            await delay(300); // ⚡ Minimal delay

            // Fill username with human-like typing
            console.log('📝 Entering username...');
            // Use the selector that worked
            await this.humanLikeTyping(this.successfulSelectors.usernameField || "input[name='username']", username);
            console.log('✅ Username entered');
            
            await delay(300); // ⚡ Minimal delay

            // Find and fill password field
            console.log('📝 Entering password...');
            const passwordSelectors = [
                "input[name='password']",
                "input[type='password']",
                "input[autocomplete='current-password']",
                "//input[@name='password']",
                "//input[@type='password']"
            ];
            
            // 🎯 SMART: Remember which password selector worked
            await this.findElement(passwordSelectors, { 
                timeout: 8000, // ⚡ Reduced from 10s
                selectorKey: 'passwordField'
            });
            await this.humanLikeTyping(this.successfulSelectors.passwordField || "input[name='password']", password);
            console.log('✅ Password entered');

            // Random mouse movement for human-like behavior
            await this.simulateHumanMouseMovement();

            // Click login button
            console.log('🚀 Clicking login button...');
            const loginButtonSelectors = [
                "button[type='submit']",
                "//button[@type='submit']",
                "//button[contains(text(), 'Log in') or contains(text(), 'Log In')]",
                "//div[@role='button' and contains(text(), 'Log')]"
            ];
            
            // 🎯 SMART: Remember which login button selector worked
            const loginButton = await this.findElement(loginButtonSelectors, { 
                timeout: 8000, // ⚡ Reduced from 10s
                selectorKey: 'loginButton'
            });
            await this.clickElement(loginButton);

            // Wait for login response
            console.log('⏳ Waiting for login response...');
            await delay(2000); // ⚡ Reduced from humanLikeDelay(3000, 5000)

            // Handle 2FA if required
            if (await this.handle2fa(totpSecret)) {
                console.log('✅ 2FA handled successfully');
            }

            // Wait for full login completion with multiple checks
            console.log('⏳ Waiting for full login completion...');
            for (let i = 0; i < 15; i++) {
                await delay(2000); // ⚡ Optimized from humanLikeDelay(3000, 5000)

                const currentUrl = this.page.url();
                console.log(`📍 Check ${i + 1}: Current URL: ${currentUrl.substring(0, 60)}...`);

                // Check if stuck on 2FA
                if (currentUrl.includes('two_factor') && totpSecret && i >= 5) {
                    console.log('🔄 Retrying 2FA with fresh code...');
                    if (await this.handle2fa(totpSecret, 1)) {
                        console.log('✅ 2FA retry successful');
                    }
                    await delay(3000); // ⚡ Reduced from humanLikeDelay(5000, 7000)
                    continue;
                }

                // Check if logged in
                if (currentUrl.includes('instagram.com/') &&
                    !currentUrl.includes('login') &&
                    !currentUrl.includes('challenge') &&
                    !currentUrl.includes('two_factor')) {
                    console.log('✅ Successfully logged in!');
                    break;
                }
            }

            // Additional wait for cookies
            console.log('⏳ Waiting for cookies to be set...');
            await delay(2000); // ⚡ Reduced from humanLikeDelay(5000, 7000)

            // Extract cookies
            console.log('🍪 Extracting Instagram cookies...');
            const cookies = await this.page.cookies();

            console.log(`📊 Total cookies extracted: ${cookies.length}`);

            // Filter Instagram cookies
            const instagramCookies = {};
            for (const cookie of cookies) {
                if (cookie.domain.includes('instagram.com')) {
                    instagramCookies[cookie.name] = cookie.value;
                }
            }

            console.log(`📊 Instagram-specific cookies: ${Object.keys(instagramCookies).length}`);
            for (const [name, value] of Object.entries(instagramCookies)) {
                console.log(`  - ${name}: ${value.substring(0, 30)}${value.length > 30 ? '...' : ''}`);
            }

            // Check for essential cookies
            const essentialCookies = ['sessionid', 'csrftoken', 'ds_user_id'];
            const missingCookies = essentialCookies.filter(cookie => !instagramCookies[cookie]);
            const presentCookies = essentialCookies.filter(cookie => instagramCookies[cookie]);

            console.log(`✅ Present essential cookies: ${presentCookies.join(', ')}`);
            if (missingCookies.length > 0) {
                console.log(`❌ Missing essential cookies: ${missingCookies.join(', ')}`);
                console.log('💡 This may affect authorization.');
            }

            return instagramCookies;
        } catch (error) {
            console.log(`❌ Exception during Instagram login: ${error.message}`);
            return null;
        }
    }

    async simulateHumanMouseMovement() {
        const dimensions = await this.page.evaluate(() => ({
            width: document.documentElement.clientWidth,
            height: document.documentElement.clientHeight
        }));

        for (let i = 0; i < randomInt(3, 6); i++) {
            const x = randomInt(0, dimensions.width);
            const y = randomInt(0, dimensions.height);
            await this.page.mouse.move(x, y);
            await delay(randomInt(100, 300));
        }
    }

    /**
     * 🚀 ENHANCED: 2FA handling with SMART SELECTORS and NO WASTED TIME
     */
    async handle2fa(totpSecret = null, maxRetries = 3) {
        if (!this.page) {
            console.log('❌ Browser not initialized');
            return false;
        }

        try {
            // Check if 2FA is required with SMART SELECTOR
            let is2faRequired = false;
            const selectors = [
                "input[name='verificationCode']",
                "input[aria-label*='security code' i]",
                "input[placeholder*='6-digit' i]",
                "//input[@name='verificationCode']",
                "//input[contains(@aria-label, 'security')]"
            ];

            try {
                // 🎯 Use smart selector if we've seen 2FA before
                const element = await this.findElement(selectors, { 
                    timeout: 3000,
                    selectorKey: 'twoFAInput'
                });
                if (element) {
                    is2faRequired = true;
                    console.log(`🔐 2FA required`);
                }
            } catch (err) {
                // No 2FA
            }

            if (is2faRequired) {
                for (let attempt = 0; attempt < maxRetries; attempt++) {
                    let code = null;
                    if (totpSecret) {
                        try {
                            // Check time remaining in 30-second window
                            const timeNow = Date.now();
                            const timeInWindow = Math.floor(timeNow / 1000) % 30;
                            const timeRemaining = 30 - timeInWindow;

                            // Wait for fresh code if expiring soon
                            if (timeRemaining < 5) {
                                const waitTime = timeRemaining + 1;
                                console.log(`⏳ Waiting ${waitTime}s for fresh TOTP code...`);
                                await delay(waitTime * 1000);
                            }

                            code = authenticator.generate(totpSecret);
                            const remainingAfter = 30 - (Math.floor(Date.now() / 1000) % 30);
                            console.log(`🔑 Generated 2FA code (${remainingAfter}s valid)`);
                        } catch (error) {
                            console.log(`⚠️  Error generating TOTP: ${error.message}`);
                        }
                    }

                    if (!code) {
                        console.log('❌ No TOTP secret provided');
                        return false;
                    }

                    await delay(500); // ⚡ Minimal delay for 2FA

                    // Check if still on 2FA page
                    const currentUrl = this.page.url();
                    if (!currentUrl.includes('two_factor')) {
                        console.log('✅ Already logged in');
                        return true;
                    }

                    // Fill 2FA code using SMART SELECTOR
                    try {
                        const element = await this.findElement(selectors, { 
                            timeout: 3000,
                            selectorKey: 'twoFAInput'
                        });
                        
                        if (element) {
                            // Clear and fill
                            await element.evaluate(el => el.value = '');
                            await delay(300);  // ⚡ Quick delay
                            await element.type(code);
                            console.log(`✅ Filled 2FA code`);
                        }
                    } catch (err) {
                        console.log('❌ Could not find 2FA input field');
                        if (attempt < maxRetries - 1) {
                            await this.humanLikeDelay(2000, 3000);
                            continue;
                        }
                        return false;
                    }

                    await delay(800);  // ⚡ Reduced delay

                    // Try to find and click confirm button with SMART SELECTOR
                    const confirmSelectors = [
                        "//button[contains(text(), 'Confirm')]",  // ⚡ Move XPath first (usually works)
                        "button[type='submit']",
                        "//button[@type='submit']",
                        "//button[contains(text(), 'Submit')]"
                    ];

                    let buttonClicked = false;
                    try {
                        const button = await this.findElement(confirmSelectors, { 
                            timeout: 3000,  // ⚡ Reduced timeout
                            selectorKey: 'confirmButton'
                        });
                        
                        if (button) {
                            await this.clickElement(button);
                            buttonClicked = true;
                            console.log(`✅ Confirm clicked`);
                        }
                    } catch (err) {
                        // Try Enter key if button not found
                        console.log('⚠️  Button not found, using Enter');
                        await this.page.keyboard.press('Enter');
                        buttonClicked = true;
                    }

                    // ⚡ FASTER: Reduced verification wait time
                    await delay(2000); // ⚡ Reduced from humanLikeDelay(3000, 5000)

                    const finalUrl = this.page.url();
                    if (!finalUrl.includes('two_factor')) {
                        console.log('✅ 2FA successful!');
                        return true;
                    } else {
                        if (attempt < maxRetries - 1) {
                            console.log('🔄 Retrying...');
                            await delay(500); // ⚡ Quick retry
                            continue;
                        }
                    }
                }

                console.log(`❌ 2FA failed after ${maxRetries} attempts`);
                return false;
            } else {
                console.log('ℹ️  No 2FA required');
                return true;
            }
        } catch (error) {
            console.log(`⚠️  Error handling 2FA: ${error.message}`);
            return false;
        }
    }

    /**
     * 🚀 ENHANCED: Convert to professional account - OPTIMIZED VERSION
     * - Uses existing logged-in browser (no cookie re-loading!)
     * - Smart selector learning enabled
     * - Bug-free and fast
     */
    async convertToProfessionalAccount(username = 'unknown', useExistingPage = true) {
        console.log('🔄 Converting Instagram account to professional...');

        let conversionPage = null;
        
        try {
            // 🚀 NEW: Use existing page if we're already logged in!
            if (useExistingPage && this.page) {
                console.log('✅ Using existing logged-in session (no re-login needed!)');
                conversionPage = this.page;
            } else {
                console.log('⚠️  Creating new page for conversion');
                conversionPage = await this.browser.newPage();
                await conversionPage.setUserAgent(this.getRandomUserAgent());
            }

            // Navigate directly to conversion page with safe navigation and proper verification
            console.log('🏠 Navigating to professional account conversion page...');
            const conversionUrl = 'https://www.instagram.com/accounts/convert_to_professional_account/';
            
            // Navigate with better wait condition
            await conversionPage.goto(conversionUrl, {
                waitUntil: 'networkidle2',
                timeout: 30000
            });
            await delay(2000); // Wait for page to fully load and any redirects

            // Verify we're actually on the conversion page (not redirected to Messages/home)
            let isOnConversionPage = false;
            let navigationAttempts = 0;
            const maxNavigationAttempts = 3;
            
            while (!isOnConversionPage && navigationAttempts < maxNavigationAttempts) {
                navigationAttempts++;
                const currentUrl = conversionPage.url();
                const pageText = await conversionPage.evaluate(() => document.body.innerText || '').catch(() => '');
                
                const hasConversionUrl = currentUrl.includes('convert_to_professional_account');
                const hasConversionContent = pageText.includes('Creator') || pageText.includes('Business') || 
                                           pageText.includes('Which best describes you') || 
                                           pageText.includes('Best for public figures');
                const isOnWrongPage = pageText.includes('Messages') || 
                                     currentUrl.includes('/direct/') ||
                                     currentUrl === 'https://www.instagram.com/' ||
                                     (currentUrl.includes('/accounts/') && !hasConversionUrl);
                
                if (hasConversionUrl || hasConversionContent) {
                    isOnConversionPage = true;
                    console.log('✅ Successfully navigated to conversion page');
                } else if (isOnWrongPage) {
                    console.log(`⚠️  Redirected to wrong page (attempt ${navigationAttempts}/${maxNavigationAttempts}): ${currentUrl}`);
                    console.log(`   Page text preview: ${pageText.substring(0, 100)}`);
                    
                    if (navigationAttempts < maxNavigationAttempts) {
                        console.log('🔄 Retrying navigation to conversion page...');
                        await conversionPage.goto(conversionUrl, {
                            waitUntil: 'networkidle2',
                            timeout: 30000
                        });
                        await delay(2000);
                    }
                } else {
                    // Might be on consent page or loading - check for consent
                    isOnConversionPage = false; // Will be handled by consent handler
                    break;
                }
            }
            
            if (!isOnConversionPage && navigationAttempts >= maxNavigationAttempts) {
                console.log('❌ Direct URL navigation failed, trying alternative path via settings...');
                
                // Alternative method: Navigate to profile and then to settings
                try {
                    await conversionPage.goto(`https://www.instagram.com/${username}/`, {
                        waitUntil: 'networkidle2',
                        timeout: 30000
                    });
                    await delay(2000);
                    
                    // Try to find and click settings/gear icon
                    const settingsSelectors = [
                        'svg[aria-label="Options"]',
                        'svg[aria-label="Settings"]',
                        'button[aria-label="Options"]',
                        'a[href*="/accounts/edit/"]',
                        'a[href*="settings"]'
                    ];
                    
                    let settingsFound = false;
                    for (const selector of settingsSelectors) {
                        try {
                            const settingsBtn = await conversionPage.$(selector);
                            if (settingsBtn) {
                                await settingsBtn.click();
                                await delay(2000);
                                settingsFound = true;
                                break;
                            }
                        } catch {}
                    }
                    
                    // Navigate directly to conversion URL from profile page
                    await conversionPage.goto(conversionUrl, {
                        waitUntil: 'networkidle2',
                        timeout: 30000
                    });
                    await delay(2000);
                    
                    // Final verification
                    const finalUrl = conversionPage.url();
                    const finalText = await conversionPage.evaluate(() => document.body.innerText || '').catch(() => '');
                    const hasConversion = finalUrl.includes('convert_to_professional_account') ||
                                        finalText.includes('Creator') || 
                                        finalText.includes('Business');
                    
                    if (hasConversion && !finalText.includes('Messages')) {
                        isOnConversionPage = true;
                        console.log('✅ Successfully navigated via alternative path');
                    } else {
                        console.log(`❌ Alternative navigation also failed. Final URL: ${finalUrl}`);
                        await this.saveErrorScreenshot(conversionPage, 'alternative-navigation-failed');
                        return false;
                    }
                } catch (altError) {
                    console.log(`❌ Alternative navigation error: ${altError.message}`);
                    await this.saveErrorScreenshot(conversionPage, 'navigation-failed');
                    return false;
                }
            }

            // Handle any consent dialogs on conversion page
            await this.handleConsentDialogsOnConversionPage(conversionPage, username);

            // Now proceed with conversion steps
            console.log('🔄 Starting professional conversion flow...');
            const success = await this.performProfessionalConversionFlow(conversionPage, username);

            if (success) {
                console.log('🎉 Account successfully converted to professional!');
                return true;
            } else {
                console.log('❌ Professional account conversion failed');
                return false;
            }
        } catch (error) {
            console.log(`❌ Exception during professional conversion: ${error.message}`);
            return false;
        }
    }


    async handleConsentDialogsOnConversionPage(page, username) {
        // 🔥 AGGRESSIVE CONSENT HANDLING - Loop until ALL consent dialogs are gone
        // Handles Meta ads consent dialog that blocks conversion
        // Handles subscription/ad choice dialog
        // Handles Agree button
        
        try {
            console.log('🔍 Checking for consent dialogs (will loop until all are gone)...');
            
            // First, quick check - are we already on conversion page?
            const currentUrl = page.url();
            if (currentUrl.includes('convert_to_professional_account')) {
                const quickPageText = await page.evaluate(() => document.body.innerText || '').catch(() => '');
                const hasCreatorOrBusiness = quickPageText.includes('Creator') || quickPageText.includes('Business');
                const hasConsentText = quickPageText.includes('Choose if we process your data') || 
                                      quickPageText.includes('Get started') ||
                                      quickPageText.includes('You need to make a choice');
                
                // Already on conversion page with no consent dialogs - exit immediately
                if (hasCreatorOrBusiness && !hasConsentText) {
                    console.log('✅ Already on conversion page with no consent dialogs!');
                    return true;
                }
            }
            
            const maxLoops = 10; // Maximum loops to prevent infinite loops
            let loopCount = 0;
            let hasNavigated = false;
            
            while (loopCount < maxLoops) {
                loopCount++;
                if (loopCount > 1) {
                    console.log(`🔄 Consent loop ${loopCount}/${maxLoops}...`);
                }
                
                try {
                    await delay(800); // Reduced wait time
                    const currentUrl = page.url();
                    let pageText = await page.evaluate(() => document.body.innerText || '');
                    
                    // Quick check: Are we on conversion page URL with conversion content?
                    const isOnConversionUrl = currentUrl.includes('convert_to_professional_account');
                    const hasCreatorOrBusiness = pageText.includes('Creator') || pageText.includes('Business');
                    const hasConversionContent = hasCreatorOrBusiness && 
                                                (pageText.includes('Which best describes you') || 
                                                 pageText.includes('Best for public figures'));
                    
                    // Check if we're on a consent page
                    const isOnConsentPage = pageText.includes('Choose if we process your data for ads') ||
                                           pageText.includes('Get started') ||
                                           pageText.includes('You need to make a choice to continue using Instagram') ||
                                           pageText.includes('Use free of charge with ads') ||
                                           pageText.includes('Subscribe to use without ads') ||
                                           pageText.includes('To use our Products free of charge with ads, agree to Meta') ||
                                           pageText.includes('agree to Meta processing your data') ||
                                           pageText.includes('By selecting Agree, you consent');
                    
                    // If on conversion page with no consent - exit immediately
                    if ((isOnConversionUrl || hasConversionContent) && !isOnConsentPage) {
                        console.log('✅ All consent dialogs cleared! We\'re on the conversion page.');
                        return true;
                    }
                    
                    // If not on consent and not on conversion - navigate and verify
                    if (!isOnConsentPage && !hasConversionContent) {
                        if (!hasNavigated) {
                            console.log('🔄 Not on conversion page, navigating...');
                            await page.goto('https://www.instagram.com/accounts/convert_to_professional_account/', {
                                waitUntil: 'networkidle2',
                                timeout: 30000
                            });
                            await delay(2000);
                            hasNavigated = true;
                            continue; // Check again after navigation - will verify properly
                        } else {
                            // Already navigated, but verify we're actually on conversion page
                            const verifyUrl = page.url();
                            const verifyText = await page.evaluate(() => document.body.innerText || '').catch(() => '');
                            const verifyHasCreator = verifyText.includes('Creator') || verifyText.includes('Business');
                            const verifyHasConversionText = verifyText.includes('Which best describes you') || 
                                                           verifyText.includes('Best for public figures');
                            const verifyIsWrongPage = verifyText.includes('Messages') || 
                                                     verifyUrl.includes('/direct/') ||
                                                     verifyUrl === 'https://www.instagram.com/';
                            
                            if ((verifyUrl.includes('convert_to_professional_account') || verifyHasCreator || verifyHasConversionText) && !verifyIsWrongPage) {
                                console.log('✅ Navigation complete, verified on conversion page.');
                                return true;
                            } else {
                                console.log(`❌ Navigation failed - still on wrong page: ${verifyUrl}`);
                                console.log(`   Page text: ${verifyText.substring(0, 150)}`);
                                await this.saveErrorScreenshot(page, 'navigation-verification-failed');
                                return false;
                            }
                        }
                    }
                    
                    // We're on a consent page - handle it
                    if (isOnConsentPage) {
                        console.log('📋 Consent dialog detected - handling it...');
                        
                        // Determine which consent dialog we're on
                        const hasGetStarted = pageText.includes('Get started') ||
                                              pageText.includes('Choose if we process your data for ads') ||
                                              pageText.includes('personalized ads on Meta Products');
                        
                        const hasSubscription = pageText.includes('want to subscribe') ||
                                               pageText.includes('Use free of charge with ads') ||
                                               pageText.includes('You need to make a choice to continue using Instagram') ||
                                               pageText.includes('Subscribe to use without ads') ||
                                               pageText.includes('Discover products and brands through personalized ads');
                        
                        const hasAgree = pageText.includes('To use our Products free of charge with ads, agree to Meta') ||
                                        pageText.includes('By selecting Agree, you consent');
                        
                        // Handle whichever consent dialog is present
                        if (hasGetStarted) {
                            console.log('🚨 Handling "Get started" consent dialog...');
                            
                            // Find and click "Get started" button
                            let clicked = false;
                            try {
                                const buttons = await page.$$('button, div[role="button"]');
                                for (const btn of buttons) {
                                    const text = await page.evaluate(el => el.innerText || el.textContent || '', btn);
                                    if (text.trim() === 'Get started' || text.includes('Get started')) {
                                        const isVisible = await btn.evaluate(el => {
                                            const rect = el.getBoundingClientRect();
                                            return rect.width > 0 && rect.height > 0;
                                        });
                                        if (isVisible) {
                                            const navPromise = page.waitForNavigation({ 
                                                waitUntil: 'domcontentloaded', 
                                                timeout: 10000 
                                            }).catch(() => null);
                                            
                                            await btn.scrollIntoView({ block: 'center' });
                                            await delay(500);
                                            await btn.click();
                                            await navPromise;
                                            console.log('✅ Clicked "Get started" button');
                                            clicked = true;
                                            break;
                                        }
                                    }
                                }
                                
                                // Fallback: page.evaluate method
                                if (!clicked) {
                                    clicked = await page.evaluate(() => {
                                        const buttons = Array.from(document.querySelectorAll('button, div[role="button"]'));
                                        for (const btn of buttons) {
                                            const text = btn.innerText || btn.textContent || '';
                                            if (text.trim() === 'Get started' || text.includes('Get started')) {
                                                btn.click();
                                                return true;
                                            }
                                        }
                                        return false;
                                    });
                                    if (clicked) console.log('✅ Clicked "Get started" (fallback method)');
                                }
                            } catch (err) {
                                console.log(`⚠️  Error clicking "Get started": ${err.message}`);
                            }
                            
                            await delay(2000); // Wait for consent to process
                            continue; // Loop back to check if consent is gone
                            
                        } else if (hasSubscription) {
                            console.log('📋 Handling subscription dialog...');
                            
                            let subscriptionHandled = false;
                            
                            // Method 1: Try to find "Use free of charge with ads" button/element
                            try {
                                const buttons = await page.$$('button, div[role="button"], label');
                                for (const btn of buttons) {
                                    const text = await page.evaluate(el => el.innerText || el.textContent || '', btn);
                                    if (text.includes('Use free of charge with ads') || 
                                        text.includes('Discover products and brands through personalized ads')) {
                                        const isVisible = await btn.evaluate(el => {
                                            const rect = el.getBoundingClientRect();
                                            return rect.width > 0 && rect.height > 0 && 
                                                   window.getComputedStyle(el).visibility !== 'hidden';
                                        });
                                        if (isVisible) {
                                            console.log('✅ Found "Use free of charge with ads" option');
                                            await btn.scrollIntoView({ block: 'center' });
                                            await btn.click();
                                            subscriptionHandled = true;
                                            console.log('✅ Clicked "Use free of charge with ads" option');
                                            await delay(1000); // Wait for option to be selected
                                            break;
                                        }
                                    }
                                }
                            } catch (err) {
                                console.log(`⚠️  Error finding free option: ${err.message}`);
                            }
                            
                            // Method 2: Try XPath as fallback
                            if (!subscriptionHandled) {
                                const freeOptionXPaths = [
                                    "//div[contains(text(), 'Use free of charge with ads')]",
                                    "//label[contains(text(), 'Use free of charge with ads')]",
                                    "//div[contains(., 'Use free of charge with ads') and @role='button']",
                                    "//button[contains(., 'Use free of charge with ads')]",
                                    "//*[contains(text(), 'Discover products and brands through personalized ads')]"
                                ];

                                for (const xpath of freeOptionXPaths) {
                                    try {
                                        const elements = await page.$x(xpath);
                                        if (elements && elements.length > 0) {
                                            await elements[0].click();
                                            subscriptionHandled = true;
                                            console.log('✅ Selected free option (XPath method)');
                                            await delay(1000); // Wait for option to be selected
                                            break;
                                        }
                                    } catch (err) {
                                        continue;
                                    }
                                }
                            }
                            
                            // 🔥 CRITICAL: After selecting the option, click "Continue" button
                            if (subscriptionHandled) {
                                await delay(1000); // Give page time to update after selection
                                
                                // Find and click Continue button
                                let continueClicked = false;
                                try {
                                    const allButtons = await page.$$('button, div[role="button"]');
                                    
                                    for (const btn of allButtons) {
                                        const text = await page.evaluate(el => el.innerText || el.textContent || '', btn);
                                        
                                        if (text.trim() === 'Continue' || text.includes('Continue')) {
                                            const isVisible = await btn.evaluate(el => {
                                                const rect = el.getBoundingClientRect();
                                                return rect.width > 0 && rect.height > 0 && 
                                                       window.getComputedStyle(el).visibility !== 'hidden';
                                            });
                                            
                                            if (isVisible) {
                                                await btn.scrollIntoView({ block: 'center' });
                                                await delay(300);
                                                
                                                const navPromise = page.waitForNavigation({ 
                                                    waitUntil: 'domcontentloaded', 
                                                    timeout: 10000 
                                                }).catch(() => null);
                                                
                                                await btn.click();
                                                await navPromise;
                                                console.log('✅ Clicked Continue button');
                                                continueClicked = true;
                                                await delay(1000);
                                                break;
                                            }
                                        }
                                    }
                                } catch (err) {
                                    console.log(`⚠️  Error finding Continue button: ${err.message}`);
                                }
                                
                                if (!continueClicked) {
                                    // Fallback: Try page.evaluate to find Continue
                                    const clicked = await page.evaluate(() => {
                                        const buttons = Array.from(document.querySelectorAll('button, div[role="button"]'));
                                        for (const btn of buttons) {
                                            const text = btn.innerText || btn.textContent || '';
                                            if (text.trim() === 'Continue' || text.includes('Continue')) {
                                                btn.click();
                                                return true;
                                            }
                                        }
                                        return false;
                                    });
                                    
                                    if (clicked) {
                                        console.log('✅ Clicked Continue (fallback)');
                                        await delay(1000);
                                        continueClicked = true;
                                    }
                                }
                            }
                            
                            continue; // Loop back to check if consent is gone
                            
                        } else if (hasAgree) {
                            console.log('📋 Handling Agree dialog...');
                            
                            let agreeClicked = false;
                            
                            // Method 1: Find "Agree" button using Puppeteer selectors
                            try {
                                const buttons = await page.$$('button, div[role="button"]');
                                for (const btn of buttons) {
                                    const text = await page.evaluate(el => el.innerText || el.textContent || '', btn);
                                    if (text.trim() === 'Agree' || text.includes('Agree')) {
                                        const isVisible = await btn.evaluate(el => {
                                            const rect = el.getBoundingClientRect();
                                            return rect.width > 0 && rect.height > 0 && 
                                                   window.getComputedStyle(el).visibility !== 'hidden';
                                        });
                                        if (isVisible) {
                                            await btn.scrollIntoView({ block: 'center' });
                                            await delay(300);
                                            
                                            const navPromise = page.waitForNavigation({ 
                                                waitUntil: 'domcontentloaded', 
                                                timeout: 10000 
                                            }).catch(() => null);
                                            
                                            await btn.click();
                                            await navPromise;
                                            console.log('✅ Clicked "Agree" button');
                                            await delay(2000);
                                            agreeClicked = true;
                                            break;
                                        }
                                    }
                                }
                            } catch (err) {
                                console.log(`⚠️  Error finding Agree button: ${err.message}`);
                            }
                            
                            // Method 2: Try XPath as fallback
                            if (!agreeClicked) {
                                const agreeXPaths = [
                                    "//button[contains(text(), 'Agree')]",
                                    "//button[text()='Agree']",
                                    "//div[@role='button' and contains(text(), 'Agree')]"
                                ];
                                
                                for (const xpath of agreeXPaths) {
                                    try {
                                        const elements = await page.$x(xpath);
                                        if (elements && elements.length > 0) {
                                            const navPromise = page.waitForNavigation({ 
                                                waitUntil: 'domcontentloaded', 
                                                timeout: 10000 
                                            }).catch(() => null);
                                            
                                            await elements[0].click();
                                            await navPromise;
                                            console.log('✅ Clicked Agree (XPath)');
                                            await delay(2000);
                                            agreeClicked = true;
                                            break;
                                        }
                                    } catch (err) {
                                        continue;
                                    }
                                }
                            }
                            
                            if (!agreeClicked) {
                                await delay(1000);
                            }
                            
                            // Loop back to check if consent is gone
                            continue;
                        }
                    }
                    
                } catch (err) {
                    console.log(`⚠️  Error in consent loop: ${err.message}`);
                    await delay(2000);
                    continue;
                }
            }
            
            // If we exit the loop without success, we've hit max loops
            console.log('❌ Max consent handling loops reached! Saving error screenshot...');
            await this.saveErrorScreenshot(page, 'consent-max-loops-reached');
            return false;
            
        } catch (error) {
            console.log(`⚠️  Error handling conversion page consent: ${error.message}`);
            await this.saveErrorScreenshot(page, `consent-handling-error`);
            return false;
        }
    }

    async performProfessionalConversionFlow(page, username) {
        try {
            // Check page content first
            const initialPageText = await page.evaluate(() => document.body.innerText);
            console.log('📄 Initial page text (first 300 chars):', initialPageText.substring(0, 300));
            
            // Step 1: Select Creator
            console.log('📝 Step 1: Choosing Creator option...');
            
            let creatorSelected = false;
            
            // ✅ PUPPETEER WAY: Use page.evaluate to find elements by text content
            try {
                // Method 1: Find by text content using page.evaluate (most reliable for Puppeteer)
                console.log('🔍 Method 1: Searching for Creator using text content...');
                const creatorElement = await page.evaluate(() => {
                    // Find all divs with role="button"
                    const buttons = Array.from(document.querySelectorAll('div[role="button"], button'));
                    
                    for (const button of buttons) {
                        const text = button.innerText || button.textContent || '';
                        // Check if contains "Creator" and relevant keywords
                        if (text.includes('Creator') && 
                            (text.includes('Best for') || text.includes('public figures') || text.includes('artists') || text.includes('influencers'))) {
                            // Return element info
                            return {
                                found: true,
                                outerHTML: button.outerHTML.substring(0, 200),
                                text: text.substring(0, 150)
                            };
                        }
                    }
                    return { found: false };
                });
                
                if (creatorElement.found) {
                    // Click using page.evaluate (most reliable)
                    const clicked = await page.evaluate(() => {
                        const buttons = Array.from(document.querySelectorAll('div[role="button"], button'));
                        for (const button of buttons) {
                            const text = button.innerText || button.textContent || '';
                            if (text.includes('Creator') && 
                                (text.includes('Best for') || text.includes('public figures') || text.includes('artists') || text.includes('influencers'))) {
                                button.scrollIntoView({ block: 'center' });
                                button.click();
                                return true;
                            }
                        }
                        return false;
                    });
                    
                    if (clicked) {
                        console.log('✅ Creator selected');
                        creatorSelected = true;
                        await delay(1000);
                    }
                }
            } catch (err) {
                console.log(`⚠️  Method 1 failed: ${err.message}`);
            }
            
            // Method 2: Try XPath as fallback
            if (!creatorSelected) {
                console.log('🔍 Method 2: Trying XPath selectors...');
                const creatorXPaths = [
                    "//div[@role='button' and contains(., 'Creator')]",
                    "//button[contains(., 'Creator')]",
                    "//div[contains(., 'Creator') and contains(., 'Best for')]",
                    "//*[contains(text(), 'Creator')]"
                ];
                
                for (const xpath of creatorXPaths) {
                    try {
                        const elements = await page.$x(xpath);
                        if (elements && elements.length > 0) {
                            const element = elements[0];
                            
                            // Check visibility
                            const isVisible = await element.evaluate(el => {
                                const rect = el.getBoundingClientRect();
                                return rect.width > 0 && rect.height > 0;
                            });
                            
                            if (isVisible) {
                                await element.evaluate(el => el.scrollIntoView({ block: 'center' }));
                                await delay(300);
                                
                                try {
                                    await element.click();
                                } catch {
                                    await element.evaluate(el => el.click());
                                }
                                
                                console.log('✅ Creator selected');
                                creatorSelected = true;
                                await delay(1000);
                                break;
                            }
                        }
                    } catch (err) {
                        continue;
                    }
                }
            }
            
            // Method 3: Get all buttons and check text
            if (!creatorSelected) {
                try {
                    const allButtons = await page.$$('div[role="button"], button');
                    
                    for (const button of allButtons) {
                        const buttonText = await button.evaluate(el => el.innerText || el.textContent || '');
                        
                        if (buttonText.includes('Creator')) {
                            await button.evaluate(el => el.scrollIntoView({ block: 'center' }));
                            await delay(300);
                            
                            try {
                                await button.click();
                            } catch {
                                await button.evaluate(el => el.click());
                            }
                            
                            console.log('✅ Creator selected');
                            creatorSelected = true;
                            await delay(1000);
                            break;
                        }
                    }
                } catch (err) {
                    console.log(`⚠️  Method 3 failed: ${err.message}`);
                }
            }

            if (!creatorSelected) {
                console.log('❌ Creator button not found with any method');
                
                // Debug: Print all button texts
                const debugPageText = await page.evaluate(() => document.body.innerText);
                console.log('📄 Page text sample:', debugPageText.substring(0, 500));
                
                // Save error screenshot for debugging
                await this.saveErrorScreenshot(page, 'creator-button-not-found');
                
                return false;
            }

            // Step 2-4: Click Next buttons (Puppeteer way)
            let nextClickCount = 0;
            for (let step = 2; step <= 4; step++) {
                console.log(`⏭️  Step ${step}: Clicking Next...`);
                
                let clicked = false;
                
                // Puppeteer Method: Find all buttons and check for "Next" text
                try {
                    const allButtons = await page.$$('button, div[role="button"]');
                    
                    for (const button of allButtons) {
                        const buttonText = await button.evaluate(el => el.innerText || el.textContent || '');
                        
                        if (buttonText.trim() === 'Next' || buttonText.includes('Next')) {
                            const isVisible = await button.evaluate(el => {
                                const rect = el.getBoundingClientRect();
                                return rect.width > 0 && rect.height > 0;
                            });
                            
                            if (isVisible) {
                                await button.evaluate(el => el.scrollIntoView({ block: 'center' }));
                                await delay(300);
                                
                                try {
                                    await button.click();
                                } catch {
                                    await button.evaluate(el => el.click());
                                }
                                
                                clicked = true;
                                nextClickCount++;
                                await delay(1000);
                                break;
                            }
                        }
                    }
                } catch (err) {
                    // Continue if error
                }

                if (!clicked) {
                    console.log(`ℹ️  Next button not found at step ${step}, checking current state...`);
                    break;
                }
            }
            


            // Step 5: Fill category if needed
            console.log('🏷️  Step 5: Selecting category...');
            
            // Check if we're on category selection page
            const categoryPageText = await page.evaluate(() => document.body.innerText);
            const isCategoryPage = categoryPageText.includes('Select a category') || categoryPageText.includes('Choose a category');
            
            let categorySelected = false;
            
            if (isCategoryPage) {
                console.log('📋 Category selection page detected');
                
                // Method 1: Find and click "Artist" option using XPath (most reliable for category selection)
                try {
                    // Use XPath to find Artist text, then find the clickable container
                    const artistXPaths = [
                        "//*[text()='Artist']",
                        "//*[normalize-space(text())='Artist']",
                        "//div[contains(text(), 'Artist') and not(contains(text(), 'Photographer'))]",
                        "//span[contains(text(), 'Artist') and not(contains(text(), 'Photographer'))]",
                        "//label[contains(text(), 'Artist')]"
                    ];
                    
                    for (const xpath of artistXPaths) {
                        try {
                            const elements = await page.$x(xpath);
                            if (elements && elements.length > 0) {
                                // Try each element until we find a clickable one
                                for (const artistEl of elements) {
                                    const isVisible = await artistEl.evaluate(el => {
                                        const rect = el.getBoundingClientRect();
                                        const style = window.getComputedStyle(el);
                                        return rect.width > 0 && rect.height > 0 && 
                                               style.visibility !== 'hidden' &&
                                               style.display !== 'none';
                                    });
                                    
                                    if (isVisible) {
                                        // Try clicking the element
                                        try {
                                            await artistEl.evaluate(el => el.scrollIntoView({ block: 'center' }));
                                            await delay(300);
                                            await artistEl.click();
                                            console.log('✅ Selected Artist category');
                                            categorySelected = true;
                                            await delay(1500);
                                            break;
                                        } catch (clickErr) {
                                            // If direct click fails, try clicking parent or label
                                            const clickableParent = await artistEl.evaluateHandle(el => {
                                                // Check if parent is clickable
                                                let parent = el.parentElement;
                                                while (parent && parent !== document.body) {
                                                    if (parent.tagName === 'LABEL' || 
                                                        parent.getAttribute('role') === 'button' ||
                                                        parent.onclick !== null) {
                                                        return parent;
                                                    }
                                                    parent = parent.parentElement;
                                                }
                                                return null;
                                            });
                                            
                                            if (clickableParent && clickableParent.asElement()) {
                                                await clickableParent.asElement().click();
                                                console.log('✅ Selected Artist category (via parent)');
                                                categorySelected = true;
                                                await delay(1500);
                                                break;
                                            }
                                        }
                                        
                                        if (categorySelected) break;
                                    }
                                }
                                if (categorySelected) break;
                            }
                        } catch (err) {
                            continue;
                        }
                    }
                } catch (err) {
                    console.log(`⚠️  Error finding Artist option: ${err.message}`);
                }
                
                // Method 1b: Try finding by clicking the category row/item container
                if (!categorySelected) {
                    try {
                        // Find all clickable containers that might contain category options
                        const containers = await page.$$('div[role="button"], label, div[class*="category"], div[class*="option"]');
                        for (const container of containers) {
                            const text = await page.evaluate(el => el.textContent || el.innerText || '', container);
                            if (text.includes('Artist') && !text.includes('Photographer')) {
                                const isVisible = await container.evaluate(el => {
                                    const rect = el.getBoundingClientRect();
                                    return rect.width > 0 && rect.height > 0;
                                });
                                if (isVisible) {
                                    await container.evaluate(el => el.scrollIntoView({ block: 'center' }));
                                    await delay(300);
                                    await container.click();
                                    console.log('✅ Selected Artist via container click');
                                    categorySelected = true;
                                    await delay(1500);
                                    break;
                                }
                            }
                        }
                    } catch (err) {
                        // Continue to next method
                    }
                }
                
                // Method 1c: Try finding by radio button or input
                if (!categorySelected) {
                    try {
                        const inputs = await page.$$('input[type="radio"], input[type="checkbox"]');
                        for (const input of inputs) {
                            // Find the label or parent that contains "Artist"
                            const label = await page.evaluateHandle(el => {
                                // Try to find associated label
                                const id = el.id;
                                if (id) {
                                    const labelEl = document.querySelector(`label[for="${id}"]`);
                                    if (labelEl && labelEl.textContent.includes('Artist')) {
                                        return labelEl;
                                    }
                                }
                                // Check parent
                                let parent = el.parentElement;
                                while (parent && parent !== document.body) {
                                    if (parent.textContent.includes('Artist') && !parent.textContent.includes('Photographer')) {
                                        return parent;
                                    }
                                    parent = parent.parentElement;
                                }
                                return null;
                            }, input);
                            
                            if (label && label.asElement()) {
                                await label.asElement().click();
                                console.log('✅ Selected Artist via radio/checkbox');
                                categorySelected = true;
                                await delay(1500);
                                break;
                            }
                        }
                    } catch (err) {
                        // Continue to next method
                    }
                }
                
                // Method 2: Smart category input with typing (for dropdown-style selection)
                if (!categorySelected) {
                    console.log('🔍 Method 2: Trying category input field...');
                    
                    const categoryInputSelectors = [
                        "//input[@placeholder='Category' or contains(@placeholder, 'Category')]",
                        "//input[@type='text' and not(@name='username') and not(@name='password')]",
                        "input[placeholder*='Category' i]",
                        "input[placeholder*='Search' i]",
                        "input[type='text'][aria-label*='category' i]"
                    ];

                    for (const selector of categoryInputSelectors) {
                        try {
                            let element;
                            if (selector.startsWith('//')) {
                                const elements = await page.$x(selector);
                                element = elements.length > 0 ? elements[0] : null;
                            } else {
                                element = await page.$(selector);
                            }
                            
                            if (element) {
                                const isVisible = await element.evaluate(el => {
                                    const rect = el.getBoundingClientRect();
                                    const style = window.getComputedStyle(el);
                                    return rect.width > 0 && rect.height > 0 && 
                                           style.visibility !== 'hidden' && 
                                           style.display !== 'none';
                                });
                                
                                if (isVisible) {
                                    console.log('✅ Found category input field');
                                    
                                    // Scroll into view and focus
                                    await element.evaluate(el => el.scrollIntoView({ block: 'center' }));
                                    await delay(300);
                                    
                                    // Click to focus
                                    await element.click();
                                    await delay(500);
                                    
                                    // Clear and type category with human-like behavior
                                    await element.evaluate(el => el.value = '');
                                    await delay(200);
                                    
                                    // Type "Artist" character by character
                                    const categoryText = 'Artist';
                                    for (const char of categoryText) {
                                        await this.page.keyboard.type(char);
                                        await delay(randomInt(80, 150));
                                    }
                                    
                                    console.log('✅ Typed "Artist" in category field');
                                    await delay(1500); // Wait for dropdown to appear
                                    
                                    // Find and click the Artist option from dropdown
                                    try {
                                        // Try multiple approaches to find the clickable Artist option
                                        const artistSelectors = [
                                            "//div[contains(text(), 'Artist') and not(contains(text(), 'Photographer'))]",
                                            "//span[contains(text(), 'Artist') and not(contains(text(), 'Photographer'))]",
                                            "//label[contains(text(), 'Artist')]",
                                            "//div[@role='button' and contains(text(), 'Artist')]",
                                            "//*[contains(text(), 'Artist') and ancestor::*[contains(@class, 'category') or contains(@role, 'list')]]"
                                        ];
                                        
                                        for (const selector of artistSelectors) {
                                            const artistElements = await page.$x(selector);
                                            if (artistElements && artistElements.length > 0) {
                                                // Find the most relevant one (usually first)
                                                for (const artistEl of artistElements) {
                                                    const isClickable = await artistEl.evaluate(el => {
                                                        const rect = el.getBoundingClientRect();
                                                        return rect.width > 0 && rect.height > 0;
                                                    });
                                                    if (isClickable) {
                                                        await artistEl.evaluate(el => el.scrollIntoView({ block: 'center' }));
                                                        await delay(300);
                                                        await artistEl.click();
                                                        console.log('✅ Selected Artist from dropdown');
                                                        categorySelected = true;
                                                        await delay(1000);
                                                        break;
                                                    }
                                                }
                                                if (categorySelected) break;
                                            }
                                        }
                                    } catch (dropdownErr) {
                                        console.log(`⚠️  Dropdown selection failed: ${dropdownErr.message}`);
                                    }
                                    
                                    if (categorySelected) break;
                                }
                            }
                        } catch (err) {
                            continue;
                        }
                    }
                }
            } else {
                console.log('ℹ️  Not on category selection page, skipping category step');
            }
            
            if (!categorySelected && isCategoryPage) {
                console.log('⚠️  Could not select category, trying to proceed anyway...');
            }

            // Final step: Click Done/Finish (Puppeteer way)
            console.log('🏁 Final Step: Clicking Done/Finish...');
            
            let finishClicked = false;
            try {
                const allButtons = await page.$$('button, div[role="button"]');
                
                for (const button of allButtons) {
                    const buttonText = await button.evaluate(el => el.innerText || el.textContent || '');
                    
                    if (buttonText.includes('Done') || buttonText.includes('Finish') || buttonText.includes('Complete')) {
                        const isVisible = await button.evaluate(el => {
                            const rect = el.getBoundingClientRect();
                            return rect.width > 0 && rect.height > 0;
                        });
                        
                        if (isVisible) {
                            await button.evaluate(el => el.scrollIntoView({ block: 'center' }));
                            await delay(300);
                            
                            // Wait for navigation after clicking Done (important - button has loading state)
                            const navPromise = page.waitForNavigation({ 
                                waitUntil: 'domcontentloaded', 
                                timeout: 15000 
                            }).catch(() => null);
                            
                            try {
                                await button.click();
                            } catch {
                                await button.evaluate(el => el.click());
                            }
                            
                            finishClicked = true;
                            
                            console.log('✅ Clicked Done button, waiting for navigation...');
                            
                            // Wait for loading spinner to disappear (if present)
                            try {
                                // Wait until Done button is no longer in loading state
                                await page.waitForFunction(() => {
                                    const buttons = document.querySelectorAll('button, div[role="button"]');
                                    let doneButtonFound = false;
                                    for (const btn of buttons) {
                                        const text = btn.innerText || btn.textContent || '';
                                        if (text.includes('Done')) {
                                            doneButtonFound = true;
                                            // Check if button is still loading
                                            const isDisabled = btn.disabled;
                                            const isBusy = btn.getAttribute('aria-busy') === 'true';
                                            const hasSpinner = btn.querySelector('[class*="loading"], [class*="spinner"], svg[class*="spinner"]');
                                            const isLoading = isDisabled || isBusy || hasSpinner;
                                            // Return true when loading is done (button is clickable again or gone)
                                            return !isLoading;
                                        }
                                    }
                                    // If no Done button found, navigation likely happened
                                    return !doneButtonFound || document.body.innerText.includes('Your Instagram creator account is ready') || 
                                           !document.body.innerText.includes('Select a category');
                                }, { timeout: 8000 }).catch(() => null);
                                await delay(1000); // Small delay after spinner disappears
                            } catch {
                                // Continue if spinner check fails
                            }
                            
                            // Wait for navigation
                            await navPromise;
                            
                            // Additional wait for page to fully process
                            await delay(2000);
                            
                            // Check if we're still on category page - if yes, wait longer
                            const stillOnCategoryPage = await page.evaluate(() => {
                                const text = document.body.innerText || '';
                                return text.includes('Select a category') || text.includes('Choose a category');
                            });
                            
                            if (stillOnCategoryPage) {
                                console.log('⏳ Still on category page, waiting for navigation to complete...');
                                // Wait for loading to finish and navigation
                                await Promise.race([
                                    page.waitForNavigation({ waitUntil: 'networkidle0', timeout: 12000 }).catch(() => null),
                                    delay(10000)
                                ]);
                                
                                // Double check if still on category page
                                const stillThere = await page.evaluate(() => {
                                    const text = document.body.innerText || '';
                                    return text.includes('Select a category') || text.includes('Choose a category');
                                });
                                
                                if (stillThere) {
                                    console.log('⏳ Still loading, waiting additional time...');
                                    await delay(3000);
                                }
                            }
                            
                            break;
                        }
                    }
                }
            } catch (err) {
                // Continue if error
            }

            // 🔥 CRITICAL FIX: Handle "Switch to a professional account?" confirmation modal
            await delay(1000);
            
            const modalPageText = await page.evaluate(() => document.body.innerText);
            const hasConfirmationModal = modalPageText.includes('Switch to a professional account?') ||
                                        modalPageText.includes('Your profile and content on Instagram will be public');
            
            if (hasConfirmationModal) {
                console.log('📋 Confirmation modal detected - clicking "Continue"...');
                
                // Wait for modal to be fully visible
                await delay(1000);
                
                // Find and click Continue button in the modal - enhanced with navigation wait
                const continueSelectors = [
                    "//button[contains(text(), 'Continue')]",
                    "//div[@role='button' and contains(text(), 'Continue')]",
                    "//button[text()='Continue']",
                    "//span[contains(text(), 'Continue')]/ancestor::button",
                    "//span[contains(text(), 'Continue')]/ancestor::div[@role='button']"
                ];
                
                let continueClicked = false;
                for (const xpath of continueSelectors) {
                    try {
                        const elements = await page.$x(xpath);
                        if (elements && elements.length > 0) {
                            for (const element of elements) {
                                const isVisible = await element.evaluate(el => {
                                    const rect = el.getBoundingClientRect();
                                    const style = window.getComputedStyle(el);
                                    return rect.width > 0 && rect.height > 0 &&
                                           style.visibility !== 'hidden' &&
                                           style.display !== 'none';
                                });
                                
                                if (isVisible) {
                                    await element.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'smooth' }));
                                    await delay(500);
                                    
                                    // Wait for navigation after clicking Continue
                                    const navPromise = page.waitForNavigation({ 
                                        waitUntil: 'domcontentloaded', 
                                        timeout: 15000 
                                    }).catch(() => null);
                                    
                                    try {
                                        await element.click();
                                    } catch {
                                        await element.evaluate(el => el.click());
                                    }
                                    
                                    continueClicked = true;
                                    console.log('✅ Clicked Continue button in modal');
                                    
                                    // Wait for navigation
                                    await navPromise;
                                    await delay(2000);
                                    
                                    // Verify we're past the modal
                                    const stillOnModal = await page.evaluate(() => {
                                        const text = document.body.innerText || '';
                                        return text.includes('Switch to a professional account?');
                                    });
                                    
                                    if (stillOnModal) {
                                        console.log('⏳ Still on modal, waiting longer...');
                                        await delay(3000);
                                    }
                                    
                                    break;
                                }
                            }
                            if (continueClicked) break;
                        }
                    } catch (err) {
                        continue;
                    }
                }
                
                // Fallback: Try finding Continue by button text
                if (!continueClicked) {
                    try {
                        const allButtons = await page.$$('button, div[role="button"]');
                        for (const btn of allButtons) {
                            const text = await page.evaluate(el => el.innerText || el.textContent || '', btn);
                            if (text.trim() === 'Continue' || (text.includes('Continue') && text.length < 15)) {
                                const isVisible = await btn.evaluate(el => {
                                    const rect = el.getBoundingClientRect();
                                    return rect.width > 0 && rect.height > 0;
                                });
                                
                                if (isVisible) {
                                    await btn.evaluate(el => el.scrollIntoView({ block: 'center' }));
                                    await delay(500);
                                    
                                    const navPromise = page.waitForNavigation({ 
                                        waitUntil: 'domcontentloaded', 
                                        timeout: 15000 
                                    }).catch(() => null);
                                    
                                    await btn.click();
                                    continueClicked = true;
                                    console.log('✅ Clicked Continue (fallback method)');
                                    await navPromise;
                                    await delay(2000);
                                    break;
                                }
                            }
                        }
                    } catch (err) {
                        // Continue if error
                    }
                }
                
                // Fallback: Try to find Continue button using page.evaluate
                if (!continueClicked) {
                    console.log('🔍 Trying fallback method to click Continue...');
                    continueClicked = await page.evaluate(() => {
                        const buttons = Array.from(document.querySelectorAll('button, div[role="button"]'));
                        for (const button of buttons) {
                            const text = button.innerText || button.textContent || '';
                            if (text.trim() === 'Continue' || text.includes('Continue')) {
                                button.scrollIntoView({ block: 'center' });
                                return new Promise(resolve => {
                                    setTimeout(() => {
                                        button.click();
                                        resolve(true);
                                    }, 500);
                                });
                            }
                        }
                        return false;
                    });
                    
                    if (continueClicked) {
                        console.log('✅ Continue clicked (fallback method)');
                        await delay(2000); // ⚡ Reduced delay
                    }
                }
                
                if (!continueClicked) {
                    console.log('❌ Failed to click Continue button in modal!');
                    await this.saveErrorScreenshot(page, 'continue-button-modal-not-found');
                    return false;
                }
                
                // 🔥 CRITICAL: After clicking Continue in modal, we need to click Done AGAIN!
                await delay(1000);
                
                // Find and click Done button again
                try {
                    const allButtons = await page.$$('button, div[role="button"]');
                    
                    for (const button of allButtons) {
                        const buttonText = await button.evaluate(el => el.innerText || el.textContent || '');
                        
                        if (buttonText.includes('Done') || buttonText.includes('Finish')) {
                            const isVisible = await button.evaluate(el => {
                                const rect = el.getBoundingClientRect();
                                return rect.width > 0 && rect.height > 0;
                            });
                            
                            if (isVisible) {
                                await button.evaluate(el => el.scrollIntoView({ block: 'center' }));
                                await delay(300);
                                
                                try {
                                    await button.click();
                                } catch {
                                    await button.evaluate(el => el.click());
                                }
                                
                                await delay(1500);
                                break;
                            }
                        }
                    }
                } catch (err) {
                    // Continue if error
                }
                
            } else {
                console.log('ℹ️  No confirmation modal detected');
            }

            // CRITICAL: Verify conversion actually succeeded
            await delay(1500);
            
            const finalUrl = page.url();
            console.log(`📍 Final URL: ${finalUrl}`);
            
            // Check final page content
            const finalPageText = await page.evaluate(() => document.body.innerText);
            console.log('📄 Final page text (first 300 chars):', finalPageText.substring(0, 300));
            
            // Method 1: Check for SUCCESS messages (most reliable!)
            const successIndicators = [
                'Your Instagram creator account is ready',
                'Your Instagram business account is ready',
                'creator account is ready',
                'business account is ready',
                'Manage your new creator account',
                'Manage your new business account',
                'You now have more tools to connect with your audience',
                'Your account is now set up as a professional account'
            ];
            
            const hasSuccessMessage = successIndicators.some(indicator => 
                finalPageText.includes(indicator)
            );
            
            if (hasSuccessMessage) {
                console.log('✅ VERIFICATION PASSED: Success message found on page!');
                console.log('✅ Conversion completed successfully!');
                return true;
            }
            
            // Method 2: Check if we left the conversion page
            if (!finalUrl.includes('convert_to_professional_account')) {
                console.log('✅ VERIFICATION PASSED: Left conversion page (likely on homepage or profile)');
                
                // Additional check: See if page has professional account indicators
                if (finalPageText.includes('Insights') || 
                    finalPageText.includes('Professional dashboard') ||
                    finalPageText.includes('Creator')) {
                    console.log('✅ DOUBLE VERIFICATION: Professional account indicators found on page');
                }
                
                return true;
            }
            
            // Method 3: Check if already professional
            if (finalPageText.includes('already a professional account') ||
                finalPageText.includes('Your account is already set up as a professional account')) {
                console.log('ℹ️  Account is already a professional account');
                return true;
            }
            
            // Still on conversion page without success messages = CONVERSION FAILED
            console.log('❌ VERIFICATION FAILED: Still on conversion page without success message!');
            console.log('📍 We are still at:', finalUrl);
            console.log('⚠️  This means the conversion did NOT complete successfully!');
            
            // Save error screenshot for debugging
            await this.saveErrorScreenshot(page, 'conversion-verification-failed');
            
            return false;
        } catch (error) {
            console.log(`❌ Error during conversion flow: ${error.message}`);
            await this.saveErrorScreenshot(page, `conversion-flow-error-${error.message.substring(0, 30)}`);
            return false;
        }
    }

    async saveCookiesToFile(cookies, username) {
        try {
            const success = await saveInstagramCookies(username, cookies);
            return success;
        } catch (error) {
            console.log(`❌ Failed to save cookies: ${error.message}`);
            return false;
        }
    }

    async runFullProcess(username, password, totpSecret = null) {
        console.log('🚀 Starting ENHANCED full Instagram automation process...');
        console.log('='.repeat(50));

        let cookies = null;
        let cookiesSaved = false;

        try {
            // Setup browser
            if (!(await this.setupBrowser())) {
                console.log('❌ Failed to setup browser');
                return [false, null, false];
            }

            // Step 1: Login and extract cookies
            console.log('\n🔐 Step 1: Login to Instagram and extract cookies...');
            cookies = await this.loginToInstagram(username, password, totpSecret);

            if (!cookies || Object.keys(cookies).length === 0) {
                console.log('❌ Failed to extract cookies');
                return [false, null, false];
            }

            console.log(`✅ Cookies extracted successfully (${Object.keys(cookies).length} cookies)`);

            // Step 2: Save cookies
            console.log('\n💾 Step 2: Saving cookies to file...');
            cookiesSaved = await this.saveCookiesToFile(cookies, username);

            if (cookiesSaved) {
                console.log('✅ Cookies saved successfully');
            } else {
                console.log('⚠️  Failed to save cookies, but continuing...');
            }

            // Step 3: Convert to professional (USE EXISTING SESSION!)
            console.log('\n🔄 Step 3: Converting account to professional...');
            const conversionSuccess = await this.convertToProfessionalAccount(username, true);  // true = use existing logged-in session

            if (conversionSuccess) {
                console.log('\n🎉 Full process completed successfully!');
                return [true, cookies, cookiesSaved];
            } else {
                console.log('❌ Professional conversion failed');
                return [false, cookies, cookiesSaved];
            }
        } catch (error) {
            console.log(`❌ Exception during automation: ${error.message}`);
            if (cookiesSaved && cookies) {
                console.log('✅ Cookies were saved successfully before error');
                return [false, cookies, cookiesSaved];
            }
            return [false, cookies, cookiesSaved];
        } finally {
            await this.cleanup();
        }
    }

    async retryProfessionalConversionOnly(username) {
        console.log('🔄 Retrying professional conversion only (Smart Cookie Login)...');
        console.log('='.repeat(50));

        try {
            // Load cookies from file
            const { loadInstagramCookies } = await import('./CookieManager.js');
            const cookies = await loadInstagramCookies(username);

            if (!cookies) {
                console.log(`❌ No cookies found for username: ${username}`);
                return false;
            }

            console.log(`✅ Loaded cookies for ${username} (${Object.keys(cookies).length} cookies)`);

            // Setup browser
            if (!(await this.setupBrowser())) {
                console.log('❌ Failed to setup browser');
                return false;
            }

            console.log('🍪 Logging in with cookies...');
            
            // Navigate to Instagram first
            await this.safeGoto('https://www.instagram.com/');
            await delay(1000); // ⚡ Reduced delay

            // Set cookies to login
            const puppeteerCookies = Object.entries(cookies).map(([name, value]) => ({
                name,
                value: String(value),
                domain: '.instagram.com',
                path: '/',
                secure: true,
                httpOnly: false
            }));

            await this.page.setCookie(...puppeteerCookies);
            console.log(`✅ ${puppeteerCookies.length} cookies loaded`);

            // Reload to apply cookies
            await this.safeGoto('https://www.instagram.com/');
            await delay(1500); // ⚡ Reduced delay

            // Verify login
            const currentUrl = this.page.url();
            if (currentUrl.includes('/accounts/login')) {
                console.log('❌ Cookie login failed - redirected to login page');
                console.log('⚠️  Cookies might be expired. Please run full process to re-login.');
                await this.cleanup();
                return false;
            }

            console.log('✅ Cookie login successful!');

            // Convert to professional using existing logged-in session
            console.log('🔄 Starting professional conversion...');
            const success = await this.convertToProfessionalAccount(username, true);  // ✅ Fixed signature!

            if (success) {
                console.log('\n🎉 Professional conversion completed successfully!');
                await this.cleanup();
                return true;
            } else {
                console.log('❌ Professional account conversion failed');
                await this.cleanup();
                return false;
            }
        } catch (error) {
            console.log(`❌ Exception during conversion retry: ${error.message}`);
            console.error(error.stack);
            await this.cleanup();
            return false;
        }
    }
}
