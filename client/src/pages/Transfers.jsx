import { useEffect, useState } from 'react';
import api from '../api';
import { motion } from 'framer-motion';
import { ArrowRightLeft, DollarSign, ShoppingCart, Tag, X, Check, AlertCircle } from 'lucide-react';
import { useLocale } from '../context/LocaleContext';
import CollapsibleInfo from '../components/CollapsibleInfo';
import { flag } from '../utils/flags';

const Transfers = () => {
    const { t } = useLocale();
    const [market, setMarket] = useState([]);
    const [squad, setSquad] = useState([]);
    const [club, setClub] = useState(null);
    const [tab, setTab] = useState('market');
    const [sellPlayer, setSellPlayer] = useState('');
    const [askingPrice, setAskingPrice] = useState('');
    const [loading, setLoading] = useState(true);
    const [feedback, setFeedback] = useState(null);
    const [actionLoading, setActionLoading] = useState(null);

    const fetchData = async () => {
        try {
            const marketRes = await api.get('/transfer/market');
            setMarket(marketRes.data);
            const clubRes = await api.get('/club');
            setClub(clubRes.data);
            const squadRes = await api.get('/club/squad');
            setSquad(squadRes.data);
        } catch (err) { console.error(err); }
        finally { setLoading(false); }
    };

    useEffect(() => { fetchData(); }, []);

    const buyPlayer = async (listingId) => {
        setActionLoading(listingId);
        try {
            await api.post('/transfer/buy', { listingId });
            setFeedback({ type: 'success', msg: 'Player signed successfully!' });
            fetchData();
        } catch (err) {
            setFeedback({ type: 'error', msg: err.response?.data?.error || 'Purchase failed' });
        } finally { setActionLoading(null); }
    };

    const listPlayer = async (e) => {
        e.preventDefault();
        if (!sellPlayer || !askingPrice) return;
        setActionLoading('listing');
        try {
            await api.post('/transfer/list', { playerId: sellPlayer, askingPrice: parseInt(askingPrice) });
            setFeedback({ type: 'success', msg: 'Player listed on market!' });
            setSellPlayer('');
            setAskingPrice('');
            fetchData();
        } catch (err) {
            setFeedback({ type: 'error', msg: err.response?.data?.error || 'Failed to list' });
        } finally { setActionLoading(null); }
    };

    const cancelListing = async (listingId) => {
        setActionLoading(listingId);
        try {
            await api.post('/transfer/cancel', { listingId });
            setFeedback({ type: 'success', msg: 'Listing cancelled' });
            fetchData();
        } catch (err) {
            setFeedback({ type: 'error', msg: err.response?.data?.error || 'Failed to cancel' });
        } finally { setActionLoading(null); }
    };

    if (loading) return (
        <div className="flex items-center justify-center" style={{ minHeight: '60vh' }}>
            <div className="w-8 h-8 border-2 rounded-full animate-spin" style={{ borderColor: '#1e293b', borderTopColor: '#22c55e' }} />
        </div>
    );

    const myListings = market.filter(l => l.sellerClubId === club?.id);
    const otherListings = market.filter(l => l.sellerClubId !== club?.id);

    return (
        <div className="max-w-4xl mx-auto p-3 sm:p-6 space-y-4 sm:space-y-6">
            <motion.div initial={{ opacity: 0, y: -20 }} animate={{ opacity: 1, y: 0 }} className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                    <ArrowRightLeft size={22} style={{ color: '#4ade80' }} />
                    <div>
                        <h1 className="text-xl font-bold" style={{ color: '#f1f5f9' }}>{t.transfers.title}</h1>
                        <p className="text-xs" style={{ color: '#64748b' }}>Balance: ${(club?.balance || 0).toLocaleString()}</p>
                    </div>
                </div>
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

            <CollapsibleInfo title={t.transfers.aboutTitle} icon={ArrowRightLeft}>
                <p>{t.transfers.aboutP1}</p>
                <p className="mt-1">{t.transfers.aboutP2}</p>
                <p className="mt-1">{t.transfers.aboutP3}</p>
            </CollapsibleInfo>

            {/* Tabs */}
            <div className="flex rounded-lg overflow-hidden" style={{ border: '1px solid #1e293b' }}>
                <button onClick={() => setTab('market')} className="flex-1 px-4 py-2.5 text-sm font-medium flex items-center justify-center gap-2 transition-colors"
                    style={{ background: tab === 'market' ? '#15803d' : 'transparent', color: tab === 'market' ? '#fff' : '#94a3b8' }}>
                    <ShoppingCart size={14} /> {t.transfers.market}
                </button>
                <button onClick={() => setTab('sell')} className="flex-1 px-4 py-2.5 text-sm font-medium flex items-center justify-center gap-2 transition-colors"
                    style={{ background: tab === 'sell' ? '#15803d' : 'transparent', color: tab === 'sell' ? '#fff' : '#94a3b8' }}>
                    <Tag size={14} /> {t.transfers.sellPlayer}
                </button>
            </div>

            {tab === 'market' ? (
                <div className="space-y-3">
                    {/* My Listings */}
                    {myListings.length > 0 && (
                        <div>
                            <h3 className="text-xs font-semibold mb-2" style={{ color: '#f59e0b' }}>YOUR LISTINGS</h3>
                            {myListings.map((l, i) => (
                                <motion.div key={l.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }}
                                    className="card p-4 mb-2 flex items-center gap-3">
                                    <div className="w-9 h-9 rounded-lg flex items-center justify-center text-xs font-black" style={{ background: '#f59e0b22', color: '#f59e0b' }}>{l.player?.overall}</div>
                                    <div className="flex-1">
                                        <p className="text-sm font-semibold" style={{ color: '#f1f5f9' }}>{l.player?.firstName} {l.player?.lastName}</p>
                                        <span className={`pos-${l.player?.position?.toLowerCase()}`}>{l.player?.position}</span>
                                    </div>
                                    <span className="text-sm font-bold" style={{ color: '#4ade80' }}>${l.askingPrice?.toLocaleString()}</span>
                                    <button onClick={() => cancelListing(l.id)} disabled={actionLoading === l.id}
                                        className="btn-danger text-xs px-3 py-1.5 flex items-center gap-1">
                                        <X size={12} /> {t.transfers.cancelListing}
                                    </button>
                                </motion.div>
                            ))}
                        </div>
                    )}

                    {/* Other Listings */}
                    {otherListings.length > 0 ? (
                        otherListings.map((l, i) => (
                            <motion.div key={l.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }}
                                className="card p-4 flex items-center gap-3">
                                <div className="w-9 h-9 rounded-lg flex items-center justify-center text-xs font-black" style={{ background: '#3b82f622', color: '#60a5fa' }}>{l.player?.overall}</div>
                                <div className="flex-1 min-w-0">
                                    <p className="text-sm font-semibold truncate" style={{ color: '#f1f5f9' }}>{l.player?.firstName} {l.player?.lastName}</p>
                                    <div className="flex items-center gap-2">
                                        <span className={`pos-${l.player?.position?.toLowerCase()}`}>{l.player?.position}</span>
                                        <span className="text-xs" style={{ color: '#64748b' }}>{l.player?.age}y · {flag(l.player?.nationality)} {l.player?.nationality}</span>
                                        {l.player?.value && <span className="text-xs" style={{ color: '#94a3b8' }}>Val: ${l.player.value.toLocaleString()}</span>}
                                    </div>
                                </div>
                                <span className="text-sm font-bold" style={{ color: '#4ade80' }}>${l.askingPrice?.toLocaleString()}</span>
                                <button onClick={() => buyPlayer(l.id)} disabled={actionLoading === l.id}
                                    className="btn-primary text-xs px-3 py-1.5 flex items-center gap-1">
                                    {actionLoading === l.id ? <div className="w-3 h-3 border-2 border-white/30 border-t-white rounded-full animate-spin" /> : <><DollarSign size={12} /> {t.transfers.buyBtn}</>}
                                </button>
                            </motion.div>
                        ))
                    ) : (
                        <div className="card p-8 text-center">
                            <ShoppingCart size={32} className="mx-auto mb-3" style={{ color: '#1e293b' }} />
                            <p className="text-sm" style={{ color: '#475569' }}>No players on the market right now</p>
                        </div>
                    )}
                </div>
            ) : (
                <motion.div initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} className="card p-6">
                    <h3 className="text-sm font-semibold mb-4" style={{ color: '#e2e8f0' }}>{t.transfers.listTitle}</h3>
                    <form className="space-y-4" onSubmit={listPlayer}>
                        <div>
                            <label className="block text-xs font-medium mb-1.5" style={{ color: '#94a3b8' }}>Select Player</label>
                            <select value={sellPlayer} onChange={e => {
                                setSellPlayer(e.target.value);
                                const selected = squad.find(p => p.id === e.target.value);
                                if (selected?.value) setAskingPrice(String(selected.value));
                            }} className="input-dark w-full" required>
                                <option value="">Choose a player...</option>
                                {squad.map(p => (
                                    <option key={p.id} value={p.id}>{p.firstName} {p.lastName} ({p.position} · OVR {p.overall} · ${(p.value || 0).toLocaleString()})</option>
                                ))}
                            </select>
                        </div>
                        <div>
                            <label className="block text-xs font-medium mb-1.5" style={{ color: '#94a3b8' }}>Asking Price ($)</label>
                            <div className="relative">
                                <DollarSign size={16} className="absolute left-3 top-1/2 -translate-y-1/2" style={{ color: '#475569' }} />
                                <input type="number" min="1000" required className="input-dark w-full pl-10" placeholder="100000"
                                    value={askingPrice} onChange={e => setAskingPrice(e.target.value)} />
                            </div>
                        </div>
                        <button type="submit" disabled={actionLoading === 'listing'} className="btn-primary w-full py-2.5 flex items-center justify-center gap-2">
                            {actionLoading === 'listing' ? <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" /> : <><Tag size={14} /> {t.transfers.listBtn}</>}
                        </button>
                    </form>
                </motion.div>
            )}
        </div>
    );
};

export default Transfers;
