import { useEffect, useState } from 'react';
import { useLocale } from '../context/LocaleContext';
import { Link } from 'react-router-dom';
import api from '../api';
import { motion } from 'framer-motion';
import {
    FlaskConical, Gavel, CalendarDays, Shield, Swords,
    AlertTriangle, Lock, ChevronRight, TrendingUp, Target,
    Lightbulb, DollarSign, Zap, RefreshCw
} from 'lucide-react';
import CollapsibleInfo from '../components/CollapsibleInfo';

const PRIORITY_STYLES = {
    high: { color: '#ef4444' },
    medium: { color: '#f59e0b' },
    low: { color: '#4ade80' },
};

const CATEGORY_ICONS = {
    Referee: Gavel,
    Formation: Shield,
    Defense: Shield,
    Attack: Swords,
    Tactics: FlaskConical,
    Matchup: TrendingUp,
    Style: Zap,
};


const REFEREE_MOOD_STYLES = {
    lenient: { color: '#4ade80', warn: false },
    calm: { color: '#60a5fa', warn: false },
    neutral: { color: '#94a3b8', warn: false },
    strict: { color: '#f59e0b', warn: true },
    furious: { color: '#ef4444', warn: true },
};

function formatValue(val, tacticValues) {
    if (val === undefined || val === null) return '—';
    if (typeof val === 'string') return tacticValues?.[val] ?? (val.charAt(0).toUpperCase() + val.slice(1).replace(/_/g, ' '));
    return String(val);
}

function parseFormation(f) {
    if (!f) return null;
    const parts = f.split('-').map(Number);
    if (parts.length < 3) return null;
    return { def: parts[0] ?? 0, mid: parts.slice(1, -1).reduce((s, n) => s + n, 0), att: parts[parts.length - 1] ?? 0, raw: f };
}

