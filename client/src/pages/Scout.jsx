import { useState, useRef, useEffect, useMemo } from 'react';
import api from '../api';
import { motion, AnimatePresence } from 'framer-motion';
import { createPortal } from 'react-dom';
import { Search, UserPlus, Zap, Target, Shield, Footprints, Crosshair, ArrowUpDown, AlertCircle, Check, Package, Hand, ShieldHalf, Waypoints, Flame, Star, Crown } from 'lucide-react';
import { useLocale } from '../context/LocaleContext';
import CollapsibleInfo from '../components/CollapsibleInfo';
import { flag } from '../utils/flags';

const STAT_ICONS = { strength: Zap, speed: Footprints, shooting: Target, passing: ArrowUpDown, defending: Shield, goalkeeping: Crosshair };
const STAT_LABELS = { strength: 'STR', speed: 'SPD', shooting: 'SHO', passing: 'PAS', defending: 'DEF', goalkeeping: 'GK' };
const POS_COLORS = { GK: '#f59e0b', DEF: '#3b82f6', MID: '#22c55e', ATT: '#ef4444' };
const getStatLevel = (v) => v >= 80 ? 'high' : v >= 60 ? 'mid' : v >= 40 ? 'low' : 'very-low';

const RARITY = [
    { name: 'common', min: 0, max: 44, color: '#94a3b8', bg: '#94a3b822', border: '#94a3b844' },
    { name: 'uncommon', min: 45, max: 54, color: '#4ade80', bg: '#4ade8022', border: '#4ade8044' },
    { name: 'rare', min: 55, max: 64, color: '#60a5fa', bg: '#60a5fa22', border: '#60a5fa44' },
    { name: 'epic', min: 65, max: 74, color: '#a78bfa', bg: '#a78bfa22', border: '#a78bfa44' },
    { name: 'legendary', min: 75, max: 100, color: '#f59e0b', bg: '#f59e0b22', border: '#f59e0b44' },
];

function getRarity(ovr) {
    return RARITY.find(r => ovr >= r.min && ovr <= r.max) || RARITY[0];
}

const CARD_WIDTH = 120;
const CARD_GAP = 8;
const ITEM_SIZE = CARD_WIDTH + CARD_GAP;

const MiniCard = ({ player, highlight, hidden }) => {
    const { t } = useLocale();
    const rarity = getRarity(player.overall);
    const isLegendary = rarity.name === 'legendary';
    const masked = isLegendary && hidden;
    return (
        <div className="flex-shrink-0 rounded-xl p-3 flex flex-col items-center justify-center transition-all"
            style={{
                width: CARD_WIDTH, height: 140,
                background: masked ? 'linear-gradient(135deg, #1a1a2e, #0f0f1a)'
                    : highlight ? `linear-gradient(135deg, ${rarity.color}22, ${rarity.color}08)` : 'linear-gradient(135deg, #0f172a, #0b1120)',
                border: `2px solid ${masked ? '#f59e0b33' : highlight ? rarity.color : '#1e293b55'}`,
                boxShadow: masked ? '0 0 12px #f59e0b15' : highlight ? `0 0 24px ${rarity.color}55, inset 0 0 20px ${rarity.color}11` : 'none'
            }}>
            {masked ? (
                <>
                    <Crown size={24} style={{ color: '#f59e0b55' }} />
                    <span className="text-lg font-black mt-1" style={{ color: '#f59e0b44' }}>???</span>
                    <span className="text-[9px] font-bold mt-1 px-2 py-0.5 rounded-full" style={{ background: '#f59e0b11', color: '#f59e0b55', border: '1px solid #f59e0b22' }}>{t.scout.hidden}</span>
                </>
            ) : (
                <>
                    <span className="text-2xl font-black" style={{ color: rarity.color }}>{player.overall}</span>
                    <span className="text-[10px] font-bold mt-1 px-2 py-0.5 rounded-full" style={{ background: rarity.bg, color: rarity.color, border: `1px solid ${rarity.border}` }}>{t.scout.rarities[rarity.name]}</span>
                    <span className={`pos-${player.position?.toLowerCase()} mt-1.5`}>{player.position}</span>
                    <p className="text-[10px] mt-1 truncate w-full text-center" style={{ color: '#94a3b8' }}>{player.firstName} {player.lastName?.charAt(0)}.</p>
                </>
            )}
        </div>
    );
};

