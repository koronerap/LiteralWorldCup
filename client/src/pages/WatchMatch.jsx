import { useEffect, useState, useRef } from 'react';
import { useParams, Link } from 'react-router-dom';
import { io } from 'socket.io-client';
import { motion, AnimatePresence } from 'framer-motion';
import { Radio, Trophy, AlertCircle, Clock, Shield, CornerDownRight, UserMinus, UserPlus, Crosshair, Flag, Ban, Heart, Timer, Gavel, Copy, Check, Swords, Flame, Eye, Globe, RotateCcw, CircleDot, Star } from 'lucide-react';
import { useLocale } from '../context/LocaleContext';
import api from '../api';

const API_URL = import.meta.env.VITE_API_URL || (import.meta.env.PROD ? '/api' : 'http://localhost:5000/api');
const FULL_TIME_SECONDS = 90 * 60;
const SPEED = FULL_TIME_SECONDS / (10 * 60); // 9x — 90 game-min in 10 real-min

const eventConfig = {
    GOAL: { icon: Trophy, color: '#4ade80' },
    YELLOW_CARD: { icon: AlertCircle, color: '#fbbf24' },
    SECOND_YELLOW_RED: { icon: Gavel, color: '#f97316' },
    RED_CARD: { icon: AlertCircle, color: '#ef4444' },
    SAVE: { icon: Shield, color: '#60a5fa' },
    CORNER: { icon: CornerDownRight, color: '#a78bfa' },
    FOUL: { icon: Ban, color: '#fb923c' },
    OFFSIDE: { icon: Flag, color: '#94a3b8' },
    PENALTY_MISS: { icon: Crosshair, color: '#f87171' },
    INJURY: { icon: Heart, color: '#ef4444' },
    HALF_TIME: { icon: Clock, color: '#94a3b8' },
    SUBSTITUTION: { icon: UserPlus, color: '#22d3ee' },
    TACKLE: { icon: UserMinus, color: '#34d399' },
    OWN_GOAL: { icon: RotateCcw, color: '#f87171' },
    WOODWORK: { icon: CircleDot, color: '#a78bfa' },
    PENALTY_SHOOTOUT: { icon: Star, color: '#fbbf24' },
};

const POS_COLORS = { GK: '#f59e0b', DEF: '#3b82f6', MID: '#22c55e', ATT: '#ef4444' };

