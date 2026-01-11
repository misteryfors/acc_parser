const puppeteer = require('puppeteer-extra');
const StealthPlugin = require('puppeteer-extra-plugin-stealth');
puppeteer.use(StealthPlugin());

async function getToken(username, password, proxyConfig = null) {
    const launchOptions = {
        headless: false,
        args: ['--no-sandbox', '--disable-setuid-sandbox']
    };

    // Добавляем прокси если доступно
    if (proxyConfig) {
        launchOptions.args.push(`--proxy-server=socks5://${proxyConfig.ip}:${proxyConfig.port}`);
    }

    const browser = await puppeteer.launch(launchOptions);

    const page = await browser.newPage();
    let token = null;

    try {
        // Устанавливаем аутентификацию прокси если есть логин/пароль
        if (proxyConfig && proxyConfig.login && proxyConfig.password) {
            await page.authenticate({
                username: proxyConfig.login,
                password: proxyConfig.password
            });
        }

        console.log('🔐 Логин...');
        await page.goto('https://account.playerauctions.com/login', {
            waitUntil: 'domcontentloaded',
            timeout: 60000
        });

        // Ждем токен
        page.on('request', (request) => {
            const authHeader = request.headers().authorization;
            if (authHeader && authHeader.toLowerCase().startsWith('bearer ') && !token) {
                token = authHeader.replace(/^bearer /i, '');
                console.log('✅ Токен получен');
            }
        });

        await page.waitForSelector('#username', { timeout: 10000 });

        // Старые методы для совместимости
        await page.type('#username', username);
        await page.type('#password', password);

        // Проверяем капчу
        const hasCaptcha = await page.$('iframe[src*="captcha"]');
        if (hasCaptcha) {
            console.log('🛑 Решите капчу...');
            await page.waitForFunction(() => {
                const btn = document.querySelector('button.btn-warning[type="submit"]');
                return btn && !btn.disabled;
            }, { timeout: 180000 });
        }

        await page.click('button.btn-warning[type="submit"]');

        // Ждем токен 1 минуту (старый способ)
        const start = Date.now();
        while (!token && Date.now() - start < 60000) {
            await new Promise(resolve => setTimeout(resolve, 1000));
        }

        if (!token) throw new Error('Токен не получен');
        return token;

    } finally {
        await browser.close();
    }
}

module.exports = getToken;