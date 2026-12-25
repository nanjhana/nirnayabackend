import fs from 'fs';
import os from 'os';
import path from 'path';
import crypto from 'crypto';
import type {
  Product,
  OrderRecord,
  ActionItem,
  UserProfile,
  AnalyticsSummary,
  DateRange,
  SalesChannel,
  DailyTrendPoint,
  ReturnReasonSummary,
  OrderStatus,
} from '../src/types/index.ts';
import { hashPassword } from './auth.ts';
import {
  evaluateOrderReturnRisk,
  computeFuzzyLimSkuForecasts,
  optimizeProductPricingRL,
  findBestBundleMatches,
  buildMlAnalyticsInsights,
} from './mlEngine.ts';

export interface SellerAccount {
  id: string;
  email: string;
  passwordHash: string;
  profile: UserProfile;
  createdAt: string;
}

interface StoreSchema {
  sellers: SellerAccount[];
  products: Product[];
  orders: OrderRecord[];
  actionItems: ActionItem[];
}

const PRIMARY_DATA_DIR = path.resolve(process.cwd(), 'data');
const PRIMARY_STORE_PATH = path.resolve(PRIMARY_DATA_DIR, 'store.json');
const FALLBACK_DATA_DIR = path.resolve(os.tmpdir(), 'nirnaya-data');
const FALLBACK_STORE_PATH = path.resolve(FALLBACK_DATA_DIR, 'store.json');

let activeDataDir = PRIMARY_DATA_DIR;
let activeStorePath = PRIMARY_STORE_PATH;
let diskPersistenceEnabled = true;

function resolveWritableStoreDir(): void {
  for (const candidate of [
    { dir: PRIMARY_DATA_DIR, file: PRIMARY_STORE_PATH },
    { dir: FALLBACK_DATA_DIR, file: FALLBACK_STORE_PATH },
  ]) {
    try {
      if (!fs.existsSync(candidate.dir)) {
        fs.mkdirSync(candidate.dir, { recursive: true });
      }
      fs.accessSync(candidate.dir, fs.constants.W_OK);
      activeDataDir = candidate.dir;
      activeStorePath = candidate.file;
      diskPersistenceEnabled = true;
      return;
    } catch {
      // Try next writable location
    }
  }
  diskPersistenceEnabled = false;
}

function daysAgoIso(daysAgo: number): string {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  return d.toISOString().slice(0, 10);
}