export default function WatchMatch() {
    const { matchId } = useParams();
    const { t, locale, setLocale } = useLocale();
    const [data, setData] = useState(null);
    const [myClubId, setMyClubId] = useState(null);
    const [error, setError] = useState(null);
    const [copied, setCopied] = useState(false);
    const seenEventsRef = useRef(0);
    const [clockNow, setClockNow] = useState(Date.now());
    const [clockAnchor, setClockAnchor] = useState(null);
    const passivePinged = useRef(false);
    const [boostSending, setBoostSending] = useState(false);
    const stoppedRef = useRef(false);

    const isMyMatch = data && myClubId && (data.homeClub?.id === myClubId || data.awayClub?.id === myClubId);
    const myTeam = data?.homeClub?.id === myClubId ? 'home' : 'away';
    const opTeam = myTeam === 'home' ? 'away' : 'home';
    const myBoostMin = data?.activeBoosts?.[myTeam];
    const opBoostMin = data?.activeBoosts?.[opTeam];
    const currentMin = data?.gameMinute ?? 0;
    const isMyBoostActive = myBoostMin !== undefined && currentMin < myBoostMin + 5;
    const isOpBoostActive = opBoostMin !== undefined && currentMin < opBoostMin + 5;
    const myBoostRemaining = isMyBoostActive ? Math.max(0, 5 - (currentMin - myBoostMin)) : 0;
    const opBoostRemaining = isOpBoostActive ? Math.max(0, 5 - (currentMin - opBoostMin)) : 0;
    const canBoost = isMyMatch && data?.status === 'LIVE' && !isMyBoostActive && !boostSending;
    const opPassiveActive = !!data?.passiveBoosts?.[opTeam];
    const myPassiveActive = !!data?.passiveBoosts?.[myTeam];

    useEffect(() => {
        if (!isMyMatch || data?.status !== 'LIVE') return;
        if (!passivePinged.current) {
            passivePinged.current = true;
            fetch(`${API_URL}/match/${matchId}/live-boost`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${localStorage.getItem('token')}` },
                body: JSON.stringify({ type: 'passive', gameMinute: data.gameMinute || 0 })
            }).catch(() => { });
        }
    }, [data?.status, data?.gameMinute, matchId, isMyMatch]);

    const handleBoost = async () => {
        if (!canBoost || boostSending) return;
        setBoostSending(true);
        try {
            await fetch(`${API_URL}/match/${matchId}/live-boost`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${localStorage.getItem('token')}` },
                body: JSON.stringify({ type: 'active', gameMinute: data.gameMinute || 0 })
            });
        } catch (e) { }
        finally { setBoostSending(false); }
    };


    const syncClock = (nextData) => {
        if (nextData?.status !== 'LIVE') {
            setClockAnchor(null);
            return;
        }

        const nextSeconds = ((nextData.gameMinute ?? 0) * 60) + (nextData.gameSecond ?? 0);
        setClockAnchor(prev => {
            const currentSeconds = prev
                ? Math.min(FULL_TIME_SECONDS, prev.baseSeconds + Math.floor((Date.now() - prev.syncedAt) / 1000 * SPEED))
                : 0;
            return {
                baseSeconds: Math.max(currentSeconds, nextSeconds),
                syncedAt: Date.now(),
            };
        });
    };

    useEffect(() => {
        const token = localStorage.getItem('token');
        if (token) {
            fetch(`${API_URL}/club`, { headers: { Authorization: `Bearer ${token}` } })
                .then(r => r.ok ? r.json() : null)
                .then(d => { if (d && d.id) setMyClubId(d.id); })
                .catch(() => { });
        }
    }, []);

    const fetchData = async () => {
        try {
            const res = await fetch(`${API_URL}/match/watch/${matchId}`);
            if (!res.ok) { setError(t.watch.title); return; }
            const json = await res.json();
            setData(json);
            syncClock(json);
            if (json.status === 'PLAYED') stoppedRef.current = true;
        } catch { setError('Network error.'); }
    };

    useEffect(() => {
        fetchData();
        const interval = setInterval(() => { if (!stoppedRef.current) fetchData(); }, 8000);

        const baseUrl = API_URL.replace('/api', '');
        const socket = io(baseUrl, { transports: ['websocket', 'polling'] });
        socket.on('live-match', (d) => {
            if (String(d.matchId) === String(matchId)) {
                setData(prev => {
                    if (!prev) return prev;
                    const nextData = {
                        ...prev,
                        status: d.finished ? 'PLAYED' : 'LIVE',
                        gameMinute: d.gameMinute,
                        gameSecond: d.gameSecond ?? 0,
                        homeScore: d.homeScore,
                        awayScore: d.awayScore,
                        events: d.events || prev.events || [],
                        activeBoosts: d.activeBoosts || prev.activeBoosts || {},
                        passiveBoosts: d.passiveBoosts || prev.passiveBoosts || {},
                    };
                    syncClock(nextData);
                    return nextData;
                });
                if (d.finished) stoppedRef.current = true;
            }
        });

        return () => { clearInterval(interval); socket.disconnect(); };
    }, [matchId]);

    const handleCopy = () => {
        navigator.clipboard.writeText(window.location.href).catch(() => { });
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
    };

    useEffect(() => {
        if (!clockAnchor) return undefined;
        setClockNow(Date.now());
        const interval = setInterval(() => setClockNow(Date.now()), 100);
        return () => clearInterval(interval);
    }, [clockAnchor]);

    if (error) return (
        <div className="min-h-screen flex items-center justify-center" style={{ background: '#060d1a' }}>
            <div className="text-center p-8">
                <Swords size={32} className="mx-auto mb-3" style={{ color: '#475569' }} />
                <p style={{ color: '#94a3b8' }}>{error}</p>
                <Link to="/login" className="mt-4 inline-block text-xs px-4 py-2 rounded-lg" style={{ background: '#1e293b', color: '#94a3b8' }}>Sign in</Link>
            </div>
        </div>
    );

    if (!data) return (
        <div className="min-h-screen flex items-center justify-center" style={{ background: '#060d1a' }}>
            <div className="w-8 h-8 border-2 rounded-full animate-spin" style={{ borderColor: '#1e293b', borderTopColor: '#22c55e' }} />
        </div>
    );

    const isLive = data.status === 'LIVE';
    const isPlayed = data.status === 'PLAYED';
    const isScheduled = data.status === 'SCHEDULED';
    const events = data.events || [];
    const previousSeenCount = seenEventsRef.current;
    const liveTotalSeconds = clockAnchor
        ? Math.min(FULL_TIME_SECONDS, clockAnchor.baseSeconds + Math.floor((clockNow - clockAnchor.syncedAt) / 1000 * SPEED))
        : (((data.gameMinute ?? 0) * 60) + (data.gameSecond ?? 0));
    const liveMinute = Math.floor(liveTotalSeconds / 60);
    const liveSecond = liveTotalSeconds % 60;
    const progressPercent = Math.min(100, (liveTotalSeconds / FULL_TIME_SECONDS) * 100);

    if (events.length > seenEventsRef.current) seenEventsRef.current = events.length;

    return (
        <div className="h-[100dvh] flex flex-col overflow-hidden" style={{ background: '#060d1a', color: '#f1f5f9' }}>
            {/* Header bar */}
            <div className="px-4 py-3 shrink-0 flex items-center justify-between" style={{ background: '#0b1120', borderBottom: '1px solid #1e293b' }}>
                <div className="flex items-center gap-2">
                    <Swords size={16} style={{ color: '#22c55e' }} />
                    <span className="text-sm font-bold" style={{ color: '#f1f5f9' }}>Literal World Cup</span>
                </div>
                <div className="flex items-center gap-2">
                    {isLive && (
                        <span className="flex items-center gap-1.5 text-xs font-bold px-2.5 py-1 rounded-full animate-pulse"
                            style={{ background: '#22c55e22', color: '#4ade80', border: '1px solid #22c55e44' }}>
                            <Radio size={10} /> {t.watch.live}
                        </span>
                    )}
                    <button onClick={() => setLocale(locale === 'en' ? 'tr' : 'en')}
                        className="flex items-center gap-1 text-xs px-2 py-1.5 rounded-lg transition-colors"
                        style={{ background: '#1e293b', color: '#94a3b8' }}>
                        <Globe size={12} /> {locale === 'en' ? 'TR' : 'EN'}
                    </button>
                    <button onClick={handleCopy}
                        className="flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-lg transition-colors"
                        style={{ background: '#1e293b', color: copied ? '#4ade80' : '#94a3b8' }}>
                        {copied ? <><Check size={12} /> {t.watch.copied}</> : <><Copy size={12} /> {t.watch.copyLink}</>}
                    </button>
                </div>
            </div>

            <div className="flex-1 flex flex-col overflow-hidden max-w-lg mx-auto w-full px-4 pt-6 pb-4">
                {/* Score card */}
                <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}
                    className="rounded-2xl p-6 shrink-0 mb-5" style={{ background: '#0f172a', border: '1px solid #1e293b' }}>
                    {data.matchDay && (
                        <p className="text-center text-xs mb-4" style={{ color: '#475569' }}>
                            {t.watch.matchDay} {data.matchDay}
                            {data.stage && data.stage !== 'LEAGUE' && <span className="ml-2 px-2 py-0.5 rounded-full text-[10px] font-bold" style={{ background: '#f59e0b22', color: '#f59e0b' }}>{data.stage}</span>}
                        </p>
                    )}

                    <div className="flex items-center justify-center gap-6">
                        <div className="flex-1 text-center">
                            <div className="flex items-center justify-center gap-0.5 min-h-[18px]">
                                {isLive && isMyBoostActive && myTeam === 'home' && (
                                    <span title={`Your Fan Boost active — ${myBoostRemaining}' remaining`}><Flame size={14} className="animate-pulse" style={{ color: '#4ade80' }} /></span>
                                )}
                                {isLive && isOpBoostActive && opTeam === 'home' && (
                                    <span title={`Opponent Fan Boost active — ${opBoostRemaining}' remaining`}><Flame size={14} className="animate-pulse" style={{ color: '#f87171' }} /></span>
                                )}
                                {isLive && opPassiveActive && opTeam === 'home' && (
                                    <span title="Opponent is watching this match"><Eye size={13} style={{ color: '#64748b' }} /></span>
                                )}
                                {isLive && myPassiveActive && myTeam === 'home' && (
                                    <span title="You are watching — passive boost active"><Eye size={13} style={{ color: '#4ade80' }} /></span>
                                )}
                            </div>
                            <p className="text-base font-bold" style={{ color: '#f1f5f9' }}>{data.homeClub?.name}</p>
                            <p className="text-[10px] font-bold uppercase tracking-wider" style={{ color: '#475569' }}>HOME</p>
                        </div>

                        <div className="px-5 py-3 rounded-2xl text-center min-w-[100px]"
                            style={{ background: isLive ? '#22c55e11' : '#111827', border: `1px solid ${isLive ? '#22c55e33' : '#1e293b'}` }}>
                            {isScheduled ? (
                                <>
                                    <p className="text-xs" style={{ color: '#64748b' }}>{t.watch.scheduled}</p>
                                    {data.scheduledAt && (
                                        <p className="text-sm font-bold mt-1" style={{ color: '#94a3b8' }}>
                                            {new Date(data.scheduledAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                        </p>
                                    )}
                                </>
                            ) : (
                                <>
                                    {isLive && (
                                        <div className="flex items-center justify-center gap-1 mb-1">
                                            <Radio size={9} className="animate-pulse" style={{ color: '#4ade80' }} />
                                            <span className="text-[10px] font-bold" style={{ color: '#4ade80' }}>
                                                {liveMinute}:{String(liveSecond).padStart(2, '0')}'
                                            </span>
                                        </div>
                                    )}
                                    <p className="text-3xl font-black tabular-nums" style={{ color: '#f1f5f9' }}>
                                        {data.homeScore ?? 0} – {data.awayScore ?? 0}
                                    </p>
                                    {isPlayed && <p className="text-[10px] mt-1 font-bold" style={{ color: '#64748b' }}>{t.watch.finished}</p>}
                                </>
                            )}
                        </div>

                        <div className="flex-1 text-center">
                            <div className="flex items-center justify-center gap-0.5 min-h-[18px]">
                                {isLive && isMyBoostActive && myTeam === 'away' && (
                                    <span title={`Your Fan Boost active — ${myBoostRemaining}' remaining`}><Flame size={14} className="animate-pulse" style={{ color: '#4ade80' }} /></span>
                                )}
                                {isLive && isOpBoostActive && opTeam === 'away' && (
                                    <span title={`Opponent Fan Boost active — ${opBoostRemaining}' remaining`}><Flame size={14} className="animate-pulse" style={{ color: '#f87171' }} /></span>
                                )}
                                {isLive && opPassiveActive && opTeam === 'away' && (
                                    <span title="Opponent is watching this match"><Eye size={13} style={{ color: '#64748b' }} /></span>
                                )}
                                {isLive && myPassiveActive && myTeam === 'away' && (
                                    <span title="You are watching — passive boost active"><Eye size={13} style={{ color: '#4ade80' }} /></span>
                                )}
                            </div>
                            <p className="text-base font-bold" style={{ color: '#f1f5f9' }}>{data.awayClub?.name}</p>
                            <p className="text-[10px] font-bold uppercase tracking-wider" style={{ color: '#475569' }}>AWAY</p>
                        </div>
                    </div>


                    {/* FAN BOOST BUTTON */}
                    {isLive && data && isMyMatch && (
                        <div className="flex justify-center mt-3">
                            <button
                                onClick={handleBoost}
                                disabled={!canBoost}
                                title={isMyBoostActive ? `Cooldown — ${myBoostRemaining}' remaining` : 'Activate Fan Boost (+10 OVR for 5 minutes)'}
                                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${!canBoost
                                    ? 'cursor-not-allowed opacity-40'
                                    : 'hover:scale-105 shadow-md'
                                    }`}
                                style={{
                                    background: canBoost ? 'linear-gradient(135deg, #059669, #10b981)' : '#1e293b',
                                    color: canBoost ? '#fff' : '#475569',
                                    border: `1px solid ${canBoost ? '#059669' : '#334155'}`
                                }}>
                                <Flame size={12} />
                                {isMyBoostActive ? `Active (${myBoostRemaining}')` : 'Fan Boost'}
                            </button>
                        </div>
                    )}
                    {/* Progress bar for live */}

                    {isLive && (
                        <div className="mt-4">
                            <div className="flex items-center justify-between text-xs mb-1" style={{ color: '#64748b' }}>
                                <span>0'</span>
                                <div className="flex items-center gap-1">
                                    <Timer size={10} style={{ color: '#4ade80' }} />
                                    <span className="font-bold tabular-nums" style={{ color: '#4ade80' }}>
                                        {liveMinute}:{String(liveSecond).padStart(2, '0')}'
                                    </span>
                                </div>
                                <span>90'</span>
                            </div>
                            <div className="h-1.5 rounded-full overflow-hidden" style={{ background: '#1e293b' }}>
                                <div className="h-full rounded-full transition-all duration-200 ease-linear"
                                    style={{ width: `${progressPercent}%`, background: 'linear-gradient(90deg, #166534, #4ade80)' }} />
                            </div>
                        </div>
                    )}
                </motion.div>

                {/* MOTM badge — finished match */}
                {isPlayed && data?.motm && (
                    <div className="flex items-center justify-center gap-2 py-2">
                        <Star size={14} style={{ color: '#fbbf24', fill: '#fbbf24' }} />
                        <span className="text-xs font-semibold" style={{ color: '#fbbf24' }}>MOTM</span>
                        <span className="text-xs" style={{ color: '#e2e8f0' }}>{data.motm.name}</span>
                        <span className="text-[10px] px-1.5 py-0.5 rounded-full font-bold"
                            style={{ background: '#fbbf2422', color: '#fbbf24', border: '1px solid #fbbf2444' }}>
                            {data.motm.rating}
                        </span>
                    </div>
                )}

                {/* Post-Match Analysis — finished match */}
                {isPlayed && data?.analysis && data.analysis.length > 0 && (
                    <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
                        className="rounded-2xl overflow-hidden" style={{ background: '#0f172a', border: '1px solid #1e293b' }}>
                        <div className="px-4 py-2.5" style={{ borderBottom: '1px solid #1e293b' }}>
                            <p className="text-xs font-bold tracking-widest uppercase" style={{ color: '#475569' }}>Post-Match Analysis</p>
                        </div>
                        <div className="p-4 space-y-2">
                            {data.analysis.map((line, i) => (
                                <p key={i} className="text-xs leading-relaxed" style={{ color: '#94a3b8' }}>{line}</p>
                            ))}
                        </div>
                    </motion.div>
                )}

                {/* Events */}
                <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1, transition: { delay: 0.15 } }}
                    className="rounded-2xl overflow-hidden flex-1 flex flex-col min-h-0" style={{ background: '#0f172a', border: '1px solid #1e293b' }}>
                    <div className="px-4 py-3 shrink-0" style={{ borderBottom: '1px solid #1e293b' }}>
                        <p className="text-xs font-bold tracking-widest uppercase" style={{ color: '#475569' }}>
                            {isLive ? t.watch.live : isPlayed ? t.watch.finished : t.watch.scheduled}
                        </p>
                    </div>

                    {isScheduled ? (
                        <div className="p-6 text-center">
                            <Clock size={24} className="mx-auto mb-2" style={{ color: '#475569' }} />
                            <p className="text-sm" style={{ color: '#64748b' }}>{t.watch.waiting}</p>
                            {data.scheduledAt && (
                                <p className="text-xs mt-1.5" style={{ color: '#475569' }}>
                                    {t.watch.kickoff} {new Date(data.scheduledAt).toLocaleString([], { hour: '2-digit', minute: '2-digit', day: '2-digit', month: 'short' })}
                                </p>
                            )}
                        </div>
                    ) : events.length === 0 ? (
                        <div className="p-6 text-center">
                            <Radio size={20} className="mx-auto mb-2 animate-pulse" style={{ color: '#22c55e' }} />
                            <p className="text-sm" style={{ color: '#64748b' }}>{t.watch.noEvents}</p>
                        </div>
                    ) : (
                        <div className="p-3 space-y-2 overflow-y-auto flex-1 custom-scrollbar">
                            <AnimatePresence initial={false}>
                                {[...events].reverse().map((e, i) => {
                                    const originalIdx = events.length - 1 - i;
                                    const isNew = originalIdx >= previousSeenCount;
                                    const cfg = eventConfig[e.type] || { icon: AlertCircle, color: '#64748b' };
                                    const Icon = cfg.icon;
                                    const sideColor = e.team === 'home' ? '#22c55e' : e.team === 'away' ? '#38bdf8' : '#64748b';
                                    const teamLabel = e.team === 'home'
                                        ? data.homeClub?.name
                                        : e.team === 'away'
                                            ? data.awayClub?.name
                                            : null;
                                    return (
                                        <motion.div key={`${e.minute}-${e.type}-${i}`}
                                            initial={isNew ? { opacity: 0, x: -12 } : false}
                                            animate={{ opacity: 1, x: 0 }}
                                            className="rounded-xl px-3 py-2.5"
                                            style={{
                                                background: isNew && e.type === 'GOAL' ? '#22c55e0c' : '#0b1324',
                                                border: `1px solid ${isNew ? sideColor + '33' : '#172133'}`,
                                                boxShadow: isNew ? `0 0 0 1px ${sideColor}11` : 'none',
                                            }}>
                                            <div className="flex items-start gap-3">
                                                <div className="flex flex-col items-center shrink-0 pt-0.5">
                                                    <span className="text-xs font-bold w-8 text-right" style={{ color: '#64748b' }}>{e.minute}'</span>
                                                    <span className="w-px h-6 mt-1" style={{ background: '#182334' }} />
                                                </div>
                                                <div className="w-7 h-7 rounded-full flex items-center justify-center shrink-0"
                                                    style={{ background: cfg.color + '18', color: cfg.color, border: `1px solid ${cfg.color}33` }}>
                                                    <Icon size={13} />
                                                </div>
                                                <div className="flex-1 min-w-0">
                                                    <div className="flex items-center gap-2 flex-wrap mb-1">
                                                        <span className="text-[10px] uppercase tracking-[0.16em] font-bold" style={{ color: cfg.color }}>
                                                            {t.matches?.eventTypes?.[e.type] || e.type.replace('_', ' ')}
                                                        </span>
                                                        {e.playerPosition && (
                                                            <span className="text-[9px] px-1.5 py-0.5 rounded font-bold"
                                                                style={{ background: (POS_COLORS[e.playerPosition] || '#64748b') + '22', color: POS_COLORS[e.playerPosition] || '#64748b' }}>
                                                                {e.playerPosition}
                                                            </span>
                                                        )}
                                                        {teamLabel && (
                                                            <span className="text-[10px] px-2 py-0.5 rounded-full font-semibold"
                                                                style={{ background: sideColor + '14', color: sideColor, border: `1px solid ${sideColor}2f` }}>
                                                                {teamLabel}
                                                            </span>
                                                        )}
                                                    </div>
                                                    <span className="text-sm flex-1 leading-6" style={{ color: '#cbd5e1' }}>
                                                        {e.commentary || e.description || e.player || e.type}
                                                    </span>
                                                </div>
                                            </div>
                                        </motion.div>
                                    );
                                })}
                            </AnimatePresence>
                        </div>
                    )}
                </motion.div>

                <p className="text-center text-xs" style={{ color: '#334155' }}>
                    <Link to="/login" className="hover:underline" style={{ color: '#475569' }}>Literal World Cup</Link>
                    {' '}— Join the game
                </p>
            </div>
        </div>
    );
}
