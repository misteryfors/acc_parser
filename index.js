const { processSiteData, testSiteStructure } = require('./modules/main');
const proxyManager = require('./modules/proxy'); // Добавляем импорт
const fs = require('fs');
const path = require('path');
const cheerio = require("cheerio");

// Загружаем всю конфигурацию пагинации из JSON файла
const PAGINATION_CONFIG_PATH = path.join(__dirname, 'pagination-config.json');
let paginationConfig;

try {
    paginationConfig = JSON.parse(fs.readFileSync(PAGINATION_CONFIG_PATH, 'utf8'));
    console.log('✅ Конфигурация пагинации загружена из pagination-config.json');
} catch (error) {
    console.error('❌ Ошибка загрузки pagination-config.json, используем настройки по умолчанию', error);
    // Настройки по умолчанию на случай, если файл не найден
    paginationConfig = {
        COMMON_PAGINATION: {
            enabled: true,
            paramName: 'page',
            startPage: 1,
            maxPages: 10,
            stopOnEmpty: true,
            saveEveryPages: 2
        }
    };
}

const COMMON_PAGINATION = paginationConfig.COMMON_PAGINATION;

// Конфигурация сайтов с настройками методов парсинга
const SITE_CONFIGS = {
    gameboost: {
        name: 'GameBoost',
        url: 'https://gameboost.com/fortnite/accounts',
        parsingMethod: 'puppeteer', // Новый тип парсинга
        params: {
            page: 1
        },
        pagination: {
            ...COMMON_PAGINATION,
            ...(paginationConfig.gameboost || {})
        },
        headers: {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
            'Accept': 'text/html, application/xhtml+xml',
            'X-Requested-With': 'XMLHttpRequest',
            'X-Inertia': 'true',
            'X-Inertia-Version': '3df20cadddcb1d19c1c1acddc1335ef3',
            'X-Inertia-Partial-Component': 'main/accounts/shop/index/page',
            'X-Inertia-Partial-Data': 'model',
            'Referer': 'https://gameboost.com/fortnite/accounts'
        },
        dataExtractor: (responseData) => {
            // Эта функция теперь используется в puppeteer парсере

            return responseData.accounts;
        },
        rowMapper: (item) => {
            return {
                'ID': item.id.toString(),
                'Название': item.title,
                'Цена': item.price.value ? item.price.value.toString().replace('.', '').replace(',', '.') : '0',
                'Платформа': item.platform || 'Не указано',
                'Продавец': item.seller?.username || 'Не указано',
                'Ссылка на продавца': item.seller?.profile_url
                    ? (item.seller.profile_url.includes('http')
                        ? item.seller.profile_url
                        : `https://gameboost.com/user/${item.seller.profile_url}`)
                    : 'Не указано',
                'Ссылка на товар': item.product_url
                    ? (item.product_url.includes('http')
                        ? item.product_url
                        : `https://gameboost.com/fortnite/accounts/${item.product_url}`)
                    : 'Не указано',
                'Дата обновления': new Date().toLocaleString('ru-RU')
            };
        },
        jsonMapper: (item) => ({
            id: item.id,
            seller: {
                username: item.seller?.username || '',
                profile_url: item.seller?.slug
                    ? `https://gameboost.com/user/${item.seller.slug}`
                    : ''
            },
            title: item.title || '',
            price: item.price || 0,
            platform: item.data.platform || '',
            product_url: item.slug
                ? `https://gameboost.com/fortnite/accounts/${item.slug}`
                : ''
        })
    },

    eldorado: {
        name: 'Eldorado',
        url: 'https://www.eldorado.gg/api/flexibleOffers',
        parsingMethod: 'simple',
        params: {
            gameId: 16,
            category: 'Account',
            pageSize: 50,
            pageIndex: 1,
            useTitleQualityScore: true
        },
        pagination: {
            ...COMMON_PAGINATION,
            ...(paginationConfig.eldorado || {})
        },
        headers: {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
            'Accept': 'application/json, text/plain, */*',
            'Accept-Language': 'ru-RU,ru;q=0.9,en-US;q=0.8,en;q=0.7',
            'Cache-Control': 'no-cache',
            'Pragma': 'no-cache',
            'Referer': 'https://www.eldorado.gg/fortnite-accounts-for-sale/a/16-1-0',
            'X-Client-Build-Time': '2025-10-14_08:29:32',
            'X-Correlation-Id': '8c6675fc-39a0-4854-ac7e-3288b89657df',
            'X-Device-Id': '8f80efdf-78a0-49ef-a7ca-54320cc7c4ed',
            'X-GA-SessionId': 'Unknown',
            'X-GA-UserPseudoid': '782108362.1751555879',
            'X-Sc-Ad-Id': 'nttpEgUCnelMRbdcv49dlKTgJZHiHXrH',
            'X-Xsrf-Token': '86b2c3fd6b20a462539f44c9a4c4bd8deddceb247635bd09d265bbc5b25d8ae3',
            'Cookie': 'pseudoId=2cf3f0f5-0972-4b12-93c1-fe4ef40a9e17; __Host-XSRF-TOKEN=86b2c3fd6b20a462539f44c9a4c4bd8deddceb247635bd09d265bbc5b25d8ae3; eldoradogg_locale=en-US; eldoradogg_currencyPreference=USD; _scid=nttpEgUCnelMRbdcv49dlKTgJZHiHXrH; _scid_r=nttpEgUCnelMRbdcv49dlKTgJZHiHXrH; _hjSessionUser_5163483=eyJpZCI6ImE3NjQ5NjRlLWVhMTEtNTZjZS04ODIzLTBmZmMxYjMyNjI3NCIsImNyZWF0ZWQiOjE3NTE1NTU4NzQ5MTgsImV4aXN0aW5nIjpmYWxzZX0=; _sctr=1%7C1751490000000; _ga=GA1.1.782108362.1751555879; _ga_NMQG6CG3T7=GS2.1.s1751555878$o1$g0$t1751555878$j60$l0$h1086165027; intercom-id-mipk5r3a=84616646-f700-4f8c-9c0a-1fe0ec1362cf; intercom-device-id-mipk5r3a=ca0d39e0-3a85-4f90-bfd3-186eb80432ec; ord-minig=1; curr-onepager-v2=1; p-checkout-test=0; p-headerless=1; cr-currency-aa=1; cr-homepage-aa=1; cr-top-up-aa=0; ac-global-v7=1; ac-offer-a=1; ac-tq-score=1; bo-chats-2=0; bo-game-page-test=1; cr-roblox-lcp=0; bo-budget-2=0; p-exit-not=1'
        },
        dataExtractor: (responseData) => {
            if (responseData.results && Array.isArray(responseData.results)) {
                return responseData.results.map(result => ({
                    id: result.offer?.id,
                    title: result.offer?.offerTitle,
                    price: result.offer?.pricePerUnit,
                    platform: result.offer?.tradeEnvironmentValues?.[0]?.value,
                    seller: {
                        username: result.user?.username,
                        rating: result.userOrderInfo?.feedbackScore,
                        positive_count: result.userOrderInfo?.positiveCount
                    },
                    seo_alias: result.offer?.gameSeoAlias
                })).filter(item => item.id);
            }
            return [];
        },
        rowMapper: (item) => ({
            'ID': item.id || 'N/A',
            'Название': item.title || 'Без названия',
            'Цена': item.price ? `${item.price.amount} ${item.price.currency}` : 'N/A',
            'Платформа': item.platform || 'N/A',
            'Продавец': item.seller?.username || 'N/A',
            'Ссылка на продавца': item.seller?.username ?
                `https://www.eldorado.gg/user/${item.seller.username}` : 'N/A',
            'Ссылка на товар': item.seo_alias ?
                `https://www.eldorado.gg/${item.seo_alias}/${item.id}` : 'N/A',
            'Дата обновления': new Date().toLocaleString('ru-RU')
        }),
        jsonMapper: (item) => ({
            id: item.id,
            seller: {
                username: item.seller?.username,
                rating: item.seller?.rating,
                positive_count: item.seller?.positive_count,
                profile_url: item.seller?.username ?
                    `https://www.eldorado.gg/user/${item.seller.username}` : null
            },
            title: item.title,
            price: item.price ? {
                amount: item.price.amount,
                currency: item.price.currency,
                format: `${item.price.amount} ${item.price.currency}`
            } : null,
            platform: item.platform,
            product_url: item.seo_alias ?
                `https://www.eldorado.gg/${item.seo_alias}/${item.id}` : null
        })
    },

    playerauctions: {
        name: 'PlayerAuctions',
        url: 'https://www.playerauctions.com/fortnite-account/',
        parsingMethod: 'advanced',
        pagination: {
            ...COMMON_PAGINATION,
            ...(paginationConfig.playerauctions || {})
        },
        headers: {
            "accept": "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8,application/signed-exchange;v=b3;q=0.7",
            "accept-language": "ru-RU,ru;q=0.9,en-US;q=0.8,en;q=0.7",
            "cache-control": "no-cache",
            "pragma": "no-cache",
            "priority": "u=0, i",
            "sec-ch-ua": "\"Google Chrome\";v=\"141\", \"Not?A_Brand\";v=\"8\", \"Chromium\";v=\"141\"",
            "sec-ch-ua-mobile": "?0",
            "sec-ch-ua-platform": "\"Windows\"",
            "sec-fetch-dest": "document",
            "sec-fetch-mode": "navigate",
            "sec-fetch-site": "none",
            "sec-fetch-user": "?1",
            "upgrade-insecure-requests": "1",
            "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Safari/537.36"
        },
        dataExtractor: (html) => {
            const cheerio = require('cheerio');
            const $ = cheerio.load(html);
            const items = [];

            console.log('🔍 Парсим HTML PlayerAuctions...');

            $('.offer-item').each((index, element) => {
                const $el = $(element);

                const dataBind = $el.attr('data-bind') || '';
                const idFromDataBind = dataBind.split('/').filter(part => part && !part.includes('!'))[0];
                const idFromDiv = $el.find('.offerid.hide').text().trim();
                const id = idFromDataBind || idFromDiv || `pa-${index}`;

                const title = $el.find('.account-title').text().trim();
                const priceText = $el.find('.offer-price-tag.price').text().trim();
                const price = priceText.replace(/\s+/g, ' ').trim();

                let platform = 'N/A';
                const titleText = title.toLowerCase();
                if (titleText.includes('pc/ps4,5/xbox/switch') || titleText.includes('pc/ps') || titleText.includes('pc/xbox')) {
                    if (titleText.includes('pc/ps4,5/xbox/switch')) {
                        platform = 'PC/PlayStation/Xbox/Switch';
                    } else if (titleText.includes('pc/ps')) {
                        platform = 'PC/PlayStation';
                    } else if (titleText.includes('pc/xbox')) {
                        platform = 'PC/Xbox';
                    }
                } else if (titleText.includes('pc')) {
                    platform = 'PC';
                } else if (titleText.includes('ps4') || titleText.includes('ps5') || titleText.includes('playstation')) {
                    platform = 'PlayStation';
                } else if (titleText.includes('xbox')) {
                    platform = 'Xbox';
                } else if (titleText.includes('switch')) {
                    platform = 'Switch';
                }

                const seller = $el.find('.offer-seller-name span').text().trim() ||
                    $el.find('.member-name a').text().trim();

                const sellerLink = $el.find('.offer-seller-name a').attr('href') ||
                    $el.find('.member-name a').attr('href');
                const sellerUrl = sellerLink ?
                    (sellerLink.startsWith('http') ? sellerLink : 'https://www.playerauctions.com' + sellerLink) :
                    null;

                const productLink = $el.find('a.txt-hot').attr('href');
                const productUrl = productLink ?
                    (productLink.startsWith('http') ? productLink : 'https://www.playerauctions.com' + productLink) :
                    null;

                if (title && price) {
                    items.push({
                        id,
                        title,
                        price: price,
                        platform,
                        seller,
                        seller_profile: sellerUrl,
                        product_url: productUrl
                    });
                }
            });

            console.log(`📊 Всего найдено элементов: ${items.length}`);
            return items;
        },
        rowMapper: (item) => ({
            'ID': item.id || 'N/A',
            'Название': item.title || 'Без названия',
            'Цена': item.price || 'N/A',
            'Платформа': item.platform || 'N/A',
            'Продавец': item.seller || 'N/A',
            'Ссылка на продавца': item.seller_profile || 'N/A',
            'Ссылка на товар': item.product_url || 'N/A',
            'Дата обновления': new Date().toLocaleString('ru-RU')
        }),
        jsonMapper: (item) => ({
            id: item.id,
            seller: {
                username: item.seller,
                profile_url: item.seller_profile
            },
            title: item.title,
            price: item.price,
            platform: item.platform,
            product_url: item.product_url
        })
    },

    skycoach: {
        name: 'Skycoach',
        url: 'https://skycoach.gg/api/v2/search',
        parsingMethod: 'simple',
        method: 'POST',
        pagination: {
            ...COMMON_PAGINATION,
            ...(paginationConfig.skycoach || {})
        },
        pagination: {
            ...COMMON_PAGINATION,
            ...(paginationConfig.skycoach || {})
        },
        headers: {
            "accept": "*/*",
            "accept-language": "ru-RU,ru;q=0.9,en-US;q=0.8,en;q=0.7",
            "cache-control": "no-cache",
            "content-type": "application/json;charset=UTF-8",
            "pragma": "no-cache",
            "priority": "u=1, i",
            "sec-ch-ua": "\"Google Chrome\";v=\"141\", \"Not?A_Brand\";v=\"8\", \"Chromium\";v=\"141\"",
            "sec-ch-ua-arch": "\"x86\"",
            "sec-ch-ua-bitness": "\"64\"",
            "sec-ch-ua-full-version": "\"141.0.7390.77\"",
            "sec-ch-ua-full-version-list": "\"Google Chrome\";v=\"141.0.7390.77\", \"Not?A_Brand\";v=\"8.0.0.0\", \"Chromium\";v=\"141.0.7390.77\"",
            "sec-ch-ua-mobile": "?0",
            "sec-ch-ua-model": "\"\"",
            "sec-ch-ua-platform": "\"Windows\"",
            "sec-ch-ua-platform-version": "\"10.0.0\"",
            "sec-fetch-dest": "empty",
            "sec-fetch-mode": "cors",
            "sec-fetch-site": "same-origin",
            "x-requested-with": "XMLHttpRequest",
            "x-xsrf-token": "eyJpdiI6Im92KzBoRlp5WWFpNUJDdm5rMUFOcWc9PSIsInZhbHVlIjoiSGl3aDNnNFFsRy80c3VpQVNhTE50Q3FmdEtxWGtHNnBCTGw2UWhhMzBjc21UMUNNTUZJTHEyVlNPNGxFRmx0TXhPTEpra09LcXZnbFpaYU8xWTl2R1dPVkN2dkNxTnNzSW1mSnZnVFRlVFNKY0VvSVFWVks2ZkhQTWJ5VSt5Q3YiLCJtYWMiOiJkM2I4NTRjM124hMGM0ZWIwMjkxNDdjNGQ5ZDYxODAxNDkxMGE3NmM1ZTc4NmFkYTdhOTFhNjcwZDEyZTllNjU1IiwidGFnIjoiIn0=",
            "referer": "https://skycoach.gg/fortnite-boost/accounts",
            "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"
        },
        data: {
            "index": "product_currency_offers",
            "hit_per_page": 24,
            "page": 1,
            "filters": {
                "product_currency_setting_id": {
                    "values": [14]
                }
            },
            "q": "",
            "sort_column": "ranking_weight",
            "sort_direction": "desc",
            "ranking_type": "value_per_unit"
        },
        dataExtractor: (responseData) => {
            console.log('🔍 Обрабатываем данные Skycoach...');

            // Проверяем мета-данные
            if (responseData.meta) {
                console.log(`📈 Мета-данные: total=${responseData.meta.total}, total_pages=${responseData.meta.total_pages}, page=${responseData.meta.page}`);
            }

            // Данные находятся в responseData.data.main
            if (responseData.data && responseData.data.main && Array.isArray(responseData.data.main)) {
                console.log(`✅ Найдено элементов в main: ${responseData.data.main.length}`);

                const items = responseData.data.main.map((offer) => {
                    // Определяем платформу по данным
                    let platform = 'PC';
                    if (offer.data && offer.data['80']) {
                        const platforms = offer.data['80'];
                        if (Array.isArray(platforms)) {
                            // Коды платформ из данных:
                            // 2818 - Mobile, 2819 - Switch, 2820 - iOS, 2821 - PC, 2822 - PlayStation, 2823 - Xbox
                            const platformNames = {
                                2818: 'Mobile',
                                2819: 'Switch',
                                2820: 'iOS',
                                2821: 'PC',
                                2822: 'PlayStation',
                                2823: 'Xbox'
                            };

                            const activePlatforms = platforms.map(p => platformNames[p] || 'Unknown').filter(p => p !== 'Unknown');

                            if (activePlatforms.length > 1) {
                                platform = activePlatforms.join('/');
                            } else if (activePlatforms.length === 1) {
                                platform = activePlatforms[0];
                            }
                        }
                    }

                    // Извлекаем количество скинов и V-Bucks
                    const skinsCount = offer.data && offer.data['201'] ? offer.data['201'] : 0;
                    const vBucks = offer.data && offer.data['82'] ? offer.data['82'] : 0;

                    // Определяем тип аккаунта
                    const accountType = offer.data && offer.data['81'] ? offer.data['81'] : 'Standard Account';

                    return {
                        id: offer.id.toString(),
                        title: offer.outer_name || 'Skycoach Account',
                        price: `$${offer.price_per_step} USD`,
                        platform: platform,
                        seller: offer.user?.username || 'Skycoach',
                        seller_profile: offer.user?.username ?
                            `https://skycoach.gg/seller/${offer.user.username}` :
                            'https://skycoach.gg',
                        product_url: `https://skycoach.gg/fortnite-boost/accounts/${offer.id}`,
                        skins_count: skinsCount,
                        v_bucks: vBucks,
                        account_type: accountType,
                        description: offer.description,
                        screenshots: offer.screenshots || [],
                        seller_rating: offer.user?.marketplace_rating,
                        seller_reviews_count: offer.user?.marketplace_rating_count
                    };
                });

                console.log(`✅ Успешно извлечено элементов: ${items.length}`);
                return items;
            }

            console.log('❌ Не удалось найти данные в responseData.data.main');
            return [];
        },
        rowMapper: (item) => ({
            'ID': item.id,
            'Название': item.title,
            'Цена': item.price,
            'Платформа': item.platform,
            'Продавец': item.seller,
            'Ссылка на продавца': item.seller_profile,
            'Ссылка на товар': item.product_url,
            'Дата обновления': new Date().toLocaleString('ru-RU')
        }),
        jsonMapper: (item) => ({
            id: item.id,
            seller: {
                username: item.seller,
                profile_url: item.seller_profile,
                rating: item.user_rating
            },
            title: item.title,
            price: item.price,
            platform: item.platform,
            product_url: item.product_url,
            details: {
                skins_count: item.skins_count,
                v_bucks: item.v_bucks
            },
            screenshots: item.screenshots
        })
    },

    g2g: {
        name: 'G2G',
        url: 'https://sls.g2g.com/offer/search',
        parsingMethod: 'simple',
        pagination: {
            ...COMMON_PAGINATION,
            ...(paginationConfig.g2g || {})
        },
        params: {
            seo_term: 'fn-account',
            sort: 'recommended_v2',
            page_size: 48,
            currency: 'CHF',
            country: 'CH',
            include_localization: 0,
            v: 'v2',
            page: 1  // Добавляем параметр страницы
        },
        headers: {
            "accept": "application/json, text/plain, */*",
            "accept-language": "ru-RU,ru;q=0.9,en-US;q=0.8,en;q=0.7",
            "cache-control": "no-cache",
            "pragma": "no-cache",
            "priority": "u=1, i",
            "sec-ch-ua": "\"Google Chrome\";v=\"141\", \"Not?A_Brand\";v=\"8\", \"Chromium\";v=\"141\"",
            "sec-ch-ua-mobile": "?0",
            "sec-ch-ua-platform": "\"Windows\"",
            "sec-fetch-dest": "empty",
            "sec-fetch-mode": "cors",
            "sec-fetch-site": "same-site",
            "referer": "https://www.g2g.com/",
            "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"
        },
        dataExtractor: (responseData) => {
            if (responseData.payload?.results) {
                return responseData.payload.results.map(offer => ({
                    id: offer.offer_id,
                    title: offer.title,
                    price: offer.display_price,
                    platform: offer.title?.includes('PC/PSN/XBOX') ? 'PC/PlayStation/Xbox' :
                        offer.title?.includes('PC/PSN') ? 'PC/PlayStation' :
                            offer.title?.includes('PC/XBOX') ? 'PC/Xbox' : 'PC',
                    seller: offer.username,
                    seller_profile: `https://www.g2g.com/${offer.username}`,
                    product_url: `https://www.g2g.com/categories/fn-account/offer/${offer.offer_id}`
                }));
            }
            return [];
        },
        rowMapper: (item) => ({
            'ID': item.id,
            'Название': item.title,
            'Цена': item.price,
            'Платформа': item.platform,
            'Продавец': item.seller,
            'Ссылка на продавца': item.seller_profile,
            'Ссылка на товар': item.product_url,
            'Дата обновления': new Date().toLocaleString('ru-RU')
        }),
        jsonMapper: (item) => ({
            id: item.id,
            seller: {
                username: item.seller,
                profile_url: item.seller_profile
            },
            title: item.title,
            price: item.price,
            platform: item.platform,
            product_url: item.product_url
        })
    },

    u7buy: {
        name: 'U7Buy',
        url: 'https://www.u7buy.com/prod-api/product/urlMapping/game-service/getOtherBusinessSpuInfoShowVo',
        parsingMethod: 'simple',
        pagination: {
            ...COMMON_PAGINATION,
            ...(paginationConfig.u7buy || {})
        },
        params: {
            spuId: '1888155406422890586',
            isAutomatic: 1,
            sort: 100,
            pageNum: 1,
            pageSize: 20
        },
        headers: {
            "accept": "application/json, text/plain, */*",
            "accept-language": "ru-RU,ru;q=0.9,en-US;q=0.8,en;q=0.7",
            "baggage": "sentry-environment=production,sentry-public_key=cbcc8c1fbdfcf23599c0b5a5c3eba336,sentry-trace_id=874d4d9e8ec649668fd4dfb2d89ff641,sentry-org_id=4510073836797952,sentry-sampled=true,sentry-sample_rand=0.896119286400664,sentry-sample_rate=1",
            "cache-control": "no-cache",
            "clientid": "94f670c954182e9c30535fa9cad35983",
            "content-currency": "USD",
            "content-language": "en",
            "pragma": "no-cache",
            "priority": "u=1, i",
            "sec-ch-ua": "\"Google Chrome\";v=\"141\", \"Not?A_Brand\";v=\"8\", \"Chromium\";v=\"141\"",
            "sec-ch-ua-mobile": "?0",
            "sec-ch-ua-platform": "\"Windows\"",
            "sec-fetch-dest": "empty",
            "sec-fetch-mode": "cors",
            "sec-fetch-site": "same-origin",
            "sentry-trace": "874d4d9e8ec649668fd4dfb2d89ff641-8858b3cc8e7e6dac-1",
            "referer": "https://www.u7buy.com/fortnite/fortnite-accounts",
            "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"
        },
        dataExtractor: (responseData) => {
            if (responseData.data?.pageList?.rows) {
                return responseData.data.pageList.rows.map(item => ({
                    id: item.offerId,
                    title: item.offerName,
                    price: `$${item.priceUsdDouble}`,
                    platform: item.areaName === 'PS' ? 'PlayStation' :
                        item.areaName === 'XBOX' ? 'Xbox' : 'PC',
                    seller: item.remoteStoreDetail?.storeName || 'U7Buy',
                    seller_profile: item.remoteStoreDetail?.sellerId ?
                        `https://www.u7buy.com/seller/${item.remoteStoreDetail.sellerId}` :
                        'https://www.u7buy.com',
                    product_url: `https://www.u7buy.com/offer/other-detail?spuId=&offerId=${item.offerId}&businessId=${item.businessId}&isEntrance=0`
                }));
            }
            return [];
        },
        rowMapper: (item) => ({
            'ID': item.id,
            'Название': item.title,
            'Цена': item.price,
            'Платформа': item.platform,
            'Продавец': item.seller,
            'Ссылка на продавца': item.seller_profile,
            'Ссылка на товар': item.product_url,
            'Дата обновления': new Date().toLocaleString('ru-RU')
        }),
        jsonMapper: (item) => ({
            id: item.id,
            seller: {
                username: item.seller,
                profile_url: item.seller_profile
            },
            title: item.title,
            price: item.price,
            platform: item.platform,
            product_url: item.product_url
        })
    },

    igv: {
        name: 'IGV',
        url: 'https://www.igv.com/ru/fortnite/accounts',
        parsingMethod: 'advanced',
        method: 'POST',
        pagination: {
            ...COMMON_PAGINATION,
            ...(paginationConfig.igv || {})
        },
        headers: {
            "ab-test-group": "2",
            "accept": "application/json, text/plain, */*",
            "accept-language": "ru,en;q=0.9,en-GB;q=0.8,en-US;q=0.7",
            "content-type": "application/json",
            "priority": "u=1, i",
            "sec-ch-ua": "\"Microsoft Edge\";v=\"141\", \"Not?A_Brand\";v=\"8\", \"Chromium\";v=\"141\"",
            "sec-ch-ua-mobile": "?0",
            "sec-ch-ua-platform": "\"Windows\"",
            "sec-fetch-dest": "empty",
            "sec-fetch-mode": "cors",
            "sec-fetch-site": "same-origin",
            "referer": "https://www.igv.com/ru/fortnite/accounts",
            "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36 Edg/120.0.0.0",
            "deviceid": "3a5d582764f81179d5f8f768fe267df9", // или генерируй случайный
            "timezone": "Europe/Moscow",
            "lang": "en",
            "origin": "https://www.igv.com",
            "cookie": "sajssdk_2015_cross_new_user=1; timeZone=Europe%2FMoscow;" // минимальные куки
        },
        data: {
            "tenantId": "3332001",
            "isTenantOnSale": true,
            "pageIndex": 1,
            "pageSize": 16,
            "brandIds": ["2728"],
            "tenantCategoryId3": "76498313579",
            "isShowAttrTag": false,
            "isShowAttr": true,
            "isShowGuarantee": true,
            "productCategoryAttrs": [],
            "keywords": "",
            "sorts": [{
                "field": "bestMatchScore",
                "isAsc": false
            }],
            "isShowSellerInfo": false,
            "isShowSellerStar": false,
            "siteId": "1628721356376162310",
            "toCurrencyId": "1598942409803481063"
        },
        dataExtractor: (responseData) => {
            if (responseData.data?.list) {
                return responseData.data.list.map(item => ({
                    id: item.id,
                    title: item.title,
                    price: `$${item.price}`,
                    platform: item.title?.includes('[PC/XBOX]') ? 'PC/Xbox' :
                        item.title?.includes('[PC/PSN]') ? 'PC/PlayStation' :
                            item.title?.includes('PC') ? 'PC' : 'N/A',
                    seller: item.sellerStoreName || 'IGV Seller',
                    seller_profile: item.sellerId ?
                        `https://www.igv.com/seller/${item.sellerId}` :
                        'https://www.igv.com',
                    product_url: `https://www.igv.com/ru/fortnite/accounts/${item.id}`
                }));
            }
            return [];
        },
        rowMapper: (item) => ({
            'ID': item.id,
            'Название': item.title,
            'Цена': item.price,
            'Платформа': item.platform,
            'Продавец': item.seller,
            'Ссылка на продавца': item.seller_profile,
            'Ссылка на товар': item.product_url,
            'Дата обновления': new Date().toLocaleString('ru-RU')
        }),
        jsonMapper: (item) => ({
            id: item.id,
            seller: {
                username: item.seller,
                profile_url: item.seller_profile
            },
            title: item.title,
            price: item.price,
            platform: item.platform,
            product_url: item.product_url
        })
    }


};

