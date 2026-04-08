import { motion } from 'framer-motion';
import { BookOpen, Shield, Dumbbell, ClipboardList, Search, Briefcase, Swords, Trophy, ArrowRightLeft, Ticket, Crown, FlaskConical, DollarSign, Users, Star, Target } from 'lucide-react';
import { useLocale } from '../context/LocaleContext';

const Section = ({ icon: Icon, title, color, children, delay = 0 }) => (
    <motion.div initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} transition={{ delay, duration: 0.3 }}
        className="card p-5 space-y-3">
        <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg flex items-center justify-center" style={{ background: `${color}22`, color }}>
                <Icon size={16} />
            </div>
            <h2 className="text-sm font-bold" style={{ color: '#f1f5f9' }}>{title}</h2>
        </div>
        <div className="text-xs leading-relaxed space-y-2" style={{ color: '#94a3b8' }}>
            {children}
        </div>
    </motion.div>
);

const About = () => {
    const { t } = useLocale();

    return (
        <div className="max-w-3xl mx-auto p-3 sm:p-6 space-y-4 sm:space-y-6">
            {/* Header */}
            <motion.div initial={{ opacity: 0, y: -20 }} animate={{ opacity: 1, y: 0 }} className="text-center space-y-2">
                <div className="flex items-center justify-center gap-3">
                    <BookOpen size={22} style={{ color: '#4ade80' }} />
                    <h1 className="text-xl font-bold" style={{ color: '#f1f5f9' }}>{t.about.title}</h1>
                </div>
                <p className="text-xs" style={{ color: '#64748b' }}>{t.about.subtitle}</p>
            </motion.div>

            {/* Getting Started */}
            <Section icon={Star} title={t.about.gettingStarted} color="#f59e0b" delay={0.05}>
                <p>{t.about.gettingStartedP1}</p>
                <p>{t.about.gettingStartedP2}</p>
                <p>{t.about.gettingStartedP3}</p>
            </Section>

            {/* Squad */}
            <Section icon={Users} title={t.about.squadTitle} color="#4ade80" delay={0.1}>
                <p>{t.about.squadP1}</p>
                <div className="grid grid-cols-2 gap-1 mt-1">
                    {t.about.squadStats.map((s, i) => <p key={i}>• <strong style={{ color: '#e2e8f0' }}>{s.split(' — ')[0]}</strong> — {s.split(' — ')[1]}</p>)}
                </div>
                <p className="mt-1">{t.about.squadP2}</p>
                <p>{t.about.squadP3}</p>
            </Section>

            {/* Training */}
            <Section icon={Dumbbell} title={t.about.trainingTitle} color="#22c55e" delay={0.12}>
                <p>{t.about.trainingP1}</p>
                <p>{t.about.trainingP2}</p>
            </Section>

            {/* Tactics */}
            <Section icon={ClipboardList} title={t.about.tacticsTitle} color="#3b82f6" delay={0.14}>
                <p>{t.about.tacticsP1}</p>
                <p><strong style={{ color: '#e2e8f0' }}>{t.about.tacticsP2}</strong></p>
                {t.about.tacticsOptions.map((opt, i) => <p key={i}>• <strong>{opt.split(':')[0]}:</strong>{opt.split(':').slice(1).join(':')}</p>)}
                <p className="mt-1">{t.about.tacticsP3}</p>
            </Section>

            {/* Scouting */}
            <Section icon={Search} title={t.about.scoutingTitle} color="#a855f7" delay={0.16}>
                <p>{t.about.scoutingP1}</p>
                <p>{t.about.scoutingP2}</p>
                <p>{t.about.scoutingP3}</p>
            </Section>

            {/* Staff */}
            <Section icon={Briefcase} title={t.about.staffTitle} color="#22d3ee" delay={0.18}>
                <p>{t.about.staffP1}</p>
                {t.about.staffRoles.map((role, i) => <p key={i}>• <strong style={{ color: '#e2e8f0' }}>{role.split(' — ')[0]}</strong> — {role.split(' — ')[1]}</p>)}
                <p>{t.about.staffP2}</p>
            </Section>

            {/* Matches */}
            <Section icon={Swords} title={t.about.matchesTitle} color="#ef4444" delay={0.2}>
                <p>{t.about.matchesP1}</p>
                <p>{t.about.matchesP2}</p>
                <p>{t.about.matchesP3}</p>
            </Section>

            {/* Match Analysis */}
            <Section icon={FlaskConical} title={t.about.analysisTitle} color="#4ade80" delay={0.22}>
                <p>{t.about.analysisP1}</p>
                <p>{t.about.analysisP2}</p>
                <p>{t.about.analysisP3}</p>
                <p>{t.about.analysisP4}</p>
            </Section>

            {/* Tournaments */}
            <Section icon={Crown} title={t.about.tournamentsTitle} color="#f59e0b" delay={0.24}>
                <p>{t.about.tournamentsP1}</p>
                <div className="mt-1 space-y-1.5">
                    {t.about.tournamentsLevels.map((lvl, i) => {
                        const colors = ['#93c5fd', '#86efac', '#fcd34d'];
                        return <p key={i}>• <strong style={{ color: colors[i] }}>{lvl.split(':')[0]}:</strong>{lvl.split(':').slice(1).join(':')}</p>;
                    })}
                </div>
                <p className="mt-1">{t.about.tournamentsP2}</p>
            </Section>

            {/* Transfers */}
            <Section icon={ArrowRightLeft} title={t.about.transfersTitle} color="#22c55e" delay={0.26}>
                <p>{t.about.transfersP1}</p>
                <p>{t.about.transfersP2}</p>
            </Section>

            {/* Betting */}
            <Section icon={Ticket} title={t.about.bettingTitle} color="#22d3ee" delay={0.28}>
                <p>{t.about.bettingP1}</p>
                <p>{t.about.bettingP2}</p>
            </Section>

            {/* Economy */}
            <Section icon={DollarSign} title={t.about.economyTitle} color="#f59e0b" delay={0.3}>
                <p>{t.about.economyP1}</p>
                {t.about.economyEarn.map((e, i) => <p key={i}>• <strong>{e.split(' — ')[0]}</strong> — {e.split(' — ')[1]}</p>)}
                <p className="mt-1">{t.about.economyP2}</p>
            </Section>

            {/* Tips */}
            <Section icon={Target} title={t.about.tipsTitle} color="#a855f7" delay={0.32}>
                {t.about.tips.map((tip, i) => <p key={i}>{i + 1}. {tip}</p>)}
            </Section>

            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.35 }}
                className="text-center py-4">
                <p className="text-xs" style={{ color: '#475569' }}>{t.about.footer}</p>
            </motion.div>
        </div>
    );
};

export default About;
