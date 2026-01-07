const { onCall, HttpsError } = require("firebase-functions/v2/https");
const axios = require("axios");

// Load environment variables for local development
try {
    require("dotenv").config();
} catch (e) {
    // dotenv not available in production, that's fine
}

// USDA API Key - set via environment variable or Firebase secrets
// For local development: create functions/.env with USDA_API_KEY=your-key
// For production: set via Firebase environment config
const USDA_API_KEY = process.env.USDA_API_KEY || "DEMO_KEY";

// Fallback "Local" Database for common items to ensure functionality without API Keys
const COMMON_FOODS = {
    "apple": { calories: 52, protein: 0.3, carbs: 14, fat: 0.2 },
    "banana": { calories: 89, protein: 1.1, carbs: 22.8, fat: 0.3 },
    "orange": { calories: 47, protein: 0.9, carbs: 12, fat: 0.1 },
    "pizza": { calories: 266, protein: 11, carbs: 33, fat: 10 },
    "hamburger": { calories: 295, protein: 17, carbs: 24, fat: 14 },
    "salad": { calories: 15, protein: 1, carbs: 3, fat: 0 },
    "chicken": { calories: 239, protein: 27, carbs: 0, fat: 14 },
    "rice": { calories: 130, protein: 2.7, carbs: 28, fat: 0.3 },
    "bread": { calories: 265, protein: 9, carbs: 49, fat: 3.2 },
    "egg": { calories: 155, protein: 13, carbs: 1.1, fat: 11 },
    "milk": { calories: 42, protein: 3.4, carbs: 5, fat: 1 },
    "cheese": { calories: 402, protein: 25, carbs: 1.3, fat: 33 },
    "pasta": { calories: 131, protein: 5, carbs: 25, fat: 1.1 },
    "steak": { calories: 271, protein: 26, carbs: 0, fat: 18 },
    "fish": { calories: 206, protein: 22, carbs: 0, fat: 12 },
    "broccoli": { calories: 34, protein: 2.8, carbs: 7, fat: 0.4 },
    "carrot": { calories: 41, protein: 0.9, carbs: 10, fat: 0.2 },
    "potato": { calories: 77, protein: 2, carbs: 17, fat: 0.1 },
    "tomato": { calories: 18, protein: 0.9, carbs: 3.9, fat: 0.2 },
};

// Fetch from Open Food Facts (Packaged Goods)
exports.getPackagedFood = onCall(async (request) => {
    const barcode = request.data.barcode;
    try {
        const response = await axios.get(`https://world.openfoodfacts.org/api/v0/product/${barcode}.json`);
        if (response.data.status === 1) {
            const product = response.data.product;
            return {
                name: product.product_name,
                calories: product.nutriments["energy-kcal_100g"] || 0,
                protein: product.nutriments.protein_100g || 0,
                carbs: product.nutriments.carbohydrates_100g || 0,
                fat: product.nutriments.fat_100g || 0,
            };
        }
        throw new HttpsError('not-found', 'Product not found');
    } catch (error) {
        console.error(error);
        throw new HttpsError('internal', 'Failed to fetch from OFF');
    }
});

// Fetch from USDA (Raw/Fresh Foods)
exports.getRawFood = onCall(async (request) => {
    const query = request.data.query.toLowerCase();

    // 1. Try Local Fallback first (Speed + No Key)
    if (COMMON_FOODS[query]) {
        return COMMON_FOODS[query];
    }

    // 2. Try USDA API if Key is provided
    try {
        const response = await axios.get(`https://api.nal.usda.gov/fdc/v1/foods/search?query=${query}&api_key=${USDA_API_KEY}&pageSize=1`);
        if (response.data.foods && response.data.foods.length > 0) {
            const food = response.data.foods[0];
            // Naive parsing of USDA nutrients (ids roughly standard)
            const nutrients = food.foodNutrients;
            const getNutrient = (id) => {
                const n = nutrients.find(n => n.nutrientId === id);
                return n ? n.value : 0;
            };

            return {
                name: food.description,
                calories: getNutrient(1008), // Energy
                protein: getNutrient(1003),  // Protein
                fat: getNutrient(1004),      // Fat
                carbs: getNutrient(1005),    // Carbs
            };
        }
        return { calories: 0, protein: 0, carbs: 0, fat: 0 };
    } catch (error) {
        // Fallback for demo
        console.error("USDA API Failed", error);
        return { calories: 100, protein: 5, carbs: 10, fat: 5 }; // Generic fallback
    }
});
