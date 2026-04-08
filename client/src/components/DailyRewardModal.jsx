import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Gift, CheckCircle2, Lock, Clock, Flame, CalendarRange, Coins } from 'lucide-react';
import api from '../api';

const REWARD_MAP = [
    { day: 1, amount: 50000 },
    { day: 2, amount: 75000 },
    { day: 3, amount: 100000 },
    { day: 4, amount: 100000 },
    { day: 5, amount: 150000 },
    { day: 6, amount: 150000 },
    { day: 7, amount: 250000 }, // Week 1

    { day: 8, amount: 150000 },
    { day: 9, amount: 165000 },
    { day: 10, amount: 180000 },
    { day: 11, amount: 195000 },
    { day: 12, amount: 210000 },
    { day: 13, amount: 225000 },
    { day: 14, amount: 500000 }, // Week 2

    { day: 15, amount: 300000 },
    { day: 16, amount: 320000 },
    { day: 17, amount: 340000 },
    { day: 18, amount: 360000 },
    { day: 19, amount: 380000 },
    { day: 20, amount: 400000 },
    { day: 21, amount: 1000000 }, // Week 3

    { day: 22, amount: 500000 },
    { day: 23, amount: 550000 },
    { day: 24, amount: 600000 },
    { day: 25, amount: 650000 },
    { day: 26, amount: 700000 },
    { day: 27, amount: 750000 },
    { day: 28, amount: 2500000, isMax: true } // Week 4
];

const formatMoney = (val) => "$" + (val >= 1000000 ? (val / 1000000).toFixed(1) + "M" : (val / 1000) + "k");

