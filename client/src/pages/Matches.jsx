import { useEffect, useState, useRef } from 'react';
import api from '../api';
import { io } from 'socket.io-client';
import { motion, AnimatePresence } from 'framer-motion';
import { CalendarDays, Swords, Clock, Trophy, ChevronRight, AlertCircle, X, Radio, Star, Shield, CornerDownRight, UserMinus, UserPlus, Crosshair, Flag, Ban, Heart, Timer, Gavel, BarChart2, Flame, Zap, Eye, CircleDot, RotateCcw } from 'lucide-react';
import { useLocale } from '../context/LocaleContext';
import CollapsibleInfo from '../components/CollapsibleInfo';
import ClubProfileModal from '../components/ClubProfileModal';

const REFEREE_MOOD_COLORS = {
    lenient: '#4ade80',
    calm: '#60a5fa',
    neutral: '#94a3b8',
    strict: '#f59e0b',
    furious: '#ef4444',
};

const TACTIC_VALUE_LABELS = {
    gegen: 'Gegen Press', parkbus: 'Park The Bus', allout: 'All-Out Attack',
    tikitak: 'Tiki-Taka', wide: 'Wide Play', left: 'Left Flank',
    right: 'Right Flank', high: 'High Line', deep: 'Deep Block',
};

const eventConfig = {
    GOAL: { icon: Trophy, color: '#4ade80' },
    OWN_GOAL: { icon: RotateCcw, color: '#f87171' },
    WOODWORK: { icon: CircleDot, color: '#fbbf24' },
    YELLOW_CARD: { icon: AlertCircle, color: '#fbbf24' },
    SECOND_YELLOW_RED: { icon: Gavel, color: '#f97316' },
    RED_CARD: { icon: AlertCircle, color: '#ef4444' },
    SAVE: { icon: Shield, color: '#60a5fa' },
    CORNER: { icon: CornerDownRight, color: '#a78bfa' },
    FOUL: { icon: Ban, color: '#fb923c' },
    OFFSIDE: { icon: Flag, color: '#94a3b8' },
    PENALTY_MISS: { icon: Crosshair, color: '#f87171' },
    PENALTY_SHOOTOUT: { icon: Crosshair, color: '#a78bfa' },
    INJURY: { icon: Heart, color: '#ef4444' },
    HALF_TIME: { icon: Clock, color: '#94a3b8' },
    SUBSTITUTION: { icon: UserPlus, color: '#22d3ee' },
    TACKLE: { icon: UserMinus, color: '#34d399' },
};

const POS_COLORS = { GK: '#f59e0b', DEF: '#3b82f6', MID: '#22c55e', ATT: '#ef4444' };

const MatchCard = ({ match, clubId, onClick, delay }) => {
    const { t } = useLocale();
    const isHome = match.homeClub?.id === clubId;
    const isAway = match.awayClub?.id === clubId;
    const isMyMatch = isHome || isAway;
    const isPlayed = match.status === 'PLAYED';
    const isLive = match.status === 'LIVE';
    const won = isMyMatch && isPlayed && ((isHome && match.homeScore > match.awayScore) || (isAway && match.awayScore > match.homeScore));
    const drew = isMyMatch && isPlayed && match.homeScore === match.awayScore;
    const lost = isMyMatch && isPlayed && !won && !drew;
    const competitionLabel = match.tournamentId
        ? t.matches.tournamentMatch
        : match.leagueId
            ? t.matches.leagueMatch
            : null;

    const [liveScore, setLiveScore] = useState(null);
    const scheduledMeta = [];
    if (match.matchDay) scheduledMeta.push(`${t.matches.matchDayLabel} ${match.matchDay}`);
    if (match.scheduledAt) {
        scheduledMeta.push(new Date(match.scheduledAt).toLocaleString([], {
            day: '2-digit',
            month: 'short',
            hour: '2-digit',
            minute: '2-digit'
        }));
    }

    useEffect(() => {
        if (!isLive) return;
        let stopped = false;
        // Initial fetch
        const fetchScore = async () => {
            try {
                const r = await api.get(`/match/live/${match.id}`);
                if (!stopped) setLiveScore(r.data);
                if (r.data.gameMinute >= 90) stopped = true;
            } catch { stopped = true; }
        };
        fetchScore();
        // Polling fallback (less frequent since Socket.io handles real-time)
        const interval = setInterval(() => { if (!stopped) fetchScore(); }, 30000);
        // Socket.io for real-time updates
        const baseUrl = api.defaults.baseURL?.replace('/api', '') || window.location.origin;
        const socket = io(baseUrl, { transports: ['websocket', 'polling'] });
        socket.on('live-match', (data) => {
            if (String(data.matchId) === String(match.id) && !stopped) {
                setLiveScore({ gameMinute: data.gameMinute, gameSecond: data.gameSecond ?? 0, homeScore: data.homeScore, awayScore: data.awayScore });
                if (data.finished) stopped = true;
            }
        });
        return () => { stopped = true; clearInterval(interval); socket.disconnect(); };
    }, [match.id, isLive]);

    return (
        <motion.div initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} transition={{ delay, duration: 0.3 }}
            className="group cursor-pointer mb-3" onClick={onClick}
            style={{ ...(!match.leagueId && !match.tournamentId ? { opacity: 0.6 } : {}) }}>

            <div className="relative overflow-hidden rounded-[20px] transition-all duration-300"
                style={{
                    background: isLive ? 'linear-gradient(145deg, #0f172a, #064e3b)' : 'linear-gradient(145deg, #0f172a, #1e293b)',
                    border: isLive ? '1px solid #22c55e55' : '1px solid #334155',
                    boxShadow: isLive ? '0 10px 30px -10px rgba(34, 197, 94, 0.2)' : '0 4px 20px -10px rgba(0,0,0,0.5)'
                }}>

                {/* Top Info Bar */}
                <div className="px-4 py-2 flex items-center justify-between text-[11px] font-bold uppercase tracking-wider border-b"
                    style={{ borderColor: isLive ? 'rgba(34,197,94,0.2)' : 'rgba(255,255,255,0.05)', backgroundColor: 'rgba(0,0,0,0.2)' }}>
                    <div className="flex items-center gap-2">
                        {(match.tournamentId || match.leagueId) ? (
                            <span className="inline-flex items-center gap-1.5" style={{ color: match.tournamentId ? '#f59e0b' : '#4ade80' }}>
                                {match.tournamentId ? <Trophy size={12} /> : <BarChart2 size={12} />}
                                {competitionLabel} {match.stage && <span style={{ color: '#64748b' }}>• {match.stage.replace(/_/g, ' ')}</span>}
                            </span>
                        ) : (
                            <span style={{ color: '#94a3b8' }}>Friendly Match</span>
                        )}
                    </div>
                    <div className="flex items-center gap-3">
                        <span style={{ color: '#64748b' }}>
                            {scheduledMeta.length > 0 ? scheduledMeta.join(' • ') : '—'}
                        </span>
                        {isPlayed && isMyMatch && (
                            <span className="px-2 py-0.5 rounded text-[10px] font-black tracking-widest shadow-sm" style={{
                                background: won ? 'rgba(34,197,94,0.15)' : drew ? 'rgba(251,191,36,0.15)' : 'rgba(248,113,113,0.15)',
                                color: won ? '#4ade80' : drew ? '#fbbf24' : '#f87171',
                                border: `1px solid ${won ? 'rgba(34,197,94,0.3)' : drew ? 'rgba(251,191,36,0.3)' : 'rgba(248,113,113,0.3)'}`
                            }}>
                                {won ? 'W' : drew ? 'D' : 'L'}
                            </span>
                        )}
                    </div>
                </div>

                {/* Main Content */}
                <div className="p-4 sm:p-5 flex items-center justify-between gap-4 relative">
                    {/* Home Team */}
                    <div className="flex-1 min-w-0 flex flex-col items-end text-right">
                        <p className="text-sm sm:text-base font-medium truncate w-full tracking-wide" style={{ color: isHome ? '#4ade80' : '#f8fafc' }}>
                            {match.homeClub?.name}
                        </p>
                        {match.homeClub?.isBot && <span className="text-[9px] px-1.5 py-0.5 rounded mt-1 font-bold tracking-widest" style={{ background: '#334155', color: '#94a3b8' }}>BOT</span>}
                    </div>

                    {/* Score / State */}
                    <div className="shrink-0 flex flex-col items-center justify-center min-w-[70px] sm:min-w-[90px]">
                        {isLive ? (
                            <div className="flex flex-col items-center">
                                <div className="flex items-center gap-1.5 mb-1 px-2 py-0.5 rounded-full" style={{ background: '#22c55e22', border: '1px solid #22c55e44' }}>
                                    <Radio size={10} className="animate-pulse" style={{ color: '#4ade80' }} />
                                    <span className="text-[10px] font-bold" style={{ color: '#4ade80' }}>{t.matches.live}</span>
                                </div>
                                <span className="text-2xl sm:text-3xl font-black tracking-tight" style={{ color: '#f1f5f9' }}>
                                    {liveScore ? `${liveScore.homeScore} - ${liveScore.awayScore}` : '-'}
                                </span>
                            </div>
                        ) : isPlayed ? (
                            <div className="px-3 py-1.5 rounded-xl shadow-inner flex flex-col items-center justify-center w-full"
                                style={{ background: isMyMatch ? (won ? '#064e3b' : drew ? '#78350f' : '#7f1d1d') : '#0f172a', border: '1px solid rgba(255,255,255,0.05)' }}>
                                <span className="text-2xl sm:text-3xl font-black tracking-tight" style={{ color: isMyMatch ? (won ? '#4ade80' : drew ? '#fbbf24' : '#f87171') : '#f8fafc' }}>
                                    {match.homeScore} <span style={{ color: '#475569', fontSize: '1rem', verticalAlign: 'middle', margin: '0 2px' }}>-</span> {match.awayScore}
                                </span>
                            </div>
                        ) : (
                            <div className="px-3 py-1.5 rounded-xl shadow-inner flex flex-col items-center justify-center w-full"
                                style={{ background: '#0f172a', border: '1px solid rgba(255,255,255,0.05)' }}>
                                <span className="text-sm font-bold text-slate-500">{t.matches.vs}</span>
                            </div>
                        )}
                    </div>

                    {/* Away Team */}
                    <div className="flex-1 min-w-0 flex flex-col items-start text-left">
                        <p className="text-sm sm:text-base font-medium truncate w-full tracking-wide" style={{ color: isAway ? '#4ade80' : '#f8fafc' }}>
                            {match.awayClub?.name}
                        </p>
                        {match.awayClub?.isBot && <span className="text-[9px] px-1.5 py-0.5 rounded mt-1 font-bold tracking-widest" style={{ background: '#334155', color: '#94a3b8' }}>BOT</span>}
                    </div>
                </div>
            </div>
        </motion.div>
    );
};

