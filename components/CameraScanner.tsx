'use client';

import React, { useEffect, useRef, useState, useCallback, useMemo, useReducer } from 'react';
import { Camera, Scan, Zap, AlertCircle, Barcode, X, Sparkles } from 'lucide-react';
import { functions } from '@/utils/firebase';
import { httpsCallable } from 'firebase/functions';
import NutritionDashboard from './NutritionDashboard';

// ═══════════════════════════════════════════════════════════════════════════
// TYPES
// ═══════════════════════════════════════════════════════════════════════════

interface NutritionData {
    calories: number;
    protein: number;
    carbs: number;
    fat: number;
    name?: string;
}

interface Prediction {
    label: string;
    prob: number;
}

type ScanMode = 'food' | 'barcode';

interface ScanState {
    predictions: Prediction[];
    nutritionData: NutritionData | null;
    isScanning: boolean;
    error: string | null;
    isModelLoading: boolean;
    scanMode: ScanMode;
    scannedBarcode: string | null;
    isBarcodeScanning: boolean;
}

type ScanAction =
    | { type: 'SET_PREDICTIONS'; payload: Prediction[] }
    | { type: 'SET_NUTRITION'; payload: NutritionData | null }
    | { type: 'SET_SCANNING'; payload: boolean }
    | { type: 'SET_ERROR'; payload: string | null }
    | { type: 'SET_MODEL_LOADING'; payload: boolean }
    | { type: 'SET_SCAN_MODE'; payload: ScanMode }
    | { type: 'SET_BARCODE'; payload: string | null }
    | { type: 'SET_BARCODE_SCANNING'; payload: boolean }
    | { type: 'CLEAR_RESULTS' }
    | { type: 'START_SCAN' }
    | { type: 'SCAN_SUCCESS'; payload: { predictions: Prediction[]; nutrition?: NutritionData } }
    | { type: 'BARCODE_SUCCESS'; payload: { barcode: string; nutrition: NutritionData } };

// ═══════════════════════════════════════════════════════════════════════════
// REDUCER
// ═══════════════════════════════════════════════════════════════════════════

const initialState: ScanState = {
    predictions: [],
    nutritionData: null,
    isScanning: false,
    error: null,
    isModelLoading: true,
    scanMode: 'food',
    scannedBarcode: null,
    isBarcodeScanning: false,
};

function scanReducer(state: ScanState, action: ScanAction): ScanState {
    switch (action.type) {
        case 'SET_PREDICTIONS':
            return { ...state, predictions: action.payload };
        case 'SET_NUTRITION':
            return { ...state, nutritionData: action.payload };
        case 'SET_SCANNING':
            return { ...state, isScanning: action.payload };
        case 'SET_ERROR':
            return { ...state, error: action.payload };
        case 'SET_MODEL_LOADING':
            return { ...state, isModelLoading: action.payload };
        case 'SET_SCAN_MODE':
            return {
                ...state,
                scanMode: action.payload,
                nutritionData: null,
                predictions: [],
                scannedBarcode: null,
                error: null,
            };
        case 'SET_BARCODE':
            return { ...state, scannedBarcode: action.payload };
        case 'SET_BARCODE_SCANNING':
            return { ...state, isBarcodeScanning: action.payload };
        case 'CLEAR_RESULTS':
            return {
                ...state,
                nutritionData: null,
                predictions: [],
                scannedBarcode: null,
            };
        case 'START_SCAN':
            return {
                ...state,
                isScanning: true,
                nutritionData: null,
                error: null,
            };
        case 'SCAN_SUCCESS':
            return {
                ...state,
                isScanning: false,
                predictions: action.payload.predictions,
                nutritionData: action.payload.nutrition ?? null,
            };
        case 'BARCODE_SUCCESS':
            return {
                ...state,
                isScanning: false,
                scannedBarcode: action.payload.barcode,
                nutritionData: action.payload.nutrition,
                predictions: action.payload.nutrition.name
                    ? [{ label: action.payload.nutrition.name, prob: 1 }]
                    : [],
            };
        default:
            return state;
    }
}

// ═══════════════════════════════════════════════════════════════════════════
// LAZY-LOADED MODULES
// ═══════════════════════════════════════════════════════════════════════════

