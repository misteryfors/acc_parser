const fs = require('fs');
const path = require('path');
const firebase = require('../modules/firebase');
const parser = require('../modules/parser');
const fetcher = require('../modules/fetch');

const SAVE_DEBUG_FILES = false;

async function processSiteData(siteKey, SITE_CONFIGS) {
    console.log(`\n🎮 Обработка ${siteKey}...`);
    const siteConfig = SITE_CONFIGS[siteKey];

    // 1. Сбор данных
    const siteData = await fetcher.fetchSiteData(siteKey, siteConfig);
    if (!siteData?.data?.length) {
        console.log(`❌ Нет данных для ${siteKey}`);
        return null;
    }

    // Сохранение сырых данных
    if (SAVE_DEBUG_FILES) {
        const timestamp = new Date().toISOString().replace(/[:.]/g, '-').replace('T', '_').split('.')[0];
        const rawFilename = `${siteConfig.name}_raw_${timestamp}.json`;
        const outputsDir = path.join(__dirname, '../outputs');

        if (!fs.existsSync(outputsDir)) {
            fs.mkdirSync(outputsDir, { recursive: true });
        }

        const rawFilePath = path.join(outputsDir, rawFilename);
        const rawData = {
            site: siteKey,
            timestamp: new Date().toISOString(),
            config: siteConfig,
            fetchedData: siteData.data,
            rawResponse: siteData.rawResponse,
            metadata: {
                itemsCount: siteData.data.length,
                parsingMethod: siteData.parsingMethod,
                pagesProcessed: siteData.pagesProcessed
            }
        };

        fs.writeFileSync(rawFilePath, JSON.stringify(rawData, null, 2));
        console.log(`💾 Сырые данные сохранены в: ${rawFilePath}`);
    }

    // 🔥 ВЫВОД СТАТИСТИКИ ДЛЯ G2G
    if (siteKey === 'g2g' && siteData.statistics) {
        const stats = siteData.statistics;
        console.log(`📊 G2G Статистика: ${stats.unique} из ${stats.expected} (${stats.efficiency}% эффективность)`);
    }

    // 2. Загрузка конфигурации
    const appConfig = await firebase.getAppConfig();

    // 3. Обработка данных
    const preparedProducts = parser.prepareProductsForBatchWrite(siteData.data, siteConfig, appConfig);
    const finalReport = parser.aggregateAndFinalizeReport(preparedProducts);

    // 4. Сохранение отчета в файл
    if (SAVE_DEBUG_FILES) {
        const timestamp = new Date().toISOString().replace(/[:.]/g, '-').replace('T', '_').split('.')[0];
        const reportFilename = `${siteConfig.name}_report_${timestamp}.json`;
        const outputsDir = path.join(__dirname, '../outputs');

        if (!fs.existsSync(outputsDir)) {
            fs.mkdirSync(outputsDir, { recursive: true });
        }

        const reportFilePath = path.join(outputsDir, reportFilename);
        const outputData = {
            site: siteKey,
            timestamp: new Date().toISOString(),
            itemsProcessed: siteData.data.length,
            preparedProducts: preparedProducts,
            finalReport: finalReport,
            appConfig: appConfig
        };

        fs.writeFileSync(reportFilePath, JSON.stringify(outputData, null, 2));
        console.log(`💾 Отчет сохранен в: ${reportFilePath}`);
    }

    // 5. Сохранение в Firebase
    const firestoreResult = await firebase.saveAllData(finalReport, preparedProducts, siteConfig.name);

    console.log(`✅ ${siteKey}: ${siteData.data.length} записей`);

    return {
        site: siteKey,
        itemsProcessed: siteData.data.length,
        firestoreResult: firestoreResult,
        statistics: siteData.statistics
    };
}

async function testSiteStructure(siteKey, SITE_CONFIGS) {
    const config = SITE_CONFIGS[siteKey];
    if (!config) {
        console.log(`❌ Конфигурация для "${siteKey}" не найдена`);
        return;
    }

    return await fetcher.testSiteStructure(siteKey, config);
}

module.exports = {
    processSiteData,
    testSiteStructure,
    SAVE_DEBUG_FILES
};