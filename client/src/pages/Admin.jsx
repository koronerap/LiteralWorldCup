import { useEffect, useState, useCallback } from 'react';
import api from '../api';
import { motion } from 'framer-motion';
import {
    ShieldAlert, Play, CalendarPlus, Zap, Users, Bot, Swords, Trash2, AlertTriangle,
    CheckCircle, RefreshCw, Flag, Timer, Megaphone, Send, Package, ChevronDown,
    BarChart2, RotateCcw, CalendarCheck, XCircle, Wrench, Eye, Pencil, Save,
    Trophy, Award, Star, User,
} from 'lucide-react';
import { flag } from '../utils/flags';
import { useLocale } from '../context/LocaleContext';

const DEMO_RARITIES = [
    { key: 'common', min: 0, max: 44, color: '#94a3b8' },
    { key: 'uncommon', min: 45, max: 54, color: '#4ade80' },
    { key: 'rare', min: 55, max: 64, color: '#60a5fa' },
    { key: 'epic', min: 65, max: 74, color: '#a78bfa' },
    { key: 'legendary', min: 75, max: 100, color: '#f59e0b' },
];
const DEMO_POSITIONS = ['GK', 'DEF', 'MID', 'ATT'];
const POS_COLORS = { GK: '#f59e0b', DEF: '#3b82f6', MID: '#22c55e', ATT: '#ef4444' };
const DESTRUCTIVE_CONFIRM_ACTIONS = new Set([
    'delete-user',
    'reset-matches',
    'reset-bots',
    'end-season',
    'delete-scheduled',
    'delete-legacy-scheduled',
]);

const StatCard = ({ icon: Icon, label, value, color, delay }) => (
    <motion.div initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} transition={{ delay }}
        className="rounded-xl overflow-hidden p-4 flex items-center gap-3 relative transition-all"
        style={{
            background: 'linear-gradient(145deg, #0f172a, #111827)',
            border: '1px solid rgba(255,255,255,0.07)',
            boxShadow: '0 4px 20px -10px rgba(0,0,0,0.5)'
        }}>
        <div className="absolute top-0 left-0 w-1 h-full" style={{ background: color }} />
        <div className="w-10 h-10 rounded-lg flex items-center justify-center ml-1" style={{ background: `${color}15`, border: `1px solid ${color}33` }}>
            <Icon size={18} style={{ color }} />
        </div>
        <div className="ml-2">
            <p className="text-[10px] font-bold uppercase tracking-widest" style={{ color: '#64748b' }}>{label}</p>
            <p className="text-xl font-black tracking-tight" style={{ color: '#f1f5f9' }}>{value}</p>
        </div>
    </motion.div>
);

const ActionButton = ({ icon: Icon, label, description, color, onClick, loading, danger }) => (
    <button onClick={onClick} disabled={loading}
        className="rounded-xl p-4 w-full text-left hover:scale-[1.01] transition-transform flex items-center gap-4 relative overflow-hidden group"
        style={{
            background: danger ? '#450a0a33' : 'linear-gradient(145deg, #0f172a, #111827)',
            border: danger ? '1px solid #dc262655' : '1px solid rgba(255,255,255,0.07)',
            boxShadow: danger ? '0 4px 20px -10px rgba(220,38,38,0.2)' : '0 4px 20px -10px rgba(0,0,0,0.5)'
        }}>
        <div className="absolute top-0 right-0 w-32 h-full opacity-5 pointer-events-none transform translate-x-8 -skew-x-12" style={{ background: color }} />
        <div className="w-10 h-10 rounded-lg flex items-center justify-center flex-shrink-0 relative z-10" style={{ background: danger ? '#7f1d1d' : `${color}15`, border: danger ? '1px solid #dc2626' : `1px solid ${color}33` }}>
            {loading ? <RefreshCw size={18} className="animate-spin" style={{ color: danger ? '#fca5a5' : color }} /> : <Icon size={18} style={{ color: danger ? '#fca5a5' : color }} />}
        </div>
        <div className="flex-1 min-w-0 relative z-10">
            <p className="text-sm font-semibold tracking-wide" style={{ color: danger ? '#fca5a5' : '#e2e8f0' }}>{label}</p>
            <p className="text-[11px] mt-0.5" style={{ color: '#64748b' }}>{description}</p>
        </div>
    </button>
);

const TopTabButton = ({ icon: Icon, label, active, color, onClick }) => (
    <button
        onClick={onClick}
        className="flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-bold transition-all relative overflow-hidden"
        style={{
            borderColor: active ? `${color}44` : 'transparent',
            borderWidth: '1px',
            background: active ? `linear-gradient(145deg, ${color}15, transparent)` : 'transparent',
            color: active ? '#f8fafc' : '#64748b',
        }}>
        {active && <div className="absolute top-0 left-0 w-full h-0.5" style={{ background: color }} />}
        <Icon size={14} style={{ color: active ? color : '#64748b' }} />
        <span className="tracking-wide">{label}</span>
    </button>
);

const toDateTimeLocalValue = (value) => {
    if (!value) return '';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '';
    const offsetMs = date.getTimezoneOffset() * 60000;
    return new Date(date.getTime() - offsetMs).toISOString().slice(0, 16);
};


// ─── Collapsible section ─────────────────────────────────────────────────────
const CollapsibleSection = ({ title, color = '#64748b', children, defaultOpen = true }) => {
    const [open, setOpen] = useState(defaultOpen);
    return (
        <div className="rounded-xl overflow-hidden" style={{ border: '1px solid rgba(255,255,255,0.05)', background: 'rgba(0,0,0,0.1)' }}>
            <button
                onClick={() => setOpen(o => !o)}
                className="w-full flex items-center justify-between px-4 py-3"
                style={{ background: 'rgba(0,0,0,0.2)', borderLeft: `3px solid ${color}` }}
            >
                <h2 className="text-[11px] font-bold tracking-[0.2em] uppercase" style={{ color }}>{title}</h2>
                <ChevronDown size={14} style={{ color, transform: open ? 'rotate(0deg)' : 'rotate(-90deg)', transition: 'transform 0.25s ease' }} />
            </button>
            {open && <div className="p-4 space-y-3" style={{ background: 'transparent' }}>{children}</div>}
        </div>
    );
};

