# AI Food Scanner PWA (2026 Edition)

A "Client-Side First" Food Scanner application that runs AI on-device (TensorFlow Lite) and uses Firebase for data storage and massive scalability.

## 🚀 Features
- **Zero-Latency Scanning**: Uses `mobilenet_v2` via WebAssembly (WASM) to identify food instantly on your phone.
- **Real-Time AR Overlay**: "Bubbles" float over detected items.
- **Cloud-Connected Intelligence**: Falls back to Firebase Cloud Functions for deep nutritional data (USDA/Open Food Facts).
- **Progressive Web App (PWA)**: Installable on iOS/Android without an App Store.

## 🛠 Prerequisites
1.  **Node.js** (v18+)
2.  **Firebase CLI**: `npm install -g firebase-tools`
3.  **A Firebase Project**: Create one at [console.firebase.google.com](https://console.firebase.google.com).

## 📦 Installation

1.  **Clone & Install Dependencies**
    ```bash
    npm install
    ```

2.  **Install Function Dependencies**
    ```bash
    cd functions
    npm install
    cd ..
    ```

3.  **Environment Setup**
    Create a `.env.local` file (optional, for local dev) or configure your Firebase keys in `utils/firebase.ts`.
    > **Note**: For this demo, placeholder keys are used. You MUST replace them in `utils/firebase.ts` with your project's config from *Project Settings > General > SDK Setup/Config*.

## 🧠 AI Model Setup
The app expects a TFLite model in `public/assets`.
- `model.tflite`: The quantized MobileNetV2 model.
- If missing, download one or use the provided script in `package.json` (if added) or manually download from TensorFlow Hub.

## ☁️ Backend (Cloud Functions)
This app uses a "Hybrid" approach. The camera runs locally, but nutrition lookups happen in the cloud to keep the app small.

1.  **Login to Firebase**
    ```bash
    firebase login
    ```

2.  **Initialize Project** (If not done)
    ```bash
    firebase use --add
    # Select your project
    ```

3.  **Deploy Functions**
    ```bash
    firebase deploy --only functions
    ```
    > **Important**: This requires the "Blaze" (Pay-as-you-go) plan on Firebase, but the "Spark" plan allows considerable free usage. If you are on the Free tier, standard external network calls might be blocked. *However, the app includes a Client-Side Fallback for common foods (Apple, Banana, etc.) so it works even without deploying functions!*

## 🚀 Deployment (Hosting)
The app is configured as a Static Site (exported to `out/`).

1.  **Build the App**
    ```bash
    npm run build
    ```

2.  **Deploy to Firebase Hosting**
    ```bash
    firebase deploy --only hosting
    ```

3.  **Visit your App**
    The CLI will output a URL (e.g., `https://your-project.web.app`). Open this on your mobile phone!

## 📱 How to Use
1.  Open the website on your phone.
2.  Tap "Share" -> "Add to Home Screen" (iOS) or "Install" (Android).
3.  Open the App.
4.  Point camera at food (e.g., an Apple or Pizza).
5.  Watch the AI identify it and fetch calories!

## 🐛 Troubleshooting
- **Camera Black Screen**: Check if your browser has Camera Permissions enabled.
- **Model Loading Failed**: Ensure `public/assets/model.tflite` exists. Check the browser console (F12) for 404 errors.
- **Nutrition says "0 kCal"**: The Cloud Function might be failing or the API key for USDA is missing. Check `functions/index.js` to add your USDA API Key.
