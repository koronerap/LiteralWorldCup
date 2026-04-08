import { useEffect, useState } from 'react';
import api from '../api';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Trophy, DollarSign, Star, Users, Swords, TrendingUp, CalendarDays, ArrowRight, Award, BarChart3, Target, FlaskConical, Gavel, Gift } from 'lucide-react';
import { useLocale } from '../context/LocaleContext';
import { flag } from '../utils/flags';
import DailyRewardModal from '../components/DailyRewardModal';

const StatCard = ({ icon: Icon, label, value, color, delay }) => (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay, duration: 0.4 }}
        className="card p-5 flex items-center gap-4">
        <div className="w-11 h-11 rounded-xl flex items-center justify-center" style={{ background: `${color}22`, color }}>
            <Icon size={22} />
        </div>
        <div>
            <p className="text-xs font-medium" style={{ color: '#64748b' }}>{label}</p>
            <p className="text-lg font-bold" style={{ color: '#f1f5f9' }}>{value}</p>
        </div>
    </motion.div>
);

const QuickLink = ({ to, icon: Icon, label, delay }) => (
    <motion.div initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} transition={{ delay, duration: 0.3 }}>
        <Link to={to} className="card p-4 flex items-center justify-between group" style={{ display: 'flex', textDecoration: 'none' }}>
            <div className="flex items-center gap-3">
                <Icon size={18} style={{ color: '#4ade80' }} />
                <span className="text-sm font-medium" style={{ color: '#e2e8f0' }}>{label}</span>
            </div>
            <ArrowRight size={14} style={{ color: '#475569', transition: 'transform 0.2s' }} className="group-hover:translate-x-1" />
        </Link>
    </motion.div>
);

