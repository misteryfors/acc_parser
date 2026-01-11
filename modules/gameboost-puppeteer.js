const puppeteer = require('puppeteer-extra');
const StealthPlugin = require('puppeteer-extra-plugin-stealth');
const fs = require('fs');
const path = require('path');

puppeteer.use(StealthPlugin());

/**
 * Парсинг GameBoost с использованием Puppeteer
 * @param {Object} config - Конфигурация сайта из SITE_CONFIGS
 * @param {Object} pagination - Настройки пагинации
 * @returns {Promise<Array>} - Массив всех accounts
 */
async function parseGameboostWithPuppeteer(config, pagination) {
    console.log(`🤖 [GAMEBOOST] Запускаю Puppeteer...`);

    const browser = await puppeteer.launch({
        headless: 'new',
        args: ['--no-sandbox', '--disable-setuid-sandbox'],
        dumpio: false
    });

    const page = await browser.newPage();

    let interceptedRequest = null;
    let requestIntercepted = false;

    await page.setRequestInterception(true);

    page.on('request', async request => {
        const url = request.url();

        if (!requestIntercepted && url.includes('gameboost.com/fortnite/accounts?page=2')) {
            try {
                const headers = request.headers();

                interceptedRequest = {
                    url: url,
                    method: request.method(),
                    headers: headers,
                    timestamp: new Date().toISOString()
                };

                requestIntercepted = true;
                console.log(`✅ [GAMEBOOST] Запрос перехвачен: ${url.substring(0, 60)}...`);

            } catch (error) {
                console.log(`❌ [GAMEBOOST] Ошибка перехвата: ${error.message}`);
            }
        }

        request.continue();
    });

    try {
        console.log('🌐 [GAMEBOOST] Загружаю страницу...');
        await page.goto('https://gameboost.com/fortnite/accounts?page=1', {
            waitUntil: 'domcontentloaded',
            timeout: 30000
        });

        await new Promise(resolve => setTimeout(resolve, 3000));

        const selectors = [
            'button[data-type="page"][value="2"][aria-label="Page 2"]',
            'button[value="2"]',
            'button[aria-label="Page 2"]',
            'button:has-text("2")'
        ];

        let buttonFound = false;
        let buttonElement = null;

        for (const selector of selectors) {
            const elements = await page.$$(selector);
            if (elements.length > 0) {
                buttonElement = elements[0];
                buttonFound = true;
                break;
            }
        }

        if (!buttonFound) {
            const xpathButtons = await page.$x('//button[text()="2"]');
            if (xpathButtons.length > 0) {
                buttonElement = xpathButtons[0];
                buttonFound = true;
            }
        }

        if (!buttonFound) {
            console.log('❌ [GAMEBOOST] Кнопка пагинации не найдена');
            return [];
        }

        if (buttonFound && buttonElement) {
            await buttonElement.scrollIntoView();
            await new Promise(resolve => setTimeout(resolve, 500));
            await buttonElement.click();

            await new Promise(resolve => setTimeout(resolve, 5000));

            if (interceptedRequest) {
                const startPage = pagination.startPage || 1;
                const endPage = pagination.maxPages || 10;
                const allAccounts = [];

                console.log(`📄 [GAMEBOOST] Парсинг страниц ${startPage}-${endPage}...`);

                for (let pageNum = startPage; pageNum <= endPage; pageNum++) {
                    try {
                        const newUrl = interceptedRequest.url.replace('page=2', `page=${pageNum}`);

                        const result = await page.evaluate(async (url, headers) => {
                            try {
                                const response = await fetch(url, {
                                    method: 'GET',
                                    headers: headers,
                                    credentials: 'include'
                                });

                                if (!response.ok) {
                                    return {
                                        page: parseInt(url.match(/page=(\d+)/)[1]),
                                        status: response.status,
                                        success: false,
                                        accounts: []
                                    };
                                }

                                const data = await response.json();
                                const accounts = data?.props?.model?.accounts?.data || [];

                                return {
                                    page: parseInt(url.match(/page=(\d+)/)[1]),
                                    status: response.status,
                                    success: true,
                                    accounts: accounts,
                                    totalOnPage: accounts.length
                                };

                            } catch (error) {
                                return {
                                    page: parseInt(url.match(/page=(\d+)/)[1]),
                                    status: 0,
                                    success: false,
                                    accounts: [],
                                    error: error.message
                                };
                            }
                        }, newUrl, interceptedRequest.headers);

                        if (result.success && result.accounts.length > 0) {
                            const mappedAccounts = result.accounts.map(item =>
                                config.jsonMapper ? config.jsonMapper(item) : item
                            );
                            allAccounts.push(...mappedAccounts);
                            console.log(`✅ [PAGE ${result.page}] ${result.accounts.length} аккаунтов`);
                        } else {
                            console.log(`⚠️ [PAGE ${result.page}] Нет данных`);
                        }

                        await new Promise(resolve => setTimeout(resolve, 100));

                    } catch (error) {
                        console.log(`❌ [PAGE ${pageNum}] Ошибка: ${error.message}`);
                    }
                }

                console.log(`✅ [GAMEBOOST] Собрано ${allAccounts.length} аккаунтов`);
                return allAccounts;

            } else {
                console.log('❌ [GAMEBOOST] Запрос не перехвачен');
                return [];
            }

        } else {
            return [];
        }

    } catch (error) {
        console.log(`❌ [GAMEBOOST] Ошибка: ${error.message}`);
        return [];
    } finally {
        await browser.close();
        console.log('🏁 [GAMEBOOST] Завершено');
    }
}

module.exports = {
    parseGameboostWithPuppeteer
};