// Celebration particles for legendary reveals
const LegendaryCelebration = () => {
    const particles = useMemo(() => Array.from({ length: 40 }, (_, i) => ({
        id: i,
        x: Math.random() * 100,
        delay: Math.random() * 0.6,
        duration: 1.5 + Math.random() * 1.5,
        size: 3 + Math.random() * 5,
        color: ['#f59e0b', '#fbbf24', '#fde68a', '#ffffff'][Math.floor(Math.random() * 4)],
        drift: (Math.random() - 0.5) * 60,
    })), []);

    return createPortal(
        <div className="fixed inset-0 pointer-events-none z-[9999]" aria-hidden>
            {/* Golden flash */}
            <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: [0, 0.3, 0] }}
                transition={{ duration: 0.8 }}
                className="absolute inset-0"
                style={{ background: 'radial-gradient(circle, #f59e0b44 0%, transparent 70%)' }}
            />
            {/* Rising particles */}
            {particles.map(p => (
                <motion.div key={p.id}
                    initial={{ opacity: 0, y: '100vh', x: `${p.x}vw` }}
                    animate={{ opacity: [0, 1, 1, 0], y: '-20vh', x: `${p.x + p.drift / 100 * 100}vw` }}
                    transition={{ duration: p.duration, delay: p.delay, ease: 'easeOut' }}
                    className="absolute rounded-full"
                    style={{ width: p.size, height: p.size, background: p.color, boxShadow: `0 0 ${p.size * 2}px ${p.color}` }}
                />
            ))}
        </div>,
        document.body
    );
};

