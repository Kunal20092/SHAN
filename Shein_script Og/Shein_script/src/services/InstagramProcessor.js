/**
 * Instagram Account Processor
 * Processes Instagram accounts and checks their professional status
 * Port of: instagram_account_processor.py
 */

import axios from 'axios';
import https from 'https';
import { loadInstagramCookies } from './CookieManager.js';

export class InstagramAccountProcessor {
    constructor() {
        // Disable SSL warnings (like Python's urllib3.disable_warnings)
        process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';
    }

    createSessionWithCookies(cookies) {
        const session = axios.create({
            validateStatus: () => true,
            timeout: 15000,
            httpsAgent: new https.Agent({
                rejectUnauthorized: false
            }),
            headers: {
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36',
                'Accept': '*/*',
                'Accept-Language': 'en-US,en;q=0.5',
                'Accept-Encoding': 'gzip, deflate',
                'Connection': 'keep-alive',
                'Referer': 'https://www.instagram.com/',
                'X-IG-App-ID': '936619743392459',
                'X-Requested-With': 'XMLHttpRequest'
            }
        });

        // Convert cookies to Cookie header
        const cookieString = Object.entries(cookies)
            .map(([name, value]) => `${name}=${value}`)
            .join('; ');
        session.defaults.headers.Cookie = cookieString;

        return session;
    }

    extractUserDataFromPage(pageContent) {
        try {
            // Look for the sharedData script
            const sharedDataMatch = pageContent.match(/window\._sharedData\s*=\s*({.*?});/);
            if (sharedDataMatch) {
                const sharedData = JSON.parse(sharedDataMatch[1]);
                const userData = sharedData?.entry_data?.ProfilePage?.[0]?.graphql?.user || {};
                return userData;
            }
        } catch (error) {
            console.log(`   ⚠️  Error extracting sharedData: ${error.message}`);
        }

        // Alternative method: look for __additionalDataLoaded
        try {
            const additionalDataMatch = pageContent.match(/window\.__additionalDataLoaded\([^,]+,\s*({.*?})\);/);
            if (additionalDataMatch) {
                const additionalData = JSON.parse(additionalDataMatch[1]);
                const userData = additionalData?.graphql?.user || {};
                return userData;
            }
        } catch (error) {
            console.log(`   ⚠️  Error extracting additionalData: ${error.message}`);
        }

        return {};
    }