const MatchDetail = ({ match, clubId, onClose, onClubClick }) => {
    const { t } = useLocale();
    const [h2h, setH2h] = useState([]);
    const [prediction, setPrediction] = useState(null);
    const [scoutReport, setScoutReport] = useState(null);
    const [predHome, setPredHome] = useState('');
    const [predAway, setPredAway] = useState('');
    const [predSaving, setPredSaving] = useState(false);
    const [liveData, setLiveData] = useState(null);
    const passivePinged = useRef(false);
    const [boostSending, setBoostSending] = useState(false);
    const seenEventsRef = useRef(0);
    const [clockAnchor, setClockAnchor] = useState(null);
    const [clockNow, setClockNow] = useState(Date.now());
    const FULL_TIME_SECONDS = 90 * 60;
    const SPEED = FULL_TIME_SECONDS / (10 * 60); // 9x — 90 game-min in 10 real-min
    const isLive = match.status === 'LIVE';
    const isScheduled = match.status === 'SCHEDULED';
    const isMyMatch = match.homeClub?.id === clubId || match.awayClub?.id === clubId;
    const report = !isLive && match.matchReport
        ? (typeof match.matchReport === 'string' ? JSON.parse(match.matchReport) : match.matchReport)
        : null;

    useEffect(() => {
        if (match.homeClub?.id && match.awayClub?.id) {
            api.get(`/match/h2h?club1=${match.homeClub.id}&club2=${match.awayClub.id}`).then(r => setH2h(r.data)).catch(() => { });
        }
        api.get(`/match/${match.id}/prediction`).then(r => { if (r.data) setPrediction(r.data); }).catch(() => { });
        if (isScheduled && isMyMatch) {
            api.get(`/staff/scout/${match.id}`).then(r => setScoutReport(r.data)).catch(() => { });
        }
    }, [match.id]);

    const syncClock = (nextData) => {
        if (!nextData || nextData.finished) { setClockAnchor(null); return; }
        const nextSeconds = ((nextData.gameMinute ?? 0) * 60) + (nextData.gameSecond ?? 0);
        setClockAnchor(prev => {
            const currentSeconds = prev
                ? Math.min(FULL_TIME_SECONDS, prev.baseSeconds + Math.floor((Date.now() - prev.syncedAt) / 1000 * SPEED))
                : 0;
            return { baseSeconds: Math.max(currentSeconds, nextSeconds), syncedAt: Date.now() };
        });
    };

    useEffect(() => {
        if (!clockAnchor) return;
        setClockNow(Date.now());
        const interval = setInterval(() => setClockNow(Date.now()), 100);
        return () => clearInterval(interval);
    }, [clockAnchor]);

    // Poll live endpoint every 2s when match is LIVE + listen to Socket.io
    useEffect(() => {
        if (!isLive) return;
        let stopped = false;
        const fetchLive = async () => {
            try {
                const r = await api.get(`/match/live/${match.id}`);
                setLiveData(r.data);
                syncClock(r.data);
                if (r.data.gameMinute >= 90) stopped = true;
            } catch { stopped = true; }
        };
        fetchLive();
        const interval = setInterval(() => { if (!stopped) fetchLive(); }, 2000);

        // Socket.io real-time updates
        const baseUrl = api.defaults.baseURL?.replace('/api', '') || window.location.origin;
        const socket = io(baseUrl, { transports: ['websocket', 'polling'] });
        socket.on('live-match', (data) => {
            if (String(data.matchId) === String(match.id)) {
                setLiveData(data);
                syncClock(data);
                if (data.finished) stopped = true;
            }
        });

        return () => { clearInterval(interval); socket.disconnect(); };
    }, [match.id, isLive]);

    useEffect(() => {
        if (!isMyMatch || !isLive || !liveData) return;
        if (!passivePinged.current) {
            passivePinged.current = true;
            api.post(`/match/${match.id}/live-boost`, { type: 'passive', gameMinute: liveData.gameMinute || 0 }).catch(() => { });
        }
    }, [liveData?.gameMinute, match.id, isMyMatch, isLive]);

    const myTeam = match.homeClub?.id === clubId ? 'home' : 'away';
    const opTeam = myTeam === 'home' ? 'away' : 'home';
    const myBoostMin = liveData?.activeBoosts?.[myTeam];
    const opBoostMin = liveData?.activeBoosts?.[opTeam];
    const currentMin = liveData?.gameMinute ?? 0;
    const isMyBoostActive = myBoostMin !== undefined && currentMin < myBoostMin + 5;
    const isOpBoostActive = opBoostMin !== undefined && currentMin < opBoostMin + 5;
    const myBoostRemaining = isMyBoostActive ? Math.max(0, 5 - (currentMin - myBoostMin)) : 0;
    const opBoostRemaining = isOpBoostActive ? Math.max(0, 5 - (currentMin - opBoostMin)) : 0;
    const canBoost = isMyMatch && isLive && liveData && !isMyBoostActive && !boostSending;
    const opPassiveActive = !!liveData?.passiveBoosts?.[opTeam];
    const myPassiveActive = !!liveData?.passiveBoosts?.[myTeam];

    // Smooth clock interpolation
    const liveTotalSeconds = clockAnchor
        ? Math.min(FULL_TIME_SECONDS, clockAnchor.baseSeconds + Math.floor((clockNow - clockAnchor.syncedAt) / 1000 * SPEED))
        : (((liveData?.gameMinute ?? 0) * 60) + (liveData?.gameSecond ?? 0));
    const liveMinute = Math.floor(liveTotalSeconds / 60);
    const liveSecond = liveTotalSeconds % 60;

    const handleBoost = async () => {
        if (!canBoost || boostSending) return;
        setBoostSending(true);
        try {
            await api.post(`/match/${match.id}/live-boost`, { type: 'active', gameMinute: liveData.gameMinute || 0 });
        } catch (e) { }
        finally { setBoostSending(false); }
    };

    const submitPrediction = async () => {
        if (predHome === '' || predAway === '') return;
        setPredSaving(true);
        try {
            const r = await api.post(`/match/${match.id}/predict`, { predHome: parseInt(predHome), predAway: parseInt(predAway) });
            setPrediction(r.data);
        } catch (err) { console.error(err); }
        finally { setPredSaving(false); }
    };

    return (
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center p-4" style={{ background: 'rgba(0,0,0,0.7)', backdropFilter: 'blur(4px)' }}
            onClick={onClose}>
            <motion.div initial={{ scale: 0.9, y: 30 }} animate={{ scale: 1, y: 0 }} exit={{ scale: 0.9, y: 30 }}
                className="card w-full max-w-lg max-h-[85vh] flex flex-col overflow-hidden" onClick={e => e.stopPropagation()}>
                <div className="p-6 shrink-0 border-b border-white/5">
                    <div className="flex items-center justify-between mb-6">
                        <h2 className="text-lg font-bold" style={{ color: '#f1f5f9' }}>
                            {isLive ? t.matches.liveMatch : t.matches.matchReport}
                        </h2>
                        <div className="flex items-center gap-2">
                            {(isLive || match.status === 'SCHEDULED') && (
                                <button
                                    onClick={() => {
                                        const url = `${window.location.origin}/watch/${match.id}`;
                                        navigator.clipboard.writeText(url).catch(() => { });
                                        window.open(url, '_blank');
                                    }}
                                    className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-opacity hover:opacity-80"
                                    style={{ background: '#22c55e22', color: '#4ade80', border: '1px solid #22c55e33' }}>
                                    <Radio size={11} /> {t.watch.watchLive}
                                </button>
                            )}
                            <button onClick={onClose} className="p-1 rounded-lg hover:bg-white/5"><X size={18} style={{ color: '#64748b' }} /></button>
                        </div>
                    </div>

                    {/* Score / Live indicator */}
                    <div className="text-center mb-6 w-full">
                        <div className="flex items-center justify-between w-full gap-2 sm:gap-4">
                            <div className="flex-1 min-w-0 text-center z-10">
                                <div className="flex items-center justify-center gap-0.5 min-h-[18px]">
                                    {isLive && liveData && isMyBoostActive && myTeam === 'home' && (
                                        <span title={`Your Fan Boost active — ${myBoostRemaining}' remaining`}><Flame size={14} className="animate-pulse" style={{ color: '#4ade80' }} /></span>
                                    )}
                                    {isLive && liveData && isOpBoostActive && opTeam === 'home' && (
                                        <span title={`Opponent Fan Boost active — ${opBoostRemaining}' remaining`}><Flame size={14} className="animate-pulse" style={{ color: '#f87171' }} /></span>
                                    )}
                                    {isLive && liveData && opPassiveActive && opTeam === 'home' && (
                                        <span title="Opponent is watching this match"><Eye size={13} style={{ color: '#64748b' }} /></span>
                                    )}
                                    {isLive && liveData && myPassiveActive && myTeam === 'home' && (
                                        <span title="You are watching — passive boost active"><Eye size={13} style={{ color: '#4ade80' }} /></span>
                                    )}
                                </div>
                                <p className="text-sm sm:text-base font-semibold tracking-wide cursor-pointer hover:underline truncate w-full" style={{ color: '#f1f5f9' }}
                                    onClick={() => onClubClick && onClubClick(match.homeClub?.id)}>
                                    {match.homeClub?.name}
                                    {match.homeClub?.isBot && <span className="text-[9px] ml-1 px-1 py-0.5 rounded font-bold" style={{ background: '#64748b33', color: '#64748b' }}>BOT</span>}
                                </p>
                                <p className="text-[10px] font-bold uppercase tracking-wider" style={{ color: '#475569' }}>HOME</p>
                                {report && <p className="text-xs mt-1" style={{ color: '#64748b' }}>OVR {report.homeAvgOvr || '—'}</p>}
                            </div>
                            {isLive ? (
                                <div className="px-3 sm:px-5 py-2 sm:py-3 rounded-xl shrink-0" style={{ background: '#111827', border: '1px solid #22c55e44' }}>
                                    <div className="flex items-center gap-1.5 justify-center mb-1">
                                        <Radio size={11} className="animate-pulse" style={{ color: '#4ade80' }} />
                                        <span className="text-[10px] sm:text-xs font-bold" style={{ color: '#4ade80' }}>{t.matches.live}</span>
                                    </div>
                                    <div className="text-xl sm:text-2xl font-black" style={{ color: '#f1f5f9' }}>
                                        {liveData ? `${liveData.homeScore} - ${liveData.awayScore}` : '– –'}
                                    </div>
                                    {liveData && <p className="text-[10px] mt-0.5 tabular-nums" style={{ color: '#64748b' }}>{liveMinute}:{String(liveSecond).padStart(2, '0')}'</p>}
                                </div>
                            ) : (
                                <div className="px-3 sm:px-5 py-2 rounded-xl shrink-0" style={{ background: '#111827', border: '1px solid #1e293b' }}>
                                    <span className="text-xl sm:text-2xl font-black" style={{ color: '#4ade80' }}>{match.homeScore} - {match.awayScore}</span>
                                </div>
                            )}
                            <div className="flex-1 min-w-0 text-center z-10">
                                <div className="flex items-center justify-center gap-0.5 min-h-[18px]">
                                    {isLive && liveData && isMyBoostActive && myTeam === 'away' && (
                                        <span title={`Your Fan Boost active — ${myBoostRemaining}' remaining`}><Flame size={14} className="animate-pulse" style={{ color: '#4ade80' }} /></span>
                                    )}
                                    {isLive && liveData && isOpBoostActive && opTeam === 'away' && (
                                        <span title={`Opponent Fan Boost active — ${opBoostRemaining}' remaining`}><Flame size={14} className="animate-pulse" style={{ color: '#f87171' }} /></span>
                                    )}
                                    {isLive && liveData && opPassiveActive && opTeam === 'away' && (
                                        <span title="Opponent is watching this match"><Eye size={13} style={{ color: '#64748b' }} /></span>
                                    )}
                                    {isLive && liveData && myPassiveActive && myTeam === 'away' && (
                                        <span title="You are watching — passive boost active"><Eye size={13} style={{ color: '#4ade80' }} /></span>
                                    )}
                                </div>
                                <p className="text-sm sm:text-base font-semibold tracking-wide cursor-pointer hover:underline truncate w-full" style={{ color: '#f1f5f9' }}
                                    onClick={() => onClubClick && onClubClick(match.awayClub?.id)}>
                                    {match.awayClub?.name}
                                    {match.awayClub?.isBot && <span className="text-[9px] ml-1 px-1 py-0.5 rounded font-bold" style={{ background: '#64748b33', color: '#64748b' }}>BOT</span>}
                                </p>
                                <p className="text-[10px] font-bold uppercase tracking-wider" style={{ color: '#475569' }}>AWAY</p>
                                {report && <p className="text-xs mt-1" style={{ color: '#64748b' }}>OVR {report.awayAvgOvr || '—'}</p>}
                            </div>
                        </div>

                        {/* Referee badge — played match */}
                        {report?.referee && (() => {
                            const moodColor = REFEREE_MOOD_COLORS[report.referee.mood] || REFEREE_MOOD_COLORS.neutral;
                            return (
                                <div className="flex items-center justify-center gap-2 mt-3">
                                    <Gavel size={12} style={{ color: moodColor }} />
                                    <span className="text-xs" style={{ color: '#94a3b8' }}>{report.referee.name}</span>
                                    <span className="text-[10px] px-2 py-0.5 rounded-full font-semibold"
                                        style={{ background: moodColor + '22', color: moodColor, border: `1px solid ${moodColor}44` }}>
                                        {t.analysis.refMoods[report.referee.mood] || report.referee.mood}
                                    </span>
                                </div>
                            );
                        })()}

                        {/* MOTM badge */}
                        {report?.motm && (
                            <div className="flex items-center justify-center gap-2 mt-2">
                                <Star size={12} style={{ color: '#fbbf24', fill: '#fbbf24' }} />
                                <span className="text-xs font-semibold" style={{ color: '#fbbf24' }}>MOTM</span>
                                <span className="text-xs" style={{ color: '#e2e8f0' }}>{report.motm.name}</span>
                                <span className="text-[10px] px-1.5 py-0.5 rounded-full font-bold"
                                    style={{ background: '#fbbf2422', color: '#fbbf24', border: '1px solid #fbbf2444' }}>
                                    {report.motm.rating}
                                </span>
                            </div>
                        )}

                        {/* Post-Match Analysis */}
                        {report?.analysis && report.analysis.length > 0 && (
                            <div className="mt-3 rounded-lg overflow-hidden" style={{ border: '1px solid #1e293b' }}>
                                <div className="px-3 py-2" style={{ background: '#0b1120', borderBottom: '1px solid #1e293b' }}>
                                    <p className="text-[10px] font-bold tracking-widest uppercase" style={{ color: '#475569' }}>Post-Match Analysis</p>
                                </div>
                                <div className="p-3 space-y-1.5" style={{ background: '#0f172a' }}>
                                    {report.analysis.map((line, i) => (
                                        <p key={i} className="text-xs leading-relaxed" style={{ color: '#94a3b8' }}>{line}</p>
                                    ))}
                                </div>
                            </div>
                        )}

                        {/* Referee badge — scheduled match */}
                        {isScheduled && !report && (() => {
                            let ref = null;
                            try { ref = match.refereeJson ? JSON.parse(match.refereeJson) : null; } catch { ref = null; }
                            if (!ref) return null;
                            const moodId = ref.mood?.id || 'neutral';
                            const moodColor = REFEREE_MOOD_COLORS[moodId] || REFEREE_MOOD_COLORS.neutral;
                            return (
                                <div className="flex items-center justify-center gap-2 mt-3">
                                    <Gavel size={12} style={{ color: moodColor }} />
                                    <span className="text-xs" style={{ color: '#94a3b8' }}>{ref.name}</span>
                                    <span className="text-[10px] px-2 py-0.5 rounded-full font-semibold"
                                        style={{ background: moodColor + '22', color: moodColor, border: `1px solid ${moodColor}44` }}>
                                        {t.analysis.refMoods[moodId] || moodId}
                                    </span>
                                </div>
                            );
                        })()}

                        {/* FAN BOOST BUTTON */}
                        {isLive && liveData && isMyMatch && (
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
                    </div>

                    {/* Progress bar — sticky, below score */}
                    {isLive && liveData && (
                        <div className="mt-2">
                            <div className="flex items-center justify-between text-xs mb-1.5" style={{ color: '#64748b' }}>
                                <span>0'</span>
                                <div className="flex items-center gap-1">
                                    <Timer size={10} style={{ color: '#4ade80' }} />
                                    <span className="font-bold tabular-nums" style={{ color: '#4ade80' }}>
                                        {liveMinute}:{String(liveSecond).padStart(2, '0')}'
                                    </span>
                                </div>
                                <span>90'</span>
                            </div>
                            <div className="h-2 rounded-full overflow-hidden" style={{ background: '#1e293b' }}>
                                <div className="h-full rounded-full transition-all duration-200 ease-linear"
                                    style={{
                                        width: `${Math.min(100, (liveTotalSeconds / FULL_TIME_SECONDS) * 100)}%`,
                                        background: 'linear-gradient(90deg, #166534, #4ade80)'
                                    }} />
                            </div>
                        </div>
                    )}
                </div>

                {/* SCROLLABLE BOTTOM HALF */}
                <div className="p-6 flex-1 overflow-y-auto custom-scrollbar space-y-4">

                    {/* Live Event Feed */}
                    {isLive && (
                        <div className="space-y-3">
                            {/* Events feed */}
                            {!liveData ? (
                                <div className="card p-4 text-center" style={{ borderLeft: '3px solid #22c55e' }}>
                                    <Radio size={16} className="mx-auto mb-2 animate-pulse" style={{ color: '#4ade80' }} />
                                    <p className="text-sm" style={{ color: '#64748b' }}>{t.matches.startingLive}</p>
                                </div>
                            ) : liveData.events.length === 0 ? (
                                <div className="card p-3 text-center">
                                    <p className="text-xs" style={{ color: '#64748b' }}>{t.matches.noEvents}</p>
                                </div>
                            ) : (
                                <div className="space-y-1.5">
                                    <h3 className="text-xs font-semibold" style={{ color: '#64748b' }}>{t.matches.events}</h3>
                                    {(() => {
                                        const events = liveData.events;
                                        const prevSeen = seenEventsRef.current;
                                        seenEventsRef.current = events.length;
                                        return [...events].reverse().map((e, i) => {
                                            const originalIdx = events.length - 1 - i;
                                            const isNew = originalIdx >= prevSeen;
                                            const cfg = eventConfig[e.type] || { icon: AlertCircle, color: '#64748b' };
                                            const Icon = cfg.icon;
                                            return (
                                                <motion.div key={`${e.minute}-${e.type}-${i}`}
                                                    initial={isNew ? { opacity: 0, x: -10, backgroundColor: e.type === 'GOAL' ? '#4ade8044' : '#0f172a' } : false}
                                                    animate={{ opacity: 1, x: 0, backgroundColor: '#0f172a' }}
                                                    transition={{ backgroundColor: { duration: 1.5 } }}
                                                    className="flex items-center gap-3 py-2 px-3 rounded-lg">
                                                    <span className="text-xs font-bold w-8 text-right" style={{ color: '#64748b' }}>{e.minute}'</span>
                                                    <span className="relative group">
                                                        <Icon size={14} style={{ color: cfg.color }} />
                                                        <span className="absolute bottom-full left-1/2 -translate-x-1/2 mb-1.5 px-2 py-1 rounded text-[10px] font-medium whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none z-10"
                                                            style={{ background: '#1e293b', color: '#e2e8f0', border: '1px solid #334155', boxShadow: '0 4px 12px rgba(0,0,0,0.3)' }}>
                                                            {t.matches.eventTypes[e.type] || e.type}
                                                        </span>
                                                    </span>
                                                    <div className="flex-1">
                                                        {(e.commentary || e.description)
                                                            ? <span className="text-sm" style={{ color: '#cbd5e1' }}>{e.commentary || e.description}</span>
                                                            : <>
                                                                {e.player && <span className="text-sm font-medium" style={{ color: '#e2e8f0' }}>{e.player}</span>}
                                                                {e.assist && <span className="text-xs ml-2" style={{ color: '#64748b' }}>(assist: {e.assist})</span>}
                                                                {e.subOut && <span className="text-xs ml-2" style={{ color: '#64748b' }}>↔ {e.subOut}</span>}
                                                            </>}
                                                        {e.playerPosition && (
                                                            <span className="text-[9px] ml-1.5 px-1 py-0.5 rounded font-bold align-middle"
                                                                style={{ background: (POS_COLORS[e.playerPosition] || '#64748b') + '22', color: POS_COLORS[e.playerPosition] || '#64748b' }}>
                                                                {e.playerPosition}
                                                            </span>
                                                        )}
                                                    </div>
                                                    <span className="text-xs" style={{ color: e.team === 'home' ? '#4ade80' : e.team === 'away' ? '#60a5fa' : '#64748b' }}>
                                                        {e.club ?? (t.matches.eventTypes[e.type] || e.type)}
                                                    </span>
                                                </motion.div>

                                            );
                                        });
                                    })()}
                                </div>
                            )}
                        </div>
                    )}

                    {report?.events?.length > 0 && (
                        <div className="space-y-2">
                            <h3 className="text-xs font-semibold mb-3" style={{ color: '#64748b' }}>{t.matches.events}</h3>
                            {report.events.map((e, i) => {
                                const cfg = eventConfig[e.type] || { icon: AlertCircle, color: '#64748b' };
                                const Icon = cfg.icon;
                                return (
                                    <div key={i} className="flex items-center gap-3 py-2 px-3 rounded-lg" style={{ background: '#0f172a' }}>
                                        <span className="text-xs font-bold w-8 text-right" style={{ color: '#64748b' }}>{e.minute}'</span>
                                        <span className="relative group">
                                            <Icon size={14} style={{ color: cfg.color }} />
                                            <span className="absolute bottom-full left-1/2 -translate-x-1/2 mb-1.5 px-2 py-1 rounded text-[10px] font-medium whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none z-10"
                                                style={{ background: '#1e293b', color: '#e2e8f0', border: '1px solid #334155', boxShadow: '0 4px 12px rgba(0,0,0,0.3)' }}>
                                                {t.matches.eventTypes[e.type] || e.type}
                                            </span>
                                        </span>
                                        <div className="flex-1">
                                            {(e.commentary || e.description)
                                                ? <span className="text-sm" style={{ color: '#cbd5e1' }}>{e.commentary || e.description}</span>
                                                : <>
                                                    {e.player && <span className="text-sm font-medium" style={{ color: '#e2e8f0' }}>{e.player}</span>}
                                                    {e.assist && <span className="text-xs ml-2" style={{ color: '#64748b' }}>(assist: {e.assist})</span>}
                                                    {e.subOut && <span className="text-xs ml-2" style={{ color: '#64748b' }}>↔ {e.subOut}</span>}
                                                </>}
                                            {e.playerPosition && (
                                                <span className="text-[9px] ml-1.5 px-1 py-0.5 rounded font-bold align-middle"
                                                    style={{ background: (POS_COLORS[e.playerPosition] || '#64748b') + '22', color: POS_COLORS[e.playerPosition] || '#64748b' }}>
                                                    {e.playerPosition}
                                                </span>
                                            )}
                                        </div>
                                        <span className="text-xs" style={{ color: e.team === 'home' ? '#4ade80' : '#60a5fa' }}>{e.club}</span>
                                    </div>
                                );
                            })}
                        </div>
                    )}

                    {/* Match Stats */}
                    {report?.stats && (
                        <div className="mt-4">
                            <h3 className="text-xs font-semibold mb-3" style={{ color: '#64748b' }}>{t.matches.stats}</h3>
                            <div className="space-y-2">
                                {[
                                    ...(report.stats.homePossession != null ? [{ label: t.matches.statPossession, home: report.stats.homePossession, away: report.stats.awayPossession }] : []),
                                    ...(report.stats.homeShots != null ? [{ label: t.matches.statShots, home: report.stats.homeShots, away: report.stats.awayShots }] : []),
                                    ...(report.stats.homeShotsOnTarget != null ? [{ label: t.matches.statOnTarget, home: report.stats.homeShotsOnTarget, away: report.stats.awayShotsOnTarget }] : []),
                                    ...(report.stats.homePasses != null ? [{ label: t.matches.statPasses, home: report.stats.homePasses, away: report.stats.awayPasses }] : []),
                                    ...(report.stats.homePassAcc != null ? [{ label: t.matches.statPassAcc, home: report.stats.homePassAcc, away: report.stats.awayPassAcc }] : []),
                                    { label: t.matches.statCorners, home: report.stats.homeCorners, away: report.stats.awayCorners },
                                    { label: t.matches.statFouls, home: report.stats.homeFouls, away: report.stats.awayFouls },
                                    { label: t.matches.statSaves, home: report.stats.homeSaves, away: report.stats.awaySaves },
                                    ...(report.stats.homeTackles != null ? [{ label: t.matches.statTackles, home: report.stats.homeTackles, away: report.stats.awayTackles }] : []),
                                    ...(report.stats.homeOffsides != null ? [{ label: t.matches.statOffside, home: report.stats.homeOffsides, away: report.stats.awayOffsides }] : []),
                                ].map(({ label, home, away }) => (
                                    <div key={label} className="flex items-center gap-3 py-1.5 px-3 rounded-lg" style={{ background: '#0f172a' }}>
                                        <span className="text-sm font-bold w-8 text-right" style={{ color: '#4ade80' }}>{home}</span>
                                        <div className="flex-1">
                                            <div className="h-1.5 rounded-full overflow-hidden flex" style={{ background: '#1e293b' }}>
                                                <div className="h-full rounded-l-full" style={{ width: `${(home + away) > 0 ? (home / (home + away)) * 100 : 50}%`, background: '#4ade80' }} />
                                                <div className="h-full rounded-r-full" style={{ width: `${(home + away) > 0 ? (away / (home + away)) * 100 : 50}%`, background: '#60a5fa' }} />
                                            </div>
                                        </div>
                                        <span className="text-sm font-bold w-8" style={{ color: '#60a5fa' }}>{away}</span>
                                        <span className="text-xs w-16 text-center" style={{ color: '#64748b' }}>{label}</span>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}

                    {/* Head to Head */}
                    {h2h.length > 0 && (
                        <div className="mt-4">
                            <h3 className="text-xs font-semibold mb-3" style={{ color: '#64748b' }}>{t.matches.h2h}</h3>
                            <div className="space-y-1">
                                {h2h.map(m => (
                                    <div key={m.id} className="flex items-center gap-2 py-1.5 px-3 rounded-lg" style={{ background: '#0f172a' }}>
                                        <span className="text-xs flex-1 text-right truncate" style={{ color: '#e2e8f0' }}>{m.homeClub?.name}</span>
                                        <span className="text-xs font-bold px-2 min-w-[40px] text-center" style={{ color: '#4ade80' }}>{m.homeScore} - {m.awayScore}</span>
                                        <span className="text-xs flex-1 truncate" style={{ color: '#e2e8f0' }}>{m.awayClub?.name}</span>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}

                    {/* Agent Scout Report */}
                    {scoutReport && isScheduled && isMyMatch && (
                        <div className="mt-4 p-4 rounded-lg" style={{ background: '#0f172a', borderLeft: '3px solid #22d3ee' }}>
                            <h3 className="text-xs font-semibold mb-3" style={{ color: '#22d3ee' }}>
                                {t.matches.scoutReport} — {scoutReport.report.opponentName}
                            </h3>
                            <div className="space-y-1.5 text-xs">
                                {scoutReport.report.formation && (
                                    <div className="flex justify-between">
                                        <span style={{ color: '#64748b' }}>{t.analysis.tacticLabels.formation}</span>
                                        <span style={{ color: '#e2e8f0', fontWeight: 700 }}>{t.analysis.tacticValues[scoutReport.report.formation] || TACTIC_VALUE_LABELS[scoutReport.report.formation] || scoutReport.report.formation}</span>
                                    </div>
                                )}
                                {scoutReport.report.playStyle && (
                                    <div className="flex justify-between">
                                        <span style={{ color: '#64748b' }}>{t.analysis.tacticLabels.playStyle}</span>
                                        <span style={{ color: '#e2e8f0' }}>{t.analysis.tacticValues[scoutReport.report.playStyle] || TACTIC_VALUE_LABELS[scoutReport.report.playStyle] || scoutReport.report.playStyle}</span>
                                    </div>
                                )}
                                {scoutReport.report.pressing && (
                                    <div className="flex justify-between">
                                        <span style={{ color: '#64748b' }}>{t.analysis.tacticLabels.pressing}</span>
                                        <span style={{ color: '#e2e8f0' }}>{t.analysis.tacticValues[scoutReport.report.pressing] || TACTIC_VALUE_LABELS[scoutReport.report.pressing] || scoutReport.report.pressing}</span>
                                    </div>
                                )}
                                {scoutReport.report.tackling && (
                                    <div className="flex justify-between">
                                        <span style={{ color: '#64748b' }}>{t.analysis.tacticLabels.tackling}</span>
                                        <span style={{ color: '#e2e8f0' }}>{t.analysis.tacticValues[scoutReport.report.tackling] || TACTIC_VALUE_LABELS[scoutReport.report.tackling] || scoutReport.report.tackling}</span>
                                    </div>
                                )}
                                {scoutReport.report.defensiveLine && (
                                    <div className="flex justify-between">
                                        <span style={{ color: '#64748b' }}>{t.analysis.tacticLabels.defensiveLine}</span>
                                        <span style={{ color: '#e2e8f0' }}>{t.analysis.tacticValues[scoutReport.report.defensiveLine] || TACTIC_VALUE_LABELS[scoutReport.report.defensiveLine] || scoutReport.report.defensiveLine}</span>
                                    </div>
                                )}
                                {scoutReport.report.attackStyle && (
                                    <div className="flex justify-between">
                                        <span style={{ color: '#64748b' }}>{t.analysis.tacticLabels.attackStyle}</span>
                                        <span style={{ color: '#e2e8f0' }}>{t.analysis.tacticValues[scoutReport.report.attackStyle] || TACTIC_VALUE_LABELS[scoutReport.report.attackStyle] || scoutReport.report.attackStyle}</span>
                                    </div>
                                )}
                                {scoutReport.report.attackZone && (
                                    <div className="flex justify-between">
                                        <span style={{ color: '#64748b' }}>{t.analysis.tacticLabels.attackZone}</span>
                                        <span style={{ color: '#e2e8f0' }}>{t.analysis.tacticValues[scoutReport.report.attackZone] || TACTIC_VALUE_LABELS[scoutReport.report.attackZone] || scoutReport.report.attackZone}</span>
                                    </div>
                                )}
                                {scoutReport.report.squadAvgOvr !== undefined && (
                                    <div className="flex justify-between">
                                        <span style={{ color: '#64748b' }}>{t.analysis.tacticLabels.squadAvgOvr}</span>
                                        <span style={{ color: '#22d3ee', fontWeight: 700 }}>{scoutReport.report.squadAvgOvr}</span>
                                    </div>
                                )}
                            </div>
                            <p className="text-[10px] mt-2" style={{ color: '#64748b' }}>{t.matches.agentTierIntel.replace('{tier}', scoutReport.agentTier)}</p>
                        </div>
                    )}

                    {/* Prediction for scheduled non-own matches */}
                    {isScheduled && !isMyMatch && !prediction && (
                        <div className="mt-4 p-4 rounded-lg" style={{ background: '#0f172a', borderLeft: '3px solid #f59e0b' }}>
                            <h3 className="text-xs font-semibold mb-3" style={{ color: '#fbbf24' }}>{t.matches.predictThis}</h3>
                            <div className="flex items-center gap-3 flex-wrap">
                                <span className="text-xs truncate max-w-[100px]" style={{ color: '#94a3b8' }}>{match.homeClub?.name}</span>
                                <input type="number" min="0" max="20" value={predHome} onChange={e => setPredHome(e.target.value)}
                                    className="input-dark w-16 text-center text-lg font-bold py-2" style={{ letterSpacing: 2 }} />
                                <span className="text-sm font-bold" style={{ color: '#64748b' }}>-</span>
                                <input type="number" min="0" max="20" value={predAway} onChange={e => setPredAway(e.target.value)}
                                    className="input-dark w-16 text-center text-lg font-bold py-2" style={{ letterSpacing: 2 }} />
                                <span className="text-xs truncate max-w-[100px]" style={{ color: '#94a3b8' }}>{match.awayClub?.name}</span>
                                <button onClick={submitPrediction} disabled={predSaving}
                                    className="px-4 py-2 rounded-lg text-xs font-semibold ml-auto"
                                    style={{ background: '#f59e0b', color: '#000' }}>
                                    {predSaving ? '...' : t.matches.predictBtn}
                                </button>
                            </div>
                            <p className="text-[10px] mt-2" style={{ color: '#64748b' }}>{t.matches.predictReward}</p>
                        </div>
                    )}

                    {prediction && (
                        <div className="mt-4 p-4 rounded-lg" style={{ background: '#0f172a', borderLeft: `3px solid ${prediction.points > 0 ? '#22c55e' : '#64748b'}` }}>
                            <h3 className="text-xs font-semibold mb-1" style={{ color: prediction.points > 0 ? '#4ade80' : '#94a3b8' }}>{t.matches.yourPrediction}</h3>
                            <div className="flex items-center gap-2">
                                <span className="text-sm font-bold" style={{ color: '#e2e8f0' }}>{prediction.predHome} - {prediction.predAway}</span>
                                {prediction.points > 0 && (
                                    <span className="text-xs px-2 py-0.5 rounded-full" style={{ background: '#22c55e22', color: '#4ade80' }}>
                                        +${(prediction.points * 5000).toLocaleString()}
                                    </span>
                                )}
                            </div>
                        </div>
                    )}
                </div>
            </motion.div>
        </motion.div>
    );
};

const Matches = () => {
    const { t } = useLocale();
    const [fixtures, setFixtures] = useState([]);
    const [history, setHistory] = useState([]);
    const [favFixtures, setFavFixtures] = useState([]);
    const [favHistory, setFavHistory] = useState([]);
    const [selectedMatch, setSelectedMatch] = useState(null);
    const [tab, setTab] = useState('fixtures');
    const [favTab, setFavTab] = useState('fixtures');
    const [loading, setLoading] = useState(true);
    const [clubId, setClubId] = useState(null);
    const [profileClubId, setProfileClubId] = useState(null);
    const [liveAt, setLiveAt] = useState(null);
    const [countdown, setCountdown] = useState('');

    const fetchFavoriteMatches = async () => {
        try {
            const r = await api.get('/match/favorites');
            setFavFixtures(r.data.fixtures);
            setFavHistory(r.data.history);
        } catch (_) { }
    };

    const refreshAll = async () => {
        try {
            const fixRes = await api.get('/match/fixtures');
            setFixtures(fixRes.data.fixtures || fixRes.data);
            setLiveAt(fixRes.data.liveAt || null);
            const histRes = await api.get('/match/history');
            setHistory(histRes.data);
            await fetchFavoriteMatches();
        } catch (_) { }
    };

    useEffect(() => {
        const fetchData = async () => {
            try { const clubRes = await api.get('/club'); setClubId(clubRes.data.id); } catch (err) { console.error(err); }
            await refreshAll();
            setLoading(false);
        };
        fetchData();

        // Poll every 20s as fallback
        const interval = setInterval(refreshAll, 20000);

        // Socket.io: instant refresh on match start/finish
        const baseUrl = api.defaults.baseURL?.replace('/api', '') || window.location.origin;
        const socket = io(baseUrl, { transports: ['websocket', 'polling'], reconnection: true });
        socket.on('match-status-change', () => {
            setTimeout(refreshAll, 500);
        });
        // Also detect finished matches via the live-match broadcast
        const finishedIds = new Set();
        socket.on('live-match', (d) => {
            if (d.finished && !finishedIds.has(d.matchId)) {
                finishedIds.add(d.matchId);
                setTimeout(refreshAll, 1000);
            }
        });

        return () => { clearInterval(interval); socket.disconnect(); };
    }, []);

    // Countdown timer for LIVE matches
    useEffect(() => {
        if (!liveAt) { setCountdown(''); return; }
        const liveTime = new Date(liveAt).getTime();
        const matchDuration = 10 * 60 * 1000;
        let refreshed = false;
        const tick = () => {
            const remaining = (liveTime + matchDuration) - Date.now();
            if (remaining <= 0) {
                setCountdown('');
                if (!refreshed) {
                    refreshed = true;
                    refreshAll();
                }
            } else {
                const mins = Math.floor(remaining / 60000);
                const secs = Math.floor((remaining % 60000) / 1000);
                setCountdown(`${mins}:${secs.toString().padStart(2, '0')} ${t.matches.remaining}`);
            }
        };
        tick();
        const timer = setInterval(tick, 1000);
        return () => clearInterval(timer);
    }, [liveAt]);

    const loadMatchDetail = async (id) => {
        try {
            const r = await api.get(`/match/${id}`);
            setSelectedMatch(r.data);
        } catch (err) {
            console.error(err);
        }
    };

    if (loading) return (
        <div className="flex items-center justify-center" style={{ minHeight: '60vh' }}>
            <div className="w-8 h-8 border-2 rounded-full animate-spin" style={{ borderColor: '#1e293b', borderTopColor: '#22c55e' }} />
        </div>
    );

    const liveMatches = fixtures.filter(m => m.status === 'LIVE');
    const scheduledMatches = fixtures.filter(m => m.status === 'SCHEDULED');
    const items = tab === 'fixtures' ? fixtures : history;
    const favItems = favTab === 'fixtures' ? favFixtures : favHistory;
    const hasFavorites = favFixtures.length > 0 || favHistory.length > 0;

    return (
        <div className="max-w-3xl mx-auto px-3 sm:px-6 py-4 sm:py-6 space-y-4 sm:space-y-6">
            <motion.div initial={{ opacity: 0, y: -20 }} animate={{ opacity: 1, y: 0 }} className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                    <Swords size={22} style={{ color: '#4ade80' }} />
                    <h1 className="text-xl font-bold" style={{ color: '#f1f5f9' }}>{t.matches.title}</h1>
                </div>
                {liveMatches.length > 0 && (
                    <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-full animate-pulse"
                        style={{ background: '#22c55e22', border: '1px solid #22c55e44' }}>
                        <Radio size={12} style={{ color: '#4ade80' }} />
                        <span className="text-xs font-bold" style={{ color: '#4ade80' }}>{liveMatches.length} {t.matches.live}</span>
                    </div>
                )}
            </motion.div>

            {/* Live countdown banner */}
            {liveMatches.length > 0 && countdown && (
                <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }}
                    className="card p-3 flex items-center justify-center gap-2"
                    style={{ background: '#22c55e11', border: '1px solid #22c55e33' }}>
                    <Timer size={14} style={{ color: '#4ade80' }} />
                    <span className="text-sm font-semibold" style={{ color: '#4ade80' }}>{countdown}</span>
                </motion.div>
            )}

            {/* Tabs */}
            <div className="flex rounded-lg overflow-hidden" style={{ border: '1px solid #1e293b' }}>
                <button onClick={() => setTab('fixtures')} className="flex-1 px-4 py-2.5 text-sm font-medium flex items-center justify-center gap-2 transition-colors"
                    style={{ background: tab === 'fixtures' ? '#15803d' : 'transparent', color: tab === 'fixtures' ? '#fff' : '#94a3b8' }}>
                    <CalendarDays size={14} /> {t.matches.fixtures}
                </button>
                <button onClick={() => setTab('history')} className="flex-1 px-4 py-2.5 text-sm font-medium flex items-center justify-center gap-2 transition-colors"
                    style={{ background: tab === 'history' ? '#15803d' : 'transparent', color: tab === 'history' ? '#fff' : '#94a3b8' }}>
                    <Clock size={14} /> {t.matches.history}
                </button>
            </div>

            <CollapsibleInfo title={t.matches.aboutTitle} icon={Swords}>
                <p>{t.matches.aboutP1}</p>
                <p className="mt-1">{t.matches.aboutP2}</p>
                <p className="mt-1">{t.matches.aboutP3}</p>
            </CollapsibleInfo>

            {/* Match List */}
            <div className="space-y-3">
                {items.length > 0 ? (
                    items.map((m, i) => <MatchCard key={m.id} match={m} clubId={clubId} onClick={() => loadMatchDetail(m.id)} delay={i * 0.05} />)
                ) : (
                    <div className="card p-8 text-center">
                        <Trophy size={32} className="mx-auto mb-3" style={{ color: '#1e293b' }} />
                        <p className="text-sm" style={{ color: '#475569' }}>
                            {tab === 'fixtures' ? t.matches.noFixtures : t.matches.noHistory}
                        </p>
                    </div>
                )}
            </div>

            {/* Favorite Teams Section */}
            {hasFavorites && (
                <>
                    <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }}
                        className="flex items-center gap-3 pt-4">
                        <Star size={18} fill="#f59e0b" style={{ color: '#f59e0b' }} />
                        <h2 className="text-lg font-bold" style={{ color: '#f1f5f9' }}>{t.matches.favoriteTeams}</h2>
                    </motion.div>

                    <div className="flex rounded-lg overflow-hidden" style={{ border: '1px solid #1e293b' }}>
                        <button onClick={() => setFavTab('fixtures')} className="flex-1 px-4 py-2.5 text-sm font-medium flex items-center justify-center gap-2 transition-colors"
                            style={{ background: favTab === 'fixtures' ? '#b45309' : 'transparent', color: favTab === 'fixtures' ? '#fff' : '#94a3b8' }}>
                            <CalendarDays size={14} /> {t.matches.fixtures}
                            {favFixtures.length > 0 && <span className="text-xs px-1.5 py-0.5 rounded-full" style={{ background: '#f59e0b33', color: '#f59e0b' }}>{favFixtures.length}</span>}
                        </button>
                        <button onClick={() => setFavTab('history')} className="flex-1 px-4 py-2.5 text-sm font-medium flex items-center justify-center gap-2 transition-colors"
                            style={{ background: favTab === 'history' ? '#b45309' : 'transparent', color: favTab === 'history' ? '#fff' : '#94a3b8' }}>
                            <Clock size={14} /> {t.matches.history}
                        </button>
                    </div>

                    <div className="space-y-3">
                        {favItems.length > 0 ? (
                            favItems.map((m, i) => <MatchCard key={m.id} match={m} clubId={clubId} onClick={() => loadMatchDetail(m.id)} delay={i * 0.05} />)
                        ) : (
                            <div className="card p-6 text-center">
                                <p className="text-sm" style={{ color: '#475569' }}>
                                    {favTab === 'fixtures' ? t.matches.noFavFixtures : t.matches.noFavHistory}
                                </p>
                            </div>
                        )}
                    </div>
                </>
            )}

            {/* Match Detail Modal */}
            <AnimatePresence>
                {selectedMatch && <MatchDetail match={selectedMatch} clubId={clubId} onClose={() => setSelectedMatch(null)} onClubClick={setProfileClubId} />}
                <ClubProfileModal clubId={profileClubId} onClose={() => setProfileClubId(null)} />
            </AnimatePresence>
        </div>
    );
};

export default Matches;
