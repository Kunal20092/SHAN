/**
 * Main Fastify Server
 * Port of: app.py
 */

import Fastify from 'fastify';
import fastifyStatic from '@fastify/static';
import fastifyCookie from '@fastify/cookie';
import fastifySession from '@fastify/session';
import { fileURLToPath } from 'url';
import path from 'path';
import fs from 'fs/promises';
import { v4 as uuidv4 } from 'uuid';
import puppeteer from 'puppeteer-extra';
import StealthPlugin from 'puppeteer-extra-plugin-stealth';
import { SheinAccountCreator } from './services/SheinAccountCreator.js';
import { CombinedInstagramAutomation } from './services/InstagramAutomation.js';
import { InstagramAccountProcessor } from './services/InstagramProcessor.js';
import { loadInstagramCookies, listInstagramAccounts } from './services/CookieManager.js';
import { delay } from './utils/helpers.js';

// Use stealth plugin for Puppeteer
puppeteer.use(StealthPlugin());

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Create Fastify instance
const fastify = Fastify({
    logger: true
});

// Register plugins
await fastify.register(fastifyCookie);
await fastify.register(fastifySession, {
    secret: 'shein_account_manager_secret_key_2025_nodejs_migration',
    cookie: {
        secure: false, // Set to true in production with HTTPS
        maxAge: 24 * 60 * 60 * 1000 // 24 hours
    }
});

// Register static files
await fastify.register(fastifyStatic, {
    root: path.join(__dirname, '..', 'public'),
    prefix: '/'
});

// Store creator instances per session
const creatorInstances = new Map();

/**
 * Save voucher to file after successful Instagram connection
 * Extracts voucher from ALL possible locations and prevents duplicates
 */
async function saveVoucherToFile(mobileNumber, connectResult) {
    try {
        console.log(`\n📝 [VOUCHER SAVE] Starting voucher save process...`);
        console.log(`   Mobile: ${mobileNumber}`);
        console.log(`   ConnectResult keys: ${Object.keys(connectResult || {}).join(', ')}`);

        // Extract voucher code from ALL possible locations (order matters)
        let couponCode = null;
        let voucherAmount = null;
        let instagramUsername = 'unknown';

        // Method 1: Direct coupon_code (most reliable)
        if (connectResult.coupon_code) {
            const code = String(connectResult.coupon_code).trim();
            if (code && code !== 'N/A' && code !== 'null' && code !== 'undefined' && code.toLowerCase() !== 'none') {
                couponCode = code;
                console.log(`   ✅ Found coupon_code: ${couponCode}`);
            }
        }

        // Method 2: From voucher_data object (connectResult.voucher_data = data.voucher)
        if (!couponCode && connectResult.voucher_data) {
            const vd = connectResult.voucher_data;
            if (vd.voucher_code) {
                const code = String(vd.voucher_code).trim();
                if (code && code !== 'N/A' && code !== 'null' && code !== 'undefined') {
                    couponCode = code;
                    console.log(`   ✅ Found voucher_data.voucher_code: ${couponCode}`);
                }
            }
            if (!couponCode && vd.code) {
                const code = String(vd.code).trim();
                if (code && code !== 'N/A' && code !== 'null' && code !== 'undefined') {
                    couponCode = code;
                    console.log(`   ✅ Found voucher_data.code: ${couponCode}`);
                }
            }
        }

        // Method 3: From nested data.voucher structure
        if (!couponCode && connectResult.data && connectResult.data.voucher) {
            const vd = connectResult.data.voucher;
            if (vd.voucher_code) {
                const code = String(vd.voucher_code).trim();
                if (code && code !== 'N/A' && code !== 'null' && code !== 'undefined') {
                    couponCode = code;
                    console.log(`   ✅ Found data.voucher.voucher_code: ${couponCode}`);
                }
            }
            if (!couponCode && vd.code) {
                const code = String(vd.code).trim();
                if (code && code !== 'N/A' && code !== 'null' && code !== 'undefined') {
                    couponCode = code;
                    console.log(`   ✅ Found data.voucher.code: ${couponCode}`);
                }
            }
        }

        // Extract amount from all possible locations
        if (connectResult.voucher_data) {
            const vd = connectResult.voucher_data;
            voucherAmount = vd.voucher_amount || vd.amount || vd.amountValue || null;
        }
        if (!voucherAmount && connectResult.data && connectResult.data.voucher) {
            const vd = connectResult.data.voucher;
            voucherAmount = vd.voucher_amount || vd.amount || vd.amountValue || null;
        }

        // Extract Instagram username
        if (connectResult.user_data?.username) {
            instagramUsername = String(connectResult.user_data.username);
        }

        // Final validation
        if (!mobileNumber || !mobileNumber.toString().trim()) {
            console.log(`   ❌ Cannot save: Missing mobile number`);
            return false;
        }

        if (!couponCode || typeof couponCode !== 'string' || couponCode.trim().length === 0) {
            console.log(`   ❌ Cannot save: No valid voucher code found`);
            console.log(`      Checked: coupon_code=${connectResult.coupon_code}, voucher_data=${!!connectResult.voucher_data}, data.voucher=${!!connectResult.data?.voucher}`);
            return false;
        }

        // Clean coupon code
        couponCode = couponCode.trim();

        // Prepare file path
        const voucherFile = path.join(__dirname, '..', 'voucher.txt');
        const voucherDir = path.dirname(voucherFile);
        await fs.mkdir(voucherDir, { recursive: true });
        console.log(`   📁 Voucher file: ${voucherFile}`);

        // Read existing file to check for duplicates
        let fileContent = '';
        try {
            fileContent = await fs.readFile(voucherFile, 'utf-8');
            console.log(`   📄 Existing file has ${fileContent.split('\n').filter(l => l.trim()).length} lines`);
        } catch {
            console.log(`   📄 Creating new voucher.txt file`);
        }

        // Check for duplicates
        const mobilePattern = `${mobileNumber} |`;
        const mobileExists = fileContent.includes(mobilePattern);
        const codeExists = fileContent.includes(couponCode);

        if (mobileExists) {
            console.log(`   ⚠️  SKIP: Mobile number ${mobileNumber} already exists in voucher.txt`);
            return false;
        }

        if (codeExists) {
            console.log(`   ⚠️  SKIP: Voucher code ${couponCode} already exists in voucher.txt`);
            return false;
        }

        // Format amount
        let amountText = 'Amount Pending';
        if (voucherAmount) {
            const amountStr = String(voucherAmount).trim();
            if (amountStr && amountStr !== 'N/A' && amountStr !== 'null' && amountStr !== 'undefined') {
                const amountNum = parseFloat(amountStr);
                if (!isNaN(amountNum) && amountNum > 0) {
                    amountText = `₹${amountNum}`;
                }
            }
        }

        // Create voucher line
        const voucherLine = `${mobileNumber} | ${instagramUsername} | ${couponCode} | ${amountText}\n`;

        // Save to file
        await fs.appendFile(voucherFile, voucherLine, 'utf-8');

        console.log(`   ✅✅✅ VOUCHER SAVED SUCCESSFULLY! ✅✅✅`);
        console.log(`      Line: ${voucherLine.trim()}`);
        console.log(`      File: ${voucherFile}\n`);
        return true;

    } catch (err) {
        console.error(`   ❌❌❌ ERROR saving voucher: ${err.message}`);
        console.error(`   Stack: ${err.stack}\n`);
        return false;
    }
}

/**
 * Get or create a SheinAccountCreator instance for the current session
 */
