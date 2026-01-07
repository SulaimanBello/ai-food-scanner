'use client';

import React, { useEffect, useRef, useState, useCallback } from 'react';
import { Camera, Scan, Zap, AlertCircle, Barcode, X, Sparkles } from 'lucide-react';
import { functions } from '@/utils/firebase';
import { httpsCallable } from 'firebase/functions';
import NutritionDashboard from './NutritionDashboard';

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

// Dynamically loaded classifier instance
let classifierInstance: Awaited<typeof import('@/services/foodClassifier')>['foodClassifier'] | null = null;

// Dynamically loaded barcode scanner
let Html5Qrcode: typeof import('html5-qrcode').Html5Qrcode | null = null;

export default function CameraScanner() {
    const videoRef = useRef<HTMLVideoElement>(null);
    const barcodeReaderRef = useRef<string>('barcode-reader');
    const html5QrcodeRef = useRef<InstanceType<typeof import('html5-qrcode').Html5Qrcode> | null>(null);
    const [predictions, setPredictions] = useState<Prediction[]>([]);
    const [nutritionData, setNutritionData] = useState<NutritionData | null>(null);
    const [isScanning, setIsScanning] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [isModelLoading, setIsModelLoading] = useState(true);
    const [scanMode, setScanMode] = useState<ScanMode>('food');
    const [scannedBarcode, setScannedBarcode] = useState<string | null>(null);
    const [isBarcodeScanning, setIsBarcodeScanning] = useState(false);

    const initBarcodeScanner = useCallback(async () => {
        if (!Html5Qrcode) {
            const module = await import('html5-qrcode');
            Html5Qrcode = module.Html5Qrcode;
        }
    }, []);

    useEffect(() => {
        if (scanMode === 'food') {
            startCamera();
        } else {
            stopCamera();
            startBarcodeScanner();
        }
        return () => {
            stopCamera();
            stopBarcodeScanner();
        };
    }, [scanMode]);

    const startCamera = async () => {
        try {
            const stream = await navigator.mediaDevices.getUserMedia({
                video: { facingMode: 'environment' }
            });
            if (videoRef.current) {
                videoRef.current.srcObject = stream;
            }
            const classifierModule = await import('@/services/foodClassifier');
            classifierInstance = classifierModule.foodClassifier;
            await classifierInstance.loadModel();
            setIsModelLoading(false);
        } catch (err) {
            setError('Camera access denied or not available.');
            console.error(err);
            setIsModelLoading(false);
        }
    };

    const stopCamera = () => {
        if (videoRef.current && videoRef.current.srcObject) {
            const tracks = (videoRef.current.srcObject as MediaStream).getTracks();
            tracks.forEach(track => track.stop());
        }
    };

    const startBarcodeScanner = async () => {
        try {
            await initBarcodeScanner();
            if (!Html5Qrcode) return;
            await stopBarcodeScanner();

            html5QrcodeRef.current = new Html5Qrcode(barcodeReaderRef.current);
            setIsBarcodeScanning(true);

            await html5QrcodeRef.current.start(
                { facingMode: 'environment' },
                { fps: 10, qrbox: { width: 280, height: 160 }, aspectRatio: 1.0 },
                async (decodedText) => {
                    setScannedBarcode(decodedText);
                    await handleBarcodeResult(decodedText);
                },
                () => { }
            );
        } catch (err) {
            console.error('Failed to start barcode scanner:', err);
            setError('Failed to start barcode scanner.');
            setIsBarcodeScanning(false);
        }
    };

    const stopBarcodeScanner = async () => {
        if (html5QrcodeRef.current) {
            try {
                const state = html5QrcodeRef.current.getState();
                if (state === 2) {
                    await html5QrcodeRef.current.stop();
                }
                html5QrcodeRef.current.clear();
            } catch (err) {
                console.error('Error stopping barcode scanner:', err);
            }
            html5QrcodeRef.current = null;
        }
        setIsBarcodeScanning(false);
    };

    const handleBarcodeResult = async (barcode: string) => {
        setIsScanning(true);
        setNutritionData(null);
        setPredictions([]);

        try {
            const getPackagedFood = httpsCallable(functions, 'getPackagedFood');
            const response = await getPackagedFood({ barcode });
            const data = response.data as NutritionData;
            setNutritionData(data);
            if (data.name) {
                setPredictions([{ label: data.name, prob: 1 }]);
            }
        } catch (err) {
            console.error('Failed to fetch packaged food data:', err);
            setError('Product not found. Try a different barcode.');
            setTimeout(() => setError(null), 4000);
        }
        setIsScanning(false);
    };

    const toggleScanMode = () => {
        setNutritionData(null);
        setPredictions([]);
        setScannedBarcode(null);
        setError(null);
        setScanMode(prev => prev === 'food' ? 'barcode' : 'food');
    };

    const handleScan = async () => {
        if (!videoRef.current || isScanning || !classifierInstance) return;
        setIsScanning(true);
        setNutritionData(null);

        const results = await classifierInstance.classify(videoRef.current);

        if (results && results.length > 0) {
            setPredictions(results);
            try {
                const getRawFood = httpsCallable(functions, 'getRawFood');
                const response = await getRawFood({ query: results[0].label.replace(/_/g, ' ') });
                setNutritionData(response.data as NutritionData);
            } catch (err) {
                console.error("Failed to fetch nutrition data", err);
            }
        }
        setIsScanning(false);
    };

    const dismissError = () => setError(null);
    const clearResults = () => {
        setNutritionData(null);
        setPredictions([]);
        setScannedBarcode(null);
    };

    const hasResults = predictions.length > 0;
    const statusText = scanMode === 'food'
        ? isModelLoading ? 'Initializing AI...' : isScanning ? 'Analyzing...' : 'Point at food & tap'
        : isScanning ? 'Looking up product...' : scannedBarcode ? 'Product Found' : 'Position barcode in frame';

    return (
        <div className="relative h-screen w-full bg-[var(--background)] overflow-hidden flex flex-col items-center justify-center">
            {/* Camera Feed */}
            {scanMode === 'food' && (
                <video
                    ref={videoRef}
                    autoPlay
                    playsInline
                    muted
                    className="absolute inset-0 h-full w-full object-cover"
                />
            )}

            {/* Barcode Scanner */}
            {scanMode === 'barcode' && (
                <div className="absolute inset-0 bg-[var(--background)]">
                    <div id={barcodeReaderRef.current} className="w-full h-full" />
                    {/* Scan Frame Overlay */}
                    <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
                        <div className="relative">
                            <div className="absolute -inset-6 bg-[var(--secondary)]/10 rounded-3xl blur-2xl animate-pulse-soft" />
                            <div className="relative border-2 border-[var(--secondary)]/50 rounded-2xl w-72 h-40 bg-black/30 backdrop-blur-sm">
                                <div className="absolute -top-0.5 -left-0.5 w-8 h-8 border-t-[3px] border-l-[3px] border-[var(--secondary)] rounded-tl-xl" />
                                <div className="absolute -top-0.5 -right-0.5 w-8 h-8 border-t-[3px] border-r-[3px] border-[var(--secondary)] rounded-tr-xl" />
                                <div className="absolute -bottom-0.5 -left-0.5 w-8 h-8 border-b-[3px] border-l-[3px] border-[var(--secondary)] rounded-bl-xl" />
                                <div className="absolute -bottom-0.5 -right-0.5 w-8 h-8 border-b-[3px] border-r-[3px] border-[var(--secondary)] rounded-br-xl" />
                                <div
                                    className="absolute left-3 right-3 h-0.5 bg-gradient-to-r from-transparent via-[var(--secondary)] to-transparent rounded-full shadow-[0_0_12px_var(--secondary)]"
                                    style={{ animation: 'scan-line 2s ease-in-out infinite' }}
                                />
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* Gradient Overlays */}
            <div className="absolute inset-0 pointer-events-none bg-gradient-to-b from-black/50 via-transparent to-black/70" />

            {/* ═══════════════════════════════════════════════════════════════ */}
            {/* HEADER - Top Bar */}
            {/* ═══════════════════════════════════════════════════════════════ */}


            {/* ═══════════════════════════════════════════════════════════════ */}
            {/* ERROR TOAST */}
            {/* ═══════════════════════════════════════════════════════════════ */}
            {error && (
                <div className="absolute top-24 left-4 right-4 z-30 animate-slide-down">
                    <div className="glass bg-red-500/15 border-red-500/25 rounded-2xl px-4 py-3.5 flex items-center gap-3">
                        <div className="p-2 bg-red-500/20 rounded-xl shrink-0">
                            <AlertCircle className="w-4 h-4 text-red-400" />
                        </div>
                        <p className="flex-1 text-sm font-medium text-white/90">{error}</p>
                        <button
                            onClick={dismissError}
                            className="p-2 rounded-xl hover:bg-white/10 transition-colors shrink-0"
                            aria-label="Dismiss"
                        >
                            <X className="w-4 h-4 text-white/50" />
                        </button>
                    </div>
                </div>
            )}

            {/* ═══════════════════════════════════════════════════════════════ */}
            {/* RESULTS PANEL - Appears above controls when results exist */}
            {/* ═══════════════════════════════════════════════════════════════ */}
            {hasResults && (
                <div className="absolute left-0 right-0 bottom-56 z-20 px-4 animate-slide-up max-h-[50vh] overflow-y-auto text-center">
                    <div className="max-w-md mx-auto space-y-3">
                        {/* Primary Result Card */}
                        <div className="glass rounded-2xl p-4">
                            <div className="flex items-center justify-between">
                                <div className="flex items-center gap-3">
                                    <div className="relative">
                                        <div className={`w-11 h-11 rounded-xl flex items-center justify-center ${scanMode === 'food' ? 'bg-[var(--primary)]/15' : 'bg-[var(--secondary)]/15'}`}>
                                            {scanMode === 'food' ? (
                                                <Zap className="w-5 h-5 text-[var(--primary-light)]" />
                                            ) : (
                                                <Barcode className="w-5 h-5 text-[var(--secondary-light)]" />
                                            )}
                                        </div>
                                        <div className="absolute -bottom-1 -right-1 w-4 h-4 bg-[var(--primary)] rounded-full flex items-center justify-center border-2 border-[var(--background)]">
                                            <span className="text-[8px] font-bold">✓</span>
                                        </div>
                                    </div>
                                    <div>
                                        <h2 className="text-base font-bold text-white capitalize">
                                            {predictions[0].label.replace(/_/g, ' ')}
                                        </h2>
                                        <div className="flex items-center gap-2 mt-0.5">
                                            <div className="h-1 w-14 rounded-full bg-white/10 overflow-hidden">
                                                <div
                                                    className="h-full rounded-full bg-gradient-to-r from-[var(--primary)] to-[var(--secondary)]"
                                                    style={{ width: `${predictions[0].prob * 100}%` }}
                                                />
                                            </div>
                                            <span className="text-[10px] font-mono text-[var(--primary-light)]">
                                                {(predictions[0].prob * 100).toFixed(0)}%
                                            </span>
                                        </div>
                                    </div>
                                </div>
                                <button
                                    onClick={clearResults}
                                    className="p-2.5 rounded-xl bg-white/5 hover:bg-white/10 transition-colors"
                                    aria-label="Clear results"
                                >
                                    <X className="w-4 h-4 text-white/60" />
                                </button>
                            </div>
                        </div>

                        {/* Nutrition Dashboard */}
                        {nutritionData && <NutritionDashboard data={nutritionData} />}

                        {/* Secondary Predictions */}
                        {predictions.length > 1 && (
                            <div className="flex flex-wrap gap-2 justify-center">
                                {predictions.slice(1, 4).map((p, i) => (
                                    <div
                                        key={i}
                                        className="px-3 py-1.5 rounded-full bg-white/5 border border-white/10 flex items-center gap-2"
                                    >
                                        <span className="text-xs text-white/70 capitalize">{p.label.replace(/_/g, ' ')}</span>
                                        <span className="text-[10px] text-white/40 font-mono">{(p.prob * 100).toFixed(0)}%</span>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                </div>
            )}

            {/* ═══════════════════════════════════════════════════════════════ */}
            {/* BOTTOM CONTROLS - Centered at bottom */}
            {/* ═══════════════════════════════════════════════════════════════ */}
            <div className="absolute bottom-0 left-0 right-0 z-20 safe-area-bottom">
                <div className="flex flex-col items-center pb-8 pt-4 px-4 space-y-5">
                    {/* Title & Subtitle Block */}
                    <div className="glass rounded-2xl px-5 py-3.5 flex flex-col items-center animate-fade-in-up text-center">
                        <div className="flex items-center gap-3">
                            <div className={`p-2.5 rounded-xl transition-colors ${scanMode === 'food' ? 'bg-[var(--primary)]/15' : 'bg-[var(--secondary)]/15'}`}>
                                {scanMode === 'food' ? (
                                    <Sparkles className="w-5 h-5 text-[var(--primary-light)]" />
                                ) : (
                                    <Barcode className="w-5 h-5 text-[var(--secondary-light)]" />
                                )}
                            </div>
                            <div>
                                <h1 className="text-base font-bold tracking-wide text-white text-center">
                                    {scanMode === 'food' ? 'AI Food Scan' : 'Barcode Scan'}
                                </h1>
                                <p className="text-[10px] text-white/40 font-semibold tracking-widest uppercase">
                                    NutriScan AI
                                </p>
                            </div>
                        </div>
                        <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-white/5 border border-white/10 mt-2">
                            <span className="w-1.5 h-1.5 rounded-full bg-[var(--primary)] animate-pulse" />
                            <span className="text-[10px] font-bold text-white/60 tracking-wide">v2026.1</span>
                        </div>
                    </div>

                    {/* Status Text */}
                    <div className="glass px-5 py-2.5 rounded-full flex items-center gap-2.5">
                        {(isScanning || isModelLoading) && (
                            <div className="relative w-2 h-2">
                                <div className="absolute inset-0 rounded-full bg-[var(--primary)] animate-ping opacity-75" />
                                <div className="relative rounded-full w-2 h-2 bg-[var(--primary)]" />
                            </div>
                        )}
                        <span className="text-sm font-medium text-white/90">{statusText}</span>
                    </div>

                    {/* Main Controls Row */}
                    <div className="flex items-center justify-center gap-8">
                        {/* Mode Toggle Button */}
                        <button
                            onClick={toggleScanMode}
                            className="w-14 h-14 rounded-full glass flex items-center justify-center group transition-all hover:scale-105 active:scale-95"
                            aria-label={scanMode === 'food' ? 'Switch to barcode mode' : 'Switch to food mode'}
                        >
                            {scanMode === 'food' ? (
                                <Barcode className="w-6 h-6 text-white/70 group-hover:text-[var(--secondary-light)] transition-colors" />
                            ) : (
                                <Camera className="w-6 h-6 text-white/70 group-hover:text-[var(--primary-light)] transition-colors" />
                            )}
                        </button>

                        {/* Main Shutter Button */}
                        {scanMode === 'food' ? (
                            <button
                                onClick={handleScan}
                                disabled={isScanning || isModelLoading}
                                className="relative group focus:outline-none disabled:opacity-50"
                                aria-label="Scan food"
                            >
                                {/* Glow Ring */}
                                <div className={`absolute -inset-3 rounded-full transition-all duration-500 ${isScanning
                                    ? 'bg-[var(--primary)]/40 animate-pulse-glow'
                                    : isModelLoading
                                        ? 'bg-white/5'
                                        : 'bg-[var(--primary)]/25 group-hover:bg-[var(--primary)]/35'
                                    }`} />

                                {/* Outer Ring */}
                                <div className={`relative w-[76px] h-[76px] rounded-full border-[5px] transition-all duration-300 ${isScanning
                                    ? 'border-[var(--primary)]'
                                    : isModelLoading
                                        ? 'border-white/25'
                                        : 'border-white group-hover:border-white/85'
                                    }`}>
                                    {/* Inner Button */}
                                    <div className={`absolute inset-[6px] rounded-full transition-all duration-300 flex items-center justify-center ${isScanning
                                        ? 'bg-[var(--primary)] scale-90'
                                        : isModelLoading
                                            ? 'bg-white/25'
                                            : 'bg-white group-hover:bg-white/95 group-active:scale-90'
                                        }`}>
                                        {isScanning || isModelLoading ? (
                                            <Scan className="w-7 h-7 text-white animate-spin-slow" />
                                        ) : (
                                            <Camera className="w-7 h-7 text-[var(--background)]" />
                                        )}
                                    </div>
                                </div>
                            </button>
                        ) : (
                            /* Barcode Mode Indicator */
                            <div className="relative">
                                <div
                                    className="absolute -inset-3 rounded-full bg-[var(--secondary)]/30 animate-pulse-glow"
                                    style={{ '--primary-glow': 'var(--secondary-glow)' } as React.CSSProperties}
                                />
                                <div className="relative w-[76px] h-[76px] rounded-full border-[5px] border-[var(--secondary)]/50 flex items-center justify-center">
                                    <div className="w-14 h-14 rounded-full bg-[var(--secondary)]/20 backdrop-blur-sm flex items-center justify-center">
                                        {isScanning ? (
                                            <Scan className="w-6 h-6 text-[var(--secondary-light)] animate-spin-slow" />
                                        ) : (
                                            <Barcode className="w-6 h-6 text-[var(--secondary-light)]" />
                                        )}
                                    </div>
                                </div>
                            </div>
                        )}

                        {/* Placeholder for balance */}
                        <div className="w-14 h-14" aria-hidden="true" />
                    </div>

                    {/* Mode Indicator Pills */}
                    <div className="flex items-center gap-2.5">
                        <button
                            onClick={() => setScanMode('food')}
                            className={`h-1.5 rounded-full transition-all duration-300 ${scanMode === 'food'
                                ? 'w-6 bg-[var(--primary)] shadow-[0_0_12px_var(--primary-glow)]'
                                : 'w-1.5 bg-white/25 hover:bg-white/40'
                                }`}
                            aria-label="Food scan mode"
                            aria-pressed={scanMode === 'food'}
                        />
                        <button
                            onClick={() => setScanMode('barcode')}
                            className={`h-1.5 rounded-full transition-all duration-300 ${scanMode === 'barcode'
                                ? 'w-6 bg-[var(--secondary)] shadow-[0_0_12px_var(--secondary-glow)]'
                                : 'w-1.5 bg-white/25 hover:bg-white/40'
                                }`}
                            aria-label="Barcode scan mode"
                            aria-pressed={scanMode === 'barcode'}
                        />
                    </div>
                </div>
            </div>
        </div>
    );
}
