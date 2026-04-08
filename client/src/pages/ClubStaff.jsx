import { useEffect, useState } from 'react';
import { useLocale } from '../context/LocaleContext';
import api from '../api';
import { motion, AnimatePresence } from 'framer-motion';
import { Briefcase, TrendingUp, Brain, ClipboardList, Dumbbell, Lock, CheckCircle, Clock, DollarSign, Calendar, Info } from 'lucide-react';
import CollapsibleInfo from '../components/CollapsibleInfo';

const STAFF_META = {
    agent: { Icon: Briefcase, color: '#22d3ee', bg: 'rgba(34,211,238,0.06)', border: 'rgba(34,211,238,0.2)' },
    formCoach: { Icon: TrendingUp, color: '#4ade80', bg: 'rgba(74,222,128,0.06)', border: 'rgba(74,222,128,0.2)' },
    psychologist: { Icon: Brain, color: '#a78bfa', bg: 'rgba(167,139,250,0.06)', border: 'rgba(167,139,250,0.2)' },
    assistantManager: { Icon: ClipboardList, color: '#f59e0b', bg: 'rgba(245,158,11,0.06)', border: 'rgba(245,158,11,0.2)' },
    fitnessCoach: { Icon: Dumbbell, color: '#f87171', bg: 'rgba(248,113,113,0.06)', border: 'rgba(248,113,113,0.2)' },
};

const DAILY_RATES = {
    agent: [0, 3000, 8000, 20000, 50000, 120000],
    formCoach: [0, 5000, 15000],
    psychologist: [0, 6000, 18000],
    assistantManager: [0, 4000, 12000],
    fitnessCoach: [0, 8000],
};

const DURATION_OPTIONS = [1, 3, 7, 14, 30];
const fmt = (n) => `$${(n || 0).toLocaleString()}`;
function fmtDate(d) {
    if (!d) return '';
    const dt = new Date(d);
    return dt.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}