// Основная функция запуска
async function main() {
    console.log('🚀 Запуск парсера игровых аккаунтов...\n');

    // Получаем аргументы командной строки ПЕРЕД их использованием
    const args = process.argv.slice(2);
    const siteKey = args[0] || 'all';
    const mode = args[1] || 'parse';

    // Проверяем прокси при запуске
    if (proxyManager.isProxyAvailable()) {
        const proxyConfig = proxyManager.getProxyConfig();
        console.log(`🔌 Используем прокси: ${proxyConfig.host}:${proxyConfig.port} (${proxyConfig.protocol})`);

        // Опционально: тестируем прокси если есть флаг --test-proxy
        if (args.includes('--test-proxy')) {
            console.log('🧪 Тестируем прокси...');
            await proxyManager.testProxy();
        }
    } else {
        console.log('🔌 Прокси не настроен, работаем напрямую');
    }

    try {
        if (mode === 'test') {
            // Режим тестирования
            if (siteKey === 'all') {
                console.log('🔍 Тестируем все сайты...');
                for (const key of Object.keys(SITE_CONFIGS)) {
                    await testSiteStructure(key, SITE_CONFIGS);
                    console.log('---');
                }
            } else {
                await testSiteStructure(siteKey, SITE_CONFIGS);
            }
        } else {
            // Режим парсинга
            if (siteKey === 'all') {
                console.log('🎯 Парсим все сайты...\n');
                const results = [];

                for (const key of Object.keys(SITE_CONFIGS)) {
                    if (SITE_CONFIGS[key].pagination.enabled) {
                        console.log(`\n📋 ==== ОБРАБОТКА ${key.toUpperCase()} ====`);
                        const result = await processSiteData(key, SITE_CONFIGS);
                        if (result) {
                            results.push(result);
                        }
                    }
                    console.log('---\n');
                }

                // Сводка по всем сайтам
                console.log('\n📊 ==== СВОДКА ПО ВСЕМ САЙТАМ ====');
                results.forEach(result => {
                    console.log(`✅ ${result.site}: ${result.itemsProcessed} записей`);
                });

            } else {
                // Парсим конкретный сайт
                await processSiteData(siteKey, SITE_CONFIGS);
            }
        }

        console.log('\n🎉 Программа завершена!');

    } catch (error) {
        console.error('💥 Критическая ошибка:', error);
        process.exit(1);
    }
}

// Обработка graceful shutdown
process.on('SIGINT', () => {
    console.log('\n🛑 Получен сигнал прерывания...');
    console.log('👋 Завершаем работу...');
    process.exit(0);
});

process.on('SIGTERM', () => {
    console.log('\n🛑 Получен сигнал завершения...');
    console.log('👋 Завершаем работу...');
    process.exit(0);
});

// Запуск приложения
if (require.main === module) {
    main();
}

// Экспортируем конфиг для использования в других модулях
module.exports = {
    SITE_CONFIGS,
    COMMON_PAGINATION,
    main
};