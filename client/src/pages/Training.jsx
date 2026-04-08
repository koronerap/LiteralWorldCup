import { useEffect, useState } from 'react';
import api from '../api';
import { motion } from 'framer-motion';
import { Dumbbell, Zap, Footprints, Target, ArrowUpDown, Shield, Crosshair, Check, AlertCircle, TrendingUp, Sparkles, Users, Battery } from 'lucide-react';
import { useLocale } from '../context/LocaleContext';
import { flag } from '../utils/flags';
import CollapsibleInfo from '../components/CollapsibleInfo';

const STATS = [
    { key: 'strength', short: 'STR', icon: Zap, color: '#ef4444' },
    { key: 'speed', short: 'SPD', icon: Footprints, color: '#3b82f6' },
    { key: 'shooting', short: 'SHO', icon: Target, color: '#f59e0b' },
    { key: 'passing', short: 'PAS', icon: ArrowUpDown, color: '#22c55e' },
    { key: 'defending', short: 'DEF', icon: Shield, color: '#8b5cf6' },
    { key: 'goalkeeping', short: 'GK', icon: Crosshair, color: '#06b6d4' },
];

const POS_COLORS = { GK: '#f59e0b', DEF: '#3b82f6', MID: '#22c55e', ATT: '#ef4444' };
const TRAINING_TARGETS = {
    GK: { goalkeeping: 99, strength: 80, passing: 72, speed: 62, defending: 45, shooting: 25 },
    DEF: { defending: 99, strength: 88, speed: 80, passing: 74, shooting: 50, goalkeeping: 20 },
    MID: { passing: 99, speed: 86, shooting: 82, defending: 76, strength: 78, goalkeeping: 20 },
    ATT: { shooting: 99, speed: 90, passing: 82, strength: 78, defending: 45, goalkeeping: 20 },
};

const getRecommendedStat = (player) => {
    const targets = TRAINING_TARGETS[player.position] || TRAINING_TARGETS.MID;
    let bestStat = 'passing';
    let bestGap = -Infinity;
    for (const { key } of STATS) {
        if ((player[key] ?? 0) >= 99) continue;
        const gap = (targets[key] ?? 70) - (player[key] ?? 0);
        if (gap > bestGap) { bestGap = gap; bestStat = key; }
    }
    return bestStat;
};