function getCreatorInstance(request, mobileNumber = null) {
    let sessionId = request.session.get('session_id');
    if (!sessionId) {
        sessionId = uuidv4();
        request.session.set('session_id', sessionId);
        console.log(`🆕 New session created: ${sessionId.substring(0, 8)}...`);
    }

    if (!creatorInstances.has(sessionId)) {
        console.log(`🆕 Creating new SheinAccountCreator instance with fresh randomization`);
        creatorInstances.set(sessionId, new SheinAccountCreator());
    }

    const creator = creatorInstances.get(sessionId);

    // Set mobile number if provided
    if (mobileNumber) {
        creator.setMobileNumber(mobileNumber);
        request.session.set('mobile_number', mobileNumber);
    }

    return creator;
}

// ===== ROUTES =====

// Serve homepage
fastify.get('/', async (request, reply) => {
    return reply.sendFile('minimal.html');
});

// Clear session - IMPORTANT for starting fresh
fastify.post('/clear_session', async (request, reply) => {
    try {
        const sessionId = request.session.get('session_id');
        
        // Remove creator instance from memory
        if (sessionId && creatorInstances.has(sessionId)) {
            creatorInstances.delete(sessionId);
            console.log(`🗑️  Cleared creator instance for session: ${sessionId}`);
        }
        
        // Clear all session data by setting to null/undefined
        // Fastify session doesn't have .delete(), use .set(key, undefined)
        const keysToDelete = [
            'session_id',
            'mobile_number',
            'account_exists',
            'account_data',
            'last_otp_data',
            'instagram_connected',
            'instagram_username',
            'voucher_data'
        ];
        
        for (const key of keysToDelete) {
            request.session.set(key, undefined);
        }
        
        // Alternatively, destroy the entire session
        // request.session.destroy();
        
        console.log('✅ Session cleared successfully');
        
        return { success: true, message: 'Session cleared successfully' };
    } catch (error) {
        console.error('❌ Error clearing session:', error);
        return reply.code(500).send({ success: false, error: error.message });
    }
});

// Serve Instagram processor page
fastify.get('/instagram_processor', async (request, reply) => {
    return reply.sendFile('instagram_minimal.html');
});

// Check account
fastify.post('/check_account', async (request, reply) => {
    const { mobile_number } = request.body;

    if (!mobile_number || !/^\d{10}$/.test(mobile_number)) {
        return reply.code(400).send({ error: 'Invalid mobile number. Please enter exactly 10 digits.' });
    }

    // IMPORTANT: If mobile number changed, clear old session data to prevent cross-contamination
    const oldMobileNumber = request.session.get('mobile_number');
    if (oldMobileNumber && oldMobileNumber !== mobile_number) {
        console.log(`📱 Mobile number changed from ${oldMobileNumber} to ${mobile_number}`);
        console.log('🗑️  Clearing old session data to prevent contamination...');
        
        // Clear old session data (but keep session_id)
        const keysToDelete = [
            'mobile_number',
            'account_exists',
            'account_data',
            'last_otp_data',
            'instagram_connected',
            'instagram_username',
            'voucher_data'
        ];
        
        for (const key of keysToDelete) {
            request.session.set(key, undefined);
        }
        
        console.log('✅ Old session data cleared');
    }

    const creator = getCreatorInstance(request, mobile_number);

    const result = await creator.accountCheck(mobile_number);

    if (result === null) {
        return reply.code(500).send({ error: 'Failed to check account status' });
    }

    const exists = result.exists || false;

    // Store in session
    request.session.set('mobile_number', mobile_number);
    request.session.set('account_exists', exists);

    return { exists };
});

// Send OTP
fastify.post('/send_otp', async (request, reply) => {
    const { action } = request.body;
    const mobileNumber = request.session.get('mobile_number');

    if (!mobileNumber) {
        return reply.code(400).send({ error: 'No mobile number in session' });
    }

    const creator = getCreatorInstance(request, mobileNumber);

    try {
        let otpResult;
        if (action === 'signup') {
            otpResult = await creator.signupSendOtp(mobileNumber);
            if (otpResult === null) {
                return reply.code(500).send({ error: 'Failed to send signup OTP' });
            }

            // Store the last OTP data in session
            request.session.set('last_otp_data', otpResult);
            return { message: '✅ OTP sent successfully! Check your phone.' };
        } else if (action === 'login') {
            otpResult = await creator.sendLoginOtp(mobileNumber);
            if (otpResult === null) {
                return reply.code(500).send({ error: 'Failed to send login OTP' });
            }
            if (!otpResult.success) {
                return reply.code(500).send({ error: 'Failed to send login OTP' });
            }

            return { message: 'Login OTP sent successfully! Check your phone.' };
        }

        return reply.code(400).send({ error: 'Invalid action' });
    } catch (error) {
        return reply.code(500).send({ error: error.message });
    }
});

// Verify OTP
fastify.post('/verify_otp', async (request, reply) => {
    const { otp, action } = request.body;
    const mobileNumber = request.session.get('mobile_number');

    if (!mobileNumber) {
        return reply.code(400).send({ error: 'No mobile number in session' });
    }

    if (!otp || !/^\d{4}$/.test(otp)) {
        return reply.code(400).send({ error: 'Invalid OTP. Please enter exactly 4 digits.' });
    }

    const creator = getCreatorInstance(request, mobileNumber);

    try {
        if (action === 'signup') {
            // Get OTP data from session
            const otpData = request.session.get('last_otp_data');
            if (!otpData) {
                return reply.code(400).send({ error: 'OTP data not found. Please send OTP first.' });
            }

            const verifyResult = await creator.signupVerifyOtp(mobileNumber, otp);
            if (verifyResult === null) {
                return reply.code(500).send({ error: 'Failed to verify OTP' });
            }
            if (verifyResult.access_token) {
                // Store account data in session
                const cookiesDict = {};
                // Note: axios doesn't expose cookies the same way as requests in Python
                // We'll handle this differently

                request.session.set('account_data', {
                    access_token: verifyResult.access_token,
                    member_id: verifyResult.uuid || verifyResult.memberId,
                    cookies: cookiesDict
                });

                return { message: '🎉 Registration successful! Proceeding to fetch profile and generate creator token...', success: true };
            } else {
                return reply.code(500).send({ error: 'Account creation failed' });
            }
        } else if (action === 'login') {
            const loginResult = await creator.verifyLoginOtp(mobileNumber, otp);
            if (loginResult === null) {
                return reply.code(500).send({ error: 'Failed to verify login OTP' });
            }

            // Check if login was successful
            const success = loginResult.success || false;
            let hasAccessToken = false;
            let accessToken = null;
            let memberId = null;

            // Extract access token and member ID from the response
            if (loginResult.serviceRes && loginResult.serviceRes.access_token) {
                hasAccessToken = true;
                accessToken = loginResult.serviceRes.access_token;
                // Try to extract member ID from the token
                if (accessToken) {
                    try {
                        const payload = accessToken.split('.')[1];
                        const paddedPayload = payload + '='.repeat((4 - payload.length % 4) % 4);
                        const decodedPayload = Buffer.from(paddedPayload, 'base64').toString('utf-8');
                        const tokenData = JSON.parse(decodedPayload);
                        memberId = tokenData.uuid;
                    } catch (err) {
                        // Ignore
                    }
                }
            }

            if (success || hasAccessToken) {
                // Store account data in session
                request.session.set('account_data', {
                    access_token: accessToken,
                    member_id: memberId,
                    cookies: {}
                });

                // NEW: Check user profile for existing Instagram connection (LOGIN ONLY, NOT SIGNUP)
                console.log('🔍 Checking if Instagram is already connected to this account...');
                try {
                    const profileResult = await creator.checkUserProfile();
                    
                    if (profileResult && profileResult.success && profileResult.has_instagram) {
                        // Instagram is already connected - return profile info with voucher
                        console.log('✅ Instagram already connected! Skipping connection flow.');
                        console.log(`   Instagram: @${profileResult.instagram_username}`);
                        console.log(`   Voucher code: ${profileResult.voucher_code || 'None'}`);
                        console.log(`   Voucher amount: ${profileResult.voucher_amount || 'None'}`);
                        
                        // Store voucher in session for disconnect functionality
                        if (profileResult.voucher_data) {
                            request.session.set('voucher_data', profileResult.voucher_data);
                        }
                        
                        // Return all data with proper structure
                        return {
                            message: 'Login successful!',
                            success: true,
                            has_instagram: true,
                            instagram_username: profileResult.instagram_username,
                            voucher_code: profileResult.voucher_code,
                            voucher_amount: profileResult.voucher_amount,
                            voucher_data: profileResult.voucher_data,
                            user_data: profileResult.user_data,
                            instagram_data: profileResult.instagram_data,
                            tier_data: profileResult.tier_data,
                            // Include full data for debugging
                            profile_full_data: profileResult.full_data
                        };
                    } else {
                        // No Instagram connected - proceed with normal flow
                        console.log('ℹ️  No Instagram connection found. User will proceed with connection flow.');
                        return {
                            message: 'Login successful!',
                            success: true,
                            has_instagram: false
                        };
                    }
                } catch (profileError) {
                    // If profile check fails, just proceed with normal flow (don't block login)
                    console.log(`⚠️  Profile check failed: ${profileError.message}. Proceeding with normal flow.`);
                    return {
                        message: 'Login successful!',
                        success: true,
                        has_instagram: false
                    };
                }
            } else {
                return reply.code(500).send({ error: 'Login failed' });
            }
        }

        return reply.code(400).send({ error: 'Invalid action' });
    } catch (error) {
        return reply.code(500).send({ error: error.message });
    }
});

