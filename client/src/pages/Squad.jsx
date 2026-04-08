import { useEffect, useState } from 'react';
import api from '../api';
import { motion, AnimatePresence } from 'framer-motion';
import { Users, Star, Zap, Target, Shield, Footprints, Crosshair, ArrowUpDown, ChevronDown, ChevronUp, BarChart3, DollarSign, Trash2 } from 'lucide-react';
import { useLocale } from '../context/LocaleContext';
import { flag } from '../utils/flags';
import CollapsibleInfo from '../components/CollapsibleInfo';

const POS_POSITIONS = ['GK', 'DEF', 'MID', 'ATT'];
const POSITIONS = POS_POSITIONS;
const POS_COLORS = { GK: '#f59e0b', DEF: '#3b82f6', MID: '#22c55e', ATT: '#ef4444' };

const STAT_ICONS = { strength: Zap, speed: Footprints, shooting: Target, passing: ArrowUpDown, defending: Shield, goalkeeping: Crosshair };
const STAT_LABELS = { strength: 'STR', speed: 'SPD', shooting: 'SHO', passing: 'PAS', defending: 'DEF', goalkeeping: 'GK' };

const getStatLevel = (v) => v >= 80 ? 'high' : v >= 60 ? 'mid' : v >= 40 ? 'low' : 'very-low';