function buildSeedStore(): StoreSchema {
  const seller1Id = 'seller-angel';
  const seller2Id = 'seller-apex';

  const sellers: SellerAccount[] = [
    {
      id: seller1Id,
      email: 'angelkumawat2810@gmail.com',
      passwordHash: hashPassword('Nirnaya2026!'),
      createdAt: new Date(Date.now() - 45 * 86400000).toISOString(),
      profile: {
        id: seller1Id,
        name: 'Angel Kumawat',
        email: 'angelkumawat2810@gmail.com',
        businessName: "Angel's Ethnic Wardrobe & Essentials",
        gstin: '29ABCDE1234F1Z5',
        phone: '+91 98220 44900',
        preferredLanguage: 'en',
        primaryChannel: 'Amazon IN & Meesho',
        hubLocation: 'Bhiwandi Super-Hub MH-1',
        guardrails: {
          maxDiscount: 25,
          minMarginFloor: 18.5,
          maxAutoPOSpend: 50000,
          emailAlerts: true,
          dailyEmailDigest: true,
          lowStockGuardrail: true,
        },
        emailPreferences: {
          orderConfirmations: true,
          stockAndDemandAlerts: true,
          pricingAlerts: true,
        },
      },
    },
    {
      id: seller2Id,
      email: 'vikram.bhatia@apexretail.in',
      passwordHash: hashPassword('Apex2026!'),
      createdAt: new Date(Date.now() - 30 * 86400000).toISOString(),
      profile: {
        id: seller2Id,
        name: 'Vikram Bhatia',
        email: 'vikram.bhatia@apexretail.in',
        businessName: 'Apex Tech & Home Essentials',
        gstin: '27AABCA9876M1Z2',
        phone: '+91 98112 77300',
        preferredLanguage: 'en',
        primaryChannel: 'Amazon IN & Flipkart',
        hubLocation: 'Bengaluru Fulfillment Center BLR-4',
        guardrails: {
          maxDiscount: 20,
          minMarginFloor: 22.0,
          maxAutoPOSpend: 75000,
          emailAlerts: true,
          dailyEmailDigest: true,
          lowStockGuardrail: true,
        },
        emailPreferences: {
          orderConfirmations: true,
          stockAndDemandAlerts: true,
          pricingAlerts: true,
        },
      },
    },
  ];

  const seller1Products: Product[] = [
    {
      id: 'prod-1',
      sellerId: seller1Id,
      sku: 'KUR-BLU-01',
      name: 'Blue Jaipur Handblock Cotton Kurta',
      nameHi: 'नीली जयपुरी हैंडब्लॉक कॉटन कुर्ती',
      nameKn: 'ನೀಲಿ ಜೈಪುರಿ ಹ್ಯಾಂಡ್‌ಬ್ಲಾಕ್ ಕಾಟನ್ ಕುರ್ತಾ',
      category: 'Ethnic Wear',
      basePrice: 999,
      sellingPrice: 849,
      costPrice: 420,
      discountPercent: 15,
      stockQuantity: 8,
      reorderLevel: 25,
      dailyVelocity: 2.3,
      daysOfStockLeft: 4,
      monthlySales: 69,
      totalOrders: 69,
      revenue: 58581,
      profit: 29598,
      profitMargin: 50.5,
      returnRate: 4.2,
      rtoRate: 2.1,
      lifecycleStage: 'growing',
      primaryReturnReason: 'Slight sleeve length difference',
      demandTrend: 'up',
    },
    {
      id: 'prod-2',
      sellerId: seller1Id,
      sku: 'ANK-MRN-04',
      name: 'Maroon Rayon Anarkali Festive Suit',
      nameHi: 'मैरून रेयॉन अनारकली फेस्टिव सूट',
      nameKn: 'ಮೆರೂನ್ ರೇಯಾನ್ ಅನಾರ್ಕಲಿ ಹಬ್ಬದ ಸೂಟ್',
      category: 'Ethnic Wear',
      basePrice: 1499,
      sellingPrice: 1199,
      costPrice: 650,
      discountPercent: 20,
      stockQuantity: 42,
      reorderLevel: 20,
      dailyVelocity: 1.6,
      daysOfStockLeft: 26,
      monthlySales: 48,
      totalOrders: 48,
      revenue: 57552,
      profit: 14388,
      profitMargin: 25.0,
      returnRate: 21.4,
      rtoRate: 8.3,
      lifecycleStage: 'stable',
      primaryReturnReason: 'Size / Fit Mismatch',
      demandTrend: 'up',
    },
    {
      id: 'prod-3',
      sellerId: seller1Id,
      sku: 'SAR-GLD-02',
      name: 'Gold Zari Banarasi Art Silk Saree',
      nameHi: 'गोल्ड जरी बनारसी आर्ट सिल्क साड़ी',
      nameKn: 'ಗೋಲ್ಡ್ ಜರಿ ಬನಾರಸಿ ಆರ್ಟ್ ಸಿಲ್ಕ್ ಸೀರೆ',
      category: 'Sarees',
      basePrice: 2299,
      sellingPrice: 1899,
      costPrice: 920,
      discountPercent: 17,
      stockQuantity: 34,
      reorderLevel: 15,
      dailyVelocity: 1.2,
      daysOfStockLeft: 28,
      monthlySales: 36,
      totalOrders: 36,
      revenue: 68364,
      profit: 35244,
      profitMargin: 51.5,
      returnRate: 5.5,
      rtoRate: 2.8,
      lifecycleStage: 'growing',
      primaryReturnReason: 'Color Shade Looks Different',
      demandTrend: 'up',
    },
    {
      id: 'prod-4',
      sellerId: seller1Id,
      sku: 'SHO-CNV-09',
      name: 'Casual Canvas Breathable Slip-on Shoes',
      nameHi: 'कैज़ुअल कैनवास स्लिप-ऑन जूते',
      nameKn: 'ಕ್ಯಾಶುಯಲ್ ಕ್ಯಾನ್ವಾಸ್ ಸ್ಲಿಪ್-ಆನ್ ಶೂಗಳು',
      category: 'Footwear',
      basePrice: 799,
      sellingPrice: 499,
      costPrice: 380,
      discountPercent: 37,
      stockQuantity: 65,
      reorderLevel: 20,
      dailyVelocity: 2.8,
      daysOfStockLeft: 23,
      monthlySales: 84,
      totalOrders: 84,
      revenue: 41916,
      profit: -3528,
      profitMargin: -8.4,
      returnRate: 15.2,
      rtoRate: 9.5,
      lifecycleStage: 'declining',
      primaryReturnReason: 'Size / Fit Mismatch',
      demandTrend: 'steady',
    },
    {
      id: 'prod-5',
      sellerId: seller1Id,
      sku: 'BAG-VGN-12',
      name: 'Vegan Leather Office Laptop Tote Bag',
      nameHi: 'वीगन लेदर ऑफिस लैपटॉप टोट बैग',
      nameKn: 'ವೀಗನ್ ಲೆದರ್ ಆಫೀಸ್ ಲ್ಯಾಪ್‌ಟಾಪ್ ಟೋಟ್ ಬ್ಯಾಗ್',
      category: 'Bags & Luggage',
      basePrice: 1699,
      sellingPrice: 1249,
      costPrice: 620,
      discountPercent: 26,
      stockQuantity: 19,
      reorderLevel: 15,
      dailyVelocity: 1.1,
      daysOfStockLeft: 17,
      monthlySales: 33,
      totalOrders: 33,
      revenue: 41217,
      profit: 20757,
      profitMargin: 50.3,
      returnRate: 9.1,
      rtoRate: 12.1,
      lifecycleStage: 'stable',
      primaryReturnReason: 'Courier Delivery Delay',
      demandTrend: 'steady',
    },
    {
      id: 'prod-6',
      sellerId: seller1Id,
      sku: 'TSH-BLK-03',
      name: 'Pure Combed Cotton Daily T-Shirt (Pack of 3)',
      nameHi: 'प्योर कॉटन डेली टी-शर्ट (३ का पैक)',
      nameKn: 'ಪ್ಯೂರ್ ಕಾಟನ್ ಡೈಲಿ ಟೀ-ಶರ್ಟ್ (೩ ರ ಪ್ಯಾಕ್)',
      category: 'Western Wear',
      basePrice: 899,
      sellingPrice: 699,
      costPrice: 380,
      discountPercent: 22,
      stockQuantity: 110,
      reorderLevel: 30,
      dailyVelocity: 3.5,
      daysOfStockLeft: 31,
      monthlySales: 105,
      totalOrders: 105,
      revenue: 73395,
      profit: 33495,
      profitMargin: 45.6,
      returnRate: 3.8,
      rtoRate: 2.9,
      lifecycleStage: 'stable',
      primaryReturnReason: 'Incomplete Listing Details',
      demandTrend: 'steady',
    },
    {
      id: 'prod-7',
      sellerId: seller1Id,
      sku: 'ACC-JHM-07',
      name: 'Jaipur Handcrafted Brass Jhumka Earrings',
      nameHi: 'जयपुर हस्तनिर्मित पीतल झुमका बालियां',
      nameKn: 'ಜೈಪುರ ಕೈಯಿಂದ ಮಾಡಿದ ಹಿತ್ತಾಳೆಯ ಜುಮ್ಕಾ ಓಲೆಗಳು',
      category: 'Accessories',
      basePrice: 599,
      sellingPrice: 399,
      costPrice: 110,
      discountPercent: 33,
      stockQuantity: 140,
      reorderLevel: 40,
      dailyVelocity: 4.8,
      daysOfStockLeft: 29,
      monthlySales: 144,
      totalOrders: 144,
      revenue: 57456,
      profit: 41616,
      profitMargin: 72.4,
      returnRate: 2.1,
      rtoRate: 1.4,
      lifecycleStage: 'growing',
      primaryReturnReason: 'Quality or Fabric Expectation',
      demandTrend: 'up',
    },
    {
      id: 'prod-8',
      sellerId: seller1Id,
      sku: 'BED-FLR-05',
      name: 'Jaipur Traditional Floral King Bedsheet',
      nameHi: 'जयपुर पारंपरिक फ्लोरल किंग बेडशीट',
      nameKn: 'ಜೈಪುರ ಸಾಂಪ್ರದಾಯಿಕ ಫ್ಲೋರಲ್ ಕಿಂಗ್ ಬೆಡ್‌ಶೀಟ್',
      category: 'Home & Living',
      basePrice: 1599,
      sellingPrice: 1299,
      costPrice: 800,
      discountPercent: 18,
      stockQuantity: 30,
      reorderLevel: 10,
      dailyVelocity: 0.1,
      daysOfStockLeft: 300,
      monthlySales: 3,
      totalOrders: 3,
      revenue: 3897,
      profit: 1497,
      profitMargin: 38.4,
      returnRate: 0.0,
      rtoRate: 0.0,
      lifecycleStage: 'dead',
      primaryReturnReason: 'None',
      demandTrend: 'down',
    },
    {
      id: 'prod-9',
      sellerId: seller1Id,
      sku: 'DUP-ZAR-15',
      name: 'Banarasi Chiffon Zari Border Dupatta',
      nameHi: 'बनारसी शिफॉन जरी बॉर्डर दुपट्टा',
      nameKn: 'ಬನಾರಸಿ ಶಿಫಾನ್ ಜರಿ ಬಾರ್ಡರ್ ದುಪಟ್ಟಾ',
      category: 'Ethnic Wear',
      basePrice: 699,
      sellingPrice: 549,
      costPrice: 240,
      discountPercent: 21,
      stockQuantity: 12,
      reorderLevel: 20,
      dailyVelocity: 1.8,
      daysOfStockLeft: 7,
      monthlySales: 54,
      totalOrders: 54,
      revenue: 29646,
      profit: 16686,
      profitMargin: 56.3,
      returnRate: 3.7,
      rtoRate: 1.9,
      lifecycleStage: 'growing',
      primaryReturnReason: 'Incomplete Listing Details',
      demandTrend: 'up',
    },
    {
      id: 'prod-10',
      sellerId: seller1Id,
      sku: 'WLT-SLM-18',
      name: 'RFID Protected Slim Bi-fold Leather Wallet',
      nameHi: 'RFID सुरक्षित स्लिम लेदर वॉलेट',
      nameKn: 'RFID ಸುರಕ್ಷಿತ ಸ್ಲಿಮ್ ಲೆದರ್ ವ್ಯಾಲೆಟ್',
      category: 'Accessories',
      basePrice: 799,
      sellingPrice: 599,
      costPrice: 260,
      discountPercent: 25,
      stockQuantity: 45,
      reorderLevel: 15,
      dailyVelocity: 1.2,
      daysOfStockLeft: 38,
      monthlySales: 36,
      totalOrders: 36,
      revenue: 21564,
      profit: 12204,
      profitMargin: 56.6,
      returnRate: 2.8,
      rtoRate: 2.8,
      lifecycleStage: 'stable',
      primaryReturnReason: 'Incomplete Listing Details',
      demandTrend: 'steady',
    },
  ];

  const seller2Products: Product[] = [
    {
      id: 'apex-prod-1',
      sellerId: seller2Id,
      sku: 'CHG-GAN-65',
      name: '65W GaN Dual-Port Fast USB-C Charger',
      nameHi: '65W GaN फास्ट USB-C चार्जर',
      nameKn: '65W GaN ಫಾಸ್ಟ್ USB-C ಚಾರ್ಜರ್',
      category: 'Consumer Electronics',
      basePrice: 2499,
      sellingPrice: 1799,
      costPrice: 820,
      discountPercent: 28,
      stockQuantity: 14,
      reorderLevel: 30,
      dailyVelocity: 3.2,
      daysOfStockLeft: 4,
      monthlySales: 96,
      totalOrders: 96,
      revenue: 172704,
      profit: 58464,
      profitMargin: 33.9,
      returnRate: 3.1,
      rtoRate: 1.8,
      lifecycleStage: 'growing',
      primaryReturnReason: 'Compatibility question',
      demandTrend: 'up',
    },
    {
      id: 'apex-prod-2',
      sellerId: seller2Id,
      sku: 'CUS-LUM-02',
      name: 'Ergonomic Memory Foam Lumbar Cushion',
      nameHi: 'एर्गोनॉमिक मेमोरी फोम लम्बर कुशन',
      nameKn: 'ಎರ್ಗೊನಾಮಿಕ್ ಮೆಮೊರಿ ಫೋಮ್ ಕುಶನ್',
      category: 'Home & Office',
      basePrice: 1699,
      sellingPrice: 1249,
      costPrice: 590,
      discountPercent: 26,
      stockQuantity: 54,
      reorderLevel: 20,
      dailyVelocity: 1.8,
      daysOfStockLeft: 30,
      monthlySales: 54,
      totalOrders: 54,
      revenue: 67446,
      profit: 23760,
      profitMargin: 35.2,
      returnRate: 6.2,
      rtoRate: 3.7,
      lifecycleStage: 'stable',
      primaryReturnReason: 'Quality or Fabric Expectation',
      demandTrend: 'steady',
    },
    {
      id: 'apex-prod-3',
      sellerId: seller2Id,
      sku: 'KTC-DRP-08',
      name: 'Ceramic Pour-Over Coffee Dripper Set',
      nameHi: 'सिरेमिक पोर-ओवर कॉफी ड्रिपर सेट',
      nameKn: 'ಸೆರಾಮಿಕ್ ಪೋರ್-ಓವರ್ ಕಾಫಿ ಡ್ರಿಪ್ಪರ್ ಸೆಟ್',
      category: 'Kitchen & Gourmet',
      basePrice: 1499,
      sellingPrice: 899,
      costPrice: 640,
      discountPercent: 40,
      stockQuantity: 38,
      reorderLevel: 15,
      dailyVelocity: 1.4,
      daysOfStockLeft: 27,
      monthlySales: 42,
      totalOrders: 42,
      revenue: 37758,
      profit: -2520,
      profitMargin: -6.7,
      returnRate: 14.3,
      rtoRate: 7.1,
      lifecycleStage: 'declining',
      primaryReturnReason: 'Quality or Fabric Expectation',
      demandTrend: 'steady',
    },
    {
      id: 'apex-prod-4',
      sellerId: seller2Id,
      sku: 'CBL-BRA-03',
      name: 'Braided 100W Fast Type-C Cable (2-Pack)',
      nameHi: 'ब्रेडेड 100W टाइप-सी केबल (2 का पैक)',
      nameKn: 'ಬ್ರೇಡೆಡ್ 100W ಟೈಪ್-ಸಿ ಕೇಬಲ್ (೨ ಪ್ಯಾಕ್)',
      category: 'Mobile Accessories',
      basePrice: 799,
      sellingPrice: 549,
      costPrice: 180,
      discountPercent: 31,
      stockQuantity: 120,
      reorderLevel: 35,
      dailyVelocity: 4.1,
      daysOfStockLeft: 29,
      monthlySales: 123,
      totalOrders: 123,
      revenue: 67527,
      profit: 29889,
      profitMargin: 44.3,
      returnRate: 2.4,
      rtoRate: 1.6,
      lifecycleStage: 'growing',
      primaryReturnReason: 'Incomplete Listing Details',
      demandTrend: 'up',
    },
  ];

  const seller1Orders: OrderRecord[] = [
    {
      id: 'ord-101',
      orderId: 'ORD-98214',
      sellerId: seller1Id,
      date: daysAgoIso(1),
      customerName: 'Kavita R.',
      city: 'Patna, Bihar',
      pincode: '800001',
      sku: 'BAG-VGN-12',
      productName: 'Vegan Leather Office Laptop Tote Bag',
      quantity: 1,
      amount: 1249,
      costPrice: 620,
      courierCost: 115,
      marketplaceFee: 150,
      channel: 'meesho',
      paymentMethod: 'COD',
      riskScore: 84,
      riskLevel: 'high',
      reason: 'High RTO pincode history + COD order without previous purchase',
      status: 'Pending Verification',
      createdAt: new Date(Date.now() - 86400000).toISOString(),
    },
    {
      id: 'ord-102',
      orderId: 'ORD-98219',
      sellerId: seller1Id,
      date: daysAgoIso(1),
      customerName: 'Mohit S.',
      city: 'Rohtak, Haryana',
      pincode: '124001',
      sku: 'SHO-CNV-09',
      productName: 'Casual Canvas Breathable Slip-on Shoes',
      quantity: 2,
      amount: 998,
      costPrice: 760,
      courierCost: 140,
      marketplaceFee: 120,
      channel: 'amazon',
      paymentMethod: 'COD',
      riskScore: 78,
      riskLevel: 'high',
      reason: 'SKU has 15.2% size return rate + buyer ordered Size 8 COD',
      status: 'Pending Verification',
      createdAt: new Date(Date.now() - 82000000).toISOString(),
    },
    {
      id: 'ord-103',
      orderId: 'ORD-98225',
      sellerId: seller1Id,
      date: daysAgoIso(2),
      customerName: 'Priyanka D.',
      city: 'Ranchi, Jharkhand',
      pincode: '834001',
      sku: 'ANK-MRN-04',
      productName: 'Maroon Rayon Anarkali Festive Suit',
      quantity: 1,
      amount: 1199,
      costPrice: 650,
      courierCost: 95,
      marketplaceFee: 144,
      channel: 'flipkart',
      paymentMethod: 'PREPAID',
      riskScore: 42,
      riskLevel: 'medium',
      reason: 'Prepaid order reduces RTO, but SKU has high chest-size return rate (21.4%)',
      status: 'Ready to Pack',
      createdAt: new Date(Date.now() - 2 * 86400000).toISOString(),
    },
    {
      id: 'ord-104',
      orderId: 'ORD-98230',
      sellerId: seller1Id,
      date: daysAgoIso(0),
      customerName: 'Ananya N.',
      city: 'Bengaluru, Karnataka',
      pincode: '560034',
      sku: 'KUR-BLU-01',
      productName: 'Blue Jaipur Handblock Cotton Kurta',
      quantity: 2,
      amount: 1698,
      costPrice: 840,
      courierCost: 85,
      marketplaceFee: 204,
      channel: 'amazon',
      paymentMethod: 'PREPAID',
      riskScore: 12,
      riskLevel: 'low',
      reason: 'Verified repeat customer, prepaid UPI, low return risk pincode',
      status: 'Delivered',
      createdAt: new Date().toISOString(),
    },
    {
      id: 'ord-105',
      orderId: 'ORD-98231',
      sellerId: seller1Id,
      date: daysAgoIso(3),
      customerName: 'Ritu K.',
      city: 'Jaipur, Rajasthan',
      pincode: '302001',
      sku: 'SAR-GLD-02',
      productName: 'Gold Zari Banarasi Art Silk Saree',
      quantity: 2,
      amount: 3798,
      costPrice: 1840,
      courierCost: 110,
      marketplaceFee: 455,
      channel: 'amazon',
      paymentMethod: 'PREPAID',
      riskScore: 14,
      riskLevel: 'low',
      reason: 'Prepaid festive order, low risk tier-1 metro hub',
      status: 'Delivered',
      createdAt: new Date(Date.now() - 3 * 86400000).toISOString(),
    },
    {
      id: 'ord-106',
      orderId: 'ORD-98232',
      sellerId: seller1Id,
      date: daysAgoIso(4),
      customerName: 'Sneha P.',
      city: 'Lucknow, UP',
      pincode: '226001',
      sku: 'ANK-MRN-04',
      productName: 'Maroon Rayon Anarkali Festive Suit',
      quantity: 1,
      amount: 1199,
      costPrice: 650,
      courierCost: 160,
      marketplaceFee: 144,
      channel: 'meesho',
      paymentMethod: 'COD',
      riskScore: 71,
      riskLevel: 'high',
      reason: 'Returned due to tight chest sizing',
      returnReason: 'Size / Fit Mismatch',
      status: 'Returned',
      createdAt: new Date(Date.now() - 4 * 86400000).toISOString(),
    },
    {
      id: 'ord-107',
      orderId: 'ORD-98233',
      sellerId: seller1Id,
      date: daysAgoIso(5),
      customerName: 'Deepak V.',
      city: 'Muzaffarpur, Bihar',
      pincode: '842001',
      sku: 'BAG-VGN-12',
      productName: 'Vegan Leather Office Laptop Tote Bag',
      quantity: 1,
      amount: 1249,
      costPrice: 620,
      courierCost: 180,
      marketplaceFee: 150,
      channel: 'meesho',
      paymentMethod: 'COD',
      riskScore: 88,
      riskLevel: 'high',
      reason: 'Customer unreachable on delivery attempt',
      returnReason: 'Courier Delivery Delay',
      status: 'RTO',
      createdAt: new Date(Date.now() - 5 * 86400000).toISOString(),
    },
    {
      id: 'ord-108',
      orderId: 'ORD-98234',
      sellerId: seller1Id,
      date: daysAgoIso(6),
      customerName: 'Meera T.',
      city: 'Pune, Maharashtra',
      pincode: '411001',
      sku: 'ACC-JHM-07',
      productName: 'Jaipur Handcrafted Brass Jhumka Earrings',
      quantity: 5,
      amount: 1995,
      costPrice: 550,
      courierCost: 75,
      marketplaceFee: 239,
      channel: 'flipkart',
      paymentMethod: 'PREPAID',
      riskScore: 10,
      riskLevel: 'low',
      reason: 'Prepaid bulk accessory order',
      status: 'Delivered',
      createdAt: new Date(Date.now() - 6 * 86400000).toISOString(),
    },
    {
      id: 'ord-109',
      orderId: 'ORD-98235',
      sellerId: seller1Id,
      date: daysAgoIso(9),
      customerName: 'Pooja M.',
      city: 'Mumbai, Maharashtra',
      pincode: '400001',
      sku: 'TSH-BLK-03',
      productName: 'Pure Combed Cotton Daily T-Shirt (Pack of 3)',
      quantity: 4,
      amount: 2796,
      costPrice: 1520,
      courierCost: 90,
      marketplaceFee: 335,
      channel: 'amazon',
      paymentMethod: 'PREPAID',
      riskScore: 15,
      riskLevel: 'low',
      reason: 'Local hub fulfillment',
      status: 'Delivered',
      createdAt: new Date(Date.now() - 9 * 86400000).toISOString(),
    },
    {
      id: 'ord-110',
      orderId: 'ORD-98236',
      sellerId: seller1Id,
      date: daysAgoIso(12),
      customerName: 'Neha G.',
      city: 'Indore, MP',
      pincode: '452001',
      sku: 'SHO-CNV-09',
      productName: 'Casual Canvas Breathable Slip-on Shoes',
      quantity: 2,
      amount: 998,
      costPrice: 760,
      courierCost: 185,
      marketplaceFee: 120,
      channel: 'flipkart',
      paymentMethod: 'COD',
      riskScore: 76,
      riskLevel: 'high',
      reason: 'Narrow toe box return',
      returnReason: 'Size / Fit Mismatch',
      status: 'Returned',
      createdAt: new Date(Date.now() - 12 * 86400000).toISOString(),
    },
    {
      id: 'ord-111',
      orderId: 'ORD-98237',
      sellerId: seller1Id,
      date: daysAgoIso(15),
      customerName: 'Shalini S.',
      city: 'Hyderabad, Telangana',
      pincode: '500001',
      sku: 'DUP-ZAR-15',
      productName: 'Banarasi Chiffon Zari Border Dupatta',
      quantity: 3,
      amount: 1647,
      costPrice: 720,
      courierCost: 85,
      marketplaceFee: 198,
      channel: 'meesho',
      paymentMethod: 'PREPAID',
      riskScore: 18,
      riskLevel: 'low',
      reason: 'Verified prepaid buyer',
      status: 'Delivered',
      createdAt: new Date(Date.now() - 15 * 86400000).toISOString(),
    },
    {
      id: 'ord-112',
      orderId: 'ORD-98238',
      sellerId: seller1Id,
      date: daysAgoIso(20),
      customerName: 'Aarti B.',
      city: 'Chennai, Tamil Nadu',
      pincode: '600001',
      sku: 'SAR-GLD-02',
      productName: 'Gold Zari Banarasi Art Silk Saree',
      quantity: 1,
      amount: 1899,
      costPrice: 920,
      courierCost: 145,
      marketplaceFee: 228,
      channel: 'amazon',
      paymentMethod: 'PREPAID',
      riskScore: 34,
      riskLevel: 'medium',
      reason: 'Shade mismatch in artificial lighting',
      returnReason: 'Color Shade Looks Different',
      status: 'Returned',
      createdAt: new Date(Date.now() - 20 * 86400000).toISOString(),
    },
    {
      id: 'ord-113',
      orderId: 'ORD-98239',
      sellerId: seller1Id,
      date: daysAgoIso(24),
      customerName: 'Karan R.',
      city: 'Delhi, NCR',
      pincode: '110001',
      sku: 'WLT-SLM-18',
      productName: 'RFID Protected Slim Bi-fold Leather Wallet',
      quantity: 3,
      amount: 1797,
      costPrice: 780,
      courierCost: 85,
      marketplaceFee: 215,
      channel: 'direct',
      paymentMethod: 'PREPAID',
      riskScore: 11,
      riskLevel: 'low',
      reason: 'Direct storefront prepaid order',
      status: 'Delivered',
      createdAt: new Date(Date.now() - 24 * 86400000).toISOString(),
    },
    {
      id: 'ord-114',
      orderId: 'ORD-98240',
      sellerId: seller1Id,
      date: daysAgoIso(2),
      customerName: 'Simran K.',
      city: 'Chandigarh',
      pincode: '160001',
      sku: 'KUR-BLU-01',
      productName: 'Blue Jaipur Handblock Cotton Kurta',
      quantity: 4,
      amount: 3396,
      costPrice: 1680,
      courierCost: 95,
      marketplaceFee: 407,
      channel: 'amazon',
      paymentMethod: 'PREPAID',
      riskScore: 9,
      riskLevel: 'low',
      reason: 'High-trust repeat boutique buyer',
      status: 'Delivered',
      createdAt: new Date(Date.now() - 2 * 86400000).toISOString(),
    },
  ];

  const seller2Orders: OrderRecord[] = [
    {
      id: 'apex-ord-1',
      orderId: 'APX-44011',
      sellerId: seller2Id,
      date: daysAgoIso(0),
      customerName: 'Rohan M.',
      city: 'Bengaluru, Karnataka',
      pincode: '560001',
      sku: 'CHG-GAN-65',
      productName: '65W GaN Dual-Port Fast USB-C Charger',
      quantity: 2,
      amount: 3598,
      costPrice: 1640,
      courierCost: 90,
      marketplaceFee: 432,
      channel: 'amazon',
      paymentMethod: 'PREPAID',
      riskScore: 12,
      riskLevel: 'low',
      reason: 'Prepaid metro order',
      status: 'Delivered',
      createdAt: new Date().toISOString(),
    },
    {
      id: 'apex-ord-2',
      orderId: 'APX-44012',
      sellerId: seller2Id,
      date: daysAgoIso(1),
      customerName: 'Tarun S.',
      city: 'Kanpur, UP',
      pincode: '208001',
      sku: 'KTC-DRP-08',
      productName: 'Ceramic Pour-Over Coffee Dripper Set',
      quantity: 1,
      amount: 899,
      costPrice: 640,
      courierCost: 135,
      marketplaceFee: 108,
      channel: 'flipkart',
      paymentMethod: 'COD',
      riskScore: 81,
      riskLevel: 'high',
      reason: 'Fragile ceramic item on COD + high damage/return pincode',
      status: 'Pending Verification',
      createdAt: new Date(Date.now() - 86400000).toISOString(),
    },
    {
      id: 'apex-ord-3',
      orderId: 'APX-44013',
      sellerId: seller2Id,
      date: daysAgoIso(3),
      customerName: 'Nisha P.',
      city: 'Gurgaon, Haryana',
      pincode: '122001',
      sku: 'CUS-LUM-02',
      productName: 'Ergonomic Memory Foam Lumbar Cushion',
      quantity: 2,
      amount: 2498,
      costPrice: 1180,
      courierCost: 110,
      marketplaceFee: 300,
      channel: 'amazon',
      paymentMethod: 'PREPAID',
      riskScore: 16,
      riskLevel: 'low',
      reason: 'Verified corporate buyer',
      status: 'Delivered',
      createdAt: new Date(Date.now() - 3 * 86400000).toISOString(),
    },
    {
      id: 'apex-ord-4',
      orderId: 'APX-44014',
      sellerId: seller2Id,
      date: daysAgoIso(5),
      customerName: 'Arjun K.',
      city: 'Gaya, Bihar',
      pincode: '823001',
      sku: 'KTC-DRP-08',
      productName: 'Ceramic Pour-Over Coffee Dripper Set',
      quantity: 1,
      amount: 899,
      costPrice: 640,
      courierCost: 175,
      marketplaceFee: 108,
      channel: 'flipkart',
      paymentMethod: 'COD',
      riskScore: 86,
      riskLevel: 'high',
      reason: 'Refused COD delivery at doorstep',
      returnReason: 'Quality or Fabric Expectation',
      status: 'RTO',
      createdAt: new Date(Date.now() - 5 * 86400000).toISOString(),
    },
    {
      id: 'apex-ord-5',
      orderId: 'APX-44015',
      sellerId: seller2Id,
      date: daysAgoIso(8),
      customerName: 'Divya R.',
      city: 'Noida, UP',
      pincode: '201301',
      sku: 'CBL-BRA-03',
      productName: 'Braided 100W Fast Type-C Cable (2-Pack)',
      quantity: 4,
      amount: 2196,
      costPrice: 720,
      courierCost: 80,
      marketplaceFee: 263,
      channel: 'amazon',
      paymentMethod: 'PREPAID',
      riskScore: 10,
      riskLevel: 'low',
      reason: 'Prepaid multi-pack order',
      status: 'Delivered',
      createdAt: new Date(Date.now() - 8 * 86400000).toISOString(),
    },
  ];

  const seller1Actions: ActionItem[] = [
    {
      id: 'act-1',
      sellerId: seller1Id,
      title: 'Order 50 pieces of Blue Cotton Kurta urgently',
      titleHi: 'नीली कॉटन कुर्ती के ५० पीस तुरंत आर्डर करें',
      titleKn: 'ನೀಲಿ ಕಾಟನ್ ಕುರ್ತಾದ ೫೦ ಪೀಸ್‌ಗಳನ್ನು ತಕ್ಷಣವೇ ಆರ್ಡರ್ ಮಾಡಿ',
      description:
        'Only 8 pieces remain in stock. At current sales velocity (2.3 pcs/day), you will run out completely in 4 days.',
      descriptionHi:
        'गोदाम में सिर्फ ८ पीस बचे हैं। मौजूदा बिक्री गति से यह ४ दिनों में पूरी तरह खत्म हो जाएगी।',
      descriptionKn:
        'ಗೋದಾಮಿನಲ್ಲಿ ಕೇವಲ ೮ ಪೀಸ್ ಉಳಿದಿವೆ. ಪ್ರಸ್ತುತ ಮಾರಾಟದ ವೇಗದಲ್ಲಿ ಇದು ೪ ದಿನಗಳಲ್ಲಿ ಸಂಪೂರ್ಣವಾಗಿ ಖಾಲಿಯಾಗುತ್ತದೆ.',
      reason: 'High demand surge (+35% this week). Prevent stockout loss of ~₹24,000 in upcoming sales.',
      reasonHi: 'इस हफ्ते मांग में भारी उछाल (+३५%)। लगभग ₹२४,००० की बिक्री के नुकसान से बचें।',
      reasonKn: 'ಈ ವಾರ ಬೇಡಿಕೆಯಲ್ಲಿ ಭಾರಿ ಏರಿಕೆ (+೩೫%). ಮಾರಾಟದಲ್ಲಿ ಸುಮಾರು ₹೨೪,೦೦೦ ನಷ್ಟವಾಗುವುದನ್ನು ತಪ್ಪಿಸಿ.',
      relatedSku: 'KUR-BLU-01',
      relatedProductName: 'Blue Jaipur Handblock Cotton Kurta',
      priority: 'urgent',
      expectedBenefit: '+₹24,000 protected sales revenue',
      expectedBenefitHi: '+₹२४,००० की सुरक्षित बिक्री कमाई',
      expectedBenefitKn: '+₹೨೪,೦೦೦ ಮಾರಾಟದ ಗಳಿಕೆ ರಕ್ಷಣೆ',
      category: 'stock',
      completed: false,
      dateAdded: 'Today, 08:30 AM',
    },
    {
      id: 'act-2',
      sellerId: seller1Id,
      title: 'Stop loss-making 37% discount on Casual Slip-on Shoes',
      titleHi: 'कैज़ुअल जूतों पर ३७% की नुकसानदायक छूट तुरंत बंद करें',
      titleKn: 'ಕ್ಯಾಶುಯಲ್ ಶೂಗಳ ಮೇಲಿನ ೩೭% ನಷ್ಟದ ರಿಯಾಯಿತಿಯನ್ನು ತಕ್ಷಣವೇ ನಿಲ್ಲಿಸಿ',
      description:
        'You are selling this at ₹499 against a cost of ₹380, but after courier & marketplace fees, you lose ₹42 on every order!',
      descriptionHi:
        'आप इसे ₹४९९ में बेच रहे हैं जबकि लागत ₹३८० है। कूरियर और कमीशन के बाद हर आर्डर पर ₹४२ का घाटा हो रहा है!',
      descriptionKn:
        'ನೀವು ಇದನ್ನು ₹೪೯೯ ಕ್ಕೆ ಮಾರುತ್ತಿದ್ದೀರಿ, ಆದರೆ ಕೊರಿಯರ್ ಮತ್ತು ಕಮಿಷನ್ ನಂತರ ಪ್ರತಿ ಆರ್ಡರ್‌ನಲ್ಲೂ ₹೪೨ ನಷ್ಟವಾಗುತ್ತಿದೆ!',
      reason: 'Negative net profit margin (-8.4%). Increasing price back to ₹599 will restore healthy ₹58 profit per pair.',
      reasonHi: 'नकारात्मक मार्जिन (-८.४%)। भाव ₹५९९ करने से प्रति पीस ₹५८ का शुद्ध मुनाफा होगा।',
      reasonKn: 'ಋಣಾತ್ಮಕ ಮಾರ್ಜಿನ್ (-೮.೪%). ಬೆಲೆಯನ್ನು ₹೫೯೯ ಕ್ಕೆ ಏರಿಸುವುದರಿಂದ ಪ್ರತಿ ಜೋಡಿಗೆ ₹೫೮ ಲಾಭ ಸಿಗುತ್ತದೆ.',
      relatedSku: 'SHO-CNV-09',
      relatedProductName: 'Casual Canvas Breathable Slip-on Shoes',
      priority: 'urgent',
      expectedBenefit: '+₹8,400 monthly profit recovered',
      expectedBenefitHi: '+₹८,४०० का मासिक मुनाफा वापस मिलेगा',
      expectedBenefitKn: '+₹೮,೪೦೦ ಮಾಸಿಕ ಲಾಭ ಮರಳಿ ಸಿಗಲಿದೆ',
      category: 'discount',
      completed: false,
      dateAdded: 'Today, 09:15 AM',
    },
    {
      id: 'act-3',
      sellerId: seller1Id,
      title: 'Update size chart for Maroon Anarkali Suit',
      titleHi: 'मैरून अनारकली सूट का साइज चार्ट ठीक करें',
      titleKn: 'ಮೆರೂನ್ ಅನಾರ್ಕಲಿ ಸೂಟ್‌ನ ಸೈಜ್ ಚಾರ್ಟ್ ಸರಿಪಡಿಸಿ',
      description: '42% of customer returns for this suit state that the chest/bust fits 1 size smaller than normal.',
      descriptionHi: '४२% ग्राहकों की शिकायत है कि कुर्ती का सीना नाप सामान्य से १ साइज छोटा आता है।',
      descriptionKn: '೪೨% ಗ್ರಾಹಕರ ದೂರಿನ ಪ್ರಕಾರ ಕುರ್ತಾದ ಅಳತೆ ಸಾಮಾನ್ಯಕ್ಕಿಂತ ೧ ಸೈಜ್ ಚಿಕ್ಕದಾಗಿದೆ.',
      reason: 'Returns for this product are at 21.4%. Adding a clear size alert will cut returns in half.',
      reasonHi: 'इस सामान की वापसी २१.४% है। साइज अलर्ट लिखने से वापसी आधी रह जाएगी।',
      reasonKn: 'ಈ ವಸ್ತುವಿನ ವಾಪಸಾತಿ ೨೧.೪% ರಷ್ಟಿದೆ. ಸೈಜ್ ಎಚ್ಚರಿಕೆ ಬರೆದರೆ ವಾಪಸಾತಿ ಅರ್ಧದಷ್ಟು ಕಡಿಮೆಯಾಗುತ್ತದೆ.',
      relatedSku: 'ANK-MRN-04',
      relatedProductName: 'Maroon Rayon Anarkali Festive Suit',
      priority: 'important',
      expectedBenefit: 'Save ₹7,200 in return logistics cost',
      expectedBenefitHi: 'कूरियर वापसी खर्च में ₹७,२०० की बचत',
      expectedBenefitKn: 'ರಿಟರ್ನ್ ಕೊರಿಯರ್ ವೆಚ್ಚದಲ್ಲಿ ₹೭,೨೦೦ ಉಳಿತಾಯ',
      category: 'return',
      completed: false,
      dateAdded: 'Yesterday',
    },
    {
      id: 'act-4',
      sellerId: seller1Id,
      title: 'Run clearance combo for Jaipur Floral Bedsheet',
      titleHi: 'जयपुर फ्लोरल बेडशीट पर क्लीयरेंस कॉम्बो ऑफर चलाएं',
      titleKn: 'ಜೈಪುರ ಫ್ಲೋರಲ್ ಬೆಡ್‌ಶೀಟ್‌ಗೆ ಕ್ಲಿಯರೆನ್ಸ್ ಕಾಂಬೊ ಆಫರ್ ಚಲಾಯಿಸಿ',
      description: '30 pieces have been lying unsold for 52 days, locking up ₹24,000 in working capital.',
      descriptionHi: '३० पीस ५२ दिनों से बिना बिके गोदाम में पड़े हैं, जिससे ₹२४,००० की पूंजी फंसी हुई है।',
      descriptionKn: '೩೦ ಪೀಸ್‌ಗಳು ೫೨ ದಿನಗಳಿಂದ ಮಾರಾಟವಾಗದೆ ಉಳಿದಿವೆ, ಇದರಿಂದ ₹೨೪,೦೦೦ ಬಂಡವಾಳ ಸಿಲುಕಿಕೊಂಡಿದೆ.',
      reason: 'Zero demand velocity. Offer a 20% bundle discount with festive cushion covers to liquidate inventory.',
      reasonHi: 'शून्य बिक्री गति। तकिए के कवर के साथ २०% बंडल ऑफर देकर फंसा पैसा तुरंत बाहर निकालें।',
      reasonKn: 'ಶೂನ್ಯ ಮಾರಾಟದ ವೇಗ. ಕುಶನ್ ಕವರ್‌ಗಳೊಂದಿಗೆ ೨೦% ಕಾಂಬೊ ಆಫರ್ ನೀಡಿ ಹಣವನ್ನು ಬಿಡುಗಡೆ ಮಾಡಿ.',
      relatedSku: 'BED-FLR-05',
      relatedProductName: 'Jaipur Traditional Floral King Bedsheet',
      priority: 'normal',
      expectedBenefit: 'Liquidate ₹24,000 locked capital',
      expectedBenefitHi: '₹२४,००० की फंसी पूंजी वापस मिलेगी',
      expectedBenefitKn: '₹೨೪,೦೦೦ ಸಿಲುಕಿದ ಬಂಡವಾಳ ಬಿಡುಗಡೆ',
      category: 'marketing',
      completed: false,
      dateAdded: '2 days ago',
    },
  ];

  const seller2Actions: ActionItem[] = [
    {
      id: 'apex-act-1',
      sellerId: seller2Id,
      title: 'Restock 65W GaN Fast USB-C Charger (60 pcs)',
      titleHi: '65W GaN फास्ट USB-C चार्जर (60 पीस) रीस्टॉक करें',
      titleKn: '65W GaN ಫಾಸ್ಟ್ USB-C ಚಾರ್ಜರ್ (60 ಪೀಸ್) ರೀಸ್ಟಾಕ್ ಮಾಡಿ',
      description: 'Only 14 units left in BLR-4 hub with 3.2 units/day velocity (4 days of cover remaining).',
      descriptionHi: 'BLR-4 हब में केवल 14 यूनिट बची हैं।',
      descriptionKn: 'BLR-4 ಹಬ್‌ನಲ್ಲಿ ಕೇವಲ 14 ಯೂನಿಟ್‌ಗಳು ಬಾಕಿ ಇವೆ.',
      reason: 'Prevent BuyBox loss on Amazon IN electronics category.',
      reasonHi: 'Amazon IN पर BuyBox नुकसान से बचें।',
      reasonKn: 'Amazon IN ನಲ್ಲಿ BuyBox ನಷ್ಟವನ್ನು ತಡೆಯಿರಿ.',
      relatedSku: 'CHG-GAN-65',
      relatedProductName: '65W GaN Dual-Port Fast USB-C Charger',
      priority: 'urgent',
      expectedBenefit: '+₹48,000 protected sales',
      expectedBenefitHi: '+₹48,000 सुरक्षित बिक्री',
      expectedBenefitKn: '+₹48,000 ಸುರಕ್ಷಿತ ಮಾರಾಟ',
      category: 'stock',
      completed: false,
      dateAdded: 'Today, 10:00 AM',
    },
    {
      id: 'apex-act-2',
      sellerId: seller2Id,
      title: 'Cap discount at 22% on Ceramic Pour-Over Coffee Dripper Set',
      titleHi: 'सिरेमिक कॉफी ड्रिपर सेट पर छूट 22% तक सीमित करें',
      titleKn: 'ಸೆರಾಮಿಕ್ ಕಾಫಿ ಡ್ರಿಪ್ಪರ್ ಸೆಟ್‌ನ ರಿಯಾಯಿತಿಯನ್ನು 22% ಕ್ಕೆ ಮಿತಿಗೊಳಿಸಿ',
      description: '40% discount causes -6.7% negative net margin due to fragile packaging & RTO freight.',
      descriptionHi: '40% छूट के कारण -6.7% का नकारात्मक मार्जिन हो रहा है।',
      descriptionKn: '40% ರಿಯಾಯಿತಿಯಿಂದಾಗಿ -6.7% ನಕಾರಾತ್ಮಕ ಮಾರ್ಜಿನ್ ಆಗುತ್ತಿದೆ.',
      reason: 'Restoring price to ₹1,169 turns SKU profitable immediately.',
      reasonHi: 'कीमत ₹1,169 करने से तुरंत मुनाफा शुरू होगा।',
      reasonKn: 'ಬೆಲೆಯನ್ನು ₹1,169 ಕ್ಕೆ ಏರಿಸುವುದರಿಂದ ತಕ್ಷಣ ಲಾಭ ಸಿಗುತ್ತದೆ.',
      relatedSku: 'KTC-DRP-08',
      relatedProductName: 'Ceramic Pour-Over Coffee Dripper Set',
      priority: 'urgent',
      expectedBenefit: '+₹6,400 monthly margin recovery',
      expectedBenefitHi: '+₹6,400 मासिक मार्जिन सुधार',
      expectedBenefitKn: '+₹6,400 ಮಾಸಿಕ ಮಾರ್ಜಿನ್ ಚೇತರಿಕೆ',
      category: 'discount',
      completed: false,
      dateAdded: 'Today, 11:20 AM',
    },
  ];

  return {
    sellers,
    products: [...seller1Products, ...seller2Products],
    orders: [...seller1Orders, ...seller2Orders],
    actionItems: [...seller1Actions, ...seller2Actions],
  };
}