// Get Instagram OAuth URL
fastify.get('/instagram_oauth_url', async (request, reply) => {
    const creator = getCreatorInstance(request);
    const authUrl = creator.getInstagramAuthUrl();
    return { auth_url: authUrl };
});

// Connect Instagram
fastify.post('/connect_instagram', async (request, reply) => {
    const { method, code, cookies, mobile_number } = request.body;
    // Try to get mobile number from session first, then from request body
    let mobileNumber = request.session.get('mobile_number') || mobile_number;

    if (!mobileNumber) {
        return reply.code(400).send({ 
            success: false,
            error: 'No mobile number found. Please enter your mobile number first and complete the account verification process, or include it in your request.' 
        });
    }

    // If mobile number came from request body, store it in session for future requests
    if (!request.session.get('mobile_number') && mobile_number) {
        request.session.set('mobile_number', mobileNumber);
    }

    const creator = getCreatorInstance(request, mobileNumber);

    // Load account data from session
    const accountData = request.session.get('account_data');
    if (accountData) {
        creator.accountData = {
            access_token: accountData.access_token,
            member_id: accountData.member_id
        };
    }

    if (method === 'oauth' && code) {
        const connectResult = await creator.connectInstagram(code);

        if (connectResult === null) {
            return reply.code(500).send({ success: false, error: 'Failed to connect Instagram' });
        }

        if (connectResult.success) {
            // Store Instagram connection status
            request.session.set('instagram_connected', true);
            request.session.set('instagram_username', connectResult.user_data?.username || 'unknown');
            request.session.set('voucher_data', connectResult.voucher_data);

            // Save voucher to file (only for fresh connections, prevents duplicates)
            await saveVoucherToFile(mobileNumber, connectResult);

            // Prepare response data
            const voucherData = connectResult.voucher_data || {};
            const couponCode = connectResult.coupon_code || voucherData.voucher_code || voucherData.code || 'N/A';
            const instagramUsername = connectResult.user_data?.username || 'unknown';

            const responseData = {
                success: true,
                message: connectResult.message || 'Instagram connected successfully!',
                instagram_username: instagramUsername,
                coupon_code: couponCode
            };

            if (voucherData) {
                responseData.voucher = voucherData;
                responseData.amount = voucherData.amount || 'N/A';
            }

            if (connectResult.user_data) {
                responseData.user_data = connectResult.user_data;
            }
            if (connectResult.tier_data) {
                responseData.tier_data = connectResult.tier_data;
            }

            return responseData;
        } else {
            const errorMsg = connectResult.error || connectResult.message || 'Instagram connection failed';
            return reply.code(400).send({ success: false, error: errorMsg });
        }
    } else if (method === 'cookies') {
        // Parse cookies
        const instagramCookies = typeof cookies === 'string' ? parseCookieString(cookies) : cookies;

        if (!instagramCookies || Object.keys(instagramCookies).length === 0) {
            return reply.code(400).send({ success: false, error: 'No valid Instagram cookies provided' });
        }

        // Ensure we have account data before connecting Instagram
        if (!creator.accountData) {
            // Try to load account data from file
            const accountFile = path.join(__dirname, '..', 'data', 'accounts', `${mobileNumber}.json`);
            try {
                await fs.access(accountFile);
                await creator.loadAccountData(mobileNumber);
            } catch (err) {
                return reply.code(400).send({ 
                    success: false, 
                    error: 'No valid Shein account data found. Please create an account first.' 
                });
            }
        }

        // Use Puppeteer automation to get OAuth code from cookies
        const [redirectUrl, error] = await runInstagramAuthAutomationFull(creator, instagramCookies);

        if (error) {
            const errorMsg = `Failed to get authorization code: ${error}`;
            return reply.code(500).send({ success: false, error: errorMsg });
        }

        if (!redirectUrl) {
            return reply.code(500).send({ success: false, error: 'Failed to get redirect URL with code' });
        }

        // Extract code from URL
        try {
            const url = new URL(redirectUrl);
            const code = url.searchParams.get('code');

            if (!code) {
                return reply.code(500).send({ success: false, error: 'Failed to extract authorization code from URL' });
            }

            // Ensure account data is loaded before connecting
            if (!creator.accountData && mobileNumber) {
                await creator.loadAccountData(mobileNumber);
            }

            // Connect Instagram using the code
            const connectResult = await creator.connectInstagram(code);

            if (connectResult === null) {
                return reply.code(500).send({ success: false, error: 'Failed to connect Instagram - method returned None' });
            }

            if (connectResult.success) {
                // Store Instagram connection status
                request.session.set('instagram_connected', true);
                request.session.set('instagram_username', connectResult.user_data?.username || 'unknown');
                request.session.set('voucher_data', connectResult.voucher_data);

                // Save voucher to file (only for fresh connections, prevents duplicates)
                await saveVoucherToFile(mobileNumber, connectResult);

                // Prepare response data
                const voucherData = connectResult.voucher_data || {};
                const couponCode = connectResult.coupon_code || voucherData.voucher_code || voucherData.code || 'N/A';
                const instagramUsername = connectResult.user_data?.username || 'unknown';

                const responseData = {
                    success: true,
                    message: connectResult.message || 'Instagram connected successfully!',
                    instagram_username: instagramUsername,
                    coupon_code: couponCode
                };

                if (voucherData) {
                    responseData.voucher = voucherData;
                    responseData.amount = voucherData.amount || 'N/A';
                }

                if (connectResult.user_data) {
                    responseData.user_data = connectResult.user_data;
                }
                if (connectResult.tier_data) {
                    responseData.tier_data = connectResult.tier_data;
                }

                return responseData;
            } else {
                const errorMsg = connectResult.error || connectResult.message || 'Instagram connection failed';
                const responseData = { success: false, error: errorMsg };
                if (connectResult.error_details) {
                    responseData.error_details = connectResult.error_details;
                }
                if (connectResult.error_json) {
                    responseData.error_json = connectResult.error_json;
                }
                return reply.code(400).send(responseData);
            }
        } catch (error) {
            const errorMsg = `Error processing redirect URL: ${error.message}`;
            return reply.code(500).send({ success: false, error: errorMsg });
        }
    }

    return reply.code(400).send({ success: false, error: 'Invalid method or missing parameters' });
});