const DailyRewardModal = ({ isOpen, onClose, club, setClub }) => {
    const [timeLeftMs, setTimeLeftMs] = useState(0);
    const [statusText, setStatusText] = useState("");
    const [canClaim, setCanClaim] = useState(false);
    const [claiming, setClaiming] = useState(false);
    const [alertMessage, setAlertMessage] = useState(null);
    const [isStrikeLost, setIsStrikeLost] = useState(false);

    useEffect(() => {
        if (!isOpen || !club) return;

        const updateTimer = () => {
            const now = new Date().getTime();
            let lastClaim = club.lastDailyRewardAt ? new Date(club.lastDailyRewardAt).getTime() : 0;

            // If never claimed
            if (lastClaim === 0) {
                setCanClaim(true);
                setStatusText("Ready to Claim!");
                setIsStrikeLost(false);
                setTimeLeftMs(0);
                return;
            }

            const msSinceClaim = now - lastClaim;
            const msIn24h = 24 * 60 * 60 * 1000;
            const msIn48h = 48 * 60 * 60 * 1000;

            if (msSinceClaim < msIn24h) {
                // Cannot claim yet
                setCanClaim(false);
                setIsStrikeLost(false);
                const waitMs = msIn24h - msSinceClaim;
                setTimeLeftMs(waitMs);

                const h = Math.floor(waitMs / (1000 * 60 * 60));
                const m = Math.floor((waitMs % (1000 * 60 * 60)) / (1000 * 60));
                const s = Math.floor((waitMs % (1000 * 60)) / 1000);
                setStatusText(`${h}h ${m}m ${s}s until next reward`);
            } else if (msSinceClaim > msIn48h) {
                // Streak lost
                setCanClaim(true);
                setIsStrikeLost(true);
                setTimeLeftMs(0);
                setStatusText("Streak lost. Let's start over!");
            } else {
                // Ready to claim
                setCanClaim(true);
                setIsStrikeLost(false);
                setTimeLeftMs(0);

                const msLeftToSaveStreak = msIn48h - msSinceClaim;
                const h = Math.floor(msLeftToSaveStreak / (1000 * 60 * 60));
                setStatusText(`Ready! (Streak ends in ${h}h)`);
            }
        };

        updateTimer();
        const interval = setInterval(updateTimer, 1000);
        return () => clearInterval(interval);
    }, [isOpen, club, club?.lastDailyRewardAt]);

    const handleClaim = async () => {
        if (!canClaim) return;
        setClaiming(true);
        setAlertMessage(null);
        try {
            const res = await api.post('/club/daily-reward');
            setAlertMessage({ type: 'success', text: res.data.message });
            setClub(prev => ({
                ...prev,
                balance: res.data.newBalance,
                dailyRewardStreak: res.data.streak,
                lastDailyRewardAt: new Date().toISOString() // optimistic strict update for frontend
            }));
            setTimeout(() => setAlertMessage(null), 4000);
        } catch (err) {
            setAlertMessage({ type: 'error', text: err.response?.data?.error || 'Failed to claim.' });
        } finally {
            setClaiming(false);
        }
    };

    if (!isOpen) return null;

    const currentStreak = club?.dailyRewardStreak || 0;
    const pendingDay = isStrikeLost ? 1 : Math.min(currentStreak + 1, 28);

    return (
        <AnimatePresence>
            <motion.div
                initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                className="fixed inset-0 z-50 flex items-center justify-center p-4"
                style={{ background: 'rgba(15, 23, 42, 0.85)', backdropFilter: 'blur(8px)' }}
            >
                <div className="absolute inset-0" onClick={onClose} />
                <motion.div
                    initial={{ y: 50, scale: 0.95 }} animate={{ y: 0, scale: 1 }}
                    className="relative w-full max-w-5xl rounded-2xl overflow-hidden shadow-2xl border flex flex-col max-h-[90vh]"
                    style={{ background: '#1e293b', borderColor: '#334155' }}
                >
                    {/* Header */}
                    <div className="p-6 border-b flex justify-between items-center shrink-0 bg-gradient-to-r from-slate-900 to-slate-800" style={{ borderColor: '#334155' }}>
                        <div className="flex items-center gap-4">
                            <div className="w-12 h-12 rounded-xl flex items-center justify-center bg-yellow-500/20 shadow-[0_0_15px_rgba(234,179,8,0.3)]">
                                <Gift size={26} className="text-yellow-500" />
                            </div>
                            <div>
                                <h2 className="text-2xl font-bold text-slate-100 flex items-center gap-2">
                                    Season Rewards
                                    <span className="text-sm px-2 py-0.5 rounded-md font-bold bg-orange-500/20 text-orange-400 border border-orange-500/30">
                                        <Flame size={14} className="inline mr-1 -mt-0.5" />
                                        Streak: {currentStreak}
                                    </span>
                                </h2>
                                <p className="text-sm text-slate-400 mt-1 flex items-center gap-1">
                                    <CalendarRange size={14} /> Log in daily to build your streak and earn massive club funds!
                                </p>
                            </div>
                        </div>
                        <button onClick={onClose} className="p-2 rounded-lg hover:bg-slate-800 text-slate-400 hover:text-slate-200 transition-colors">
                            <X size={24} />
                        </button>
                    </div>

                    {/* Timeline Grid */}
                    <div className="p-4 sm:p-6 overflow-y-auto" style={{ background: 'linear-gradient(180deg, #1e293b 0%, #0f172a 100%)' }}>
                        <div className="grid grid-cols-4 sm:grid-cols-7 gap-2 sm:gap-3">
                            {REWARD_MAP.map((reward) => {
                                const isClaimed = reward.day <= currentStreak && !isStrikeLost;
                                const isCurrent = reward.day === pendingDay;
                                const isLocked = reward.day > pendingDay || isStrikeLost && reward.day !== 1;
                                const isMilestone = reward.day % 7 === 0;

                                let boxStyle = "border-slate-700 bg-slate-800/50"; // default locked
                                let iconColor = "text-slate-500";
                                let textColor = "text-slate-500";
                                let subTitle = "Locked";

                                if (isClaimed) {
                                    boxStyle = "border-green-500/50 bg-green-500/10";
                                    iconColor = "text-green-400";
                                    textColor = "text-green-400 font-medium";
                                    subTitle = "Claimed";
                                } else if (isCurrent) {
                                    if (canClaim) {
                                        boxStyle = "border-yellow-400 bg-yellow-500/20 shadow-[0_0_20px_rgba(234,179,8,0.2)]";
                                        iconColor = "text-yellow-400";
                                        textColor = "text-yellow-400 font-bold";
                                        subTitle = "Ready";
                                    } else {
                                        boxStyle = "border-blue-500/50 bg-blue-500/10";
                                        iconColor = "text-blue-400";
                                        textColor = "text-blue-400 font-bold";
                                        subTitle = "Next Unlock";
                                    }
                                }

                                if (reward.isMax) {
                                    if (currentStreak >= 15 && !canClaim) {
                                        boxStyle = "border-yellow-500 bg-yellow-500/20";
                                        subTitle = "Maxed Out";
                                        iconColor = "text-yellow-400";
                                        textColor = "text-yellow-400 font-bold";
                                    } else if (currentStreak >= 15 && canClaim) {
                                        boxStyle = "border-purple-500 shadow-[0_0_20px_rgba(168,85,247,0.4)] bg-purple-500/20";
                                        subTitle = "Ready";
                                        iconColor = "text-purple-400";
                                        textColor = "text-purple-400 font-bold";
                                    }
                                }

                                return (
                                    <div key={reward.day} className={`relative rounded-xl border p-3 md:p-4 flex flex-col items-center justify-center gap-2 transition-all ${boxStyle} ${isCurrent && canClaim ? 'scale-105 z-10' : ''}`}>
                                        <div className="absolute top-2 left-2 text-[10px] font-bold opacity-60">Day {reward.day}{reward.isMax ? '+' : ''}</div>

                                        <div className="mt-3">
                                            {isClaimed ? (
                                                <CheckCircle2 size={32} className={`mb-1 ${iconColor}`} />
                                            ) : isLocked ? (
                                                <Lock size={32} className={`mb-1 ${iconColor} opacity-50`} />
                                            ) : (
                                                <Coins size={32} className={`mb-1 ${iconColor} ${canClaim ? 'animate-bounce' : ''}`} />
                                            )}
                                        </div>

                                        <p className={`text-lg md:text-xl tracking-tight leading-none ${textColor}`}>
                                            {formatMoney(reward.amount)}
                                        </p>
                                        <p className="text-[11px] uppercase tracking-wider font-semibold opacity-70" style={{ color: "inherit" }}>
                                            {subTitle}
                                        </p>
                                    </div>
                                );
                            })}
                        </div>
                    </div>

                    {/* Footer / Claim Section */}
                    <div className="p-6 bg-slate-900 border-t border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-4">
                        <div className="flex items-center gap-3">
                            <div className={`w-12 h-12 rounded-full flex items-center justify-center ${canClaim ? 'bg-green-500/20' : 'bg-slate-800'}`}>
                                <Clock size={24} className={canClaim ? 'text-green-500' : 'text-slate-400'} />
                            </div>
                            <div>
                                <h3 className="font-bold text-slate-200">
                                    {canClaim ? 'Reward is ready!' : 'Next Reward Locked'}
                                </h3>
                                <p className={`text-sm font-mono mt-0.5 ${canClaim ? (isStrikeLost ? 'text-red-400' : 'text-green-400') : 'text-blue-400'}`}>
                                    {statusText}
                                </p>
                            </div>
                        </div>

                        <div className="flex flex-col items-center sm:items-end">
                            <button
                                onClick={handleClaim}
                                disabled={!canClaim || claiming}
                                className={`px-8 py-3 rounded-xl font-bold text-lg transition-all shadow-lg
                                    ${!canClaim || claiming
                                        ? 'bg-slate-800 text-slate-500 cursor-not-allowed shadow-none'
                                        : 'bg-yellow-500 hover:bg-yellow-400 text-yellow-950 hover:scale-105 active:scale-95 shadow-[0_0_20px_rgba(234,179,8,0.4)]'
                                    }`}
                            >
                                {claiming ? 'Claiming...' : 'Claim Reward'}
                            </button>
                        </div>
                    </div>
                </motion.div>

                {/* Toast Alert within Modal */}
                <AnimatePresence>
                    {alertMessage && (
                        <motion.div
                            initial={{ opacity: 0, y: 50 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 20 }}
                            className={`absolute bottom-8 px-6 py-4 rounded-xl shadow-2xl font-bold border
                                ${alertMessage.type === 'success' ? 'bg-green-500/20 text-green-400 border-green-500/50 backdrop-blur-md' : 'bg-red-500/20 text-red-400 border-red-500/50 backdrop-blur-md'}`
                            }
                        >
                            {alertMessage.text}
                        </motion.div>
                    )}
                </AnimatePresence>
            </motion.div>
        </AnimatePresence>
    );
};

export default DailyRewardModal;