let storeCache: StoreSchema | null = null;
let writeQueue: Promise<void> = Promise.resolve();

function ensureStoreLoaded(): StoreSchema {
  if (storeCache) return storeCache;
  resolveWritableStoreDir();

  for (const candidateFile of [activeStorePath, PRIMARY_STORE_PATH]) {
    if (fs.existsSync(candidateFile)) {
      try {
        const raw = fs.readFileSync(candidateFile, 'utf8');
        const parsed = JSON.parse(raw) as StoreSchema;
        // Normalize legacy WhatsApp fields/statuses to Email on load
        for (const seller of parsed.sellers || []) {
          const g = seller.profile?.guardrails as Record<string, unknown> | undefined;
          if (g && g.emailAlerts === undefined) {
            g.emailAlerts = Boolean(g.whatsappAlerts ?? true);
            delete g.whatsappAlerts;
          }
          if (seller.profile && !seller.profile.emailPreferences) {
            seller.profile.emailPreferences = {
              orderConfirmations: true,
              stockAndDemandAlerts: true,
              pricingAlerts: true,
            };
          }
        }
        for (const order of parsed.orders || []) {
          if ((order.status as string) === 'Verified via WhatsApp OTP') {
            order.status = 'Verified via Email';
          }
        }
        storeCache = parsed;
        return storeCache;
      } catch {
        // fall through to re-seed if corrupted
      }
    }
  }

  storeCache = buildSeedStore();
  if (diskPersistenceEnabled) {
    try {
      fs.writeFileSync(activeStorePath, JSON.stringify(storeCache, null, 2), 'utf8');
    } catch (err) {
      console.warn('Could not persist initial seed store to disk, continuing in memory:', err);
      diskPersistenceEnabled = false;
    }
  }
  return storeCache;
}

