const puppeteer = require('puppeteer-extra');
const StealthPlugin = require('puppeteer-extra-plugin-stealth');
const UserAgent = require('user-agents');

// Используем stealth плагины
puppeteer.use(StealthPlugin());

class CloudflareBypass {
    constructor() {
        this.userAgents = [];
        this.proxyUrl = null;
        this.initUserAgents();
    }

    initUserAgents() {
        // Генерируем реалистичные user agents
        for (let i = 0; i < 10; i++) {
            const userAgent = new UserAgent({
                deviceCategory: 'desktop',
                platform: 'Win32'
            });
            this.userAgents.push(userAgent.toString());
        }
    }

    setProxy(proxyUrl) {
        this.proxyUrl = proxyUrl;
        console.log(`🔌 Установлен прокси: ${this.maskProxyUrl(proxyUrl)}`);
    }

    // Маскируем прокси для безопасности логов
    maskProxyUrl(proxyUrl) {
        if (!proxyUrl) return 'none';
        try {
            const url = new URL(proxyUrl);
            return `${url.protocol}//***:***@${url.hostname}:${url.port}`;
        } catch {
            return 'invalid-proxy';
        }
    }

    getRandomUserAgent() {
        return this.userAgents[Math.floor(Math.random() * this.userAgents.length)];
    }

    async smartBypassWithPuppeteer(url) {
        let browser;
        try {
            console.log('🧠 Запускаем умный обход Cloudflare...');

            const userAgent = this.getRandomUserAgent();
            console.log('🤖 User Agent:', userAgent);

            const launchOptions = {
                headless: 'new',
                args: [
                    '--no-sandbox',
                    '--disable-setuid-sandbox',
                    '--disable-web-security',
                    '--disable-features=IsolateOrigins,site-per-process',
                    '--disable-blink-features=AutomationControlled',
                    '--disable-dev-shm-usage',
                    '--disable-accelerated-2d-canvas',
                    '--no-first-run',
                    '--no-zygote',
                    '--disable-gpu',
                    '--window-size=1920,1080',
                    `--user-agent=${userAgent}`,
                    '--lang=en-US,en'
                ]
            };

            // Добавляем прокси если есть (только HTTP прокси для Puppeteer)
            if (this.proxyUrl && this.proxyUrl.startsWith('http')) {
                launchOptions.args.push(`--proxy-server=${this.proxyUrl}`);
                console.log(`🔌 Browser запускается с HTTP прокси`);
            } else if (this.proxyUrl) {
                console.log(`⚠️ Puppeteer не поддерживает SOCKS прокси напрямую, работаем без прокси`);
            }

            browser = await puppeteer.launch(launchOptions);

            const page = await browser.newPage();

            // Эмулируем человеческое поведение
            await page.setViewport({ width: 1920, height: 1080 });
            await page.setUserAgent(userAgent);

            // Устанавливаем языковые настройки
            await page.setExtraHTTPHeaders({
                'accept-language': 'en-US,en;q=0.9',
                'accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,image/apng,*/*;q=0.8',
                'accept-encoding': 'gzip, deflate, br',
            });

            // Симулируем человеческие действия
            await this.simulateHumanBehavior(page);

            console.log('📡 Переходим на страницу...');

            // Переходим с особыми настройками
            await page.goto(url, {
                waitUntil: 'domcontentloaded',
                timeout: 45000
            });

            // Проверяем статус
            const pageTitle = await page.title();
            console.log('📄 Текущий заголовок:', pageTitle);

            // Если это Cloudflare, используем расширенную стратегию
            if (pageTitle.includes('Just a moment') || pageTitle.includes('Checking your browser')) {
                console.log('🛡️ Обнаружен Cloudflare, применяем расширенный обход...');
                return await this.handleCloudflareChallenge(page, url);
            }

            // Дополнительная проверка контента
            const html = await page.content();
            if (this.isBlocked(html)) {
                throw new Error('Обнаружена блокировка Cloudflare');
            }

            console.log('✅ Успешно обошли защиту!');
            return html;

        } catch (error) {
            console.error('❌ Ошибка в smart bypass:', error.message);
            throw error;
        } finally {
            if (browser) {
                await browser.close();
                console.log('🔚 Браузер закрыт');
            }
        }
    }

