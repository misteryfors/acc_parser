const axios = require('axios');
const { SocksProxyAgent } = require('socks-proxy-agent');
const { HttpsProxyAgent } = require('https-proxy-agent');
const { SmartScraper } = require('./cloudflareBypass');
const proxyManager = require('./proxy');

class DataFetcher {
    constructor() {
        this.retryDelays = [1000, 3000, 5000];
    }

    async fetchSiteData(siteKey, siteConfig) {
        console.log(`🚀 Получаем ${siteConfig.name} (метод: ${siteConfig.parsingMethod})`);

        try {
            if (siteConfig.parsingMethod === 'puppeteer' && siteKey === 'gameboost') {
                return await this.#fetchGameboostWithPuppeteer(siteConfig);
            } else if (siteKey === 'g2g') {
                return await this.#fetchG2G(siteConfig);
            } else if (siteConfig.pagination?.enabled) {
                return await this.#fetchWithPagination(siteConfig);
            } else {
                return await this.#fetchSinglePage(siteConfig);
            }
        } catch (error) {
            console.error(`❌ ${siteConfig.name}:`, error.message);
            return null;
        }
    }

    async #fetchGameboostWithPuppeteer(config) {
        console.log(`🤖 Использую Puppeteer для ${config.name}...`);

        const { parseGameboostWithPuppeteer } = require('./gameboost-puppeteer');
        const data = await parseGameboostWithPuppeteer(config, config.pagination);

