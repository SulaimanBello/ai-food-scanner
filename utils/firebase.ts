import { initializeApp, getApps, getApp, FirebaseApp } from "firebase/app";
import { getFunctions, Functions } from "firebase/functions";
import { getFirestore, Firestore } from "firebase/firestore";
import { getAuth, Auth } from "firebase/auth";

// Required environment variables for Firebase configuration
const requiredEnvVars = [
    'NEXT_PUBLIC_FIREBASE_API_KEY',
    'NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN',
    'NEXT_PUBLIC_FIREBASE_PROJECT_ID',
    'NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET',
    'NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID',
    'NEXT_PUBLIC_FIREBASE_APP_ID',
] as const;

// Check if we're using placeholder/demo values
const isUsingPlaceholders = (): boolean => {
    const apiKey = process.env.NEXT_PUBLIC_FIREBASE_API_KEY;
    const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;

    return !apiKey ||
        apiKey === 'AIzaSyDummyKey' ||
        apiKey.includes('DummyKey') ||
        !projectId;
};

// Validate that all required environment variables are set
const validateEnvVars = (): void => {
    if (typeof window !== 'undefined' && isUsingPlaceholders()) {
        console.warn(
            '[Firebase] Warning: Using placeholder Firebase configuration.\n' +
            'For production, set the following environment variables in .env.local:\n' +
            requiredEnvVars.map(v => `  - ${v}`).join('\n') +
            '\n\nGet these values from Firebase Console > Project Settings > Your Apps'
        );
    }
};

// Firebase configuration from environment variables
const firebaseConfig = {
    apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY || "AIzaSyDummyKey",
    authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN || "ai-food-scanner.firebaseapp.com",
    projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || "ai-food-scanner-app",
    storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET || "ai-food-scanner.appspot.com",
    messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID || "123456789",
    appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID || "1:123456789:web:abcdef",
    measurementId: process.env.NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID,
};

// Validate environment variables
validateEnvVars();

// Initialize Firebase (Singleton pattern)
let app: FirebaseApp;
let functions: Functions;
let db: Firestore;
let auth: Auth;

try {
    app = !getApps().length ? initializeApp(firebaseConfig) : getApp();
    functions = getFunctions(app);
    db = getFirestore(app);
    auth = getAuth(app);
} catch (error) {
    console.error('[Firebase] Failed to initialize Firebase:', error);
    throw new Error(
        'Firebase initialization failed. Please check your environment variables.\n' +
        'See .env.local.example for required configuration.'
    );
}

// Helper function to check if Firebase is properly configured
export const isFirebaseConfigured = (): boolean => !isUsingPlaceholders();

export { app, functions, db, auth };
