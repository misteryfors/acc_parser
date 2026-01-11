const admin = require('firebase-admin');
const fs = require('fs');
const path = require('path');

class FirebaseManager {
    constructor() {
        this.initialized = false;
        this.appConfigCache = null;
        this.cacheTimestamp = 0;
        this.CONFIG_CACHE_TTL = 5 * 60 * 1000; // 5 минут
    }

    initialize() {
        if (this.initialized) return;

        try {
            const firebaseConfigPath = path.join(__dirname, '..', 'firebase.json');
            if (!fs.existsSync(firebaseConfigPath)) {
                throw new Error(`Файл firebase.json не найден: ${firebaseConfigPath}`);
            }

            const firebaseConfig = require(firebaseConfigPath);
            const serviceAccount = firebaseConfig.serviceAccount;

            if (!serviceAccount?.project_id || !serviceAccount?.private_key) {
                throw new Error('Некорректный serviceAccount в firebase.json');
            }

            console.log(`🔑 Инициализация Firebase для проекта: ${serviceAccount.project_id}`);
            admin.initializeApp({
                credential: admin.credential.cert(serviceAccount),
                databaseURL: `https://${serviceAccount.project_id}.firebaseio.com`
            });

            this.initialized = true;
            console.log('🔥 Firebase Admin SDK инициализирован!');
        } catch (error) {
            console.error('❌ Ошибка инициализации Firebase:', error.message);
            throw error;
        }
    }

    async getAppConfig() {
        if (this.appConfigCache && (Date.now() - this.cacheTimestamp) < this.CONFIG_CACHE_TTL) {
            return this.appConfigCache;
        }

        try {
            this.initialize();
            const db = admin.firestore();
            const configRef = db.collection('app_config').doc('main');
            const doc = await configRef.get();

            if (!doc.exists) {
                throw new Error("Документ 'app_config/main' не найден в Firestore!");
            }

            this.appConfigCache = doc.data();
            this.cacheTimestamp = Date.now();
            console.log('⚙️ Конфигурация анализа загружена из Firestore.');
            return this.appConfigCache;
        } catch (error) {
            console.error('❌ Не удалось загрузить конфигурацию:', error.message);
            return { skinCountCohorts: [], rareSkinTiers: [] };
        }
    }

    async saveAllData(finalReport, preparedProducts, marketName) {
        this.initialize();
        const db = admin.firestore();
        const todayString = new Date().toISOString().split('T')[0];

        // Сохранение товаров
        const productsCollectionRef = db.collection('daily_products').doc(todayString).collection('products');
        const productBatches = this.createBatches(preparedProducts, 499);

        // Сохранение продавцов
        const sellerCollectionRef = db.collection('sellers');
        const uniqueSellers = this.extractUniqueSellers(preparedProducts);
        const sellerBatches = this.createBatches(uniqueSellers, 499);

        // Сохранение отчета
        const reportRef = db.collection('market_analytics').doc(todayString).collection('reports').doc(marketName);

        const batchPromises = [
            ...this.commitBatches(productsCollectionRef, productBatches, this.productMapper),
            ...this.commitBatches(sellerCollectionRef, sellerBatches, this.sellerMapper),
            reportRef.set({
                market: marketName,
                date: todayString,
                cohortBreakdown: finalReport,
                lastUpdated: admin.firestore.FieldValue.serverTimestamp()
            }, { merge: true })
        ];

        await Promise.all(batchPromises);

        return {
            success: true,
            market: marketName,
            productsSaved: preparedProducts.length,
            sellersSaved: uniqueSellers.length
        };
    }

    createBatches(items, batchSize) {
        const batches = [];
        for (let i = 0; i < items.length; i += batchSize) {
            batches.push(items.slice(i, i + batchSize));
        }
        return batches;
    }

    commitBatches(collectionRef, batches, mapper) {
        return batches.map(batch => {
            const batchOp = collectionRef.firestore.batch();
            batch.forEach(item => {
                const docRef = collectionRef.doc();
                batchOp.set(docRef, mapper(item));
            });
            return batchOp.commit();
        });
    }

    productMapper(product) {
        return { ...product, timestamp: admin.firestore.FieldValue.serverTimestamp() };
    }

    sellerMapper(seller) {
        return {
            name: seller.name,
            market: seller.market,
            lastSeen: admin.firestore.FieldValue.serverTimestamp()
        };
    }

    extractUniqueSellers(products) {
        const sellersMap = new Map();
        products.forEach(p => {
            if (p.seller && p.market) {
                const key = `${p.market}_${p.seller}`;
                if (!sellersMap.has(key)) {
                    sellersMap.set(key, { name: p.seller, market: p.market });
                }
            }
        });
        return Array.from(sellersMap.values());
    }
}

module.exports = new FirebaseManager();