        return { data, config };
    }

    async #fetchG2G(config) {
        console.log('🔍 G2G глубокий поиск...');

        const pageSize = config.params?.page_size || 48;
        const maxPages = config.pagination?.maxPages || 10;
        const maxResults = pageSize * maxPages;

        const CHARACTERS = 'abcdefghijklmnopqrstuvwxyz0123456789+';
        const allItems = [];
        const seenIds = new Set();
        let totalResultsCollected = 0;
        let pagesCollected = 0;

        for (let char1 of CHARACTERS) {
            for (let char2 of CHARACTERS) {
                if (totalResultsCollected >= maxResults) break;

                const query = char1 + char2;
                const count = await this.#checkG2GCount(query);

                if (count > 0) {
                    const pagesNeeded = Math.ceil(count / pageSize);
                    const pagesToFetch = Math.min(pagesNeeded, maxPages);
                    const items = await this.#fetchG2GPage(query, config, pagesToFetch, pagesCollected, maxPages);

                    items.forEach(item => {
                        if (!seenIds.has(item.id) && totalResultsCollected < maxResults) {
                            seenIds.add(item.id);
                            allItems.push(item);
                            totalResultsCollected++;

                            if (totalResultsCollected % pageSize === 0) {
                                pagesCollected = Math.floor(totalResultsCollected / pageSize);
                                console.log(`📊 Выполнено ${pagesCollected}/${maxPages} страниц (${totalResultsCollected}/${maxResults} аккаунтов)`);
                            }
                        }
                    });
                }

                if (totalResultsCollected >= maxResults) break;
                await this.delay(300);
            }
            if (totalResultsCollected >= maxResults) break;
        }

        console.log(`📊 G2G: ${allItems.length} записей (лимит: ${maxResults})`);
        return { data: allItems, config };
    }

    async #checkG2GCount(searchQuery) {
        try {
            const response = await axios({
                url: 'https://sls.g2g.com/offer/search_result_count',
                params: { seo_term: 'fn-account', q: searchQuery, page_size: 48, currency: 'CHF', country: 'CH' },
                timeout: 5000
            });
            return response.data?.payload?.total_result || 0;
        } catch {
            return 0;
        }
    }

    async #fetchG2GPage(searchQuery, config, pageLimit, currentPages, maxPages) {
        const pageSize = config.params?.page_size || 48;
        const items = [];

        for (let page = 1; page <= pageLimit; page++) {
            try {
                const response = await axios({
                    url: 'https://sls.g2g.com/offer/search',
                    params: {
                        seo_term: 'fn-account',
                        q: searchQuery,
                        page_size: pageSize,
                        page,
                        currency: 'CHF',
                        country: 'CH'
                    },
                    headers: config.headers,
                    timeout: 3000
                });

                const pageItems = config.dataExtractor(response.data);
                items.push(...pageItems);
                await this.delay(400);
            } catch {
                // Пропускаем страницу при ошибке
            }
        }

        return items;
    }

    async #fetchWithPagination(config) {
        console.log('📄 Пагинация...');

        const MAX_PAGES = config.pagination?.maxPages || 10;
        const allItems = [];
        let currentPage = config.pagination?.startPage || 1;

        while (currentPage <= MAX_PAGES) {
            try {
                const pageData = await this.#fetchPage(config, currentPage);

                if (pageData?.data?.length > 0) {
                    allItems.push(...pageData.data);
                    console.log(`✅ Страница ${currentPage}: ${pageData.data.length} элементов`);
                } else if (config.pagination?.stopOnEmpty) {
                    console.log(`🛑 Пустая страница ${currentPage}, останавливаемся`);
                    break;
                }

                await this.delay(1000);
                currentPage++;
            } catch (error) {
                console.error(`❌ Страница ${currentPage}:`, error.message);
                currentPage++;
            }
        }

        console.log(`📊 ${config.name}: ${allItems.length} элементов`);
        return { data: allItems, config, pagesProcessed: currentPage - 1 };
    }

    async #fetchPage(config, pageNumber = null) {
        const useAdvanced = config.parsingMethod === 'advanced';

        try {
            if (useAdvanced) {
                return await this.#fetchAdvanced(config, pageNumber);
            } else {
                return await this.#fetchSimple(config, pageNumber);
            }
        } catch (error) {
            if (useAdvanced) {
                console.log('🔄 Advanced не сработал, пробуем simple...');
                return await this.#fetchSimple(config, pageNumber);
            }
            throw error;
        }
    }

    async #fetchAdvanced(config, pageNumber = null) {
        const scraper = new SmartScraper();
        const url = this.#buildUrl(config, pageNumber);
        const proxyConfig = proxyManager.getProxyConfig();

        if (proxyConfig) scraper.setProxy(proxyConfig.proxyUrl);

        const html = await scraper.fetchWithSmartRetry(url, 3);
        return { data: config.dataExtractor(html), rawResponse: html };
    }

    async #fetchSimple(config, pageNumber = null) {
        const requestConfig = this.#buildRequestConfig(config, pageNumber);
        const response = await axios(requestConfig);
        return { data: config.dataExtractor(response.data), rawResponse: response.data };
    }

    async #fetchSinglePage(config) {
        return await this.#fetchPage(config);
    }

    #buildRequestConfig(config, pageNumber = null) {
        const requestConfig = {
            method: config.method || 'GET',
            url: config.url,
            headers: { ...config.headers },
            timeout: 30000
        };

        if (pageNumber !== null && config.pagination) {
            if (config.params) {
                requestConfig.params = { ...config.params, [config.pagination.paramName]: pageNumber };
            }
            if (config.data && config.method === 'POST') {
                requestConfig.data = this.#updatePostData(config.data, pageNumber, config);
            }
        } else {
            if (config.params) requestConfig.params = config.params;
            if (config.data) requestConfig.data = config.data;
        }

        const proxyAgent = this.#getProxyAgent();
        if (proxyAgent) {
            requestConfig.httpsAgent = proxyAgent;
            requestConfig.httpAgent = proxyAgent;
        }

        return requestConfig;
    }

    #updatePostData(data, pageNumber, config) {
        const updatedData = JSON.parse(JSON.stringify(data));
        const paramName = config.name === 'skycoach' ? 'page' : config.pagination.paramName;
        updatedData[paramName] = pageNumber;
        return updatedData;
    }

    #buildUrl(config, pageNumber = null) {
        if (!pageNumber) return config.url;
        if (config.name === 'playerauctions') {
            return `${config.url}?Serverid=0&Isdelivery=0&PageIndex=${pageNumber}`;
        }

        let url = config.url;
        const separator = url.includes('?') ? '&' : '?';
        url += `${separator}${config.pagination.paramName}=${pageNumber}`;

        if (config.params) {
            Object.entries(config.params).forEach(([key, value]) => {
                if (key !== config.pagination.paramName) {
                    url += `&${key}=${value}`;
                }
            });
        }

        return url;
    }

    #getProxyAgent() {
        if (!proxyManager.isProxyAvailable()) return null;

        const proxyConfig = proxyManager.getProxyConfig();
        if (!proxyConfig) return null;

        try {
            const AgentClass = proxyConfig.protocol.includes('socks') ? SocksProxyAgent : HttpsProxyAgent;
            return new AgentClass(proxyConfig.proxyUrl);
        } catch {
            return null;
        }
    }

    async testSiteStructure(siteKey, config) {
        console.log(`🔍 Тестируем ${siteKey}...`);

        try {
            const result = await this.#fetchPage(config);
            console.log(`✅ Успех! ${result.data.length} элементов`);
            if (result.data.length > 0) {
                console.log('📋 Пример:', JSON.stringify(result.data[0], null, 2));
            }
            return result.data;
        } catch (error) {
            console.error(`❌ Ошибка:`, error.message);
            return null;
        }
    }

    async delay(ms) {
        return new Promise(resolve => setTimeout(resolve, ms));
    }
}

module.exports = new DataFetcher();