export default function MatchAnalysis() {
    const { t } = useLocale();
    const [fixtures, setFixtures] = useState([]);
    const [selectedIdx, setSelectedIdx] = useState(0);
    const [myClub, setMyClub] = useState(null);
    const [scoutMap, setScoutMap] = useState({});
    const [tsMap, setTsMap] = useState({});
    const [buying, setBuying] = useState(false);
    const [buyError, setBuyError] = useState('');
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        const load = async () => {
            try {
                const [fixRes, clubRes] = await Promise.all([
                    api.get('/match/fixtures').catch(() => ({ data: { fixtures: [] } })),
                    api.get('/club').catch(() => ({ data: null })),
                ]);
                const fixes = fixRes.data?.fixtures || [];
                setFixtures(fixes);
                setMyClub(clubRes.data);
                // Load scout + tactical support for each fixture
                for (const m of fixes) {
                    api.get(`/staff/scout/${m.id}`).then(r => setScoutMap(prev => ({ ...prev, [m.id]: r.data }))).catch(() => { });
                    api.get(`/staff/tactical-support/${m.id}`).then(r => setTsMap(prev => ({ ...prev, [m.id]: r.data || false }))).catch(() => setTsMap(prev => ({ ...prev, [m.id]: false })));
                }
            } finally { setLoading(false); }
        };
        load();
    }, []);

    const match = fixtures[selectedIdx] || null;
    const scout = match ? scoutMap[match.id] : null;
    const tacticalSupport = match ? tsMap[match.id] : null;

    if (loading) {
        return (
            <div className="flex items-center justify-center h-64">
                <div className="w-8 h-8 rounded-full border-2 border-t-transparent animate-spin" style={{ borderColor: '#4ade80', borderTopColor: 'transparent' }} />
            </div>
        );
    }

    if (fixtures.length === 0) {
        return (
            <div className="max-w-2xl mx-auto p-4 sm:p-6 space-y-6">
                <div className="flex items-center gap-3">
                    <FlaskConical size={22} style={{ color: '#4ade80' }} />
                    <h1 className="text-xl font-bold" style={{ color: '#f1f5f9' }}>{t.analysis.title}</h1>
                </div>
                <div className="card p-8 text-center">
                    <Swords size={40} className="mx-auto mb-3" style={{ color: '#1e293b' }} />
                    <p className="text-sm" style={{ color: '#475569' }}>{t.analysis.noNextMatch}</p>
                    <Link to="/matches" className="inline-flex items-center gap-1 text-xs mt-3 font-medium hover:underline" style={{ color: '#4ade80' }}>
                        {t.analysis.viewAllMatches} <ChevronRight size={12} />
                    </Link>
                </div>
            </div>
        );
    }

    async function handleBuyTacticalSupport(refresh) {
        if (!match?.id) return;
        setBuying(true);
        setBuyError('');
        try {
            const url = refresh ? `/staff/tactical-support/${match.id}?refresh=1` : `/staff/tactical-support/${match.id}`;
            const res = await api.post(url);
            setTsMap(prev => ({ ...prev, [match.id]: { tips: res.data.tips, purchasedAt: res.data.purchasedAt } }));
        } catch (e) {
            setBuyError(e.response?.data?.error || 'Purchase failed.');
        } finally { setBuying(false); }
    }

    // Parse referee from refereeJson
    let referee = null;
    try { referee = match.refereeJson ? JSON.parse(match.refereeJson) : null; } catch { referee = null; }
    const refStyle = referee ? (REFEREE_MOOD_STYLES[referee.mood?.id] || REFEREE_MOOD_STYLES.neutral) : null;

    // My tactics
    const myFormation = parseFormation(myClub?.formation);
    const oppFormation = scout?.report?.formation ? parseFormation(scout.report.formation) : null;

    // Card risk warnings
    const refWarn = refStyle?.warn;
    const myPressing = myClub?.pressing;
    const cardRisk = refWarn && myPressing === 'high';
    const tacklingRisk = refWarn && (myClub?.tackling === 'aggressive');

    const matchDate = match.scheduledAt ? new Date(match.scheduledAt) : null;
    const opponentName = match.homeClubId === myClub?.id ? match.awayClub?.name : match.homeClub?.name;

    return (
        <div className="max-w-2xl mx-auto p-4 sm:p-6 space-y-4 sm:space-y-6">
            {/* Header */}
            <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                    <FlaskConical size={22} style={{ color: '#4ade80' }} />
                    <h1 className="text-lg sm:text-xl font-bold" style={{ color: '#f1f5f9' }}>{t.analysis.title}</h1>
                </div>
                <Link to="/matches" className="text-xs flex items-center gap-1 hover:underline" style={{ color: '#64748b' }}>
                    {t.analysis.allMatches} <ChevronRight size={12} />
                </Link>
            </div>

            <CollapsibleInfo title={t.analysis.aboutTitle} icon={FlaskConical}>
                <p>{t.analysis.aboutP1}</p>
                <p className="mt-1">{t.analysis.aboutP2}</p>
                <p className="mt-1">{t.analysis.aboutP3}</p>
            </CollapsibleInfo>

            {/* Match selector (only if >1 fixture) */}
            {fixtures.length > 1 && (
                <div className="flex gap-2 overflow-x-auto pb-1">
                    {fixtures.map((f, i) => {
                        const opp = f.homeClubId === myClub?.id ? f.awayClub?.name : f.homeClub?.name;
                        const d = f.scheduledAt ? new Date(f.scheduledAt) : null;
                        const active = i === selectedIdx;
                        return (
                            <button key={f.id} onClick={() => { setSelectedIdx(i); setBuyError(''); }}
                                className="flex-shrink-0 px-3 py-2 rounded-lg text-xs font-semibold transition-all"
                                style={{
                                    background: active ? '#15803d22' : '#0f172a',
                                    color: active ? '#4ade80' : '#94a3b8',
                                    border: `1px solid ${active ? '#22c55e44' : '#1e293b'}`,
                                }}>
                                <span className="block truncate max-w-[120px]">{opp || 'TBD'}</span>
                                {d && <span className="text-[10px] opacity-60 block">{d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })} · {d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })}</span>}
                            </button>
                        );
                    })}
                </div>
            )}

            {/* Match header card */}
            <motion.div key={match.id} initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.05 }}
                className="card p-4 sm:p-5">
                <div className="flex items-center justify-center gap-4 sm:gap-6 mb-3">
                    <div className="text-center min-w-0">
                        <p className="font-bold text-xs sm:text-sm truncate" style={{ color: '#f1f5f9' }}>{match.homeClub?.name}</p>
                        {match.homeClub?.isBot && <span className="text-[9px] px-1 py-0.5 rounded font-bold" style={{ background: '#64748b33', color: '#64748b' }}>BOT</span>}
                    </div>
                    <span className="px-3 py-1 rounded-lg text-xs font-bold flex-shrink-0" style={{ background: '#15803d33', color: '#4ade80' }}>VS</span>
                    <div className="text-center min-w-0">
                        <p className="font-bold text-xs sm:text-sm truncate" style={{ color: '#f1f5f9' }}>{match.awayClub?.name}</p>
                        {match.awayClub?.isBot && <span className="text-[9px] px-1 py-0.5 rounded font-bold" style={{ background: '#64748b33', color: '#64748b' }}>BOT</span>}
                    </div>
                </div>
                {matchDate && (
                    <div className="flex items-center justify-center gap-2">
                        <CalendarDays size={13} style={{ color: '#64748b' }} />
                        <span className="text-xs" style={{ color: '#64748b' }}>
                            {matchDate.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })}
                            {' · '}
                            {matchDate.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })}
                        </span>
                    </div>
                )}
            </motion.div>

            {/* Referee card */}
            {referee && refStyle && (
                <motion.div key={`ref-${match.id}`} initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }}
                    className="card p-4 sm:p-5" style={refStyle.warn ? { border: `1px solid ${refStyle.color}44` } : {}}>
                    <div className="flex items-center gap-2 mb-3">
                        <Gavel size={15} style={{ color: refStyle.color }} />
                        <span className="text-sm font-semibold" style={{ color: '#e2e8f0' }}>{t.analysis.referee}</span>
                        <span className="text-[10px] px-2 py-0.5 rounded-full font-semibold ml-auto"
                            style={{ background: refStyle.color + '22', color: refStyle.color, border: `1px solid ${refStyle.color}44` }}>
                            {t.analysis.refMoods[referee.mood?.id] || t.analysis.refMoods.neutral}
                        </span>
                    </div>
                    <p className="text-sm font-medium" style={{ color: '#94a3b8' }}>{referee.name}</p>
                    {refStyle.warn && (
                        <div className="mt-3 flex items-start gap-2 px-3 py-2 rounded-lg" style={{ background: refStyle.color + '11' }}>
                            <AlertTriangle size={13} style={{ color: refStyle.color, flexShrink: 0, marginTop: 1 }} />
                            <p className="text-xs" style={{ color: refStyle.color }}>
                                {t.analysis.refWarnings[referee.mood?.id] || t.analysis.refWarnings.strict}
                            </p>
                        </div>
                    )}
                </motion.div>
            )}

            {/* My Tactics */}
            {myClub && (
                <motion.div key={`tac-${match.id}`} initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 }}
                    className="card p-4 sm:p-5">
                    <div className="flex items-center gap-2 mb-4">
                        <Shield size={15} style={{ color: '#4ade80' }} />
                        <span className="text-sm font-semibold" style={{ color: '#e2e8f0' }}>{t.analysis.myTactics}</span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 sm:gap-3">
                        {['formation', 'playStyle', 'pressing', 'tackling', 'defensiveLine', 'attackStyle', 'attackZone'].map(key => {
                            const val = myClub[key];
                            if (!val) return null;
                            const isRisk = (key === 'pressing' && cardRisk) || (key === 'tackling' && tacklingRisk);
                            return (
                                <div key={key} className="flex items-center justify-between px-3 py-2 rounded-lg" style={{ background: '#0f172a' }}>
                                    <span className="text-xs" style={{ color: '#64748b' }}>{t.analysis.tacticLabels[key]}</span>
                                    <span className="text-xs font-semibold" style={{ color: isRisk ? '#ef4444' : '#e2e8f0' }}>
                                        {formatValue(val, t.analysis.tacticValues)}
                                        {isRisk && ' ⚠'}
                                    </span>
                                </div>
                            );
                        })}
                    </div>
                    {(cardRisk || tacklingRisk) && (
                        <div className="mt-3 flex items-start gap-2 px-3 py-2 rounded-lg" style={{ background: '#ef444411' }}>
                            <AlertTriangle size={13} style={{ color: '#ef4444', flexShrink: 0, marginTop: 1 }} />
                            <p className="text-xs" style={{ color: '#ef4444' }}>
                                {cardRisk && tacklingRisk
                                    ? t.analysis.cardRiskBoth
                                    : cardRisk
                                        ? t.analysis.cardRiskPressing
                                        : t.analysis.cardRiskTackling}
                            </p>
                        </div>
                    )}
                </motion.div>
            )}

            {/* Scout / Opponent Tactics */}
            <motion.div key={`scout-${match.id}`} initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }}
                className="card p-4 sm:p-5">
                <div className="flex items-center gap-2 mb-4">
                    <Target size={15} style={{ color: '#a78bfa' }} />
                    <span className="text-sm font-semibold" style={{ color: '#e2e8f0' }}>{t.analysis.opponentIntel}</span>
                    {scout && (
                        <span className="text-[10px] px-2 py-0.5 rounded-full ml-auto font-semibold" style={{ background: '#a78bfa22', color: '#a78bfa', border: '1px solid #a78bfa44' }}>
                            {t.analysis.agentTier} {scout.agentTier}
                        </span>
                    )}
                </div>

                {!scout ? (
                    <div className="flex flex-col items-center py-4 gap-2">
                        <Lock size={22} style={{ color: '#334155' }} />
                        <p className="text-xs text-center" style={{ color: '#475569' }}>
                            {t.analysis.upgradeAgentTier2}
                        </p>
                        <Link to="/staff" className="text-xs font-medium hover:underline flex items-center gap-1" style={{ color: '#a78bfa' }}>
                            {t.analysis.manageStaff} <ChevronRight size={11} />
                        </Link>
                    </div>
                ) : (
                    <div className="space-y-3">
                        <p className="text-xs font-medium mb-2" style={{ color: '#64748b' }}>
                            {t.analysis.scoutingFor} <span style={{ color: '#e2e8f0' }}>{scout.report.opponentName}</span>
                        </p>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 sm:gap-3">
                            {['formation', 'playStyle', 'pressing', 'tackling', 'defensiveLine', 'attackStyle', 'attackZone', 'squadAvgOvr'].map(key => {
                                const val = scout.report[key];
                                if (val === undefined || val === null) return null;
                                return (
                                    <div key={key} className="flex items-center justify-between px-3 py-2 rounded-lg" style={{ background: '#0f172a' }}>
                                        <span className="text-xs" style={{ color: '#64748b' }}>{t.analysis.tacticLabels[key]}</span>
                                        <span className="text-xs font-semibold" style={{ color: '#e2e8f0' }}>{formatValue(val, t.analysis.tacticValues)}</span>
                                    </div>
                                );
                            })}
                        </div>

                        {/* Formation matchup */}
                        {myFormation && oppFormation && (
                            <div className="mt-4 px-3 py-3 rounded-lg" style={{ background: '#0f172a' }}>
                                <div className="flex items-center gap-2 mb-2">
                                    <TrendingUp size={13} style={{ color: '#22d3ee' }} />
                                    <span className="text-xs font-semibold" style={{ color: '#22d3ee' }}>{t.analysis.formationMatchup}</span>
                                </div>
                                <div className="flex items-center justify-around text-center">
                                    <div>
                                        <p className="text-xs font-bold" style={{ color: '#f1f5f9' }}>{myFormation.raw}</p>
                                        <p className="text-[10px]" style={{ color: '#64748b' }}>{t.analysis.you}</p>
                                    </div>
                                    <span className="text-xs" style={{ color: '#334155' }}>vs</span>
                                    <div>
                                        <p className="text-xs font-bold" style={{ color: '#f1f5f9' }}>{oppFormation.raw}</p>
                                        <p className="text-[10px]" style={{ color: '#64748b' }}>{t.analysis.opponent}</p>
                                    </div>
                                </div>
                                {(() => {
                                    const midAdv = myFormation.mid - oppFormation.mid;
                                    const defAdv = myFormation.def - oppFormation.def;
                                    const attAdv = myFormation.att - oppFormation.att;
                                    const hints = [];
                                    if (midAdv > 0) hints.push(t.analysis.matchupHints.midAdvantage);
                                    else if (midAdv < 0) hints.push(t.analysis.matchupHints.midDisadvantage);
                                    if (attAdv > 0) hints.push(t.analysis.matchupHints.moreAttackers);
                                    else if (attAdv < 0) hints.push(t.analysis.matchupHints.fewerAttackers);
                                    if (defAdv > 0) hints.push(t.analysis.matchupHints.strongDefense);
                                    if (hints.length === 0) hints.push(t.analysis.matchupHints.balanced);
                                    return (
                                        <ul className="mt-2 space-y-1">
                                            {hints.map((hint, i) => (
                                                <li key={i} className="flex items-start gap-1.5">
                                                    <span style={{ color: '#22d3ee', marginTop: 1 }}>›</span>
                                                    <span className="text-[11px]" style={{ color: '#94a3b8' }}>{hint}</span>
                                                </li>
                                            ))}
                                        </ul>
                                    );
                                })()}
                            </div>
                        )}

                        {scout.agentTier < 5 && (
                            <div className="flex items-center gap-2 px-3 py-2 rounded-lg" style={{ background: '#1e293b' }}>
                                <Lock size={12} style={{ color: '#475569' }} />
                                <p className="text-xs" style={{ color: '#475569' }}>
                                    {t.analysis.upgradeToTier.replace('{n}', scout.agentTier + 1)}
                                </p>
                            </div>
                        )}
                    </div>
                )}
            </motion.div>

            {/* Technical Support */}
            <motion.div key={`ts-${match.id}`} initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.25 }}
                className="card p-4 sm:p-5" style={tacticalSupport ? { border: '1px solid #f59e0b44' } : {}}>
                <div className="flex items-center gap-2 mb-4">
                    <Lightbulb size={15} style={{ color: '#f59e0b' }} />
                    <span className="text-sm font-semibold" style={{ color: '#e2e8f0' }}>{t.analysis.techSupport}</span>
                    {tacticalSupport && (
                        <span className="text-[10px] px-2 py-0.5 rounded-full ml-auto font-semibold"
                            style={{ background: '#f59e0b22', color: '#f59e0b', border: '1px solid #f59e0b44' }}>
                            {t.analysis.purchased}
                        </span>
                    )}
                </div>

                {tacticalSupport ? (
                    <div className="space-y-2">
                        <div className="flex items-center justify-between mb-3">
                            <p className="text-xs" style={{ color: '#64748b' }}>
                                {t.analysis.tipsValid}
                            </p>
                            <button onClick={() => handleBuyTacticalSupport(true)} disabled={buying}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-semibold transition-opacity hover:opacity-85"
                                style={{ background: 'rgba(245,158,11,0.1)', color: '#f59e0b', border: '1px solid rgba(245,158,11,0.25)', opacity: buying ? 0.6 : 1 }}>
                                {buying ? (
                                    <div className="w-3 h-3 border-2 rounded-full animate-spin" style={{ borderColor: '#f59e0b', borderTopColor: 'transparent' }} />
                                ) : (
                                    <><RefreshCw size={11} /> {t.analysis.refreshTips}</>
                                )}
                            </button>
                        </div>
                        {buyError && (
                            <p className="text-xs mb-2 px-3 py-2 rounded-lg" style={{ background: '#ef444411', color: '#ef4444' }}>
                                {buyError}
                            </p>
                        )}
                        {tacticalSupport.tips.map((tip, i) => {
                            const ps = PRIORITY_STYLES[tip.priority] || PRIORITY_STYLES.low;
                            const CatIcon = CATEGORY_ICONS[tip.category] || Lightbulb;
                            return (
                                <div key={i} className="flex items-start gap-3 px-3 py-3 rounded-lg"
                                    style={{ background: '#0f172a', borderLeft: `3px solid ${ps.color}` }}>
                                    <CatIcon size={13} style={{ color: ps.color, flexShrink: 0, marginTop: 1 }} />
                                    <div className="flex-1 min-w-0">
                                        <div className="flex items-center gap-2 mb-1 flex-wrap">
                                            <span className="text-[10px] px-1.5 py-0.5 rounded font-bold"
                                                style={{ background: ps.color + '22', color: ps.color }}>
                                                {tip.category}
                                            </span>
                                            <span className="text-[10px]" style={{ color: '#475569' }}>{t.analysis.priorities[tip.priority]} {t.analysis.priority}</span>
                                        </div>
                                        <p className="text-xs leading-relaxed" style={{ color: '#cbd5e1' }}>{tip.tip}</p>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                ) : (
                    <div className="text-center py-2">
                        <p className="text-xs mb-4" style={{ color: '#64748b' }}>
                            {t.analysis.techSupportDesc}
                        </p>
                        {buyError && (
                            <p className="text-xs mb-3 px-3 py-2 rounded-lg" style={{ background: '#ef444411', color: '#ef4444' }}>
                                {buyError}
                            </p>
                        )}
                        <button onClick={() => handleBuyTacticalSupport(false)} disabled={buying}
                            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg font-bold text-sm transition-opacity hover:opacity-85"
                            style={{ background: 'rgba(245,158,11,0.15)', color: '#f59e0b', border: '1px solid rgba(245,158,11,0.35)', opacity: buying ? 0.6 : 1 }}>
                            {buying ? (
                                <div className="w-4 h-4 border-2 rounded-full animate-spin" style={{ borderColor: '#f59e0b', borderTopColor: 'transparent' }} />
                            ) : (
                                <><DollarSign size={14} /> {t.analysis.buyTechSupport}</>
                            )}
                        </button>
                    </div>
                )}
            </motion.div>
        </div>
    );
}