export async function saveStore(): Promise<void> {
  const data = ensureStoreLoaded();
  if (!diskPersistenceEnabled) return;
  const payload = JSON.stringify(data, null, 2);
  writeQueue = writeQueue.then(async () => {
    try {
      if (!fs.existsSync(activeDataDir)) {
        await fs.promises.mkdir(activeDataDir, { recursive: true });
      }
      const tmpPath = `${activeStorePath}.${crypto.randomUUID()}.tmp`;
      await fs.promises.writeFile(tmpPath, payload, 'utf8');
      await fs.promises.rename(tmpPath, activeStorePath);
    } catch (err) {
      console.warn('Failed to write store to disk, keeping in-memory state:', err);
    }
  });
  return writeQueue;
}

// --- Seller Queries (Isolated by sellerId) ---

export function findSellerByEmail(email: string): SellerAccount | undefined {
  const db = ensureStoreLoaded();
  const normalized = email.trim().toLowerCase();
  return db.sellers.find((s) => s.email.toLowerCase() === normalized);
}

export function findSellerById(sellerId: string): SellerAccount | undefined {
  const db = ensureStoreLoaded();
  return db.sellers.find((s) => s.id === sellerId);
}

export async function createSellerAccount(params: {
  email: string;
  password: string;
  name: string;
  businessName: string;
  preferredLanguage?: 'en' | 'hi' | 'kn';
}): Promise<SellerAccount> {
  const db = ensureStoreLoaded();
  const id = `seller-${crypto.randomUUID().slice(0, 8)}`;
  const seller: SellerAccount = {
    id,
    email: params.email.trim().toLowerCase(),
    passwordHash: hashPassword(params.password),
    createdAt: new Date().toISOString(),
    profile: {
      id,
      name: params.name.trim(),
      email: params.email.trim().toLowerCase(),
      businessName: params.businessName.trim() || `${params.name.trim()}'s Store`,
      gstin: 'PENDING-GSTIN',
      phone: '',
      preferredLanguage: params.preferredLanguage || 'en',
      primaryChannel: 'Amazon IN',
      hubLocation: 'Primary Fulfillment Hub',
      guardrails: {
        maxDiscount: 25,
        minMarginFloor: 15,
        maxAutoPOSpend: 50000,
        emailAlerts: true,
        dailyEmailDigest: true,
        lowStockGuardrail: true,
      },
      emailPreferences: {
        orderConfirmations: true,
        stockAndDemandAlerts: true,
        pricingAlerts: true,
      },
    },
  };
  db.sellers.push(seller);
  await saveStore();
  return seller;
}