const PlayerTrainingRow = ({ player, onTrain, trainingKey, index, t }) => {
    const canTrain = player.xp >= 10;
    const recommendedStat = getRecommendedStat(player);
    const recommendedMeta = STATS.find(s => s.key === recommendedStat) || STATS[0];
    const trainableStats = STATS.filter(({ key }) => (player[key] ?? 0) < 99);
    const posTargets = TRAINING_TARGETS[player.position] || TRAINING_TARGETS.MID;
    const displayStats = STATS
        .filter(s => (posTargets[s.key] ?? 0) >= 30)
        .sort((a, b) => (posTargets[b.key] ?? 0) - (posTargets[a.key] ?? 0))
        .slice(0, 4);
    const posColor = POS_COLORS[player.position] || '#94a3b8';

    return (
        <motion.div
            initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
            transition={{ delay: Math.min(index * 0.025, 0.4) }}
            className="card overflow-hidden"
            style={{ borderLeftColor: posColor + '88', borderLeftWidth: '3px' }}>
            <div className="p-4">

                {/* ── TOP: overall + player info + Train Best ── */}
                <div className="flex items-start gap-3">
                    <div className="w-11 h-11 rounded-full flex items-center justify-center text-sm font-black shrink-0"
                        style={{ background: `${posColor}1a`, color: posColor, border: `2px solid ${posColor}44` }}>
                        {player.overall}
                    </div>

                    <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-bold text-sm leading-snug" style={{ color: '#f1f5f9' }}>
                                {player.firstName} {player.lastName}
                            </span>
                            <span className={`pos-${player.position?.toLowerCase()}`}>{player.position}</span>
                        </div>
                        <p className="text-[11px] mt-0.5" style={{ color: '#64748b' }}>
                            {flag(player.nationality)} {player.nationality} · {player.age}y
                        </p>
                        {/* XP progress bar */}
                        <div className="flex items-center gap-2 mt-1.5">
                            <div className="w-16 h-1.5 rounded-full overflow-hidden" style={{ background: '#1e293b' }}>
                                <div className="h-full rounded-full transition-all duration-500"
                                    style={{
                                        width: `${Math.min(100, (player.xp / 10) * 100)}%`,
                                        background: canTrain
                                            ? 'linear-gradient(90deg, #22c55e, #4ade80)'
                                            : 'linear-gradient(90deg, #f59e0b, #fbbf24)',
                                    }} />
                            </div>
                            <span className="text-[10px] font-bold tabular-nums"
                                style={{ color: canTrain ? '#4ade80' : '#fbbf24' }}>
                                {player.xp} XP
                            </span>
                            {!canTrain && <span className="text-[10px]" style={{ color: '#64748b' }}>/10</span>}
                        </div>
                    </div>

                    {/* Train Best — primary CTA */}
                    <button
                        onClick={() => onTrain(player.id, recommendedStat)}
                        disabled={!canTrain || trainingKey === `${player.id}-${recommendedStat}` || player[recommendedStat] >= 99}
                        className="shrink-0 flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold transition-all disabled:opacity-35"
                        style={{
                            background: canTrain
                                ? `linear-gradient(135deg, ${recommendedMeta.color}33, ${recommendedMeta.color}1a)`
                                : '#1e293b',
                            color: canTrain ? recommendedMeta.color : '#475569',
                            border: `1px solid ${canTrain ? recommendedMeta.color + '55' : '#334155'}`,
                            boxShadow: canTrain ? `0 2px 10px ${recommendedMeta.color}20` : 'none',
                        }}>
                        {trainingKey === `${player.id}-${recommendedStat}` ? (
                            <div className="w-3 h-3 border-2 rounded-full animate-spin"
                                style={{ borderColor: recommendedMeta.color + '44', borderTopColor: recommendedMeta.color }} />
                        ) : (
                            <TrendingUp size={13} />
                        )}
                        {t.training.trainBest}
                    </button>
                </div>

                {/* ── MIDDLE: Position-relevant stat bars (2×2) ── */}
                <div className="mt-3.5 grid grid-cols-2 gap-x-6 gap-y-2">
                    {displayStats.map(({ key, color, short }) => {
                        const val = player[key] ?? 0;
                        const isRec = key === recommendedStat;
                        return (
                            <div key={key} className="flex items-center gap-2">
                                <span className="text-[10px] w-7 font-semibold text-right shrink-0"
                                    style={{ color: isRec ? color : '#3d5068' }}>
                                    {short}
                                </span>
                                <div className="flex-1 h-1.5 rounded-full overflow-hidden" style={{ background: '#0f172a' }}>
                                    <div className="h-full rounded-full transition-all duration-500"
                                        style={{
                                            width: `${val}%`,
                                            background: isRec
                                                ? `linear-gradient(90deg, ${color}88, ${color})`
                                                : 'linear-gradient(90deg, #1e293b, #2d3f55)',
                                        }} />
                                </div>
                                <span className="text-[10px] w-5 font-bold tabular-nums"
                                    style={{ color: isRec ? color : '#3d5068' }}>
                                    {val}
                                </span>
                            </div>
                        );
                    })}
                </div>

                {/* ── BOTTOM: Manual stat chips ── */}
                <div className="mt-3 pt-3 flex items-center gap-1.5 flex-wrap"
                    style={{ borderTop: '1px solid #0f172a' }}>
                    {trainableStats.map(({ key, short, color }) => {
                        const isTraining = trainingKey === `${player.id}-${key}`;
                        const isRec = key === recommendedStat;
                        return (
                            <button key={key}
                                onClick={() => onTrain(player.id, key)}
                                disabled={!canTrain || isTraining}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold transition-all disabled:opacity-35"
                                style={{
                                    background: isRec ? `${color}18` : '#0f172a',
                                    color: isRec ? color : '#475569',
                                    border: `1px solid ${isRec ? color + '44' : '#1e293b'}`,
                                }}>
                                {isTraining && (
                                    <div className="w-2 h-2 border-[1.5px] rounded-full animate-spin"
                                        style={{ borderColor: color + '44', borderTopColor: color }} />
                                )}
                                {short}
                                <span style={{ color: isRec ? `${color}99` : '#2d3f55' }}>{player[key]}</span>
                            </button>
                        );
                    })}
                    {trainableStats.length === 0 && (
                        <span className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-md"
                            style={{ background: '#0f172a', color: '#4ade80', border: '1px solid #22c55e33' }}>
                            <Check size={10} />
                            {t.training.max}
                        </span>
                    )}
                </div>
            </div>
        </motion.div>
    );
};