let classifierInstance: any = null;
let Html5QrcodeClass: typeof import('html5-qrcode').Html5Qrcode | null = null;

const loadBarcodeScannerModule = async () => {
    if (!Html5QrcodeClass) {
        const module = await import('html5-qrcode');
        Html5QrcodeClass = module.Html5Qrcode;
    }
    return Html5QrcodeClass;
};

const loadClassifierModule = async () => {
    if (!classifierInstance) {
        const module = await import('@/services/foodClassifier');
        classifierInstance = module.foodClassifier;
        await classifierInstance.loadModel();
    }
    return classifierInstance;
};

// ═══════════════════════════════════════════════════════════════════════════
// CUSTOM HOOKS
// ═══════════════════════════════════════════════════════════════════════════

function useCamera(videoRef: React.RefObject<HTMLVideoElement | null>, enabled: boolean) {
    const streamRef = useRef<MediaStream | null>(null);

    const startCamera = useCallback(async () => {
        try {
            const stream = await navigator.mediaDevices.getUserMedia({
                video: { facingMode: 'environment' },
            });
            streamRef.current = stream;
            if (videoRef.current) {
                videoRef.current.srcObject = stream;
            }
            return true;
        } catch (err) {
            console.error('Camera access error:', err);
            return false;
        }
    }, [videoRef]);

    const stopCamera = useCallback(() => {
        if (streamRef.current) {
            streamRef.current.getTracks().forEach(track => track.stop());
            streamRef.current = null;
        }
        if (videoRef.current) {
            videoRef.current.srcObject = null;
        }
    }, [videoRef]);

    useEffect(() => {
        if (enabled) {
            startCamera();
        } else {
            stopCamera();
        }
        return () => stopCamera();
    }, [enabled, startCamera, stopCamera]);

    return { startCamera, stopCamera };
}

function useBarcodeScanner(
    elementId: string,
    enabled: boolean,
    onScan: (barcode: string) => void
) {
    const scannerRef = useRef<InstanceType<typeof import('html5-qrcode').Html5Qrcode> | null>(null);
    const [isActive, setIsActive] = useState(false);
    const isTransitioningRef = useRef(false);

    const stopScanner = useCallback(async () => {
        if (isTransitioningRef.current) {
            return;
        }
        if (scannerRef.current) {
            isTransitioningRef.current = true;
            try {
                const state = scannerRef.current.getState();
                // State 2 = SCANNING
                if (state === 2) {
                    await scannerRef.current.stop();
                }
                scannerRef.current.clear();
            } catch (err) {
                // Ignore transition errors - they occur when stop is called during an existing transition
                if (!(err instanceof Error && err.message.includes('transition'))) {
                    console.error('Error stopping barcode scanner:', err);
                }
            } finally {
                isTransitioningRef.current = false;
            }
            scannerRef.current = null;
        }
        setIsActive(false);
    }, []);

    const startScanner = useCallback(async () => {
        try {
            const Html5Qrcode = await loadBarcodeScannerModule();
            if (!Html5Qrcode) return;

            await stopScanner();

            scannerRef.current = new Html5Qrcode(elementId);
            setIsActive(true);

            await scannerRef.current.start(
                { facingMode: 'environment' },
                {
                    fps: 10,
                    qrbox: { width: 280, height: 160 },
                    aspectRatio: 1.0,
                },
                (decodedText: string) => onScan(decodedText),
                () => { } // Ignore scan failures
            );
        } catch (err) {
            console.error('Failed to start barcode scanner:', err);
            setIsActive(false);
            throw err;
        }
    }, [elementId, onScan, stopScanner]);

    useEffect(() => {
        if (enabled) {
            startScanner().catch(console.error);
        } else {
            stopScanner();
        }
        return () => {
            stopScanner();
        };
    }, [enabled, startScanner, stopScanner]);

    return { isActive, stopScanner };
}

// ═══════════════════════════════════════════════════════════════════════════
// SUB-COMPONENTS
// ═══════════════════════════════════════════════════════════════════════════

interface StatusBadgeProps {
    isScanning: boolean;
    isModelLoading: boolean;
    text: string;
}

