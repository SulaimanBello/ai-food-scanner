import * as tf from '@tensorflow/tfjs';

// TFLite types for dynamic import
type TFLiteModule = typeof import('@tensorflow/tfjs-tflite');
type TFLiteModel = Awaited<ReturnType<TFLiteModule['loadTFLiteModel']>>;

export class FoodClassifier {
  private model: TFLiteModel | null = null;
  private isLoaded = false;
  private tfliteModule: TFLiteModule | null = null;

  // Food-101 Class Labels (Truncated for example, full list needed for real app)
  private classes = [
    "apple_pie", "baby_back_ribs", "baklava", "beef_carpaccio", "beef_tartare",
    "beet_salad", "beignets", "bibimbap", "bread_pudding", "breakfast_burrito",
    "bruschetta", "caesar_salad", "cannoli", "caprese_salad", "carrot_cake",
    "ceviche", "cheesecake", "cheese_plate", "chicken_curry", "chicken_quesadilla",
    "chicken_wings", "chocolate_cake", "chocolate_mousse", "churros", "clam_chowder",
    "club_sandwich", "crab_cakes", "creme_brulee", "croque_madame", "cup_cakes",
    "deviled_eggs", "donuts", "dumplings", "edamame", "eggs_benedict",
    "escargots", "falafel", "filet_mignon", "fish_and_chips", "foie_gras",
    "french_fries", "french_onion_soup", "french_toast", "fried_calamari", "fried_rice",
    "frozen_yogurt", "garlic_bread", "gnocchi", "greek_salad", "grilled_cheese_sandwich",
    "grilled_salmon", "guacamole", "gyoza", "hamburger", "hot_and_sour_soup",
    "hot_dog", "huevos_rancheros", "hummus", "ice_cream", "lasagna",
    "lobster_bisque", "lobster_roll_sandwich", "macaroni_and_cheese", "macarons", "miso_soup",
    "mussels", "nachos", "omelette", "onion_rings", "oysters",
    "pad_thai", "paella", "pancakes", "panna_cotta", "peking_duck",
    "pho", "pizza", "pork_chop", "poutine", "prime_rib",
    "pulled_pork_sandwich", "ramen", "ravioli", "red_velvet_cake", "risotto",
    "samosa", "sashimi", "scallops", "seaweed_salad", "shrimp_and_grits",
    "spaghetti_bolognese", "spaghetti_carbonara", "spring_rolls", "steak", "strawberry_shortcake",
    "sushi", "tacos", "takoyaki", "tiramisu", "tuna_tartare",
    "waffles"
  ];

  async loadModel() {
    if (this.isLoaded) return;

    // Only load TFLite on client side
    if (typeof window === 'undefined') {
      console.warn('TFLite can only be loaded in browser environment');
      return;
    }

    try {
      // Dynamically import TFLite to avoid SSR issues
      if (!this.tfliteModule) {
        this.tfliteModule = await import('@tensorflow/tfjs-tflite');
        this.tfliteModule.setWasmPath('/tflite/');
      }

      // Load the existing model directly
      this.model = await this.tfliteModule.loadTFLiteModel('/assets/model.tflite');
      this.isLoaded = true;
      console.log('TFLite Model Loaded');
    } catch (error) {
      console.error('Failed to load TFLite model', error);
    }
  }

  async classify(imageElement: HTMLImageElement | HTMLVideoElement | HTMLCanvasElement) {
    if (!this.model || !this.isLoaded) {
      console.warn('Model not loaded yet');
      return null;
    }

    // Preprocessing: Resize to 224x224, Normalize to [0, 1]
    const tensor = tf.tidy(() => {
      let img = tf.browser.fromPixels(imageElement);
      // Resize to 224x224 (Standard for MobileNet)
      img = tf.image.resizeBilinear(img, [224, 224]);
      // Normalize from [0, 255] to [0, 1] usually, or [-1, 1] depending on model
      // MobileNetV2 usually expects [-1, 1] or [0, 1]. Let's try [0, 1] first.
      img = img.div(255.0);
      // Expand dims to [1, 224, 224, 3]
      return img.expandDims(0);
    });

    try {
      // Run inference - cast tensor to any to satisfy TFLite model types
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const outputTensor = this.model.predict(tensor as any) as unknown as tf.Tensor;
      const data = await outputTensor.data();

      // Find top 3
      const values = Array.from(data).map((prob, i) => ({ prob, label: this.classes[i] }));
      values.sort((a, b) => b.prob - a.prob);

      tf.dispose([tensor, outputTensor]);
      return values.slice(0, 3);
    } catch (err) {
      console.error('Prediction failed', err);
      tf.dispose(tensor);
      return null;
    }
  }
}

export const foodClassifier = new FoodClassifier();