const Scout = () => {
    const [phase, setPhase] = useState('pick'); // pick | rolling | reveal | result
    const [positions, setPositions] = useState([]);
    const [resultPlayer, setResultPlayer] = useState(null);
    const [allCards, setAllCards] = useState([]);
    const [feedback, setFeedback] = useState(null);
    const [signing, setSigning] = useState(false);
    const [scrollX, setScrollX] = useState(0);
    const [showCelebration, setShowCelebration] = useState(false);
    const scrollRef = useRef(null);
    const animRef = useRef(null);
    const { t } = useLocale();

    const openCase = async () => {
        if (positions.length === 0) return;
        setFeedback(null);
        setScrollX(0);
        const position = positions[Math.floor(Math.random() * positions.length)];
        try {
            const r = await api.post('/scout/search', { position });
            const result = r.data.player;
            const decoys = r.data.decoys;

            const strip = [...decoys];
            const resultIndex = 27;
            strip[resultIndex] = result;
            for (let i = 0; i < 8; i++) strip.push(decoys[i % decoys.length]);

            setResultPlayer(result);
            setAllCards(strip);
            setPhase('rolling');
            window.dispatchEvent(new Event('balance-update'));
        } catch (err) {
            setFeedback({ type: 'error', msg: err.response?.data?.error || t.scout.scoutFailed });
            setPhase('pick');
        }
    };

    // Start animation AFTER React has rendered the cards into the DOM
    useEffect(() => {
        if (phase !== 'rolling' || allCards.length === 0) return;

        let raf1, raf2;
        // Double rAF guarantees the browser has painted and layout is stable
        raf1 = requestAnimationFrame(() => {
            raf2 = requestAnimationFrame(() => {
                const containerWidth = scrollRef.current?.offsetWidth || 400;
                const padding = 16;
                const resultIndex = 27;
                const targetX = resultIndex * ITEM_SIZE - containerWidth / 2 + CARD_WIDTH / 2 + padding;

                let start = null;
                const duration = 4000;
                const easeOutQuint = (t) => 1 - Math.pow(1 - t, 5);

                const animate = (timestamp) => {
                    if (!start) start = timestamp;
                    const elapsed = timestamp - start;
                    const progress = Math.min(elapsed / duration, 1);
                    const eased = easeOutQuint(progress);
                    setScrollX(targetX * eased);

                    if (progress < 1) {
                        animRef.current = requestAnimationFrame(animate);
                    } else {
                        const isLeg = getRarity(allCards[27]?.overall).name === 'legendary';
                        if (isLeg) {
                            setTimeout(() => setPhase('reveal'), 300);
                            setTimeout(() => {
                                setShowCelebration(true);
                                setPhase('result');
                            }, 1800);
                        } else {
                            setTimeout(() => setPhase('result'), 300);
                        }
                    }
                };
                animRef.current = requestAnimationFrame(animate);
            });
        });

        return () => {
            cancelAnimationFrame(raf1);
            cancelAnimationFrame(raf2);
            if (animRef.current) cancelAnimationFrame(animRef.current);
        };
    }, [phase, allCards]);

    const signPlayer = async () => {
        if (!resultPlayer?.offerId) return;
        setSigning(true);
        try {
            await api.post('/scout/sign', { offerId: resultPlayer.offerId });
            setFeedback({ type: 'success', msg: t.scout.playerJoined.replace('{name}', `${resultPlayer.firstName} ${resultPlayer.lastName}`) });
            setResultPlayer(null);
            setPhase('pick');
            window.dispatchEvent(new Event('balance-update'));
        } catch (err) {
            setFeedback({ type: 'error', msg: err.response?.data?.error || t.scout.signFailed });
        } finally { setSigning(false); }
    };

    const reset = () => {
        setPhase('pick');
        setResultPlayer(null);
        setAllCards([]);
        setScrollX(0);
        setShowCelebration(false);
    };

    const stats = ['strength', 'speed', 'shooting', 'passing', 'defending', 'goalkeeping'];
    const rarity = resultPlayer ? getRarity(resultPlayer.overall) : null;

    return (
        <div className="max-w-3xl mx-auto p-3 sm:p-6 space-y-4 sm:space-y-6">
            <motion.div initial={{ opacity: 0, y: -20 }} animate={{ opacity: 1, y: 0 }} className="flex items-center gap-4">
                <div className="w-11 h-11 rounded-xl flex items-center justify-center" style={{ background: '#f59e0b15', border: '1px solid #f59e0b33' }}>
                    <Package size={20} style={{ color: '#f59e0b' }} />
                </div>
                <div>
                    <h1 className="text-xl font-bold" style={{ color: '#f1f5f9' }}>{t.scout.title}</h1>
                    <p className="text-xs" style={{ color: '#64748b' }}>{t.scout.subtitle}</p>
                </div>
            </motion.div>

            {feedback && (
                <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }}
                    className="p-3 rounded-lg text-sm flex items-center gap-2"
                    style={{
                        background: feedback.type === 'success' ? '#22c55e15' : '#ef444415',
                        color: feedback.type === 'success' ? '#4ade80' : '#f87171',
                        border: `1px solid ${feedback.type === 'success' ? '#22c55e33' : '#ef444433'}`
                    }}>
                    {feedback.type === 'success' ? <Check size={16} /> : <AlertCircle size={16} />}
                    {feedback.msg}
                </motion.div>
            )}

            <CollapsibleInfo title={t.scout.aboutTitle} icon={Search}>
                <p>{t.scout.aboutP1}</p>
                <p className="mt-1">{t.scout.aboutP2}</p>
                <p className="mt-1">{t.scout.aboutP3}</p>
            </CollapsibleInfo>

            {/* Position Picker */}
            {phase === 'pick' && (
                <motion.div initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} className="card p-6 space-y-5">
                    <h3 className="text-sm font-semibold text-center" style={{ color: '#e2e8f0' }}>{t.scout.selectPositions}</h3>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                        {[
                            { id: 'GK', label: t.scout.posNames.GK, icon: Hand, color: POS_COLORS.GK },
                            { id: 'DEF', label: t.scout.posNames.DEF, icon: ShieldHalf, color: POS_COLORS.DEF },
                            { id: 'MID', label: t.scout.posNames.MID, icon: Waypoints, color: POS_COLORS.MID },
                            { id: 'ATT', label: t.scout.posNames.ATT, icon: Flame, color: POS_COLORS.ATT },
                        ].map(opt => {
                            const selected = positions.includes(opt.id);
                            const Icon = opt.icon;
                            return (
                                <button key={opt.id}
                                    onClick={() => setPositions(prev => prev.includes(opt.id) ? prev.filter(p => p !== opt.id) : [...prev, opt.id])}
                                    className="relative p-4 rounded-xl text-center transition-all"
                                    style={{
                                        background: selected ? `linear-gradient(135deg, ${opt.color}18, ${opt.color}06)` : '#0f172a',
                                        border: `2px solid ${selected ? opt.color : '#1e293b'}`,
                                        color: selected ? opt.color : '#475569',
                                        boxShadow: selected ? `0 0 15px ${opt.color}22` : 'none'
                                    }}>
                                    {selected && (
                                        <div className="absolute top-1.5 right-1.5 w-4 h-4 rounded-full flex items-center justify-center" style={{ background: opt.color }}>
                                            <Check size={10} style={{ color: '#0f172a' }} strokeWidth={3} />
                                        </div>
                                    )}
                                    <Icon size={22} className="mx-auto" />
                                    <span className="text-xs font-bold block mt-2">{opt.id}</span>
                                    <span className="text-[10px] block mt-0.5" style={{ color: selected ? `${opt.color}aa` : '#475569' }}>{opt.label}</span>
                                </button>
                            );
                        })}
                    </div>

                    <div className="pt-2">
                        <button onClick={openCase} disabled={positions.length === 0}
                            className="btn-primary w-full py-3 flex items-center justify-center gap-2 text-sm font-bold disabled:opacity-40 disabled:cursor-not-allowed">
                            <Package size={16} /> {t.scout.openCase}
                        </button>
                        {positions.length === 0 && (
                            <p className="text-[10px] text-center mt-2" style={{ color: '#64748b' }}>{t.scout.selectAtLeastOne}</p>
                        )}
                    </div>

                    {/* Rarity guide */}
                    <div className="flex items-center justify-center gap-3 flex-wrap pt-1">
                        {RARITY.map(r => (
                            <span key={r.name} className="text-[10px] px-2 py-0.5 rounded-full font-medium"
                                style={{ background: r.bg, color: r.color, border: `1px solid ${r.border}` }}>
                                {t.scout.rarities[r.name]}
                            </span>
                        ))}
                    </div>
                </motion.div>
            )}

            {/* Rolling Animation */}
            {(phase === 'rolling' || phase === 'reveal') && allCards.length > 0 && (
                <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="card overflow-hidden relative"
                    style={{ border: '1px solid #f59e0b22' }}>
                    {/* Edge fades */}
                    <div className="absolute top-0 bottom-0 left-0 w-20 z-20 pointer-events-none" style={{ background: 'linear-gradient(to right, #0b1120, transparent)' }} />
                    <div className="absolute top-0 bottom-0 right-0 w-20 z-20 pointer-events-none" style={{ background: 'linear-gradient(to left, #0b1120, transparent)' }} />
                    {/* Center indicator */}
                    <div className="absolute top-0 bottom-0 left-1/2 -translate-x-px w-0.5 z-30" style={{ background: '#f59e0b' }} />
                    <div className="absolute top-0 left-1/2 -translate-x-2 z-30">
                        <div className="w-4 h-4 rotate-45" style={{ background: '#f59e0b', marginTop: -4 }} />
                    </div>

                    <div ref={scrollRef} className="overflow-hidden py-6 px-4" style={{ height: 180 }}>
                        <div className="flex gap-2 transition-none" style={{ transform: `translateX(-${scrollX}px)` }}>
                            {allCards.map((card, i) => (
                                <MiniCard key={i} player={card} highlight={phase === 'reveal' && i === 27} hidden={phase === 'rolling'} />
                            ))}
                        </div>
                    </div>
                </motion.div>
            )}

            {/* Result Card */}
            {phase === 'result' && resultPlayer && (
                <motion.div initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} transition={{ type: 'spring', bounce: 0.4 }}
                    className="card overflow-hidden" style={{ border: `2px solid ${rarity.color}`, boxShadow: `0 0 30px ${rarity.color}33` }}>
                    <div className="p-6 text-center" style={{ background: `linear-gradient(135deg, ${rarity.color}15, transparent)` }}>
                        <motion.div initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ delay: 0.2, type: 'spring' }}
                            className="w-20 h-20 mx-auto rounded-2xl flex items-center justify-center text-3xl font-black mb-3"
                            style={{ background: rarity.bg, color: rarity.color, border: `2px solid ${rarity.border}` }}>
                            {resultPlayer.overall}
                        </motion.div>
                        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.3 }}>
                            <span className="text-xs px-3 py-1 rounded-full font-bold" style={{ background: rarity.bg, color: rarity.color, border: `1px solid ${rarity.border}` }}>
                                {t.scout.rarities[rarity.name]}
                            </span>
                        </motion.div>
                        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.4 }}>
                            <h2 className="text-lg font-bold mt-3" style={{ color: '#f1f5f9' }}>
                                {resultPlayer.firstName} {resultPlayer.lastName}
                            </h2>
                            <div className="flex items-center justify-center gap-2 mt-1">
                                <span className={`pos-${resultPlayer.position?.toLowerCase()}`}>{resultPlayer.position}</span>
                                <span className="text-xs" style={{ color: '#64748b' }}>{flag(resultPlayer.nationality)} {resultPlayer.nationality} · {resultPlayer.age}y</span>
                                {resultPlayer.value && <span className="text-xs font-medium" style={{ color: '#4ade80' }}>${resultPlayer.value.toLocaleString()}</span>}
                            </div>
                        </motion.div>
                    </div>
                    <div className="p-5 space-y-2.5" style={{ borderTop: `1px solid ${rarity.border}` }}>
                        {stats.map((stat, i) => {
                            const Icon = STAT_ICONS[stat];
                            const val = resultPlayer[stat];
                            return (
                                <motion.div key={stat} initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }}
                                    transition={{ delay: 0.5 + i * 0.05 }} className="flex items-center gap-2">
                                    <Icon size={13} style={{ color: '#64748b' }} />
                                    <span className="text-xs w-8 font-medium" style={{ color: '#94a3b8' }}>{STAT_LABELS[stat]}</span>
                                    <div className="stat-bar-track flex-1">
                                        <div className={`stat-bar-fill ${getStatLevel(val)}`} style={{ width: `${val}%` }} />
                                    </div>
                                    <span className="text-xs font-bold w-6 text-right" style={{ color: '#e2e8f0' }}>{val}</span>
                                </motion.div>
                            );
                        })}
                    </div>
                    <div className="p-5 flex gap-3" style={{ borderTop: `1px solid ${rarity.border}` }}>
                        <button onClick={signPlayer} disabled={signing}
                            className="btn-primary flex-1 py-2.5 flex items-center justify-center gap-2">
                            {signing ? <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" /> :
                                <><UserPlus size={14} /> {t.scout.signPlayer}</>}
                        </button>
                        <button onClick={reset} className="btn-secondary px-4 py-2.5 flex items-center gap-2">
                            <Package size={14} /> {t.scout.openAnother}
                        </button>
                    </div>
                </motion.div>
            )}

            {showCelebration && <LegendaryCelebration />}
        </div>
    );
};

export default Scout;
