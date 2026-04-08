import { useEffect, useState } from 'react';
import api from '../api';
import { motion } from 'framer-motion';
import { Newspaper, CalendarDays, Trophy, Megaphone, CheckCheck, Circle, ScrollText } from 'lucide-react';
import { useLocale } from '../context/LocaleContext';

const typeConfig = {
    FIXTURE: { icon: CalendarDays, color: '#22d3ee' },
    RESULT: { icon: Trophy, color: '#4ade80' },
    ADMIN: { icon: Megaphone, color: '#f59e0b' },
    SYSTEM: { icon: Newspaper, color: '#8b5cf6' },
};

const CHANGELOG = [
    {
        version: 'v0.22.0', date: '2026-03-16', title: 'Club Profiles, Fixes & Admin Improvements',
        changes: [
            'Click any club name in the Scoreboard or match detail to view their club profile — shows rank, points, W/D/L record, goals for/against, goal difference, and last active time',
            'Bot clubs are clearly labelled in the profile modal',
            'Admin panel: "Last Login" updated to "Last Active" — now reflects the last time a user made any request, not just when they logged in',
            'Admin panel: section foldouts redesigned with a card-style layout, coloured left-border accents, and smoother animations',
            'Scout report in match detail now shows formatted tactic names (e.g. "Gegen Press" instead of "gegen", "Park The Bus" instead of "parkbus")',
            'Same tactic label formatting applied to the Match Analysis page',
            'Fixed stray "}" character visible in the Matches tab',
            'Fixed Turkish translation typos ("bahis oynanmadı", "maçına")',
        ]
    },
    {
        version: 'v0.21.0', date: '2026-03-16', title: 'Player Conditions, Narration & Quality of Life',
        changes: [
            'Player condition system — injuries sideline players 1–2 matches, red cards ban 1–3 matches, every 4th yellow card = 1 match ban',
            'Condition badges shown on Squad cards and Tactics tooltip (🩹 injured, 🚫 suspended, ⚠️ approaching ban)',
            'Turkish narration for all match events (goals, fouls, corners, offsides, substitutions, etc.)',
            'Goal events flash green in the live event feed',
            'Live score now visible directly on MatchCards — no need to open the match detail',
            'CS:GO-style scout: legendary outcome pre-determined before rolling; decoys are never legendary',
            'Legendary scout chance reduced to 2%',
            'Login & Register redirect to Dashboard when already signed in',
            'Self-bet blocked — cannot place bets on your own club\'s matches',
            'Localization system added — English and Turkish available (toggle in Navbar)',
        ]
    },
    {
        changes: [
            'Match results are now pre-calculated the moment a match goes LIVE',
            'Events (goals, cards, corners, fouls, saves…) are revealed minute-by-minute during the 10-minute live window',
            'Live match detail shows a 0\'→90\' progress bar and a running score that updates in real time',
            'Event feed lists the latest events first — new items animate in as they happen',
            'Match duration reduced from 30 minutes to 10 minutes',
        ]
    },
    {
        version: 'v0.19.0', date: '2026-03-14', title: 'Admin Panel Improvements',
        changes: [
            'Admin can now delete user accounts — permanently removes their club, players and match history',
            'Admin users table now shows which referral link each user signed up with',
            'Referral bonus ($500,000 for both clubs) is now only paid after the new user verifies their email',
        ]
    },
    {
        version: 'v0.18.0', date: '2026-03-14', title: 'Email Verification Required',
        changes: [
            'Login is now blocked until the account email is verified',
            'Attempting to log in with an unverified account shows a "Email not verified" screen',
            'A "Resend Verification Email" button is available directly from the login page — no token required',
        ]
    },
    {
        version: 'v0.17.0', date: '2026-03-14', title: 'Referral Bonus Fix',
        changes: [
            'Fixed referral bonus being paid out at registration regardless of email status',
            'Both clubs now receive their $500,000 referral bonus only after the invited user verifies their email',
        ]
    },
    {
        version: 'v0.16.0', date: '2026-03-14', title: 'Staff Contracts System',
        changes: [
            'Staff are now hired on fixed-term contracts (1, 3, 7, 14 or 30 days)',
            'Each staff member has multiple tiers — select tier and duration before hiring',
            'Contract extends automatically from expiry date when renewing same tier',
            'Countdown badge on each card shows days remaining — turns red when under 2 days',
            'No more per-match salary deduction — cost is paid upfront at hire time',
            'Staff benefits (form bonuses, XP boosts, tactical reports) only active during contract',
        ]
    },
    {
        version: 'v0.15.0', date: '2026-03-14', title: 'Match Analysis & Tactical Support',
        changes: [
            'New Match Analysis page — referee preview, scout report, tactical support',
            'Tactical support purchase ($15,000) generates AI tips per match',
            'Tips categorised by priority: Formation, Defense, Attack, Tactics, Matchup, Referee',
            'Referee mood shown pre-match with card risk warning',
            'Scout report reveals opponent formation, play style, and squad rating (by agent tier)',
        ]
    },
    {
        version: 'v0.14.0', date: '2026-03-14', title: 'Staff & Bug Fixes',
        changes: [
            'Fixed 503 server crash caused by duplicate route definitions in staff module',
            'Fixed "Failed to release player" error caused by leftover transfer listing records',
            'Staff page redesigned with tier selector and contract duration picker',
        ]
    },
    {
        version: 'v0.13.0', date: '2026-03-13', title: 'Bug Fixes & Improvements',
        changes: [
            'Fixed app not loading for some users after the last update',
            'Fixed invite link not appearing for certain accounts',
            'Fixed login issues caused by a server error on deployment',
            'Tactics page redesigned — settings panel on the left, pitch view on the right',
            'Squad sort options now grouped by category: Rating, Stats, Condition and Info',
            'Faster load times — app assets split into smaller chunks',
        ]
    },
    {
        version: 'v0.12.0', date: '2026-03-13', title: 'Email Verify, Referrals & Tactical Depth',
        changes: [
            'Email verification on registration — accounts confirmed via email link',
            'Referral link system — invite friends and track signups',
            'Stats leaderboard — top players ranked by individual stats',
            'Shoot-on-sight option — attackers take long shots when available',
            'Attack style selection — Short Passing, Direct Play, Long Ball, Wing Play, High Press',
            'Zone tactics — customize pressing and defensive lines per zone',
            'Lineup auto-save — formation & starting XI preserved between sessions',
        ]
    },
    {
        version: 'v0.11.0', date: '2026-03-13', title: 'Release Players & Scout Upgrades',
        changes: [
            'Release players from squad — receive 25% of market value back',
            'Two-step confirmation before releasing (prevents accidents)',
            'Minimum 11 players enforced — cannot release below squad limit',
            'Header balance now updates instantly after scout/sign/release actions',
            'Legendary scout cards are hidden during rolling (revealed on stop)',
            'Golden celebration particles when a Legendary player is found',
            'Scout position picker redesigned — multi-select with icons, no more "Any" button',
        ]
    },
    {
        version: 'v0.8.0', date: '2026-03-16', title: 'UI Polish & Quality of Life',
        changes: [
            'Redesigned Squad cards with cleaner layout and better spacing',
            'Portal-based stat tooltips in Tactics (no longer clipped by containers)',
            'Player values now visible in Training page',
        ]
    },
    {
        version: 'v0.7.0', date: '2026-03-15', title: 'Referee Mood System',
        changes: [
            'Referees now have mood personalities (Lenient → Furious) affecting card frequency',
            '20 unique referee names randomly assigned each match',
            'Referee badge shown in match detail view',
            'Scout lootbox alignment fix',
        ]
    },
    {
        version: 'v0.6.0', date: '2026-03-14', title: 'Tooltips & Fixes',
        changes: [
            'Player stat tooltips on hover in Tactics page (pitch, starting XI, bench)',
            'Prediction input size increased for better usability',
        ]
    },
    {
        version: 'v0.5.0', date: '2026-03-13', title: 'Player Economy & Scout Revamp',
        changes: [
            'Player market values based on overall, age, and position',
            'Squad total value displayed in Squad page header',
            'Half-time event in match timeline',
            'Fixed double match scheduling bug',
            'Fixed transfer sell price calculation',
            'Scout lootbox redesign with position picker and rolling animation',
        ]
    },
    {
        version: 'v0.4.0', date: '2026-03-12', title: 'Tactical Depth',
        changes: [
            'Play style: Possession, Counter, Balanced, All-Out Attack, Park The Bus',
            'Pressing intensity: Gegen Press, Medium, Low',
            'Tackling style: Hard, Normal, Soft',
            'Offside trap toggle',
            'Captain, penalty taker & free kick taker selection',
            'Player morale & form system',
            'Age-based XP multiplier',
            'Match prediction system (predict other matches, earn cash)',
            'Head-to-head match history',
            'Detailed match stats (possession, shots, pass accuracy, etc.)',
            'Bot clubs are now labeled as BOT',
        ]
    },
    {
        version: 'v0.3.0', date: '2026-03-11', title: 'Detailed Match Events & Scoreboard',
        changes: [
            'New match events: Save, Corner, Foul, Offside, Missed Penalty, Injury, Substitution, Tackle',
            'Event-based XP system',
            'GF, GA, GD columns added to scoreboard',
            'Dashboard last match fix',
        ]
    },
    {
        version: 'v0.2.0', date: '2026-03-10', title: 'News System & Match Engine',
        changes: [
            'Automatic news system (fixture & result notifications)',
            'Admin news broadcasting',
            'Unread news counter',
            'Match system: separate start & finish actions',
            'Daily automatic fixture generation',
        ]
    },
    {
        version: 'v0.1.0', date: '2026-03-09', title: 'Initial Release',
        changes: [
            'Club creation & squad management',
            'Training system',
            'Transfer market',
            'Formation & tactic selection',
            'Scout system',
            'Favorite teams',
            'Profile & password reset',
            'Admin panel',
        ]
    },
];