const StatusBadge = React.memo(function StatusBadge({
    isScanning,
    isModelLoading,
    text,
}: StatusBadgeProps) {
    return (
        <div className="glass px-5 py-2.5 rounded-full flex items-center gap-2.5">
            {(isScanning || isModelLoading) && (
                <div className="relative w-2 h-2">
                    <div className="absolute inset-0 rounded-full bg-[var(--primary)] animate-ping opacity-75" />
                    <div className="relative rounded-full w-2 h-2 bg-[var(--primary)]" />
                </div>
            )}
            <span className="text-sm font-medium text-white/90">{text}</span>
        </div>
    );
});

interface PredictionCardProps {
    prediction: Prediction;
    scanMode: ScanMode;
    onClear: () => void;
}

const PredictionCard = React.memo(function PredictionCard({
    prediction,
    scanMode,
    onClear,
}: PredictionCardProps) {
    const formattedLabel = useMemo(
        () => prediction.label.replace(/_/g, ' '),
        [prediction.label]
    );
    const confidencePercent = useMemo(
        () => (prediction.prob * 100).toFixed(0),
        [prediction.prob]
    );

    return (
        <div className="glass rounded-2xl p-4">
            <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                    <div className="relative">
                        <div
                            className={`w-11 h-11 rounded-xl flex items-center justify-center ${scanMode === 'food' ? 'bg-[var(--primary)]/15' : 'bg-[var(--secondary)]/15'
                                }`}
                        >
                            {scanMode === 'food' ? (
                                <Zap className="w-5 h-5 text-[var(--primary-light)]" aria-hidden="true" />
                            ) : (
                                <Barcode className="w-5 h-5 text-[var(--secondary-light)]" aria-hidden="true" />
                            )}
                        </div>
                        <div className="absolute -bottom-1 -right-1 w-4 h-4 bg-[var(--primary)] rounded-full flex items-center justify-center border-2 border-[var(--background)]">
                            <span className="text-[8px] font-bold" aria-hidden="true">✓</span>
                        </div>
                    </div>
                    <div>
                        <h2 className="text-base font-bold text-white capitalize">{formattedLabel}</h2>
                        <div className="flex items-center gap-2 mt-0.5">
                            <div
                                className="h-1 w-14 rounded-full bg-white/10 overflow-hidden"
                                role="progressbar"
                                aria-valuenow={prediction.prob * 100}
                                aria-valuemin={0}
                                aria-valuemax={100}
                                aria-label={`Confidence: ${confidencePercent}%`}
                            >
                                <div
                                    className="h-full rounded-full bg-gradient-to-r from-[var(--primary)] to-[var(--secondary)]"
                                    style={{ width: `${prediction.prob * 100}%` }}
                                />
                            </div>
                            <span className="text-[10px] font-mono text-[var(--primary-light)]">
                                {confidencePercent}%
                            </span>
                        </div>
                    </div>
                </div>
                <button
                    onClick={onClear}
                    className="p-2.5 rounded-xl bg-white/5 hover:bg-white/10 transition-colors"
                    aria-label="Clear results"
                >
                    <X className="w-4 h-4 text-white/60" aria-hidden="true" />
                </button>
            </div>
        </div>
    );
});

interface SecondaryPredictionsProps {
    predictions: Prediction[];
}

const SecondaryPredictions = React.memo(function SecondaryPredictions({
    predictions,
}: SecondaryPredictionsProps) {
    if (predictions.length <= 1) return null;

    return (
        <div className="flex flex-wrap gap-2 justify-center" role="list" aria-label="Alternative predictions">
            {predictions.slice(1, 4).map((p, i) => (
                <div
                    key={`${p.label}-${i}`}
                    className="px-3 py-1.5 rounded-full bg-white/5 border border-white/10 flex items-center gap-2"
                    role="listitem"
                >
                    <span className="text-xs text-white/70 capitalize">{p.label.replace(/_/g, ' ')}</span>
                    <span className="text-[10px] text-white/40 font-mono">
                        {(p.prob * 100).toFixed(0)}%
                    </span>
                </div>
            ))}
        </div>
    );
});

interface ShutterButtonProps {
    onClick: () => void;
    disabled: boolean;
    isScanning: boolean;
    isModelLoading: boolean;
}