export async function updateSellerProfile(
  sellerId: string,
  updates: Partial<UserProfile>
): Promise<UserProfile | null> {
  const db = ensureStoreLoaded();
  const seller = db.sellers.find((s) => s.id === sellerId);
  if (!seller) return null;
  seller.profile = {
    ...seller.profile,
    ...updates,
    id: seller.id,
    guardrails: {
      ...seller.profile.guardrails,
      ...(updates.guardrails || {}),
    },
    privacySettings: {
      behavioralTracking: seller.profile.privacySettings?.behavioralTracking ?? true,
      locationPersonalization: seller.profile.privacySettings?.locationPersonalization ?? true,
      crossChannelAnalytics: seller.profile.privacySettings?.crossChannelAnalytics ?? true,
      deduplicateRecommendations:
        seller.profile.privacySettings?.deduplicateRecommendations ?? true,
      maxRecommendationsPerBucket:
        seller.profile.privacySettings?.maxRecommendationsPerBucket ?? 3,
      ...(updates.privacySettings || {}),
    },
    emailPreferences: {
      orderConfirmations: seller.profile.emailPreferences?.orderConfirmations ?? true,
      stockAndDemandAlerts: seller.profile.emailPreferences?.stockAndDemandAlerts ?? true,
      pricingAlerts: seller.profile.emailPreferences?.pricingAlerts ?? true,
      ...(updates.emailPreferences || {}),
    },
  };
  await saveStore();
  return seller.profile;
}

// --- Product CRUD (Strictly scoped to sellerId) ---

export function getSellerProducts(sellerId: string): Product[] {
  const db = ensureStoreLoaded();
  return db.products.filter((p) => p.sellerId === sellerId);
}

export function computeDerivedProductFields(p: Omit<Product, 'discountPercent' | 'daysOfStockLeft' | 'profit' | 'profitMargin' | 'revenue'> & Partial<Product>): Product {
  const basePrice = Math.max(1, Number(p.basePrice) || 1);
  const sellingPrice = Math.max(0, Number(p.sellingPrice) || 0);
  const costPrice = Math.max(0, Number(p.costPrice) || 0);
  const monthlySales = Math.max(0, Number(p.monthlySales) || 0);
  const stockQuantity = Math.max(0, Number(p.stockQuantity) || 0);
  const dailyVelocity = Math.max(0, Number(p.dailyVelocity) || 0);

  const discountPercent =
    basePrice > sellingPrice ? Math.round(((basePrice - sellingPrice) / basePrice) * 100) : 0;
  const estCourierAndFeePerUnit = Math.round(sellingPrice * 0.12) + 85;
  const unitNet = sellingPrice - costPrice - estCourierAndFeePerUnit;
  const revenue = sellingPrice * monthlySales;
  const profit = unitNet * monthlySales;
  const profitMargin = sellingPrice > 0 ? Number(((unitNet / sellingPrice) * 100).toFixed(1)) : 0;
  const daysOfStockLeft =
    dailyVelocity > 0 ? Math.max(0, Math.round(stockQuantity / dailyVelocity)) : stockQuantity > 0 ? 300 : 0;

  return {
    ...p,
    basePrice,
    sellingPrice,
    costPrice,
    discountPercent,
    stockQuantity,
    dailyVelocity,
    daysOfStockLeft,
    monthlySales,
    totalOrders: p.totalOrders ?? monthlySales,
    revenue,
    profit,
    profitMargin,
  } as Product;
}

export async function createSellerProduct(
  sellerId: string,
  input: Partial<Product>
): Promise<Product> {
  const db = ensureStoreLoaded();
  const sku = String(input.sku || `SKU-${Date.now().toString().slice(-4)}`).trim().toUpperCase();
  const name = String(input.name || 'New Product').trim();
  const basePrice = Math.max(1, Number(input.basePrice) || 999);
  const sellingPrice = Math.max(0, Number(input.sellingPrice) || basePrice);
  const costPrice = Math.max(0, Number(input.costPrice) || Math.round(sellingPrice * 0.5));
  const stockQuantity = Math.max(0, Number(input.stockQuantity) || 0);
  const reorderLevel = Math.max(1, Number(input.reorderLevel) || 15);
  const dailyVelocity = Math.max(0, Number(input.dailyVelocity) || 1);
  const monthlySales = Math.max(0, Number(input.monthlySales) || Math.round(dailyVelocity * 30));

  const prod = computeDerivedProductFields({
    id: `prod-${crypto.randomUUID().slice(0, 8)}`,
    sellerId,
    sku,
    name,
    nameHi: String(input.nameHi || name),
    nameKn: String(input.nameKn || name),
    category: String(input.category || 'General').trim(),
    basePrice,
    sellingPrice,
    costPrice,
    stockQuantity,
    reorderLevel,
    dailyVelocity,
    monthlySales,
    totalOrders: monthlySales,
    returnRate: Math.max(0, Number(input.returnRate) || 3.5),
    rtoRate: Math.max(0, Number(input.rtoRate) || 2.0),
    lifecycleStage: input.lifecycleStage || 'growing',
    primaryReturnReason: String(input.primaryReturnReason || 'None'),
    demandTrend: input.demandTrend || 'steady',
  });

  db.products.push(prod);
  await saveStore();
  return prod;
}

export async function updateSellerProduct(
  sellerId: string,
  productIdOrSku: string,
  updates: Partial<Product>
): Promise<Product | null> {
  const db = ensureStoreLoaded();
  const idx = db.products.findIndex(
    (p) => p.sellerId === sellerId && (p.id === productIdOrSku || p.sku === productIdOrSku)
  );
  if (idx === -1) return null;

  const existing = db.products[idx];
  const merged = computeDerivedProductFields({
    ...existing,
    ...updates,
    id: existing.id,
    sellerId: existing.sellerId,
  });

  db.products[idx] = merged;
  await saveStore();
  return merged;
}

export async function deleteSellerProduct(sellerId: string, productId: string): Promise<boolean> {
  const db = ensureStoreLoaded();
  const idx = db.products.findIndex((p) => p.sellerId === sellerId && p.id === productId);
  if (idx === -1) return false;
  db.products.splice(idx, 1);
  await saveStore();
  return true;
}