export default function ClubStaff() {
    const { t } = useLocale();
    const [staff, setStaff] = useState(null);
    const [config, setConfig] = useState(null);
    const [balance, setBalance] = useState(null);
    const [status, setStatus] = useState({});
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [successMsg, setSuccessMsg] = useState('');
    // Per-card UI state
    const [selections, setSelections] = useState({});
    const [purchasing, setPurchasing] = useState(null);

    useEffect(() => { fetchStaff(); }, []);

    async function fetchStaff() {
        try {
            setLoading(true);
            const res = await api.get('/staff');
            setStaff(res.data.staff);
            setConfig(res.data.config);
            setBalance(res.data.balance);
            setStatus(res.data.status || {});
        } catch {
            setError(t.staff.loadFailed);
        } finally {
            setLoading(false);
        }
    }

    function getSel(key) {
        const st = status[key];
        const activeTier = st?.active ? (st.tier || 1) : 1;
        return selections[key] || { tier: activeTier, days: 7 };
    }

    function setSel(key, patch) {
        setSelections(prev => ({ ...prev, [key]: { ...getSel(key), ...patch } }));
    }

    async function handlePurchase(key) {
        const sel = getSel(key);
        setPurchasing(key);
        setError('');
        setSuccessMsg('');
        try {
            const res = await api.post('/staff/purchase', { staffType: key, tier: sel.tier, days: sel.days });
            setStaff(res.data.staff);
            setBalance(res.data.newBalance);
            setStatus(res.data.status || {});
            const st = res.data.status?.[key];
            const expiryStr = st?.expiresAt ? fmtDate(st.expiresAt) : '';
            setSuccessMsg(t.staff.hiredUntil.replace('{staff}', t.staff.staffTypes[key]).replace('{date}', expiryStr));
            setTimeout(() => setSuccessMsg(''), 5000);
        } catch (e) {
            setError(e.response?.data?.error || t.staff.purchaseFailed);
        } finally {
            setPurchasing(null);
        }
    }

    if (loading) return (
        <div className="flex items-center justify-center min-h-[60vh]">
            <div className="w-8 h-8 border-2 rounded-full animate-spin" style={{ borderColor: '#22d3ee', borderTopColor: 'transparent' }} />
        </div>
    );

    if (!staff || !config) return (
        <div className="max-w-4xl mx-auto px-4 py-16 text-center">
            <p className="text-sm" style={{ color: '#f87171' }}>{error || t.staff.loadFailed}</p>
        </div>
    );

    const now = new Date();

    return (
        <div className="max-w-4xl mx-auto px-3 sm:px-4 py-4 sm:py-8">
            {/* Header */}
            <div className="flex items-center justify-between mb-6">
                <div>
                    <h1 className="text-2xl font-bold" style={{ color: '#f1f5f9' }}>{t.staff.title}</h1>
                    <p className="text-sm mt-0.5" style={{ color: '#64748b' }}>{t.staff.subtitle}</p>
                </div>
                {balance !== null && (
                    <div className="px-4 py-2 rounded-xl" style={{ background: 'rgba(34,211,238,0.08)', border: '1px solid rgba(34,211,238,0.2)' }}>
                        <p className="text-xs" style={{ color: '#64748b' }}>{t.staff.balance}</p>
                        <p className="text-lg font-bold" style={{ color: '#22d3ee' }}>{fmt(balance)}</p>
                    </div>
                )}
            </div>

            {/* Toasts */}
            <AnimatePresence>
                {error && (
                    <motion.div key="err" initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
                        className="mb-4 p-3 rounded-xl text-sm" style={{ background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.3)', color: '#f87171' }}>
                        {error}
                    </motion.div>
                )}
                {successMsg && (
                    <motion.div key="ok" initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
                        className="mb-4 p-3 rounded-xl text-sm flex items-center gap-2" style={{ background: 'rgba(74,222,128,0.1)', border: '1px solid rgba(74,222,128,0.3)', color: '#4ade80' }}>
                        <CheckCircle size={14} /> {successMsg}
                    </motion.div>
                )}
            </AnimatePresence>

            <CollapsibleInfo title={t.staff.aboutTitle} icon={Briefcase} color="#22d3ee">
                <p>{t.staff.aboutP1}</p>
                <p className="mt-1">{t.staff.aboutP2}</p>
                <p className="mt-1">{t.staff.aboutP3}</p>
            </CollapsibleInfo>

            {/* Staff cards */}
            <div className="flex flex-col gap-4">
                {Object.entries(STAFF_META).map(([key, meta], i) => {
                    const cfg = config?.[key];
                    const maxTier = cfg?.maxTier ?? 1;
                    const st = status[key] || { tier: 0, active: false, expiresAt: null };
                    const isActive = st.active;
                    const activeTier = isActive ? st.tier : 0;
                    const sel = getSel(key);
                    const dailyCost = DAILY_RATES[key]?.[sel.tier] ?? 0;
                    const totalCost = dailyCost * sel.days;
                    const canAfford = balance >= totalCost;
                    const isLoading = purchasing === key;
                    const { Icon } = meta;

                    // Expiry days remaining
                    let daysLeft = 0;
                    if (isActive && st.expiresAt) {
                        daysLeft = Math.ceil((new Date(st.expiresAt) - now) / (1000 * 60 * 60 * 24));
                    }

                    // Is same tier as currently active — extend vs hire
                    const isSameTier = isActive && sel.tier === activeTier;
                    const buttonLabel = isLoading ? null : isSameTier ? `${t.staff.extend} ${sel.days}${t.staff.dShort}` : `${t.staff.hire} ${sel.days}${t.staff.dShort}`;

                    return (
                        <motion.div key={key}
                            initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.06 }}
                            className="rounded-2xl p-5"
                            style={{ background: meta.bg, border: `1px solid ${isActive ? meta.color + '55' : meta.border}` }}>

                            {/* Top row */}
                            <div className="flex items-start justify-between mb-4">
                                <div className="flex items-center gap-3">
                                    <div className="p-2 rounded-xl" style={{ background: `${meta.color}18` }}>
                                        <Icon size={18} style={{ color: meta.color }} />
                                    </div>
                                    <div>
                                        <p className="font-bold text-sm" style={{ color: '#f1f5f9' }}>{t.staff.staffTypes[key]}</p>
                                        {isActive ? (
                                            <p className="text-xs" style={{ color: meta.color }}>{t.staff.staffTypes[key + 'Tiers'][activeTier]}</p>
                                        ) : (
                                            <p className="text-xs" style={{ color: '#475569' }}>{t.staff.notHired}</p>
                                        )}
                                    </div>
                                </div>

                                {/* Expiry / status badge */}
                                {isActive ? (
                                    <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg"
                                        style={{ background: daysLeft <= 2 ? 'rgba(239,68,68,0.1)' : `${meta.color}14`, border: `1px solid ${daysLeft <= 2 ? 'rgba(239,68,68,0.3)' : meta.color + '44'}` }}>
                                        <Clock size={11} style={{ color: daysLeft <= 2 ? '#ef4444' : meta.color }} />
                                        <span className="text-xs font-semibold" style={{ color: daysLeft <= 2 ? '#ef4444' : meta.color }}>
                                            {daysLeft <= 0 ? t.staff.expiring : `${daysLeft}${t.staff.daysLeft}`}
                                        </span>
                                    </div>
                                ) : (
                                    <div className="px-3 py-1.5 rounded-lg" style={{ background: 'rgba(51,65,85,0.4)', border: '1px solid rgba(51,65,85,0.6)' }}>
                                        <span className="text-xs" style={{ color: '#475569' }}>{t.staff.inactive}</span>
                                    </div>
                                )}
                            </div>

                            {/* Current benefit */}
                            <p className="text-xs mb-4 leading-relaxed" style={{ color: isActive ? '#94a3b8' : '#475569' }}>
                                {t.staff.staffTypes[key + 'Benefits'][activeTier]}
                                {isActive && st.expiresAt && (
                                    <span style={{ color: '#64748b' }}> {t.staff.expiresLabel} {fmtDate(st.expiresAt)}</span>
                                )}
                            </p>

                            {/* ── Selection controls ── */}
                            <div className="rounded-xl p-4 flex flex-col gap-3"
                                style={{ background: 'rgba(0,0,0,0.2)', border: '1px solid rgba(51,65,85,0.4)' }}>

                                {/* Step 1: Tier */}
                                <div>
                                    <p className="text-xs mb-2 font-semibold" style={{ color: '#64748b' }}>{t.staff.step1}</p>
                                    <div className="flex gap-1.5">
                                        {Array.from({ length: maxTier }, (_, idx) => idx + 1).map(ti => {
                                            const selected = sel.tier === ti;
                                            return (
                                                <button key={ti} onClick={() => setSel(key, { tier: ti })}
                                                    className="flex-1 py-2 rounded-lg text-xs font-semibold transition-all"
                                                    style={{
                                                        background: selected ? meta.color : 'rgba(30,41,59,0.6)',
                                                        color: selected ? '#0f172a' : '#64748b',
                                                        border: selected ? `1.5px solid ${meta.color}` : '1px solid rgba(51,65,85,0.5)'
                                                    }}>
                                                    {t.staff.staffTypes[key + 'Tiers'][ti]}
                                                </button>
                                            );
                                        })}
                                    </div>
                                    <p className="text-xs mt-1.5" style={{ color: '#475569' }}>
                                        {t.staff.staffTypes[key + 'Benefits'][sel.tier]}
                                        <span style={{ color: meta.color }}> · {fmt(DAILY_RATES[key]?.[sel.tier] ?? 0)}{t.staff.perDay}</span>
                                    </p>
                                </div>

                                {/* Step 2: Duration */}
                                <div>
                                    <p className="text-xs mb-2 font-semibold" style={{ color: '#64748b' }}>{t.staff.step2}</p>
                                    <div className="flex gap-1.5">
                                        {DURATION_OPTIONS.map(d => {
                                            const selected = sel.days === d;
                                            return (
                                                <button key={d} onClick={() => setSel(key, { days: d })}
                                                    className="flex-1 py-2 rounded-lg text-xs font-semibold transition-all"
                                                    style={{
                                                        background: selected ? meta.color : 'rgba(30,41,59,0.6)',
                                                        color: selected ? '#0f172a' : '#64748b',
                                                        border: selected ? `1.5px solid ${meta.color}` : '1px solid rgba(51,65,85,0.5)'
                                                    }}>
                                                    {d === 1 ? t.staff.oneDay : `${d} ${t.staff.days}`}
                                                </button>
                                            );
                                        })}
                                    </div>
                                </div>

                                {/* Purchase button */}
                                <button onClick={() => handlePurchase(key)}
                                    disabled={isLoading || !canAfford}
                                    className="w-full py-2.5 rounded-xl text-sm font-bold flex items-center justify-center gap-2 transition-all"
                                    style={{
                                        background: canAfford ? meta.color : 'rgba(51,65,85,0.4)',
                                        color: canAfford ? '#0f172a' : '#475569',
                                        cursor: canAfford && !isLoading ? 'pointer' : 'not-allowed',
                                        opacity: isLoading ? 0.7 : 1
                                    }}>
                                    {isLoading ? (
                                        <div className="w-4 h-4 border-2 rounded-full animate-spin" style={{ borderColor: '#0f172a', borderTopColor: 'transparent' }} />
                                    ) : !canAfford ? (
                                        <><Lock size={13} /> {t.staff.need} {fmt(totalCost)}</>
                                    ) : (
                                        <><Calendar size={13} /> {buttonLabel} — {fmt(totalCost)}</>
                                    )}
                                </button>

                                {isSameTier && isActive && st.expiresAt && (
                                    <p className="text-xs text-center" style={{ color: '#475569' }}>
                                        {t.staff.extendsTo} {fmtDate(new Date(new Date(st.expiresAt).getTime() + sel.days * 86400000))}
                                    </p>
                                )}
                            </div>
                        </motion.div>
                    );
                })}
            </div>
        </div>
    );
}
