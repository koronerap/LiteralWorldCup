import { useState, useEffect } from 'react';
import api from '../api';
import { Link, useSearchParams, useNavigate } from 'react-router-dom';
import { Shield, Mail, Lock, Shirt, ArrowRight, Gift, CheckCircle } from 'lucide-react';
import { motion } from 'framer-motion';
import { useLocale } from '../context/LocaleContext';

const Register = () => {
    const { t } = useLocale();
    const [searchParams] = useSearchParams();
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [clubName, setClubName] = useState('');
    const [referralCode, setReferralCode] = useState(searchParams.get('ref') || '');
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(false);
    const [registered, setRegistered] = useState(false);
    const navigate = useNavigate();

    useEffect(() => {
        if (localStorage.getItem('token')) navigate('/dashboard', { replace: true });
    }, []);

    const handleRegister = async (e) => {
        e.preventDefault();
        setLoading(true);
        setError('');
        try {
            await api.post('/auth/register', { email, password, clubName, referralCode: referralCode || undefined });
            setRegistered(true);
        } catch (err) {
            console.error('Register error:', err);
            setError(err.response?.data?.error || err.message || 'Registration failed');
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="min-h-screen flex items-center justify-center px-4" style={{ background: 'linear-gradient(135deg, #0a0e17 0%, #0f1a2e 50%, #0a1628 100%)' }}>
            <motion.div initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }} className="w-full max-w-md">
                <div className="text-center mb-8">
                    <motion.div initial={{ scale: 0.5 }} animate={{ scale: 1 }} transition={{ duration: 0.5, type: 'spring' }}
                        className="w-16 h-16 mx-auto rounded-2xl flex items-center justify-center mb-4"
                        style={{ background: 'linear-gradient(135deg, #15803d, #166534)', boxShadow: '0 0 40px rgba(34, 197, 94, 0.3)' }}>
                        <Shield size={32} className="text-white" />
                    </motion.div>
                    <h1 className="text-2xl font-bold" style={{ color: '#f1f5f9' }}>Literal World Cup</h1>
                    <p className="text-sm mt-1" style={{ color: '#64748b' }}>{t.auth.registerSubtitle}</p>
                </div>
                <div className="card p-8">
                    {registered ? (
                        <motion.div initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} className="text-center space-y-4 py-4">
                            <CheckCircle size={52} className="mx-auto" style={{ color: '#4ade80' }} />
                            <h2 className="text-lg font-bold" style={{ color: '#f1f5f9' }}>{t.auth.regSuccess}</h2>
                            <p className="text-sm" style={{ color: '#94a3b8' }}>
                                {t.auth.regSuccessMsg} <strong style={{ color: '#e2e8f0' }}>{email}</strong>.
                            </p>
                            <Link to="/login"
                                className="inline-block mt-2 px-6 py-2.5 rounded-lg text-sm font-semibold"
                                style={{ background: 'linear-gradient(135deg, #15803d, #166534)', color: '#fff' }}>
                                {t.auth.goToLogin}
                            </Link>
                        </motion.div>
                    ) : (
                        <>
                            <h2 className="text-lg font-bold mb-6 text-center" style={{ color: '#e2e8f0' }}>{t.auth.createClub}</h2>
                            {error && (
                                <motion.div initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }}
                                    className="p-3 mb-4 text-sm rounded-lg" style={{ background: '#7f1d1d33', color: '#fca5a5', border: '1px solid #7f1d1d55' }}>
                                    {error}
                                </motion.div>
                            )}
                            {referralCode && (
                                <div className="p-3 mb-4 text-xs rounded-lg flex items-center gap-2"
                                    style={{ background: '#15803d22', color: '#4ade80', border: '1px solid #15803d44' }}>
                                    <Gift size={14} />
                                    Invite code applied! Both you and your friend will get <strong>$500K</strong> bonus.
                                </div>
                            )}
                            <form className="space-y-4" onSubmit={handleRegister}>
                                <div>
                                    <label className="block text-xs font-semibold mb-1.5" style={{ color: '#94a3b8' }}>{t.auth.email}</label>
                                    <div className="relative">
                                        <Mail size={16} className="absolute left-3 top-1/2 -translate-y-1/2" style={{ color: '#475569' }} />
                                        <input type="email" required className="input-dark w-full" style={{ paddingLeft: '2.5rem' }} placeholder="manager@club.com" value={email} onChange={(e) => setEmail(e.target.value)} />
                                    </div>
                                </div>
                                <div>
                                    <label className="block text-xs font-semibold mb-1.5" style={{ color: '#94a3b8' }}>{t.auth.password}</label>
                                    <div className="relative">
                                        <Lock size={16} className="absolute left-3 top-1/2 -translate-y-1/2" style={{ color: '#475569' }} />
                                        <input type="password" required className="input-dark w-full" style={{ paddingLeft: '2.5rem' }} placeholder="••••••••" value={password} onChange={(e) => setPassword(e.target.value)} />
                                    </div>
                                </div>
                                <div>
                                    <label className="block text-xs font-semibold mb-1.5" style={{ color: '#94a3b8' }}>{t.auth.clubName}</label>
                                    <div className="relative">
                                        <Shirt size={16} className="absolute left-3 top-1/2 -translate-y-1/2" style={{ color: '#475569' }} />
                                        <input type="text" required className="input-dark w-full" style={{ paddingLeft: '2.5rem' }} placeholder={t.auth.clubNamePlaceholder} value={clubName} onChange={(e) => setClubName(e.target.value)} />
                                    </div>
                                </div>
                                <div>
                                    <label className="block text-xs font-semibold mb-1.5" style={{ color: '#94a3b8' }}>
                                        {t.auth.inviteCode} <span style={{ color: '#475569' }}>({t.common.optional})</span>
                                    </label>
                                    <div className="relative">
                                        <Gift size={16} className="absolute left-3 top-1/2 -translate-y-1/2" style={{ color: '#475569' }} />
                                        <input type="text" className="input-dark w-full" style={{ paddingLeft: '2.5rem' }} placeholder={t.auth.inviteCodePlaceholder} value={referralCode} onChange={(e) => setReferralCode(e.target.value.toUpperCase())} />
                                    </div>
                                </div>
                                <button type="submit" disabled={loading} className="btn-primary w-full py-3 flex items-center justify-center gap-2">
                                    {loading ? <span className="inline-block w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" /> : <><span>{t.auth.createAndStart}</span><ArrowRight size={16} /></>}
                                </button>
                            </form>
                            <p className="text-center text-xs mt-6" style={{ color: '#64748b' }}>
                                {t.auth.alreadyHaveClub}{' '}
                                <Link to="/login" className="font-semibold hover:underline" style={{ color: '#4ade80' }}>{t.auth.signIn}</Link>
                            </p>
                        </>
                    )}
                </div>
            </motion.div>
        </div>
    );
};

export default Register;