const News = () => {
    const { t } = useLocale();
    const [news, setNews] = useState([]);
    const [loading, setLoading] = useState(true);
    const [tab, setTab] = useState('news');

    useEffect(() => {
        const fetchNews = async () => {
            try {
                const res = await api.get('/news');
                setNews(res.data);

                // Mark all unread as read
                const unreadIds = res.data.filter(n => !n.read).map(n => n.id);
                if (unreadIds.length > 0) {
                    await api.post('/news/mark-read', { newsIds: unreadIds });
                }
            } catch (err) {
                console.error(err);
            } finally {
                setLoading(false);
            }
        };
        fetchNews();
    }, []);

    if (loading) return (
        <div className="flex items-center justify-center" style={{ minHeight: '60vh' }}>
            <div className="w-8 h-8 border-2 rounded-full animate-spin" style={{ borderColor: '#1e293b', borderTopColor: '#4ade80' }} />
        </div>
    );

    return (
        <div className="max-w-3xl mx-auto p-3 sm:p-6 space-y-4 sm:space-y-6">
            <motion.div initial={{ opacity: 0, y: -20 }} animate={{ opacity: 1, y: 0 }} className="flex items-center gap-3">
                <Newspaper size={22} style={{ color: '#4ade80' }} />
                <h1 className="text-xl font-bold" style={{ color: '#f1f5f9' }}>{t.news.title}</h1>
            </motion.div>

            {/* Tabs */}
            <div className="flex gap-2">
                <button onClick={() => setTab('news')}
                    className="px-4 py-2 rounded-lg text-sm font-medium transition-colors"
                    style={tab === 'news'
                        ? { background: '#4ade8022', color: '#4ade80', border: '1px solid #4ade8044' }
                        : { background: '#0f172a', color: '#64748b', border: '1px solid #1e293b' }}>
                    <Newspaper size={14} className="inline mr-1.5 -mt-0.5" /> {t.news.newsTab}
                </button>
                <button onClick={() => setTab('changelog')}
                    className="px-4 py-2 rounded-lg text-sm font-medium transition-colors"
                    style={tab === 'changelog'
                        ? { background: '#8b5cf622', color: '#a78bfa', border: '1px solid #8b5cf644' }
                        : { background: '#0f172a', color: '#64748b', border: '1px solid #1e293b' }}>
                    <ScrollText size={14} className="inline mr-1.5 -mt-0.5" /> {t.news.changelog}
                </button>
            </div>

            {tab === 'news' ? (
                <div className="space-y-3">
                    {news.length > 0 ? news.map((item, i) => {
                        const cfg = typeConfig[item.type] || typeConfig.SYSTEM;
                        const Icon = cfg.icon;
                        return (
                            <motion.div key={item.id} initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }}
                                transition={{ delay: i * 0.03 }}
                                className="card p-4 flex items-start gap-4"
                                style={!item.read ? { border: '1px solid #f59e0b44', boxShadow: '0 0 12px rgba(245,158,11,0.08)' } : {}}>
                                <div className="w-10 h-10 rounded-lg flex items-center justify-center flex-shrink-0" style={{ background: `${cfg.color}22` }}>
                                    <Icon size={18} style={{ color: cfg.color }} />
                                </div>
                                <div className="flex-1 min-w-0">
                                    <div className="flex items-center gap-2 mb-1">
                                        <span className="text-sm font-semibold" style={{ color: '#f1f5f9' }}>{item.title}</span>
                                        {!item.read && <Circle size={8} fill="#f59e0b" style={{ color: '#f59e0b' }} />}
                                    </div>
                                    <p className="text-sm" style={{ color: '#94a3b8' }}>{item.body}</p>
                                    <div className="flex items-center gap-3 mt-2">
                                        <span className="text-[10px] px-2 py-0.5 rounded-full font-medium" style={{ background: `${cfg.color}22`, color: cfg.color }}>
                                            {t.news.typeLabels[item.type] || t.news.typeLabels.SYSTEM}
                                        </span>
                                        <span className="text-[10px]" style={{ color: '#475569' }}>
                                            {new Date(item.createdAt).toLocaleString()}
                                        </span>
                                        {item.targetUserId && (
                                            <span className="text-[10px] px-2 py-0.5 rounded-full" style={{ background: '#7c3aed22', color: '#a78bfa' }}>{t.news.private}</span>
                                        )}
                                    </div>
                                </div>
                                {item.read && <CheckCheck size={14} style={{ color: '#475569' }} />}
                            </motion.div>
                        );
                    }) : (
                        <div className="card p-8 text-center">
                            <Newspaper size={32} className="mx-auto mb-3" style={{ color: '#1e293b' }} />
                            <p className="text-sm" style={{ color: '#475569' }}>{t.news.noNews}</p>
                        </div>
                    )}
                </div>
            ) : (
                <div className="space-y-4">
                    {CHANGELOG.map((release, i) => (
                        <motion.div key={release.version} initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }}
                            transition={{ delay: i * 0.05 }}
                            className="card p-5">
                            <div className="flex items-center gap-3 mb-3">
                                <span className="text-xs px-2.5 py-1 rounded-full font-bold" style={{ background: '#8b5cf622', color: '#a78bfa' }}>
                                    {release.version}
                                </span>
                                <span className="text-sm font-semibold" style={{ color: '#f1f5f9' }}>{release.title}</span>
                                <span className="text-[10px] ml-auto" style={{ color: '#475569' }}>{release.date}</span>
                            </div>
                            <ul className="space-y-1.5 ml-1">
                                {release.changes.map((change, j) => (
                                    <li key={j} className="text-sm flex items-start gap-2" style={{ color: '#94a3b8' }}>
                                        <span className="mt-1.5 w-1.5 h-1.5 rounded-full flex-shrink-0" style={{ background: '#4ade80' }} />
                                        {change}
                                    </li>
                                ))}
                            </ul>
                        </motion.div>
                    ))}
                </div>
            )}
        </div>
    );
};

export default News;