const PlayerCard = ({ player, delay, onRelease, squadSize, isInLineup }) => {
    const { t } = useLocale();
    const [expanded, setExpanded] = useState(false);
    const [confirming, setConfirming] = useState(false);
    const [releasing, setReleasing] = useState(false);
    const stats = ['strength', 'speed', 'shooting', 'passing', 'defending', 'goalkeeping'];
    const posKey = player.position?.toLowerCase();
    const moraleColor = (player.morale ?? 50) >= 60 ? '#4ade80' : (player.morale ?? 50) >= 40 ? '#fbbf24' : '#f87171';
    const formColor = (player.form ?? 50) >= 60 ? '#4ade80' : (player.form ?? 50) >= 40 ? '#fbbf24' : '#f87171';

    const refund = player.value ? Math.floor(player.value / 4) : 0;
    const canRelease = squadSize > 11;

    const handleRelease = async () => {
        if (!confirming) { setConfirming(true); return; }
        setReleasing(true);
        try {
            await onRelease(player.id);
        } catch {
            setReleasing(false);
            setConfirming(false);
        }
    };

    return (
        <motion.div initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} transition={{ delay, duration: 0.3 }}
            className="card overflow-hidden">
            {/* Top section */}
            <div className="p-4 cursor-pointer" onClick={() => setExpanded(!expanded)}>
                <div className="flex items-center gap-3">
                    <div className="w-12 h-12 rounded-xl flex items-center justify-center text-lg font-black"
                        style={{ background: `${POS_COLORS[player.position] || '#64748b'}22`, color: POS_COLORS[player.position] || '#64748b', border: `1px solid ${POS_COLORS[player.position] || '#64748b'}33` }}>
                        {player.overall}
                    </div>
                    <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-1.5">
                            <p className="font-bold text-sm truncate" style={{ color: '#f1f5f9' }}>{player.firstName} {player.lastName}</p>
                            {isInLineup && (
                                <span className="text-[9px] font-black px-1.5 py-0.5 rounded shrink-0"
                                    style={{ background: '#22c55e22', color: '#4ade80', border: '1px solid #22c55e44' }}>XI</span>
                            )}
                        </div>
                        <div className="flex items-center gap-2 mt-0.5">
                            <span className={`pos-${posKey}`}>{player.position}</span>
                            <span className="text-xs" style={{ color: '#64748b' }}>{flag(player.nationality)} {player.nationality}</span>
                            <span className="text-xs" style={{ color: '#64748b' }}>{player.age}y</span>
                        </div>
                    </div>
                    {expanded ?
                        <ChevronUp size={16} style={{ color: '#475569' }} /> :
                        <ChevronDown size={16} style={{ color: '#475569' }} />
                    }
                </div>
                {/* Info row */}
                <div className="flex items-center gap-2 mt-3 pt-3" style={{ borderTop: '1px solid #1e293b22' }}>
                    {player.value && (
                        <span className="text-xs font-semibold px-2 py-0.5 rounded-md" style={{ background: '#f59e0b15', color: '#fbbf24' }}>
                            ${player.value >= 1000000 ? (player.value / 1000000).toFixed(1) + 'M' : (player.value / 1000).toFixed(0) + 'K'}
                        </span>
                    )}
                    <span className="text-[10px] px-1.5 py-0.5 rounded-md" style={{ background: moraleColor + '15', color: moraleColor }}>
                        MRL {player.morale ?? 50}
                    </span>
                    <span className="text-[10px] px-1.5 py-0.5 rounded-md" style={{ background: formColor + '15', color: formColor }}>
                        FRM {player.form ?? 50}
                    </span>
                    {player.injuredMatches > 0 && (
                        <span className="text-[10px] px-1.5 py-0.5 rounded-md font-semibold" style={{ background: '#ef444422', color: '#f87171' }}>
                            🩹 {player.injuredMatches}m
                        </span>
                    )}
                    {player.suspendedMatches > 0 && (
                        <span className="text-[10px] px-1.5 py-0.5 rounded-md font-semibold" style={{ background: '#f97316222', color: '#fb923c' }}>
                            🚫 {player.suspendedMatches}m
                        </span>
                    )}
                    {player.yellowCards > 0 && player.yellowCards % 4 === 3 && (
                        <span className="text-[10px] px-1.5 py-0.5 rounded-md font-semibold" style={{ background: '#eab30822', color: '#fbbf24' }}>
                            ⚠️ {player.yellowCards % 4 + 1}/4
                        </span>
                    )}
                    <span className="text-[10px] px-1.5 py-0.5 rounded-md ml-auto" style={{ background: '#22c55e15', color: '#4ade80' }}>
                        XP {player.xp}
                    </span>
                </div>
            </div>
            <AnimatePresence>
                {expanded && (
                    <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.2 }} className="overflow-hidden">
                        <div className="px-4 pb-4 pt-1 space-y-2" style={{ borderTop: '1px solid #1e293b' }}>
                            {stats.map(stat => {
                                const Icon = STAT_ICONS[stat];
                                const val = player[stat];
                                return (
                                    <div key={stat} className="flex items-center gap-2">
                                        <Icon size={12} style={{ color: '#64748b' }} />
                                        <span className="text-xs w-8 font-medium" style={{ color: '#94a3b8' }}>{STAT_LABELS[stat]}</span>
                                        <div className="stat-bar-track flex-1">
                                            <div className={`stat-bar-fill ${getStatLevel(val)}`} style={{ width: `${val}%` }} />
                                        </div>
                                        <span className="text-xs font-bold w-6 text-right" style={{ color: '#e2e8f0' }}>{val}</span>
                                    </div>
                                );
                            })}
                        </div>
                        {/* Release button */}
                        <div className="px-4 pb-4 pt-2" style={{ borderTop: '1px solid #1e293b' }}>
                            {confirming ? (
                                <div className="flex items-center gap-2">
                                    <button onClick={handleRelease} disabled={releasing || !canRelease}
                                        className="flex-1 py-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-colors disabled:opacity-40"
                                        style={{ background: '#ef444422', color: '#f87171', border: '1px solid #ef444433' }}>
                                        {releasing ? <div className="w-3 h-3 border-2 border-red-400/30 border-t-red-400 rounded-full animate-spin" /> :
                                            <><Trash2 size={12} /> {t.squad.confirmRelease} (+${refund.toLocaleString()})</>}
                                    </button>
                                    <button onClick={() => setConfirming(false)}
                                        className="px-3 py-2 rounded-lg text-xs font-medium transition-colors"
                                        style={{ background: '#1e293b', color: '#94a3b8' }}>
                                        {t.squad.cancelRelease}
                                    </button>
                                </div>
                            ) : (
                                <button onClick={handleRelease} disabled={!canRelease}
                                    className="w-full py-2 rounded-lg text-xs font-medium flex items-center justify-center gap-1.5 transition-colors disabled:opacity-30"
                                    style={{ background: '#ef444411', color: '#f8717188', border: '1px solid #ef444418' }}>
                                    <Trash2 size={12} /> {t.squad.releaseBtn}
                                </button>
                            )}
                            {!canRelease && (
                                <p className="text-[10px] text-center mt-1.5" style={{ color: '#f87171' }}>{t.squad.cannotRelease}</p>
                            )}
                            {isInLineup && canRelease && (
                                <p className="text-[10px] text-center mt-1.5" style={{ color: '#f59e0b' }}>⚠ {t.squad.inStartingXI}</p>
                            )}
                        </div>
                    </motion.div>
                )}
            </AnimatePresence>
        </motion.div>
    );
};