// Process Instagram accounts (for Instagram processor page)
fastify.post('/process_instagram_accounts', async (request, reply) => {
    try {
        const { method, content } = request.body;

        if (!content) {
            return reply.code(400).send({ error: 'No content provided' });
        }

        // Create processor instance
        const processor = new InstagramAccountProcessor();

        // Parse accounts based on method
        const accounts = processor.parseInstagramAccounts(content, method);

        if (!accounts || accounts.length === 0) {
            return reply.code(400).send({ error: 'No valid accounts found in input' });
        }

        // Limit to 5 accounts
        const accountsToProcess = accounts.slice(0, 5);

        // Load existing cookies
        const cookieAccounts = await processor.loadAllInstagramCookies();

        // Process accounts
        const results = await processor.processAccounts(accountsToProcess, cookieAccounts);

        // Generate success/failed content
        const successContent = processor.generateInstasuccessContent(results.accounts);
        const failedContent = processor.generateInstafailedContent(results.accounts);

        // Prepare response data
        const responseData = {
            total_accounts: results.total_accounts,
            successful_cookies: results.successful_accounts,
            failed_cookies: results.failed_accounts,
            successful_conversions: results.accounts.filter(acc => acc.is_professional).length,
            failed_conversions: results.accounts.filter(acc => acc.success && !acc.is_professional).length,
            cookies_content: JSON.stringify({ accounts: cookieAccounts }, null, 2),
            cookies_filename: `instagram_cookies_${Date.now()}.json`,
            success_cookies_details: results.accounts.filter(acc => acc.success),
            failed_cookies_details: results.accounts.filter(acc => !acc.success),
            success_conversions_details: results.accounts.filter(acc => acc.is_professional),
            failed_conversions_details: results.accounts.filter(acc => acc.success && !acc.is_professional)
        };

        return responseData;
    } catch (error) {
        return reply.code(500).send({ error: `Error processing accounts: ${error.message}` });
    }
});

// Process Instagram accounts with full automation
fastify.post('/process_instagram_accounts_full_automation', async (request, reply) => {
    const { method, content } = request.body;

    if (!content) {
        return reply.code(400).send({ error: 'No content provided' });
    }

    // Parse accounts from the content
    const accounts = [];
    if (method === 'manual') {
        const lines = content.trim().split('\n');
        for (const line of lines) {
            const trimmedLine = line.trim();
            if (trimmedLine) {
                // Extract account info from line like:
                // login;password;chave2fa: username password totp_secret
                const hasPrefix = trimmedLine.includes('login;password;chave2fa:') || 
                                 trimmedLine.includes('login;password;2fa:');
                
                if (hasPrefix) {
                    const prefix = trimmedLine.includes('login;password;chave2fa:') ? 
                                 'login;password;chave2fa:' : 'login;password;2fa:';
                    const credsPart = trimmedLine.split(prefix)[1]?.trim() || '';
                    
                    if (credsPart) {
                        const credentials = credsPart.split(/\s+/);
                        if (credentials.length >= 3) {
                            accounts.push({
                                username: credentials[0],
                                password: credentials[1],
                                totp_secret: credentials[2],
                                original_line: trimmedLine
                            });
                        } else if (credentials.length >= 2) {
                            accounts.push({
                                username: credentials[0],
                                password: credentials[1],
                                totp_secret: null,
                                original_line: trimmedLine
                            });
                        }
                    }
                }
            }
        }
    }

    if (accounts.length === 0) {
        return reply.code(400).send({ error: 'No valid accounts found in input' });
    }

    // Limit to 5 accounts
    const accountsToProcess = accounts.slice(0, 5);

    // Process each account using full automation
    const results = {
        total_accounts: accountsToProcess.length,
        successful_accounts: 0,
        failed_accounts: 0,
        accounts: []
    };

    for (let i = 0; i < accountsToProcess.length; i++) {
        const account = accountsToProcess[i];
        console.log(`\n🔄 Processing account ${i + 1}/${accountsToProcess.length}: ${account.username}`);

        // Create automation instance
        const automation = new CombinedInstagramAutomation(true);

        try {
            // Run full process for this account
            const [success, cookies, cookiesSaved] = await automation.runFullProcess(
                account.username,
                account.password,
                account.totp_secret
            );

            // Save results
            const accountResult = {
                username: account.username,
                password: account.password,
                totp_secret: account.totp_secret,
                success: success,
                cookies: cookies || null,
                cookies_saved: cookiesSaved,
                can_retry_conversion: cookiesSaved && !success
            };

            if (success) {
                results.successful_accounts++;
                accountResult.status = '✅ Successfully processed';
            } else {
                results.failed_accounts++;
                if (cookiesSaved) {
                    accountResult.status = '⚠️  Login successful but conversion failed (cookies saved)';
                } else {
                    accountResult.status = '❌ Failed to process';
                }
            }

            results.accounts.push(accountResult);
        } catch (error) {
            console.log(`❌ Exception processing account ${account.username}: ${error.message}`);
            results.failed_accounts++;
            results.accounts.push({
                username: account.username,
                password: account.password,
                totp_secret: account.totp_secret,
                success: false,
                status: `❌ Exception: ${error.message}`,
                error: error.message,
                cookies: null,
                cookies_saved: false
            });
        }
    }

    return results;
});

// Retry professional conversion
fastify.post('/retry_professional_conversion', async (request, reply) => {
    const { username } = request.body;

    if (!username) {
        return reply.code(400).send({ error: 'Username is required' });
    }

    const automation = new CombinedInstagramAutomation(true);

    try {
        const success = await automation.retryProfessionalConversionOnly(username);

        if (success) {
            return {
                success: true,
                message: `Professional conversion completed successfully for ${username}`
            };
        } else {
            return reply.code(500).send({
                success: false,
                error: `Professional conversion failed for ${username}`
            });
        }
    } catch (error) {
        return reply.code(500).send({ error: `Error retrying conversion: ${error.message}` });
    }
});

