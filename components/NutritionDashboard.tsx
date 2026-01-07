'use client';

import React from 'react';
import { Doughnut } from 'react-chartjs-2';
import { Chart as ChartJS, ArcElement, Tooltip, Legend } from 'chart.js';
import { Activity, Flame, Wheat, Droplets, Beef, TrendingUp } from 'lucide-react';

ChartJS.register(ArcElement, Tooltip, Legend);

interface NutritionData {
    calories: number;
    protein: number;
    carbs: number;
    fat: number;
    name?: string;
}

interface MacroItemProps {
    icon: React.ReactNode;
    label: string;
    value: number;
    color: string;
    colorClass: string;
    delay: number;
    maxValue?: number;
}

function MacroItem({ icon, label, value, color, colorClass, delay, maxValue = 50 }: MacroItemProps) {
    const percentage = Math.min((value / maxValue) * 100, 100);

    return (
        <div className="group" style={{ animationDelay: `${delay}ms` }}>
            <div className="flex justify-between items-center mb-2">
                <div className="flex items-center gap-2.5">
                    <div className={`p-1.5 rounded-lg ${colorClass} transition-transform group-hover:scale-110`}>
                        {icon}
                    </div>
                    <span className="text-sm font-medium text-white/80">{label}</span>
                </div>
                <span className={`text-sm font-bold text-white tabular-nums transition-colors ${colorClass.replace('bg-', 'group-hover:text-').replace('/15', '')}`}>
                    {value}g
                </span>
            </div>
            <div className="progress-bar">
                <div
                    className="progress-fill"
                    style={{
                        width: `${percentage}%`,
                        background: `linear-gradient(90deg, ${color} 0%, ${color}cc 100%)`,
                        boxShadow: `0 0 12px ${color}60`
                    }}
                />
            </div>
        </div>
    );
}

export default function NutritionDashboard({ data }: { data: NutritionData }) {
    const chartData = {
        labels: ['Protein', 'Carbs', 'Fat'],
        datasets: [
            {
                data: [data.protein, data.carbs, data.fat],
                backgroundColor: [
                    'rgba(34, 197, 94, 0.85)',  // Emerald
                    'rgba(6, 182, 212, 0.85)',   // Cyan
                    'rgba(239, 68, 68, 0.85)',   // Red
                ],
                borderColor: [
                    'rgba(34, 197, 94, 1)',
                    'rgba(6, 182, 212, 1)',
                    'rgba(239, 68, 68, 1)',
                ],
                borderWidth: 0,
                hoverOffset: 6,
                spacing: 2,
            },
        ],
    };

    const options = {
        cutout: '72%',
        responsive: true,
        maintainAspectRatio: true,
        plugins: {
            legend: { display: false },
            tooltip: { enabled: false }
        },
        animation: {
            animateScale: true,
            animateRotate: true,
            duration: 800,
            easing: 'easeOutQuart' as const
        }
    };

    const dailyGoalPercentage = Math.round((data.calories / 2000) * 100);
    const isHighCalorie = dailyGoalPercentage > 25;

    return (
        <div className="glass rounded-3xl p-6 animate-slide-up">
            {/* Header Section */}
            <div className="flex items-start justify-between mb-6">
                <div className="flex items-center gap-3">
                    <div className="p-2.5 rounded-xl bg-gradient-to-br from-[var(--primary)]/20 to-[var(--secondary)]/20">
                        <Activity className="w-5 h-5 text-[var(--primary-light)]" />
                    </div>
                    <div>
                        <h3 className="text-lg font-bold text-white tracking-tight">
                            {data.name ? (
                                <span className="capitalize">{data.name}</span>
                            ) : (
                                'Nutrition Facts'
                            )}
                        </h3>
                        <p className="text-[11px] text-white/40 font-medium tracking-widest uppercase mt-0.5">
                            Per Serving Estimate
                        </p>
                    </div>
                </div>

                {/* Calorie Badge */}
                <div className="text-right">
                    <div className="inline-flex flex-col items-end">
                        <span className="text-3xl font-bold gradient-text-primary tracking-tight">
                            {data.calories}
                        </span>
                        <span className="text-[10px] font-bold text-white/40 tracking-widest uppercase">
                            Calories
                        </span>
                    </div>
                </div>
            </div>

            {/* Main Content - Chart & Macros */}
            <div className="flex gap-6 items-center">
                {/* Chart Section */}
                <div className="relative w-28 h-28 flex-shrink-0">
                    {/* Background ring */}
                    <div className="absolute inset-0 rounded-full border border-white/5" />

                    {/* Chart */}
                    <Doughnut data={chartData} options={options} />

                    {/* Center content */}
                    <div className="absolute inset-0 flex items-center justify-center flex-col pointer-events-none">
                        <div className="relative">
                            <Flame className="w-6 h-6 text-orange-400 animate-float" />
                            <div className="absolute inset-0 bg-orange-400/30 blur-lg rounded-full" />
                        </div>
                        <span className="text-[9px] text-white/30 font-medium tracking-wider uppercase mt-1">
                            Energy
                        </span>
                    </div>
                </div>

                {/* Macros List */}
                <div className="flex-1 space-y-4">
                    <MacroItem
                        icon={<Beef className="w-3.5 h-3.5 text-emerald-400" />}
                        label="Protein"
                        value={data.protein}
                        color="#22c55e"
                        colorClass="bg-emerald-500/15"
                        delay={0}
                    />
                    <MacroItem
                        icon={<Wheat className="w-3.5 h-3.5 text-cyan-400" />}
                        label="Carbs"
                        value={data.carbs}
                        color="#06b6d4"
                        colorClass="bg-cyan-500/15"
                        delay={100}
                    />
                    <MacroItem
                        icon={<Droplets className="w-3.5 h-3.5 text-red-400" />}
                        label="Fat"
                        value={data.fat}
                        color="#ef4444"
                        colorClass="bg-red-500/15"
                        delay={200}
                    />
                </div>
            </div>

            {/* Footer - Daily Goal Progress */}
            <div className="mt-6 pt-5 border-t border-white/5">
                <div className="flex items-center justify-between mb-3">
                    <div className="flex items-center gap-2">
                        <TrendingUp className="w-3.5 h-3.5 text-white/40" />
                        <span className="text-xs font-medium text-white/50 tracking-wide">
                            Daily Goal Progress
                        </span>
                    </div>
                    <span className={`text-sm font-bold tabular-nums ${isHighCalorie ? 'text-orange-400' : 'text-[var(--primary-light)]'
                        }`}>
                        {dailyGoalPercentage}%
                    </span>
                </div>

                {/* Progress bar */}
                <div className="h-2 rounded-full bg-white/5 overflow-hidden border border-white/5">
                    <div
                        className="h-full rounded-full transition-all duration-1000 ease-out"
                        style={{
                            width: `${Math.min(dailyGoalPercentage, 100)}%`,
                            background: isHighCalorie
                                ? 'linear-gradient(90deg, #f59e0b 0%, #ef4444 100%)'
                                : 'linear-gradient(90deg, var(--primary) 0%, var(--secondary) 100%)',
                            boxShadow: isHighCalorie
                                ? '0 0 16px rgba(245, 158, 11, 0.4)'
                                : '0 0 16px var(--primary-glow)'
                        }}
                    />
                </div>

                {/* Contextual hint */}
                <p className="text-[10px] text-white/30 mt-2 text-center">
                    Based on 2,000 calorie daily diet
                </p>
            </div>
        </div>
    );
}
