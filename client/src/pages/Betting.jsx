import { useEffect, useState, useCallback } from 'react';
import api from '../api';
import { motion, AnimatePresence } from 'framer-motion';
import { Ticket, Trash2, ChevronDown, ChevronUp, CheckCircle, XCircle, Clock, Trophy } from 'lucide-react';
import { useLocale } from '../context/LocaleContext';
import CollapsibleInfo from '../components/CollapsibleInfo';

const PREDICTION_LABELS = { home: '1', draw: 'X', away: '2' };
const RESULT_COLORS = { WON: '#4ade80', LOST: '#f87171', PENDING: '#f59e0b' };

function formatMoney(n) {
    return '$' + (n || 0).toLocaleString();
}

function CouponPanel({ coupon, setCoupon, balance, onBetPlaced }) {
    const { t } = useLocale();
    const [stake, setStake] = useState('');
    const [placing, setPlacing] = useState(false);
    const [err, setErr] = useState('');
    const [ok, setOk] = useState('');

    const totalOdds = coupon.reduce((acc, s) => acc * s.odds, 1);
    const stakeNum = parseInt(stake.replace(/\D/g, ''), 10) || 0;
    const potentialWin = Math.floor(stakeNum * totalOdds);

    async function handlePlace() {
        setErr('');
        setOk('');
        if (stakeNum < 5000) { setErr(t.betting.minStake); return; }
        if (coupon.length === 0) { setErr(t.betting.addSelection); return; }
        setPlacing(true);
        try {
            const response = await api.post('/betting/place', {
                selections: coupon.map(s => ({ matchId: s.matchId, prediction: s.prediction, odds: s.odds })),
                stake: stakeNum
            });

            const placedBet = response.data?.bet;
            if (placedBet) {
                setOk(`${t.betting.betPlaced} ${t.betting.odds}: ${placedBet.totalOdds.toFixed(2)} · ${t.betting.potentialWin}: ${formatMoney(placedBet.potentialWin)}`);
            } else {
                setOk(t.betting.betPlaced);
            }
            setCoupon([]);
            setStake('');
            onBetPlaced(response.data);
            setTimeout(() => setOk(''), 3000);
        } catch (e) {
            setErr(e.response?.data?.error || t.betting.betFailed);
        } finally {
            setPlacing(false);
        }
    }

    return (
        <div className="rounded-xl p-5 flex flex-col gap-4 sticky top-4"
            style={{ background: 'rgba(15,23,42,0.95)', border: '1px solid rgba(34,211,238,0.25)' }}>
            <div className="flex items-center gap-2">
                <Ticket size={16} style={{ color: '#22d3ee' }} />
                <span className="font-bold text-sm" style={{ color: '#f1f5f9' }}>{t.betting.betslip}</span>
                {coupon.length > 0 && (
                    <span className="ml-auto text-xs px-2 py-0.5 rounded-full font-bold"
                        style={{ background: 'rgba(34,211,238,0.15)', color: '#22d3ee' }}>
                        {coupon.length}/10
                    </span>
                )}
            </div>

            {coupon.length === 0 && (
                <p className="text-xs text-center py-4" style={{ color: '#475569' }}>{t.betting.clickToAdd}</p>
            )}

            {coupon.map((sel, i) => (
                <div key={sel.matchId + sel.prediction} className="flex items-center gap-2 text-xs">
                    <div className="flex-1 min-w-0">
                        <p className="truncate" style={{ color: '#e2e8f0' }}>{sel.home} vs {sel.away}</p>
                        <p style={{ color: '#94a3b8' }}>{PREDICTION_LABELS[sel.prediction]} — {sel.odds.toFixed(2)}</p>
                    </div>
                    <button onClick={() => setCoupon(c => c.filter((_, j) => j !== i))} style={{ color: '#64748b' }}>
                        <Trash2 size={13} />
                    </button>
                </div>
            ))}

            {coupon.length > 0 && (
                <>
                    <div className="border-t pt-3" style={{ borderColor: 'rgba(255,255,255,0.06)' }}>
                        <div className="flex justify-between text-xs mb-1" style={{ color: '#94a3b8' }}>
                            <span>{t.betting.totalOdds}</span>
                            <span style={{ color: '#f1f5f9', fontWeight: 700 }}>{totalOdds.toFixed(2)}</span>
                        </div>
                        <input
                            type="text"
                            inputMode="numeric"
                            placeholder={t.betting.stakePlaceholder}
                            value={stake}
                            onChange={e => setStake(e.target.value.replace(/\D/g, ''))}
                            className="w-full px-3 py-2 rounded-lg text-sm outline-none mt-2"
                            style={{ background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.1)', color: '#f1f5f9' }}
                        />
                        {stakeNum >= 5000 && (
                            <div className="flex justify-between text-xs mt-2" style={{ color: '#94a3b8' }}>
                                <span>{t.betting.potentialWin}</span>
                                <span style={{ color: '#4ade80', fontWeight: 700 }}>{formatMoney(potentialWin)}</span>
                            </div>
                        )}
                    </div>

                    {err && <p className="text-xs" style={{ color: '#f87171' }}>{err}</p>}
                    {ok && <p className="text-xs" style={{ color: '#4ade80' }}>{ok}</p>}

                    <button
                        onClick={handlePlace}
                        disabled={placing || stakeNum < 5000}
                        className="w-full py-2.5 rounded-lg font-bold text-sm transition-all"
                        style={{
                            background: stakeNum >= 5000 ? '#22d3ee' : 'rgba(100,116,139,0.2)',
                            color: stakeNum >= 5000 ? '#0f172a' : '#475569',
                            cursor: stakeNum >= 5000 ? 'pointer' : 'not-allowed',
                            opacity: placing ? 0.7 : 1
                        }}>
                        {placing ? t.betting.placing : t.betting.placeBet}
                    </button>
                </>
            )}
        </div>
    );
}

function BetCard({ bet }) {
    const { t } = useLocale();
    const [open, setOpen] = useState(bet.status === 'PENDING');
    const statusColor = RESULT_COLORS[bet.status] || '#94a3b8';

    return (
        <div className="rounded-xl overflow-hidden" style={{ border: '1px solid rgba(255,255,255,0.07)' }}>
            <button
                className="w-full flex items-center justify-between gap-3 px-4 py-3 text-left flex-wrap sm:flex-nowrap"
                style={{ background: 'rgba(15,23,42,0.7)' }}
                onClick={() => setOpen(o => !o)}>
                <div className="flex items-center gap-2 sm:gap-3 text-xs sm:text-sm flex-wrap shrink-0">
                    {bet.status === 'WON' ? <CheckCircle size={15} style={{ color: '#4ade80' }} className="shrink-0" />
                        : bet.status === 'LOST' ? <XCircle size={15} style={{ color: '#f87171' }} className="shrink-0" />
                            : <Clock size={15} style={{ color: '#f59e0b' }} className="shrink-0" />}
                    <span style={{ color: statusColor, fontWeight: 700 }}>{t.betting[bet.status.toLowerCase()]}</span>
                    <span style={{ color: '#64748b' }}>·</span>
                    <span style={{ color: '#94a3b8' }} className="whitespace-nowrap">{bet.selections.length} {t.betting.selections}</span>
                    <span style={{ color: '#64748b' }}>·</span>
                    <span style={{ color: '#94a3b8' }} className="whitespace-nowrap">{t.betting.odds} {bet.totalOdds.toFixed(2)}</span>
                </div>
                <div className="flex items-center justify-end gap-2 sm:gap-3 text-xs sm:text-sm w-full sm:w-auto mt-2 sm:mt-0">
                    <span style={{ color: '#94a3b8' }} className="whitespace-nowrap">{t.betting.stake} {formatMoney(bet.stake)}</span>
                    {bet.status === 'WON' && (
                        <span className="font-bold whitespace-nowrap" style={{ color: '#4ade80' }}>+{formatMoney(bet.potentialWin)}</span>
                    )}
                    {open ? <ChevronUp size={14} style={{ color: '#64748b' }} className="shrink-0" /> : <ChevronDown size={14} style={{ color: '#64748b' }} className="shrink-0" />}
                </div>
            </button>

            <AnimatePresence>
                {open && (
                    <motion.div initial={{ height: 0 }} animate={{ height: 'auto' }} exit={{ height: 0 }}
                        style={{ overflow: 'hidden', background: 'rgba(15,23,42,0.5)' }}>
                        <div className="px-4 py-3 flex flex-col gap-2">
                            {bet.selections.map(sel => (
                                <div key={sel.id} className="flex items-center justify-between gap-3 text-xs">
                                    <div className="flex-1 min-w-0">
                                        <p style={{ color: '#e2e8f0' }} className="truncate">{sel.homeClubName} vs {sel.awayClubName}</p>
                                        <p style={{ color: '#64748b' }} className="truncate">
                                            {t.betting.pick}: <span style={{ color: '#94a3b8' }}>{PREDICTION_LABELS[sel.prediction]}</span>
                                            {sel.result && <> · {t.betting.result}: <span style={{ color: '#cbd5e1' }}>{PREDICTION_LABELS[sel.result] || sel.result}</span></>}
                                        </p>
                                    </div>
                                    <div className="flex items-center gap-2 shrink-0">
                                        <span style={{ color: '#94a3b8' }}>{sel.odds.toFixed(2)}</span>
                                        {sel.won === true && <CheckCircle size={12} style={{ color: '#4ade80' }} />}
                                        {sel.won === false && <XCircle size={12} style={{ color: '#f87171' }} />}
                                        {sel.won === null && <Clock size={12} style={{ color: '#f59e0b' }} />}
                                    </div>
                                </div>
                            ))}
                        </div>
                    </motion.div>
                )}
            </AnimatePresence>
        </div>
    );
}

export default function Betting() {
    const { t } = useLocale();
    const [tab, setTab] = useState('fixtures');
    const [fixtures, setFixtures] = useState([]);
    const [myBets, setMyBets] = useState([]);
    const [coupon, setCoupon] = useState([]);
    const [loadingFixtures, setLoadingFixtures] = useState(true);
    const [loadingBets, setLoadingBets] = useState(false);
    const [balance, setBalance] = useState(null);

    const pendingCount = myBets.filter(b => b.status === 'PENDING').length;

    useEffect(() => {
        fetchFixtures();
        api.get('/club').then(r => setBalance(r.data.balance)).catch(() => { });
    }, []);

    useEffect(() => {
        if (tab === 'my-bets') fetchMyBets();
    }, [tab]);

    async function fetchFixtures() {
        setLoadingFixtures(true);
        try {
            const res = await api.get('/betting/fixtures');
            setFixtures(res.data);
        } catch (e) {
            // ignore
        } finally {
            setLoadingFixtures(false);
        }
    }

    async function fetchMyBets() {
        setLoadingBets(true);
        try {
            const res = await api.get('/betting/my-bets');
            setMyBets(res.data);
        } catch (e) {
            // ignore
        } finally {
            setLoadingBets(false);
        }
    }

    function toggleSelection(fixture, prediction) {
        const key = fixture.id;
        // Remove if same match already in coupon (regardless of prediction)
        const existing = coupon.findIndex(s => s.matchId === key);
        if (existing !== -1) {
            if (coupon[existing].prediction === prediction) {
                setCoupon(c => c.filter((_, i) => i !== existing));
                return;
            }
            // Replace prediction
            setCoupon(c => c.map((s, i) => i === existing ? { ...s, prediction, odds: fixture.odds[prediction] } : s));
            return;
        }
        if (coupon.length >= 10) return;
        setCoupon(c => [...c, {
            matchId: key,
            home: fixture.homeClubName,
            away: fixture.awayClubName,
            prediction,
            odds: fixture.odds[prediction]
        }]);
    }

    function onBetPlaced(result) {
        fetchFixtures();
        if (typeof result?.newBalance === 'number') {
            setBalance(result.newBalance);
        } else {
            api.get('/club').then(r => setBalance(r.data.balance)).catch(() => { });
        }
        fetchMyBets();
    }

    const tabStyle = (tabId) => ({
        padding: '8px 20px',
        borderRadius: '8px',
        fontWeight: 600,
        fontSize: '0.85rem',
        cursor: 'pointer',
        transition: 'all 0.2s',
        background: tab === tabId ? '#22d3ee' : 'transparent',
        color: tab === tabId ? '#0f172a' : '#94a3b8',
        border: 'none',
        outline: 'none'
    });

    return (
        <div className="max-w-6xl mx-auto px-3 sm:px-4 py-4 sm:py-8">
            <div className="flex items-center justify-between mb-6">
                <div>
                    <h1 className="text-3xl font-bold flex items-center gap-3" style={{ color: '#f1f5f9' }}>
                        <Ticket size={28} style={{ color: '#22d3ee' }} /> {t.betting.title}
                    </h1>
                    <p className="text-sm mt-1" style={{ color: '#94a3b8' }}>{t.betting.subtitle}</p>
                </div>
                {balance !== null && (
                    <div className="px-4 py-2 rounded-lg" style={{ background: 'rgba(34,211,238,0.1)', border: '1px solid rgba(34,211,238,0.2)' }}>
                        <p className="text-xs" style={{ color: '#94a3b8' }}>{t.betting.balance}</p>
                        <p className="text-lg font-bold" style={{ color: '#22d3ee' }}>${balance.toLocaleString()}</p>
                    </div>
                )}
            </div>

            <CollapsibleInfo title={t.betting.aboutTitle} icon={Ticket} color="#22d3ee">
                <p>{t.betting.aboutP1}</p>
                <p className="mt-1">{t.betting.aboutP2}</p>
                <p className="mt-1">{t.betting.aboutP3}</p>
            </CollapsibleInfo>

            <div className="flex gap-2 mb-6 p-1 rounded-xl w-fit" style={{ background: 'rgba(255,255,255,0.04)' }}>
                <button style={tabStyle('fixtures')} onClick={() => setTab('fixtures')}>{t.matches.fixtures}</button>
                <button style={tabStyle('my-bets')} onClick={() => setTab('my-bets')}>
                    {t.betting.myBets} {pendingCount > 0 && `(${pendingCount} ${t.betting.pending.toLowerCase()})`}
                </button>
            </div>

            {tab === 'fixtures' && (
                <div className="flex gap-6 flex-col lg:flex-row">
                    <div className="flex-1">
                        {loadingFixtures && (
                            <div className="flex items-center justify-center py-16">
                                <div className="w-8 h-8 border-2 rounded-full animate-spin"
                                    style={{ borderColor: '#22d3ee', borderTopColor: 'transparent' }} />
                            </div>
                        )}
                        {!loadingFixtures && fixtures.length === 0 && (
                            <div className="text-center py-16" style={{ color: '#475569' }}>
                                <Trophy size={40} className="mx-auto mb-3 opacity-30" />
                                <p>{t.betting.noFixtures}</p>
                            </div>
                        )}
                        {!loadingFixtures && fixtures.map((f, i) => {
                            const sel = coupon.find(s => s.matchId === f.id);
                            return (
                                <motion.div key={f.id}
                                    initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.04 }}
                                    className="rounded-xl overflow-hidden mb-4 transition-colors hover:border-cyan-900/50"
                                    style={{ background: 'linear-gradient(145deg, #0f172a, #111827)', border: '1px solid rgba(255,255,255,0.07)', boxShadow: '0 4px 20px -10px rgba(0,0,0,0.5)' }}>

                                    {/* Sub-header */}
                                    <div className="px-4 py-2 border-b flex justify-between items-center" style={{ borderColor: 'rgba(255,255,255,0.05)', backgroundColor: 'rgba(0,0,0,0.2)' }}>
                                        <div className="flex items-center gap-2">
                                            <Trophy size={11} style={{ color: '#22d3ee' }} />
                                            <span className="text-[10px] uppercase font-bold tracking-wider" style={{ color: '#94a3b8' }}>
                                                {f.league?.name || f.tournament?.name || t.matches.match}
                                            </span>
                                        </div>
                                        <span className="text-[10px] font-bold tracking-wider" style={{ color: '#64748b' }}>
                                            {f.scheduledAt ? new Date(f.scheduledAt).toLocaleString([], { month: 'short', day: '2-digit', hour: '2-digit', minute: '2-digit' }) : '—'}
                                        </span>
                                    </div>

                                    {/* Main Content */}
                                    <div className="p-4 flex flex-col lg:flex-row items-center justify-between gap-4">
                                        <div className="flex-1 w-full flex items-center justify-between gap-3">
                                            <div className="flex-1 min-w-0 text-right">
                                                <p className="font-medium text-sm sm:text-base truncate text-slate-200 tracking-wide">{f.homeClubName}</p>
                                            </div>
                                            <span className="text-[10px] font-black px-2 py-0.5 rounded" style={{ background: '#1e293b', color: '#64748b' }}>v</span>
                                            <div className="flex-1 min-w-0 text-left">
                                                <p className="font-medium text-sm sm:text-base truncate text-slate-200 tracking-wide">{f.awayClubName}</p>
                                            </div>
                                        </div>

                                        <div className="w-full lg:w-auto flex rounded-xl overflow-hidden p-1 gap-1 shrink-0"
                                            style={{ background: '#020617', border: '1px solid #1e293b', boxShadow: 'inset 0 2px 4px rgba(0,0,0,0.5)' }}>
                                            {[['home', '1'], ['draw', 'X'], ['away', '2']].map(([pred, label]) => {
                                                const active = sel?.prediction === pred;
                                                return (
                                                    <button key={pred}
                                                        onClick={() => toggleSelection(f, pred)}
                                                        className="flex flex-col items-center py-2 px-3 sm:px-6 rounded-lg transition-all flex-1 lg:flex-none"
                                                        style={{
                                                            background: active ? '#22d3ee' : 'transparent',
                                                            color: active ? '#0f172a' : '#94a3b8',
                                                        }}>
                                                        <span style={{ fontSize: '10px', fontWeight: 800, opacity: active ? 0.7 : 0.5 }}>{label}</span>
                                                        <span className="text-sm font-black mt-0.5">{f.odds[pred].toFixed(2)}</span>
                                                    </button>
                                                );
                                            })}
                                        </div>
                                    </div>
                                </motion.div>
                            );
                        })}
                    </div>

                    <div className="lg:w-72 w-full">
                        <CouponPanel coupon={coupon} setCoupon={setCoupon} balance={balance} onBetPlaced={onBetPlaced} />
                    </div>
                </div>
            )}

            {tab === 'my-bets' && (
                <div>
                    {loadingBets && (
                        <div className="flex items-center justify-center py-16">
                            <div className="w-8 h-8 border-2 rounded-full animate-spin"
                                style={{ borderColor: '#22d3ee', borderTopColor: 'transparent' }} />
                        </div>
                    )}
                    {!loadingBets && myBets.length === 0 && (
                        <div className="text-center py-16" style={{ color: '#475569' }}>
                            <Ticket size={40} className="mx-auto mb-3 opacity-30" />
                            <p>{t.betting.noBetsYet}</p>
                        </div>
                    )}
                    {!loadingBets && myBets.map((bet, i) => (
                        <motion.div key={bet.id}
                            initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.04 }}
                            className="mb-3">
                            <BetCard bet={bet} />
                        </motion.div>
                    ))}
                </div>
            )}
        </div>
    );
}