    async handleCloudflareChallenge(page, url) {
        console.log('🎯 Обрабатываем Cloudflare challenge...');

        let attempts = 0;
        const maxAttempts = 3;

        while (attempts < maxAttempts) {
            attempts++;
            console.log(`🔄 Попытка ${attempts}/${maxAttempts}`);

            try {
                // Ждем появления основного контента
                await page.waitForFunction(
                    () => {
                        const title = document.title;
                        return !title.includes('Just a moment') &&
                            !title.includes('Checking your browser') &&
                            document.body.innerText.length > 1000;
                    },
                    {
                        timeout: 30000,
                        polling: 1000
                    }
                );

                console.log('✅ Challenge пройден!');

                // Дополнительная задержка для стабилизации
                await this.randomDelay(2000, 5000);

                const finalHtml = await page.content();
                if (!this.isBlocked(finalHtml)) {
                    return finalHtml;
                }

            } catch (error) {
                console.log(`⚠️ Попытка ${attempts} не удалась: ${error.message}`);

                if (attempts < maxAttempts) {
                    // Пробуем обновить страницу с новыми параметрами
                    await this.randomDelay(3000, 7000);
                    await page.reload({ waitUntil: 'domcontentloaded' });
                }
            }
        }

        throw new Error('Не удалось пройти Cloudflare challenge');
    }

    async simulateHumanBehavior(page) {
        // Случайные движения мыши
        await page.mouse.move(
            Math.random() * 800 + 100,
            Math.random() * 600 + 100
        );

        // Случайная прокрутка
        await page.evaluate(() => {
            window.scrollBy(0, Math.random() * 500 + 100);
        });

        await this.randomDelay(500, 1500);
    }

    async randomDelay(min, max) {
        const delay = Math.random() * (max - min) + min;
        await new Promise(resolve => setTimeout(resolve, delay));
    }

    isBlocked(html) {
        const blockedIndicators = [
            'Enable JavaScript and cookies to continue',
            'Just a moment',
            'Checking your browser',
            'DDoS protection',
            'cloudflare',
            'access denied',
            '403 forbidden'
        ];

        const lowerHtml = html.toLowerCase();
        return blockedIndicators.some(indicator =>
            lowerHtml.includes(indicator.toLowerCase())
        );
    }

    // Метод с использованием curl через child_process
    async bypassWithCurl(url) {
        const { exec } = require('child_process');
        const { promisify } = require('util');
        const execAsync = promisify(exec);

        try {
            console.log('🔄 Пробуем curl...');

            let command = `curl -L -s "${url}" \
                -H "User-Agent: ${this.getRandomUserAgent()}" \
                -H "Accept: text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8" \
                -H "Accept-Language: en-US,en;q=0.5" \
                -H "Accept-Encoding: gzip" \
                -H "Connection: keep-alive" \
                --compressed \
                --max-time 30`;

            // Добавляем прокси если есть
            if (this.proxyUrl) {
                if (this.proxyUrl.startsWith('socks5://')) {
                    command += ` --socks5 ${this.proxyUrl.replace('socks5://', '')}`;
                } else if (this.proxyUrl.startsWith('http://')) {
                    command += ` --proxy ${this.proxyUrl}`;
                }
                console.log(`🔌 Curl с прокси`);
            }

            const { stdout } = await execAsync(command);

            if (this.isBlocked(stdout)) {
                throw new Error('Cloudflare блокирует curl');
            }

            console.log('✅ Curl сработал!');
            return stdout;

        } catch (error) {
            console.error('❌ Curl не сработал:', error.message);
            throw error;
        }
    }

    // Простой HTTP запрос с прокси
    async bypassWithHttpRequest(url) {
        try {
            console.log('🌐 Пробуем HTTP запрос...');

            const axios = require('axios');
            const { SocksProxyAgent } = require('socks-proxy-agent');
            const { HttpsProxyAgent } = require('https-proxy-agent');

            const config = {
                method: 'GET',
                url: url,
                headers: {
                    'User-Agent': this.getRandomUserAgent(),
                    'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
                    'Accept-Language': 'en-US,en;q=0.5',
                    'Accept-Encoding': 'gzip, deflate, br',
                    'Connection': 'keep-alive'
                },
                timeout: 30000
            };

            // Добавляем прокси если есть
            if (this.proxyUrl) {
                let agent;
                if (this.proxyUrl.startsWith('socks5://')) {
                    agent = new SocksProxyAgent(this.proxyUrl);
                } else {
                    agent = new HttpsProxyAgent(this.proxyUrl);
                }
                config.httpsAgent = agent;
                config.httpAgent = agent;
                console.log(`🔌 HTTP запрос с прокси`);
            }

            const response = await axios(config);
            const html = response.data;

            if (this.isBlocked(html)) {
                throw new Error('Cloudflare блокирует HTTP запрос');
            }

            console.log('✅ HTTP запрос сработал!');
            return html;

        } catch (error) {
            console.error('❌ HTTP запрос не сработал:', error.message);
            throw error;
        }
    }
}