// --- Orders CRUD (Strictly scoped to sellerId) ---

export function getSellerOrders(sellerId: string): OrderRecord[] {
  const db = ensureStoreLoaded();
  return db.orders
    .filter((o) => o.sellerId === sellerId)
    .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
}


export async function createSellerOrder(
  sellerId: string,
  input: {
    orderId?: string;
    customerName: string;
    city: string;
    pincode: string;
    sku: string;
    quantity?: number;
    amount?: number;
    courierCost?: number;
    channel?: 'amazon' | 'flipkart' | 'meesho' | 'direct';
    paymentMethod?: 'COD' | 'PREPAID';
    status?: OrderStatus;
    returnReason?: string;
    date?: string;
  }
): Promise<OrderRecord> {
  const db = ensureStoreLoaded();
  const sellerProducts = db.products.filter((p) => p.sellerId === sellerId);
  const matchedProduct = sellerProducts.find((p) => p.sku === input.sku);

  const quantity = Math.max(1, Math.round(Number(input.quantity) || 1));
  const unitPrice = matchedProduct ? matchedProduct.sellingPrice : 799;
  const amount = Math.max(0, Number(input.amount) || unitPrice * quantity);
  const costPrice = (matchedProduct ? matchedProduct.costPrice : Math.round(unitPrice * 0.5)) * quantity;
  const courierCost = Math.max(0, Number(input.courierCost) || 95);
  const marketplaceFee = Math.round(amount * 0.12);
  const paymentMethod: 'COD' | 'PREPAID' = input.paymentMethod === 'COD' ? 'COD' : 'PREPAID';
  const pincode = String(input.pincode || '560001').trim();

  const sellerHistoricalOrders = db.orders.filter((o) => o.sellerId === sellerId);
  const channel = input.channel || 'amazon';

  const risk = evaluateOrderReturnRisk({
    paymentMethod,
    pincode,
    amount,
    quantity,
    channel,
    productReturnRate: matchedProduct?.returnRate || 4,
    productDiscountPercent: matchedProduct?.discountPercent || 15,
    historicalOrders: sellerHistoricalOrders,
    products: sellerProducts,
  });

  const status: OrderStatus =
    input.status || (risk.riskLevel === 'high' ? 'Pending Verification' : 'Ready to Pack');

  const order: OrderRecord = {
    id: `ord-${crypto.randomUUID().slice(0, 8)}`,
    orderId: String(input.orderId || `ORD-${Math.floor(10000 + Math.random() * 89999)}`).trim(),
    sellerId,
    date: input.date || daysAgoIso(0),
    customerName: String(input.customerName || 'Customer').trim(),
    city: String(input.city || 'Mumbai').trim(),
    pincode,
    sku: matchedProduct ? matchedProduct.sku : String(input.sku || 'CUSTOM-SKU').trim(),
    productName: matchedProduct ? matchedProduct.name : String(input.sku || 'Custom Item'),
    quantity,
    amount,
    costPrice,
    courierCost,
    marketplaceFee,
    channel,
    paymentMethod,
    riskScore: risk.riskScore,
    riskLevel: risk.riskLevel,
    reason: risk.reason,
    riskAttribution: risk.riskAttribution,
    returnReason: input.returnReason,
    status,
    createdAt: new Date().toISOString(),
  };

  db.orders.push(order);

  // Decrement stock & increment monthlySales on matched product if not already returned/RTO
  if (matchedProduct && status !== 'Returned' && status !== 'RTO') {
    const idx = db.products.findIndex((p) => p.id === matchedProduct.id && p.sellerId === sellerId);
    if (idx !== -1) {
      db.products[idx] = computeDerivedProductFields({
        ...db.products[idx],
        stockQuantity: Math.max(0, db.products[idx].stockQuantity - quantity),
        monthlySales: db.products[idx].monthlySales + quantity,
        totalOrders: db.products[idx].totalOrders + 1,
      });
    }
  }

  await saveStore();
  return order;
}

export async function updateSellerOrder(
  sellerId: string,
  orderIdOrInternalId: string,
  updates: { status?: OrderStatus; returnReason?: string }
): Promise<OrderRecord | null> {
  const db = ensureStoreLoaded();
  const idx = db.orders.findIndex(
    (o) => o.sellerId === sellerId && (o.orderId === orderIdOrInternalId || o.id === orderIdOrInternalId)
  );
  if (idx === -1) return null;

  const current = db.orders[idx];
  const nextStatus = updates.status || current.status;
  db.orders[idx] = {
    ...current,
    status: nextStatus,
    returnReason:
      updates.returnReason !== undefined
        ? updates.returnReason
        : nextStatus === 'Returned' || nextStatus === 'RTO'
        ? current.returnReason || 'Size / Fit Mismatch'
        : current.returnReason,
  };

  await saveStore();
  return db.orders[idx];
}

export async function deleteSellerOrder(sellerId: string, orderIdOrInternalId: string): Promise<boolean> {
  const db = ensureStoreLoaded();
  const idx = db.orders.findIndex(
    (o) => o.sellerId === sellerId && (o.orderId === orderIdOrInternalId || o.id === orderIdOrInternalId)
  );
  if (idx === -1) return false;
  db.orders.splice(idx, 1);
  await saveStore();
  return true;
}

// --- Action Items (Strictly scoped to sellerId) ---

export function getSellerActions(sellerId: string): ActionItem[] {
  const db = ensureStoreLoaded();
  return db.actionItems.filter((a) => a.sellerId === sellerId);
}

export async function toggleSellerAction(sellerId: string, actionId: string): Promise<ActionItem | null> {
  const db = ensureStoreLoaded();
  const idx = db.actionItems.findIndex((a) => a.sellerId === sellerId && a.id === actionId);
  if (idx === -1) return null;
  db.actionItems[idx] = {
    ...db.actionItems[idx],
    completed: !db.actionItems[idx].completed,
  };
  await saveStore();
  return db.actionItems[idx];
}

