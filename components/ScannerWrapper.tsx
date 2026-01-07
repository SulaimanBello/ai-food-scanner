'use client';

import dynamic from "next/dynamic";
import { Camera, Sparkles } from "lucide-react";
import React from "react";

// Dynamically import CameraScanner with SSR disabled
// This is required because TensorFlow.js TFLite only works in browser
const CameraScanner = dynamic(() => import("./CameraScanner"), {
    ssr: false,
    loading: () => <LoadingScreen />,
});

function LoadingScreen() {
    return (
        <div className="min-h-screen bg-[var(--background)] flex flex-col items-center justify-center p-8">
            {/* Animated background gradient */}
            <div className="absolute inset-0 overflow-hidden pointer-events-none">
                <div className="absolute top-1/4 left-1/4 w-96 h-96 bg-[var(--primary)]/10 rounded-full blur-3xl animate-pulse-soft" />
                <div className="absolute bottom-1/4 right-1/4 w-72 h-72 bg-[var(--secondary)]/10 rounded-full blur-3xl animate-pulse-soft" style={{ animationDelay: '1s' }} />
            </div>

            {/* Content */}
            <div className="relative z-10 flex flex-col items-center text-center space-y-8">
                {/* Logo/Icon */}
                <div className="relative">
                    {/* Glow effect */}
                    <div className="absolute inset-0 bg-[var(--primary)]/20 rounded-3xl blur-xl animate-pulse-glow" />

                    {/* Icon container */}
                    <div className="relative glass rounded-3xl p-6">
                        <div className="relative">
                            <Camera className="w-12 h-12 text-[var(--primary-light)]" />
                            <Sparkles className="absolute -top-1 -right-1 w-4 h-4 text-[var(--secondary-light)] animate-float" />
                        </div>
                    </div>
                </div>

                {/* Text */}
                <div className="space-y-3">
                    <h1 className="text-2xl font-bold gradient-text tracking-tight">
                        NutriScan AI
                    </h1>
                    <p className="text-sm text-white/50 max-w-xs">
                        Preparing your AI-powered food scanner...
                    </p>
                </div>

                {/* Loading indicator */}
                <div className="flex items-center gap-3">
                    {/* Animated dots */}
                    <div className="flex items-center gap-1.5">
                        {[0, 1, 2].map((i) => (
                            <div
                                key={i}
                                className="w-2 h-2 rounded-full bg-[var(--primary)]"
                                style={{
                                    animation: 'pulse-soft 1s ease-in-out infinite',
                                    animationDelay: `${i * 0.15}s`
                                }}
                            />
                        ))}
                    </div>
                    <span className="text-xs text-white/40 font-medium tracking-wide">
                        Loading AI Model
                    </span>
                </div>

                {/* Progress bar */}
                <div className="w-48 h-1 rounded-full bg-white/5 overflow-hidden">
                    <div className="h-full bg-gradient-to-r from-[var(--primary)] via-[var(--secondary)] to-[var(--primary)] rounded-full shimmer"
                        style={{ backgroundSize: '200% 100%' }} />
                </div>
            </div>
        </div>
    );
}

export default function ScannerWrapper() {
    return <CameraScanner />;
}
