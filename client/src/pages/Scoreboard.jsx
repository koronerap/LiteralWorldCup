import { useEffect, useState } from 'react';
import api from '../api';
import { motion } from 'framer-motion';
import { Trophy, Medal, TrendingUp, TrendingDown, Minus, Star, Info, DollarSign } from 'lucide-react';
import { useLocale } from '../context/LocaleContext';
import CollapsibleInfo from '../components/CollapsibleInfo';
import ClubProfileModal from '../components/ClubProfileModal';

const Scoreboard = () => {
    const { t } = useLocale();
    const [clubs, setClubs] = useState([]);
    const [loading, setLoading] = useState(true);
    const [myClubId, setMyClubId] = useState(null);
    const [favorites, setFavorites] = useState(new Set());
    const [profileClubId, setProfileClubId] = useState(null);

    useEffect(() => {
        const fetchData = async () => {
            try { const boardRes = await api.get('/scoreboard'); setClubs(boardRes.data); } catch (err) { console.error(err); }
            try { const clubRes = await api.get('/club'); setMyClubId(clubRes.data.id); } catch (err) { console.error(err); }
            try { const favRes = await api.get('/favorite'); setFavorites(new Set(favRes.data.map(c => c.id))); } catch (err) { console.error(err); }
            setLoading(false);
        };
        fetchData();
    }, []);

    const toggleFavorite = async (clubId) => {
        try {
            if (favorites.has(clubId)) {
                await api.delete(`/favorite/${clubId}`);
                setFavorites(prev => { const s = new Set(prev); s.delete(clubId); return s; });
            } else {
                await api.post(`/favorite/${clubId}`);
                setFavorites(prev => new Set(prev).add(clubId));
            }
        } catch (err) { console.error(err); }
    };

    if (loading) return (
        <div className="flex items-center justify-center" style={{ minHeight: '60vh' }}>
            <div className="w-8 h-8 border-2 rounded-full animate-spin" style={{ borderColor: '#1e293b', borderTopColor: '#22c55e' }} />
        </div>
    );

    return (
        <>
            <div className="max-w-3xl mx-auto p-3 sm:p-6 space-y-4 sm:space-y-6">
                <motion.div initial={{ opacity: 0, y: -20 }} animate={{ opacity: 1, y: 0 }} className="flex items-center gap-3">
                    <Trophy size={22} style={{ color: '#f59e0b' }} />
                    <h1 className="text-xl font-bold" style={{ color: '#f1f5f9' }}>{t.scoreboard.title}</h1>
                </motion.div>

                <CollapsibleInfo title={t.scoreboard.aboutTitle} icon={Trophy} color="#f59e0b">
                    <p>{t.scoreboard.aboutP1}</p>
                    <p className="mt-1">{t.scoreboard.aboutP2}</p>
                    <p className="mt-1">{t.scoreboard.aboutP3}</p>
                    <div className="mt-3 pt-3" style={{ borderTop: '1px solid #1e293b' }}>
                        <div className="flex items-center gap-1.5 mb-2">
                            <DollarSign size={12} style={{ color: '#4ade80' }} />
                            <span className="text-xs font-bold" style={{ color: '#e2e8f0' }}>{t.scoreboard.matchRewards}</span>
                        </div>
                        <div className="grid grid-cols-3 gap-2 text-center text-[11px]">
                            <div className="rounded px-2 py-1.5" style={{ background: '#22c55e15' }}>
                                <p className="font-bold" style={{ color: '#22c55e' }}>{t.common.win}</p>
                                <p style={{ color: '#4ade80' }}>{t.scoreboard.rewardWin}</p>
                            </div>
                            <div className="rounded px-2 py-1.5" style={{ background: '#f59e0b15' }}>
                                <p className="font-bold" style={{ color: '#f59e0b' }}>{t.common.draw}</p>
                                <p style={{ color: '#fcd34d' }}>{t.scoreboard.rewardDraw}</p>
                            </div>
                            <div className="rounded px-2 py-1.5" style={{ background: '#ef444415' }}>
                                <p className="font-bold" style={{ color: '#ef4444' }}>{t.common.loss}</p>
                                <p style={{ color: '#f87171' }}>{t.scoreboard.rewardLoss}</p>
                            </div>
                        </div>
                        <p className="text-[10px] mt-1.5" style={{ color: '#475569' }}>{t.scoreboard.majorNote}</p>
                    </div>
                </CollapsibleInfo>

                <motion.div initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }} className="card overflow-hidden">
                    <div className="overflow-x-auto">
                        <table className="table-dark w-full">
                            <thead>
                                <tr>
                                    <th className="w-12 text-center">#</th>
                                    <th>{t.scoreboard.club}</th>
                                    <th className="text-center">{t.scoreboard.p}</th>
                                    <th className="text-center">{t.scoreboard.w}</th>
                                    <th className="text-center">{t.scoreboard.d}</th>
                                    <th className="text-center">{t.scoreboard.l}</th>
                                    <th className="text-center">{t.scoreboard.gf}</th>
                                    <th className="text-center">{t.scoreboard.ga}</th>
                                    <th className="text-center">{t.scoreboard.gd}</th>
                                    <th className="text-center">{t.scoreboard.pts}</th>
                                </tr>
                            </thead>
                            <tbody>
                                {clubs.map((club, i) => {
                                    const isMe = club.id === myClubId;
                                    const rank = i + 1;
                                    return (
                                        <motion.tr key={club.id} initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }}
                                            transition={{ delay: i * 0.03 }}
                                            style={{ background: isMe ? '#15803d15' : 'transparent', borderLeft: isMe ? '3px solid #22c55e' : '3px solid transparent' }}>
                                            <td className="text-center">
                                                <span className="text-sm font-bold" style={{
                                                    color: rank === 1 ? '#f59e0b' : rank === 2 ? '#94a3b8' : rank === 3 ? '#cd7f32' : '#64748b'
                                                }}>
                                                    {rank <= 3 ? <Medal size={16} className="inline" style={{
                                                        color: rank === 1 ? '#f59e0b' : rank === 2 ? '#94a3b8' : '#cd7f32'
                                                    }} /> : rank}
                                                </span>
                                            </td>
                                            <td>
                                                <div className="flex items-center gap-2">
                                                    {!isMe && (
                                                        <button onClick={() => toggleFavorite(club.id)} className="p-0.5 hover:scale-110 transition-transform">
                                                            <Star size={14} fill={favorites.has(club.id) ? '#f59e0b' : 'none'} style={{ color: favorites.has(club.id) ? '#f59e0b' : '#475569' }} />
                                                        </button>
                                                    )}
                                                    <span className="font-semibold text-sm cursor-pointer hover:underline" style={{ color: isMe ? '#4ade80' : '#f1f5f9' }}
                                                        onClick={() => setProfileClubId(club.id)}>
                                                        {club.name}
                                                        {isMe && <span className="text-xs opacity-60"> ({t.scoreboard.you})</span>}
                                                        {club.isBot && <span className="text-[9px] ml-1 px-1 py-0.5 rounded font-bold" style={{ background: '#64748b33', color: '#64748b' }}>BOT</span>}
                                                    </span>
                                                </div>
                                            </td>
                                            <td className="text-center text-sm" style={{ color: '#94a3b8' }}>{club.wins + club.draws + club.losses}</td>
                                            <td className="text-center text-sm font-medium" style={{ color: '#22c55e' }}>{club.wins}</td>
                                            <td className="text-center text-sm" style={{ color: '#f59e0b' }}>{club.draws}</td>
                                            <td className="text-center text-sm" style={{ color: '#ef4444' }}>{club.losses}</td>
                                            <td className="text-center text-sm" style={{ color: '#94a3b8' }}>{club.goalsFor || 0}</td>
                                            <td className="text-center text-sm" style={{ color: '#94a3b8' }}>{club.goalsAg || 0}</td>
                                            <td className="text-center text-sm font-medium" style={{ color: (club.goalsFor || 0) - (club.goalsAg || 0) > 0 ? '#22c55e' : (club.goalsFor || 0) - (club.goalsAg || 0) < 0 ? '#ef4444' : '#94a3b8' }}>
                                                {(club.goalsFor || 0) - (club.goalsAg || 0) > 0 ? '+' : ''}{(club.goalsFor || 0) - (club.goalsAg || 0)}
                                            </td>
                                            <td className="text-center">
                                                <span className="text-sm font-black" style={{ color: '#f1f5f9' }}>{club.points}</span>
                                            </td>
                                        </motion.tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                    {clubs.length === 0 && (
                        <div className="p-8 text-center">
                            <Trophy size={32} className="mx-auto mb-3" style={{ color: '#1e293b' }} />
                            <p className="text-sm" style={{ color: '#475569' }}>{t.scoreboard.noSeason}</p>
                        </div>
                    )}
                </motion.div>
            </div>
            <ClubProfileModal clubId={profileClubId} onClose={() => setProfileClubId(null)} />
        </>
    );
};

export default Scoreboard;