const Dashboard = () => {
    const { t } = useLocale();
    const [club, setClub] = useState(null);
    const [dashboard, setDashboard] = useState(null);
    const [nextMatch, setNextMatch] = useState(null);
    const [upcomingMatches, setUpcomingMatches] = useState([]);
    const [loading, setLoading] = useState(true);
    const [isRewardModalOpen, setIsRewardModalOpen] = useState(false);

    useEffect(() => {
        const fetchData = async () => {
            try { const clubRes = await api.get('/club'); setClub(clubRes.data); } catch (err) { console.error(err); }
            try { const dashRes = await api.get('/club/dashboard'); setDashboard(dashRes.data); } catch (err) { console.error(err); }
            try { const nextRes = await api.get('/match/next'); setNextMatch(nextRes.data); } catch { }
            try { const fixRes = await api.get('/match/fixtures'); setUpcomingMatches(fixRes.data?.fixtures || []); } catch { }
            setLoading(false);
        };
        fetchData();
    }, []);

    if (loading) return (
        <div className="flex items-center justify-center" style={{ minHeight: '60vh' }}>
            <div className="w-8 h-8 border-2 border-t-green-500 rounded-full animate-spin" style={{ borderColor: '#1e293b', borderTopColor: '#22c55e' }} />
        </div>
    );

    if (!club) return null;

    const winRate = dashboard?.totalMatches > 0 ? Math.round((club.wins / dashboard.totalMatches) * 100) : 0;
    const timeUntilMatch = nextMatch?.scheduledAt ? (() => {
        const diff = new Date(nextMatch.scheduledAt) - new Date();
        if (diff <= 0) return t.dashboard.startingSoon;
        const h = Math.floor(diff / 3600000);
        const m = Math.floor((diff % 3600000) / 60000);
        return h > 0 ? `${h}h ${m}m` : `${m}m`;
    })() : null;

    return (
        <div className="max-w-6xl mx-auto p-3 sm:p-6 space-y-4 sm:space-y-6">
            {/* Header */}
            <motion.div initial={{ opacity: 0, y: -20 }} animate={{ opacity: 1, y: 0 }} className="flex items-center justify-between">
                <div>
                    <h1 className="text-2xl font-bold" style={{ color: '#f1f5f9' }}>{club.name}</h1>
                    <p className="text-sm" style={{ color: '#64748b' }}>{t.dashboard.title}</p>
                </div>
                <div className="text-right">
                    <p className="text-xs" style={{ color: '#64748b' }}>{t.dashboard.formation}</p>
                    <p className="text-lg font-bold" style={{ color: '#4ade80' }}>{club.formation || '4-4-2'}</p>
                </div>
            </motion.div>

            {/* Daily Reward Banner */}
            <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} delay={0.05}
                className="card p-4 flex flex-col sm:flex-row items-center justify-between gap-4 border"
                style={{ borderColor: 'rgba(234,179,8,0.3)', background: 'linear-gradient(90deg, rgba(30,41,59,1) 0%, rgba(69,26,3,0.3) 100%)' }}>
                <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-full flex items-center justify-center animate-pulse" style={{ background: 'rgba(234,179,8,0.2)' }}>
                        <Gift size={20} style={{ color: '#eab308' }} />
                    </div>
                    <div>
                        <h3 className="font-bold text-sm" style={{ color: '#fef08a' }}>Daily Support {club.dailyRewardStreak > 0 ? `(🔥 Streak: ${club.dailyRewardStreak})` : ''}</h3>
                        <p className="text-xs" style={{ color: '#94a3b8' }}>Claim your rewards to keep your club funded!</p>
                    </div>
                </div>
                <div className="flex flex-col items-center">
                    <button onClick={() => setIsRewardModalOpen(true)}
                        className="px-6 py-2 rounded-lg font-bold text-sm transition-all hover:scale-105 active:scale-95"
                        style={{ background: '#eab308', color: '#451a03', boxShadow: '0 0 15px rgba(234,179,8,0.3)' }}>
                        View Rewards
                    </button>
                </div>
            </motion.div>

            {/* Stats Grid */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <StatCard icon={DollarSign} label={t.dashboard.balance} value={`$${(club.balance || 0).toLocaleString()}`} color="#22c55e" delay={0.1} />
                <StatCard icon={Trophy} label={t.dashboard.points} value={club.points || 0} color="#f59e0b" delay={0.15} />
                <StatCard icon={Users} label={t.common.player} value={`${club.players?.length || 0}`} color="#3b82f6" delay={0.2} />
                <StatCard icon={Target} label={t.dashboard.winRate} value={`${winRate}%`} color="#a855f7" delay={0.25} />
            </div>

            {/* Record Bar */}
            <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.3 }} className="card p-5">
                <div className="flex items-center gap-2 mb-4">
                    <BarChart3 size={16} style={{ color: '#4ade80' }} />
                    <span className="text-sm font-semibold" style={{ color: '#e2e8f0' }}>{t.dashboard.seasonRecord}</span>
                    <span className="text-xs ml-auto" style={{ color: '#64748b' }}>{dashboard?.totalMatches || 0} {t.common.played}</span>
                </div>
                <div className="grid grid-cols-3 gap-4 text-center">
                    <div>
                        <p className="text-2xl font-bold" style={{ color: '#22c55e' }}>{club.wins || 0}</p>
                        <p className="text-xs" style={{ color: '#64748b' }}>{t.common.win}</p>
                    </div>
                    <div>
                        <p className="text-2xl font-bold" style={{ color: '#f59e0b' }}>{club.draws || 0}</p>
                        <p className="text-xs" style={{ color: '#64748b' }}>{t.common.draw}</p>
                    </div>
                    <div>
                        <p className="text-2xl font-bold" style={{ color: '#ef4444' }}>{club.losses || 0}</p>
                        <p className="text-xs" style={{ color: '#64748b' }}>{t.common.loss}</p>
                    </div>
                </div>
            </motion.div>

            <div className="grid lg:grid-cols-2 gap-6">
                {/* Next Match */}
                <motion.div initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.35 }} className="card p-5">
                    <div className="flex items-center gap-2 mb-4">
                        <CalendarDays size={16} style={{ color: '#4ade80' }} />
                        <span className="text-sm font-semibold" style={{ color: '#e2e8f0' }}>{t.dashboard.nextMatch}</span>
                    </div>
                    {nextMatch ? (
                        <div className="text-center space-y-3">
                            <div className="flex items-center justify-center gap-4">
                                <span className="text-sm font-bold" style={{ color: '#f1f5f9' }}>{nextMatch.homeClub?.name}</span>
                                <span className="px-3 py-1 rounded-lg text-xs font-bold" style={{ background: '#15803d33', color: '#4ade80' }}>VS</span>
                                <span className="text-sm font-bold" style={{ color: '#f1f5f9' }}>{nextMatch.awayClub?.name}</span>
                            </div>
                            <div className="flex items-center justify-center gap-2">
                                <Swords size={14} style={{ color: '#64748b' }} />
                                <span className="text-xs" style={{ color: '#64748b' }}>{t.dashboard.kickoffIn} {timeUntilMatch}</span>
                            </div>
                            {/* Referee badge */}
                            {(() => {
                                let ref = null;
                                try { ref = nextMatch.refereeJson ? JSON.parse(nextMatch.refereeJson) : null; } catch { ref = null; }
                                if (!ref) return null;
                                const MOOD_COLORS = { lenient: '#4ade80', calm: '#60a5fa', neutral: '#94a3b8', strict: '#f59e0b', furious: '#ef4444' };
                                const moodId = ref.mood?.id || 'neutral';
                                const c = MOOD_COLORS[moodId] || '#94a3b8';
                                return (
                                    <div className="flex items-center justify-center gap-2">
                                        <Gavel size={12} style={{ color: c }} />
                                        <span className="text-xs" style={{ color: '#94a3b8' }}>{ref.name}</span>
                                        <span className="text-[10px] px-2 py-0.5 rounded-full font-semibold"
                                            style={{ background: c + '22', color: c, border: `1px solid ${c}44` }}>
                                            {t.analysis.refMoods[moodId] || moodId}
                                        </span>
                                    </div>
                                );
                            })()}
                            <Link to="/analysis"
                                className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-lg"
                                style={{ background: 'rgba(34,211,238,0.1)', color: '#22d3ee', textDecoration: 'none' }}>
                                <FlaskConical size={12} /> {t.dashboard.analyzeMatch}
                            </Link>
                        </div>
                    ) : (
                        <p className="text-sm text-center py-4" style={{ color: '#475569' }}>{t.dashboard.noNextMatch}</p>
                    )}
                </motion.div>

                {/* Last Match */}
                <motion.div initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.4 }} className="card p-5">
                    <div className="flex items-center gap-2 mb-4">
                        <Swords size={16} style={{ color: '#4ade80' }} />
                        <span className="text-sm font-semibold" style={{ color: '#e2e8f0' }}>{t.dashboard.lastMatch}</span>
                    </div>
                    {dashboard?.lastMatch ? (
                        <div className="text-center space-y-2">
                            <div className="flex items-center justify-center gap-4">
                                <span className="text-sm font-medium" style={{ color: '#f1f5f9' }}>{dashboard.lastMatch.homeClub?.name}</span>
                                <span className="text-xl font-black" style={{ color: '#4ade80' }}>
                                    {dashboard.lastMatch.homeScore} - {dashboard.lastMatch.awayScore}
                                </span>
                                <span className="text-sm font-medium" style={{ color: '#f1f5f9' }}>{dashboard.lastMatch.awayClub?.name}</span>
                            </div>
                            <Link to={`/matches`} className="text-xs font-medium inline-flex items-center gap-1 hover:underline" style={{ color: '#4ade80' }}>
                                {t.dashboard.viewDetails} <ArrowRight size={12} />
                            </Link>
                        </div>
                    ) : (
                        <p className="text-sm text-center py-4" style={{ color: '#475569' }}>{t.dashboard.noMatchesYet}</p>
                    )}
                </motion.div>
            </div>

            {/* Best Player */}
            {dashboard?.bestPlayer && (
                <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.45 }} className="card p-5">
                    <div className="flex items-center gap-2 mb-4">
                        <Award size={16} style={{ color: '#f59e0b' }} />
                        <span className="text-sm font-semibold" style={{ color: '#e2e8f0' }}>{t.dashboard.starPlayer}</span>
                    </div>
                    <div className="flex items-center gap-4">
                        <div className="w-12 h-12 rounded-xl flex items-center justify-center text-lg font-black" style={{ background: '#f59e0b22', color: '#f59e0b' }}>
                            {dashboard.bestPlayer.overall}
                        </div>
                        <div>
                            <p className="font-bold" style={{ color: '#f1f5f9' }}>{dashboard.bestPlayer.firstName} {dashboard.bestPlayer.lastName}</p>
                            <div className="flex items-center gap-2 mt-0.5">
                                <span className={`pos-${dashboard.bestPlayer.position?.toLowerCase()}`}>{dashboard.bestPlayer.position}</span>
                                <span className="text-xs" style={{ color: '#64748b' }}>{flag(dashboard.bestPlayer.nationality)} {dashboard.bestPlayer.nationality}</span>
                            </div>
                        </div>
                        <div className="ml-auto text-right">
                            <p className="text-xs" style={{ color: '#64748b' }}>XP</p>
                            <p className="font-bold" style={{ color: '#4ade80' }}>{dashboard.bestPlayer.xp}</p>
                        </div>
                    </div>
                </motion.div>
            )}

            {/* Upcoming Fixtures */}
            {upcomingMatches.length > 1 && (
                <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.48 }} className="card p-5">
                    <div className="flex items-center justify-between mb-4">
                        <div className="flex items-center gap-2">
                            <CalendarDays size={16} style={{ color: '#3b82f6' }} />
                            <span className="text-sm font-semibold" style={{ color: '#e2e8f0' }}>{t.dashboard.todaysFixtures}</span>
                        </div>
                        <Link to="/matches" className="text-[10px] font-medium hover:underline" style={{ color: '#64748b' }}>
                            {t.dashboard.viewDetails} <ArrowRight size={10} className="inline" />
                        </Link>
                    </div>
                    <div className="space-y-2">
                        {upcomingMatches.slice(0, 5).map((m) => {
                            const isLive = m.status === 'LIVE';
                            return (
                                <Link key={m.id} to={`/watch/${m.id}`} className="flex items-center gap-3 py-2 px-3 rounded-lg transition-colors" style={{ background: '#0f172a', textDecoration: 'none' }}
                                    onMouseEnter={e => { e.currentTarget.style.background = '#131c30'; }}
                                    onMouseLeave={e => { e.currentTarget.style.background = '#0f172a'; }}>
                                    {isLive ? (
                                        <span className="text-[10px] font-black w-12 text-center px-1.5 py-0.5 rounded" style={{ background: '#22c55e22', color: '#4ade80' }}>LIVE</span>
                                    ) : (
                                        <span className="text-[10px] font-semibold w-12 text-center" style={{ color: '#64748b' }}>
                                            {m.scheduledAt ? new Date(m.scheduledAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '—'}
                                        </span>
                                    )}
                                    <span className="text-xs font-medium truncate flex-1 text-right" style={{ color: '#e2e8f0' }}>{m.homeClub?.name}</span>
                                    <span className="text-[10px] font-bold px-2 shrink-0" style={{ color: '#64748b' }}>vs</span>
                                    <span className="text-xs font-medium truncate flex-1" style={{ color: '#e2e8f0' }}>{m.awayClub?.name}</span>
                                </Link>
                            );
                        })}
                    </div>
                </motion.div>
            )}

            {/* Quick Links */}
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.5 }}>
                <h3 className="text-sm font-semibold mb-3" style={{ color: '#64748b' }}>{t.dashboard.quickActions}</h3>
                <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    <QuickLink to="/squad" icon={Users} label={t.dashboard.manageSquad} delay={0.55} />
                    <QuickLink to="/training" icon={TrendingUp} label={t.dashboard.trainPlayers} delay={0.6} />
                    <QuickLink to="/transfers" icon={DollarSign} label={t.dashboard.transferMarket} delay={0.65} />
                    <QuickLink to="/tactics" icon={Swords} label={t.dashboard.setTactics} delay={0.7} />
                    <QuickLink to="/scout" icon={Star} label={t.dashboard.scoutPlayers} delay={0.75} />
                    <QuickLink to="/scoreboard" icon={Trophy} label={t.dashboard.leagueTable} delay={0.8} />
                </div>
            </motion.div>

            <DailyRewardModal
                isOpen={isRewardModalOpen}
                onClose={() => setIsRewardModalOpen(false)}
                club={club}
                setClub={setClub}
            />
        </div>
    );
};

export default Dashboard;