// Улучшенная система повторных попыток с кэшированием
class SmartScraper {
    constructor() {
        this.bypass = new CloudflareBypass();
        this.cache = new Map();
        this.lastSuccessMethod = null;
    }

    setProxy(proxyUrl) {
        this.bypass.setProxy(proxyUrl);
    }

    async fetchWithSmartRetry(url, maxRetries = 3) {
        // Проверяем кэш
        const cacheKey = url;
        if (this.cache.has(cacheKey)) {
            console.log('📦 Используем кэшированные данные');
            return this.cache.get(cacheKey);
        }

        const methods = [
            { name: 'http_request', fn: () => this.bypass.bypassWithHttpRequest(url) },
            { name: 'puppeteer_smart', fn: () => this.bypass.smartBypassWithPuppeteer(url) },
            { name: 'curl', fn: () => this.bypass.bypassWithCurl(url) }
        ];

        // Начинаем с последнего успешного метода
        if (this.lastSuccessMethod) {
            methods.unshift(methods.splice(
                methods.findIndex(m => m.name === this.lastSuccessMethod), 1
            )[0]);
        }

        for (let attempt = 1; attempt <= maxRetries; attempt++) {
            console.log(`\n🔄 ПОПЫТКА ${attempt}/${maxRetries}`);

            for (const method of methods) {
                console.log(`\n🔧 Тестируем: ${method.name}`);

                try {
                    // Случайная задержка между запросами
                    await this.randomDelay(2000, 5000);

                    const html = await method.fn();

                    // Сохраняем успешный метод
                    this.lastSuccessMethod = method.name;
                    this.cache.set(cacheKey, html);

                    console.log(`🎉 УСПЕХ! Метод ${method.name} сработал!`);
                    return html;

                } catch (error) {
                    console.log(`❌ ${method.name}: ${error.message}`);

                    // Увеличиваем задержку после каждой неудачи
                    const delay = Math.min(3000 * attempt, 15000);
                    console.log(`⏳ Ждем ${delay/1000} секунд...`);
                    await new Promise(resolve => setTimeout(resolve, delay));
                }
            }
        }

        throw new Error(`Все методы не сработали после ${maxRetries} попыток`);
    }

    async randomDelay(min, max) {
        const delay = Math.random() * (max - min) + min;
        await new Promise(resolve => setTimeout(resolve, delay));
    }

    clearCache() {
        this.cache.clear();
        this.lastSuccessMethod = null;
    }
}

// Упрощенная функция для экспорта (совместимость со старым кодом)
async function bypassCloudflare(url) {
    const scraper = new SmartScraper();
    return await scraper.fetchWithSmartRetry(url, 3);
}

// Главная функция (для обратной совместимости)
async function fetchPlayerAuctionsAdvanced() {
    const url = 'https://www.playerauctions.com/fortnite-account/';
    const scraper = new SmartScraper();

    try {
        console.log('🎯 Продвинутый скрапинг PlayerAuctions...');
        console.log('💡 Используем умные стратегии обхода...');

        const html = await scraper.fetchWithSmartRetry(url, 3);

        // Парсим HTML
        const cheerio = require('cheerio');
        const $ = cheerio.load(html);

        console.log('📊 УСПЕХ! Получили контент!');
        console.log('📄 Заголовок:', $('title').text().trim());
        console.log('📏 Длина HTML:', html.length, 'символов');

        // Сохраняем HTML для анализа
        const fs = require('fs');
        fs.writeFileSync('debug_page.html', html);
        console.log('💾 HTML сохранен в debug_page.html');

        return $;

    } catch (error) {
        console.error('💥 Критическая ошибка:', error.message);

        // Очищаем кэш при ошибке
        scraper.clearCache();

        return null;
    }
}

// Экспортируем ВСЕ классы и функции
module.exports = {
    SmartScraper,
    CloudflareBypass,
    fetchPlayerAuctionsAdvanced,
    bypassCloudflare // для обратной совместимости
};