import { useEffect, useState } from 'react';
import { useLocale } from '../context/LocaleContext';
import api from '../api';
import { motion } from 'framer-motion';
import { BarChart2, Target, Handshake, Square, AlertOctagon, Info } from 'lucide-react';
import CollapsibleInfo from '../components/CollapsibleInfo';

const POS_COLORS = { GK: '#f59e0b', DEF: '#3b82f6', MID: '#22c55e', ATT: '#ef4444' };

const StatTable = ({ title, icon: Icon, iconColor, data, statKey, badge, noDataText }) => (
    <motion.div initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} className="card p-4">
        <div className="flex items-center gap-2 mb-4">
            <Icon size={16} style={{ color: iconColor }} />
            <span className="text-sm font-semibold" style={{ color: '#e2e8f0' }}>{title}</span>
        </div>
        {data.length === 0 ? (
            <p className="text-xs text-center py-4" style={{ color: '#475569' }}>{noDataText}</p>
        ) : (
            <div className="space-y-2">
                {data.map((entry, idx) => {
                    const p = entry.player;
                    return (
                        <div key={entry.playerId}
                            className="flex items-center gap-3 py-2 px-3 rounded-lg"
                            style={{ background: idx === 0 ? '#15803d15' : '#0f172a', border: `1px solid ${idx === 0 ? '#22c55e33' : 'transparent'}` }}>
                            <span className="text-xs font-bold w-5 text-center" style={{ color: idx === 0 ? '#fbbf24' : '#475569' }}>
                                {idx + 1}
                            </span>
                            <div className="flex-1 min-w-0">
                                <p className="text-xs font-semibold truncate" style={{ color: '#e2e8f0' }}>
                                    {p.firstName} {p.lastName}
                                </p>
                                <div className="flex items-center gap-2 mt-0.5">
                                    <span className="text-[10px] font-bold px-1 rounded"
                                        style={{ background: POS_COLORS[p.position] + '33', color: POS_COLORS[p.position] }}>
                                        {p.position}
                                    </span>
                                    <span className="text-[10px] truncate" style={{ color: '#64748b' }}>
                                        {p.club?.name || '—'}
                                    </span>
                                </div>
                            </div>
                            <div className="flex items-center gap-1.5">
                                <span className="text-sm font-black" style={{ color: iconColor }}>{entry[statKey]}</span>
                                {badge && (
                                    <span className="text-[9px] px-1.5 py-0.5 rounded font-semibold"
                                        style={{ background: iconColor + '22', color: iconColor }}>
                                        {badge}
                                    </span>
                                )}
                            </div>
                        </div>
                    );
                })}
            </div>
        )}
    </motion.div>
);

const Leaderboard = () => {
    const { t } = useLocale();
    const [data, setData] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');

    useEffect(() => {
        api.get('/match/stats-leaders')
            .then(res => setData(res.data))
            .catch(() => setError('Failed to load stats.'))
            .finally(() => setLoading(false));
    }, []);

    if (loading) return (
        <div className="flex items-center justify-center" style={{ minHeight: '60vh' }}>
            <div className="w-8 h-8 border-2 rounded-full animate-spin" style={{ borderColor: '#1e293b', borderTopColor: '#22c55e' }} />
        </div>
    );

    return (
        <div className="max-w-5xl mx-auto p-3 sm:p-6 space-y-4 sm:space-y-6">
            <motion.div initial={{ opacity: 0, y: -20 }} animate={{ opacity: 1, y: 0 }} className="flex items-center gap-3">
                <BarChart2 size={22} style={{ color: '#4ade80' }} />
                <div>
                    <h1 className="text-xl font-bold" style={{ color: '#f1f5f9' }}>{t.leaderboard.title}</h1>
                    <p className="text-xs" style={{ color: '#64748b' }}>{t.leaderboard.subtitle}</p>
                </div>
            </motion.div>

            {error && (
                <div className="p-3 rounded-lg text-sm" style={{ background: '#7f1d1d33', color: '#fca5a5', border: '1px solid #7f1d1d55' }}>
                    {error}
                </div>
            )}

            <CollapsibleInfo title={t.leaderboard.aboutTitle} icon={BarChart2}>
                <p>{t.leaderboard.aboutP1}</p>
                <p className="mt-1">{t.leaderboard.aboutP2}</p>
            </CollapsibleInfo>

            {data && (
                <div className="grid md:grid-cols-2 gap-6">
                    <StatTable
                        title={t.leaderboard.topScorers}
                        icon={Target}
                        iconColor="#ef4444"
                        data={data.topScorers}
                        statKey="goals"
                        badge="⚽"
                        noDataText={t.leaderboard.noData}
                    />
                    <StatTable
                        title={t.leaderboard.topAssisters}
                        icon={Handshake}
                        iconColor="#22c55e"
                        data={data.topAssisters}
                        statKey="assists"
                        badge="🎯"
                        noDataText={t.leaderboard.noData}
                    />
                    <StatTable
                        title={t.leaderboard.mostBooked}
                        icon={Square}
                        iconColor="#f59e0b"
                        data={data.mostBooked}
                        statKey="yellowCards"
                        badge="🟨"
                        noDataText={t.leaderboard.noData}
                    />
                    <StatTable
                        title={t.leaderboard.mostSentOff}
                        icon={AlertOctagon}
                        iconColor="#ef4444"
                        data={data.mostSentOff}
                        statKey="redCards"
                        badge="🟥"
                        noDataText={t.leaderboard.noData}
                    />
                </div>
            )}
        </div>
    );
};

export default Leaderboard;
