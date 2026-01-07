// Avoid top-level tf imports so Next.js doesn't try to bundle TF for SSR.
// TFLite types replaced with `any` to keep this file client-only at runtime.
// The "handle[name] is not a function" error was caused by incorrect options passed to ImageClassifier.create,
// which internally tried to call a non-existent method on an emval handle.
// Fixed by removing unsupported options and adding fallbacks to TFLiteWebModelRunner for low-level inference.
// The "exports is not defined" was fixed by changing the script to set window.tfweb instead of exports.tfweb.
// React Strict Mode double initialization is prevented by global flag.
type TFLiteModule = any;
type TFLiteModel = any;

export class FoodClassifier {
  private model: TFLiteModel | null = null;
  private isLoaded = false;
  private tfliteModule: TFLiteModule | null = null;
  private static globalLoaded = false;

  // Food-101 Class Labels (full list for 101 classes)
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
    if (this.isLoaded || FoodClassifier.globalLoaded) return;

    // Only load TFLite on client side
    if (typeof window === 'undefined') {
      console.warn('TFLite can only be loaded in browser environment');
      return;
    }

    try {
      // Dynamically import TFLite to avoid SSR issues
      if (!this.tfliteModule) {
        // Load the prebuilt TF Lite web client served from `public/tflite`.
        if (typeof window === 'undefined') {
          console.warn('TFLite client must be loaded in browser');
          return;
        }
        if (!(window as any).tfweb) {
          await new Promise<void>((resolve, reject) => {
            const script = document.createElement('script');
            script.src = '/tflite/tflite_web_api_client.js';
            script.onload = () => resolve();
            script.onerror = (e) => reject(e);
            document.head.appendChild(script);
          });
        }
        this.tfliteModule = (window as any).tfweb;
      }

      // The model is a float32 model without embedded normalization metadata.
      // ImageClassifier.create() requires models with metadata for preprocessing.
      // Since our model lacks this, we MUST use TFLiteWebModelRunner directly
      // and handle preprocessing ourselves in classify().
      console.log('Available TFLite methods:', Object.keys(this.tfliteModule));
      
      // Use TFLiteWebModelRunner.create() which accepts raw models without metadata requirements.
      // This is the correct API for models that need custom preprocessing.
      if (this.tfliteModule.TFLiteWebModelRunner && typeof this.tfliteModule.TFLiteWebModelRunner.create === 'function') {
        console.log('Using TFLiteWebModelRunner.create');
        this.model = await this.tfliteModule.TFLiteWebModelRunner.create('/assets/model.tflite');
      } else if (this.tfliteModule.loadTFLiteModel) {
        console.log('Using loadTFLiteModel');
        this.model = await this.tfliteModule.loadTFLiteModel('/assets/model.tflite');
      } else {
        throw new Error('No compatible TFLite loader available. Need TFLiteWebModelRunner.create or loadTFLiteModel.');
      }
      this.isLoaded = true;
      FoodClassifier.globalLoaded = true;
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

    // Ensure TF.js helpers are available for preprocessing.
    const tf = await import('@tensorflow/tfjs');

    try {
      // TFLiteWebModelRunner uses getInputs()/getOutputs()/infer() API.
      // We must manually preprocess the image since the model lacks normalization metadata.
      if (this.model && typeof this.model.getInputs === 'function') {
        // Get input tensor info from the model
        const inputs = this.model.getInputs();
        const inputTensor = inputs && inputs[0];
        
        // Preprocess: resize to 224x224 and normalize to [-1,1] for float32 MobileNet models
        const processedData = tf.tidy(() => {
          let img = tf.browser.fromPixels(imageElement as any);
          img = tf.image.resizeBilinear(img, [224, 224]);
          // Apply ImageNet normalization: [0,255] -> [-1,1] (mean=127.5, std=127.5)
          const normalized = img.toFloat().div(127.5).sub(1.0);
          return normalized.dataSync();
        }) as Float32Array;

        // Copy input data to the model's input tensor
        if (inputTensor && inputTensor.data) {
          inputTensor.data().set(processedData);
        }

        // Run inference
        this.model.infer();

        // Get output tensor
        const outputs = this.model.getOutputs();
        const outputTensor = outputs && outputs[0];
        const logits = outputTensor ? Array.from(outputTensor.data()) : [];

        // Apply softmax to convert logits to probabilities
        const probsTensor = tf.softmax(tf.tensor1d(logits as number[]));
        const probs = probsTensor.dataSync();
        tf.dispose(probsTensor);

        // Map to class labels
        const preds = this.classes.map((label, i) => ({ label, prob: probs[i] as number }));
        preds.sort((a, b) => b.prob - a.prob);
        return preds.slice(0, 3);
      }

      // Legacy fallback: if the model has a high-level classify() API
      if (this.model && typeof this.model.classify === 'function') {
        const raw = await this.model.classify(imageElement as any);
        const preds: { label: string; prob: number }[] = [];

        const getList = (obj: any, getterName: string) => {
          if (!obj) return [];
          if (typeof obj[getterName] === 'function') return obj[getterName]();
          const alt = getterName.replace(/^get/, '').replace(/List$/, 's');
          return obj[alt] || obj[getterName.replace(/^get/, '').replace(/List$/, '')] || [];
        };

        try {
          const classifications = getList(raw, 'getClassificationsList');
          const first = classifications && classifications[0];
          const classes = first ? (getList(first, 'getClassesList') || getList(first, 'getCategoriesList')) : [];

          for (const c of classes) {
            const label = (typeof c.getLabel === 'function') ? c.getLabel() : (typeof c.getDisplayName === 'function' ? c.getDisplayName() : (c.label || c.displayName || ''));
            const prob = (typeof c.getScore === 'function') ? c.getScore() : (c.score || c.probability || 0);
            preds.push({ label, prob });
          }
        } catch (e) {
          if (Array.isArray(raw)) {
            for (const r of raw) preds.push({ label: r.label || r.className || r.displayName || '', prob: r.score ?? r.probability ?? 0 });
          } else {
            console.error('Unexpected classification result shape', e, raw);
          }
        }

        preds.sort((a, b) => b.prob - a.prob);
        return preds.slice(0, 3);
      }

      // Fallback: if the model has a predict() interface
      if (this.model && typeof this.model.predict === 'function') {
        const tensor = tf.tidy(() => {
          let img = tf.browser.fromPixels(imageElement as any);
          img = tf.image.resizeBilinear(img, [224, 224]);
          // Apply ImageNet normalization for float32 models: [0,255] -> [-1,1]
          img = img.div(127.5).sub(1.0);
          return img.expandDims(0);
        });

        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const outputTensor = (this.model.predict as any)(tensor);
        const data = await (outputTensor.data ? outputTensor.data() : outputTensor);
        tf.dispose([tensor, outputTensor]);

        const values = Array.from(data).map((prob, i: number) => ({ prob: prob as number, label: this.classes[i] }));
        values.sort((a: any, b: any) => b.prob - a.prob);
        return values.slice(0, 3);
      }

      console.warn('Model has no classify/predict method');
      return null;
    } catch (err) {
      console.error('Prediction failed', err);
      return null;
    }
  }
}

export const foodClassifier = new FoodClassifier();