    async checkIfProfessionalAccount(session, username) {
        try {
            console.log(`   🔍 Checking account status for @${username}...`);
            
            // Strategy 1: Try API first (faster and more reliable)
            try {
                const apiUrl = `https://www.instagram.com/api/v1/users/web_profile_info/?username=${username}`;
                const apiHeaders = {
                    ...session.defaults.headers,
                    'X-IG-App-ID': '936619743392459',
                    'X-Requested-With': 'XMLHttpRequest',
                    'Referer': `https://www.instagram.com/${username}/`,
                    'X-ASBD-ID': '129477',
                    'X-IG-WWW-Claim': '0'
                };

                const apiResponse = await session.get(apiUrl, { 
                    headers: apiHeaders,
                    timeout: 10000 // 10 second timeout
                });

                if (apiResponse.status === 200 && apiResponse.data?.data?.user) {
                    const userData = apiResponse.data.data.user;
                    
                    const userId = userData.id;
                    const fullName = userData.full_name || 'Unknown';
                    const isBusiness = userData.is_business_account || false;
                    const isProfessional = userData.is_professional_account || false;
                    const categoryName = userData.category_name || 'Not specified';
                    const isVerified = userData.is_verified || false;
                    const followerCount = userData.edge_followed_by?.count || 0;

                    console.log(`   ✅ API data retrieved successfully`);
                    console.log(`   🆔 User ID: ${userId}`);
                    console.log(`   👤 Name: ${fullName}`);
                    console.log(`   👥 Followers: ${followerCount.toLocaleString()}`);
                    console.log(`   ${isVerified ? '✓' : '○'} Verified: ${isVerified ? 'Yes' : 'No'}`);

                    // Determine account type
                    let accountType = 'Personal';
                    if (isBusiness) {
                        accountType = 'Business';
                    } else if (isProfessional) {
                        accountType = 'Professional (Creator)';
                    }

                    const isProfessionalAccount = isBusiness || isProfessional;

                    console.log(`   📊 Account Type: ${accountType}`);
                    console.log(`   🏷️  Category: ${categoryName}`);

                    return {
                        is_professional: isProfessionalAccount,
                        account_type: accountType,
                        category: categoryName,
                        user_id: userId,
                        full_name: fullName,
                        is_verified: isVerified,
                        follower_count: followerCount
                    };
                }
            } catch (apiError) {
                console.log(`   ⚠️  API request failed, trying profile page...`);
            }

            // Strategy 2: Fallback to profile page scraping
            const profileUrl = `https://www.instagram.com/${username}/`;
            const response = await session.get(profileUrl, {
                timeout: 15000 // 15 second timeout
            });

            if (response.status !== 200) {
                console.log(`   ❌ Failed to load profile page (Status: ${response.status})`);
                return null;
            }

            // Extract user data from the page
            const pageContent = response.data;
            let userData = this.extractUserDataFromPage(pageContent);

            if (!userData || Object.keys(userData).length === 0) {
                console.log('   ❌ Could not extract user data from profile page');
                return null;
            }

            // Extract user information
            const userId = userData.id;
            const fullName = userData.full_name || 'Unknown';
            const isBusiness = userData.is_business_account || false;
            const isProfessional = userData.is_professional_account || false;
            const categoryName = userData.category_name || 'Not specified';
            const isVerified = userData.is_verified || false;

            if (!userId) {
                console.log('   ❌ Could not extract user ID');
                return null;
            }

            console.log(`   ✅ Profile data extracted`);
            console.log(`   🆔 User ID: ${userId}`);
            console.log(`   👤 Name: ${fullName}`);

            // Determine account type
            let accountType = 'Personal';
            if (isBusiness) {
                accountType = 'Business';
            } else if (isProfessional) {
                accountType = 'Professional (Creator)';
            }

            const isProfessionalAccount = isBusiness || isProfessional;

            console.log(`   📊 Account Type: ${accountType}`);
            console.log(`   🏷️  Category: ${categoryName}`);

            return {
                is_professional: isProfessionalAccount,
                account_type: accountType,
                category: categoryName,
                user_id: userId,
                full_name: fullName,
                is_verified: isVerified
            };
        } catch (error) {
            console.log(`   ❌ Error checking account: ${error.message}`);
            
            // Better error categorization
            if (error.code === 'ECONNABORTED' || error.code === 'ETIMEDOUT') {
                console.log(`   ⚠️  Network timeout - Instagram may be slow or blocking requests`);
            } else if (error.response?.status === 429) {
                console.log(`   ⚠️  Rate limited - too many requests to Instagram`);
            } else if (error.response?.status === 404) {
                console.log(`   ⚠️  Account not found - username may be incorrect`);
            } else if (error.response?.status === 401 || error.response?.status === 403) {
                console.log(`   ⚠️  Access denied - cookies may be invalid or expired`);
            }
            
            return null;
        }
    }

    parseInstagramAccounts(content, method = 'file') {
        const accounts = [];

        try {
            if (method === 'file') {
                // Parse JSON content
                const fileData = typeof content === 'string' ? JSON.parse(content) : content;

                if (Array.isArray(fileData)) {
                    accounts.push(...fileData);
                } else if (typeof fileData === 'object') {
                    if (fileData.accounts) {
                        accounts.push(...fileData.accounts);
                    } else {
                        accounts.push(fileData);
                    }
                }
            } else if (method === 'manual') {
                // Parse manual input (one account per line)
                const lines = content.trim().split('\n');
                for (const line of lines) {
                    const trimmedLine = line.trim();
                    if (trimmedLine) {
                        // Extract account info from line like:
                        // login;password;chave2fa: username password totp_secret
                        const parts = trimmedLine.split(/\s+/);
                        if (parts.length >= 1) {
                            const account = {
                                username: parts[0],
                                password: parts[1] || '',
                                totp_secret: parts[2] || ''
                            };
                            accounts.push(account);
                        }
                    }
                }
            }
        } catch (error) {
            console.log(`❌ Error parsing accounts: ${error.message}`);
        }

        return accounts;
    }

