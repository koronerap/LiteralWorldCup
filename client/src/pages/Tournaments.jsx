import { useEffect, useState } from 'react';
import api from '../api';
import { motion } from 'framer-motion';
import { Trophy, Swords, Crown, ChevronRight, Calendar, Award, Clock, Info, DollarSign } from 'lucide-react';
import { useLocale } from '../context/LocaleContext';
import ClubProfileModal from '../components/ClubProfileModal';
import CollapsibleInfo from '../components/CollapsibleInfo';

const STATUS_COLORS = { UPCOMING: '#94a3b8', ACTIVE: '#22c55e', COMPLETED: '#f59e0b' };

const fmtDate = (iso, loc) => {
    if (!iso) return '';
    const d = new Date(iso);
    return d.toLocaleDateString(loc === 'tr' ? 'tr-TR' : 'en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
};
const fmtDateTime = (iso, loc) => {
    if (!iso) return '';
    const d = new Date(iso);
    return d.toLocaleDateString(loc === 'tr' ? 'tr-TR' : 'en-GB', { weekday: 'short', day: 'numeric', month: 'short' }) + ' ' + d.toLocaleTimeString(loc === 'tr' ? 'tr-TR' : 'en-GB', { hour: '2-digit', minute: '2-digit' });
};

const EVENT_COLORS = {
    LEAGUE: { bg: '#1e3a5f', border: '#3b82f6', text: '#93c5fd' },
    CUP: { bg: '#14532d', border: '#22c55e', text: '#86efac' },
    MAJOR: { bg: '#451a03', border: '#f59e0b', text: '#fcd34d' },
    REST: { bg: '#1e293b', border: '#334155', text: '#64748b' },
};

function useCountdown(targetIso) {
    const [remaining, setRemaining] = useState(null);
    useEffect(() => {
        if (!targetIso) { setRemaining(null); return; }
        const calc = () => {
            const diff = new Date(targetIso) - Date.now();
            if (diff <= 0) return { days: 0, hours: 0, minutes: 0, seconds: 0, expired: true };
            return {
                days: Math.floor(diff / 86400000),
                hours: Math.floor((diff % 86400000) / 3600000),
                minutes: Math.floor((diff % 3600000) / 60000),
                seconds: Math.floor((diff % 60000) / 1000),
                expired: false,
            };
        };
        setRemaining(calc());
        const id = setInterval(() => setRemaining(calc()), 1000);
        return () => clearInterval(id);
    }, [targetIso]);
    return remaining;
}

const SeasonCalendar = ({ seasonInfo, t, locale }) => {
    const countdown = useCountdown(seasonInfo?.active ? null : seasonInfo?.nextSeasonStart);
    const days = seasonInfo?.days;
    const active = seasonInfo?.active;

    if (!seasonInfo || !days) {
        return (
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.05 }} className="card p-4">
                <div className="flex items-center gap-2">
                    <Clock size={15} style={{ color: '#64748b' }} />
                    <span className="text-xs font-bold" style={{ color: '#94a3b8' }}>{t.tournaments.schedule}</span>
                </div>
                <p className="text-xs mt-2" style={{ color: '#475569' }}>{t.tournaments.noSeason}</p>
            </motion.div>
        );
    }

    // Group days into weeks (4 weeks × 7 days)
    const weeks = [[], [], [], []];
    days.forEach(d => weeks[d.week - 1].push(d));

    const loc = locale === 'tr' ? 'tr-TR' : 'en-GB';
    const fmtShort = (iso) => {
        const d = new Date(iso);
        return d.toLocaleDateString(loc, { day: 'numeric', month: 'short' });
    };

    return (
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.05 }} className="card p-4 space-y-4">
            {/* Header */}
            <div className="flex items-center justify-between flex-wrap gap-2">
                <div className="flex items-center gap-2">
                    <Calendar size={15} style={{ color: '#3b82f6' }} />
                    <span className="text-xs font-bold" style={{ color: '#f1f5f9' }}>{t.tournaments.schedule}</span>
                    {active && (
                        <span className="text-[10px] px-2 py-0.5 rounded-full" style={{ background: '#22c55e20', color: '#4ade80' }}>
                            {t.tournaments.season} {seasonInfo.seasonNumber}
                        </span>
                    )}
                </div>
                {/* Legend */}
                <div className="flex items-center gap-3">
                    {['LEAGUE', 'CUP', 'MAJOR'].map(ev => (
                        <div key={ev} className="flex items-center gap-1">
                            <div className="w-2.5 h-2.5 rounded-sm" style={{ background: EVENT_COLORS[ev].border }} />
                            <span className="text-[10px]" style={{ color: '#94a3b8' }}>{t.tournaments.eventLabels[ev]}</span>
                        </div>
                    ))}
                </div>
            </div>

            {/* Countdown when no active season */}
            {!active && countdown && !countdown.expired && (
                <div className="rounded-lg p-3 text-center" style={{ background: '#0f172a', border: '1px solid #334155' }}>
                    <p className="text-[11px] mb-2" style={{ color: '#94a3b8' }}>
                        {t.tournaments.season} {seasonInfo.nextSeasonNumber} {t.tournaments.startsIn}
                    </p>
                    <div className="flex items-center justify-center gap-3">
                        {[
                            { val: countdown.days, label: t.tournaments.countdown.days },
                            { val: countdown.hours, label: t.tournaments.countdown.hrs },
                            { val: countdown.minutes, label: t.tournaments.countdown.min },
                            { val: countdown.seconds, label: t.tournaments.countdown.sec },
                        ].map(({ val, label }) => (
                            <div key={label} className="flex flex-col items-center">
                                <span className="text-lg font-bold tabular-nums" style={{ color: '#f1f5f9' }}>{String(val).padStart(2, '0')}</span>
                                <span className="text-[9px] uppercase tracking-wider" style={{ color: '#64748b' }}>{label}</span>
                            </div>
                        ))}
                    </div>
                </div>
            )}

            {/* Calendar Grid */}
            <div className="overflow-x-auto">
                <table className="w-full border-collapse" style={{ minWidth: 420 }}>
                    <thead>
                        <tr>
                            <th className="text-[10px] font-semibold p-1 text-center" style={{ color: '#475569', width: 44 }}>{t.tournaments.week}</th>
                            {t.tournaments.dayHeaders.map((dh, di) => (
                                <th key={di} className="text-[10px] font-semibold p-1 text-center" style={{ color: '#475569' }}>{dh}</th>
                            ))}
                        </tr>
                    </thead>
                    <tbody>
                        {weeks.map((wDays, wi) => (
                            <tr key={wi}>
                                <td className="text-[10px] font-bold text-center p-1" style={{ color: '#94a3b8' }}>{wi + 1}</td>
                                {wDays.map(d => {
                                    const evTypes = (d.events || []).map(e => e.type);
                                    const primaryType = evTypes.find(ev => ev === 'MAJOR') || evTypes.find(ev => ev === 'CUP' || ev === 'CUP_FINAL') || evTypes.find(ev => ev === 'LEAGUE') || 'REST';
                                    const ev = EVENT_COLORS[primaryType] || EVENT_COLORS[primaryType === 'CUP_FINAL' ? 'CUP' : 'REST'] || EVENT_COLORS.REST;
                                    const isToday = active && seasonInfo.day === d.day;
                                    const tooltipEvents = (d.events || []).map(e => `${e.type}${e.time ? ' ' + new Date(e.time).toLocaleTimeString(loc, { hour: '2-digit', minute: '2-digit' }) : (e.randomRange ? ' ' + e.randomRange : '')}`).join(' + ');
                                    return (
                                        <td key={d.day} className="p-0.5">
                                            <div
                                                className="rounded-md p-1.5 text-center transition-all"
                                                style={{
                                                    background: isToday ? ev.border + '30' : ev.bg,
                                                    border: isToday ? `2px solid ${ev.border}` : '1px solid transparent',
                                                    boxShadow: isToday ? `0 0 8px ${ev.border}40` : 'none',
                                                }}
                                                title={`Day ${d.day} — ${d.dayName} — ${fmtShort(d.date)} — ${tooltipEvents}`}
                                            >
                                                <div className="text-[10px] font-bold" style={{ color: isToday ? '#f1f5f9' : ev.text }}>
                                                    {d.day}
                                                </div>
                                                <div className="text-[8px] mt-0.5" style={{ color: isToday ? ev.text : '#475569' }}>
                                                    {fmtShort(d.date)}
                                                </div>
                                                {evTypes.length > 1 && (
                                                    <div className="flex justify-center gap-0.5 mt-0.5">
                                                        {evTypes.map((evType, ti) => {
                                                            const c = EVENT_COLORS[evType] || EVENT_COLORS[evType === 'CUP_FINAL' ? 'CUP' : 'LEAGUE'];
                                                            return <div key={ti} className="w-1.5 h-1.5 rounded-full" style={{ background: c?.border || '#64748b' }} />;
                                                        })}
                                                    </div>
                                                )}
                                            </div>
                                        </td>
                                    );
                                })}
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>

            {/* Current status */}
            {active && (
                <div className="flex items-center justify-between text-[10px] px-1" style={{ color: '#64748b' }}>
                    <span>{t.tournaments.day} {seasonInfo.day}/28 — {t.tournaments.week} {seasonInfo.week} — {seasonInfo.phase}</span>
                    <span>{seasonInfo.daysRemaining} {t.tournaments.daysRemaining}</span>
                </div>
            )}
        </motion.div>
    );
};



const MatchCard = ({ match }) => {
    const { t } = useLocale();
    const played = match.status === 'PLAYED';
    return (
        <div className="flex items-center justify-between py-2 px-3 rounded-lg" style={{ background: '#0f172a' }}>
            <span className="text-xs font-semibold truncate flex-1 text-right" style={{ color: '#f1f5f9' }}>{match.homeClub?.name}</span>
            <div className="mx-3 px-3 py-1 rounded text-xs font-bold min-w-[60px] text-center"
                style={{ background: played ? '#1e293b' : '#15803d22', color: played ? '#f1f5f9' : '#4ade80' }}>
                {played ? (
                    <>
                        {match.homeScore} - {match.awayScore}
                        {match.penaltyHome != null && <span className="text-[10px] opacity-60 block">({match.penaltyHome}-{match.penaltyAway} {t.tournaments.pen})</span>}
                        {match.extraTime && !match.penaltyHome && <span className="text-[10px] opacity-60 block">({t.tournaments.aet})</span>}
                    </>
                ) : t.tournaments.vs}
            </div>
            <span className="text-xs font-semibold truncate flex-1" style={{ color: '#f1f5f9' }}>{match.awayClub?.name}</span>
        </div>
    );
};

/* ─── HLTV-Style Bracket ─── */
const BK_W = 180, BK_H = 52, BK_GAP_X = 48, BK_GAP_Y = 16, BK_LABEL = 28;
const BK_LINE = '#334155';

const BracketMatchCard = ({ match }) => {
    const { t } = useLocale();
    const played = match?.status === 'PLAYED';
    const home = match?.homeClub?.name || t.tournaments.tbd;
    const away = match?.awayClub?.name || t.tournaments.tbd;
    const isTBD = !match?.homeClub && !match?.awayClub;
    let homeWin = false, awayWin = false;
    if (played) {
        if (match.penaltyHome != null) { homeWin = match.penaltyHome > match.penaltyAway; awayWin = !homeWin; }
        else { homeWin = match.homeScore > match.awayScore; awayWin = match.awayScore > match.homeScore; }
    }
    const TeamRow = ({ name, score, isWinner, isTop }) => (
        <div className="flex items-center justify-between px-2.5"
            style={{ height: 25, background: isWinner ? '#15803d18' : '#0f172a', borderLeft: `3px solid ${isWinner ? '#22c55e' : 'transparent'}`, borderBottom: isTop ? '1px solid #1e293b' : 'none' }}>
            <span className="text-[11px] truncate font-medium" style={{ color: isWinner ? '#4ade80' : played ? '#94a3b8' : '#475569', maxWidth: BK_W - 56 }}>{name}</span>
            <span className="text-[11px] font-bold ml-2 tabular-nums" style={{ color: isWinner ? '#4ade80' : played ? '#64748b' : '#334155' }}>{played ? score : '-'}</span>
        </div>
    );
    return (
        <div style={{ width: BK_W, borderRadius: 4, overflow: 'hidden', border: '1px solid #1e293b', background: '#0f172a', opacity: isTBD ? 0.5 : 1 }}>
            <TeamRow name={home} score={match?.homeScore} isWinner={homeWin} isTop />
            <TeamRow name={away} score={match?.awayScore} isWinner={awayWin} isTop={false} />
            {played && match.penaltyHome != null && (
                <div className="text-center text-[9px] py-0.5" style={{ background: '#1e293b', color: '#64748b' }}>({match.penaltyHome}-{match.penaltyAway} {t.tournaments.pen})</div>
            )}
            {played && match.extraTime && match.penaltyHome == null && (
                <div className="text-center text-[9px] py-0.5" style={{ background: '#1e293b', color: '#64748b' }}>({t.tournaments.aet})</div>
            )}
        </div>
    );
};

const KnockoutBracket = ({ rounds, labels }) => {
    const numR = rounds.length;
    if (numR === 0) return null;
    const n0 = rounds[0].length;
    // Compute vertical center positions
    const pos = [rounds[0].map((_, i) => i * (BK_H + BK_GAP_Y) + BK_H / 2)];
    for (let r = 1; r < numR; r++) {
        pos[r] = [];
        for (let i = 0; i < rounds[r].length; i++) {
            const top = pos[r - 1][i * 2], bot = pos[r - 1][i * 2 + 1];
            pos[r][i] = top != null && bot != null ? (top + bot) / 2 : top ?? i * (BK_H + BK_GAP_Y) + BK_H / 2;
        }
    }
    const totalH = n0 * BK_H + (n0 - 1) * BK_GAP_Y;
    const totalW = numR * BK_W + (numR - 1) * BK_GAP_X;
    return (
        <div className="overflow-x-auto pb-2">
            <div style={{ position: 'relative', width: totalW, height: totalH + BK_LABEL, minWidth: totalW }}>
                {labels.map((l, ri) => (
                    <div key={`l${ri}`} style={{ position: 'absolute', left: ri * (BK_W + BK_GAP_X), top: 0, width: BK_W, textAlign: 'center' }}>
                        <span className="text-[10px] font-bold uppercase tracking-wider" style={{ color: '#64748b' }}>{l}</span>
                    </div>
                ))}
                {rounds.map((ms, ri) => ms.map((m, mi) => (
                    <div key={`m${ri}-${mi}`} style={{ position: 'absolute', left: ri * (BK_W + BK_GAP_X), top: pos[ri][mi] - BK_H / 2 + BK_LABEL, width: BK_W }}>
                        <BracketMatchCard match={m} />
                    </div>
                )))}
                <svg style={{ position: 'absolute', top: BK_LABEL, left: 0, width: totalW, height: totalH, pointerEvents: 'none' }}>
                    {rounds.slice(0, -1).flatMap((ms, ri) => {
                        const x1 = ri * (BK_W + BK_GAP_X) + BK_W;
                        const x2 = (ri + 1) * (BK_W + BK_GAP_X);
                        const xM = (x1 + x2) / 2;
                        const lines = [];
                        for (let mi = 0; mi + 1 < ms.length; mi += 2) {
                            const y1 = pos[ri][mi], y2 = pos[ri][mi + 1], yO = pos[ri + 1][mi / 2];
                            lines.push(
                                <g key={`c${ri}-${mi}`}>
                                    <line x1={x1} y1={y1} x2={xM} y2={y1} stroke={BK_LINE} strokeWidth={2} />
                                    <line x1={x1} y1={y2} x2={xM} y2={y2} stroke={BK_LINE} strokeWidth={2} />
                                    <line x1={xM} y1={y1} x2={xM} y2={y2} stroke={BK_LINE} strokeWidth={2} />
                                    <line x1={xM} y1={yO} x2={x2} y2={yO} stroke={BK_LINE} strokeWidth={2} />
                                </g>
                            );
                        }
                        return lines;
                    })}
                </svg>
            </div>
        </div>
    );
};




/* ───────── CUPS TAB ───────── */
const CupPrizeInfo = () => {
    const { t } = useLocale();
    return (
        <div className="card p-4 space-y-2">
            <div className="flex items-center gap-2">
                <DollarSign size={14} style={{ color: '#22c55e' }} />
                <span className="text-xs font-bold" style={{ color: '#f1f5f9' }}>{t.tournaments.cupPrizeDist}</span>
            </div>
            <div className="grid grid-cols-1 gap-1.5 text-xs">
                <div className="flex items-center justify-between px-3 py-1.5 rounded" style={{ background: '#0f172a' }}>
                    <span style={{ color: '#f59e0b' }}>🏆 {t.tournaments.winner}</span>
                    <span className="font-bold" style={{ color: '#4ade80' }}>{t.tournaments.cupPrize}</span>
                </div>
            </div>
            <p className="text-[10px]" style={{ color: '#475569' }}>{t.tournaments.cupDesc}</p>
        </div>
    );
};

const CupsTab = ({ onClubClick }) => {
    const { t, locale } = useLocale();
    const [cups, setCups] = useState([]);
    const [loading, setLoading] = useState(true);
    const [selectedCup, setSelectedCup] = useState(null);
    const [cupDetail, setCupDetail] = useState(null);
    const [detailLoading, setDetailLoading] = useState(false);

    useEffect(() => {
        api.get('/tournament/cups').then(r => setCups(r.data)).catch(() => { }).finally(() => setLoading(false));
    }, []);

    const openCup = async (id) => {
        setSelectedCup(id);
        setDetailLoading(true);
        try {
            const r = await api.get(`/tournament/cup/${id}`);
            setCupDetail(r.data);
        } catch { setCupDetail(null); }
        setDetailLoading(false);
    };

    if (loading) return <Spinner />;

    if (selectedCup && cupDetail) {
        return (
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-4">
                <button onClick={() => { setSelectedCup(null); setCupDetail(null); }}
                    className="text-xs font-semibold flex items-center gap-1" style={{ color: '#3b82f6' }}>
                    ← {t.tournaments.backToCups}
                </button>
                <div className="flex items-center gap-3">
                    <Trophy size={20} style={{ color: '#f59e0b' }} />
                    <h2 className="text-lg font-bold" style={{ color: '#f1f5f9' }}>{cupDetail.name}</h2>
                    <span className="text-xs px-2 py-0.5 rounded-full font-semibold"
                        style={{ background: STATUS_COLORS[cupDetail.status] + '22', color: STATUS_COLORS[cupDetail.status] }}>
                        {t.tournaments.statusLabels[cupDetail.status]}
                    </span>
                    {cupDetail.prizePool && (
                        <span className="text-xs px-2 py-0.5 rounded-full" style={{ background: '#22c55e15', color: '#4ade80' }}>
                            ${(cupDetail.prizePool).toLocaleString()}
                        </span>
                    )}
                </div>
                {cupDetail.winnerName && (
                    <div className="flex items-center gap-2 px-3 py-2 rounded-lg" style={{ background: '#f59e0b15', border: '1px solid #f59e0b33' }}>
                        <Crown size={16} style={{ color: '#f59e0b' }} />
                        <span className="text-sm font-bold" style={{ color: '#f59e0b' }}>{t.tournaments.winner}: {cupDetail.winnerName}</span>
                    </div>
                )}
                {Object.keys(cupDetail.bracket).length > 0 ? (
                    (() => {
                        const stageOrder = ['RO64', 'RO32', 'RO16', 'QF', 'SF', 'FINAL'];
                        const activeStages = stageOrder.filter(s => cupDetail.bracket[s]);
                        const rounds = activeStages.map(s => cupDetail.bracket[s]);
                        const rlabels = activeStages.map(s => t.tournaments.stageLabels[s]);
                        return <div className="card p-4"><KnockoutBracket rounds={rounds} labels={rlabels} /></div>;
                    })()
                ) : (
                    <div className="card p-6 text-center">
                        <Trophy size={24} className="mx-auto mb-2" style={{ color: '#334155' }} />
                        <p className="text-xs" style={{ color: '#64748b' }}>{t.tournaments.bracketRevealed}</p>
                        {cupDetail.participants && cupDetail.participants.length > 0 && (
                            <div className="mt-3 space-y-1">
                                <p className="text-[10px] uppercase tracking-wider mb-2" style={{ color: '#475569' }}>{t.tournaments.participants}</p>
                                <div className="flex flex-wrap justify-center gap-1.5">
                                    {cupDetail.participants.map(p => (
                                        <span key={p.clubId} className="text-[11px] px-2 py-0.5 rounded" style={{ background: '#1e293b', color: '#94a3b8' }}>{p.clubName}</span>
                                    ))}
                                </div>
                            </div>
                        )}
                    </div>
                )}
            </motion.div>
        );
    }

    // Build cup list with upcoming placeholders
    const upcomingWeeks = [1, 2, 3];
    const existingWeeks = new Set(cups.map(c => c.week));
    const allCups = [
        ...cups,
        ...upcomingWeeks.filter(w => !existingWeeks.has(w)).map(w => ({
            id: `upcoming-${w}`, name: `${t.tournaments.weekendCup} — ${t.tournaments.week} ${w}`, week: w,
            status: 'UPCOMING', placeholder: true
        }))
    ].sort((a, b) => a.week - b.week);

    return (
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-3">
            <CupPrizeInfo />
            {allCups.map(cup => (
                <div key={cup.id} className={`card p-4 transition-all ${cup.placeholder ? 'opacity-50' : 'cursor-pointer hover:border-green-800'}`}
                    onClick={() => !cup.placeholder && openCup(cup.id)}>
                    <div className="flex items-center justify-between">
                        <div className="flex items-center gap-3">
                            <Trophy size={18} style={{ color: cup.placeholder ? '#334155' : '#f59e0b' }} />
                            <div>
                                <span className="text-sm font-bold" style={{ color: '#f1f5f9' }}>{cup.name}</span>
                                <span className="text-xs ml-2" style={{ color: '#64748b' }}>{t.tournaments.week} {cup.week}{cup.createdAt && ` · ${fmtDate(cup.createdAt, locale)}`}</span>
                            </div>
                        </div>
                        <div className="flex items-center gap-2">
                            {cup.winnerName && <span className="text-xs font-semibold" style={{ color: '#f59e0b' }}>🏆 {cup.winnerName}</span>}
                            <span className="text-[10px] px-2 py-0.5 rounded-full font-semibold"
                                style={{ background: STATUS_COLORS[cup.status] + '22', color: STATUS_COLORS[cup.status] }}>
                                {cup.placeholder ? t.tournaments.tbd : t.tournaments.statusLabels[cup.status]}
                            </span>
                            {!cup.placeholder && <ChevronRight size={14} style={{ color: '#64748b' }} />}
                        </div>
                    </div>
                </div>
            ))}
        </motion.div>
    );
};

/* ───────── MAJOR TAB ───────── */
const MajorPrizeInfo = () => {
    const { t } = useLocale();
    return (
        <div className="card p-4 space-y-2">
            <div className="flex items-center gap-2">
                <DollarSign size={14} style={{ color: '#f59e0b' }} />
                <span className="text-xs font-bold" style={{ color: '#f1f5f9' }}>{t.tournaments.majorPrizeDist}</span>
            </div>
            <div className="grid grid-cols-1 gap-1.5 text-xs">
                <div className="flex items-center justify-between px-3 py-1.5 rounded" style={{ background: '#0f172a' }}>
                    <span style={{ color: '#f59e0b' }}>🏆 {t.tournaments.champion}</span>
                    <span className="font-bold" style={{ color: '#4ade80' }}>{t.tournaments.majorChampion}</span>
                </div>
                <div className="flex items-center justify-between px-3 py-1.5 rounded" style={{ background: '#0f172a' }}>
                    <span style={{ color: '#94a3b8' }}>🥈 {t.tournaments.runnerUp}</span>
                    <span className="font-bold" style={{ color: '#4ade80' }}>{t.tournaments.majorRunnerUp}</span>
                </div>
            </div>
            <p className="text-[10px]" style={{ color: '#475569' }}>{t.tournaments.majorDesc}</p>
        </div>
    );
};

const MajorTab = ({ myClubId, onClubClick }) => {
    const { t } = useLocale();
    const [data, setData] = useState(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        api.get('/tournament/major').then(r => setData(r.data)).catch(() => { }).finally(() => setLoading(false));
    }, []);

    if (loading) return <Spinner />;

    // Major not started yet — show TBD bracket preview
    if (!data) {
        return (
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-4">
                <MajorPrizeInfo />
                <div className="flex items-center gap-3">
                    <Crown size={20} style={{ color: '#f59e0b' }} />
                    <h2 className="text-lg font-bold" style={{ color: '#f1f5f9' }}>{t.tournaments.worldCupMajor}</h2>
                    <span className="text-xs px-2 py-0.5 rounded-full font-semibold"
                        style={{ background: '#94a3b822', color: '#94a3b8' }}>{t.tournaments.statusLabels.UPCOMING}</span>
                </div>
                {/* TBD Group Stage */}
                <div>
                    <h3 className="text-sm font-bold mb-3" style={{ color: '#94a3b8' }}>{t.tournaments.groupStage}</h3>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {['A', 'B'].map(letter => (
                            <div key={letter} className="card overflow-hidden opacity-60">
                                <div className="px-4 py-2" style={{ background: '#1e293b' }}>
                                    <span className="text-xs font-bold" style={{ color: '#f1f5f9' }}>{t.tournaments.group} {letter}</span>
                                </div>
                                <div className="p-3 space-y-2">
                                    {[1, 2, 3, 4].map(i => (
                                        <div key={i} className="flex items-center gap-2 py-1">
                                            <span className="text-xs font-bold w-4 text-center" style={{ color: i <= 2 ? '#f59e0b' : '#475569' }}>{i}</span>
                                            <div className="h-3 flex-1 rounded" style={{ background: '#1e293b' }} />
                                            <span className="text-[10px]" style={{ color: '#475569' }}>{t.tournaments.tbd}</span>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
                {/* TBD Knockout Bracket */}
                <div>
                    <h3 className="text-sm font-bold mb-3" style={{ color: '#94a3b8' }}>{t.tournaments.knockoutStage}</h3>
                    <div className="card p-4 opacity-60">
                        <KnockoutBracket
                            rounds={[[null, null], [null]]}
                            labels={[t.tournaments.stageLabels.SF, t.tournaments.stageLabels.FINAL]}
                        />
                    </div>
                    <div className="card p-4 mt-3 opacity-60">
                        <div className="text-[10px] font-bold uppercase tracking-wider mb-2" style={{ color: '#64748b' }}>{t.tournaments.stageLabels.THIRD}</div>
                        <BracketMatchCard match={null} />
                    </div>
                </div>
            </motion.div>
        );
    }

    const groupLetters = Object.keys(data.groups || {}).sort();

    return (
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-5">
            <MajorPrizeInfo />
            <div className="flex items-center gap-3">
                <Crown size={20} style={{ color: '#f59e0b' }} />
                <h2 className="text-lg font-bold" style={{ color: '#f1f5f9' }}>{data.name}</h2>
                <span className="text-xs px-2 py-0.5 rounded-full font-semibold"
                    style={{ background: STATUS_COLORS[data.status] + '22', color: STATUS_COLORS[data.status] }}>
                    {t.tournaments.statusLabels[data.status]}
                </span>
            </div>
            {data.winnerName && (
                <div className="flex items-center gap-2 px-3 py-2 rounded-lg" style={{ background: '#f59e0b15', border: '1px solid #f59e0b33' }}>
                    <Crown size={16} style={{ color: '#f59e0b' }} />
                    <span className="text-sm font-bold" style={{ color: '#f59e0b' }}>{t.tournaments.champion}: {data.winnerName}</span>
                </div>
            )}

            {/* Group Stage */}
            {groupLetters.length > 0 && (
                <div>
                    <h3 className="text-sm font-bold mb-3" style={{ color: '#94a3b8' }}>{t.tournaments.groupStage}</h3>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {groupLetters.map(letter => (
                            <div key={letter} className="card overflow-hidden">
                                <div className="px-4 py-2" style={{ background: '#1e293b' }}>
                                    <span className="text-xs font-bold" style={{ color: '#f1f5f9' }}>{t.tournaments.group} {letter}</span>
                                </div>
                                <div className="overflow-x-auto">
                                    <table className="table-dark w-full text-xs">
                                        <thead>
                                            <tr>
                                                <th>{t.scoreboard.club}</th>
                                                <th className="text-center">{t.scoreboard.p}</th>
                                                <th className="text-center">{t.scoreboard.w}</th>
                                                <th className="text-center">{t.scoreboard.d}</th>
                                                <th className="text-center">{t.scoreboard.l}</th>
                                                <th className="text-center">{t.scoreboard.gd}</th>
                                                <th className="text-center">{t.scoreboard.pts}</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {data.groups[letter].map((s, i) => {
                                                const isMe = s.clubId === myClubId;
                                                const top2 = i < 2;
                                                return (
                                                    <tr key={s.clubId} style={{
                                                        background: isMe ? '#15803d15' : top2 ? '#f59e0b08' : 'transparent',
                                                        borderLeft: isMe ? '3px solid #22c55e' : top2 ? '3px solid #f59e0b44' : '3px solid transparent'
                                                    }}>
                                                        <td>
                                                            <span className="font-semibold cursor-pointer hover:underline"
                                                                style={{ color: isMe ? '#4ade80' : '#f1f5f9' }}
                                                                onClick={() => onClubClick(s.clubId)}>
                                                                {s.clubName}
                                                            </span>
                                                        </td>
                                                        <td className="text-center" style={{ color: '#94a3b8' }}>{s.wins + s.draws + s.losses}</td>
                                                        <td className="text-center" style={{ color: '#22c55e' }}>{s.wins}</td>
                                                        <td className="text-center" style={{ color: '#f59e0b' }}>{s.draws}</td>
                                                        <td className="text-center" style={{ color: '#ef4444' }}>{s.losses}</td>
                                                        <td className="text-center font-medium" style={{ color: s.gd > 0 ? '#22c55e' : s.gd < 0 ? '#ef4444' : '#94a3b8' }}>
                                                            {s.gd > 0 ? '+' : ''}{s.gd}
                                                        </td>
                                                        <td className="text-center font-black" style={{ color: '#f1f5f9' }}>{s.points}</td>
                                                    </tr>
                                                );
                                            })}
                                        </tbody>
                                    </table>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            )}

            {/* Knockout Bracket */}
            {Object.keys(data.bracket || {}).filter(s => s !== 'GROUP').length > 0 && (() => {
                const koStages = ['QF', 'SF', 'FINAL'].filter(s => data.bracket[s]);
                const koRounds = koStages.map(s => data.bracket[s]);
                const koLabels = koStages.map(s => t.tournaments.stageLabels[s]);
                return (
                    <div>
                        <h3 className="text-sm font-bold mb-3" style={{ color: '#94a3b8' }}>{t.tournaments.knockoutStage}</h3>
                        {koRounds.length > 0 && <div className="card p-4"><KnockoutBracket rounds={koRounds} labels={koLabels} /></div>}
                        {data.bracket.THIRD && (
                            <div className="card p-4 mt-3">
                                <div className="text-[10px] font-bold uppercase tracking-wider mb-2" style={{ color: '#64748b' }}>{t.tournaments.stageLabels.THIRD}</div>
                                <BracketMatchCard match={data.bracket.THIRD[0]} />
                            </div>
                        )}
                    </div>
                );
            })()}

            {/* Group matches */}
            {data.bracket?.GROUP && (
                <div>
                    <h3 className="text-sm font-bold mb-3" style={{ color: '#94a3b8' }}>{t.tournaments.groupMatches}</h3>
                    <div className="card p-4">
                        <div className="space-y-1.5">
                            {data.bracket.GROUP.map((m, i) => <MatchCard key={m.id || i} match={m} />)}
                        </div>
                    </div>
                </div>
            )}
        </motion.div>
    );
};

/* ───────── HALL OF FAME TAB ───────── */
const HallOfFameTab = () => {
    const { t } = useLocale();
    const [records, setRecords] = useState([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        api.get('/tournament/hall-of-fame').then(r => setRecords(r.data)).catch(() => { }).finally(() => setLoading(false));
    }, []);

    if (loading) return <Spinner />;
    if (records.length === 0) return <EmptyState icon={Award} text={t.tournaments.noHallOfFame} />;

    return (
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
            <div className="card overflow-hidden">
                <table className="table-dark w-full">
                    <thead>
                        <tr>
                            <th>{t.tournaments.seasonCol}</th>
                            <th>{t.tournaments.tournament}</th>
                            <th>{t.tournaments.champion}</th>
                            <th>{t.tournaments.type}</th>
                        </tr>
                    </thead>
                    <tbody>
                        {records.map((r, i) => (
                            <tr key={r.id || i}>
                                <td className="text-sm" style={{ color: '#94a3b8' }}>{t.tournaments.season} {r.seasonNumber}</td>
                                <td className="text-sm font-semibold" style={{ color: '#f1f5f9' }}>{r.tournamentName}</td>
                                <td>
                                    <div className="flex items-center gap-1.5">
                                        <Crown size={14} style={{ color: '#f59e0b' }} />
                                        <span className="text-sm font-bold" style={{ color: '#f59e0b' }}>{r.clubName}</span>
                                    </div>
                                </td>
                                <td>
                                    <span className="text-[10px] px-2 py-0.5 rounded-full font-bold"
                                        style={{
                                            background: r.tournamentType === 'MAJOR' ? '#f59e0b22' : r.tournamentType === 'LEAGUE' ? '#3b82f622' : '#22c55e22',
                                            color: r.tournamentType === 'MAJOR' ? '#f59e0b' : r.tournamentType === 'LEAGUE' ? '#3b82f6' : '#22c55e'
                                        }}>
                                        {t.tournaments.eventLabels[r.tournamentType] || r.tournamentType}
                                    </span>
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
        </motion.div>
    );
};

/* ───────── UTILS ───────── */
const Spinner = () => (
    <div className="flex items-center justify-center py-12">
        <div className="w-8 h-8 border-2 rounded-full animate-spin" style={{ borderColor: '#1e293b', borderTopColor: '#22c55e' }} />
    </div>
);

const EmptyState = ({ icon: Icon, text }) => (
    <div className="flex flex-col items-center justify-center py-12">
        <Icon size={32} className="mb-3" style={{ color: '#1e293b' }} />
        <p className="text-sm" style={{ color: '#475569' }}>{text}</p>
    </div>
);

/* ───────── MAIN PAGE ───────── */
const TABS = ['cups', 'major', 'hallOfFame'];

const Tournaments = () => {
    const { t, locale } = useLocale();
    const [tab, setTab] = useState('cups');
    const [myClubId, setMyClubId] = useState(null);
    const [profileClubId, setProfileClubId] = useState(null);
    const [seasonInfo, setSeasonInfo] = useState(null);

    useEffect(() => {
        api.get('/club').then(r => setMyClubId(r.data.id)).catch(() => { });
        api.get('/tournament/season').then(r => setSeasonInfo(r.data)).catch(() => { });
    }, []);

    const tabLabels = {
        cups: t.tournaments.cups,
        major: t.tournaments.major,
        hallOfFame: t.tournaments.hallOfFame,
    };

    const tabIcons = {
        cups: Trophy,
        major: Crown,
        hallOfFame: Award,
    };

    return (
        <>
            <div className="max-w-4xl mx-auto p-3 sm:p-6 space-y-4 sm:space-y-6">
                {/* Header */}
                <motion.div initial={{ opacity: 0, y: -20 }} animate={{ opacity: 1, y: 0 }} className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                        <Swords size={22} style={{ color: '#f59e0b' }} />
                        <h1 className="text-xl font-bold" style={{ color: '#f1f5f9' }}>{t.tournaments.title}</h1>
                    </div>
                    {seasonInfo?.active && (
                        <div className="flex items-center gap-2 text-xs" style={{ color: '#64748b' }}>
                            <Calendar size={14} />
                            <span>{t.tournaments.season} {seasonInfo.seasonNumber} — {t.tournaments.day} {seasonInfo.day}/28</span>
                        </div>
                    )}
                </motion.div>

                {/* Season Schedule Calendar */}
                <SeasonCalendar seasonInfo={seasonInfo} t={t} locale={locale} />

                {/* How Tournaments Work */}
                <CollapsibleInfo title={t.tournaments.howItWorks} icon={Info}>
                    <p>{t.tournaments.howItWorksP1}</p>
                    <div className="mt-2 space-y-2">
                        <div className="flex items-start gap-2">
                            <Trophy size={12} className="mt-0.5 shrink-0" style={{ color: '#22c55e' }} />
                            <p><strong style={{ color: '#86efac' }}>{t.tournaments.howItWorksCup}</strong></p>
                        </div>
                        <div className="flex items-start gap-2">
                            <Crown size={12} className="mt-0.5 shrink-0" style={{ color: '#f59e0b' }} />
                            <p><strong style={{ color: '#fcd34d' }}>{t.tournaments.howItWorksMajor}</strong></p>
                        </div>
                    </div>
                    <p className="mt-2">{t.tournaments.howItWorksP2}</p>
                </CollapsibleInfo>

                {/* Tabs */}
                <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.1 }}
                    className="flex flex-wrap gap-1 p-1 rounded-lg" style={{ background: '#0f172a' }}>
                    {TABS.map(t_key => {
                        const active = tab === t_key;
                        const Icon = tabIcons[t_key];
                        return (
                            <button key={t_key} onClick={() => setTab(t_key)}
                                className="flex items-center gap-1.5 px-4 py-2 rounded-md text-xs font-semibold transition-all"
                                style={{
                                    background: active ? '#1e293b' : 'transparent',
                                    color: active ? '#4ade80' : '#64748b',
                                    border: active ? '1px solid #334155' : '1px solid transparent',
                                }}>
                                <Icon size={14} />
                                {tabLabels[t_key]}
                            </button>
                        );
                    })}
                </motion.div>

                {/* Tab Content */}
                <div>
                    {tab === 'cups' && <CupsTab onClubClick={setProfileClubId} />}
                    {tab === 'major' && <MajorTab myClubId={myClubId} onClubClick={setProfileClubId} />}
                    {tab === 'hallOfFame' && <HallOfFameTab />}
                </div>
            </div>
            <ClubProfileModal clubId={profileClubId} onClose={() => setProfileClubId(null)} />
        </>
    );
};

export default Tournaments;
