import { useEffect, useState } from 'react';
import api from '../api';
import { motion } from 'framer-motion';
import { CalendarDays, ChevronRight, Trophy, RotateCcw, AlertCircle, Check } from 'lucide-react';
import { useLocale } from '../context/LocaleContext';

const Seasons = () => {
    const { t } = useLocale();
    const [current, setCurrent] = useState(null);
    const [history, setHistory] = useState([]);
    const [loading, setLoading] = useState(true);
    const [ending, setEnding] = useState(false);
    const [feedback, setFeedback] = useState(null);
    const [expandedSeason, setExpandedSeason] = useState(null);

    const fetchData = async () => {
        try {
            const curRes = await api.get('/season/current');
            setCurrent(curRes.data);
            const histRes = await api.get('/season/history');
            setHistory(histRes.data);
        } catch (err) { console.error(err); }
        finally { setLoading(false); }
    };

    useEffect(() => { fetchData(); }, []);

    const endSeason = async () => {
        if (!window.confirm(t.seasons.endSeasonConfirm)) return;
        setEnding(true);
        try {
            await api.post('/season/end');
            setFeedback({ type: 'success', msg: t.seasons.seasonEnded });
            fetchData();
        } catch (err) {
            setFeedback({ type: 'error', msg: err.response?.data?.error || t.seasons.endFailed });
        } finally { setEnding(false); }
    };

    if (loading) return (
        <div className="flex items-center justify-center" style={{ minHeight: '60vh' }}>
            <div className="w-8 h-8 border-2 rounded-full animate-spin" style={{ borderColor: '#1e293b', borderTopColor: '#22c55e' }} />
        </div>
    );

    return (
        <div className="max-w-3xl mx-auto p-3 sm:p-6 space-y-4 sm:space-y-6">
            <motion.div initial={{ opacity: 0, y: -20 }} animate={{ opacity: 1, y: 0 }} className="flex items-center gap-3">
                <CalendarDays size={22} style={{ color: '#4ade80' }} />
                <h1 className="text-xl font-bold" style={{ color: '#f1f5f9' }}>{t.seasons.title}</h1>
            </motion.div>

            {feedback && (
                <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }}
                    className="p-3 rounded-lg text-sm flex items-center gap-2"
                    style={{
                        background: feedback.type === 'success' ? '#22c55e15' : '#ef444415', color: feedback.type === 'success' ? '#4ade80' : '#f87171',
                        border: `1px solid ${feedback.type === 'success' ? '#22c55e33' : '#ef444433'}`
                    }}>
                    {feedback.type === 'success' ? <Check size={16} /> : <AlertCircle size={16} />}
                    {feedback.msg}
                </motion.div>
            )}

            {/* Current Season */}
            {current && (
                <motion.div initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }} className="card p-5">
                    <div className="flex items-center justify-between mb-4">
                        <div className="flex items-center gap-2">
                            <Trophy size={16} style={{ color: '#f59e0b' }} />
                            <span className="text-sm font-semibold" style={{ color: '#e2e8f0' }}>{t.seasons.season} {current.number}</span>
                            <span className="text-xs px-2 py-0.5 rounded-full" style={{ background: '#22c55e22', color: '#4ade80' }}>{t.seasons.active}</span>
                        </div>
                        <span className="text-xs" style={{ color: '#64748b' }}>{t.seasons.started} {new Date(current.startedAt).toLocaleDateString()}</span>
                    </div>
                    <button onClick={endSeason} disabled={ending}
                        className="btn-danger w-full py-2.5 flex items-center justify-center gap-2 text-sm">
                        {ending ? <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" /> :
                            <><RotateCcw size={14} /> {t.seasons.endSeason}</>}
                    </button>
                </motion.div>
            )}

            {/* Season History */}
            <div>
                <h3 className="text-sm font-semibold mb-3" style={{ color: '#64748b' }}>{t.seasons.pastSeasons.toUpperCase()}</h3>
                {history.length > 0 ? (
                    <div className="space-y-3">
                        {history.map((season, i) => (
                            <motion.div key={season.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
                                transition={{ delay: i * 0.05 }} className="card overflow-hidden">
                                <button className="w-full p-4 flex items-center justify-between text-left"
                                    onClick={() => setExpandedSeason(expandedSeason === season.id ? null : season.id)}>
                                    <div className="flex items-center gap-3">
                                        <CalendarDays size={16} style={{ color: '#64748b' }} />
                                        <span className="text-sm font-semibold" style={{ color: '#f1f5f9' }}>{t.seasons.season} {season.number}</span>
                                    </div>
                                    <div className="flex items-center gap-2">
                                        <span className="text-xs" style={{ color: '#64748b' }}>
                                            {new Date(season.startedAt).toLocaleDateString()} – {season.endedAt ? new Date(season.endedAt).toLocaleDateString() : '—'}
                                        </span>
                                        <ChevronRight size={14} style={{ color: '#475569', transform: expandedSeason === season.id ? 'rotate(90deg)' : 'none', transition: 'transform 0.2s' }} />
                                    </div>
                                </button>
                                {expandedSeason === season.id && season.records?.length > 0 && (
                                    <div className="px-4 pb-4" style={{ borderTop: '1px solid #1e293b' }}>
                                        <table className="table-dark w-full mt-3">
                                            <thead>
                                                <tr>
                                                    <th className="w-10">#</th>
                                                    <th>{t.seasons.club}</th>
                                                    <th className="text-center">{t.scoreboard.w}</th>
                                                    <th className="text-center">{t.scoreboard.d}</th>
                                                    <th className="text-center">{t.scoreboard.l}</th>
                                                    <th className="text-center">{t.seasons.gf}</th>
                                                    <th className="text-center">{t.seasons.ga}</th>
                                                    <th className="text-center">{t.scoreboard.pts}</th>
                                                </tr>
                                            </thead>
                                            <tbody>
                                                {season.records.sort((a, b) => a.rank - b.rank).map(r => (
                                                    <tr key={r.id}>
                                                        <td className="text-center text-xs font-bold" style={{ color: '#64748b' }}>{r.rank}</td>
                                                        <td className="text-sm font-medium" style={{ color: '#f1f5f9' }}>{r.clubName}</td>
                                                        <td className="text-center text-xs" style={{ color: '#22c55e' }}>{r.wins}</td>
                                                        <td className="text-center text-xs" style={{ color: '#f59e0b' }}>{r.draws}</td>
                                                        <td className="text-center text-xs" style={{ color: '#ef4444' }}>{r.losses}</td>
                                                        <td className="text-center text-xs" style={{ color: '#94a3b8' }}>{r.goalsFor}</td>
                                                        <td className="text-center text-xs" style={{ color: '#94a3b8' }}>{r.goalsAg}</td>
                                                        <td className="text-center text-sm font-bold" style={{ color: '#f1f5f9' }}>{r.points}</td>
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    </div>
                                )}
                            </motion.div>
                        ))}
                    </div>
                ) : (
                    <div className="card p-8 text-center">
                        <CalendarDays size={32} className="mx-auto mb-3" style={{ color: '#1e293b' }} />
                        <p className="text-sm" style={{ color: '#475569' }}>{t.seasons.noPast}</p>
                    </div>
                )}
            </div>
        </div>
    );
};

export default Seasons;