const ShutterButton = React.memo(function ShutterButton({
    onClick,
    disabled,
    isScanning,
    isModelLoading,
}: ShutterButtonProps) {
    return (
        <button
            onClick={onClick}
            disabled={disabled}
            className="relative group focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)] focus-visible:ring-offset-2 focus-visible:ring-offset-black rounded-full disabled:opacity-50"
            aria-label={isScanning ? 'Scanning in progress' : 'Scan food'}
            aria-busy={isScanning}
        >
            {/* Glow Ring */}
            <div
                className={`absolute -inset-3 rounded-full transition-all duration-500 ${isScanning
                    ? 'bg-[var(--primary)]/40 animate-pulse-glow'
                    : isModelLoading
                        ? 'bg-white/5'
                        : 'bg-[var(--primary)]/25 group-hover:bg-[var(--primary)]/35'
                    }`}
                aria-hidden="true"
            />

            {/* Outer Ring */}
            <div
                className={`relative w-[80px] h-[80px] rounded-full border-[5px] transition-all duration-300 ${isScanning
                    ? 'border-[var(--primary)]'
                    : isModelLoading
                        ? 'border-white/25'
                        : 'border-white group-hover:border-white/85'
                    }`}
            >
                {/* Inner Button */}
                <div
                    className={`absolute inset-[6px] rounded-full transition-all duration-300 flex items-center justify-center ${isScanning
                        ? 'bg-[var(--primary)] scale-90'
                        : isModelLoading
                            ? 'bg-white/25'
                            : 'bg-white group-hover:bg-white/95 group-active:scale-90'
                        }`}
                >
                    {isScanning || isModelLoading ? (
                        <Scan className="w-7 h-7 text-white animate-spin-slow" aria-hidden="true" />
                    ) : (
                        <Camera className="w-7 h-7 text-[var(--background)]" aria-hidden="true" />
                    )}
                </div>
            </div>
        </button>
    );
});

interface BarcodeModeIndicatorProps {
    isScanning: boolean;
}

const BarcodeModeIndicator = React.memo(function BarcodeModeIndicator({
    isScanning,
}: BarcodeModeIndicatorProps) {
    return (
        <div className="relative" aria-label="Barcode scanner active">
            <div
                className="absolute -inset-3 rounded-full bg-[var(--secondary)]/30 animate-pulse-glow"
                style={{ '--primary-glow': 'var(--secondary-glow)' } as React.CSSProperties}
                aria-hidden="true"
            />
            <div className="relative w-[80px] h-[80px] rounded-full border-[5px] border-[var(--secondary)]/50 flex items-center justify-center">
                <div className="w-16 h-16 rounded-full bg-[var(--secondary)]/20 backdrop-blur-sm flex items-center justify-center">
                    {isScanning ? (
                        <Scan className="w-6 h-6 text-[var(--secondary-light)] animate-spin-slow" aria-hidden="true" />
                    ) : (
                        <Barcode className="w-6 h-6 text-[var(--secondary-light)]" aria-hidden="true" />
                    )}
                </div>
            </div>
        </div>
    );
});

interface ModeIndicatorPillsProps {
    scanMode: ScanMode;
    onModeChange: (mode: ScanMode) => void;
}

const ModeIndicatorPills = React.memo(function ModeIndicatorPills({
    scanMode,
    onModeChange,
}: ModeIndicatorPillsProps) {
    return (
        <div className="flex items-center gap-3" role="tablist" aria-label="Scan mode">
            <button
                onClick={() => onModeChange('food')}
                className={`h-1.5 rounded-full transition-all duration-300 ${scanMode === 'food'
                    ? 'w-7 bg-[var(--primary)] shadow-[0_0_12px_var(--primary-glow)]'
                    : 'w-1.5 bg-white/25 hover:bg-white/40'
                    }`}
                role="tab"
                aria-label="Food scan mode"
                aria-selected={scanMode === 'food'}
            />
            <button
                onClick={() => onModeChange('barcode')}
                className={`h-1.5 rounded-full transition-all duration-300 ${scanMode === 'barcode'
                    ? 'w-7 bg-[var(--secondary)] shadow-[0_0_12px_var(--secondary-glow)]'
                    : 'w-1.5 bg-white/25 hover:bg-white/40'
                    }`}
                role="tab"
                aria-label="Barcode scan mode"
                aria-selected={scanMode === 'barcode'}
            />
        </div>
    );
});

