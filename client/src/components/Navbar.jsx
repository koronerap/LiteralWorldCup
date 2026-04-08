import { useState, useEffect, useRef } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { LayoutDashboard, Users, Dumbbell, ClipboardList, ArrowRightLeft, Swords, Trophy, Search, LogOut, Menu, X, Shield, User, ShieldAlert, ChevronDown, Wallet, Newspaper, BarChart2, Mail, Briefcase, Ticket, FlaskConical, Globe, Crown, BookOpen } from 'lucide-react';
import api from '../api';
import { useLocale } from '../context/LocaleContext';

const buildNavStructure = (t) => [
    { path: '/dashboard', label: t.nav.dashboard, Icon: LayoutDashboard },
    {
        label: t.nav.team, Icon: Users, children: [
            { path: '/squad', label: t.nav.squad, Icon: Users },
            { path: '/training', label: t.nav.training, Icon: Dumbbell },
            { path: '/tactics', label: t.nav.tactics, Icon: ClipboardList },
            { path: '/scout', label: t.nav.scout, Icon: Search },
            { path: '/staff', label: t.nav.staff, Icon: Briefcase },
        ]
    },
    {
        label: t.nav.competition, Icon: Trophy, children: [
            { path: '/matches', label: t.nav.matches, Icon: Swords },
            { path: '/scoreboard', label: t.nav.league, Icon: Trophy },
            { path: '/tournaments', label: t.nav.tournaments, Icon: Crown },
            { path: '/leaderboard', label: t.nav.leaderboard, Icon: BarChart2 },
            { path: '/transfers', label: t.nav.transfers, Icon: ArrowRightLeft },
            { path: '/betting', label: t.nav.betting, Icon: Ticket },
            { path: '/analysis', label: t.nav.analysis, Icon: FlaskConical },
        ]
    },
    { path: '/news', label: t.nav.news, Icon: Newspaper, hasIndicator: true },
    { path: '/about', label: t.nav.about, Icon: BookOpen },
    { path: '/profile', label: t.nav.profile, Icon: User },
    { path: '/admin', label: t.nav.admin, Icon: ShieldAlert, adminOnly: true },
];

const DropdownMenu = ({ item, location, closeAll }) => {
    const [open, setOpen] = useState(false);
    const ref = useRef(null);
    const isChildActive = item.children.some(c => location.pathname === c.path);

    useEffect(() => {
        const handleClick = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
        document.addEventListener('mousedown', handleClick);
        return () => document.removeEventListener('mousedown', handleClick);
    }, []);

    return (
        <div ref={ref} className="relative">
            <button onClick={() => setOpen(!open)}
                className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium transition-all duration-200"
                style={{
                    background: isChildActive ? 'rgba(34, 197, 94, 0.15)' : 'transparent',
                    color: isChildActive ? '#4ade80' : '#94a3b8',
                    borderBottom: isChildActive ? '2px solid #22c55e' : '2px solid transparent',
                }}
                onMouseEnter={e => { if (!isChildActive) { e.currentTarget.style.background = 'rgba(30, 41, 59, 0.8)'; e.currentTarget.style.color = '#e2e8f0'; } }}
                onMouseLeave={e => { if (!isChildActive) { e.currentTarget.style.background = isChildActive ? 'rgba(34, 197, 94, 0.15)' : 'transparent'; e.currentTarget.style.color = isChildActive ? '#4ade80' : '#94a3b8'; } }}
            >
                <item.Icon size={15} />
                <span>{item.label}</span>
                <ChevronDown size={12} style={{ transform: open ? 'rotate(180deg)' : 'none', transition: 'transform 0.2s' }} />
            </button>
            {open && (
                <div className="absolute top-full left-0 mt-1 py-1 rounded-lg min-w-[160px] z-50"
                    style={{ background: '#1e293b', border: '1px solid #334155', boxShadow: '0 10px 25px rgba(0,0,0,0.4)' }}>
                    {item.children.map(({ path, label, Icon }) => {
                        const active = location.pathname === path;
                        return (
                            <Link key={path} to={path} onClick={() => { setOpen(false); closeAll?.(); }}
                                className="flex items-center gap-2.5 px-4 py-2.5 text-xs font-medium transition-all"
                                style={{
                                    background: active ? 'rgba(34, 197, 94, 0.15)' : 'transparent',
                                    color: active ? '#4ade80' : '#cbd5e1',
                                }}
                                onMouseEnter={e => { if (!active) { e.currentTarget.style.background = 'rgba(51, 65, 85, 0.6)'; } }}
                                onMouseLeave={e => { if (!active) { e.currentTarget.style.background = 'transparent'; } }}
                            >
                                <Icon size={14} />
                                {label}
                            </Link>
                        );
                    })}
                </div>
            )}
        </div>
    );
};

