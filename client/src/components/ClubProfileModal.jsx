import { useEffect, useState } from 'react';
import { X, Trophy, Bot, Clock, History, Swords, Radio, Award } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import api from '../api';

const formatTimeAgo = (dateStr) => {
    if (!dateStr) return '—';
    const diff = Date.now() - new Date(dateStr).getTime();
    const mins = Math.floor(diff / 60000);
    const hours = Math.floor(diff / 3600000);
    const days = Math.floor(diff / 86400000);
    if (mins < 1) return 'Just now';
    if (mins < 60) return `${mins}m ago`;
    if (hours < 24) return `${hours}h ago`;
    return `${days}d ago`;
};

const ClubProfileModal = ({ clubId, onClose }) => {
    const [profile, setProfile] = useState(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        if (!clubId) return;
        setLoading(true);
        api.get(`/club/profile/${clubId}`)
            .then(r => setProfile(r.data))
            .catch(() => setProfile(null))
            .finally(() => setLoading(false));
    }, [clubId]);

    const ls = profile?.leagueStats;
    const ts = profile?.tournamentStats;

    return (
        <AnimatePresence>
            {clubId && (
                <motion.div
                    className="fixed inset-0 z-50 flex items-center justify-center p-4"
                    style={{ background: 'rgba(0,0,0,0.7)' }}
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    onClick={onClose}
                >
                    <motion.div
                        className="w-full max-w-sm rounded-xl overflow-hidden max-h-[85vh] flex flex-col"
                        style={{ background: '#0f172a', border: '1px solid #1e293b' }}
                        initial={{ scale: 0.92, opacity: 0 }}
                        animate={{ scale: 1, opacity: 1 }}
                        exit={{ scale: 0.92, opacity: 0 }}
                        transition={{ type: 'spring', stiffness: 320, damping: 25 }}
                        onClick={e => e.stopPropagation()}
                    >
                        {/* Header */}
                        <div className="flex items-center justify-between px-5 py-4" style={{ background: '#0b1120', borderBottom: '1px solid #1e293b' }}>
                            <div className="flex items-center gap-2">
                                <Trophy size={16} style={{ color: '#f59e0b' }} />
                                <span className="text-sm font-bold" style={{ color: '#f1f5f9' }}>
                                    {loading ? '…' : profile?.name ?? 'Club Profile'}
                                </span>
                                {profile?.isBot && (
                                    <span className="flex items-center gap-1 text-[10px] px-1.5 py-0.5 rounded font-bold"
                                        style={{ background: '#334155', color: '#94a3b8' }}>
                                        <Bot size={10} /> BOT
                                    </span>
                                )}
                            </div>
                            <button onClick={onClose} className="p-1 rounded hover:bg-white/5 transition-colors">
                                <X size={16} style={{ color: '#64748b' }} />
                            </button>
                        </div>

                        {/* Content */}
                        <div className="p-5 overflow-y-auto">
                            {loading ? (
                                <div className="flex justify-center py-8">
                                    <div className="w-6 h-6 border-2 rounded-full animate-spin"
                                        style={{ borderColor: '#1e293b', borderTopColor: '#22c55e' }} />
                                </div>
                            ) : !profile ? (
                                <p className="text-center text-sm py-4" style={{ color: '#64748b' }}>Failed to load profile.</p>
                            ) : (
                                <div className="space-y-4">
                                    {/* League Stats (Current Season) */}
                                    {ls ? (
                                        <div className="rounded-lg p-4" style={{ background: '#0b1120', border: '1px solid #3b82f644' }}>
                                            <div className="flex items-center justify-between mb-3">
                                                <div className="flex items-center gap-1.5">
                                                    <Trophy size={13} style={{ color: '#3b82f6' }} />
                                                    <span className="text-xs font-bold" style={{ color: '#3b82f6' }}>{ls.leagueName}</span>
                                                </div>
                                                <span className="text-[10px] px-1.5 py-0.5 rounded font-bold" style={{ background: '#f59e0b22', color: '#f59e0b' }}>
                                                    #{profile.rank}
                                                </span>
                                            </div>
                                            <div className="grid grid-cols-4 gap-2 mb-3">
                                                {[
                                                    { label: 'W', value: ls.wins, color: '#22c55e' },
                                                    { label: 'D', value: ls.draws, color: '#f59e0b' },
                                                    { label: 'L', value: ls.losses, color: '#ef4444' },
                                                    { label: 'Pts', value: ls.points, color: '#4ade80' },
                                                ].map(s => (
                                                    <div key={s.label} className="text-center rounded-md py-1.5" style={{ background: '#0f172a' }}>
                                                        <p className="text-base font-bold" style={{ color: s.color }}>{s.value}</p>
                                                        <p className="text-[9px] uppercase" style={{ color: '#475569' }}>{s.label}</p>
                                                    </div>
                                                ))}
                                            </div>
                                            <div className="flex justify-between text-[11px] px-1">
                                                <span style={{ color: '#64748b' }}>GF <span className="font-bold" style={{ color: '#94a3b8' }}>{ls.goalsFor}</span></span>
                                                <span style={{ color: '#64748b' }}>GA <span className="font-bold" style={{ color: '#94a3b8' }}>{ls.goalsAg}</span></span>
                                                <span style={{ color: '#64748b' }}>GD <span className="font-bold" style={{ color: (ls.goalsFor - ls.goalsAg) > 0 ? '#22c55e' : (ls.goalsFor - ls.goalsAg) < 0 ? '#ef4444' : '#94a3b8' }}>{(ls.goalsFor - ls.goalsAg) > 0 ? '+' : ''}{ls.goalsFor - ls.goalsAg}</span></span>
                                            </div>
                                        </div>
                                    ) : (
                                        <div className="rounded-lg p-3" style={{ background: '#0b1120', border: '1px solid #1e293b' }}>
                                            <div className="flex items-center justify-between">
                                                <span className="text-xs" style={{ color: '#64748b' }}>Global Rank</span>
                                                <span className="text-lg font-black" style={{ color: '#f59e0b' }}>#{profile.rank}</span>
                                            </div>
                                        </div>
                                    )}

                                    {/* Tournament Stats (Current Season) */}
                                    {ts && (
                                        <div className="rounded-lg p-3" style={{ background: '#0b1120', border: '1px solid #f59e0b33' }}>
                                            <div className="flex items-center gap-1 mb-2">
                                                <Award size={11} style={{ color: '#f59e0b' }} />
                                                <p className="text-[10px] uppercase tracking-wider" style={{ color: '#f59e0b' }}>Tournaments ({ts.participated})</p>
                                            </div>
                                            <div className="flex justify-around mb-2">
                                                <div className="text-center">
                                                    <p className="text-sm font-bold" style={{ color: '#22c55e' }}>{ts.wins}</p>
                                                    <p className="text-[9px]" style={{ color: '#475569' }}>W</p>
                                                </div>
                                                <div className="text-center">
                                                    <p className="text-sm font-bold" style={{ color: '#f59e0b' }}>{ts.draws}</p>
                                                    <p className="text-[9px]" style={{ color: '#475569' }}>D</p>
                                                </div>
                                                <div className="text-center">
                                                    <p className="text-sm font-bold" style={{ color: '#ef4444' }}>{ts.losses}</p>
                                                    <p className="text-[9px]" style={{ color: '#475569' }}>L</p>
                                                </div>
                                            </div>
                                            <div className="flex justify-between text-[11px]">
                                                <span style={{ color: '#64748b' }}>GF <span className="font-bold" style={{ color: '#94a3b8' }}>{ts.goalsFor}</span></span>
                                                <span style={{ color: '#64748b' }}>GA <span className="font-bold" style={{ color: '#94a3b8' }}>{ts.goalsAg}</span></span>
                                            </div>
                                            {ts.trophies && ts.trophies.length > 0 && (
                                                <div className="mt-2 flex flex-wrap gap-1">
                                                    {ts.trophies.map((t, i) => (
                                                        <span key={i} className="text-[10px] px-1.5 py-0.5 rounded font-semibold"
                                                            style={{ background: '#f59e0b22', color: '#fbbf24' }}>
                                                            🏆 {t}
                                                        </span>
                                                    ))}
                                                </div>
                                            )}
                                        </div>
                                    )}

                                    {/* Last Active */}
                                    <div className="flex items-center gap-2 px-1">
                                        <Clock size={12} style={{ color: '#475569' }} />
                                        <span className="text-xs" style={{ color: '#475569' }}>
                                            {profile.isBot ? 'Bot club — no activity' : `Last active: ${formatTimeAgo(profile.lastActiveAt)}`}
                                        </span>
                                    </div>

                                    {/* Name History */}
                                    {profile.nameHistory && profile.nameHistory.length > 0 && (
                                        <div className="rounded-lg p-3" style={{ background: '#0b1120', border: '1px solid #1e293b' }}>
                                            <div className="flex items-center gap-1 mb-2">
                                                <History size={11} style={{ color: '#475569' }} />
                                                <p className="text-[10px] uppercase tracking-wider" style={{ color: '#475569' }}>Previous Names</p>
                                            </div>
                                            <div className="space-y-1">
                                                {profile.nameHistory.map((h, i) => (
                                                    <div key={i} className="flex items-center justify-between">
                                                        <span className="text-xs" style={{ color: '#94a3b8' }}>{h.oldName}</span>
                                                        <span className="text-[10px]" style={{ color: '#475569' }}>{new Date(h.changedAt).toLocaleDateString()}</span>
                                                    </div>
                                                ))}
                                            </div>
                                        </div>
                                    )}

                                    {/* Upcoming Matches */}
                                    {profile.upcomingMatches && profile.upcomingMatches.length > 0 && (
                                        <div className="rounded-lg p-3" style={{ background: '#0b1120', border: '1px solid #1e293b' }}>
                                            <div className="flex items-center gap-1 mb-2">
                                                <Radio size={11} style={{ color: '#475569' }} />
                                                <p className="text-[10px] uppercase tracking-wider" style={{ color: '#475569' }}>Upcoming Matches</p>
                                            </div>
                                            <div className="space-y-1.5">
                                                {profile.upcomingMatches.map((m) => {
                                                    const isHome = m.homeClub.id === profile.id;
                                                    const isLive = m.status === 'LIVE';
                                                    return (
                                                        <div key={m.id} className="flex items-center gap-2 py-1 px-2 rounded" style={{ background: '#0f172a' }}>
                                                            <span className="text-[10px] font-black w-10 text-center" style={{ color: isLive ? '#4ade80' : '#f59e0b' }}>
                                                                {isLive ? 'LIVE' : 'NEXT'}
                                                            </span>
                                                            <div className="flex-1 flex items-center justify-between min-w-0">
                                                                <span className="text-[11px] truncate" style={{ color: isHome ? '#f1f5f9' : '#94a3b8' }}>{m.homeClub.name}</span>
                                                                <span className="text-[11px] font-bold mx-2 shrink-0" style={{ color: '#f1f5f9' }}>
                                                                    {isLive ? `${m.homeScore} - ${m.awayScore}` : 'vs'}
                                                                </span>
                                                                <span className="text-[11px] truncate text-right" style={{ color: !isHome ? '#f1f5f9' : '#94a3b8' }}>{m.awayClub.name}</span>
                                                            </div>
                                                            <span className="text-[10px] shrink-0" style={{ color: '#64748b' }}>
                                                                {isLive
                                                                    ? 'Now'
                                                                    : (m.scheduledAt ? new Date(m.scheduledAt).toLocaleDateString() : '—')}
                                                            </span>
                                                        </div>
                                                    );
                                                })}
                                            </div>
                                        </div>
                                    )}

                                    {/* Recent Matches */}
                                    {profile.recentMatches && profile.recentMatches.length > 0 && (
                                        <div className="rounded-lg p-3" style={{ background: '#0b1120', border: '1px solid #1e293b' }}>
                                            <div className="flex items-center gap-1 mb-2">
                                                <Swords size={11} style={{ color: '#475569' }} />
                                                <p className="text-[10px] uppercase tracking-wider" style={{ color: '#475569' }}>Recent Matches</p>
                                            </div>
                                            <div className="space-y-1.5">
                                                {profile.recentMatches.map((m) => {
                                                    const isHome = m.homeClub.id === profile.id;
                                                    const won = isHome ? m.homeScore > m.awayScore : m.awayScore > m.homeScore;
                                                    const drew = m.homeScore === m.awayScore;
                                                    const resultColor = won ? '#22c55e' : drew ? '#f59e0b' : '#ef4444';
                                                    const resultLabel = won ? 'W' : drew ? 'D' : 'L';
                                                    return (
                                                        <div key={m.id} className="flex items-center gap-2 py-1 px-2 rounded" style={{ background: '#0f172a' }}>
                                                            <span className="text-[10px] font-black w-4 text-center" style={{ color: resultColor }}>{resultLabel}</span>
                                                            {m.matchType === 'league'
                                                                ? <Trophy size={10} style={{ color: '#3b82f6', flexShrink: 0 }} />
                                                                : <Award size={10} style={{ color: '#f59e0b', flexShrink: 0 }} />}
                                                            <div className="flex-1 flex items-center justify-between min-w-0">
                                                                <span className="text-[11px] truncate" style={{ color: isHome ? '#f1f5f9' : '#94a3b8' }}>{m.homeClub.name}</span>
                                                                <span className="text-[11px] font-bold mx-2 shrink-0" style={{ color: '#f1f5f9' }}>
                                                                    {m.homeScore} - {m.awayScore}
                                                                    {m.penaltyHome != null && <span className="text-[9px] opacity-60"> ({m.penaltyHome}-{m.penaltyAway}p)</span>}
                                                                </span>
                                                                <span className="text-[11px] truncate text-right" style={{ color: !isHome ? '#f1f5f9' : '#94a3b8' }}>{m.awayClub.name}</span>
                                                            </div>
                                                        </div>
                                                    );
                                                })}
                                            </div>
                                        </div>
                                    )}
                                </div>
                            )}
                        </div>
                    </motion.div>
                </motion.div>
            )}
        </AnimatePresence>
    );
};

export default ClubProfileModal;