// ─── Admin page ──────────────────────────────────────────────────────────────
const Admin = () => {
    const { t } = useLocale();
    const [stats, setStats] = useState(null);
    const [users, setUsers] = useState([]);
    const [auditLogs, setAuditLogs] = useState([]);
    const [securityEvents, setSecurityEvents] = useState([]);
    const [blockedIps, setBlockedIps] = useState([]);
    const [activeView, setActiveView] = useState('ops');
    const [auditSearch, setAuditSearch] = useState('');
    const [auditActionFilter, setAuditActionFilter] = useState('');
    const [securitySearch, setSecuritySearch] = useState('');
    const [securityEventFilter, setSecurityEventFilter] = useState('');
    const [blockedIpSearch, setBlockedIpSearch] = useState('');
    const [loading, setLoading] = useState(true);
    const [actionLoading, setActionLoading] = useState('');
    const [message, setMessage] = useState('');
    const [error, setError] = useState('');
    const [showConfirm, setShowConfirm] = useState(null);
    const [userToDelete, setUserToDelete] = useState(null);
    const [elapsed, setElapsed] = useState('');
    const [newsTitle, setNewsTitle] = useState('');
    const [newsBody, setNewsBody] = useState('');
    const [newsTarget, setNewsTarget] = useState('');
    const [newsSending, setNewsSending] = useState(false);
    const [demoRarity, setDemoRarity] = useState('legendary');
    const [demoPosition, setDemoPosition] = useState(null);
    const [demoResult, setDemoResult] = useState(null);
    const [demoLoading, setDemoLoading] = useState(false);
    const [seasonStatus, setSeasonStatus] = useState(null);
    const [maintenance, setMaintenance] = useState(false);
    const [maintenanceLoading, setMaintenanceLoading] = useState(false);
    const [startSeasonModal, setStartSeasonModal] = useState(false);
    const [startSeasonNumber, setStartSeasonNumber] = useState('');
    const [clubs, setClubs] = useState([]);
    const [managedMatches, setManagedMatches] = useState([]);
    const [matchSearch, setMatchSearch] = useState('');
    const [editingMatchId, setEditingMatchId] = useState(null);
    const [editingHomeClubId, setEditingHomeClubId] = useState('');
    const [editingAwayClubId, setEditingAwayClubId] = useState('');
    const [editingScheduledAt, setEditingScheduledAt] = useState('');
    const [schedHomeId, setSchedHomeId] = useState('');
    const [schedAwayId, setSchedAwayId] = useState('');
    const [schedType, setSchedType] = useState('Test');
    const [schedTime, setSchedTime] = useState('');
    const [selectedUserClub, setSelectedUserClub] = useState(null);
    const [clubMatches, setClubMatches] = useState([]);
    const [clubMatchStats, setClubMatchStats] = useState(null);
    const [clubMatchesLoading, setClubMatchesLoading] = useState(false);

    const fetchMaintenance = useCallback(async () => {
        try { const res = await api.get('/admin/maintenance'); setMaintenance(res.data.maintenance); } catch { }
    }, []);

    const fetchSeasonStatus = useCallback(async () => {
        try { const res = await api.get('/admin/season-status'); setSeasonStatus(res.data); } catch { }
    }, []);

    const fetchAuditLogs = useCallback(async () => {
        try {
            const res = await api.get('/admin/audit-logs');
            setAuditLogs(res.data);
        } catch {
            setAuditLogs([]);
        }
    }, []);

    const fetchSecurityEvents = useCallback(async () => {
        try {
            const res = await api.get('/admin/security-events');
            setSecurityEvents(res.data);
        } catch {
            setSecurityEvents([]);
        }
    }, []);

    const fetchBlockedIps = useCallback(async () => {
        try {
            const res = await api.get('/admin/blocked-ips');
            setBlockedIps(res.data);
        } catch {
            setBlockedIps([]);
        }
    }, []);

    const handleScheduleMatch = async () => {
        if (!schedHomeId || !schedAwayId || !schedTime) {
            setError('Please fill all match scheduler fields');
            return;
        }
        setActionLoading('schedule-match');
        try {
            await api.post('/admin/schedule-match', {
                homeClubId: schedHomeId,
                awayClubId: schedAwayId,
                type: schedType,
                scheduledAt: schedTime
            });
            setMessage('Match scheduled successfully!');
            setSchedHomeId('');
            setSchedAwayId('');
            setSchedTime('');
            fetchManagedMatches();
            fetchData();
        } catch (err) {
            setError(err.response?.data?.error || 'Failed to schedule match');
        } finally {
            setActionLoading('');
        }
    };

    const fetchManagedMatches = useCallback(async () => {
        try {
            const res = await api.get('/admin/matches?status=SCHEDULED');
            setManagedMatches(res.data);
        } catch {
            setManagedMatches([]);
        }
    }, []);

    const fetchClubMatches = useCallback(async (clubId) => {
        setClubMatchesLoading(true);
        try {
            const res = await api.get(`/admin/clubs/${clubId}/matches`);
            setClubMatches(res.data.matches);
            setClubMatchStats(res.data.stats);
        } catch { setClubMatches([]); setClubMatchStats(null); }
        finally { setClubMatchesLoading(false); }
    }, []);

    const fetchData = useCallback(async () => {
        try {
            const [statsRes, usersRes, auditLogsRes, securityEventsRes, blockedIpsRes, matchesRes, clubsRes] = await Promise.all([
                api.get('/admin/stats'),
                api.get('/admin/users'),
                api.get('/admin/audit-logs'),
                api.get('/admin/security-events'),
                api.get('/admin/blocked-ips'),
                api.get('/admin/matches?status=SCHEDULED'),
                api.get('/admin/clubs')
            ]);
            setStats(statsRes.data);
            setUsers(usersRes.data);
            setAuditLogs(auditLogsRes.data);
            setSecurityEvents(securityEventsRes.data);
            setBlockedIps(blockedIpsRes.data);
            setManagedMatches(matchesRes.data);
            setClubs(clubsRes.data);
        } catch (err) { console.error(err); }
        finally { setLoading(false); }
    }, []);

    useEffect(() => { fetchData(); fetchSeasonStatus(); fetchMaintenance(); }, [fetchData, fetchSeasonStatus, fetchMaintenance]);

    const auditActionOptions = [...new Set(auditLogs.map(log => log.action).filter(Boolean))].sort();
    const filteredAuditLogs = auditLogs.filter((log) => {
        if (auditActionFilter && log.action !== auditActionFilter) return false;

        const haystack = [
            log.action,
            log.targetType,
            log.targetId,
            log.details?.ip,
            log.details?.userAgent,
            ...(log.details ? Object.values(log.details).map(String) : [])
        ].filter(Boolean).join(' ').toLowerCase();

        return !auditSearch || haystack.includes(auditSearch.trim().toLowerCase());
    });

    const securityEventOptions = [...new Set(securityEvents.map(event => event.eventType).filter(Boolean))].sort();
    const filteredSecurityEvents = securityEvents.filter((event) => {
        if (securityEventFilter && event.eventType !== securityEventFilter) return false;

        const haystack = [
            event.eventType,
            event.identifier,
            event.ip,
            event.userAgent,
            ...(event.details ? Object.values(event.details).map(String) : [])
        ].filter(Boolean).join(' ').toLowerCase();

        return !securitySearch || haystack.includes(securitySearch.trim().toLowerCase());
    });

    const filteredBlockedIps = blockedIps.filter((entry) => {
        if (!blockedIpSearch.trim()) return true;
        const haystack = [entry.ip, entry.blockedUntil].filter(Boolean).join(' ').toLowerCase();
        return haystack.includes(blockedIpSearch.trim().toLowerCase());
    });

    const filteredManagedMatches = managedMatches.filter((match) => {
        if (!matchSearch.trim()) return true;
        const haystack = [
            match.homeClub?.name,
            match.awayClub?.name,
            match.stage,
            match.league?.name,
            match.tournament?.name,
            match.matchDay,
        ].filter(Boolean).join(' ').toLowerCase();
        return haystack.includes(matchSearch.trim().toLowerCase());
    });

    const adminViews = [
        {
            key: 'ops',
            label: t.admin.menuOps,
            summary: `${stats?.scheduled ?? 0} scheduled matches, ${stats?.live ?? 0} live now`,
            icon: Wrench,
            color: '#60a5fa',
        },
        {
            key: 'content',
            label: t.admin.menuContent,
            summary: 'Scout demos and global news delivery',
            icon: Megaphone,
            color: '#f59e0b',
        },
        {
            key: 'security',
            label: t.admin.menuSecurity,
            summary: `${securityEvents.length} events, ${blockedIps.length} blocked IPs`,
            icon: ShieldAlert,
            color: '#ef4444',
        },
        {
            key: 'users',
            label: t.admin.menuUsers,
            summary: `${users.length} registered accounts`,
            icon: Users,
            color: '#4ade80',
        },
        {
            key: 'season',
            label: t.admin.menuSeason,
            summary: `Season ${seasonStatus?.seasonNumber ?? '—'} control and repair tools`,
            icon: Flag,
            color: '#a78bfa',
        },
    ];
    const activeViewMeta = adminViews.find((view) => view.key === activeView) || adminViews[0];
    const activeSummaryTone = activeViewMeta?.color || '#60a5fa';

    // Countdown timer for LIVE matches
    useEffect(() => {
        if (!stats?.liveAt || stats.live === 0) { setElapsed(''); return; }
        const liveAt = new Date(stats.liveAt).getTime();
        const matchDuration = 10 * 60 * 1000; // 10 min

        const tick = () => {
            const now = Date.now();
            const remaining = (liveAt + matchDuration) - now;
            if (remaining <= 0) {
                setElapsed(t.admin.readyToFinish);
            } else {
                const mins = Math.floor(remaining / 60000);
                const secs = Math.floor((remaining % 60000) / 1000);
                setElapsed(`${mins}:${secs.toString().padStart(2, '0')} ${t.admin.remaining}`);
            }
        };
        tick();
        const interval = setInterval(tick, 1000);
        return () => clearInterval(interval);
    }, [stats?.liveAt, stats?.live]);

    const handleDeleteUser = async () => {
        if (!userToDelete) return;
        setActionLoading('delete-user');
        setMessage(''); setError('');
        try {
            await api.delete(`/admin/users/${userToDelete.id}`, { data: { confirmAction: 'delete-user' } });
            setMessage(`User ${userToDelete.email} deleted.`);
            setUsers(prev => prev.filter(u => u.id !== userToDelete.id));
        } catch (err) {
            setError(err.response?.data?.error || t.admin.deleteUserFailed);
        } finally {
            setActionLoading('');
            setUserToDelete(null);
        }
    };

    const runAction = async (action, endpoint, method = 'post') => {
        setActionLoading(action);
        setMessage('');
        setError('');
        try {
            const payload = DESTRUCTIVE_CONFIRM_ACTIONS.has(action) ? { confirmAction: action } : undefined;
            const res = method === 'delete'
                ? await api.delete(endpoint, payload ? { data: payload } : undefined)
                : await api.post(endpoint, payload);
            setMessage(res.data.message);
            await fetchData();
            await fetchSeasonStatus();
        } catch (err) {
            setError(err.response?.data?.error || t.admin.actionFailed);
        } finally {
            setActionLoading('');
            setShowConfirm(null);
        }
    };

    const handleUnblockIp = async (ip) => {
        if (!ip) return;

        setActionLoading(`unblock-${ip}`);
        setMessage('');
        setError('');
        try {
            const encodedIp = encodeURIComponent(ip);
            const res = await api.delete(`/admin/blocked-ips/${encodedIp}`);
            setMessage(res.data.message || t.admin.unblockIpSuccess);
            await fetchBlockedIps();
            await fetchAuditLogs();
        } catch (err) {
            setError(err.response?.data?.error || t.admin.unblockIpFailed);
        } finally {
            setActionLoading('');
        }
    };

    const startEditingMatch = (match) => {
        setEditingMatchId(match.id);
        setEditingHomeClubId(match.homeClubId);
        setEditingAwayClubId(match.awayClubId);
        setEditingScheduledAt(toDateTimeLocalValue(match.scheduledAt));
    };

    const cancelEditingMatch = () => {
        setEditingMatchId(null);
        setEditingHomeClubId('');
        setEditingAwayClubId('');
        setEditingScheduledAt('');
    };

    const saveManagedMatch = async (matchId) => {
        setActionLoading(`save-match-${matchId}`);
        setMessage('');
        setError('');
        try {
            const res = await api.put(`/admin/matches/${matchId}/teams`, {
                homeClubId: editingHomeClubId,
                awayClubId: editingAwayClubId,
                scheduledAt: editingScheduledAt ? new Date(editingScheduledAt).toISOString() : null,
            });
            setMessage(res.data.message);
            cancelEditingMatch();
            await fetchManagedMatches();
            await fetchSeasonStatus();
            await fetchAuditLogs();
        } catch (err) {
            setError(err.response?.data?.error || t.admin.actionFailed);
        } finally {
            setActionLoading('');
        }
    };

    const deleteManagedMatch = async (matchId) => {
        setActionLoading(`delete-match-${matchId}`);
        setMessage('');
        setError('');
        try {
            const res = await api.delete(`/admin/matches/${matchId}`);
            setMessage(res.data.message);
            await fetchManagedMatches();
            await fetchSeasonStatus();
            await fetchAuditLogs();
        } catch (err) {
            setError(err.response?.data?.error || t.admin.actionFailed);
        } finally {
            setActionLoading('');
        }
    };

    const startSingleMatch = async (matchId) => {
        setActionLoading(`start-match-${matchId}`);
        setMessage('');
        setError('');
        try {
            const res = await api.post(`/admin/matches/${matchId}/start`);
            setMessage(res.data.message);
            await fetchManagedMatches();
            await fetchSeasonStatus();
            await fetchAuditLogs();
        } catch (err) {
            setError(err.response?.data?.error || t.admin.actionFailed);
        } finally {
            setActionLoading('');
        }
    };



    const toggleMaintenance = async () => {
        setMaintenanceLoading(true);
        try {
            const res = await api.post('/admin/maintenance', { enabled: !maintenance });
            setMaintenance(res.data.maintenance);
            setMessage(res.data.message);
        } catch (err) {
            setError(err.response?.data?.error || t.admin.actionFailed);
        } finally { setMaintenanceLoading(false); }
    };

    if (loading) return (
        <div className="flex items-center justify-center" style={{ minHeight: '60vh' }}>
            <div className="w-8 h-8 border-2 rounded-full animate-spin" style={{ borderColor: '#1e293b', borderTopColor: '#ef4444' }} />
        </div>
    );

    return (
        <div className="admin-shell max-w-7xl mx-auto p-4 md:p-6 space-y-6 overflow-x-hidden">
            <motion.div
                initial={{ opacity: 0, y: -20 }}
                animate={{ opacity: 1, y: 0 }}
                className="admin-hero relative overflow-hidden rounded-[28px] p-6 md:p-8">
                <div className="admin-hero-orb admin-hero-orb-red" />
                <div className="admin-hero-orb admin-hero-orb-blue" />
                <div className="relative flex flex-col gap-6 xl:flex-row xl:items-end xl:justify-between">
                    <div className="space-y-4 max-w-2xl">
                        <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-[11px] font-black tracking-[0.28em] uppercase"
                            style={{ background: '#7f1d1d33', color: '#fca5a5', border: '1px solid #7f1d1d55' }}>
                            <ShieldAlert size={14} />
                            {t.admin.title}
                        </div>
                        <div>
                            <h1 className="text-3xl md:text-4xl font-black leading-tight" style={{ color: '#f8fafc' }}>{t.admin.title}</h1>
                            <p className="mt-3 text-sm md:text-base max-w-xl" style={{ color: '#94a3b8' }}>{t.admin.panelSubtitle}</p>
                        </div>
                        <div className="flex flex-wrap gap-3 text-xs">
                            <div className="admin-hero-chip px-3 py-2 rounded-xl flex items-center gap-2">
                                <span style={{ color: '#64748b' }}>{t.admin.maintenance}</span>
                                <span style={{ color: maintenance ? '#f87171' : '#4ade80', fontWeight: 700 }}>{maintenance ? t.admin.maintenanceOn : t.admin.maintenanceOff}</span>
                            </div>
                        </div>
                    </div>
                    <div className="grid grid-cols-2 gap-3 min-w-0 xl:w-[520px] xl:grid-cols-4">
                        <div className="admin-kpi rounded-2xl p-4">
                            <p className="text-[11px] font-black tracking-[0.2em] uppercase" style={{ color: '#64748b' }}>{t.admin.statLabels.players}</p>
                            <p className="text-2xl font-black mt-2" style={{ color: '#f8fafc' }}>{stats?.users ?? 0}</p>
                        </div>
                        <div className="admin-kpi rounded-2xl p-4">
                            <p className="text-[11px] font-black tracking-[0.2em] uppercase" style={{ color: '#64748b' }}>{t.admin.statLabels.live}</p>
                            <p className="text-2xl font-black mt-2" style={{ color: '#4ade80' }}>{stats?.live ?? 0}</p>
                        </div>
                        <div className="admin-kpi rounded-2xl p-4">
                            <p className="text-[11px] font-black tracking-[0.2em] uppercase" style={{ color: '#64748b' }}>{t.admin.securityEvents}</p>
                            <p className="text-2xl font-black mt-2" style={{ color: '#fca5a5' }}>{securityEvents.length}</p>
                        </div>
                        <div className="admin-kpi rounded-2xl p-4">
                            <p className="text-[11px] font-black tracking-[0.2em] uppercase" style={{ color: '#64748b' }}>{t.admin.activeIpBlocks}</p>
                            <p className="text-2xl font-black mt-2" style={{ color: '#fdba74' }}>{blockedIps.length}</p>
                        </div>
                    </div>
                </div>
            </motion.div>

            <div className="flex flex-col gap-6">
                <div className="space-y-6 min-w-0 overflow-hidden">
                    <div className="admin-top-tabs grid grid-cols-2 gap-2 pb-1 md:grid-cols-5">
                        {adminViews.map((view) => (
                            <TopTabButton
                                key={view.key}
                                icon={view.icon}
                                label={view.label}
                                color={view.color}
                                active={activeView === view.key}
                                onClick={() => setActiveView(view.key)}
                            />
                        ))}
                    </div>

                    {message && (
                        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}
                            className="p-3 text-sm rounded-2xl flex items-center gap-2" style={{ background: '#15803d33', color: '#4ade80', border: '1px solid #15803d55' }}>
                            <CheckCircle size={16} /> {message}
                        </motion.div>
                    )}
                    {error && (
                        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}
                            className="p-3 text-sm rounded-2xl flex items-center gap-2" style={{ background: '#7f1d1d33', color: '#fca5a5', border: '1px solid #7f1d1d55' }}>
                            <AlertTriangle size={16} /> {error}
                        </motion.div>
                    )}

                    <motion.div
                        key={activeView}
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        className="admin-section-banner rounded-[24px] p-4"
                        style={{ borderColor: `${activeSummaryTone}33` }}>
                        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between min-w-0">
                            <div className="flex items-start gap-4 min-w-0">
                                <div className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0" style={{ background: `${activeSummaryTone}18`, border: `1px solid ${activeSummaryTone}33` }}>
                                    <activeViewMeta.icon size={18} style={{ color: activeSummaryTone }} />
                                </div>
                                <div className="min-w-0">
                                    <h2 className="text-lg md:text-xl font-black" style={{ color: '#f8fafc' }}>{activeViewMeta.label}</h2>
                                    <p className="text-xs md:text-sm mt-1 max-w-2xl" style={{ color: '#94a3b8' }}>{activeViewMeta.summary}</p>
                                </div>
                            </div>
                        </div>
                    </motion.div>

                    {activeView === 'ops' && (
                        <>
                            <CollapsibleSection title={t.admin.serverSettings} color="#a78bfa" defaultOpen={true}>
                                <div className="card p-4 flex items-center justify-between gap-4">
                                    <div className="flex items-center gap-3">
                                        <div className="w-10 h-10 rounded-lg flex items-center justify-center" style={{ background: maintenance ? '#ef444422' : '#22c55e22' }}>
                                            <Wrench size={18} style={{ color: maintenance ? '#ef4444' : '#22c55e' }} />
                                        </div>
                                        <div>
                                            <p className="text-sm font-semibold" style={{ color: '#e2e8f0' }}>{t.admin.maintenance}</p>
                                            <p className="text-xs" style={{ color: maintenance ? '#ef4444' : '#4ade80' }}>
                                                {maintenance ? t.admin.maintenanceOn : t.admin.maintenanceOff}
                                            </p>
                                            <p className="text-xs mt-0.5" style={{ color: '#64748b' }}>{t.admin.maintenanceDesc}</p>
                                        </div>
                                    </div>
                                    <button onClick={toggleMaintenance} disabled={maintenanceLoading}
                                        className="px-4 py-2 rounded-lg text-xs font-bold transition-all shrink-0"
                                        style={{
                                            background: maintenance ? '#15803d22' : '#7f1d1d22',
                                            color: maintenance ? '#4ade80' : '#ef4444',
                                            border: `1px solid ${maintenance ? '#15803d55' : '#7f1d1d55'}`,
                                            opacity: maintenanceLoading ? 0.6 : 1,
                                        }}>
                                        {maintenanceLoading
                                            ? <RefreshCw size={14} className="animate-spin" />
                                            : maintenance ? t.admin.disableMaintenance : t.admin.enableMaintenance}
                                    </button>
                                </div>
                            </CollapsibleSection>

                            <CollapsibleSection title={t.admin.overview} color="#60a5fa">
                                {stats && (
                                    <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                                        <StatCard icon={Users} label={t.admin.statLabels.players} value={stats.users} color="#4ade80" delay={0.05} />
                                        <StatCard icon={ShieldAlert} label={t.admin.statLabels.realClubs} value={stats.clubs} color="#60a5fa" delay={0.1} />
                                        <StatCard icon={Bot} label={t.admin.statLabels.botClubs} value={stats.bots} color="#f59e0b" delay={0.15} />
                                        <StatCard icon={Swords} label={t.admin.statLabels.played} value={stats.matches} color="#8b5cf6" delay={0.2} />
                                        <StatCard icon={CalendarPlus} label={t.admin.statLabels.scheduled} value={stats.scheduled} color="#22d3ee" delay={0.25} />
                                        <StatCard icon={Play} label={t.admin.statLabels.live} value={stats.live} color="#22c55e" delay={0.3} />
                                    </div>
                                )}
                            </CollapsibleSection>

                            <CollapsibleSection title={t.admin.matchMgmt} color="#22c55e">
                                {stats?.live > 0 && elapsed && (
                                    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}
                                        className="p-3 text-sm rounded-lg flex items-center gap-2"
                                        style={{ background: '#22c55e11', color: '#4ade80', border: '1px solid #22c55e33' }}>
                                        <Timer size={16} />
                                        <span className="font-bold">{t.admin.liveTimer.replace('{n}', stats.live)}</span>
                                        <span className="mx-1">—</span>
                                        <span>{elapsed}</span>
                                    </motion.div>
                                )}
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                                    <ActionButton icon={CalendarPlus} label={t.admin.actions.generateFixtures} description={t.admin.actions.generateFixturesDesc}
                                        color="#22d3ee" loading={actionLoading === 'fixtures'} onClick={() => runAction('fixtures', '/admin/generate-fixtures')} />
                                    <ActionButton icon={Play} label={t.admin.actions.startMatchDay} description={t.admin.actions.startMatchDayDesc}
                                        color="#22c55e" loading={actionLoading === 'matches'} onClick={() => runAction('matches', '/admin/start-matches')} />
                                    <ActionButton icon={Flag} label={t.admin.actions.finishMatches} description={t.admin.actions.finishMatchesDesc}
                                        color="#f59e0b" loading={actionLoading === 'finish'} onClick={() => runAction('finish', '/admin/finish-matches')} />
                                    <ActionButton icon={Zap} label={t.admin.actions.runFullDay} description={t.admin.actions.runFullDayDesc}
                                        color="#8b5cf6" loading={actionLoading === 'daily'} onClick={() => runAction('daily', '/admin/run-daily')} />
                                </div>
                            </CollapsibleSection>

                            <CollapsibleSection title={t.admin.matchManager} color="#38bdf8" defaultOpen={false}>
                                <div className="space-y-3">
                                    <div className="flex flex-col md:flex-row gap-3 md:items-center md:justify-between">
                                        <p className="text-xs" style={{ color: '#64748b' }}>{t.admin.matchManagerDesc}</p>
                                        <button
                                            onClick={fetchManagedMatches}
                                            className="px-3 py-1.5 rounded-lg text-xs font-bold"
                                            style={{ background: '#0f172a', color: '#38bdf8', border: '1px solid #0ea5e955' }}>
                                            {t.admin.refreshMatches}
                                        </button>
                                    </div>
                                    <input
                                        type="text"
                                        value={matchSearch}
                                        onChange={(e) => setMatchSearch(e.target.value)}
                                        placeholder={t.admin.matchSearchPlaceholder}
                                        className="w-full px-3 py-2 rounded-lg text-sm"
                                        style={{ background: '#0f172a', color: '#e2e8f0', border: '1px solid #1e293b' }}
                                    />
                                    <div className="card overflow-hidden">
                                        <div className="overflow-x-auto">
                                            <table className="table-dark w-full">
                                                <thead>
                                                    <tr>
                                                        <th>{t.admin.matchHeaders.time}</th>
                                                        <th>{t.admin.matchHeaders.competition}</th>
                                                        <th>{t.admin.matchHeaders.home}</th>
                                                        <th>{t.admin.matchHeaders.away}</th>
                                                        <th>{t.admin.matchHeaders.actions}</th>
                                                    </tr>
                                                </thead>
                                                <tbody>
                                                    {filteredManagedMatches.length === 0 && (
                                                        <tr>
                                                            <td colSpan="5" className="text-center text-sm py-6" style={{ color: '#64748b' }}>{t.admin.noManagedMatches}</td>
                                                        </tr>
                                                    )}
                                                    {filteredManagedMatches.map((match) => {
                                                        const editing = editingMatchId === match.id;
                                                        return (
                                                            <tr key={match.id}>
                                                                <td className="text-xs" style={{ color: '#94a3b8' }}>
                                                                    {editing ? (
                                                                        <div className="space-y-2 min-w-[210px]">
                                                                            <input
                                                                                type="datetime-local"
                                                                                value={editingScheduledAt}
                                                                                onChange={(e) => setEditingScheduledAt(e.target.value)}
                                                                                className="w-full px-2 py-1.5 rounded-lg text-xs"
                                                                                style={{ background: '#0f172a', color: '#e2e8f0', border: '1px solid #1e293b' }}
                                                                            />
                                                                            <span style={{ color: '#475569' }}>{match.matchDay ? `MD ${match.matchDay}` : '—'}</span>
                                                                        </div>
                                                                    ) : (
                                                                        <>
                                                                            {match.scheduledAt ? new Date(match.scheduledAt).toLocaleString() : '—'}
                                                                            <br />
                                                                            <span style={{ color: '#475569' }}>{match.matchDay ? `MD ${match.matchDay}` : '—'}</span>
                                                                        </>
                                                                    )}
                                                                </td>
                                                                <td className="text-xs max-w-[120px]" style={{ color: '#cbd5e1' }}>
                                                                    <div className="truncate" title={match.tournament?.name || match.league?.name || 'Friendly'}>
                                                                        {match.tournament?.name || match.league?.name || 'Friendly'}
                                                                    </div>
                                                                    <span style={{ color: '#475569' }} className="truncate block mt-0.5">{match.stage || match.status}</span>
                                                                </td>
                                                                <td>
                                                                    {editing ? (
                                                                        <select value={editingHomeClubId} onChange={(e) => setEditingHomeClubId(e.target.value)} className="w-full px-2 py-1.5 rounded-lg text-xs" style={{ background: '#0f172a', color: '#e2e8f0', border: '1px solid #1e293b' }}>
                                                                            {clubs.map((club) => <option key={club.id} value={club.id}>{club.name}{club.isBot ? ' (BOT)' : ''}</option>)}
                                                                        </select>
                                                                    ) : (
                                                                        <span className="text-xs font-semibold max-w-[120px] truncate block" title={match.homeClub?.name} style={{ color: '#e2e8f0' }}>{match.homeClub?.name}</span>
                                                                    )}
                                                                </td>
                                                                <td>
                                                                    {editing ? (
                                                                        <select value={editingAwayClubId} onChange={(e) => setEditingAwayClubId(e.target.value)} className="w-full px-2 py-1.5 rounded-lg text-xs" style={{ background: '#0f172a', color: '#e2e8f0', border: '1px solid #1e293b' }}>
                                                                            {clubs.map((club) => <option key={club.id} value={club.id}>{club.name}{club.isBot ? ' (BOT)' : ''}</option>)}
                                                                        </select>
                                                                    ) : (
                                                                        <span className="text-xs font-semibold max-w-[120px] truncate block" title={match.awayClub?.name} style={{ color: '#e2e8f0' }}>{match.awayClub?.name}</span>
                                                                    )}
                                                                </td>
                                                                <td className="text-right">
                                                                    <div className="flex justify-end gap-2">
                                                                        {editing ? (
                                                                            <>
                                                                                <button onClick={() => saveManagedMatch(match.id)} disabled={actionLoading === `save-match-${match.id}`} className="text-xs px-2 py-1 rounded" style={{ background: '#14532d33', color: '#4ade80', border: '1px solid #16653455' }}>
                                                                                    {actionLoading === `save-match-${match.id}` ? t.admin.processing : <span className="inline-flex items-center gap-1"><Save size={12} /> {t.admin.saveMatch}</span>}
                                                                                </button>
                                                                                <button onClick={cancelEditingMatch} className="text-xs px-2 py-1 rounded" style={{ background: '#1e293b', color: '#94a3b8' }}>{t.admin.cancel}</button>
                                                                            </>
                                                                        ) : (
                                                                            <>
                                                                                <button onClick={() => startSingleMatch(match.id)} disabled={actionLoading === `start-match-${match.id}`} className="text-xs px-2 py-1 rounded" style={{ background: '#14532d33', color: '#4ade80', border: '1px solid #16653455' }}>
                                                                                    {actionLoading === `start-match-${match.id}` ? t.admin.processing : <span className="inline-flex items-center gap-1"><Play size={12} /> Start</span>}
                                                                                </button>
                                                                                <button onClick={() => startEditingMatch(match)} className="text-xs px-2 py-1 rounded" style={{ background: '#082f49', color: '#38bdf8', border: '1px solid #0ea5e955' }}>
                                                                                    <span className="inline-flex items-center gap-1"><Pencil size={12} /> {t.admin.editMatch}</span>
                                                                                </button>
                                                                                <button onClick={() => deleteManagedMatch(match.id)} disabled={actionLoading === `delete-match-${match.id}`} className="text-xs px-2 py-1 rounded" style={{ background: '#7f1d1d33', color: '#fca5a5', border: '1px solid #7f1d1d55' }}>
                                                                                    {actionLoading === `delete-match-${match.id}` ? t.admin.processing : t.admin.deleteMatch}
                                                                                </button>
                                                                            </>
                                                                        )}
                                                                    </div>
                                                                </td>
                                                            </tr>
                                                        );
                                                    })}
                                                </tbody>
                                            </table>
                                        </div>
                                    </div>
                                </div>
                            </CollapsibleSection>

                            <CollapsibleSection title="Match Scheduler" color="#3b82f6" defaultOpen={true}>
                                <div className="card p-4 space-y-4">
                                    <div className="grid grid-cols-2 gap-4">
                                        <div>
                                            <label className="text-xs text-gray-400 mb-1 block">Home Club</label>
                                            <select className="input-dark w-full" value={schedHomeId} onChange={(e) => setSchedHomeId(e.target.value)}>
                                                <option value="">Select Home</option>
                                                {clubs.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                                            </select>
                                        </div>
                                        <div>
                                            <label className="text-xs text-gray-400 mb-1 block">Away Club</label>
                                            <select className="input-dark w-full" value={schedAwayId} onChange={(e) => setSchedAwayId(e.target.value)}>
                                                <option value="">Select Away</option>
                                                {clubs.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                                            </select>
                                        </div>
                                    </div>
                                    <div className="grid grid-cols-2 gap-4">
                                        <div>
                                            <label className="text-xs text-gray-400 mb-1 block">Match Type</label>
                                            <select className="input-dark w-full" value={schedType} onChange={(e) => setSchedType(e.target.value)}>
                                                <option value="Test">Test (No Stats)</option>
                                                <option value="League">League</option>
                                                <option value="Tournament">Tournament</option>
                                            </select>
                                        </div>
                                        <div>
                                            <label className="text-xs text-gray-400 mb-1 block">Date & Time</label>
                                            <input type="datetime-local" className="input-dark w-full" value={schedTime} onChange={(e) => setSchedTime(e.target.value)} />
                                        </div>
                                    </div>
                                    <button
                                        onClick={handleScheduleMatch}
                                        disabled={actionLoading === 'schedule-match'}
                                        className="btn-primary w-full py-2.5 rounded-lg font-bold"
                                    >
                                        {actionLoading === 'schedule-match' ? 'Scheduling...' : 'Schedule Match'}
                                    </button>
                                </div>
                            </CollapsibleSection>
                        </>
                    )}

                    {activeView === 'content' && (
                        <>
                            <CollapsibleSection title={t.admin.scoutDemo} color="#f59e0b" defaultOpen={false}>
                                <div className="card p-5 space-y-4">
                                    <div>
                                        <p className="text-xs mb-2" style={{ color: '#64748b' }}>{t.admin.rarity}</p>
                                        <div className="flex flex-wrap gap-2">
                                            {DEMO_RARITIES.map(r => (
                                                <button key={r.key} onClick={() => setDemoRarity(r.key)}
                                                    className="px-3 py-1.5 rounded-lg text-xs font-bold transition-all"
                                                    style={{ background: demoRarity === r.key ? `${r.color}22` : '#0f172a', border: `2px solid ${demoRarity === r.key ? r.color : '#1e293b'}`, color: demoRarity === r.key ? r.color : '#475569' }}>
                                                    {t.scout.rarities[r.key]} ({r.min}–{r.max})
                                                </button>
                                            ))}
                                        </div>
                                    </div>
                                    <div>
                                        <p className="text-xs mb-2" style={{ color: '#64748b' }}>{t.admin.position}</p>
                                        <div className="flex gap-2">
                                            <button onClick={() => setDemoPosition(null)}
                                                className="px-3 py-1.5 rounded-lg text-xs font-bold transition-all"
                                                style={{ background: demoPosition === null ? '#94a3b822' : '#0f172a', border: `2px solid ${demoPosition === null ? '#94a3b8' : '#1e293b'}`, color: demoPosition === null ? '#94a3b8' : '#475569' }}>
                                                {t.admin.any}
                                            </button>
                                            {DEMO_POSITIONS.map(pos => (
                                                <button key={pos} onClick={() => setDemoPosition(pos)}
                                                    className="px-3 py-1.5 rounded-lg text-xs font-bold transition-all"
                                                    style={{ background: demoPosition === pos ? `${POS_COLORS[pos]}22` : '#0f172a', border: `2px solid ${demoPosition === pos ? POS_COLORS[pos] : '#1e293b'}`, color: demoPosition === pos ? POS_COLORS[pos] : '#475569' }}>
                                                    {pos}
                                                </button>
                                            ))}
                                        </div>
                                    </div>
                                    <button onClick={async () => {
                                        setDemoLoading(true); setDemoResult(null);
                                        try {
                                            const res = await api.post('/admin/scout-demo', { rarity: demoRarity, position: demoPosition });
                                            setDemoResult(res.data.player);
                                        } catch (err) { setError(err.response?.data?.error || t.admin.demoFailed); }
                                        finally { setDemoLoading(false); }
                                    }} disabled={demoLoading}
                                        className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-bold transition-all"
                                        style={{ background: '#f59e0b22', color: '#f59e0b', border: '1px solid #f59e0b44' }}>
                                        {demoLoading ? <RefreshCw size={14} className="animate-spin" /> : <Package size={14} />}
                                        {t.admin.runDemo}
                                    </button>
                                    {demoResult && (() => {
                                        const r = DEMO_RARITIES.find(x => demoResult.overall >= x.min && demoResult.overall <= x.max) || DEMO_RARITIES[0]; // eslint-disable-line
                                        const STAT_KEYS = ['strength', 'speed', 'shooting', 'passing', 'defending', 'goalkeeping'];
                                        const STAT_LABELS = { strength: 'STR', speed: 'SPD', shooting: 'SHO', passing: 'PAS', defending: 'DEF', goalkeeping: 'GK' };
                                        return (
                                            <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
                                                className="rounded-xl overflow-hidden"
                                                style={{ border: `2px solid ${r.color}`, boxShadow: `0 0 20px ${r.color}22` }}>
                                                <div className="p-4 flex items-center gap-4 flex-wrap sm:flex-nowrap" style={{ background: `linear-gradient(135deg, ${r.color}15, transparent)` }}>
                                                    <div className="w-14 h-14 rounded-xl flex items-center justify-center text-2xl font-black shrink-0"
                                                        style={{ background: `${r.color}22`, color: r.color, border: `2px solid ${r.color}44` }}>
                                                        {demoResult.overall}
                                                    </div>
                                                    <div className="flex-1 min-w-0">
                                                        <p className="font-bold truncate" title={`${demoResult.firstName} ${demoResult.lastName}`} style={{ color: '#f1f5f9' }}>{demoResult.firstName} {demoResult.lastName}</p>
                                                        <div className="flex items-center gap-2 mt-0.5 flex-wrap">
                                                            <span className={`pos-${demoResult.position?.toLowerCase()}`}>{demoResult.position}</span>
                                                            <span className="text-xs" style={{ color: '#64748b' }}>{flag(demoResult.nationality)} {demoResult.nationality} Â· {demoResult.age}y</span>
                                                            <span className="text-xs font-bold px-2 py-0.5 rounded-md" style={{ background: `${r.color}15`, color: r.color, border: `1px solid ${r.color}33` }}>{t.scout.rarities[r.key]}</span>
                                                        </div>
                                                        {demoResult.value && <p className="text-xs mt-0.5 font-semibold" style={{ color: '#fbbf24' }}>${demoResult.value >= 1000000 ? (demoResult.value / 1000000).toFixed(1) + 'M' : (demoResult.value / 1000).toFixed(0) + 'K'}</p>}
                                                    </div>
                                                </div>
                                                <div className="p-4 grid grid-cols-2 gap-1.5" style={{ borderTop: `1px solid ${r.color}22` }}>
                                                    {STAT_KEYS.map(s => (
                                                        <div key={s} className="flex items-center gap-2">
                                                            <span className="text-[10px] w-7" style={{ color: '#64748b' }}>{STAT_LABELS[s]}</span>
                                                            <div className="flex-1 h-1.5 rounded-full" style={{ background: '#1e293b' }}>
                                                                <div className="h-full rounded-full" style={{ width: `${demoResult[s]}%`, background: r.color }} />
                                                            </div>
                                                            <span className="text-[10px] font-bold w-5 text-right" style={{ color: '#e2e8f0' }}>{demoResult[s]}</span>
                                                        </div>
                                                    ))}
                                                </div>
                                            </motion.div>
                                        );
                                    })()}
                                </div>
                            </CollapsibleSection>

                            <CollapsibleSection title={t.admin.sendNews} color="#a78bfa" defaultOpen={false}>
                                <div className="card p-4 space-y-3">
                                    <input type="text" placeholder={t.admin.newsTitle} value={newsTitle} onChange={e => setNewsTitle(e.target.value)}
                                        className="w-full px-3 py-2 rounded-lg text-sm" style={{ background: '#0f172a', color: '#e2e8f0', border: '1px solid #1e293b' }} />
                                    <textarea placeholder={t.admin.newsBody} value={newsBody} onChange={e => setNewsBody(e.target.value)} rows={3}
                                        className="w-full px-3 py-2 rounded-lg text-sm resize-none" style={{ background: '#0f172a', color: '#e2e8f0', border: '1px solid #1e293b' }} />
                                    <div className="flex items-center gap-3">
                                        <select value={newsTarget} onChange={e => setNewsTarget(e.target.value)}
                                            className="flex-1 px-3 py-2 rounded-lg text-sm" style={{ background: '#0f172a', color: '#e2e8f0', border: '1px solid #1e293b' }}>
                                            <option value="">{t.admin.everyone}</option>
                                            {users.map(u => <option key={u.id} value={u.id}>{u.email} ({u.club?.name || t.admin.noClub})</option>)}
                                        </select>
                                        <button disabled={newsSending || !newsTitle.trim() || !newsBody.trim()}
                                            onClick={async () => {
                                                setNewsSending(true); setMessage(''); setError('');
                                                try {
                                                    const res = await api.post('/news/admin/send', { title: newsTitle, body: newsBody, targetUserId: newsTarget || undefined });
                                                    setMessage(res.data.message);
                                                    setNewsTitle(''); setNewsBody(''); setNewsTarget('');
                                                } catch (err) { setError(err.response?.data?.error || t.admin.sendFailed); }
                                                finally { setNewsSending(false); }
                                            }}
                                            className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold transition-all"
                                            style={{ background: newsSending ? '#1e293b' : '#f59e0b22', color: '#f59e0b', border: '1px solid #f59e0b44' }}>
                                            {newsSending ? <RefreshCw size={14} className="animate-spin" /> : <Send size={14} />}
                                            {t.admin.send}
                                        </button>
                                    </div>
                                </div>
                            </CollapsibleSection>
                        </>
                    )}

                    {activeView === 'users' && (
                        <>
                            <CollapsibleSection title={`${t.admin.registeredUsers} (${users.length})`} defaultOpen={false}>
                                <div className="card overflow-hidden">
                                    <div className="overflow-x-auto">
                                        <table className="table-dark w-full">
                                            <thead>
                                                <tr>
                                                    <th>{t.admin.tableHeaders.email}</th><th>{t.admin.tableHeaders.club}</th><th className="text-center">{t.admin.tableHeaders.pts}</th><th className="text-center">{t.admin.tableHeaders.admin}</th><th>{t.admin.tableHeaders.joined}</th><th>{t.admin.tableHeaders.lastActive}</th><th>{t.admin.tableHeaders.referredBy}</th><th></th>
                                                </tr>
                                            </thead>
                                            <tbody>
                                                {users.map(u => (
                                                    <tr key={u.id}>
                                                        <td className="text-sm max-w-[150px] sm:max-w-[200px]" style={{ color: '#e2e8f0' }}>
                                                            <div className="flex items-center gap-1.5 min-w-0">
                                                                <span className="truncate">{u.email}</span>
                                                                {u.emailVerified && <CheckCircle size={14} style={{ color: '#4ade80' }} className="shrink-0" title="Verified" />}
                                                            </div>
                                                        </td>
                                                        <td className="text-sm max-w-[120px] sm:max-w-[150px] truncate" style={{ color: '#94a3b8' }} title={u.club?.name || '—'}>{u.club?.name || '—'}</td>
                                                        <td className="text-center text-sm font-bold" style={{ color: '#4ade80' }}>{u.club?.points ?? '—'}</td>
                                                        <td className="text-center">{u.isAdmin && <span className="text-xs px-2 py-0.5 rounded-full whitespace-nowrap" style={{ background: '#ef444422', color: '#f87171' }}>{t.admin.adminBadge}</span>}</td>
                                                        <td className="text-xs" style={{ color: '#64748b' }}>{new Date(u.createdAt).toLocaleDateString()}</td>
                                                        <td className="text-xs" style={{ color: '#94a3b8' }}>
                                                            {(u.lastLoginAt || u.createdAt) ? (() => {
                                                                const date = u.lastLoginAt || u.createdAt;
                                                                const diff = Date.now() - new Date(date).getTime();
                                                                const h = Math.floor(diff / 3600000);
                                                                const d = Math.floor(h / 24);
                                                                return <><span>{new Date(date).toLocaleDateString()}</span><br /><span style={{ color: '#475569' }}>{d > 0 ? t.admin.dAgo.replace('{n}', d) : t.admin.hAgo.replace('{n}', h)}</span></>;
                                                            })() : <span style={{ color: '#334155' }}>—</span>}
                                                        </td>
                                                        <td className="text-xs" style={{ color: u.referredByEmail ? '#a78bfa' : '#334155' }}>{u.referredByEmail ?? '—'}</td>
                                                        <td className="text-right">
                                                            {!u.isAdmin && (
                                                                <button onClick={() => setUserToDelete({ id: u.id, email: u.email })}
                                                                    className="text-xs px-2 py-1 rounded" style={{ background: '#7f1d1d33', color: '#f87171', border: '1px solid #7f1d1d55' }}>
                                                                    Delete
                                                                </button>
                                                            )}
                                                        </td>
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    </div>
                                </div>
                            </CollapsibleSection>

                            <CollapsibleSection title="USER MATCH HISTORY" color="#60a5fa" defaultOpen={true}>
                                <div className="card p-4 space-y-4">
                                    {!selectedUserClub ? (
                                        <>
                                            <p className="text-xs" style={{ color: '#64748b' }}>Click a user above to view their club's match history.</p>
                                            <div className="rounded-lg overflow-hidden" style={{ border: '1px solid #1e293b' }}>
                                                {users.filter(u => u.club).map(u => (
                                                    <button key={u.id} onClick={() => { setSelectedUserClub({ userId: u.id, email: u.email, clubId: u.club.id, clubName: u.club.name }); fetchClubMatches(u.club.id); }}
                                                        className="w-full flex items-center gap-3 px-3 py-2 text-left transition-colors hover:bg-white/5"
                                                        style={{ borderBottom: '1px solid #1e293b' }}>
                                                        <User size={14} style={{ color: '#60a5fa' }} />
                                                        <span className="text-sm" style={{ color: '#e2e8f0' }}>{u.email}</span>
                                                        <span className="text-xs ml-auto font-medium" style={{ color: '#94a3b8' }}>{u.club.name}</span>
                                                        <span className="text-xs font-bold px-1.5 py-0.5 rounded" style={{ background: '#1e293b', color: '#4ade80' }}>{u.club.points ?? 0} pts</span>
                                                    </button>
                                                ))}
                                                {users.filter(u => u.club).length === 0 && (
                                                    <p className="text-sm text-center py-4" style={{ color: '#64748b' }}>No users with clubs found.</p>
                                                )}
                                            </div>
                                        </>
                                    ) : (
                                        <div className="space-y-3">
                                            <div className="flex items-center justify-between">
                                                <div className="flex items-center gap-3">
                                                    <User size={16} style={{ color: '#60a5fa' }} />
                                                    <div>
                                                        <span className="font-bold" style={{ color: '#e2e8f0' }}>{selectedUserClub.clubName}</span>
                                                        <span className="text-xs ml-2" style={{ color: '#64748b' }}>{selectedUserClub.email}</span>
                                                    </div>
                                                </div>
                                                <button onClick={() => { setSelectedUserClub(null); setClubMatches([]); setClubMatchStats(null); }}
                                                    className="text-xs px-3 py-1.5 rounded-lg" style={{ background: '#1e293b', color: '#94a3b8' }}>Clear</button>
                                            </div>

                                            {clubMatchesLoading ? (
                                                <div className="text-center py-6"><RefreshCw size={18} className="animate-spin mx-auto" style={{ color: '#60a5fa' }} /></div>
                                            ) : clubMatches.length === 0 ? (
                                                <p className="text-sm text-center py-6" style={{ color: '#64748b' }}>No match history found.</p>
                                            ) : (
                                                <>
                                                    {clubMatchStats && (
                                                        <div className="flex items-center gap-4 text-xs flex-wrap" style={{ color: '#64748b' }}>
                                                            <span>{clubMatches.length} matches</span>
                                                            <span style={{ color: '#4ade80' }}>{clubMatchStats.wins}W</span>
                                                            <span style={{ color: '#94a3b8' }}>{clubMatchStats.draws}D</span>
                                                            <span style={{ color: '#f87171' }}>{clubMatchStats.losses}L</span>
                                                            <span>GF {clubMatchStats.goalsFor} — GA {clubMatchStats.goalsAg}</span>
                                                        </div>
                                                    )}
                                                    <div className="overflow-x-auto rounded-lg" style={{ border: '1px solid #1e293b' }}>
                                                        <table className="table-dark w-full">
                                                            <thead>
                                                                <tr>
                                                                    <th>Date</th>
                                                                    <th>Type</th>
                                                                    <th>Match</th>
                                                                    <th className="text-center">Score</th>
                                                                    <th className="text-center">Result</th>
                                                                    <th>MOTM</th>
                                                                </tr>
                                                            </thead>
                                                            <tbody>
                                                                {clubMatches.map(m => (
                                                                    <tr key={m.matchId}>
                                                                        <td className="text-xs" style={{ color: '#94a3b8' }}>{new Date(m.playedAt).toLocaleDateString()}</td>
                                                                        <td>
                                                                            {m.matchType === 'league' && <Trophy size={13} style={{ color: '#3b82f6' }} title="League" />}
                                                                            {m.matchType === 'tournament' && <Award size={13} style={{ color: '#f59e0b' }} title="Tournament" />}
                                                                            {m.matchType === 'friendly' && <Swords size={13} style={{ color: '#64748b' }} title="Friendly" />}
                                                                        </td>
                                                                        <td className="text-xs" style={{ color: '#e2e8f0' }}>
                                                                            <span title={m.homeClub.name} className="truncate inline-block max-w-[80px] align-middle">{m.homeClub.name}</span>
                                                                            <span className="mx-1" style={{ color: '#475569' }}>vs</span>
                                                                            <span title={m.awayClub.name} className="truncate inline-block max-w-[80px] align-middle">{m.awayClub.name}</span>
                                                                        </td>
                                                                        <td className="text-center text-xs font-bold" style={{ color: '#e2e8f0' }}>
                                                                            {m.homeScore}-{m.awayScore}
                                                                            {m.extraTime && <span className="text-[10px] ml-0.5" style={{ color: '#64748b' }}>AET</span>}
                                                                            {m.penaltyHome != null && <span className="text-[10px] ml-0.5" style={{ color: '#a78bfa' }}>({m.penaltyHome}-{m.penaltyAway}p)</span>}
                                                                        </td>
                                                                        <td className="text-center">
                                                                            <span className="text-xs font-bold px-2 py-0.5 rounded-full" style={{
                                                                                background: m.result === 'W' ? '#16a34a22' : m.result === 'L' ? '#dc262622' : '#64748b22',
                                                                                color: m.result === 'W' ? '#4ade80' : m.result === 'L' ? '#f87171' : '#94a3b8',
                                                                            }}>{m.result}</span>
                                                                        </td>
                                                                        <td className="text-xs" style={{ color: '#fbbf24' }}>
                                                                            {m.motm ? (
                                                                                <span className="inline-flex items-center gap-1">
                                                                                    <Star size={10} /> {m.motm.name} ({m.motm.rating})
                                                                                </span>
                                                                            ) : '—'}
                                                                        </td>
                                                                    </tr>
                                                                ))}
                                                            </tbody>
                                                        </table>
                                                    </div>
                                                </>
                                            )}
                                        </div>
                                    )}
                                </div>
                            </CollapsibleSection>
                        </>
                    )}

                    {activeView === 'security' && (
                        <>
                            <CollapsibleSection title={`${t.admin.auditLogs} (${filteredAuditLogs.length}/${auditLogs.length})`} color="#60a5fa" defaultOpen={false}>
                                <div className="space-y-3 mb-3">
                                    <div className="flex items-center justify-between gap-3">
                                        <p className="text-xs" style={{ color: '#64748b' }}>{t.admin.auditLogsDesc}</p>
                                        <button
                                            onClick={fetchAuditLogs}
                                            disabled={actionLoading === 'refresh-audit-logs'}
                                            className="px-3 py-1.5 rounded-lg text-xs font-bold"
                                            style={{ background: '#1d4ed822', color: '#60a5fa', border: '1px solid #1d4ed855' }}>
                                            {t.admin.refreshLogs}
                                        </button>
                                    </div>
                                    <div className="flex flex-col md:flex-row gap-3">
                                        <input
                                            type="text"
                                            value={auditSearch}
                                            onChange={(e) => setAuditSearch(e.target.value)}
                                            placeholder={t.admin.auditSearchPlaceholder}
                                            className="flex-1 px-3 py-2 rounded-lg text-sm"
                                            style={{ background: '#0f172a', color: '#e2e8f0', border: '1px solid #1e293b' }}
                                        />
                                        <select
                                            value={auditActionFilter}
                                            onChange={(e) => setAuditActionFilter(e.target.value)}
                                            className="md:w-60 px-3 py-2 rounded-lg text-sm"
                                            style={{ background: '#0f172a', color: '#e2e8f0', border: '1px solid #1e293b' }}>
                                            <option value="">{t.admin.allActions}</option>
                                            {auditActionOptions.map((action) => (
                                                <option key={action} value={action}>{action}</option>
                                            ))}
                                        </select>
                                    </div>
                                </div>
                                <div className="card overflow-hidden">
                                    <div className="overflow-x-auto">
                                        <table className="table-dark w-full">
                                            <thead>
                                                <tr>
                                                    <th>{t.admin.auditHeaders.time}</th>
                                                    <th>{t.admin.auditHeaders.action}</th>
                                                    <th>{t.admin.auditHeaders.target}</th>
                                                    <th>{t.admin.auditHeaders.ip}</th>
                                                    <th>{t.admin.auditHeaders.details}</th>
                                                </tr>
                                            </thead>
                                            <tbody>
                                                {filteredAuditLogs.length === 0 && (
                                                    <tr>
                                                        <td colSpan="5" className="text-center text-sm py-6" style={{ color: '#64748b' }}>
                                                            {auditLogs.length === 0 ? t.admin.noAuditLogs : t.admin.noAuditMatches}
                                                        </td>
                                                    </tr>
                                                )}
                                                {filteredAuditLogs.map((log) => {
                                                    const details = log.details || {};
                                                    return (
                                                        <tr key={log.id}>
                                                            <td className="text-xs max-w-[100px] truncate" style={{ color: '#94a3b8' }}>{new Date(log.createdAt).toLocaleString()}</td>
                                                            <td className="text-xs font-semibold max-w-[120px] truncate" style={{ color: '#e2e8f0' }} title={log.action}>{log.action}</td>
                                                            <td className="text-xs max-w-[100px] truncate" style={{ color: '#94a3b8' }}>
                                                                {log.targetType || '—'}
                                                                {log.targetId ? <><br /><span style={{ color: '#475569' }} title={log.targetId}>{log.targetId}</span></> : null}
                                                            </td>
                                                            <td className="text-xs max-w-[100px] truncate" style={{ color: '#94a3b8' }} title={details.ip || ''}>{details.ip || '—'}</td>
                                                            <td className="text-xs max-w-[150px] sm:max-w-xs" style={{ color: '#cbd5e1' }}>
                                                                <div className="flex items-start gap-2">
                                                                    <Eye size={12} style={{ color: '#64748b', marginTop: 2, flexShrink: 0 }} />
                                                                    <div className="space-y-0.5">
                                                                        {Object.entries(details)
                                                                            .filter(([key]) => key !== 'ip' && key !== 'userAgent')
                                                                            .slice(0, 4)
                                                                            .map(([key, value]) => (
                                                                                <div key={key}><span style={{ color: '#64748b' }}>{key}:</span> {String(value)}</div>
                                                                            ))}
                                                                        {details.userAgent ? <div style={{ color: '#475569' }}>{details.userAgent}</div> : null}
                                                                        {Object.keys(details).length === 0 ? <span style={{ color: '#475569' }}>—</span> : null}
                                                                    </div>
                                                                </div>
                                                            </td>
                                                        </tr>
                                                    );
                                                })}
                                            </tbody>
                                        </table>
                                    </div>
                                </div>
                            </CollapsibleSection>

                            <CollapsibleSection title={`${t.admin.securityEvents} (${filteredSecurityEvents.length}/${securityEvents.length})`} color="#ef4444" defaultOpen={false}>
                                <div className="space-y-3 mb-3">
                                    <div className="flex items-center justify-between gap-3">
                                        <p className="text-xs" style={{ color: '#64748b' }}>{t.admin.securityEventsDesc}</p>
                                        <button
                                            onClick={fetchSecurityEvents}
                                            className="px-3 py-1.5 rounded-lg text-xs font-bold"
                                            style={{ background: '#7f1d1d33', color: '#f87171', border: '1px solid #7f1d1d55' }}>
                                            {t.admin.refreshSecurityEvents}
                                        </button>
                                    </div>
                                    <div className="flex flex-col md:flex-row gap-3">
                                        <input
                                            type="text"
                                            value={securitySearch}
                                            onChange={(e) => setSecuritySearch(e.target.value)}
                                            placeholder={t.admin.securitySearchPlaceholder}
                                            className="flex-1 px-3 py-2 rounded-lg text-sm"
                                            style={{ background: '#0f172a', color: '#e2e8f0', border: '1px solid #1e293b' }}
                                        />
                                        <select
                                            value={securityEventFilter}
                                            onChange={(e) => setSecurityEventFilter(e.target.value)}
                                            className="md:w-64 px-3 py-2 rounded-lg text-sm"
                                            style={{ background: '#0f172a', color: '#e2e8f0', border: '1px solid #1e293b' }}>
                                            <option value="">{t.admin.allSecurityEvents}</option>
                                            {securityEventOptions.map((eventType) => (
                                                <option key={eventType} value={eventType}>{eventType}</option>
                                            ))}
                                        </select>
                                    </div>
                                </div>
                                <div className="card overflow-hidden">
                                    <div className="overflow-x-auto">
                                        <table className="table-dark w-full">
                                            <thead>
                                                <tr>
                                                    <th>{t.admin.securityHeaders.time}</th>
                                                    <th>{t.admin.securityHeaders.event}</th>
                                                    <th>{t.admin.securityHeaders.identifier}</th>
                                                    <th>{t.admin.securityHeaders.ip}</th>
                                                    <th>{t.admin.securityHeaders.details}</th>
                                                </tr>
                                            </thead>
                                            <tbody>
                                                {filteredSecurityEvents.length === 0 && (
                                                    <tr>
                                                        <td colSpan="5" className="text-center text-sm py-6" style={{ color: '#64748b' }}>
                                                            {securityEvents.length === 0 ? t.admin.noSecurityEvents : t.admin.noSecurityMatches}
                                                        </td>
                                                    </tr>
                                                )}
                                                {filteredSecurityEvents.map((event) => {
                                                    const details = event.details || {};
                                                    return (
                                                        <tr key={event.id}>
                                                            <td className="text-xs max-w-[100px] truncate" style={{ color: '#94a3b8' }}>{new Date(event.createdAt).toLocaleString()}</td>
                                                            <td className="text-xs font-semibold max-w-[120px] truncate" style={{ color: '#fca5a5' }} title={event.eventType}>{event.eventType}</td>
                                                            <td className="text-xs break-all max-w-[150px]" style={{ color: '#94a3b8' }}>{event.identifier || '—'}</td>
                                                            <td className="text-xs max-w-[120px] truncate" style={{ color: '#94a3b8' }} title={event.ip || ''}>{event.ip || '—'}</td>
                                                            <td className="text-xs" style={{ color: '#cbd5e1' }}>
                                                                <div className="space-y-0.5">
                                                                    {Object.entries(details).slice(0, 4).map(([key, value]) => (
                                                                        <div key={key}><span style={{ color: '#64748b' }}>{key}:</span> {String(value)}</div>
                                                                    ))}
                                                                    {event.userAgent ? <div style={{ color: '#475569' }}>{event.userAgent}</div> : null}
                                                                    {Object.keys(details).length === 0 && !event.userAgent ? <span style={{ color: '#475569' }}>—</span> : null}
                                                                </div>
                                                            </td>
                                                        </tr>
                                                    );
                                                })}
                                            </tbody>
                                        </table>
                                    </div>
                                </div>
                            </CollapsibleSection>

                            <CollapsibleSection title={`${t.admin.activeIpBlocks} (${filteredBlockedIps.length}/${blockedIps.length})`} color="#f97316" defaultOpen={false}>
                                <div className="space-y-3 mb-3">
                                    <div className="flex items-center justify-between gap-3">
                                        <p className="text-xs" style={{ color: '#64748b' }}>{t.admin.activeIpBlocksDesc}</p>
                                        <button
                                            onClick={fetchBlockedIps}
                                            className="px-3 py-1.5 rounded-lg text-xs font-bold"
                                            style={{ background: '#9a341222', color: '#fb923c', border: '1px solid #9a341255' }}>
                                            {t.admin.refreshBlockedIps}
                                        </button>
                                    </div>
                                    <input
                                        type="text"
                                        value={blockedIpSearch}
                                        onChange={(e) => setBlockedIpSearch(e.target.value)}
                                        placeholder={t.admin.blockedIpSearchPlaceholder}
                                        className="w-full px-3 py-2 rounded-lg text-sm"
                                        style={{ background: '#0f172a', color: '#e2e8f0', border: '1px solid #1e293b' }}
                                    />
                                </div>
                                <div className="card overflow-hidden">
                                    <div className="overflow-x-auto">
                                        <table className="table-dark w-full">
                                            <thead>
                                                <tr>
                                                    <th>{t.admin.blockedIpHeaders.ip}</th>
                                                    <th>{t.admin.blockedIpHeaders.reason}</th>
                                                    <th>{t.admin.blockedIpHeaders.blockedUntil}</th>
                                                    <th>{t.admin.blockedIpHeaders.remaining}</th>
                                                    <th>{t.admin.blockedIpHeaders.actions}</th>
                                                </tr>
                                            </thead>
                                            <tbody>
                                                {filteredBlockedIps.length === 0 && (
                                                    <tr>
                                                        <td colSpan="5" className="text-center text-sm py-6" style={{ color: '#64748b' }}>
                                                            {blockedIps.length === 0 ? t.admin.noBlockedIps : t.admin.noBlockedIpMatches}
                                                        </td>
                                                    </tr>
                                                )}
                                                {filteredBlockedIps.map((entry) => (
                                                    <tr key={entry.ip}>
                                                        <td className="text-xs font-semibold" style={{ color: '#fdba74' }}>{entry.ip}</td>
                                                        <td className="text-xs break-all" style={{ color: '#94a3b8' }}>{entry.reason || '—'}</td>
                                                        <td className="text-xs" style={{ color: '#94a3b8' }}>{new Date(entry.blockedUntil).toLocaleString()}</td>
                                                        <td className="text-xs" style={{ color: '#cbd5e1' }}>
                                                            {Math.max(0, Math.ceil((entry.remainingMs || 0) / 60000))}m
                                                        </td>
                                                        <td className="text-right">
                                                            <button
                                                                onClick={() => handleUnblockIp(entry.ip)}
                                                                disabled={actionLoading === `unblock-${entry.ip}`}
                                                                className="text-xs px-2 py-1 rounded"
                                                                style={{ background: '#7f1d1d33', color: '#fca5a5', border: '1px solid #7f1d1d55' }}>
                                                                {actionLoading === `unblock-${entry.ip}` ? t.admin.unblockingIp : t.admin.unblockIp}
                                                            </button>
                                                        </td>
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    </div>
                                </div>
                            </CollapsibleSection>
                        </>
                    )}

                    {activeView === 'season' && (
                        <>
                            <CollapsibleSection title={t.admin.seasonMgmt} color="#f59e0b" defaultOpen={false}>
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                                    <ActionButton icon={RefreshCw} label={t.admin.actions.resetSeason} description={t.admin.actions.resetSeasonDesc}
                                        color="#f59e0b" loading={actionLoading === 'reset-season'} onClick={() => {
                                            const nextNum = (seasonStatus?.seasonNumber ?? 0) + 1;
                                            setStartSeasonNumber(String(nextNum));
                                            setStartSeasonModal(true);
                                        }} />
                                    <ActionButton icon={Flag} label={t.admin.actions.endSeason} description={t.admin.actions.endSeasonDesc}
                                        color="#ef4444" danger loading={actionLoading === 'end-season'} onClick={() => setShowConfirm('end-season')} />
                                </div>
                            </CollapsibleSection>

                            <CollapsibleSection title={t.admin.seasonDebug} color="#22d3ee" defaultOpen={false}>
                                {seasonStatus && (
                                    <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-3">
                                        <div className="card p-3 text-center">
                                            <p className="text-xs mb-1" style={{ color: '#64748b' }}>{t.admin.seasonDay}</p>
                                            <p className="text-xl font-black" style={{ color: '#22d3ee' }}>{seasonStatus.day ?? '—'}</p>
                                        </div>
                                        <div className="card p-3 text-center">
                                            <p className="text-xs mb-1" style={{ color: '#64748b' }}>{t.admin.seasonWeek}</p>
                                            <p className="text-xl font-black" style={{ color: '#22d3ee' }}>{seasonStatus.week ?? '—'}</p>
                                        </div>
                                        <div className="card p-3 text-center">
                                            <p className="text-xs mb-1" style={{ color: '#64748b' }}>{t.admin.dayInWeek}</p>
                                            <p className="text-xl font-black" style={{ color: '#22d3ee' }}>{seasonStatus.dayInWeek ?? '—'}</p>
                                        </div>
                                        <div className="card p-3 text-center">
                                            <p className="text-xs mb-1" style={{ color: '#64748b' }}>{t.admin.leagueStandings}</p>
                                            <p className="text-xl font-black" style={{ color: '#22d3ee' }}>{seasonStatus.leagueTeams ?? '—'}</p>
                                        </div>
                                    </div>
                                )}
                                {seasonStatus?.matchCounts && (
                                    <div className="text-xs font-mono p-3 rounded-lg mb-3" style={{ background: '#0f172a', color: '#94a3b8' }}>
                                        {Object.entries(seasonStatus.matchCounts).map(([k, v]) => (
                                            <span key={k} className="mr-4">{k}: <span style={{ color: '#e2e8f0' }}>{v}</span></span>
                                        ))}
                                    </div>
                                )}
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                                    <ActionButton icon={CalendarCheck} label={t.admin.actions.generateLeagueRound} description={t.admin.actions.generateLeagueRoundDesc}
                                        color="#22d3ee" loading={actionLoading === 'generate-league-round'} onClick={() => runAction('generate-league-round', '/admin/generate-league-round')} />
                                    <ActionButton icon={RefreshCw} label={t.admin.actions.repairWeekendCup} description={t.admin.actions.repairWeekendCupDesc}
                                        color="#a78bfa" loading={actionLoading === 'repair-weekend-cup'} onClick={() => runAction('repair-weekend-cup', '/admin/repair-weekend-cup')} />
                                    <ActionButton icon={RefreshCw} label={t.admin.actions.repairCupBots} description={t.admin.actions.repairCupBotsDesc}
                                        color="#a78bfa" loading={actionLoading === 'repair-cup-bots'} onClick={() => runAction('repair-cup-bots', '/admin/repair-cup-bots')} />
                                    <ActionButton icon={BarChart2} label={t.admin.actions.postMatchProc} description={t.admin.actions.postMatchProcDesc}
                                        color="#22d3ee" loading={actionLoading === 'post-match-processing'} onClick={() => runAction('post-match-processing', '/admin/post-match-processing')} />
                                    <ActionButton icon={RotateCcw} label={t.admin.actions.recalcStandings} description={t.admin.actions.recalcStandingsDesc}
                                        color="#f59e0b" loading={actionLoading === 'recalculate-standings'} onClick={() => runAction('recalculate-standings', '/admin/recalculate-standings')} />
                                    <ActionButton icon={XCircle} label={t.admin.actions.deleteScheduled} description={t.admin.actions.deleteScheduledDesc}
                                        color="#ef4444" danger loading={actionLoading === 'delete-scheduled'} onClick={() => setShowConfirm('delete-scheduled')} />
                                    <ActionButton icon={Trash2} label={t.admin.actions.deleteLegacyScheduled} description={t.admin.actions.deleteLegacyScheduledDesc}
                                        color="#f97316" danger loading={actionLoading === 'delete-legacy-scheduled'} onClick={() => setShowConfirm('delete-legacy-scheduled')} />
                                </div>
                            </CollapsibleSection>

                            {/* ── DANGER ZONE ── */}
                            <CollapsibleSection title={t.admin.dangerZone} color="#ef4444" defaultOpen={false}>
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                                    <ActionButton icon={Trash2} label={t.admin.actions.resetMatches} description={t.admin.actions.resetMatchesDesc}
                                        color="#ef4444" danger loading={actionLoading === 'reset-matches'} onClick={() => setShowConfirm('reset-matches')} />
                                    <ActionButton icon={Trash2} label={t.admin.actions.deleteBots} description={t.admin.actions.deleteBotsDesc}
                                        color="#ef4444" danger loading={actionLoading === 'reset-bots'} onClick={() => setShowConfirm('reset-bots')} />
                                </div>
                            </CollapsibleSection>
                        </>
                    )}
                </div>
            </div>

            {/* Start Season Modal */}
            {startSeasonModal && (
                <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}
                    className="fixed inset-0 z-50 flex items-center justify-center p-4"
                    style={{ background: 'rgba(0,0,0,0.7)', backdropFilter: 'blur(4px)' }}
                    onClick={() => setStartSeasonModal(false)}>
                    <motion.div initial={{ scale: 0.9 }} animate={{ scale: 1 }}
                        className="card p-6 w-full max-w-sm" onClick={e => e.stopPropagation()}>
                        <div className="flex items-center gap-3 mb-4">
                            <RefreshCw size={22} style={{ color: '#f59e0b' }} />
                            <h3 className="text-base font-bold" style={{ color: '#f1f5f9' }}>Start New Season</h3>
                        </div>
                        <p className="text-sm mb-4" style={{ color: '#94a3b8' }}>Choose the season number to start.</p>
                        <input
                            type="number" min="1"
                            value={startSeasonNumber}
                            onChange={e => setStartSeasonNumber(e.target.value)}
                            className="w-full px-3 py-2 rounded-lg text-sm mb-5 text-center font-black"
                            style={{ background: '#0f172a', color: '#f59e0b', border: '1px solid #f59e0b44', fontSize: '1.25rem' }}
                        />
                        <div className="flex gap-3">
                            <button onClick={() => setStartSeasonModal(false)} className="flex-1 py-2 rounded-lg text-sm font-medium" style={{ background: '#1e293b', color: '#94a3b8' }}>{t.admin.cancel}</button>
                            <button
                                disabled={!startSeasonNumber || actionLoading === 'reset-season'}
                                onClick={async () => {
                                    setStartSeasonModal(false);
                                    setActionLoading('reset-season');
                                    setMessage(''); setError('');
                                    try {
                                        const res = await api.post('/admin/start-season', { seasonNumber: parseInt(startSeasonNumber, 10) });
                                        setMessage(res.data.message);
                                        await fetchData();
                                        await fetchSeasonStatus();
                                    } catch (err) {
                                        setError(err.response?.data?.error || t.admin.actionFailed);
                                    } finally {
                                        setActionLoading('');
                                    }
                                }}
                                className="flex-1 py-2 rounded-lg text-sm font-bold"
                                style={{ background: '#f59e0b22', color: '#f59e0b', border: '1px solid #f59e0b55' }}>
                                {actionLoading === 'reset-season' ? t.admin.processing : 'Start Season'}
                            </button>
                        </div>
                    </motion.div>
                </motion.div>
            )}

            {/* Confirm Modal */}
            {(showConfirm || userToDelete) && (
                <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}
                    className="fixed inset-0 z-50 flex items-center justify-center p-4"
                    style={{ background: 'rgba(0,0,0,0.7)', backdropFilter: 'blur(4px)' }}
                    onClick={() => { setShowConfirm(null); setUserToDelete(null); }}>
                    <motion.div initial={{ scale: 0.9 }} animate={{ scale: 1 }}
                        className="card p-6 w-full max-w-sm" onClick={e => e.stopPropagation()}>
                        <div className="flex items-center gap-3 mb-4">
                            <AlertTriangle size={24} style={{ color: '#ef4444' }} />
                            <h3 className="text-base font-bold" style={{ color: '#f1f5f9' }}>{t.admin.confirmTitle}</h3>
                        </div>
                        <p className="text-sm mb-6" style={{ color: '#94a3b8' }}>
                            {userToDelete
                                ? t.admin.confirmDeleteUser.replace('{email}', userToDelete.email)
                                : showConfirm === 'reset-matches'
                                    ? t.admin.confirmResetMatches
                                    : showConfirm === 'end-season'
                                        ? t.admin.confirmEndSeason
                                        : showConfirm === 'delete-scheduled'
                                            ? t.admin.confirmDeleteScheduled
                                            : showConfirm === 'delete-legacy-scheduled'
                                                ? t.admin.confirmDeleteLegacyScheduled
                                                : t.admin.confirmDeleteBots}
                        </p>
                        <div className="flex gap-3">
                            <button onClick={() => { setShowConfirm(null); setUserToDelete(null); }} className="flex-1 py-2 rounded-lg text-sm font-medium" style={{ background: '#1e293b', color: '#94a3b8' }}>{t.admin.cancel}</button>
                            <button
                                onClick={() => userToDelete ? handleDeleteUser() : runAction(showConfirm, `/admin/${showConfirm.replace('delete-legacy-scheduled', 'scheduled-matches-legacy').replace('delete-scheduled', 'scheduled-matches')}`, showConfirm === 'end-season' ? 'post' : 'delete')}
                                className="flex-1 py-2 rounded-lg text-sm font-bold" style={{ background: '#7f1d1d', color: '#fca5a5' }}>
                                {(userToDelete ? actionLoading === 'delete-user' : actionLoading === showConfirm) ? t.admin.processing : t.admin.confirm}
                            </button>
                        </div>
                    </motion.div>
                </motion.div>
            )}
        </div>
    );
};

export default Admin;