const Navbar = () => {
    const navigate = useNavigate();
    const location = useLocation();
    const user = JSON.parse(localStorage.getItem('user') || '{}');
    const { locale, setLocale, t } = useLocale();
    const navStructure = buildNavStructure(t);
    const [mobileOpen, setMobileOpen] = useState(false);
    const [balance, setBalance] = useState(null);
    const [mobileExpanded, setMobileExpanded] = useState(null);
    const [unreadNews, setUnreadNews] = useState(0);
    const [emailVerified, setEmailVerified] = useState(true);
    const [resendSent, setResendSent] = useState(false);

    useEffect(() => {
        const fetchBalance = () => api.get('/club').then(res => setBalance(res.data.balance)).catch(() => { });
        fetchBalance();
        api.get('/news/unread-count').then(res => setUnreadNews(res.data.unread)).catch(() => { });
        api.get('/auth/me').then(res => setEmailVerified(res.data.emailVerified ?? true)).catch(() => { });
        window.addEventListener('balance-update', fetchBalance);
        return () => window.removeEventListener('balance-update', fetchBalance);
    }, [location.pathname]);

    const handleResendVerification = async () => {
        try {
            await api.post('/auth/resend-verification');
            setResendSent(true);
        } catch { }
    };

    const handleLogout = () => {
        localStorage.clear();
        navigate('/login');
    };

    const formatBalance = (val) => {
        if (val == null) return '...';
        if (val >= 1_000_000) return `$${(val / 1_000_000).toFixed(1)}M`;
        if (val >= 1_000) return `$${(val / 1_000).toFixed(0)}K`;
        return `$${val}`;
    };

    return (
        <>
            <nav style={{ background: '#0f172a', borderBottom: '1px solid #1e293b' }}>
                <div className="max-w-7xl mx-auto px-4">
                    <div className="flex items-center justify-between h-14">
                        {/* Logo */}
                        <Link to="/dashboard" className="flex items-center gap-2 mr-6 group">
                            <div className="w-8 h-8 rounded-lg flex items-center justify-center" style={{ background: 'linear-gradient(135deg, #15803d, #166534)' }}>
                                <Shield size={18} className="text-white" />
                            </div>
                            <span className="text-sm font-bold tracking-wide hidden sm:block" style={{ color: 'var(--text-primary)' }}>
                                LWC
                            </span>
                        </Link>

                        {/* Desktop Nav */}
                        <div className="hidden md:flex items-center gap-1 flex-1">
                            {navStructure.filter(item => !item.adminOnly || user.isAdmin).map((item) => {
                                if (item.children) {
                                    return <DropdownMenu key={item.label} item={item} location={location} />;
                                }
                                const active = location.pathname === item.path;
                                return (
                                    <Link key={item.path} to={item.path}
                                        className="relative flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium transition-all duration-200"
                                        style={{
                                            background: active ? 'rgba(34, 197, 94, 0.15)' : 'transparent',
                                            color: active ? '#4ade80' : '#94a3b8',
                                            borderBottom: active ? '2px solid #22c55e' : '2px solid transparent',
                                        }}
                                        onMouseEnter={e => { if (!active) { e.currentTarget.style.background = 'rgba(30, 41, 59, 0.8)'; e.currentTarget.style.color = '#e2e8f0'; } }}
                                        onMouseLeave={e => { if (!active) { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.color = '#94a3b8'; } }}
                                    >
                                        <item.Icon size={15} />
                                        <span>{item.label}</span>
                                        {item.hasIndicator && unreadNews > 0 && (
                                            <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full text-[10px] font-bold flex items-center justify-center"
                                                style={{ background: '#f59e0b', color: '#000' }}>
                                                {unreadNews > 9 ? '9+' : unreadNews}
                                            </span>
                                        )}
                                    </Link>
                                );
                            })}
                        </div>

                        {/* Right side */}
                        <div className="hidden md:flex items-center gap-2">
                            <div className="flex items-center gap-1.5 px-3 py-1 rounded-full" style={{ background: '#15803d22', border: '1px solid #15803d44' }}>
                                <Wallet size={13} style={{ color: '#4ade80' }} />
                                <span className="text-xs font-bold" style={{ color: '#4ade80' }}>{formatBalance(balance)}</span>
                            </div>
                            <span className="text-xs font-medium px-3 py-1 rounded-full" style={{ background: '#1e293b', color: '#94a3b8' }}>
                                {user.clubName}
                            </span>
                            {/* Language toggle */}
                            <button onClick={() => setLocale(locale === 'en' ? 'tr' : 'en')}
                                className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-all"
                                style={{ background: '#1e293b', color: '#94a3b8', border: '1px solid #334155' }}
                                title={locale === 'en' ? t.navbar.switchLang : t.navbar.switchLang}>
                                <Globe size={13} />
                                {locale === 'en' ? 'TR' : 'EN'}
                            </button>
                            <button onClick={handleLogout}
                                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all duration-200"
                                style={{ background: '#1e293b', color: '#94a3b8' }}
                                onMouseEnter={e => { e.currentTarget.style.background = '#7f1d1d'; e.currentTarget.style.color = '#fca5a5'; }}
                                onMouseLeave={e => { e.currentTarget.style.background = '#1e293b'; e.currentTarget.style.color = '#94a3b8'; }}
                            >
                                <LogOut size={14} />
                            </button>
                        </div>

                        {/* Mobile: balance + toggle */}
                        <div className="md:hidden flex items-center gap-2">
                            <div className="flex items-center gap-1 px-2 py-0.5 rounded-full" style={{ background: '#15803d22', border: '1px solid #15803d44' }}>
                                <Wallet size={12} style={{ color: '#4ade80' }} />
                                <span className="text-[11px] font-bold" style={{ color: '#4ade80' }}>{formatBalance(balance)}</span>
                            </div>
                            <button onClick={() => setMobileOpen(!mobileOpen)} className="p-2 rounded-lg" style={{ color: '#94a3b8' }}>
                                {mobileOpen ? <X size={22} /> : <Menu size={22} />}
                            </button>
                        </div>
                    </div>
                </div>

                {/* Mobile Menu */}
                {mobileOpen && (
                    <div className="md:hidden animate-fadeIn" style={{ borderTop: '1px solid #1e293b', background: '#0f172a' }}>
                        <div className="px-3 py-3 space-y-1">
                            {navStructure.filter(item => !item.adminOnly || user.isAdmin).map((item) => {
                                if (item.children) {
                                    const isExpanded = mobileExpanded === item.label;
                                    const isChildActive = item.children.some(c => location.pathname === c.path);
                                    return (
                                        <div key={item.label}>
                                            <button onClick={() => setMobileExpanded(isExpanded ? null : item.label)}
                                                className="w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-sm font-medium transition-all"
                                                style={{
                                                    background: isChildActive ? 'rgba(34, 197, 94, 0.15)' : 'transparent',
                                                    color: isChildActive ? '#4ade80' : '#94a3b8',
                                                }}>
                                                <div className="flex items-center gap-3">
                                                    <item.Icon size={18} />
                                                    {item.label}
                                                </div>
                                                <ChevronDown size={14} style={{ transform: isExpanded ? 'rotate(180deg)' : 'none', transition: 'transform 0.2s' }} />
                                            </button>
                                            {isExpanded && (
                                                <div className="ml-6 mt-1 space-y-0.5">
                                                    {item.children.map(({ path, label, Icon }) => {
                                                        const active = location.pathname === path;
                                                        return (
                                                            <Link key={path} to={path} onClick={() => setMobileOpen(false)}
                                                                className="flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-all"
                                                                style={{
                                                                    background: active ? 'rgba(34, 197, 94, 0.15)' : 'transparent',
                                                                    color: active ? '#4ade80' : '#94a3b8',
                                                                }}>
                                                                <Icon size={16} />
                                                                {label}
                                                            </Link>
                                                        );
                                                    })}
                                                </div>
                                            )}
                                        </div>
                                    );
                                }
                                const active = location.pathname === item.path;
                                return (
                                    <Link key={item.path} to={item.path} onClick={() => setMobileOpen(false)}
                                        className="relative flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-all"
                                        style={{
                                            background: active ? 'rgba(34, 197, 94, 0.15)' : 'transparent',
                                            color: active ? '#4ade80' : '#94a3b8',
                                        }}>
                                        <item.Icon size={18} />
                                        {item.label}
                                        {item.hasIndicator && unreadNews > 0 && (
                                            <span className="min-w-[18px] h-[18px] px-1 rounded-full text-[10px] font-bold flex items-center justify-center"
                                                style={{ background: '#f59e0b', color: '#000' }}>
                                                {unreadNews > 9 ? '9+' : unreadNews}
                                            </span>
                                        )}
                                    </Link>
                                );
                            })}
                        </div>
                        <div className="px-3 py-3 flex items-center justify-between" style={{ borderTop: '1px solid #1e293b' }}>
                            <div className="flex items-center gap-2">
                                <span className="text-xs" style={{ color: '#64748b' }}>{user.clubName}</span>
                                <button onClick={() => setLocale(locale === 'en' ? 'tr' : 'en')}
                                    className="flex items-center gap-1 px-2 py-1 rounded text-[11px] font-semibold"
                                    style={{ background: '#1e293b', color: '#94a3b8', border: '1px solid #334155' }}>
                                    <Globe size={11} /> {locale === 'en' ? 'TR' : 'EN'}
                                </button>
                            </div>
                            <button onClick={handleLogout} className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium" style={{ background: '#7f1d1d', color: '#fca5a5' }}>
                                <LogOut size={14} /> {t.nav.logout}
                            </button>
                        </div>
                    </div>
                )}
            </nav>
            {!emailVerified && (
                <div className="flex items-center justify-center gap-3 px-4 py-2 text-xs"
                    style={{ background: '#78350f', color: '#fde68a', borderBottom: '1px solid #92400e' }}>
                    <Mail size={13} />
                    <span>{t.navbar.verifyBanner}</span>
                    {resendSent ? (
                        <span style={{ color: '#bbf7d0' }}>{t.navbar.verificationSent}</span>
                    ) : (
                        <button onClick={handleResendVerification}
                            className="underline font-semibold"
                            style={{ color: '#fcd34d' }}>
                            {t.navbar.resendEmail}
                        </button>
                    )}
                </div>
            )}
        </>
    );
};

export default Navbar;