const Training = () => {
    const { t } = useLocale();
    const [players, setPlayers] = useState([]);
    const [loading, setLoading] = useState(true);
    const [trainingKey, setTrainingKey] = useState(null);
    const [feedback, setFeedback] = useState(null);
    const [filter, setFilter] = useState('ALL');
    const [sortBy, setSortBy] = useState('trainable');
    const [autoTraining, setAutoTraining] = useState(false);
    const [showAutoConfirm, setShowAutoConfirm] = useState(false);

    useEffect(() => {
        api.get('/club/squad').then(r => { setPlayers(r.data); setLoading(false); }).catch(() => setLoading(false));
    }, []);

    const trainPlayer = async (playerId, stat) => {
        const key = `${playerId}-${stat}`;
        setTrainingKey(key);
        setFeedback(null);
        try {
            const r = await api.post('/training/train', { playerId, stat });
            setPlayers(prev => prev.map(p => p.id === playerId ? r.data.player : p));
            setFeedback({ type: 'success', msg: r.data.message });
            setTimeout(() => setFeedback(null), 3000);
        } catch (err) {
            setFeedback({ type: 'error', msg: err.response?.data?.error || 'Training failed' });
        } finally {
            setTrainingKey(null);
        }
    };

    const autoTrainAll = async () => {
        setAutoTraining(true);
        setFeedback(null);
        try {
            const r = await api.post('/training/auto-train-all');
            setPlayers(r.data.players);
            setFeedback({ type: 'success', msg: r.data.message });
            setTimeout(() => setFeedback(null), 4000);
        } catch (err) {
            setFeedback({ type: 'error', msg: err.response?.data?.error || 'Auto training failed' });
        } finally {
            setAutoTraining(false);
            setShowAutoConfirm(false);
        }
    };

    if (loading) return (
        <div className="flex items-center justify-center" style={{ minHeight: '60vh' }}>
            <div className="w-8 h-8 border-2 rounded-full animate-spin" style={{ borderColor: '#1e293b', borderTopColor: '#22c55e' }} />
        </div>
    );

    const trainableCount = players.filter(p => p.xp >= 10).length;
    const totalXp = players.reduce((sum, p) => sum + (p.xp || 0), 0);
    const positions = ['ALL', 'GK', 'DEF', 'MID', 'ATT'];
    const positionCounts = players.reduce((acc, p) => { acc[p.position] = (acc[p.position] || 0) + 1; return acc; }, {});

    const filtered = filter === 'ALL' ? players : players.filter(p => p.position === filter);
    const sorted = [...filtered].sort((a, b) => {
        if (sortBy === 'xp') return b.xp - a.xp;
        if (sortBy === 'trainable') {
            const diff = (b.xp >= 10 ? 1 : 0) - (a.xp >= 10 ? 1 : 0);
            if (diff !== 0) return diff;
        }
        return b.overall - a.overall;
    });

    const SORT_OPTIONS = [
        { key: 'trainable', label: 'Ready first' },
        { key: 'overall', label: 'OVR ↓' },
        { key: 'xp', label: 'XP ↓' },
    ];

    return (
        <div className="max-w-3xl mx-auto p-4 sm:p-6 space-y-5">

            {/* ── HEADER ── */}
            <motion.div initial={{ opacity: 0, y: -20 }} animate={{ opacity: 1, y: 0 }}>
                <div className="flex items-center justify-between gap-3 flex-wrap">
                    <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
                            style={{ background: '#22c55e15', border: '1px solid #22c55e33' }}>
                            <Dumbbell size={18} style={{ color: '#4ade80' }} />
                        </div>
                        <div>
                            <h1 className="text-lg font-bold leading-tight" style={{ color: '#f1f5f9' }}>{t.training.title}</h1>
                            <p className="text-[11px]" style={{ color: '#64748b' }}>{t.training.subtitle}</p>
                        </div>
                    </div>
                    <button onClick={() => setShowAutoConfirm(true)} disabled={autoTraining}
                        className="flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition-all disabled:opacity-40"
                        style={{ background: '#22c55e1a', color: '#4ade80', border: '1px solid #22c55e44' }}>
                        {autoTraining
                            ? <div className="w-3.5 h-3.5 border-2 rounded-full animate-spin" style={{ borderColor: '#4ade8044', borderTopColor: '#4ade80' }} />
                            : <Sparkles size={14} />}
                        {t.training.autoTrainAll}
                    </button>
                </div>

                {/* Summary pills */}
                <div className="flex items-center gap-2 mt-3 flex-wrap">
                    <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium"
                        style={{ background: '#1e293b', color: '#94a3b8', border: '1px solid #334155' }}>
                        <Users size={12} />
                        {players.length} {t.common.players}
                    </div>
                    <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium"
                        style={{
                            background: trainableCount > 0 ? '#22c55e15' : '#1e293b',
                            color: trainableCount > 0 ? '#4ade80' : '#64748b',
                            border: `1px solid ${trainableCount > 0 ? '#22c55e33' : '#334155'}`,
                        }}>
                        <Battery size={12} />
                        {trainableCount} ready
                    </div>
                    <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium"
                        style={{ background: '#1e293b', color: '#64748b', border: '1px solid #334155' }}>
                        <Zap size={12} />
                        {totalXp} XP total
                    </div>
                </div>
            </motion.div>

            <CollapsibleInfo title={t.training.howItWorks} icon={Dumbbell} color="#22c55e">
                <p>{t.training.howItWorksDesc}</p>
                <p>{t.training.costInfo}</p>
            </CollapsibleInfo>

            {/* Feedback */}
            {feedback && (
                <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }}
                    className="p-3 rounded-xl text-sm flex items-center gap-2"
                    style={{
                        background: feedback.type === 'success' ? '#22c55e15' : '#ef444415',
                        color: feedback.type === 'success' ? '#4ade80' : '#f87171',
                        border: `1px solid ${feedback.type === 'success' ? '#22c55e33' : '#ef444433'}`,
                    }}>
                    {feedback.type === 'success' ? <Check size={15} /> : <AlertCircle size={15} />}
                    {feedback.msg}
                </motion.div>
            )}

            {/* ── FILTER + SORT ROW ── */}
            <div className="flex items-center gap-2 flex-wrap">
                <div className="flex gap-1 flex-wrap">
                    {positions.map(pos => {
                        const count = pos === 'ALL' ? players.length : (positionCounts[pos] || 0);
                        const isActive = filter === pos;
                        const color = pos === 'ALL' ? '#22c55e' : POS_COLORS[pos];
                        return (
                            <button key={pos} onClick={() => setFilter(pos)}
                                className="px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-all"
                                style={{
                                    background: isActive ? `${color}22` : '#111827',
                                    color: isActive ? color : '#475569',
                                    border: `1px solid ${isActive ? color + '55' : '#1e293b'}`,
                                }}>
                                {pos}
                                <span className="ml-1 opacity-60 tabular-nums">{count}</span>
                            </button>
                        );
                    })}
                </div>
                <div className="ml-auto flex gap-1">
                    {SORT_OPTIONS.map(opt => (
                        <button key={opt.key} onClick={() => setSortBy(opt.key)}
                            className="px-2.5 py-1.5 rounded-lg text-[11px] font-medium transition-all"
                            style={{
                                background: sortBy === opt.key ? '#1e293b' : 'transparent',
                                color: sortBy === opt.key ? '#94a3b8' : '#475569',
                                border: `1px solid ${sortBy === opt.key ? '#334155' : 'transparent'}`,
                            }}>
                            {opt.label}
                        </button>
                    ))}
                </div>
            </div>

            {/* ── PLAYER LIST ── */}
            <div className="space-y-3">
                {sorted.map((player, i) => (
                    <PlayerTrainingRow key={player.id} player={player} onTrain={trainPlayer}
                        trainingKey={trainingKey} index={i} t={t} />
                ))}
            </div>

            {/* ── AUTO TRAIN CONFIRM MODAL ── */}
            {showAutoConfirm && (
                <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}
                    className="fixed inset-0 z-50 flex items-center justify-center p-4"
                    style={{ background: 'rgba(0,0,0,0.75)', backdropFilter: 'blur(6px)' }}
                    onClick={() => !autoTraining && setShowAutoConfirm(false)}>
                    <motion.div initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}
                        className="card p-6 w-full max-w-sm" onClick={e => e.stopPropagation()}>
                        <div className="w-12 h-12 rounded-2xl flex items-center justify-center mx-auto mb-4"
                            style={{ background: '#22c55e15', border: '1px solid #22c55e33' }}>
                            <Sparkles size={22} style={{ color: '#4ade80' }} />
                        </div>
                        <h3 className="text-base font-bold text-center mb-2" style={{ color: '#f1f5f9' }}>{t.training.autoTrainAll}</h3>
                        <p className="text-sm text-center mb-5" style={{ color: '#94a3b8' }}>{t.training.autoTrainConfirm}</p>
                        <div className="flex gap-3">
                            <button onClick={() => setShowAutoConfirm(false)} disabled={autoTraining}
                                className="flex-1 py-2.5 rounded-xl text-sm font-semibold"
                                style={{ background: '#1e293b', color: '#94a3b8', border: '1px solid #334155' }}>
                                {t.common.cancel}
                            </button>
                            <button onClick={autoTrainAll} disabled={autoTraining}
                                className="flex-1 py-2.5 rounded-xl text-sm font-bold transition-all"
                                style={{ background: 'linear-gradient(135deg, #15803d, #166534)', color: '#fff', border: '1px solid #22c55e44' }}>
                                {autoTraining
                                    ? <div className="w-4 h-4 border-2 rounded-full animate-spin mx-auto" style={{ borderColor: '#ffffff44', borderTopColor: '#fff' }} />
                                    : t.common.confirm}
                            </button>
                        </div>
                    </motion.div>
                </motion.div>
            )}
        </div>
    );
};

export default Training;