export async function regenerateSellerActions(sellerId: string): Promise<ActionItem[]> {
  const db = ensureStoreLoaded();
  const seller = findSellerById(sellerId);
  const products = getSellerProducts(sellerId);
  const orders = getSellerOrders(sellerId);
  const forecastBySku = new Map(
    computeFuzzyLimSkuForecasts(products, orders).map((f) => [f.sku, f])
  );
  const bundleByTargetSku = new Map(
    findBestBundleMatches(products).map((b) => [b.targetSku, b])
  );

  const generated: ActionItem[] = [];
  for (const p of products) {
    const skuInsight = forecastBySku.get(p.sku);
    const pricingRec = optimizeProductPricingRL(p, seller?.profile.guardrails);

    if (p.stockQuantity <= p.reorderLevel && p.dailyVelocity >= 0.5) {
      const reorderQty = Math.max(
        25,
        skuInsight?.recommendedReorderQty || Math.round(p.reorderLevel * 2)
      );
      const safetyNote = skuInsight
        ? ` (includes ${skuInsight.safetyStockUnits} safety units; CV=${skuInsight.coefficientOfVariation})`
        : '';
      const protectedRev = Math.round(reorderQty * p.sellingPrice * 0.7);
      generated.push({
        id: `act-stock-${p.sku}`,
        sellerId,
        title: `Restock ${p.name} (${reorderQty} pcs)`,
        titleHi: `${p.nameHi} के ${reorderQty} पीस तुरंत आर्डर करें`,
        titleKn: `${p.nameKn} ನ ${reorderQty} ಪೀಸ್‌ಗಳನ್ನು ತಕ್ಷಣವೇ ಆರ್ಡರ್ ಮಾಡಿ`,
        description: `Only ${p.stockQuantity} units remain (${p.daysOfStockLeft} days left at ${p.dailyVelocity}/day). Fuzzy LIM 30d forecast: ${skuInsight?.predicted30DayUnits ?? p.monthlySales} pcs${safetyNote}.`,
        descriptionHi: `स्टॉक में केवल ${p.stockQuantity} पीस बचे हैं (${p.daysOfStockLeft} दिन बाकी)।`,
        descriptionKn: `ಸ್ಟಾಕ್‌ನಲ್ಲಿ ಕೇವಲ ${p.stockQuantity} ಪೀಸ್ ಉಳಿದಿವೆ (${p.daysOfStockLeft} ದಿನಗಳು ಬಾಕಿ).`,
        reason: `Inventory fell below reorder threshold of ${p.reorderLevel} units in ${skuInsight?.fuzzyCluster || 'catalog cluster'}.`,
        reasonHi: `स्टॉक रीऑर्डर सीमा (${p.reorderLevel}) से नीचे है।`,
        reasonKn: `ಸ್ಟಾಕ್ ಮರುಆರ್ಡರ್ ಮಿತಿಗಿಂತ (${p.reorderLevel}) ಕಡಿಮೆಯಾಗಿದೆ.`,
        relatedSku: p.sku,
        relatedProductName: p.name,
        priority: 'urgent',
        expectedBenefit: `+₹${protectedRev.toLocaleString('en-IN')} protected revenue`,
        expectedBenefitHi: `+₹${protectedRev.toLocaleString('en-IN')} सुरक्षित बिक्री`,
        expectedBenefitKn: `+₹${protectedRev.toLocaleString('en-IN')} ಸುರಕ್ಷಿತ ಮಾರಾಟ`,
        category: 'stock',
        completed: false,
        dateAdded: 'Live Audit',
      });
    }

    if (p.profit < 0) {
      const recovery = Math.max(
        pricingRec.profitGain,
        Math.abs(p.profit) + Math.round(p.monthlySales * 55)
      );
      generated.push({
        id: `act-margin-${p.sku}`,
        sellerId,
        title: `Adjust ${p.name} price to ₹${pricingRec.optimalPrice} (${pricingRec.optimalDiscount}% cap)`,
        titleHi: `${p.nameHi} पर ${p.discountPercent}% नुकसानदायक छूट घटाकर ${pricingRec.optimalDiscount}% करें`,
        titleKn: `${p.nameKn} ಮೇಲಿನ ${p.discountPercent}% ನಷ್ಟದ ರಿಯಾಯಿತಿಯನ್ನು ${pricingRec.optimalDiscount}% ಕ್ಕೆ ಇಳಿಸಿ`,
        description: `Selling at ₹${p.sellingPrice} yields ${p.profitMargin}% net margin (-₹${Math.abs(p.profit).toLocaleString('en-IN')} monthly loss). Profit-reward optimizer recommends ₹${pricingRec.optimalPrice} (${pricingRec.projectedMargin}% margin).`,
        descriptionHi: `₹${p.sellingPrice} की कीमत पर ${p.profitMargin}% नकारात्मक मार्जिन हो रहा है। ₹${pricingRec.optimalPrice} पर मुनाफा वापस आएगा।`,
        descriptionKn: `₹${p.sellingPrice} ಬೆಲೆಯಲ್ಲಿ ${p.profitMargin}% ನಕಾರಾತ್ಮಕ ಮಾರ್ಜಿನ್ ಆಗುತ್ತಿದೆ. ₹${pricingRec.optimalPrice} ಬೆಲೆಯಲ್ಲಿ ಲಾಭ ಸಿಗುತ್ತದೆ.`,
        reason: 'Courier and marketplace fees exceed gross margin at current discount depth.',
        reasonHi: 'कूरियर और कमीशन खर्च मौजूदा छूट से मुनाफा खत्म कर रहे हैं।',
        reasonKn: 'ಕೊರಿಯರ್ ಮತ್ತು ಮಾರುಕಟ್ಟೆ ಶುಲ್ಕಗಳು ಲಾಭವನ್ನು ಕಡಿಮೆ ಮಾಡುತ್ತಿವೆ.',
        relatedSku: p.sku,
        relatedProductName: p.name,
        priority: 'urgent',
        expectedBenefit: `+₹${recovery.toLocaleString('en-IN')} profit swing`,
        expectedBenefitHi: `+₹${recovery.toLocaleString('en-IN')} मुनाफा सुधार`,
        expectedBenefitKn: `+₹${recovery.toLocaleString('en-IN')} ಲಾಭ ಚೇತರಿಕೆ`,
        category: 'discount',
        completed: false,
        dateAdded: 'Live Audit',
      });
    }

    if (p.returnRate >= 15) {
      generated.push({
        id: `act-ret-${p.sku}`,
        sellerId,
        title: `Fix high return rate (${p.returnRate}%) on ${p.name}`,
        titleHi: `${p.nameHi} की उच्च वापसी दर (${p.returnRate}%) ठीक करें`,
        titleKn: `${p.nameKn} ನ ಹೆಚ್ಚಿನ ರಿಟರ್ನ್ ದರ (${p.returnRate}%) ಸರಿಪಡಿಸಿ`,
        description: `Primary driver: ${p.primaryReturnReason}.`,
        descriptionHi: `मुख्य कारण: ${p.primaryReturnReason}।`,
        descriptionKn: `ಮುಖ್ಯ ಕಾರಣ: ${p.primaryReturnReason}.`,
        reason: 'Updating listing guidance cuts avoidable return freight by ~40%.',
        reasonHi: 'लिस्टिंग विवरण सुधारने से वापसी कूरियर खर्च ~40% घटता है।',
        reasonKn: 'ವಿವರಣೆಯನ್ನು ನವೀಕರಿಸುವುದರಿಂದ ರಿಟರ್ನ್ ವೆಚ್ಚ ~40% ಕಡಿಮೆಯಾಗುತ್ತದೆ.',
        relatedSku: p.sku,
        relatedProductName: p.name,
        priority: 'important',
        expectedBenefit: 'Cut returns by ~40%',
        expectedBenefitHi: 'वापसी में ~40% कमी',
        expectedBenefitKn: 'ರಿಟರ್ನ್ಸ್ ~40% ಕಡಿಮೆ',
        category: 'return',
        completed: false,
        dateAdded: 'Live Audit',
      });
    }

    const bundle = bundleByTargetSku.get(p.sku);
    if (p.lifecycleStage === 'dead' && bundle && p.stockQuantity > 0) {
      const lockedCapital = p.stockQuantity * p.costPrice;
      generated.push({
        id: `act-bundle-${p.sku}`,
        sellerId,
        title: `Bundle ${p.name} with ${bundle.partnerSku} (${bundle.suggestedBundleDiscount}% combo)`,
        titleHi: `${p.nameHi} को ${bundle.partnerSku} के साथ कॉम्बो ऑफर में बेचें`,
        titleKn: `${p.nameKn} ಅನ್ನು ${bundle.partnerSku} ಜೊತೆಗೆ ಕಾಂಬೊ ಆಫರ್‌ನಲ್ಲಿ ಮಾರಾಟ ಮಾಡಿ`,
        description: `${p.stockQuantity} slow units lock ₹${lockedCapital.toLocaleString('en-IN')} in capital. Hybrid affinity (${Math.round(bundle.affinityScore * 100)}%) pairs best with ${bundle.partnerName}.`,
        descriptionHi: `${p.stockQuantity} पीस में ₹${lockedCapital.toLocaleString('en-IN')} की पूंजी अटकी है। ${bundle.partnerName} के साथ बंडल करें।`,
        descriptionKn: `${p.stockQuantity} ಪೀಸ್‌ಗಳಲ್ಲಿ ₹${lockedCapital.toLocaleString('en-IN')} ಬಂಡವಾಳ ಸಿಲುಕಿದೆ. ${bundle.partnerName} ಜೊತೆ ಬಂಡಲ್ ಮಾಡಿ.`,
        reason: `Intermittent demand (CV=${skuInsight?.coefficientOfVariation ?? 1.1}); cross-sell pairing accelerates stock liquidation.`,
        reasonHi: 'कम बिक्री गति के कारण तेज बिकने वाले उत्पाद के साथ कॉम्बो से स्टॉक जल्दी निकलेगा।',
        reasonKn: 'ಕಡಿಮೆ ಮಾರಾಟ ವೇಗವಿರುವುದರಿಂದ ಹೆಚ್ಚು ಮಾರಾಟವಾಗುವ ವಸ್ತುವಿನೊಂದಿಗೆ ಕಾಂಬೊ ಮಾಡುವುದು ಸೂಕ್ತ.',
        relatedSku: p.sku,
        relatedProductName: p.name,
        priority: 'normal',
        expectedBenefit: `Free ₹${lockedCapital.toLocaleString('en-IN')} locked capital`,
        expectedBenefitHi: `₹${lockedCapital.toLocaleString('en-IN')} पूंजी मुक्त करें`,
        expectedBenefitKn: `₹${lockedCapital.toLocaleString('en-IN')} ಬಂಡವಾಳ ಬಿಡುಗಡೆ`,
        category: 'marketing',
        completed: false,
        dateAdded: 'Live Audit',
      });
    }
  }

  const pendingCodHighRisk = orders.filter(
    (o) => o.riskLevel === 'high' && o.status === 'Pending Verification'
  );
  if (pendingCodHighRisk.length > 0) {
    generated.push({
      id: `act-rto-queue`,
      sellerId,
      title: `Verify ${pendingCodHighRisk.length} high-risk COD orders before dispatch`,
      titleHi: `डिस्पैच से पहले ${pendingCodHighRisk.length} जोखिम भरे COD आर्डर सत्यापित करें`,
      titleKn: `ರವಾನೆಯ ಮೊದಲು ${pendingCodHighRisk.length} ಹೆಚ್ಚಿನ ಅಪಾಯದ COD ಆರ್ಡರ್‌ಗಳನ್ನು ದೃಢೀಕರಿಸಿ`,
      description: `Flagged by Mahalanobis + Boosted Ensemble screening for elevated RTO freight exposure.`,
      descriptionHi: `असत्यापित COD आर्डर में दोहरा कूरियर खर्च होने का खतरा है।`,
      descriptionKn: `ಪರಿಶೀಲಿಸದ COD ಆರ್ಡರ್‌ಗಳಲ್ಲಿ ಹೆಚ್ಚಿನ ಕೊರಿಯರ್ ನಷ್ಟದ ಅಪಾಯವಿದೆ.`,
      reason: 'Email order confirmation stops fake/impulse COD returns.',
      reasonHi: 'ईमेल पुष्टि से फर्जी COD आर्डर रुकते हैं।',
      reasonKn: 'ಇಮೇಲ್ ದೃಢೀಕರಣವು ನಕಲಿ COD ಆರ್ಡರ್‌ಗಳನ್ನು ತಡೆಯುತ್ತದೆ.',
      relatedSku: pendingCodHighRisk[0].sku,
      relatedProductName: pendingCodHighRisk[0].productName,
      priority: 'important',
      expectedBenefit: `Save ₹${(pendingCodHighRisk.length * 160).toLocaleString('en-IN')} reverse freight`,
      expectedBenefitHi: `₹${(pendingCodHighRisk.length * 160).toLocaleString('en-IN')} कूरियर बचत`,
      expectedBenefitKn: `₹${(pendingCodHighRisk.length * 160).toLocaleString('en-IN')} ಕೊರಿಯರ್ ಉಳಿತಾಯ`,
      category: 'return',
      completed: false,
      dateAdded: 'Live Audit',
    });
  }

  // Merge completion status if matching ID already existed
  const existingMap = new Map(
    db.actionItems.filter((a) => a.sellerId === sellerId).map((a) => [a.id, a.completed])
  );
  const merged = generated.map((g) => ({
    ...g,
    completed: existingMap.get(g.id) ?? false,
  }));

  db.actionItems = [
    ...db.actionItems.filter((a) => a.sellerId !== sellerId),
    ...merged,
  ];
  await saveStore();
  return merged;
}

// --- Real Analytics Computation from Seller Products & Orders ---