// ═══════════════════════════════════════════════════════════════════════════
// MAIN COMPONENT
// ═══════════════════════════════════════════════════════════════════════════

const BARCODE_ELEMENT_ID = 'barcode-reader';
const ERROR_TIMEOUT = 4000;

export default function CameraScanner() {
    const videoRef = useRef<HTMLVideoElement>(null);
    const [state, dispatch] = useReducer(scanReducer, initialState);
    const errorTimeoutRef = useRef<NodeJS.Timeout | null>(null);

    const {
        predictions,
        nutritionData,
        isScanning,
        error,
        isModelLoading,
        scanMode,
        scannedBarcode,
    } = state;

    // Initialize camera for food mode
    useCamera(videoRef, scanMode === 'food');

    // Load classifier when in food mode
    useEffect(() => {
        if (scanMode === 'food') {
            loadClassifierModule()
                .then(() => dispatch({ type: 'SET_MODEL_LOADING', payload: false }))
                .catch((err) => {
                    console.error('Failed to load classifier:', err);
                    dispatch({ type: 'SET_ERROR', payload: 'Failed to load AI model.' });
                    dispatch({ type: 'SET_MODEL_LOADING', payload: false });
                });
        }
    }, [scanMode]);

    // Handle barcode scan result
    const handleBarcodeResult = useCallback(async (barcode: string) => {
        dispatch({ type: 'START_SCAN' });

        try {
            const getPackagedFood = httpsCallable(functions, 'getPackagedFood');
            const response = await getPackagedFood({ barcode });
            const data = response.data as NutritionData;

            dispatch({
                type: 'BARCODE_SUCCESS',
                payload: { barcode, nutrition: data },
            });
        } catch (err) {
            console.error('Failed to fetch packaged food data:', err);
            dispatch({ type: 'SET_ERROR', payload: 'Product not found. Try a different barcode.' });
            dispatch({ type: 'SET_SCANNING', payload: false });
        }
    }, []);

    // Barcode scanner hook
    useBarcodeScanner(BARCODE_ELEMENT_ID, scanMode === 'barcode', handleBarcodeResult);

    // Auto-dismiss errors
    useEffect(() => {
        if (error) {
            errorTimeoutRef.current = setTimeout(() => {
                dispatch({ type: 'SET_ERROR', payload: null });
            }, ERROR_TIMEOUT);
        }
        return () => {
            if (errorTimeoutRef.current) {
                clearTimeout(errorTimeoutRef.current);
            }
        };
    }, [error]);

    // Handle food scan
    const handleScan = useCallback(async () => {
        if (!videoRef.current || isScanning || !classifierInstance) return;

        dispatch({ type: 'START_SCAN' });

        try {
            const results = await classifierInstance.classify(videoRef.current);

            if (results && results.length > 0) {
                let nutrition: NutritionData | undefined;

                try {
                    const getRawFood = httpsCallable(functions, 'getRawFood');
                    const response = await getRawFood({
                        query: results[0].label.replace(/_/g, ' '),
                    });
                    nutrition = response.data as NutritionData;
                } catch (err) {
                    console.error('Failed to fetch nutrition data:', err);
                }

                dispatch({
                    type: 'SCAN_SUCCESS',
                    payload: { predictions: results, nutrition },
                });
            } else {
                dispatch({ type: 'SET_SCANNING', payload: false });
            }
        } catch (err) {
            console.error('Classification error:', err);
            dispatch({ type: 'SET_ERROR', payload: 'Failed to analyze image.' });
            dispatch({ type: 'SET_SCANNING', payload: false });
        }
    }, [isScanning]);

    // Mode toggle handler
    const handleModeChange = useCallback((mode: ScanMode) => {
        dispatch({ type: 'SET_SCAN_MODE', payload: mode });
    }, []);

    const toggleScanMode = useCallback(() => {
        handleModeChange(scanMode === 'food' ? 'barcode' : 'food');
    }, [scanMode, handleModeChange]);

    const dismissError = useCallback(() => {
        dispatch({ type: 'SET_ERROR', payload: null });
    }, []);

    const clearResults = useCallback(() => {
        dispatch({ type: 'CLEAR_RESULTS' });
    }, []);

    // Derived state
    const hasResults = predictions.length > 0;
    const statusText = useMemo(() => {
        if (scanMode === 'food') {
            if (isModelLoading) return 'Initializing AI...';
            if (isScanning) return 'Analyzing...';
            return 'Point at food & tap';
        }
        if (isScanning) return 'Looking up product...';
        if (scannedBarcode) return 'Product Found';
        return 'Position barcode in frame';
    }, [scanMode, isModelLoading, isScanning, scannedBarcode]);

    return (
        <div className="relative h-screen w-full bg-[var(--background)] overflow-hidden flex flex-col">
            {/* Camera Feed */}
            {scanMode === 'food' && (
                <video
                    ref={videoRef}
                    autoPlay
                    playsInline
                    muted
                    className="absolute inset-0 h-full w-full object-cover"
                    aria-label="Camera viewfinder"
                />
            )}

            {/* Barcode Scanner */}
            {scanMode === 'barcode' && (
                <div className="absolute inset-0 bg-[var(--background)]">
                    <div id={BARCODE_ELEMENT_ID} className="w-full h-full" aria-label="Barcode scanner" />
                    {/* Scan Frame Overlay */}
                    <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
                        <div className="relative">
                            <div
                                className="absolute -inset-6 bg-[var(--secondary)]/10 rounded-3xl blur-2xl animate-pulse-soft"
                                aria-hidden="true"
                            />
                            <div className="relative border-2 border-[var(--secondary)]/50 rounded-2xl w-72 h-40 bg-black/30 backdrop-blur-sm">
                                <div
                                    className="absolute -top-0.5 -left-0.5 w-8 h-8 border-t-[3px] border-l-[3px] border-[var(--secondary)] rounded-tl-xl"
                                    aria-hidden="true"
                                />
                                <div
                                    className="absolute -top-0.5 -right-0.5 w-8 h-8 border-t-[3px] border-r-[3px] border-[var(--secondary)] rounded-tr-xl"
                                    aria-hidden="true"
                                />
                                <div
                                    className="absolute -bottom-0.5 -left-0.5 w-8 h-8 border-b-[3px] border-l-[3px] border-[var(--secondary)] rounded-bl-xl"
                                    aria-hidden="true"
                                />
                                <div
                                    className="absolute -bottom-0.5 -right-0.5 w-8 h-8 border-b-[3px] border-r-[3px] border-[var(--secondary)] rounded-br-xl"
                                    aria-hidden="true"
                                />
                                <div
                                    className="absolute left-3 right-3 h-0.5 bg-gradient-to-r from-transparent via-[var(--secondary)] to-transparent rounded-full shadow-[0_0_12px_var(--secondary)]"
                                    style={{ animation: 'scan-line 2s ease-in-out infinite' }}
                                    aria-hidden="true"
                                />
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* Gradient Overlays */}
            <div
                className="absolute inset-0 pointer-events-none bg-gradient-to-b from-black/50 via-transparent to-black/70"
                aria-hidden="true"
            />

            {/* ═══════════════════════════════════════════════════════════════ */}
            {/* HEADER - Title, Status, Results (all text info at top) */}
            {/* ═══════════════════════════════════════════════════════════════ */}
            <header className="relative z-20 safe-area-top flex-shrink-0">
                {/* Title & Brand */}
                <div className="flex flex-col items-center pt-2 px-4">
                    <div className="flex items-center gap-2 animate-fade-in-up">
                        <div
                            className={`p-2 rounded-xl transition-colors ${scanMode === 'food' ? 'bg-[var(--primary)]/15' : 'bg-[var(--secondary)]/15'
                                } backdrop-blur-sm`}
                        >
                            {scanMode === 'food' ? (
                                <Sparkles className="w-4 h-4 text-[var(--primary-light)]" aria-hidden="true" />
                            ) : (
                                <Barcode className="w-4 h-4 text-[var(--secondary-light)]" aria-hidden="true" />
                            )}
                        </div>
                        <h1 className="text-lg font-bold tracking-wide text-white">
                            {scanMode === 'food' ? 'AI Food Scan' : 'Barcode Scan'}
                        </h1>
                    </div>
                </div>

                {/* Status Badge */}
                <div className="flex justify-center pt-3 px-4">
                    <StatusBadge
                        isScanning={isScanning}
                        isModelLoading={isModelLoading}
                        text={statusText}
                    />
                </div>

                {/* Error Toast */}
                {error && (
                    <div className="px-4 pt-3 animate-slide-down">
                        <div
                            className="glass bg-red-500/15 border-red-500/25 rounded-2xl px-4 py-3.5 flex items-center gap-3 max-w-md mx-auto"
                            role="alert"
                        >
                            <div className="p-2 bg-red-500/20 rounded-xl shrink-0">
                                <AlertCircle className="w-4 h-4 text-red-400" aria-hidden="true" />
                            </div>
                            <p className="flex-1 text-sm font-medium text-white/90">{error}</p>
                            <button
                                onClick={dismissError}
                                className="p-2 rounded-xl hover:bg-white/10 transition-colors shrink-0"
                                aria-label="Dismiss error"
                            >
                                <X className="w-4 h-4 text-white/50" aria-hidden="true" />
                            </button>
                        </div>
                    </div>
                )}

                {/* Results Panel */}
                {hasResults && (
                    <section
                        className="px-4 pt-4 animate-slide-down max-h-[45vh] overflow-y-auto"
                        aria-label="Scan results"
                    >
                        <div className="max-w-md mx-auto space-y-3">
                            <PredictionCard
                                prediction={predictions[0]}
                                scanMode={scanMode}
                                onClear={clearResults}
                            />

                            {nutritionData && <NutritionDashboard data={nutritionData} />}

                            <SecondaryPredictions predictions={predictions} />
                        </div>
                    </section>
                )}
            </header>

            {/* ═══════════════════════════════════════════════════════════════ */}
            {/* SPACER - Pushes controls to bottom */}
            {/* ═══════════════════════════════════════════════════════════════ */}
            <div className="flex-grow" />

            {/* ═══════════════════════════════════════════════════════════════ */}
            {/* BOTTOM CONTROLS - Interactive buttons only */}
            {/* ═══════════════════════════════════════════════════════════════ */}
            <footer className="relative z-20 safe-area-bottom flex-shrink-0">
                <div className="flex flex-col items-center pb-10 px-4">
                    <div className="flex items-center justify-center gap-10 mb-6">
                        {/* Mode Toggle Button */}
                        <button
                            onClick={toggleScanMode}
                            className="w-16 h-16 rounded-full glass flex items-center justify-center group transition-all hover:scale-105 active:scale-95 focus:outline-none focus-visible:ring-2 focus-visible:ring-white/50"
                            aria-label={scanMode === 'food' ? 'Switch to barcode mode' : 'Switch to food mode'}
                        >
                            {scanMode === 'food' ? (
                                <Barcode className="w-6 h-6 text-white/70 group-hover:text-[var(--secondary-light)] transition-colors" aria-hidden="true" />
                            ) : (
                                <Camera className="w-6 h-6 text-white/70 group-hover:text-[var(--primary-light)] transition-colors" aria-hidden="true" />
                            )}
                        </button>

                        {/* Main Shutter Button or Barcode Indicator */}
                        {scanMode === 'food' ? (
                            <ShutterButton
                                onClick={handleScan}
                                disabled={isScanning || isModelLoading}
                                isScanning={isScanning}
                                isModelLoading={isModelLoading}
                            />
                        ) : (
                            <BarcodeModeIndicator isScanning={isScanning} />
                        )}

                        {/* Placeholder for balance */}
                        <div className="w-16 h-16" aria-hidden="true" />
                    </div>

                    <ModeIndicatorPills scanMode={scanMode} onModeChange={handleModeChange} />

                    {/* Brand & Version */}
                    <div className="flex items-center gap-2 mt-6 opacity-60">
                        <span className="text-[10px] text-white/50 font-semibold tracking-widest uppercase">
                            NutriScan AI
                        </span>
                        <span className="w-1 h-1 rounded-full bg-white/30" aria-hidden="true" />
                        <span className="text-[10px] text-white/40 font-mono">v2026.1</span>
                    </div>
                </div>
            </footer>
        </div>
    );
}