const Squad = () => {
    const { t } = useLocale();
    const [players, setPlayers] = useState([]);
    const [lineup, setLineup] = useState(new Set());
    const [loading, setLoading] = useState(true);
    const [sortBy, setSortBy] = useState('overall');
    const [view, setView] = useState('position');
    const [feedback, setFeedback] = useState(null);

    const fetchSquad = async () => {
        try {
            const squadRes = await api.get('/club/squad');
            setPlayers(squadRes.data);
            const clubRes = await api.get('/club');
            if (clubRes.data.lineupJson) {
                try { setLineup(new Set(JSON.parse(clubRes.data.lineupJson))); } catch { }
            }
        } catch (err) { console.error(err); }
        finally { setLoading(false); }
    };
    useEffect(() => { fetchSquad(); }, []);

    const releasePlayer = async (playerId) => {
        try {
            const res = await api.post('/club/release', { playerId });
            setFeedback({ type: 'success', msg: res.data.message });
            setPlayers(prev => prev.filter(p => p.id !== playerId));
            setLineup(prev => { const n = new Set(prev); n.delete(playerId); return n; });
            window.dispatchEvent(new Event('balance-update'));
            setTimeout(() => setFeedback(null), 4000);
        } catch (e) {
            const errorMsg = e.response?.data?.error || t.squad.releaseFailed;
            setFeedback({ type: 'error', msg: errorMsg });
            setTimeout(() => setFeedback(null), 4000);
            throw e;
        }
    };

    if (loading) return (
        <div className="flex items-center justify-center" style={{ minHeight: '60vh' }}>
            <div className="w-8 h-8 border-2 rounded-full animate-spin" style={{ borderColor: '#1e293b', borderTopColor: '#22c55e' }} />
        </div>
    );

    const sorted = [...players].sort((a, b) => b[sortBy] - a[sortBy]);
    const grouped = POSITIONS.reduce((acc, pos) => {
        acc[pos] = sorted.filter(p => p.position === pos);
        return acc;
    }, {});

    const avgOverall = players.length > 0 ? Math.round(players.reduce((s, p) => s + p.overall, 0) / players.length) : 0;
    const squadValue = players.reduce((s, p) => s + (p.value || 0), 0);

    return (
        <div className="max-w-5xl mx-auto p-3 sm:p-6 space-y-4 sm:space-y-6">
            {/* Header */}
            <motion.div initial={{ opacity: 0, y: -20 }} animate={{ opacity: 1, y: 0 }} className="flex items-center justify-between flex-wrap gap-4">
                <div className="flex items-center gap-3">
                    <Users size={22} style={{ color: '#4ade80' }} />
                    <div>
                        <h1 className="text-xl font-bold" style={{ color: '#f1f5f9' }}>{t.squad.title}</h1>
                        <p className="text-xs" style={{ color: '#64748b' }}>{players.length} {t.squad.players}</p>
                    </div>
                </div>
                <div className="flex items-center gap-3">
                    <div className="card px-3 py-2 flex items-center gap-2">
                        <BarChart3 size={14} style={{ color: '#64748b' }} />
                        <span className="text-xs" style={{ color: '#94a3b8' }}>{t.squad.avgOvr}</span>
                        <span className="text-sm font-bold" style={{ color: '#4ade80' }}>{avgOverall}</span>
                    </div>
                    <div className="card px-3 py-2 flex items-center gap-2">
                        <DollarSign size={14} style={{ color: '#64748b' }} />
                        <span className="text-xs" style={{ color: '#94a3b8' }}>{t.squad.totalValue}</span>
                        <span className="text-sm font-bold" style={{ color: '#f59e0b' }}>${squadValue >= 1000000 ? (squadValue / 1000000).toFixed(1) + 'M' : (squadValue / 1000).toFixed(0) + 'K'}</span>
                    </div>
                    <select value={sortBy} onChange={e => setSortBy(e.target.value)}
                        className="input-dark text-xs py-2 px-3" style={{ minWidth: '130px' }}>
                        <optgroup label={t.squad.sortGroupRating}>
                            <option value="overall">{t.squad.sortBy}: Overall</option>
                        </optgroup>
                        <optgroup label={t.squad.sortGroupStats}>
                            <option value="strength">{t.squad.sortBy}: Strength</option>
                            <option value="speed">{t.squad.sortBy}: Speed</option>
                            <option value="shooting">{t.squad.sortBy}: Shooting</option>
                            <option value="passing">{t.squad.sortBy}: Passing</option>
                            <option value="defending">{t.squad.sortBy}: Defending</option>
                            <option value="goalkeeping">{t.squad.sortBy}: GK</option>
                        </optgroup>
                        <optgroup label={t.squad.sortGroupCondition}>
                            <option value="morale">{t.squad.sortBy}: Morale</option>
                            <option value="form">{t.squad.sortBy}: Form</option>
                            <option value="xp">{t.squad.sortBy}: XP</option>
                        </optgroup>
                        <optgroup label={t.squad.sortGroupInfo}>
                            <option value="value">{t.squad.sortBy}: Value</option>
                            <option value="age">{t.squad.sortBy}: Age ↑</option>
                        </optgroup>
                    </select>
                    <div className="flex rounded-lg overflow-hidden" style={{ border: '1px solid #1e293b' }}>
                        <button onClick={() => setView('position')} className="px-3 py-1.5 text-xs font-medium transition-colors"
                            style={{ background: view === 'position' ? '#15803d' : 'transparent', color: view === 'position' ? '#fff' : '#94a3b8' }}>
                            {t.squad.byPosition}
                        </button>
                        <button onClick={() => setView('all')} className="px-3 py-1.5 text-xs font-medium transition-colors"
                            style={{ background: view === 'all' ? '#15803d' : 'transparent', color: view === 'all' ? '#fff' : '#94a3b8' }}>
                            {t.squad.all}
                        </button>
                    </div>
                </div>
            </motion.div>

            <CollapsibleInfo title={t.squad.aboutTitle} icon={Users}>
                <p>{t.squad.aboutP1}</p>
                <p className="mt-1"><strong style={{ color: '#e2e8f0' }}>{t.squad.aboutP2}</strong></p>
                <p className="mt-1">{t.squad.aboutP3}</p>
            </CollapsibleInfo>

            {feedback && (
                <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }}
                    className="p-3 rounded-lg text-sm flex items-center gap-2"
                    style={feedback.type === 'error'
                        ? { background: '#ef444415', color: '#f87171', border: '1px solid #ef444433' }
                        : { background: '#22c55e15', color: '#4ade80', border: '1px solid #22c55e33' }}>
                    {feedback.msg}
                </motion.div>
            )}

            {/* Position View */}
            {view === 'position' ? (
                POSITIONS.map(pos => (
                    grouped[pos].length > 0 && (
                        <div key={pos}>
                            <div className="flex items-center gap-2 mb-3">
                                <div className="w-3 h-3 rounded-full" style={{ background: POS_COLORS[pos] }} />
                                <h2 className="text-sm font-semibold" style={{ color: '#e2e8f0' }}>{t.squad.posLabels[pos]}</h2>
                                <span className="text-xs" style={{ color: '#64748b' }}>({grouped[pos].length})</span>
                            </div>
                            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3 items-start">
                                {grouped[pos].map((p, i) => <PlayerCard key={p.id} player={p} delay={i * 0.05} onRelease={releasePlayer} squadSize={players.length} isInLineup={lineup.has(p.id)} />)}
                            </div>
                        </div>
                    )
                ))
            ) : (
                <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3 items-start">
                    {sorted.map((p, i) => <PlayerCard key={p.id} player={p} delay={i * 0.03} onRelease={releasePlayer} squadSize={players.length} isInLineup={lineup.has(p.id)} />)}
                </div>
            )}
        </div>
    );
};

export default Squad;
