class DataParser {
    constructor() {
        this.analyticsCache = new Map();
    }

    parseProductData(name, rareSkinsConfig) {
        const lowerCaseName = name.toLowerCase();

        return {
            skinCount: this.extractSkinCount(lowerCaseName),
            rareSkins: this.extractRareSkins(lowerCaseName, rareSkinsConfig)
        };
    }

    extractSkinCount(productName) {
        const skinMatch = productName.match(/(\d+)\s+(skins|outfits)/);
        return skinMatch && skinMatch[1] ? parseInt(skinMatch[1], 10) : 0;
    }

    extractRareSkins(productName, rareSkinsConfig) {
        const allRareSkins = (rareSkinsConfig || []).flatMap(tier => tier.skins || []);
        const rareSkinsFound = new Set();

        allRareSkins.forEach(skinRule => {
            const namesToSearch = [skinRule.name, ...(skinRule.aliases || [])].map(n => n.toLowerCase());
            const isSkinFound = namesToSearch.some(searchName => productName.includes(searchName));

            if (isSkinFound && !this.hasExclusion(productName, skinRule.exclude)) {
                rareSkinsFound.add(skinRule.name);
            }
        });

        return Array.from(rareSkinsFound);
    }

    hasExclusion(productName, exclusions) {
        return (exclusions || []).some(exclusion =>
            productName.includes(exclusion.toLowerCase())
        );
    }

    getAnalyticsCohortKey(product, config) {
        const cacheKey = `${product.skinCount}_${product.rareSkins.join('_')}`;
        if (this.analyticsCache.has(cacheKey)) {
            return this.analyticsCache.get(cacheKey);
        }

        const skinCohort = (config.skinCountCohorts || []).find(
            c => product.skinCount >= c.min && product.skinCount <= c.max
        );
        const cohortLabel = skinCohort ? skinCohort.label : 'unknown';
        const skinProfilePart = this.getSkinProfilePart(product, config);

        const result = `${cohortLabel}_${skinProfilePart}`;
        this.analyticsCache.set(cacheKey, result);
        return result;
    }

    getSkinProfilePart(product, config) {
        if (!product.rareSkins?.length || !config.rareSkinTiers) {
            return 'base';
        }

        const sortedTiers = [...config.rareSkinTiers].sort((a, b) => a.tier - b.tier);

        for (const tier of sortedTiers) {
            const tierSkins = new Set((tier.skins || []).map(s => s.name));
            const dominantSkins = product.rareSkins.filter(s => tierSkins.has(s));

            if (dominantSkins.length > 0) {
                dominantSkins.sort();
                return `t${tier.tier}_${dominantSkins.join('_').toLowerCase().replace(/\s+/g, '-')}`;
            }
        }

        return 'base';
    }

    prepareProductsForBatchWrite(itemsData, siteConfig, appConfig) {
        console.log(`[Parser] Подготовка ${itemsData.length} товаров к записи...`);

        return itemsData.map(item => {
            const mappedItem = siteConfig.rowMapper(item);
            const name = mappedItem['Название'] || 'N/A';
            const price = this.parsePrice(mappedItem['Цена']);

            const parsedData = this.parseProductData(name, appConfig.rareSkinTiers);
            const analyticsCohortKey = this.getAnalyticsCohortKey(parsedData, appConfig);
            const pricePerSkin = parsedData.skinCount > 0 ? (price / parsedData.skinCount) : 0;

            return {
                market: siteConfig.name,
                name: name,
                price: price,
                platform: mappedItem['Платформа'] || 'N/A',
                seller: mappedItem['Продавец'] || 'N/A',
                sellerLink: mappedItem['Ссылка на продавца'] || 'N/A',
                productLink: mappedItem['Ссылка на товар'] || 'N/A',
                skinCount: parsedData.skinCount,
                pricePerSkin: pricePerSkin,
                rareSkins: parsedData.rareSkins,
                analyticsCohortKey: analyticsCohortKey,
            };
        });
    }

    parsePrice(price) {
        if (typeof price === 'number') return price;
        if (typeof price !== 'string') return 0;

        const match = price.replace(/,/g, '').match(/(\d+\.?\d*)/);
        return match ? parseFloat(match[0]) : 0;
    }

    aggregateAndFinalizeReport(preparedProducts) {
        console.log(`[Aggregator] Агрегация для ${preparedProducts.length} товаров...`);
        const marketCohorts = {};

        preparedProducts.forEach(product => {
            if (!this.isValidProduct(product)) return;

            const { analyticsCohortKey, seller, price, skinCount, pricePerSkin } = product;

            if (!marketCohorts[analyticsCohortKey]) {
                marketCohorts[analyticsCohortKey] = {
                    seller_breakdown: {},
                    price_per_skin_distribution: []
                };
            }

            this.updateSellerBreakdown(marketCohorts[analyticsCohortKey], seller, price, skinCount);
            marketCohorts[analyticsCohortKey].price_per_skin_distribution.push(pricePerSkin);
        });

        return this.calculateCohortStatistics(marketCohorts);
    }

    isValidProduct(product) {
        return product.analyticsCohortKey &&
            product.seller &&
            typeof product.price === 'number' &&
            typeof product.pricePerSkin === 'number';
    }

    updateSellerBreakdown(cohort, seller, price, skinCount) {
        if (!cohort.seller_breakdown[seller]) {
            cohort.seller_breakdown[seller] = {
                totalPrice: 0,
                totalSkins: 0,
                productCount: 0
            };
        }

        const sellerData = cohort.seller_breakdown[seller];
        sellerData.totalPrice += price;
        sellerData.totalSkins += (skinCount || 0);
        sellerData.productCount += 1;
    }

    calculateCohortStatistics(marketCohorts) {
        console.log('[Finalizer] Расчет статистики...');

        for (const cohortKey in marketCohorts) {
            const cohort = marketCohorts[cohortKey];
            const distribution = cohort.price_per_skin_distribution.sort((a, b) => a - b);

            if (distribution.length > 0) {
                cohort.stats = this.calculateDistributionStats(distribution);
            }

            delete cohort.price_per_skin_distribution;
        }

        return marketCohorts;
    }

    calculateDistributionStats(distribution) {
        const mid = Math.floor(distribution.length / 2);
        const q1Index = Math.floor(distribution.length / 4);
        const q3Index = Math.floor(distribution.length * 3 / 4);

        return {
            median_price_per_skin: distribution.length % 2 !== 0 ?
                distribution[mid] : (distribution[mid - 1] + distribution[mid]) / 2,
            q1_price_per_skin: distribution[q1Index],
            q3_price_per_skin: distribution[q3Index],
            min_price_per_skin: distribution[0],
            max_price_per_skin: distribution[distribution.length - 1],
            product_count_for_stats: distribution.length
        };
    }
}

module.exports = new DataParser();