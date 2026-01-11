const fs = require('fs');
const path = require('path');

class ProxyManager {
    constructor() {
        this.proxyConfig = null;
        this.proxyConfigPath = path.join(__dirname, '..', 'proxy-config.json');
        this.loadProxyConfig();
    }

    loadProxyConfig() {
        try {
            if (fs.existsSync(this.proxyConfigPath)) {
                this.proxyConfig = JSON.parse(fs.readFileSync(this.proxyConfigPath, 'utf8'));
                console.log('✅ Конфигурация прокси загружена');
            } else {
                console.log('ℹ️ Файл proxy-config.json не найден, работаем без прокси');
            }
        } catch (error) {
            console.error('❌ Ошибка загрузки конфигурации прокси:', error.message);
        }
    }

    isProxyAvailable() {
        return this.proxyConfig && this.proxyConfig.proxy;
    }

    getProxyConfig() {
        if (!this.isProxyAvailable()) {
            return null;
        }

        const { ip, port, type, login, password } = this.proxyConfig.proxy;

        // Формируем строку прокси для разных библиотек
        const proxyUrl = login && password
            ? `${type.toLowerCase()}://${login}:${password}@${ip}:${port}`
            : `${type.toLowerCase()}://${ip}:${port}`;

        return {
            protocol: type.toLowerCase(),
            host: ip,
            port: parseInt(port),
            auth: login && password ? { username: login, password } : undefined,
            proxyUrl: proxyUrl
        };
    }

    getAxiosProxyConfig() {
        const proxyConfig = this.getProxyConfig();
        if (!proxyConfig) return {};

        return {
            proxy: {
                protocol: proxyConfig.protocol,
                host: proxyConfig.host,
                port: proxyConfig.port,
                auth: proxyConfig.auth
            }
        };
    }

    getSocksProxyConfig() {
        const proxyConfig = this.getProxyConfig();
        if (!proxyConfig || proxyConfig.protocol !== 'socks5') return null;

        return {
            host: proxyConfig.host,
            port: proxyConfig.port,
            userId: proxyConfig.auth?.username,
            password: proxyConfig.auth?.password
        };
    }

    // Метод для проверки работоспособности прокси
    async testProxy() {
        if (!this.isProxyAvailable()) {
            console.log('ℹ️ Прокси не настроен');
            return false;
        }

        try {
            const axios = require('axios');
            const proxyConfig = this.getAxiosProxyConfig();

            const response = await axios.get('https://httpbin.org/ip', {
                ...proxyConfig,
                timeout: 10000
            });

            console.log('✅ Прокси работает. Ваш IP:', response.data.origin);
            return true;
        } catch (error) {
            console.error('❌ Прокси не работает:', error.message);
            return false;
        }
    }
}

module.exports = new ProxyManager();