import { useEffect, useState, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import api from '../api';
import { motion } from 'framer-motion';
import { ClipboardList, Check, Users, ArrowLeftRight, RotateCcw, AlertTriangle, Zap, Crown, Target, Layers, Map } from 'lucide-react';
import { useLocale } from '../context/LocaleContext';
import { flag } from '../utils/flags';
import CollapsibleInfo from '../components/CollapsibleInfo';

const FORMATIONS = ['4-4-2', '4-3-3', '3-5-2', '4-5-1', '3-4-3', '5-3-2', '5-4-1', '4-2-3-1', '4-1-4-1'];

const FORMATION_POSITIONS = {
    '4-4-2': { GK: 1, DEF: 4, MID: 4, ATT: 2 },
    '4-3-3': { GK: 1, DEF: 4, MID: 3, ATT: 3 },
    '3-5-2': { GK: 1, DEF: 3, MID: 5, ATT: 2 },
    '4-5-1': { GK: 1, DEF: 4, MID: 5, ATT: 1 },
    '3-4-3': { GK: 1, DEF: 3, MID: 4, ATT: 3 },
    '5-3-2': { GK: 1, DEF: 5, MID: 3, ATT: 2 },
    '5-4-1': { GK: 1, DEF: 5, MID: 4, ATT: 1 },
    '4-2-3-1': { GK: 1, DEF: 4, MID: 5, ATT: 1 },
    '4-1-4-1': { GK: 1, DEF: 4, MID: 5, ATT: 1 },
};

const PITCH_ROWS = {
    '4-4-2': [{ y: 85, count: 1 }, { y: 65, count: 4 }, { y: 40, count: 4 }, { y: 18, count: 2 }],
    '4-3-3': [{ y: 85, count: 1 }, { y: 65, count: 4 }, { y: 40, count: 3 }, { y: 18, count: 3 }],
    '3-5-2': [{ y: 85, count: 1 }, { y: 65, count: 3 }, { y: 40, count: 5 }, { y: 18, count: 2 }],
    '4-5-1': [{ y: 85, count: 1 }, { y: 65, count: 4 }, { y: 40, count: 5 }, { y: 18, count: 1 }],
    '3-4-3': [{ y: 85, count: 1 }, { y: 65, count: 3 }, { y: 40, count: 4 }, { y: 18, count: 3 }],
    '5-3-2': [{ y: 85, count: 1 }, { y: 65, count: 5 }, { y: 40, count: 3 }, { y: 18, count: 2 }],
    '5-4-1': [{ y: 85, count: 1 }, { y: 65, count: 5 }, { y: 40, count: 4 }, { y: 18, count: 1 }],
    '4-2-3-1': [{ y: 85, count: 1 }, { y: 68, count: 4 }, { y: 50, count: 2 }, { y: 33, count: 3 }, { y: 15, count: 1 }],
    '4-1-4-1': [{ y: 85, count: 1 }, { y: 68, count: 4 }, { y: 52, count: 1 }, { y: 33, count: 4 }, { y: 15, count: 1 }],
};

const POS_COLORS = { GK: '#f59e0b', DEF: '#3b82f6', MID: '#22c55e', ATT: '#ef4444' };

const STAT_DEFS = [
    { label: 'STR', key: 'strength', color: '#ef4444' },
    { label: 'SPD', key: 'speed', color: '#3b82f6' },
    { label: 'SHO', key: 'shooting', color: '#f59e0b' },
    { label: 'PAS', key: 'passing', color: '#22c55e' },
    { label: 'DEF', key: 'defending', color: '#8b5cf6' },
    { label: 'GK', key: 'goalkeeping', color: '#ec4899' },
];

const StatTooltipContent = ({ player, rect }) => {
    if (!player || !rect) return null;
    const tooltipH = 170;
    const above = rect.top > tooltipH + 20;
    const top = above ? rect.top - tooltipH - 8 : rect.bottom + 8;
    const left = Math.max(8, Math.min(rect.left + rect.width / 2 - 100, window.innerWidth - 208));
    return createPortal(
        <div style={{ position: 'fixed', top, left, zIndex: 9999, pointerEvents: 'none' }}>
            <div style={{ background: '#0f172aee', border: '1px solid #334155', borderRadius: 10, padding: '10px 12px', minWidth: 200, boxShadow: '0 8px 32px rgba(0,0,0,0.6)', backdropFilter: 'blur(8px)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                    <span style={{ color: '#f1f5f9', fontSize: 11, fontWeight: 700 }}>{player.firstName} {player.lastName}</span>
                    <span style={{ fontSize: 11, fontWeight: 800, color: '#4ade80' }}>{player.overall}</span>
                </div>
                <div style={{ display: 'flex', gap: 6, fontSize: 10, color: '#94a3b8', marginBottom: 8 }}>
                    <span style={{ color: POS_COLORS[player.position], fontWeight: 600 }}>{player.position}</span>
                    <span>Age {player.age}</span>
                    <span>{flag(player.nationality)} {player.nationality}</span>
                    {player.value && <span style={{ color: '#fbbf24' }}>${(player.value / 1000).toFixed(0)}K</span>}
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '4px 14px' }}>
                    {STAT_DEFS.map(s => (
                        <div key={s.label} style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                            <span style={{ color: s.color, fontSize: 9, fontWeight: 700, width: 22 }}>{s.label}</span>
                            <div style={{ flex: 1, height: 4, borderRadius: 2, background: '#1e293b' }}>
                                <div style={{ width: `${player[s.key]}%`, height: '100%', borderRadius: 2, background: s.color, transition: 'width 0.3s' }} />
                            </div>
                            <span style={{ color: '#e2e8f0', fontSize: 9, fontWeight: 600, width: 18, textAlign: 'right' }}>{player[s.key]}</span>
                        </div>
                    ))}
                </div>
                <div style={{ display: 'flex', gap: 10, marginTop: 6, borderTop: '1px solid #1e293b', paddingTop: 5, flexWrap: 'wrap' }}>
                    <span style={{ fontSize: 9, color: '#64748b' }}>Morale <span style={{ color: player.morale >= 70 ? '#4ade80' : player.morale >= 50 ? '#fbbf24' : '#ef4444', fontWeight: 600 }}>{player.morale}</span></span>
                    <span style={{ fontSize: 9, color: '#64748b' }}>Form <span style={{ color: player.form >= 70 ? '#4ade80' : player.form >= 50 ? '#fbbf24' : '#ef4444', fontWeight: 600 }}>{player.form}</span></span>
                    {player.injuredMatches > 0 && <span style={{ fontSize: 9, color: '#f87171', fontWeight: 600 }}>🩹 Out {player.injuredMatches}m</span>}
                    {player.suspendedMatches > 0 && <span style={{ fontSize: 9, color: '#fb923c', fontWeight: 600 }}>🚫 Ban {player.suspendedMatches}m</span>}
                    {player.yellowCards > 0 && player.yellowCards % 4 === 3 && <span style={{ fontSize: 9, color: '#fbbf24', fontWeight: 600 }}>⚠️ Next ban</span>}
                </div>
            </div>
        </div>,
        document.body
    );
};

function useTooltip() {
    const [tooltip, setTooltip] = useState(null);
    const timeoutRef = useRef(null);
    const show = useCallback((player, e) => {
        clearTimeout(timeoutRef.current);
        const rect = e.currentTarget.getBoundingClientRect();
        setTooltip({ player, rect });
    }, []);
    const hide = useCallback(() => {
        timeoutRef.current = setTimeout(() => setTooltip(null), 100);
    }, []);
    return { tooltip, show, hide };
}

const PLAY_STYLE_IDS = ['possession', 'counter', 'balanced', 'allout', 'parkbus'];
const PRESSING_IDS = ['gegen', 'medium', 'low'];
const TACKLING_IDS = ['hard', 'normal', 'soft'];
const ATTACK_STYLE_IDS = ['direct', 'wide', 'tikitak'];
const DEF_LINE_IDS = ['high', 'medium', 'deep'];
const ATTACK_ZONE_IDS = ['balanced', 'left', 'central', 'right'];

function getSlotRoles(formation) {
    const fp = FORMATION_POSITIONS[formation] || FORMATION_POSITIONS['4-4-2'];
    const rows = PITCH_ROWS[formation] || PITCH_ROWS['4-4-2'];
    const roles = [];
    const remaining = { GK: fp.GK, DEF: fp.DEF, MID: fp.MID, ATT: fp.ATT };
    const order = ['GK', 'DEF', 'MID', 'ATT'];
    let orderIdx = 0;
    for (const row of rows) {
        let slotsLeft = row.count;
        while (slotsLeft > 0 && orderIdx < order.length) {
            const pos = order[orderIdx];
            const take = Math.min(slotsLeft, remaining[pos]);
            for (let i = 0; i < take; i++) roles.push(pos);
            remaining[pos] -= take;
            slotsLeft -= take;
            if (remaining[pos] === 0) orderIdx++;
        }
    }
    return roles;
}

function buildDefaultSlots(players, formation) {
    const fp = FORMATION_POSITIONS[formation] || FORMATION_POSITIONS['4-4-2'];
    const gks = players.filter(p => p.position === 'GK').sort((a, b) => b.overall - a.overall);
    const defs = players.filter(p => p.position === 'DEF').sort((a, b) => b.overall - a.overall);
    const mids = players.filter(p => p.position === 'MID').sort((a, b) => b.overall - a.overall);
    const atts = players.filter(p => p.position === 'ATT').sort((a, b) => b.overall - a.overall);
    return [
        ...gks.slice(0, fp.GK),
        ...defs.slice(0, fp.DEF),
        ...mids.slice(0, fp.MID),
        ...atts.slice(0, fp.ATT),
    ].map(p => p.id);
}

const Tactics = () => {
    const [formation, setFormation] = useState('4-4-2');
    const [players, setPlayers] = useState([]);
    const [slotPlayers, setSlotPlayers] = useState([]);
    const [saving, setSaving] = useState(false);
    const [saved, setSaved] = useState(false);
    const [loading, setLoading] = useState(true);
    const [selectedSlot, setSelectedSlot] = useState(null);
    const [selectedBenchId, setSelectedBenchId] = useState(null);
    const [playStyle, setPlayStyle] = useState('balanced');
    const [pressing, setPressing] = useState('medium');
    const [tackling, setTackling] = useState('normal');
    const [offsideTrap, setOffsideTrap] = useState(false);
    const [shootOnSight, setShootOnSight] = useState(false);
    const [attackStyle, setAttackStyle] = useState('direct');
    const [defensiveLine, setDefensiveLine] = useState('medium');
    const [attackZone, setAttackZone] = useState('balanced');
    const [captainId, setCaptainId] = useState(null);
    const { tooltip, show: showTooltip, hide: hideTooltip } = useTooltip();
    const [penaltyTakerId, setPenaltyTakerId] = useState(null);
    const [freeKickTakerId, setFreeKickTakerId] = useState(null);

    useEffect(() => {
        const fetchData = async () => {
            let c = null;
            let squad = [];
            try { const clubRes = await api.get('/club'); c = clubRes.data; } catch (err) { console.error(err); }
            try { const squadRes = await api.get('/club/squad'); squad = squadRes.data; } catch (err) { console.error(err); }
            const f = c?.formation || '4-4-2';
            setFormation(f);
            setPlayStyle(c?.playStyle || 'balanced');
            setPressing(c?.pressing || 'medium');
            setTackling(c?.tackling || 'normal');
            setOffsideTrap(c?.offsideTrap || false);
            setShootOnSight(c?.shootOnSight || false);
            setAttackStyle(c?.attackStyle || 'direct');
            setDefensiveLine(c?.defensiveLine || 'medium');
            setAttackZone(c?.attackZone || 'balanced');
            setCaptainId(c?.captainId || null);
            setPenaltyTakerId(c?.penaltyTakerId || null);
            setFreeKickTakerId(c?.freeKickTakerId || null);
            setPlayers(squad);
            if (c?.lineupJson) {
                try {
                    const saved = JSON.parse(c.lineupJson);
                    const validIds = new Set(squad.map(p => p.id));
                    const valid = saved.filter(id => validIds.has(id));
                    if (valid.length === 11) { setSlotPlayers(valid); } else { setSlotPlayers(buildDefaultSlots(squad, f)); }
                } catch { setSlotPlayers(buildDefaultSlots(squad, f)); }
            } else {
                setSlotPlayers(buildDefaultSlots(squad, f));
            }
            setLoading(false);
        };
        fetchData();
    }, []);

    const changeFormation = async (f) => {
        setFormation(f);
        setSaving(true);
        setSaved(false);
        setSelectedSlot(null);
        setSelectedBenchId(null);
        setSlotPlayers(buildDefaultSlots(players, f));
        try {
            await api.put('/club/formation', { formation: f });
            setSaved(true);
            setTimeout(() => setSaved(false), 2000);
        } catch (err) { console.error(err); }
        finally { setSaving(false); }
    };

    const saveTactics = async (data) => {
        try { await api.put('/club/tactics', data); } catch (err) { console.error(err); }
    };

    const saveLineup = useCallback(async (lineup) => {
        try { await api.put('/club/lineup', { lineup }); } catch (err) { console.error(err); }
    }, []);

    const resetLineup = () => {
        setSlotPlayers(buildDefaultSlots(players, formation));
        setSelectedSlot(null);
        setSelectedBenchId(null);
    };

    const handleSlotClick = (slotIdx) => {
        if (selectedBenchId) {
            const outPlayerId = slotPlayers[slotIdx];
            if (outPlayerId) {
                setSlotPlayers(prev => {
                    const next = [...prev];
                    next[slotIdx] = selectedBenchId;
                    saveLineup(next);
                    return next;
                });
            }
            setSelectedBenchId(null);
            setSelectedSlot(null);
        } else if (selectedSlot !== null) {
            if (selectedSlot === slotIdx) {
                setSelectedSlot(null);
            } else {
                setSlotPlayers(prev => {
                    const next = [...prev];
                    [next[selectedSlot], next[slotIdx]] = [next[slotIdx], next[selectedSlot]];
                    saveLineup(next);
                    return next;
                });
                setSelectedSlot(null);
            }
        } else {
            setSelectedSlot(slotIdx);
            setSelectedBenchId(null);
        }
    };

    const handleBenchClick = (playerId) => {
        if (selectedSlot !== null) {
            setSlotPlayers(prev => {
                const next = [...prev];
                next[selectedSlot] = playerId;
                saveLineup(next);
                return next;
            });
            setSelectedSlot(null);
            setSelectedBenchId(null);
        } else {
            setSelectedBenchId(selectedBenchId === playerId ? null : playerId);
            setSelectedSlot(null);
        }
    };

    if (loading) return (
        <div className="flex items-center justify-center" style={{ minHeight: '60vh' }}>
            <div className="w-8 h-8 border-2 rounded-full animate-spin" style={{ borderColor: '#1e293b', borderTopColor: '#22c55e' }} />
        </div>
    );

    const slotRoles = getSlotRoles(formation);
    const rows = PITCH_ROWS[formation] || PITCH_ROWS['4-4-2'];
    const startingIdSet = new Set(slotPlayers);
    const subs = players.filter(p => !startingIdSet.has(p.id)).sort((a, b) => b.overall - a.overall);
    const playerMap = Object.fromEntries(players.map(p => [p.id, p]));
    const { t } = useLocale();

    const pitchNodes = [];
    let slotIdx = 0;
    for (const row of rows) {
        for (let i = 0; i < row.count; i++) {
            const playerId = slotPlayers[slotIdx];
            const player = playerId ? playerMap[playerId] : null;
            const role = slotRoles[slotIdx];
            const mismatch = player && player.position !== role;
            // Narrow spacing for 2 and 3 player rows to reduce gaps
            const spread = row.count <= 2 ? 40 : row.count === 3 ? 50 : 70;
            const offset = (100 - spread) / 2;
            const x = row.count === 1 ? 50 : offset + (i * (spread / (row.count - 1)));
            pitchNodes.push({ x, y: row.y, player, role, mismatch, slotIdx });
            slotIdx++;
        }
    }

    const mismatchCount = pitchNodes.filter(n => n.mismatch).length;

    const swapHint = selectedSlot !== null
        ? t.tactics.swapHintStarter
        : selectedBenchId
            ? t.tactics.swapHintBench
            : t.tactics.swapHintDefault;

    return (
        <div className="max-w-6xl mx-auto p-6 space-y-4">
            {/* Header */}
            <motion.div initial={{ opacity: 0, y: -20 }} animate={{ opacity: 1, y: 0 }} className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                    <ClipboardList size={22} style={{ color: '#4ade80' }} />
                    <div>
                        <h1 className="text-xl font-bold" style={{ color: '#f1f5f9' }}>{t.tactics.title}</h1>
                        <p className="text-xs" style={{ color: '#64748b' }}>{t.tactics.subtitle}</p>
                    </div>
                </div>
                <div className="flex items-center gap-2">
                    {saved && (
                        <motion.div initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }}
                            className="flex items-center gap-1 text-xs px-3 py-1.5 rounded-lg" style={{ background: '#22c55e22', color: '#4ade80' }}>
                            <Check size={14} /> {t.common.saved}
                        </motion.div>
                    )}
                    <button onClick={resetLineup} className="flex items-center gap-1 text-xs px-3 py-1.5 rounded-lg transition-colors"
                        style={{ background: '#1e293b', color: '#94a3b8' }}
                        onMouseEnter={e => { e.currentTarget.style.background = '#334155'; }}
                        onMouseLeave={e => { e.currentTarget.style.background = '#1e293b'; }}>
                        <RotateCcw size={12} /> {t.common.reset}
                    </button>
                </div>
            </motion.div>

            <CollapsibleInfo title={t.tactics.aboutTitle} icon={ClipboardList}>
                <p>{t.tactics.aboutDesc}</p>
                <p className="mt-1" style={{ color: '#f59e0b' }}><strong>⚠️ {t.tactics.aboutTip}</strong></p>
            </CollapsibleInfo>

            <div className="grid lg:grid-cols-5 gap-4">
                {/* ── Left Panel: all settings ── */}
                <div className="lg:col-span-2 space-y-3">

                    {/* Formation */}
                    <motion.div initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.05 }}
                        className="card p-4">
                        <p className="text-xs font-semibold uppercase mb-2.5" style={{ color: '#64748b' }}>{t.tactics.formation}</p>
                        <div className="flex flex-wrap gap-2">
                            {FORMATIONS.map(f => (
                                <button key={f} onClick={() => changeFormation(f)} disabled={saving}
                                    className="px-3 py-1 rounded-lg text-xs font-semibold transition-all"
                                    style={{
                                        background: formation === f ? '#15803d' : '#111827',
                                        color: formation === f ? '#fff' : '#94a3b8',
                                        border: `1px solid ${formation === f ? '#22c55e' : '#1e293b'}`,
                                        boxShadow: formation === f ? '0 0 12px rgba(34,197,94,0.2)' : 'none'
                                    }}>
                                    {f}
                                </button>
                            ))}
                        </div>
                    </motion.div>

                    {/* Tactical Setup */}
                    <motion.div initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.08 }}
                        className="card p-4 space-y-3">
                        <div className="flex items-center gap-2">
                            <Zap size={13} style={{ color: '#f59e0b' }} />
                            <span className="text-sm font-semibold" style={{ color: '#e2e8f0' }}>{t.tactics.tacticalSetup}</span>
                        </div>
                        <div className="space-y-2.5">
                            {[
                                { label: t.tactics.playStyle, ids: PLAY_STYLE_IDS, tKey: 'playStyles', value: playStyle, setter: setPlayStyle, field: 'playStyle', activeColor: '#b45309', activeBorder: '#f59e0b' },
                                { label: t.tactics.pressing, ids: PRESSING_IDS, tKey: 'pressingOpts', value: pressing, setter: setPressing, field: 'pressing', activeColor: '#1e40af', activeBorder: '#3b82f6' },
                                { label: t.tactics.tackling, ids: TACKLING_IDS, tKey: 'tacklingOpts', value: tackling, setter: setTackling, field: 'tackling', activeColor: '#991b1b', activeBorder: '#ef4444' },
                            ].map(row => (
                                <div key={row.field}>
                                    <p className="text-[11px] font-medium mb-1.5" style={{ color: '#64748b' }}>{row.label}</p>
                                    <div className="flex flex-wrap gap-1.5">
                                        {row.ids.map(id => (
                                            <button key={id} onClick={() => { row.setter(id); saveTactics({ [row.field]: id }); }}
                                                className="px-2.5 py-1 rounded-lg text-xs font-semibold transition-all" title={t.tactics[row.tKey][id + 'Desc']}
                                                style={{
                                                    background: row.value === id ? row.activeColor : '#111827',
                                                    color: row.value === id ? '#fff' : '#94a3b8',
                                                    border: `1px solid ${row.value === id ? row.activeBorder : '#1e293b'}`
                                                }}>
                                                {t.tactics[row.tKey][id]}
                                            </button>
                                        ))}
                                    </div>
                                </div>
                            ))}
                            <div style={{ borderTop: '1px solid #1e293b', paddingTop: '8px' }} className="space-y-2">
                                <div className="flex items-center justify-between">
                                    <div>
                                        <p className="text-xs font-medium" style={{ color: '#94a3b8' }}>{t.tactics.offsideTrap}</p>
                                        <p className="text-[10px]" style={{ color: '#475569' }}>{t.tactics.offsideTrapDesc}</p>
                                    </div>
                                    <button onClick={() => { const v = !offsideTrap; setOffsideTrap(v); saveTactics({ offsideTrap: v }); }}
                                        className="w-9 h-5 rounded-full transition-colors relative shrink-0"
                                        style={{ background: offsideTrap ? '#22c55e' : '#374151' }}>
                                        <div className="absolute top-0.5 w-4 h-4 rounded-full bg-white transition-transform"
                                            style={{ left: offsideTrap ? '20px' : '2px' }} />
                                    </button>
                                </div>
                                <div className="flex items-center justify-between">
                                    <div>
                                        <p className="text-xs font-medium" style={{ color: '#94a3b8' }}>{t.tactics.shootOnSight}</p>
                                        <p className="text-[10px]" style={{ color: '#475569' }}>{t.tactics.shootOnSightDesc}</p>
                                    </div>
                                    <button onClick={() => { const v = !shootOnSight; setShootOnSight(v); saveTactics({ shootOnSight: v }); }}
                                        className="w-9 h-5 rounded-full transition-colors relative shrink-0"
                                        style={{ background: shootOnSight ? '#f59e0b' : '#374151' }}>
                                        <div className="absolute top-0.5 w-4 h-4 rounded-full bg-white transition-transform"
                                            style={{ left: shootOnSight ? '20px' : '2px' }} />
                                    </button>
                                </div>
                            </div>
                        </div>
                    </motion.div>

                    {/* Zone Tactics */}
                    <motion.div initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.11 }}
                        className="card p-4 space-y-3">
                        <div className="flex items-center gap-2">
                            <Map size={13} style={{ color: '#8b5cf6' }} />
                            <span className="text-sm font-semibold" style={{ color: '#e2e8f0' }}>{t.tactics.zoneTactics}</span>
                        </div>
                        <div className="space-y-2.5">
                            {[
                                { label: t.tactics.attackStyle, ids: ATTACK_STYLE_IDS, tKey: 'attackStyles', value: attackStyle, setter: setAttackStyle, field: 'attackStyle', activeColor: '#5b21b6', activeBorder: '#8b5cf6' },
                                { label: t.tactics.defLine, ids: DEF_LINE_IDS, tKey: 'defLines', value: defensiveLine, setter: setDefensiveLine, field: 'defensiveLine', activeColor: '#0c4a6e', activeBorder: '#0ea5e9' },
                                { label: t.tactics.attackZone, ids: ATTACK_ZONE_IDS, tKey: 'attackZones', value: attackZone, setter: setAttackZone, field: 'attackZone', activeColor: '#164e63', activeBorder: '#22d3ee' },
                            ].map(row => (
                                <div key={row.field}>
                                    <p className="text-[11px] font-medium mb-1.5" style={{ color: '#64748b' }}>{row.label}</p>
                                    <div className="flex flex-wrap gap-1.5">
                                        {row.ids.map(id => (
                                            <button key={id} onClick={() => { row.setter(id); saveTactics({ [row.field]: id }); }}
                                                className="px-2.5 py-1 rounded-lg text-xs font-semibold transition-all" title={t.tactics[row.tKey][id + 'Desc']}
                                                style={{
                                                    background: row.value === id ? row.activeColor : '#111827',
                                                    color: row.value === id ? '#fff' : '#94a3b8',
                                                    border: `1px solid ${row.value === id ? row.activeBorder : '#1e293b'}`
                                                }}>
                                                {t.tactics[row.tKey][id]}
                                            </button>
                                        ))}
                                    </div>
                                </div>
                            ))}
                        </div>
                    </motion.div>

                    {/* Key Roles */}
                    <motion.div initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.14 }}
                        className="card p-4 space-y-2.5">
                        <div className="flex items-center gap-2">
                            <Crown size={13} style={{ color: '#f59e0b' }} />
                            <span className="text-sm font-semibold" style={{ color: '#e2e8f0' }}>{t.tactics.keyRoles}</span>
                        </div>
                        {[
                            { label: t.tactics.captain, value: captainId, setter: setCaptainId, field: 'captainId', filter: () => true },
                            { label: t.tactics.penaltyTaker, value: penaltyTakerId, setter: setPenaltyTakerId, field: 'penaltyTakerId', filter: p => p.position !== 'GK' },
                            { label: t.tactics.freekickTaker, value: freeKickTakerId, setter: setFreeKickTakerId, field: 'freeKickTakerId', filter: p => p.position !== 'GK' },
                        ].map(role => (
                            <div key={role.field} className="flex items-center gap-2">
                                <span className="text-xs w-24 shrink-0" style={{ color: '#94a3b8' }}>{role.label}</span>
                                <select value={role.value || ''} onChange={e => { const v = e.target.value || null; role.setter(v); saveTactics({ [role.field]: v }); }}
                                    className="input-dark text-xs py-1.5 px-2 flex-1">
                                    <option value="">{t.tactics.noneOption}</option>
                                    {players.filter(role.filter).sort((a, b) => b.overall - a.overall).map(p => (
                                        <option key={p.id} value={p.id}>{p.firstName} {p.lastName} ({p.position} {p.overall})</option>
                                    ))}
                                </select>
                            </div>
                        ))}
                    </motion.div>
                </div>

                {/* ── Right Panel: pitch + lists ── */}
                <div className="lg:col-span-3 space-y-3">

                    {/* Swap hint */}
                    <div className="flex items-center gap-2 px-3 py-2 rounded-lg text-xs" style={{ background: '#0f172a', border: '1px solid #1e293b' }}>
                        <ArrowLeftRight size={14} style={{ color: (selectedSlot !== null || selectedBenchId) ? '#f59e0b' : '#475569' }} />
                        <span style={{ color: (selectedSlot !== null || selectedBenchId) ? '#fbbf24' : '#64748b' }}>{swapHint}</span>
                        {(selectedSlot !== null || selectedBenchId) && (
                            <button onClick={() => { setSelectedSlot(null); setSelectedBenchId(null); }}
                                className="ml-auto text-xs px-2 py-0.5 rounded" style={{ background: '#1e293b', color: '#94a3b8' }}>{t.common.cancel}</button>
                        )}
                    </div>

                    {/* Position mismatch warning */}
                    {mismatchCount > 0 && (
                        <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }}
                            className="flex items-center gap-2 px-3 py-2 rounded-lg text-xs"
                            style={{ background: '#f59e0b15', border: '1px solid #f59e0b33', color: '#fbbf24' }}>
                            <AlertTriangle size={14} />
                            <span>{t.tactics.mismatchWarning(mismatchCount)}</span>
                        </motion.div>
                    )}

                    {/* Pitch */}
                    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }}
                        className="card p-4">
                        <div className="pitch-bg relative" style={{ paddingBottom: '130%' }}>
                            {pitchNodes.map((node) => {
                                const isSelected = selectedSlot === node.slotIdx;
                                return (
                                    <div key={node.slotIdx} className="absolute flex flex-col items-center cursor-pointer"
                                        onClick={() => handleSlotClick(node.slotIdx)}
                                        onMouseEnter={e => node.player && showTooltip(node.player, e)}
                                        onMouseLeave={hideTooltip}
                                        style={{
                                            left: `${node.x}%`, top: `${node.y}%`, transform: 'translate(-50%, -50%)',
                                            transition: 'all 0.4s cubic-bezier(0.4, 0, 0.2, 1)'
                                        }}>
                                        <div className="relative">
                                            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-full flex items-center justify-center text-xs font-black shadow-lg transition-all"
                                                style={{
                                                    background: node.player ? POS_COLORS[node.player.position] : '#1e293b',
                                                    color: '#fff',
                                                    border: isSelected ? '3px solid #fbbf24' : '2px solid rgba(255,255,255,0.2)',
                                                    boxShadow: isSelected
                                                        ? '0 0 16px #f59e0b88'
                                                        : node.player ? `0 0 12px ${POS_COLORS[node.player.position]}44` : 'none',
                                                    transform: isSelected ? 'scale(1.15)' : 'scale(1)',
                                                }}>
                                                {node.player?.overall || '?'}
                                            </div>
                                            {node.mismatch && (
                                                <div className="absolute -top-1 -right-1 w-4 h-4 rounded-full flex items-center justify-center animate-pulse"
                                                    style={{ background: '#f59e0b', border: '1px solid #0a0e17' }}
                                                    title={`${node.player.position} player in ${node.role} slot`}>
                                                    <AlertTriangle size={10} style={{ color: '#0a0e17' }} />
                                                </div>
                                            )}
                                        </div>
                                        {node.player && (
                                            <span className="text-[10px] sm:text-xs font-medium mt-1 text-center leading-tight max-w-[60px] truncate"
                                                style={{ color: '#e2e8f0', textShadow: '0 1px 3px rgba(0,0,0,0.8)' }}>
                                                {node.player.lastName}
                                            </span>
                                        )}
                                        <span className="text-[8px] font-bold mt-0.5 px-1.5 rounded"
                                            style={{ background: POS_COLORS[node.role] + '44', color: POS_COLORS[node.role] }}>
                                            {node.role}
                                        </span>
                                    </div>
                                );
                            })}
                        </div>
                    </motion.div>

                    {/* Starting XI + Bench side by side */}
                    <div className="grid grid-cols-2 gap-3">
                        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.3 }}
                            className="card p-3">
                            <div className="flex items-center gap-2 mb-2">
                                <Users size={13} style={{ color: '#4ade80' }} />
                                <span className="text-xs font-semibold" style={{ color: '#e2e8f0' }}>{t.tactics.startingXI}</span>
                                <span className="text-[10px] ml-auto" style={{ color: '#64748b' }}>{slotPlayers.length}/11</span>
                            </div>
                            <div className="space-y-1">
                                {slotPlayers.map((playerId, idx) => {
                                    const p = playerMap[playerId];
                                    if (!p) return null;
                                    const role = slotRoles[idx];
                                    const mismatch = p.position !== role;
                                    return (
                                        <div key={`slot-${idx}`} onClick={() => handleSlotClick(idx)}
                                            className="flex items-center gap-1.5 py-1.5 px-2 rounded-lg cursor-pointer transition-all"
                                            onMouseEnter={e => showTooltip(p, e)}
                                            onMouseLeave={hideTooltip}
                                            style={{
                                                background: selectedSlot === idx ? '#f59e0b22' : '#0f172a',
                                                border: selectedSlot === idx ? '1px solid #f59e0b55' : '1px solid transparent',
                                            }}>
                                            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded"
                                                style={{ background: POS_COLORS[role] + '33', color: POS_COLORS[role] }}>
                                                {role}
                                            </span>
                                            {mismatch && <AlertTriangle size={11} style={{ color: '#f59e0b' }} />}
                                            <span className="text-xs font-medium flex-1 truncate" style={{ color: '#e2e8f0' }}>{p.lastName}</span>
                                            <span className="text-xs font-bold" style={{ color: '#4ade80' }}>{p.overall}</span>
                                        </div>
                                    );
                                })}
                            </div>
                        </motion.div>

                        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.35 }}
                            className="card p-3">
                            <div className="flex items-center gap-2 mb-2">
                                <Users size={13} style={{ color: '#64748b' }} />
                                <span className="text-xs font-semibold" style={{ color: '#94a3b8' }}>{t.tactics.bench}</span>
                                <span className="text-[10px] ml-auto" style={{ color: '#64748b' }}>{subs.length}</span>
                            </div>
                            <div className="space-y-1 max-h-72 overflow-y-auto">
                                {subs.map(p => (
                                    <div key={p.id} onClick={() => handleBenchClick(p.id)}
                                        className="flex items-center gap-1.5 py-1.5 px-2 rounded-lg cursor-pointer transition-all"
                                        onMouseEnter={e => showTooltip(p, e)}
                                        onMouseLeave={hideTooltip}
                                        style={{
                                            background: selectedBenchId === p.id ? '#f59e0b22' : '#0f172a',
                                            border: selectedBenchId === p.id ? '1px solid #f59e0b55' : '1px solid transparent',
                                        }}>
                                        <span className={`pos-${p.position?.toLowerCase()}`}>{p.position}</span>
                                        <span className="text-xs font-medium flex-1 truncate" style={{ color: '#e2e8f0', opacity: 0.7 }}>{p.lastName}</span>
                                        <span className="text-xs font-bold" style={{ color: '#94a3b8' }}>{p.overall}</span>
                                    </div>
                                ))}
                                {subs.length === 0 && <p className="text-xs text-center py-2" style={{ color: '#475569' }}>{t.tactics.noBenchPlayers}</p>}
                            </div>
                        </motion.div>
                    </div>
                </div>
            </div>
            <StatTooltipContent player={tooltip?.player} rect={tooltip?.rect} />
        </div>
    );
};

export default Tactics;