// Convert to Professional with Cookies (Direct conversion without login)
fastify.post('/convert_to_professional_with_cookies', async (request, reply) => {
    const { username, cookies } = request.body;

    if (!username) {
        return reply.code(400).send({ success: false, error: 'Instagram username is required' });
    }

    if (!cookies) {
        return reply.code(400).send({ success: false, error: 'Instagram cookies are required' });
    }

    try {
        // Parse cookies
        const instagramCookies = parseCookieString(cookies);

        if (!instagramCookies || Object.keys(instagramCookies).length === 0) {
            return reply.code(400).send({ success: false, error: 'No valid Instagram cookies provided' });
        }

        // Check for essential cookies
        const essentialCookies = ['sessionid', 'csrftoken', 'ds_user_id'];
        const missingCookies = essentialCookies.filter(cookie => !instagramCookies[cookie]);
        
        if (missingCookies.length > 0) {
            return reply.code(400).send({ 
                success: false, 
                error: `Missing essential cookies: ${missingCookies.join(', ')}. Please provide all required cookies.` 
            });
        }

        console.log(`🔄 Converting ${username} to professional using cookies...`);
        console.log(`   Cookies provided: ${Object.keys(instagramCookies).length}`);

        // Create automation instance
        const automation = new CombinedInstagramAutomation(true); // headless mode

        try {
            // Setup browser
            if (!(await automation.setupBrowser())) {
                return reply.code(500).send({ success: false, error: 'Failed to setup browser' });
            }

            console.log('🍪 Loading Instagram cookies into browser...');

            // Navigate to Instagram first
            await automation.page.goto('https://www.instagram.com/', { 
                waitUntil: 'domcontentloaded', // ⚡ 3-5x faster than networkidle2
                timeout: 30000 // ⚡ Reduced timeout
            });
            await delay(1000); // ⚡ Reduced delay

            // Convert cookies to Puppeteer format
            const puppeteerCookies = Object.entries(instagramCookies).map(([name, value]) => ({
                name,
                value: String(value),
                domain: '.instagram.com',
                path: '/',
                secure: true,
                httpOnly: false
            }));

            // Load cookies
            await automation.page.setCookie(...puppeteerCookies);
            console.log(`✅ ${puppeteerCookies.length} cookies loaded into browser`);

            // Reload to apply cookies
            await automation.page.goto('https://www.instagram.com/', { 
                waitUntil: 'domcontentloaded', // ⚡ 3-5x faster than networkidle2
                timeout: 30000 // ⚡ Reduced timeout
            });
            await delay(1500); // ⚡ Reduced delay

            // Verify login
            const currentUrl = automation.page.url();
            if (currentUrl.includes('/accounts/login')) {
                console.log('❌ Cookie login failed - redirected to login page');
                await automation.cleanup();
                return reply.code(400).send({ 
                    success: false, 
                    error: 'Cookies are invalid or expired. Please provide valid Instagram cookies.' 
                });
            }

            console.log('✅ Cookie login successful!');

            // Convert to professional using existing logged-in session
            console.log('🔄 Starting professional conversion...');
            const success = await automation.convertToProfessionalAccount(username, true);

            await automation.cleanup();

            if (success) {
                console.log(`✅ Successfully converted ${username} to professional account`);
                return {
                    success: true,
                    message: `Successfully converted ${username} to professional account!`,
                    username: username
                };
            } else {
                console.log(`❌ Professional conversion failed for ${username}`);
                return reply.code(500).send({
                    success: false,
                    error: `Professional conversion failed. Please try again.`
                });
            }
        } catch (error) {
            console.log(`❌ Exception during conversion: ${error.message}`);
            await automation.cleanup();
            return reply.code(500).send({
                success: false,
                error: `Conversion error: ${error.message}`
            });
        }
    } catch (error) {
        console.log(`❌ Exception in convert_to_professional_with_cookies: ${error.message}`);
        return reply.code(500).send({
            success: false,
            error: `Error: ${error.message}`
        });
    }
});

// Helper function to parse cookie string (simplified version)
function parseCookieString(cookieString) {
    const cookies = {};
    
    if (!cookieString || typeof cookieString !== 'string') {
        return cookies;
    }

    // Clean up the input string
    let cleanedString = cookieString.trim();
    
    // Try to fix common JSON formatting issues
    // If string starts with "username": { but missing outer braces, add them
    if (cleanedString.startsWith('"') && cleanedString.includes('": {') && !cleanedString.startsWith('{')) {
        cleanedString = '{' + cleanedString + '}';
    }

    // Try to parse as JSON first
    try {
        const jsonData = JSON.parse(cleanedString);
        if (typeof jsonData === 'object') {
            // Check if it's the Instagram cookie file format with "accounts" wrapper
            if (jsonData.accounts && typeof jsonData.accounts === 'object') {
                const accounts = jsonData.accounts;
                const firstAccountKey = Object.keys(accounts)[0];
                if (firstAccountKey && accounts[firstAccountKey].cookies) {
                    return accounts[firstAccountKey].cookies;
                }
            }
            // Check if it has "cookies" property directly
            else if (jsonData.cookies && typeof jsonData.cookies === 'object') {
                return jsonData.cookies;
            }
            // Check if it's a username wrapper format: { "username": { "cookies": {...} } }
            else {
                // Try to find cookies in any nested object
                const keys = Object.keys(jsonData);
                for (const key of keys) {
                    if (jsonData[key] && typeof jsonData[key] === 'object') {
                        // Check if this object has a "cookies" property
                        if (jsonData[key].cookies && typeof jsonData[key].cookies === 'object') {
                            console.log(`Found cookies under key: ${key}`);
                            return jsonData[key].cookies;
                        }
                        // Check if this object itself looks like cookies (has sessionid, csrftoken, etc.)
                        if (jsonData[key].sessionid || jsonData[key].csrftoken) {
                            console.log(`Found cookies directly under key: ${key}`);
                            return jsonData[key];
                        }
                    }
                }
                // If no nested structure found, return as-is (might be direct cookie object)
                if (jsonData.sessionid || jsonData.csrftoken) {
                    return jsonData;
                }
            }
        }
    } catch (err) {
        // Not valid JSON, try other formats
        console.log(`JSON parse failed: ${err.message}, trying other formats...`);
    }

    // Parse as raw cookie header (key=value; key2=value2)
    const parts = cleanedString.split(/[;\n]/);
    for (const part of parts) {
        const trimmedPart = part.trim();
        if (trimmedPart && trimmedPart.includes('=')) {
            const [key, ...valueParts] = trimmedPart.split('=');
            let value = valueParts.join('=');
            
            // Remove quotes
            if ((value.startsWith('"') && value.endsWith('"')) || 
                (value.startsWith("'") && value.endsWith("'"))) {
                value = value.slice(1, -1);
            }
            
            if (key && value) {
                cookies[key.trim()] = value.trim();
            }
        }
    }

    return cookies;
}

/**
 * Run Instagram authentication automation using Puppeteer
 * Port of: run_instagram_auth_automation_full from app.py
 * Enhanced with: Better detection, human-like interactions, and pooling
 */