    async loadAllInstagramCookies(filename = 'instagram_cookies.json') {
        try {
            const path = await import('path');
            const fs = await import('fs/promises');
            const { fileURLToPath } = await import('url');

            const __filename = fileURLToPath(import.meta.url);
            const __dirname = path.dirname(__filename);

            const cookieFilePath = path.join(__dirname, '..', '..', 'data', 'cookies', filename);
            const fileContent = await fs.readFile(cookieFilePath, 'utf-8');
            const data = JSON.parse(fileContent);

            return data.accounts || {};
        } catch (error) {
            console.log(`❌ Error loading cookies: ${error.message}`);
            return {};
        }
    }

    async processAccounts(accounts, cookieAccounts) {
        const results = {
            total_accounts: accounts.length,
            successful_accounts: 0,
            failed_accounts: 0,
            professional_accounts: 0,
            accounts: []
        };

        for (const account of accounts) {
            const username = account.username || account.user || '';
            const password = account.password || '';
            const totpSecret = account.totp_secret || account.totp || '';

            console.log(`\n${'='.repeat(60)}`);
            console.log(`ACCOUNT: ${username}`);
            console.log('='.repeat(60));

            // Check if we have cookies for this account
            if (!cookieAccounts[username]) {
                console.log(`❌ No cookies found for account '${username}'`);
                results.accounts.push({
                    username,
                    status: 'No cookies available',
                    is_professional: null,
                    success: false
                });
                results.failed_accounts++;
                continue;
            }

            // Get cookies for this account
            const accountCookies = cookieAccounts[username].cookies || {};
            if (Object.keys(accountCookies).length === 0) {
                console.log(`❌ No cookies available for account '${username}'`);
                results.accounts.push({
                    username,
                    status: 'No cookies available',
                    is_professional: null,
                    success: false
                });
                results.failed_accounts++;
                continue;
            }

            // Create session with cookies
            const session = this.createSessionWithCookies(accountCookies);

            // Check if account is professional
            console.log('🔍 Checking if account is professional...');
            const professionalInfo = await this.checkIfProfessionalAccount(session, username);

            if (professionalInfo === null) {
                console.log('❌ Could not determine professional status');
                results.accounts.push({
                    username,
                    status: 'Could not check',
                    is_professional: null,
                    success: false
                });
                results.failed_accounts++;
                continue;
            }

            // Display results
            const isProfessional = professionalInfo.is_professional;
            const accountType = professionalInfo.account_type;
            const category = professionalInfo.category;
            const userId = professionalInfo.user_id;

            const status = isProfessional ? '✅ Professional' : '❌ Personal';
            console.log(`   🎯 Status: ${status}`);

            const accountResult = {
                username,
                password,
                totp_secret: totpSecret,
                status: `${accountType} (${category})`,
                is_professional: isProfessional,
                success: true,
                user_id: userId
            };

            results.accounts.push(accountResult);
            results.successful_accounts++;
            if (isProfessional) {
                results.professional_accounts++;
            }
        }

        return results;
    }

    generateInstasuccessContent(accounts) {
        const lines = [];
        for (const account of accounts) {
            if (account.success && account.is_professional) {
                const username = account.username;
                const password = account.password || '';
                const totpSecret = account.totp_secret || '';
                const line = `login;password;chave2fa: ${username} ${password} ${totpSecret}`;
                lines.push(line);
            }
        }
        return lines.join('\n');
    }

    generateInstafailedContent(accounts) {
        const lines = [];
        for (const account of accounts) {
            if (!account.success) {
                const username = account.username;
                const password = account.password || '';
                const totpSecret = account.totp_secret || '';
                const line = `login;password;chave2fa: ${username} ${password} ${totpSecret}`;
                lines.push(line);
            }
        }
        return lines.join('\n');
    }
}