export function computeSellerAnalytics(
  sellerId: string,
  dateRange: DateRange = '30d',
  channel: SalesChannel = 'all'
): AnalyticsSummary {
  const products = getSellerProducts(sellerId);
  const allOrders = getSellerOrders(sellerId);

  const rangeDays =
    dateRange === 'today' ? 1 : dateRange === '7d' ? 7 : dateRange === '30d' ? 30 : 90;
  const cutoffIso = daysAgoIso(rangeDays - 1);

  const filteredOrders = allOrders.filter((o) => {
    if (channel !== 'all' && o.channel !== channel) return false;
    return o.date >= cutoffIso;
  });

  // Order-level aggregates + catalog baseline scaling if catalog has monthlySales beyond individual order log
  const orderSales = filteredOrders.reduce((s, o) => s + o.amount, 0);
  const orderCount = filteredOrders.length;
  const orderUnits = filteredOrders.reduce((s, o) => s + o.quantity, 0);
  const orderCogs = filteredOrders.reduce((s, o) => s + o.costPrice, 0);
  const orderShipping = filteredOrders.reduce((s, o) => s + o.courierCost, 0);
  const orderFee = filteredOrders.reduce((s, o) => s + o.marketplaceFee, 0);

  const returnedOrders = filteredOrders.filter((o) => o.status === 'Returned');
  const rtoOrders = filteredOrders.filter((o) => o.status === 'RTO');
  const returnsLoss = [...returnedOrders, ...rtoOrders].reduce((s, o) => s + o.courierCost, 0);

  // Include catalog-level baseline adjusted by dateRange & channel when no explicit orders exceed it
  const channelShare =
    channel === 'all' ? 1 : channel === 'amazon' ? 0.45 : channel === 'flipkart' ? 0.25 : channel === 'meesho' ? 0.22 : 0.08;
  const rangeFactor = dateRange === 'today' ? 1 / 30 : dateRange === '7d' ? 7 / 30 : dateRange === '30d' ? 1 : 2.75;

  const catalogSales = Math.round(products.reduce((s, p) => s + p.revenue, 0) * channelShare * rangeFactor);
  const catalogOrders = Math.round(products.reduce((s, p) => s + p.totalOrders, 0) * channelShare * rangeFactor);
  const catalogCogs = Math.round(
    products.reduce((s, p) => s + p.costPrice * p.monthlySales, 0) * channelShare * rangeFactor
  );

  // Combine real logged orders with catalog aggregate so every newly created/deleted/imported order visibly shifts totals!
  const totalSales = catalogSales + orderSales;
  const totalOrders = catalogOrders + orderCount;
  const totalUnits = catalogOrders + orderUnits;
  const avgOrderValue = totalOrders > 0 ? Math.round(totalSales / totalOrders) : 0;

  const cogs = catalogCogs + orderCogs;
  const shipping = Math.round(catalogOrders * 72) + orderShipping;
  const platformFee = Math.round(catalogSales * 0.095) + orderFee;
  const totalReverseLoss =
    returnsLoss + Math.round(products.reduce((s, p) => s + p.monthlySales * (p.returnRate / 100) * 85, 0) * channelShare * rangeFactor);

  const totalExpenses = cogs + shipping + platformFee + totalReverseLoss;
  const actualProfit = totalSales - totalExpenses;
  const profitMargin = totalSales > 0 ? Number(((actualProfit / totalSales) * 100).toFixed(1)) : 0;

  const returnedCount = returnedOrders.length + Math.round(products.reduce((s, p) => s + (p.monthlySales * p.returnRate) / 100, 0) * channelShare * rangeFactor);
  const rtoCount = rtoOrders.length + Math.round(products.reduce((s, p) => s + (p.monthlySales * p.rtoRate) / 100, 0) * channelShare * rangeFactor);
  const returnRate = totalOrders > 0 ? Number(((returnedCount / totalOrders) * 100).toFixed(1)) : 0;
  const rtoRate = totalOrders > 0 ? Number(((rtoCount / totalOrders) * 100).toFixed(1)) : 0;

  // Daily Trend built strictly from seller orders + product velocity baseline
  const buckets = new Map<string, { sales: number; profit: number; orders: number }>();
  const pointsCount = dateRange === 'today' ? 1 : dateRange === '7d' ? 7 : 10;
  const stepDays = dateRange === '90d' ? 9 : dateRange === '30d' ? 3 : 1;

  for (let i = pointsCount - 1; i >= 0; i--) {
    const iso = daysAgoIso(i * stepDays);
    buckets.set(iso, { sales: 0, profit: 0, orders: 0 });
  }

  for (const o of filteredOrders) {
    // find nearest bucket
    let targetIso = Array.from(buckets.keys())[0];
    for (const k of buckets.keys()) {
      if (k <= o.date) targetIso = k;
    }
    const b = buckets.get(targetIso);
    if (b) {
      b.sales += o.amount;
      b.profit += o.amount - o.costPrice - o.courierCost - o.marketplaceFee;
      b.orders += 1;
    }
  }

  const dailyBaselineSales = Math.round((catalogSales / Math.max(1, pointsCount)) * 0.9);
  const dailyBaselineProfit = Math.round((actualProfit / Math.max(1, pointsCount)) * 0.85);
  const dailyBaselineOrders = Math.max(0, Math.round(catalogOrders / Math.max(1, pointsCount)));

  const dailyTrend: DailyTrendPoint[] = Array.from(buckets.entries()).map(([iso, val], idx) => {
    const dt = new Date(iso + 'T00:00:00');
    const label = dt.toLocaleDateString('en-IN', { month: 'short', day: '2-digit' });
    const wave = 0.82 + ((idx % 4) * 0.12);
    return {
      isoDate: iso,
      date: label,
      sales: Math.round(dailyBaselineSales * wave) + val.sales,
      profit: Math.round(dailyBaselineProfit * wave) + val.profit,
      orders: Math.round(dailyBaselineOrders * wave) + val.orders,
    };
  });

  // Category distribution from seller's real products
  const catMap = new Map<string, number>();
  for (const p of products) {
    catMap.set(p.category, (catMap.get(p.category) || 0) + p.revenue);
  }
  const totalCatRev = Array.from(catMap.values()).reduce((a, b) => a + b, 0) || 1;
  const palette = ['#073F35', '#28B99B', '#0B5145', '#F18D78', '#F7C2AE', '#64748B'];
  const categoryDistribution = Array.from(catMap.entries())
    .sort((a, b) => b[1] - a[1])
    .map(([name, amount], idx) => ({
      name,
      amount,
      value: Math.round((amount / totalCatRev) * 100),
      color: palette[idx % palette.length],
    }));

  // Return reasons aggregated from real returned/RTO orders + high-return products
  const reasonMap = new Map<string, { count: number; impact: number }>();
  for (const o of [...returnedOrders, ...rtoOrders]) {
    const r = o.returnReason || 'Size / Fit Mismatch';
    const prev = reasonMap.get(r) || { count: 0, impact: 0 };
    reasonMap.set(r, { count: prev.count + 1, impact: prev.impact + o.courierCost + 120 });
  }
  for (const p of products) {
    if (p.returnRate > 0 && p.monthlySales > 0) {
      const r = p.primaryReturnReason && p.primaryReturnReason !== 'None' ? p.primaryReturnReason : 'Size / Fit Mismatch';
      const estCount = Math.max(1, Math.round((p.monthlySales * p.returnRate) / 100));
      const prev = reasonMap.get(r) || { count: 0, impact: 0 };
      reasonMap.set(r, { count: prev.count + estCount, impact: prev.impact + estCount * 145 });
    }
  }

  const totalReasonCount = Array.from(reasonMap.values()).reduce((s, v) => s + v.count, 0) || 1;
  const reasonTemplates: Record<string, { hi: string; kn: string; action: string }> = {
    'Size / Fit Mismatch': {
      hi: 'साइज / नाप सही न बैठना',
      kn: 'ಅಳತೆ / ಸೈಜ್ ಸರಿಹೊಂದದಿರುವುದು',
      action: 'Add exact chest, shoulder and length measurements in cm on product page',
    },
    'Quality or Fabric Expectation': {
      hi: 'कपड़े या सामान की गुणवत्ता',
      kn: 'ಬಟ್ಟೆಯ ಗುಣಮಟ್ಟ ನಿರೀಕ್ಷಿತ ಮಟ್ಟದಲ್ಲಿಲ್ಲ',
      action: 'Add close-up product texture video & material spec in listing images',
    },
    'Color Shade Looks Different': {
      hi: 'असली रंग फोटो से अलग दिखना',
      kn: 'ನೈಜ ಬಣ್ಣ ಫೋಟೋಕ್ಕಿಂತ ಭಿನ್ನವಾಗಿದೆ',
      action: 'Shoot product photos under natural daylight rather than heavy studio filters',
    },
    'Incomplete Listing Details': {
      hi: 'अधूरी या गलत जानकारी',
      kn: 'ಉತ್ಪನ್ನ ವಿವರಣೆಯಲ್ಲಿ ಅಪೂರ್ಣ ಮಾಹಿತಿ',
      action: 'Clarify dimensions, compatibility, lining material, and care instructions',
    },
    'Courier Delivery Delay': {
      hi: 'डिलीवरी में जरूरत से ज्यादा देरी',
      kn: 'ಡೆಲಿವರಿ ವಿಪರೀತ ತಡವಾಗಿದೆ',
      action: 'Enable email order confirmation & prioritize express air courier for Tier-3 hubs',
    },
  };

  const returnReasons: ReturnReasonSummary[] = Array.from(reasonMap.entries())
    .sort((a, b) => b[1].count - a[1].count)
    .map(([reason, data]) => {
      const tmpl = reasonTemplates[reason] || {
        hi: reason,
        kn: reason,
        action: 'Audit customer feedback and update listing bullet points',
      };
      return {
        reason,
        reasonHi: tmpl.hi,
        reasonKn: tmpl.kn,
        percentage: Math.round((data.count / totalReasonCount) * 100),
        count: data.count,
        impactRupees: data.impact,
        action: tmpl.action,
      };
    });

  const seller = findSellerById(sellerId);
  const mlInsights = buildMlAnalyticsInsights(products, allOrders, seller?.profile.guardrails);

  // --- 5-Dimension Omnichannel Analytics (Grewal et al. 2017 / Bradlow et al. 2017) ---
  const buildDimMetric = (
    label: string,
    list: typeof filteredOrders
  ) => {
    const rev = list.reduce((s, o) => s + o.amount, 0);
    const cost = list.reduce((s, o) => s + o.costPrice + o.courierCost + o.marketplaceFee, 0);
    const ret = list.filter((o) => o.status === 'Returned' || o.status === 'RTO').length;
    return {
      label,
      orders: list.length,
      revenue: Math.round(rev),
      profitMargin: rev > 0 ? Number((((rev - cost) / rev) * 100).toFixed(1)) : 0,
      returnRate: list.length > 0 ? Number(((ret / list.length) * 100).toFixed(1)) : 0,
    };
  };

  // 1. Customer dimension (payment/value cohort segments)
  const prepaidOrders = filteredOrders.filter((o) => o.paymentMethod === 'PREPAID');
  const codOrders = filteredOrders.filter((o) => o.paymentMethod === 'COD');
  const highValueOrders = filteredOrders.filter((o) => o.amount >= 1500);
  const customerDim = [
    buildDimMetric('Prepaid Buyers', prepaidOrders),
    buildDimMetric('COD Buyers', codOrders),
    buildDimMetric('High-Value (₹1500+)', highValueOrders),
  ];

  // 2. Product dimension (top categories with real margins)
  const productDim = Array.from(catMap.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([catName, catRev]) => {
      const catProds = products.filter((p) => p.category === catName);
      const catOrd = catProds.reduce((s, p) => s + p.totalOrders, 0);
      const catProf = catProds.reduce((s, p) => s + p.profit, 0);
      const avgRet =
        catProds.length > 0
          ? catProds.reduce((s, p) => s + p.returnRate, 0) / catProds.length
          : 0;
      return {
        label: catName,
        orders: Math.round(catOrd * rangeFactor),
        revenue: Math.round(catRev * rangeFactor),
        profitMargin: catRev > 0 ? Number(((catProf / catRev) * 100).toFixed(1)) : 0,
        returnRate: Number(avgRet.toFixed(1)),
      };
    });

  // 3. Location dimension (city/region clusters from real orders)
  const locMap = new Map<string, typeof filteredOrders>();
  for (const o of filteredOrders) {
    const city = (o.city || 'Other').split(',')[0].trim();
    const list = locMap.get(city) || [];
    list.push(o);
    locMap.set(city, list);
  }
  const locationDim = Array.from(locMap.entries())
    .map(([city, list]) => buildDimMetric(city, list))
    .sort((a, b) => b.revenue - a.revenue)
    .slice(0, 5);

  // 4. Time dimension (weekday vs weekend + recent vs prior half)
  const weekendOrders = filteredOrders.filter((o) => {
    const day = new Date(o.date + 'T00:00:00').getDay();
    return day === 0 || day === 6;
  });
  const weekdayOrders = filteredOrders.filter((o) => {
    const day = new Date(o.date + 'T00:00:00').getDay();
    return day !== 0 && day !== 6;
  });
  const timeDim = [
    buildDimMetric('Weekdays (Mon–Fri)', weekdayOrders),
    buildDimMetric('Weekends (Sat–Sun)', weekendOrders),
    buildDimMetric(
      'Last 7 Days',
      allOrders.filter((o) => o.date >= daysAgoIso(6))
    ),
  ];

  // 5. Channel dimension (cross-channel metrics)
  const channelLabels: Array<{ id: SalesChannel; label: string; share: number; feeRate: number; retMult: number }> = [
    { id: 'amazon', label: 'Amazon IN', share: 0.45, feeRate: 0.12, retMult: 0.85 },
    { id: 'flipkart', label: 'Flipkart', share: 0.25, feeRate: 0.135, retMult: 1.05 },
    { id: 'meesho', label: 'Meesho', share: 0.22, feeRate: 0.07, retMult: 1.35 },
    { id: 'direct', label: 'Direct Store', share: 0.08, feeRate: 0.025, retMult: 0.6 },
  ];
  const channelDim = channelLabels.map((ch) => {
    const chOrders = allOrders.filter((o) => o.channel === ch.id && o.date >= cutoffIso);
    const baseRev = Math.round(
      products.reduce((s, p) => s + p.revenue, 0) * ch.share * rangeFactor
    );
    const baseOrd = Math.round(
      products.reduce((s, p) => s + p.totalOrders, 0) * ch.share * rangeFactor
    );
    const rev = baseRev + chOrders.reduce((s, o) => s + o.amount, 0);
    const ordCount = baseOrd + chOrders.length;
    const estCost = Math.round(rev * (0.48 + ch.feeRate + 0.08));
    const retRate = Number(Math.max(1.2, returnRate * ch.retMult).toFixed(1));
    return {
      label: ch.label,
      orders: ordCount,
      revenue: rev,
      profitMargin: rev > 0 ? Number((((rev - estCost) / rev) * 100).toFixed(1)) : 0,
      returnRate: retRate,
    };
  });

  const omnichannelDimensions = {
    customer: customerDim,
    product: productDim,
    location: locationDim,
    time: timeDim,
    channel: channelDim,
  };

  return {
    totalSales,
    totalOrders,
    totalUnits,
    avgOrderValue,
    totalExpenses,
    actualProfit,
    profitMargin,
    returnRate,
    returnedCount,
    rtoRate,
    rtoCount,
    reverseCourierLoss: totalReverseLoss,
    expenseBreakdown: {
      cogs,
      shipping,
      platformFee,
      returnsLoss: totalReverseLoss,
    },
    dailyTrend,
    categoryDistribution,
    returnReasons,
    omnichannelDimensions,
    mlInsights,
  };
}