async function runInstagramAuthAutomationFull(creator, instagramCookies) {
    let browser = null;
    let page = null;
    let usedPool = false;

    try {
        console.log('🤖 Starting Instagram OAuth automation with enhanced detection...');

        // Try to get browser from pool first
        try {
            const { getBrowserPool } = await import('./services/BrowserPool.js');
            const pool = getBrowserPool();
            browser = await pool.acquire(true); // headless mode
            usedPool = true;
            console.log('🏊 Using browser from pool for OAuth');
        } catch (poolError) {
            console.log('⚠️  Pool not available, creating dedicated browser');
            
            // Launch browser with enhanced settings
            browser = await puppeteer.launch({
                headless: 'new',
                args: [
                    '--no-sandbox',
                    '--disable-setuid-sandbox',
                    '--disable-dev-shm-usage',
                    '--disable-gpu',
                    '--disable-software-rasterizer',
                    '--disable-blink-features=AutomationControlled',
                    '--disable-features=IsolateOrigins,site-per-process',
                    '--window-size=1920,1080',
                    '--start-maximized'
                ],
                ignoreDefaultArgs: ['--enable-automation']
            });
        }

        // Create context/page
        page = await browser.newPage();

        // Set page timeouts to prevent hanging
        page.setDefaultNavigationTimeout(30000); // 30 seconds
        page.setDefaultTimeout(30000); // 30 seconds for all operations

        // Set user agent
        await page.setUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36');

        console.log('🔄 Loading Instagram cookies into browser session...');

        // First navigate to Instagram to set the domain
        // Use domcontentloaded with timeout to avoid hanging
        console.log('🔗 Navigating to Instagram domain...');
        try {
            await Promise.race([
                page.goto('https://www.instagram.com/', { 
                    waitUntil: 'domcontentloaded',
                    timeout: 30000 
                }),
                new Promise((_, reject) => 
                    setTimeout(() => reject(new Error('Navigation timeout after 30s')), 30000)
                )
            ]);
            console.log('✅ Instagram page loaded');
        } catch (error) {
            console.log(`⚠️  Navigation error: ${error.message}`);
            console.log('⚠️  Continuing anyway - will try to set cookies...');
            // Continue even if navigation fails - we'll set cookies anyway
        }
        await delay(1000); // ⚡ Optimized delay

        console.log('✅ Instagram domain loaded');

        // Convert cookies to Puppeteer format
        const puppeteerCookies = Object.entries(instagramCookies).map(([name, value]) => ({
            name,
            value: String(value),
            domain: '.instagram.com',
            path: '/',
            secure: true,
            httpOnly: false
        }));

        // Load cookies
        await page.setCookie(...puppeteerCookies);

        console.log(`✅ ${puppeteerCookies.length} cookies loaded successfully`);

        // Get Instagram auth URL
        const authUrl = creator.getInstagramAuthUrl();
        console.log('🔗 Navigating to Instagram OAuth URL...');

        // Variable to store the redirect URL with code
        let redirectUrlWithCode = null;
        let code = null;

        // Listen for response events to capture the redirect with code
        page.on('response', async (response) => {
            const url = response.url();
            if (url.includes('sheinverse.galleri5.com/instagram') && url.includes('code=')) {
                console.log(`✅ Intercepted redirect URL with code: ${url.substring(0, 100)}...`);
                redirectUrlWithCode = url;
                try {
                    const urlObj = new URL(url);
                    code = urlObj.searchParams.get('code');
                    if (code) {
                        console.log(`✅ Authorization code extracted successfully: ${code.substring(0, 20)}...`);
                    }
                } catch (err) {
                    console.log(`⚠️  Error extracting code from URL: ${err.message}`);
                }
            }
        });

        // Navigate to the authorization URL with timeout
        try {
            await page.goto(authUrl, { 
                waitUntil: 'domcontentloaded',
                timeout: 30000 
            });
        } catch (error) {
            console.log(`⚠️  Authorization URL navigation error: ${error.message}`);
            // Try again with load instead
            try {
                await page.goto(authUrl, { 
                    waitUntil: 'load',
                    timeout: 30000 
                });
            } catch (err2) {
                console.log(`❌ Failed to navigate to authorization URL: ${err2.message}`);
                throw new Error(`Failed to navigate to Instagram authorization page: ${err2.message}`);
            }
        }

        console.log('📍 Authorization page loaded');

        // Wait for page to load and check for authorization button
        console.log('🔍 Searching for authorization button...');
        
        // Wait a bit for page to fully render
        await delay(1500); // ⚡ Optimized delay

        let buttonFound = false;
        let button = null;

        // Strategy 1: Smart button detection with multiple approaches
        // First, check if we're already authorized (common case)
        try {
            await delay(1000);
            const currentUrl = page.url();
            if (currentUrl.includes('sheinverse.galleri5.com/instagram') && currentUrl.includes('code=')) {
                console.log('✅ Already authorized - code found in URL');
                const urlObj = new URL(currentUrl);
                const extractedCode = urlObj.searchParams.get('code');
                if (extractedCode) {
                    await browser.close();
                    return [currentUrl, null];
                }
            }
        } catch (err) {
            // Continue to button search
        }

        // Strategy 1a: Use XPath to find buttons by text content (most reliable)
        const xpathSelectors = [
            "//button[contains(translate(text(), 'ABCDEFGHIJKLMNOPQRSTUVWXYZ', 'abcdefghijklmnopqrstuvwxyz'), 'allow')]",
            "//div[@role='button' and contains(translate(text(), 'ABCDEFGHIJKLMNOPQRSTUVWXYZ', 'abcdefghijklmnopqrstuvwxyz'), 'allow')]",
            "//button[contains(translate(text(), 'ABCDEFGHIJKLMNOPQRSTUVWXYZ', 'abcdefghijklmnopqrstuvwxyz'), 'authorize')]",
            "//div[@role='button' and contains(translate(text(), 'ABCDEFGHIJKLMNOPQRSTUVWXYZ', 'abcdefghijklmnopqrstuvwxyz'), 'authorize')]",
            "//button[contains(., 'Allow Access')]",
            "//button[contains(., 'Authorize')]"
        ];

        for (const xpath of xpathSelectors) {
            try {
                console.log(`🔍 Trying XPath: ${xpath.substring(0, 50)}...`);
                const elements = await page.$x(xpath);
                if (elements && elements.length > 0) {
                    // Check if button is visible
                    const isVisible = await elements[0].evaluate(el => {
                        const rect = el.getBoundingClientRect();
                        const style = window.getComputedStyle(el);
                        return rect.width > 0 && rect.height > 0 && 
                               style.visibility !== 'hidden' && 
                               style.display !== 'none';
                    });
                    
                    if (isVisible) {
                        button = elements[0];
                        const buttonText = await button.evaluate(el => el.textContent?.trim());
                        console.log(`✅ Found button with text: '${buttonText}' using XPath`);
                        buttonFound = true;
                        break;
                    }
                }
            } catch (err) {
                continue;
            }
        }

        // Strategy 2: Try specific IDs as fallback (faster if available)
        if (!buttonFound) {
            const idSelectors = [
                "button#approve",
                "button#allow",
                "#approve",
                "#allow"
            ];

            for (const selector of idSelectors) {
                try {
                    console.log(`🔍 Trying ID selector: ${selector}`);
                    button = await page.waitForSelector(selector, { timeout: 2000 });
                    if (button) {
                        const buttonText = await button.evaluate(el => el.textContent?.trim());
                        console.log(`✅ Found button with text: '${buttonText}' using selector: ${selector}`);
                        buttonFound = true;
                        break;
                    }
                } catch (err) {
                    // Continue to next selector
                    continue;
                }
            }
        }

        // Strategy 3: Try generic button selectors and filter by text (with visibility check)
        if (!buttonFound) {
            const genericSelectors = [
                "button[type='submit']",
                "button",
                "div[role='button']",
                "a[role='button']"
            ];

            for (const selector of genericSelectors) {
                try {
                    console.log(`🔍 Trying generic selector: ${selector}`);
                    const buttons = await page.$$(selector);
                    
                    for (const btn of buttons) {
                        const text = await btn.evaluate(el => el.textContent?.trim().toLowerCase());
                        const isVisible = await btn.evaluate(el => {
                            const rect = el.getBoundingClientRect();
                            const style = window.getComputedStyle(el);
                            return rect.width > 0 && rect.height > 0 && 
                                   style.visibility !== 'hidden' && 
                                   style.display !== 'none';
                        });
                        
                        if (isVisible && text && (text.includes('allow') || text.includes('authorize') || text.includes('continue'))) {
                            button = btn;
                            console.log(`✅ Found button with text: '${text}' using selector: ${selector}`);
                            buttonFound = true;
                            break;
                        }
                    }
                    if (buttonFound) break;
                } catch (err) {
                    continue;
                }
            }
        }

        // Strategy 4: Last resort - evaluate in page context to find any clickable element with authorization text
        if (!buttonFound) {
            try {
                console.log(`🔍 Trying page evaluation to find authorization button...`);
                const buttonSelector = await page.evaluate(() => {
                    // Find by text content in page
                    const allButtons = Array.from(document.querySelectorAll('button, div[role="button"], a[role="button"]'));
                    for (const btn of allButtons) {
                        const text = btn.textContent?.trim().toLowerCase() || '';
                        if (text.includes('allow') || text.includes('authorize')) {
                            // Return a unique selector for this element
                            if (btn.id) return `#${btn.id}`;
                            if (btn.className) {
                                const classes = btn.className.split(' ').filter(c => c).join('.');
                                if (classes) return `${btn.tagName.toLowerCase()}.${classes}`;
                            }
                            // Fallback: use nth-child
                            const parent = btn.parentElement;
                            if (parent) {
                                const index = Array.from(parent.children).indexOf(btn) + 1;
                                return `${btn.tagName.toLowerCase()}:nth-child(${index})`;
                            }
                            return btn.tagName.toLowerCase();
                        }
                    }
                    return null;
                });
                
                if (buttonSelector) {
                    button = await page.$(buttonSelector);
                    if (button) {
                        const buttonText = await button.evaluate(el => el.textContent?.trim());
                        console.log(`✅ Found button with text: '${buttonText}' using page evaluation`);
                        buttonFound = true;
                    }
                }
            } catch (err) {
                console.log(`⚠️  Page evaluation failed: ${err.message.substring(0, 50)}...`);
            }
        }

        if (!buttonFound || !button) {
            console.log('❌ No authorization button found');
            await browser.close();
            return [null, 'Authorization button not found'];
        }

        // Click the button with human-like behavior
        try {
            // Scroll button into view
            await button.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'smooth' }));
            await delay(500); // Wait for scroll
            
            // Move mouse to button (simulate human behavior)
            try {
                const box = await button.boundingBox();
                if (box) {
                    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 10 });
                    await delay(300);
                }
            } catch (mouseErr) {
                // Mouse movement is optional
            }
            
            // Click with navigation waiting
            const navigationPromise = page.waitForNavigation({ 
                waitUntil: 'domcontentloaded',
                timeout: 15000 
            }).catch(() => null);
            
            await button.click();
            console.log('👆 Button clicked successfully');
            
            await navigationPromise;
        } catch (clickErr) {
            // Try JavaScript click as fallback
            console.log('⚠️  Regular click failed, trying JavaScript click...');
            
            const navigationPromise = page.waitForNavigation({ 
                waitUntil: 'domcontentloaded',
                timeout: 15000 
            }).catch(() => null);
            
            await button.evaluate(btn => btn.click());
            console.log('👆 Button clicked via JavaScript');
            
            await navigationPromise;
        }

        // Wait for redirect
        console.log('⏳ Waiting for redirect with code...');
        for (let i = 0; i < 3; i++) {
            await delay(2000); // ⚡ Reduced from 3000ms
            const currentUrl = page.url();
            console.log(`⏳ Wait attempt ${i + 1}: Current URL: ${currentUrl.substring(0, 80)}...`);

            if (redirectUrlWithCode && code) {
                console.log('✅ Successfully captured redirect URL with authorization code');
                await browser.close();
                return [redirectUrlWithCode, null];
            }

            if (currentUrl.includes('sheinverse.galleri5.com/instagram') && currentUrl.includes('code=')) {
                const urlObj = new URL(currentUrl);
                const extractedCode = urlObj.searchParams.get('code');
                if (extractedCode) {
                    console.log(`✅ Code found in current URL: ${extractedCode.substring(0, 20)}...`);
                    await browser.close();
                    return [currentUrl, null];
                }
            }
        }

        if (redirectUrlWithCode && code) {
            await browser.close();
            return [redirectUrlWithCode, null];
        }

        const currentUrl = page.url();
        await browser.close();
        
        if (currentUrl.includes('sheinverse.galleri5.com/instagram') && currentUrl.includes('code=')) {
            return [currentUrl, null];
        }

        return [null, 'Failed to get redirect URL with code'];
    } catch (error) {
        console.log(`❌ Exception during Instagram authorization automation: ${error.message}`);
        if (browser) {
            // Return to pool or close
            if (usedPool) {
                try {
                    const { getBrowserPool } = await import('./services/BrowserPool.js');
                    const pool = getBrowserPool();
                    await pool.release(browser);
                    console.log('♻️  Browser returned to pool');
                } catch {
                    await browser.close().catch(() => {});
                }
            } else {
                await browser.close().catch(() => {});
            }
        }
        return [null, error.message];
    } finally {
        // Clean up browser if we haven't already
        if (browser && !usedPool) {
            await browser.close().catch(() => {});
        } else if (browser && usedPool) {
            try {
                const { getBrowserPool } = await import('./services/BrowserPool.js');
                const pool = getBrowserPool();
                await pool.release(browser);
            } catch {
                await browser.close().catch(() => {});
            }
        }
    }
}

