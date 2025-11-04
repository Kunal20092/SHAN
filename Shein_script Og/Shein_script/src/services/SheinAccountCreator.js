/**
 * Shein Account Creator
 * Port of: shein_account_creator.py
 */

import axios from 'axios';
import https from 'https';
import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';
import { randomInt, randomString, delay } from '../utils/helpers.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export class SheinAccountCreator {
    constructor() {
        console.log('🎲 Initializing new SheinAccountCreator with randomization...');
        this.session = axios.create({
            validateStatus: () => true, // Don't throw on any status
            timeout: 15000,
            httpsAgent: new https.Agent({
                rejectUnauthorized: false // Disable SSL verification like Python
            })
        });
        this.baseUrl = 'https://www.sheinindia.in';
        this.mobileNumber = null;
        this.sessionData = {};
        this._setRandomizedHeaders();
        this.lastOtpData = null;
        this.sessionInitialized = false;
        this.accountData = null;
        this.instagramConnected = false;
        // Cookie storage similar to Python's requests.Session.cookies
        this.cookieJar = new Map(); // Store cookies as name -> value pairs
        console.log('✅ SheinAccountCreator initialized with randomized headers')
        
        // Add response interceptor to automatically extract cookies from all responses
        this.session.interceptors.response.use(
            (response) => {
                // Extract cookies from every response (like Python requests.Session does)
                this._updateCookiesFromResponse(response);
                return response;
            },
            (error) => {
                // Also extract cookies from error responses
                if (error.response) {
                    this._updateCookiesFromResponse(error.response);
                }
                return Promise.reject(error);
            }
        );
    }
    
    /**
     * Extract cookies from Set-Cookie headers and store them (similar to Python requests.Session)
     */
    _updateCookiesFromResponse(response) {
        if (response.headers['set-cookie']) {
            const setCookieHeaders = Array.isArray(response.headers['set-cookie']) 
                ? response.headers['set-cookie'] 
                : [response.headers['set-cookie']];
            
            setCookieHeaders.forEach(setCookie => {
                // Parse Set-Cookie header: "name=value; path=/; domain=.example.com; HttpOnly"
                const cookiePart = setCookie.split(';')[0].trim();
                const [name, ...valueParts] = cookiePart.split('=');
                const value = valueParts.join('=');
                
                if (name && value) {
                    this.cookieJar.set(name.trim(), value.trim());
                }
            });
            
            // Update Cookie header for future requests
            this._updateCookieHeader();
        }
    }
    
    /**
     * Update the Cookie header from cookie jar (similar to Python requests.Session)
     */
    _updateCookieHeader() {
        const cookieString = Array.from(this.cookieJar.entries())
            .map(([name, value]) => `${name}=${value}`)
            .join('; ');
        
        if (cookieString) {
            // Ensure headers object exists
            if (!this.session.defaults.headers) {
                this.session.defaults.headers = {};
            }
            if (!this.session.defaults.headers.common) {
                this.session.defaults.headers.common = {};
            }
            
            this.session.defaults.headers['Cookie'] = cookieString;
            this.session.defaults.headers.common['Cookie'] = cookieString;
        }
    }
    
    /**
     * Get a cookie value by name (similar to Python's session.cookies.get('name'))
     */
    _getCookie(name) {
        return this.cookieJar.get(name) || null;
    }

    setMobileNumber(mobileNumber) {
        this.mobileNumber = mobileNumber;
        // Generate and store consistent session data for this mobile number
        if (!this.sessionData[mobileNumber]) {
            this.sessionData[mobileNumber] = {
                userAgent: this._generateConsistentUserAgent(),
                sessionInitialized: false
            };
        }
        // Apply the stored user agent to the current session
        if (!this.session.defaults.headers) {
            this.session.defaults.headers = {};
        }
        if (!this.session.defaults.headers.common) {
            this.session.defaults.headers.common = {};
        }
        this.session.defaults.headers['user-agent'] = this.sessionData[mobileNumber].userAgent;
        this.session.defaults.headers.common['user-agent'] = this.sessionData[mobileNumber].userAgent;
    }

    _generateConsistentUserAgent() {
        // Use a fixed seed based on mobile number to ensure consistency
        let seed = 0;
        if (this.mobileNumber) {
            for (const char of this.mobileNumber) {
                seed += char.charCodeAt(0);
            }
            seed = seed % 1000;
        }

        // Browser versions
        const chromeVersions = ['140', '139', '138', '137', '136'];
        const chromeVersion = chromeVersions[seed % chromeVersions.length];

        // User agents
        const userAgents = [
            `Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${chromeVersion}.0.0.0 Safari/537.36`,
            `Mozilla/5.0 (Windows NT 10.0; WOW64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${chromeVersion}.0.0.0 Safari/537.36`,
            `Mozilla/5.0 (Macintosh; Intel Mac OS X 10_${randomInt(10, 15)}_${randomInt(1, 9)}) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${chromeVersion}.0.0.0 Safari/537.36`,
            `Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${chromeVersion}.0.0.0 Safari/537.36`
        ];

        return userAgents[seed % userAgents.length];
    }

    _generateRandomIp() {
        return `192.168.${randomInt(1, 254)}.${randomInt(1, 254)}`;
    }

    _setRandomizedHeaders() {
        // If we have a mobile number, use the consistent user agent for this session
        let userAgent;
        if (this.mobileNumber && this.sessionData[this.mobileNumber]) {
            userAgent = this.sessionData[this.mobileNumber].userAgent;
        } else {
            userAgent = this._generateConsistentUserAgent();
            if (this.mobileNumber) {
                this.sessionData[this.mobileNumber] = {
                    userAgent: userAgent,
                    sessionInitialized: false
                };
            }
        }

        // Randomize browser versions
        const chromeVersions = ['140', '139', '138', '137', '136'];
        const chromeVersion = chromeVersions[randomInt(0, chromeVersions.length - 1)];

        // Randomize sec-ch-ua values
        const secChUaValues = [
            `"Chromium";v="${chromeVersion}", "Not=A?Brand";v="24", "Google Chrome";v="${chromeVersion}"`,
            `"Google Chrome";v="${chromeVersion}", "Chromium";v="${chromeVersion}", "Not=A?Brand";v="24"`,
            `"Not=A?Brand";v="24", "Chromium";v="${chromeVersion}", "Google Chrome";v="${chromeVersion}"`
        ];

        // Randomize sec-ch-ua-platform
        const platforms = ['"Windows"', '"macOS"', '"Linux"', '"Android"', '"iOS"'];

        // Randomize accept-language
        const languages = [
            'en-US,en;q=0.9',
            'en-GB,en;q=0.9,en-US;q=0.8',
            'en;q=0.9,en-US;q=0.8',
            'en-US;q=0.9,en;q=0.8'
        ];

        // Randomize viewport width
        const viewportWidth = randomInt(128, 256) * 10;

        // Ensure headers structure exists (axios uses defaults.headers.common for common headers)
        if (!this.session.defaults.headers) {
            this.session.defaults.headers = {};
        }
        if (!this.session.defaults.headers.common) {
            this.session.defaults.headers.common = {};
        }

        // Set headers (axios uses common for common headers, but we can also set directly)
        const headers = {
            'sec-ch-ua': secChUaValues[randomInt(0, secChUaValues.length - 1)],
            'sec-ch-ua-mobile': randomInt(0, 1) === 0 ? '?0' : '?1',
            'sec-ch-ua-platform': platforms[randomInt(0, platforms.length - 1)],
            'upgrade-insecure-requests': '1',
            'user-agent': userAgent,
            'accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8,application/signed-exchange;v=b3;q=0.7',
            'sec-fetch-site': 'none',
            'sec-fetch-mode': 'navigate',
            'sec-fetch-user': '?1',
            'sec-fetch-dest': 'document',
            'accept-encoding': 'gzip, deflate, br, zstd',
            'accept-language': languages[randomInt(0, languages.length - 1)],
            'priority': 'u=0, i',
            'dnt': randomInt(0, 1).toString(),
            'viewport-width': viewportWidth.toString(),
            'ect': ['4g', '3g', '2g'][randomInt(0, 2)],
            'rtt': [50, 100, 200, 300][randomInt(0, 3)].toString(),
            'downlink': [10, 50, 100, 200][randomInt(0, 3)].toString()
        };

        // Apply headers to both direct and common (for axios compatibility)
        Object.assign(this.session.defaults.headers, headers);
        Object.assign(this.session.defaults.headers.common, headers);
    }

    async initializeSession() {
        // Check if session is already initialized for this mobile number
        if (this.mobileNumber && this.sessionData[this.mobileNumber]?.sessionInitialized) {
            console.log(`Session already initialized for mobile number ${this.mobileNumber}`);
            return true;
        }

        // Add a small delay to mimic human behavior
        await delay(randomInt(500, 1500));

        try {
            // Log the user agent being used
            const userAgent = (this.session.defaults.headers && this.session.defaults.headers['user-agent']) || 
                             (this.session.defaults.headers && this.session.defaults.headers.common && this.session.defaults.headers.common['user-agent']) ||
                             'Unknown';
            console.log(`Initializing session with user agent: ${userAgent}`);

            // Show current cookies before initialization
            console.log('Current cookies before initialization:');
            const cookieHeader = (this.session.defaults.headers && this.session.defaults.headers['Cookie']) || 
                                (this.session.defaults.headers && this.session.defaults.headers.common && this.session.defaults.headers.common['Cookie']) || 
                                '';
            if (cookieHeader) {
                console.log(`  ${cookieHeader}`);
            }

            // Make initial request
            console.log(`Making initial request to ${this.baseUrl}/`);
            const response = await this.session.get(`${this.baseUrl}/`);

            console.log(`Initial request response status: ${response.status}`);

            // Extract cookies from response (like Python requests.Session does)
            this._updateCookiesFromResponse(response);

            // Show cookies after initial request
            console.log('Cookies after initial request:');
            if (response.headers['set-cookie']) {
                response.headers['set-cookie'].forEach(cookie => {
                    console.log(`  ${cookie}`);
                });
            }

            // Update headers for API requests
            const apiHeaders = {
                'accept': 'application/json, text/plain, */*',
                'content-type': 'application/json',
                'origin': 'https://www.sheinindia.in',
                'sec-fetch-site': 'same-origin',
                'sec-fetch-mode': 'cors',
                'sec-fetch-dest': 'empty',
                'x-tenant-id': 'SHEIN'
            };
            // Ensure headers structure exists
            if (!this.session.defaults.headers) {
                this.session.defaults.headers = {};
            }
            if (!this.session.defaults.headers.common) {
                this.session.defaults.headers.common = {};
            }
            Object.assign(this.session.defaults.headers, apiHeaders);
            Object.assign(this.session.defaults.headers.common, apiHeaders);
            console.log('Updated session headers for API requests');

            // Mark session as initialized for this mobile number
            if (this.mobileNumber) {
                if (!this.sessionData[this.mobileNumber]) {
                    this.sessionData[this.mobileNumber] = {};
                }
                this.sessionData[this.mobileNumber].sessionInitialized = true;
                console.log(`Marked session as initialized for mobile number ${this.mobileNumber}`);
            }

            this.sessionInitialized = true;
            return true;
        } catch (error) {
            console.log(`Exception during session initialization: ${error.message}`);
            return true; // Continue anyway
        }
    }

    async accountCheck(mobileNumber) {
        // Only create new session if not already initialized
        if (!this.sessionInitialized) {
            if (!(await this.initializeSession())) {
                return null;
            }
        }

        const url = `${this.baseUrl}/api/auth/accountCheck`;

        const payload = {
            mobileNumber: mobileNumber
        };

        // Add a minimal delay before making the API request
        await delay(randomInt(100, 500));

        try {
            const response = await this.session.post(url, payload);

            if (response.status === 200) {
                try {
                    const data = response.data;
                    // Check if account exists based on the response structure
                    if (data.success && data.maskedEmailId) {
                        return { exists: true, data };
                    } else if (data.success === false) {
                        return { exists: false, data };
                    } else {
                        return { exists: null, data };
                    }
                } catch (error) {
                    return null;
                }
            } else {
                return null;
            }
        } catch (error) {
            console.log(`Exception during account check: ${error.message}`);
            return null;
        }
    }

    generateRandomData() {
        // Indian first names
        const indianNames = [
            'Aarav', 'Vivaan', 'Aditya', 'Arjun', 'Reyansh', 'Atharv', 'Krish', 'Ishaan', 'Shaurya', 'Aryan',
            'Vihaan', 'Advik', 'Kabir', 'Anay', 'Ayaan', 'Dhruv', 'Kai', 'Rudra', 'Arnav', 'Aadi',
            'Sai', 'Reyansh', 'Krishna', 'Raghav', 'Parth', 'Yash', 'Dev', 'Rohan', 'Veer', 'Aarush',
            'Arya', 'Diya', 'Anaya', 'Ira', 'Aahana', 'Shanaya', 'Kyra', 'Siya', 'Aarohi', 'Anika',
            'Kavya', 'Prisha', 'Riya', 'Saanvi', 'Anvi', 'Meera', 'Reva', 'Ishita', 'Tanvi', 'Zara'
        ];

        // Select a random Indian name
        const firstName = indianNames[randomInt(0, indianNames.length - 1)];

        // Generate random email with more realistic domains
        const emailDomains = ['@gmail.com', '@yahoo.com', '@outlook.com', '@hotmail.com', '@icloud.com'];
        const randomChars = randomString(randomInt(6, 12));
        const email = randomChars + emailDomains[randomInt(0, emailDomains.length - 1)];

        // Random gender
        const genders = ['Male', 'Female'];
        const gender = genders[randomInt(0, genders.length - 1)];

        return {
            first_name: firstName,
            email: email,
            gender: gender
        };
    }

    async signupSendOtp(mobileNumber) {
        // Initialize session to get fresh cookies
        if (!(await this.initializeSession())) {
            return null;
        }

        const url = `${this.baseUrl}/api/auth/signupSendOTP`;

        // Generate random data
        const randomData = this.generateRandomData();

        const payload = {
            firstName: randomData.first_name,
            login: randomData.email,
            genderType: randomData.gender,
            mobileNumber: mobileNumber,
            requestType: 'SENDOTP',
            newDesign: false
        };

        // Add a minimal delay before making the API request
        await delay(randomInt(200, 800));

        try {
            const response = await this.session.post(url, payload);

            if (response.status === 200) {
                try {
                    const data = response.data;
                    // Store OTP data temporarily (but DON'T save to file yet - wait for verification)
                    this.lastOtpData = data;
                    return data;
                } catch (error) {
                    return null;
                }
            } else {
                return null;
            }
        } catch (error) {
            return null;
        }
    }

    async signupVerifyOtp(mobileNumber, otp) {
        // Initialize session only if not already initialized
        if (!this.sessionInitialized) {
            if (!(await this.initializeSession())) {
                return null;
            }
        }

        const url = `${this.baseUrl}/api/auth/signupAuthUser`;

        // Generate random data
        const randomData = this.generateRandomData();

        const payload = {
            firstName: randomData.first_name,
            login: randomData.email,
            genderType: randomData.gender,
            mobileNumber: mobileNumber,
            requestType: 'AUTHUSER',
            newDesign: false,
            otp: otp
        };

        // Add a minimal delay before making the API request
        await delay(randomInt(200, 800));

        try {
            const response = await this.session.post(url, payload);

            if (response.status === 200) {
                try {
                    const data = response.data;
                    // Save account data for later use
                    this.accountData = data;
                    // Save the data to a file
                    await this._saveAccountData(mobileNumber, data, response);
                    return data;
                } catch (error) {
                    return null;
                }
            } else {
                return null;
            }
        } catch (error) {
            return null;
        }
    }

    async sendLoginOtp(mobileNumber) {
        // Initialize session to get fresh cookies
        if (!(await this.initializeSession())) {
            return null;
        }

        const url = `${this.baseUrl}/api/auth/generateLoginOTP`;

        const payload = {
            mobileNumber: mobileNumber
        };

        // Add a minimal delay before making the API request
        await delay(randomInt(200, 800));

        try {
            const response = await this.session.post(url, payload);

            if (response.status === 200) {
                try {
                    const data = response.data;
                    return data;
                } catch (error) {
                    return null;
                }
            } else {
                return null;
            }
        } catch (error) {
            return null;
        }
    }

    async verifyLoginOtp(mobileNumber, otp) {
        // Initialize session only if not already initialized
        if (!this.sessionInitialized) {
            if (!(await this.initializeSession())) {
                return null;
            }
        }

        const url = `${this.baseUrl}/api/auth/login`;

        const payload = {
            mobileNumber: mobileNumber,
            otp: otp,
            username: mobileNumber
        };

        // Add a minimal delay before making the API request
        await delay(randomInt(200, 800));

        try {
            const response = await this.session.post(url, payload);

            if (response.status === 200) {
                try {
                    const data = response.data;
                    // Save account data for later use if it contains access_token
                    if (data && (data.access_token || (data.serviceRes && data.serviceRes.access_token))) {
                        this.accountData = data;
                        // Save the data to a file
                        await this._saveAccountData(mobileNumber, data, response);
                    }
                    return data;
                } catch (error) {
                    return null;
                }
            } else {
                return null;
            }
        } catch (error) {
            return null;
        }
    }

    async _saveAccountData(mobileNumber, accountData, response) {
        try {
            // Create accounts directory if it doesn't exist
            const accountsDir = path.join(__dirname, '..', '..', 'data', 'accounts');
            await fs.mkdir(accountsDir, { recursive: true });
            console.log('Created/verified accounts directory');

            // Prepare data to save
            const headers = this.session.defaults.headers || {};
            const userAgent = headers['user-agent'] || (headers.common && headers.common['user-agent']) || '';
            
            // Convert cookie jar Map to plain object for JSON serialization
            const cookiesObject = {};
            for (const [name, value] of this.cookieJar.entries()) {
                cookiesObject[name] = value;
            }
            
            const savedData = {
                mobile_number: mobileNumber,
                timestamp: new Date().toISOString(),
                account_data: accountData,
                cookies: cookiesObject,
                headers: headers,
                user_agent: userAgent
            };
            
            console.log(`Saving ${this.cookieJar.size} cookies to file`);

            console.log(`Prepared data to save: ${Object.keys(savedData).join(', ')}`);

            // Save to JSON file
            const filename = path.join(accountsDir, `${mobileNumber}.json`);
            await fs.writeFile(filename, JSON.stringify(savedData, null, 2), 'utf-8');

            console.log(`Account data saved to: ${filename}`);
        } catch (error) {
            console.log(`Exception during account data saving: ${error.message}`);
        }
    }

    async loadAccountData(mobileNumber) {
        try {
            // Construct filename
            const filename = path.join(__dirname, '..', '..', 'data', 'accounts', `${mobileNumber}.json`);
            console.log(`Attempting to load account data from: ${filename}`);

            // Load data from JSON file
            const fileContent = await fs.readFile(filename, 'utf-8');
            const savedData = JSON.parse(fileContent);

            console.log(`Successfully loaded account data from ${filename}`);

            // Set the account data in the creator
            this.accountData = savedData.account_data || {};
            console.log(`Account data loaded: ${!!this.accountData}`);

            // Restore cookies from saved data (CRITICAL for session persistence)
            // First try from cookies object
            if (savedData.cookies && typeof savedData.cookies === 'object' && Object.keys(savedData.cookies).length > 0) {
                // Clear existing cookies
                this.cookieJar.clear();
                
                // Load cookies from saved data
                for (const [name, value] of Object.entries(savedData.cookies)) {
                    this.cookieJar.set(name, value);
                }
                
                // Update the Cookie header
                this._updateCookieHeader();
                console.log(`Restored ${this.cookieJar.size} cookies from file`);
            } else {
                // Fallback: Parse cookies from Cookie header in saved headers
                const cookieHeader = savedData.headers?.['Cookie'] || savedData.headers?.common?.['Cookie'] || '';
                if (cookieHeader) {
                    console.log('Extracting cookies from saved Cookie header...');
                    this.cookieJar.clear();
                    
                    // Parse Cookie header: "name1=value1; name2=value2; ..."
                    const cookies = cookieHeader.split(';');
                    for (const cookie of cookies) {
                        const trimmed = cookie.trim();
                        const eqIndex = trimmed.indexOf('=');
                        if (eqIndex > 0) {
                            const name = trimmed.substring(0, eqIndex);
                            const value = trimmed.substring(eqIndex + 1);
                            if (name && value) {
                                this.cookieJar.set(name, value);
                            }
                        }
                    }
                    
                    // Update the Cookie header
                    this._updateCookieHeader();
                    console.log(`Extracted ${this.cookieJar.size} cookies from Cookie header`);
                }
            }

            // Set headers
            if (savedData.headers) {
                // Ensure headers structure exists
                if (!this.session.defaults.headers) {
                    this.session.defaults.headers = {};
                }
                if (!this.session.defaults.headers.common) {
                    this.session.defaults.headers.common = {};
                }
                Object.assign(this.session.defaults.headers, savedData.headers);
                Object.assign(this.session.defaults.headers.common, savedData.headers);
                console.log(`Loaded ${Object.keys(savedData.headers).length} headers from file`);
            }

            // Set user agent if available
            if (savedData.user_agent) {
                // Ensure headers structure exists
                if (!this.session.defaults.headers) {
                    this.session.defaults.headers = {};
                }
                if (!this.session.defaults.headers.common) {
                    this.session.defaults.headers.common = {};
                }
                this.session.defaults.headers['user-agent'] = savedData.user_agent;
                this.session.defaults.headers.common['user-agent'] = savedData.user_agent;
                console.log(`Loaded user agent from account data: ${savedData.user_agent}`);
            }

            // Mark session as initialized
            this.sessionInitialized = true;
            if (this.mobileNumber) {
                if (!this.sessionData[this.mobileNumber]) {
                    this.sessionData[this.mobileNumber] = {};
                }
                this.sessionData[this.mobileNumber].sessionInitialized = true;
            }

            return true;
        } catch (error) {
            console.log(`Exception during account data loading: ${error.message}`);
            return false;
        }
    }

    getInstagramAuthUrl() {
        return 'https://www.instagram.com/oauth/authorize?client_id=713904474873404&redirect_uri=https://sheinverse.galleri5.com/instagram&response_type=code&scope=instagram_business_basic';
    }

    /**
     * Check user profile to see if Instagram is already connected
     * Uses the same auth flow pattern as connectInstagram()
     * Only called for login (existing accounts), not signup
     */
    async checkUserProfile() {
        try {
            console.log('🔍 Checking user profile for existing Instagram connection...');
            
            // Check if we have account data
            if (!this.accountData) {
                // Try to load account data from file
                if (this.mobileNumber) {
                    const accountFile = path.join(__dirname, '..', '..', 'data', 'accounts', `${this.mobileNumber}.json`);
                    try {
                        await fs.access(accountFile);
                        console.log('Loading existing account data for profile check...');
                        if (await this.loadAccountData(this.mobileNumber)) {
                            console.log('Account data loaded successfully');
                        } else {
                            console.log('Failed to load account data');
                            return { success: false, has_instagram: false, error: 'Failed to load account data' };
                        }
                    } catch {
                        console.log('No account data found');
                        return { success: false, has_instagram: false, error: 'No account data found' };
                    }
                } else {
                    return { success: false, has_instagram: false, error: 'No mobile number set' };
                }
            }

            // Generate creator token (same pattern as connectInstagram)
            console.log('Generating creator token for profile check...');
            const accessToken = await this._generateCreatorToken();

            if (!accessToken) {
                console.log('Failed to generate creator token for profile check');
                return { success: false, has_instagram: false, error: 'Failed to generate creator token' };
            }

            console.log(`Creator token generated: ${accessToken.substring(0, 50)}...`);

            // Extract member_id from token (same pattern as connectInstagram)
            let memberId = null;
            try {
                const payload = accessToken.split('.')[1];
                const paddedPayload = payload + '='.repeat((4 - payload.length % 4) % 4);
                const decodedPayload = Buffer.from(paddedPayload, 'base64').toString('utf-8');
                const tokenData = JSON.parse(decodedPayload);
                // Try uuid first (this is the customerUuid), then pkId, then sub as last resort
                memberId = tokenData.uuid || tokenData.pkId || tokenData.sub;
                console.log(`Member ID from token: ${memberId}`);
            } catch (error) {
                console.log(`Could not decode token: ${error.message}`);
            }

            // Fallback 1: Try CI cookie (same as connectInstagram)
            if (!memberId || memberId.includes('@') || memberId.includes('shein_')) {
                const ciCookie = this._getCookie('CI');
                if (ciCookie) {
                    memberId = ciCookie;
                    console.log(`Using CI cookie as member_id: ${memberId}`);
                }
            }
            
            // Fallback 2: Try from accountData (same as connectInstagram)
            if (!memberId || memberId.includes('@') || memberId.includes('shein_')) {
                if (this.accountData?.profileResponse?.customerUuid) {
                    memberId = this.accountData.profileResponse.customerUuid;
                    console.log(`Using customerUuid from accountData: ${memberId}`);
                } else if (this.accountData?.profileResponse?.identity) {
                    memberId = this.accountData.profileResponse.identity;
                    console.log(`Using identity from accountData: ${memberId}`);
                } else if (this.accountData?.serviceRes?.uuid) {
                    memberId = this.accountData.serviceRes.uuid;
                    console.log(`Using uuid from serviceRes: ${memberId}`);
                }
            }

            if (!memberId) {
                console.log('Could not extract member ID for profile check');
                return { success: false, has_instagram: false, error: 'Could not extract member ID' };
            }

            // Make request to /api/v1/user endpoint
            const url = 'https://shein-creator-backend-151437891745.asia-south1.run.app/api/v1/user';
            
            // Use same header pattern as connectInstagram, with session's user-agent
            const userAgent = (this.session.defaults.headers && this.session.defaults.headers['user-agent']) || 
                             (this.session.defaults.headers && this.session.defaults.headers.common && this.session.defaults.headers.common['user-agent']) ||
                             'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Safari/537.36';
            
            const headers = {
                'authorization': `Bearer ${accessToken}`,
                'x-member-id': memberId.toString(),
                'x-tenant-id': 'SHEIN',
                'user-agent': userAgent,
                'content-type': 'application/json',
                'accept': '*/*',
                'origin': 'https://sheinverse.galleri5.com',
                'sec-fetch-site': 'cross-site',
                'sec-fetch-mode': 'cors',
                'sec-fetch-dest': 'empty',
                'referer': 'https://sheinverse.galleri5.com/',
                'sec-ch-ua': '"Google Chrome";v="141", "Not?A_Brand";v="8", "Chromium";v="141"',
                'sec-ch-ua-platform': '"Windows"',
                'sec-ch-ua-mobile': '?0',
                'dnt': '1',
                'accept-encoding': 'gzip, deflate, br, zstd',
                'accept-language': 'en-IN,en;q=0.9,hi-IN;q=0.8,hi;q=0.7,en-US;q=0.6,en-GB;q=0.5,yo;q=0.4,ca;q=0.3',
                'priority': 'u=1, i'
            };

            console.log('Calling /api/v1/user endpoint to check profile...');
            const response = await this.session.get(url, { headers });

            console.log(`Profile API response status: ${response.status}`);

            if (response.status === 200) {
                const data = response.data || {};
                console.log('Profile data received:', JSON.stringify(data, null, 2));
                
                // Extract user_data from response
                const userData = data.user_data || data;
                
                // Check if Instagram is connected (new structure: user_data.instagram_data)
                const instagramData = userData?.instagram_data || {};
                const hasInstagram = !!(instagramData?.connected === true || instagramData?.username);
                const instagramUsername = instagramData?.username || userData?.instagram_username || data?.instagram_username || null;
                
                // Extract voucher data (new structure: user_data.voucher_data)
                const voucherData = userData?.voucher_data || userData?.vouchers?.[0] || data?.voucher_data || data?.voucher || null;
                const voucherCode = voucherData?.voucher_code || userData?.voucher_code || data?.voucher_code || null;
                const voucherAmount = voucherData?.voucher_amount || userData?.voucher_amount || data?.voucher_amount || null;
                
                console.log(`Instagram connected: ${hasInstagram}`);
                if (hasInstagram) {
                    console.log(`Instagram username: ${instagramUsername}`);
                    console.log(`Voucher code: ${voucherCode}`);
                    console.log(`Voucher amount: ${voucherAmount}`);
                }
                
                return {
                    success: true,
                    has_instagram: hasInstagram,
                    instagram_username: instagramUsername,
                    voucher_code: voucherCode,
                    voucher_amount: voucherAmount,
                    voucher_data: voucherData,
                    user_data: userData,
                    instagram_data: instagramData,
                    tier_data: userData?.tier_data || data?.tier_data,
                    full_data: data
                };
            } else {
                console.log(`Profile API returned status ${response.status}`);
                return {
                    success: false,
                    has_instagram: false,
                    status_code: response.status,
                    error: response.data?.message || response.data?.error || 'Failed to fetch profile'
                };
            }
        } catch (error) {
            console.log(`Exception in checkUserProfile: ${error.message}`);
            return {
                success: false,
                has_instagram: false,
                error: error.message
            };
        }
    }

    async _generateCreatorToken() {
        try {
            const url = 'https://www.sheinindia.in/api/galleri5/generate-token';
            const headers = {
                'accept': '*/*',
                'content-type': 'application/json',
                'origin': 'https://www.sheinindia.in',
                'referer': 'https://www.sheinindia.in/sheinverse',
                'sec-fetch-site': 'same-origin',
                'sec-fetch-mode': 'cors',
                'sec-fetch-dest': 'empty'
            };
            
            // Get user-agent safely
            const userAgent = (this.session.defaults.headers && this.session.defaults.headers['user-agent']) || 
                             (this.session.defaults.headers && this.session.defaults.headers.common && this.session.defaults.headers.common['user-agent']) ||
                             '';
            if (userAgent) {
                headers['user-agent'] = userAgent;
            }
            
            // Include existing cookies from cookie jar
            this._updateCookieHeader();
            const cookieHeader = (this.session.defaults.headers && this.session.defaults.headers['Cookie']) || 
                                (this.session.defaults.headers && this.session.defaults.headers.common && this.session.defaults.headers.common['Cookie']) || 
                                '';
            if (cookieHeader) {
                headers['Cookie'] = cookieHeader;
            }
            
            const payload = { gender: 'M' };
            
            const resp = await this.session.post(url, payload, { headers });
            
            // Extract cookies from Set-Cookie headers (like Python requests.Session does)
            this._updateCookiesFromResponse(resp);
            
            if (resp.status === 200) {
                try {
                    const data = resp.data;
                    return data.token;
                } catch (error) {
                    return null;
                }
            }
            return null;
        } catch (error) {
            return null;
        }
    }

    async connectInstagram(instagramCode) {
        try {
            // Check if we have account data
            if (!this.accountData) {
                // Try to load account data from file
                if (this.mobileNumber) {
                    const accountFile = path.join(__dirname, '..', '..', 'data', 'accounts', `${this.mobileNumber}.json`);
                    try {
                        await fs.access(accountFile);
                        console.log('Loading existing account data...');
                        if (await this.loadAccountData(this.mobileNumber)) {
                            console.log('Account data loaded successfully');
                        } else {
                            console.log('Failed to load account data');
                            return {
                                success: false,
                                error: 'No Shein account data found. Please create an account first.'
                            };
                        }
                    } catch {
                        console.log('No account data found. Please create an account first.');
                        return {
                            success: false,
                            error: 'No Shein account data found. Please create an account first.'
                        };
                    }
                } else {
                    return {
                        success: false,
                        error: 'No Shein account data found. Please create an account first.'
                    };
                }
            }

            // Generate creator token
            console.log('Generating creator token via /api/galleri5/generate-token...');
            const accessToken = await this._generateCreatorToken();

            if (!accessToken) {
                return {
                    success: false,
                    error: 'Failed to generate creator access token. Ensure you\'re logged in to Shein.'
                };
            }

            console.log(`Creator token generated: ${accessToken.substring(0, 50)}...`);

            // Extract member_id from the JWT token
            // Priority: uuid > pkId > sub (sub is often email, not uuid!)
            let memberId = null;
            try {
                const payload = accessToken.split('.')[1];
                const paddedPayload = payload + '='.repeat((4 - payload.length % 4) % 4);
                const decodedPayload = Buffer.from(paddedPayload, 'base64').toString('utf-8');
                const tokenData = JSON.parse(decodedPayload);
                // Try uuid first (this is the customerUuid), then pkId, then sub as last resort
                memberId = tokenData.uuid || tokenData.pkId || tokenData.sub;
                console.log(`Member ID from token: ${memberId}`);
            } catch (error) {
                console.log(`Could not decode token: ${error.message}`);
            }

            // Fallback 1: Try CI cookie (exactly like Python: self.session.cookies.get('CI'))
            if (!memberId || memberId.includes('@') || memberId.includes('shein_')) {
                const ciCookie = this._getCookie('CI');
                if (ciCookie) {
                    memberId = ciCookie;
                    console.log(`Using CI cookie as member_id: ${memberId}`);
                }
            }
            
            // Fallback 2: Try from accountData
            if (!memberId || memberId.includes('@') || memberId.includes('shein_')) {
                if (this.accountData?.profileResponse?.customerUuid) {
                    memberId = this.accountData.profileResponse.customerUuid;
                    console.log(`Using customerUuid from accountData: ${memberId}`);
                } else if (this.accountData?.profileResponse?.identity) {
                    memberId = this.accountData.profileResponse.identity;
                    console.log(`Using identity from accountData: ${memberId}`);
                } else if (this.accountData?.serviceRes?.uuid) {
                    memberId = this.accountData.serviceRes.uuid;
                    console.log(`Using uuid from serviceRes: ${memberId}`);
                }
            }

            if (!memberId) {
                return {
                    success: false,
                    error: 'Could not extract member ID from token or cookies'
                };
            }

            // Make request to Shein's Instagram API to exchange code
            const url = 'https://shein-creator-backend-151437891745.asia-south1.run.app/api/v4/instagram';

            const payload = {
                code: instagramCode,
                redirectUri: 'https://sheinverse.galleri5.com/instagram'
            };

            const headers = {
                'authorization': `Bearer ${accessToken}`,
                'x-member-id': memberId.toString(),
                'x-tenant-id': 'SHEIN',
                'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Safari/537.36',
                'content-type': 'application/json',
                'accept': '*/*',
                'origin': 'https://sheinverse.galleri5.com',
                'sec-fetch-site': 'cross-site',
                'sec-fetch-mode': 'cors',
                'sec-fetch-dest': 'empty',
                'referer': 'https://sheinverse.galleri5.com/'
            };

            console.log('Connecting to Shein backend...');

            const response = await this.session.post(url, payload, { headers });

            console.log(`Instagram API response status: ${response.status}`);
            
            // Parse response data (axios includes response.data even for error statuses)
            let responseData = {};
            try {
                responseData = response.data || {};
            } catch (err) {
                console.log(`Could not parse response data: ${err.message}`);
            }

            let couponCode = null;
            let voucherData = null;
            let userData = null;
            let tierData = null;
            let message = '';
            let data = responseData;

            if (response.status === 200) {
                console.log('API Response:', data);

                if (data && typeof data === 'object') {
                    voucherData = data.voucher;
                    userData = data.user_data;
                    tierData = data.tier_data;
                    message = data.message || '';

                    if (voucherData && typeof voucherData === 'object') {
                        couponCode = voucherData.voucher_code;
                        console.log(`Extracted voucher code: ${couponCode}`);
                    }

                    if (message === 'Instagram connection successful') {
                        console.log('Instagram connection confirmed successful by message');
                    }
                }
            } else {
                console.log(`Instagram API request failed with status code: ${response.status}`);
                // Log error details if available
                if (data && (data.message || data.error)) {
                    console.log(`Error details: ${data.message || data.error}`);
                }
            }

            // Success criteria:
            // 1. HTTP 200 status
            // 2. AND one of:
            //    - "Instagram connection successful" message (even without voucher - this happens during disconnection)
            //    - couponCode is present (first-time connection gives voucher)
            //    - data.success === true
            const success = response.status === 200 && (
                message === 'Instagram connection successful' ||
                couponCode !== null ||
                (data && data.success === true)
            );
            
            // Log for disconnection case (success message but no voucher)
            if (success && message === 'Instagram connection successful' && !couponCode) {
                console.log('✅ Connection successful (disconnection case: old Instagram replaced with new, no new voucher because same number can\'t have 2 vouchers)');
            }

            // Handle 409 Conflict specially (before checking success)
            if (response.status === 409) {
                console.log('⚠️ 409 Conflict: Instagram account already connected to another Shein account');
                const errorMsg = data?.message || data?.error || 'This Instagram account is already connected to a different Shein account. Please disconnect it first or use a different Instagram account.';
                return {
                    success: false,
                    error: errorMsg,
                    status_code: 409,
                    message: errorMsg
                };
            }

            const result = {
                success: success,
                message: success ? 'Instagram connected successfully!' : `Instagram connection failed with status ${response.status}`,
                data: data,
                coupon_code: couponCode,
                voucher_data: voucherData,
                user_data: userData,
                tier_data: tierData
            };

            if (success) {
                console.log('Instagram connection completed successfully!');
                this.instagramConnected = true;
            } else {
                console.log('Instagram connection failed!');
                result.status_code = response.status;
                result.error = result.message;
                // Add more context for non-success responses
                if (data?.message) {
                    result.error = data.message;
                }
                if (data?.error) {
                    result.error = data.error;
                }
            }

            return result;
        } catch (error) {
            console.log(`Exception in connectInstagram: ${error.message}`);
            return {
                success: false,
                error: 'An error occurred while connecting Instagram. Please check the logs and try again.',
                error_details: [error.message]
            };
        }
    }
}