// Auto Instagram OAuth (automatic authorization with Puppeteer)
fastify.post('/auto_instagram_oauth', async (request, reply) => {
    const mobileNumber = request.session.get('mobile_number');

    if (!mobileNumber) {
        return reply.code(400).send({ success: false, error: 'No mobile number in session' });
    }

    const creator = getCreatorInstance(request, mobileNumber);

    // Load account data from session
    const accountData = request.session.get('account_data');
    if (accountData) {
        creator.accountData = {
            access_token: accountData.access_token,
            memberId: accountData.member_id
        };
    } else {
        // If no account data in session, try to load from file
        const accountFile = path.join(__dirname, '..', 'data', 'accounts', `${mobileNumber}.json`);
        try {
            await fs.access(accountFile);
            await creator.loadAccountData(mobileNumber);
        } catch (err) {
            return reply.code(400).send({ success: false, error: 'No valid Shein account data found. Please create an account first.' });
        }
    }

    // Load Instagram cookies
    try {
        const instagramCookies = await loadInstagramCookiesFromFile();
        if (instagramCookies === null) {
            return reply.code(500).send({ success: false, error: 'Failed to load Instagram cookies from file' });
        }

        // Run the automation
        const [redirectUrl, error] = await runInstagramAuthAutomationFull(creator, instagramCookies);

        if (error) {
            const errorMsg = `Automatic Instagram authorization failed: ${error}`;
            return reply.code(500).send({ success: false, error: errorMsg });
        }

        if (!redirectUrl) {
            return reply.code(500).send({ success: false, error: 'Failed to get redirect URL with code' });
        }

        // Extract code from URL
        const urlObj = new URL(redirectUrl);
        const code = urlObj.searchParams.get('code');

        if (!code) {
            return reply.code(500).send({ success: false, error: 'Failed to extract authorization code from URL' });
        }

        // Connect Instagram using the code
        const connectResult = await creator.connectInstagram(code);

        if (connectResult === null) {
            return reply.code(500).send({ success: false, error: 'Failed to connect Instagram' });
        }

        if (connectResult.success) {
            // Store Instagram connection status
            request.session.set('instagram_connected', true);
            request.session.set('instagram_username', connectResult.user_data?.username || 'unknown');
            request.session.set('voucher_data', connectResult.voucher_data);

            // Save voucher to file (only for fresh connections, prevents duplicates)
            await saveVoucherToFile(mobileNumber, connectResult);

            // Prepare response data
            const voucherData = connectResult.voucher_data || {};
            const couponCode = connectResult.coupon_code || voucherData.voucher_code || voucherData.code || 'N/A';
            const instagramUsername = connectResult.user_data?.username || 'unknown';

            const responseData = {
                success: true,
                message: connectResult.message || 'Instagram connected successfully!',
                instagram_username: instagramUsername,
                coupon_code: couponCode
            };

            if (voucherData) {
                responseData.voucher = voucherData;
                responseData.amount = voucherData.amount || 'N/A';
            }

            if (connectResult.user_data) {
                responseData.user_data = connectResult.user_data;
            }
            if (connectResult.tier_data) {
                responseData.tier_data = connectResult.tier_data;
            }

            return responseData;
        } else {
            const errorMsg = connectResult.error || connectResult.message || 'Instagram connection failed';
            return reply.code(400).send({ success: false, error: errorMsg });
        }
    } catch (error) {
        const errorMsg = `Error processing redirect URL: ${error.message}`;
        return reply.code(500).send({ success: false, error: errorMsg });
    }
});

async function loadInstagramCookiesFromFile(filename = 'instagram_cookies.json') {
    const accounts = await listInstagramAccounts(filename);
    if (accounts && accounts.length > 0) {
        const username = accounts[0];
        return await loadInstagramCookies(username, filename);
    }
    return null;
}

// Test profile check endpoint (for debugging)
fastify.post('/test_profile_check', async (request, reply) => {
    const mobileNumber = request.session.get('mobile_number');
    
    if (!mobileNumber) {
        return reply.code(400).send({ error: 'No mobile number in session. Please login first.' });
    }
    
    const creator = getCreatorInstance(request, mobileNumber);
    
    try {
        console.log(`Testing profile check for mobile: ${mobileNumber}`);
        const profileResult = await creator.checkUserProfile();
        
        if (profileResult && profileResult.success) {
            return {
                success: true,
                profile: profileResult,
                message: profileResult.has_instagram 
                    ? `Instagram connected: @${profileResult.instagram_username}` 
                    : 'No Instagram connection found'
            };
        } else {
            return {
                success: false,
                error: profileResult?.error || 'Failed to check profile',
                details: profileResult
            };
        }
    } catch (error) {
        return reply.code(500).send({
            success: false,
            error: error.message
        });
    }
});

// Browser pool health check endpoint
fastify.get('/health/browser-pool', async (request, reply) => {
    try {
        const { getBrowserPool } = await import('./services/BrowserPool.js');
        const pool = getBrowserPool();
        const stats = pool.getStats();
        
        return {
            status: 'healthy',
            pool: {
                available: stats.pooled,
                active: stats.active,
                total: stats.pooled + stats.active,
                maxSize: stats.maxSize,
                maxAgeMinutes: Math.floor(stats.maxAge / 60000)
            },
            timestamp: new Date().toISOString()
        };
    } catch (error) {
        return reply.code(500).send({
            status: 'error',
            error: error.message,
            timestamp: new Date().toISOString()
        });
    }
});

// Manual browser pool cleanup endpoint
fastify.post('/admin/cleanup-browser-pool', async (request, reply) => {
    try {
        const { getBrowserPool } = await import('./services/BrowserPool.js');
        const pool = getBrowserPool();
        
        const beforeStats = pool.getStats();
        await pool.cleanup();
        const afterStats = pool.getStats();
        
        return {
            success: true,
            message: 'Browser pool cleaned up',
            before: beforeStats,
            after: afterStats,
            removed: beforeStats.pooled - afterStats.pooled
        };
    } catch (error) {
        return reply.code(500).send({
            success: false,
            error: error.message
        });
    }
});

// Disconnect Instagram
fastify.post('/disconnect_instagram', async (request, reply) => {
    const { dummy_cookies } = request.body;
    const mobileNumber = request.session.get('mobile_number');

    if (!mobileNumber) {
        return reply.code(400).send({ success: false, error: 'No mobile number in session' });
    }

    const creator = getCreatorInstance(request, mobileNumber);

    // Load account data from session, or from file if not in session (exactly like Python Flask)
    const accountData = request.session.get('account_data');
    if (accountData) {
        // Set the account data in the creator
        creator.accountData = {
            access_token: accountData.access_token,
            memberId: accountData.member_id
        };
        
        // Restore cookies from session (exactly like Python: creator.session.cookies.set(name, value))
        if (accountData.cookies && typeof accountData.cookies === 'object') {
            for (const [name, value] of Object.entries(accountData.cookies)) {
                creator.cookieJar.set(name, String(value));
            }
            creator._updateCookieHeader();
            console.log(`Restored ${Object.keys(accountData.cookies).length} cookies from session`);
        }
    } else {
        // If no account data in session, try to load from file
        const accountFile = path.join(__dirname, '..', 'data', 'accounts', `${mobileNumber}.json`);
        try {
            await fs.access(accountFile);
            await creator.loadAccountData(mobileNumber);
        } catch (err) {
            return reply.code(400).send({ success: false, error: 'No valid Shein account data found. Please create an account first.' });
        }
    }

    try {
        // Parse dummy cookies
        const instagramCookies = parseCookieString(dummy_cookies);

        if (!instagramCookies || Object.keys(instagramCookies).length === 0) {
            return reply.code(400).send({ success: false, error: 'No valid dummy Instagram cookies provided' });
        }

        // Connect with dummy account to disconnect the original
        // Use the Puppeteer automation to get code
        const [redirectUrl, error] = await runInstagramAuthAutomationFull(creator, instagramCookies);

        if (error) {
            return reply.code(500).send({ success: false, error: `Failed to disconnect: ${error}` });
        }

        if (!redirectUrl) {
            return reply.code(500).send({ success: false, error: 'Failed to get redirect URL with code' });
        }

        // Extract code and connect
        const url = new URL(redirectUrl);
        const code = url.searchParams.get('code');

        if (!code) {
            return reply.code(500).send({ success: false, error: 'Failed to extract authorization code' });
        }

        const connectResult = await creator.connectInstagram(code);

        if (connectResult === null) {
            return reply.code(500).send({ success: false, error: 'Failed to connect dummy Instagram account' });
        }

        // Handle 409 Conflict as success during disconnection
        // 409 means Instagram is already connected elsewhere, which means disconnection is effectively successful
        if (connectResult.status_code === 409) {
            console.log('⚠️ 409 Conflict during disconnection - treating as success (Instagram already disconnected/connected elsewhere)');
            
            // Clear Instagram connection status
            request.session.set('instagram_connected', false);
            request.session.set('instagram_username', null);

            // Get voucher data from session (saved from original connection)
            const voucherData = request.session.get('voucher_data') || {};
            const voucherCode = voucherData.voucher_code || 'N/A';
            const amount = voucherData.amount || 'N/A';

            return {
                success: true,
                message: 'Instagram disconnected successfully! Original account is now available for reuse.',
                voucher_code: voucherCode,
                amount: amount,
                redirected: true
            };
        }

        // Check for success (same logic as connection)
        // Success means: response status 200 AND (success message OR coupon code OR data.success)
        // For disconnection: "Instagram connection successful" message WITHOUT voucher code = success
        // (because same number can't have 2 vouchers - we got it during connection)
        const isSuccess = connectResult.success === true || 
                         (connectResult.message && connectResult.message.toLowerCase().includes('instagram connection successful')) ||
                         (connectResult.data && connectResult.data.success === true);

        if (isSuccess) {
            console.log('✅ Disconnection successful - dummy Instagram account connected (replacing old account)');
            
            // Clear Instagram connection status
            request.session.set('instagram_connected', false);
            request.session.set('instagram_username', null);

            // Get voucher data from session (from original connection - won't be in disconnect response)
            const voucherData = request.session.get('voucher_data') || {};
            const voucherCode = voucherData.voucher_code || 'N/A';
            const amount = voucherData.amount || 'N/A';

            // Note: connectResult won't have voucher_code because same number can't get 2 vouchers
            // That's expected - we use the voucher from the original connection

            return {
                success: true,
                message: 'Instagram disconnected successfully! Original account is now available for reuse.',
                voucher_code: voucherCode,
                amount: amount,
                redirected: true
            };
        } else {
            const errorMsg = connectResult.error || connectResult.message || 'Failed to disconnect Instagram';
            console.log(`❌ Disconnection failed: ${errorMsg}`);
            return reply.code(400).send({ success: false, error: errorMsg });
        }
    } catch (error) {
        return reply.code(400).send({ success: false, error: `Error disconnecting Instagram: ${error.message}` });
    }
});

// Start server
const start = async () => {
    try {
        const port = process.env.PORT || 8000;
        const host = process.env.HOST || '0.0.0.0';
        
        await fastify.listen({ port, host });
        
        console.log(`\n🚀 Server running at http://localhost:${port}`);
        console.log(`📱 Shein Account Manager: http://localhost:${port}/`);
        console.log(`📸 Instagram Processor: http://localhost:${port}/instagram_processor`);
    } catch (err) {
        fastify.log.error(err);
        process.exit(1);
    }
};

start();

