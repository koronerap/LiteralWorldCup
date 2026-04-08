import { useState, useEffect } from 'react';
import api from '../api';
import { useNavigate, Link } from 'react-router-dom';
import { Shield, Mail, Lock, ArrowRight, CheckCircle } from 'lucide-react';
import { motion } from 'framer-motion';
import { useLocale } from '../context/LocaleContext';

const Login = () => {
    const { t } = useLocale();
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(false);
    const [notVerifiedEmail, setNotVerifiedEmail] = useState(null);
    const [resendLoading, setResendLoading] = useState(false);
    const [resendMessage, setResendMessage] = useState('');
    const [showForgot, setShowForgot] = useState(false);
    const [forgotEmail, setForgotEmail] = useState('');
    const [forgotLoading, setForgotLoading] = useState(false);
    const [forgotMessage, setForgotMessage] = useState('');
    const [forgotError, setForgotError] = useState('');
    const navigate = useNavigate();

    useEffect(() => {
        if (localStorage.getItem('token')) navigate('/dashboard', { replace: true });
    }, []);

    const handleForgotPassword = async (e) => {
        e.preventDefault();
        setForgotLoading(true);
        setForgotMessage('');
        setForgotError('');
        try {
            const res = await api.post('/auth/forgot-password', { email: forgotEmail });
            setForgotMessage(res.data.message);
        } catch (err) {
            setForgotError(err.response?.data?.error || 'Failed to send reset email.');
        } finally {
            setForgotLoading(false);
        }
    };

    const handleLogin = async (e) => {
        e.preventDefault();
        setLoading(true);
        setError('');
        try {
            const response = await api.post('/auth/login', { email, password });
            localStorage.setItem('token', response.data.token);
            localStorage.setItem('user', JSON.stringify(response.data.user));
            navigate('/dashboard');
        } catch (err) {
            console.error('Login error:', err);
            if (err.response?.data?.error === 'EMAIL_NOT_VERIFIED') {
                setNotVerifiedEmail(err.response.data.email || email);
            } else {
                setError(err.response?.data?.error || err.message || 'Login failed');
            }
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
                    <p className="text-sm mt-1" style={{ color: '#64748b' }}>Manage your club. Dominate the world.</p>
                </div>
                <div className="card p-8">
                    <h2 className="text-lg font-bold mb-6 text-center" style={{ color: '#e2e8f0' }}>{t.auth.welcomeBack}</h2>

                    {notVerifiedEmail ? (
                        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="text-center">
                            <div className="p-4 mb-4 rounded-lg" style={{ background: '#78350f22', border: '1px solid #78350f55' }}>
                                <p className="text-sm font-semibold mb-1" style={{ color: '#fbbf24' }}>{t.auth.emailNotVerified}</p>
                                <p className="text-xs" style={{ color: '#94a3b8' }}>{t.auth.verifyPrompt}</p>
                            </div>
                            {resendMessage && (
                                <div className="p-3 mb-3 text-sm rounded-lg flex items-center gap-2" style={{ background: '#15803d33', color: '#4ade80', border: '1px solid #15803d55' }}>
                                    <CheckCircle size={14} /> {resendMessage}
                                </div>
                            )}
                            <button disabled={resendLoading}
                                onClick={async () => {
                                    setResendLoading(true); setResendMessage('');
                                    try {
                                        const res = await api.post('/auth/resend-verification', { email: notVerifiedEmail });
                                        setResendMessage(res.data.message || 'Verification email sent.');
                                    } catch { /* silent */ }
                                    finally { setResendLoading(false); }
                                }}
                                className="btn-primary w-full py-2.5 text-sm flex items-center justify-center gap-2 mb-3">
                                {resendLoading ? <span className="inline-block w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" /> : t.auth.resendVerification}
                            </button>
                            <button type="button" onClick={() => { setNotVerifiedEmail(null); setResendMessage(''); }}
                                className="text-xs font-medium hover:underline" style={{ color: '#94a3b8' }}>{t.auth.backToLogin}</button>
                        </motion.div>
                    ) : (<>
                        {error && (
                            <motion.div initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }}
                                className="p-3 mb-4 text-sm rounded-lg" style={{ background: '#7f1d1d33', color: '#fca5a5', border: '1px solid #7f1d1d55' }}>
                                {error}
                            </motion.div>
                        )}
                        <form className="space-y-4" onSubmit={handleLogin}>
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
                            <button type="submit" disabled={loading} className="btn-primary w-full py-3 flex items-center justify-center gap-2">
                                {loading ? <span className="inline-block w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" /> : <><span>{t.auth.loginBtn}</span><ArrowRight size={16} /></>}
                            </button>
                        </form>
                        <div className="text-center mt-4">
                            <button type="button" onClick={() => { setShowForgot(!showForgot); setForgotMessage(''); setForgotError(''); }}
                                className="text-xs font-medium hover:underline" style={{ color: '#94a3b8' }}>
                                {showForgot ? t.auth.backToLogin : t.auth.forgotPasswordQ}
                            </button>
                        </div>

                        {showForgot && (
                            <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} className="mt-4 pt-4" style={{ borderTop: '1px solid #1e293b' }}>
                                <p className="text-xs mb-3" style={{ color: '#94a3b8' }}>{t.auth.forgotResetDesc}</p>
                                {forgotMessage && (
                                    <div className="p-3 mb-3 text-sm rounded-lg flex items-center gap-2" style={{ background: '#15803d33', color: '#4ade80', border: '1px solid #15803d55' }}>
                                        <CheckCircle size={14} /> {forgotMessage}
                                    </div>
                                )}
                                {forgotError && (
                                    <div className="p-3 mb-3 text-sm rounded-lg" style={{ background: '#7f1d1d33', color: '#fca5a5', border: '1px solid #7f1d1d55' }}>
                                        {forgotError}
                                    </div>
                                )}
                                <form onSubmit={handleForgotPassword} className="space-y-3">
                                    <div className="relative">
                                        <Mail size={16} className="absolute left-3 top-1/2 -translate-y-1/2" style={{ color: '#475569' }} />
                                        <input type="email" required className="input-dark w-full" style={{ paddingLeft: '2.5rem' }}
                                            placeholder="manager@club.com" value={forgotEmail} onChange={(e) => setForgotEmail(e.target.value)} />
                                    </div>
                                    <button type="submit" disabled={forgotLoading} className="btn-primary w-full py-2.5 text-sm flex items-center justify-center gap-2">
                                        {forgotLoading ? <span className="inline-block w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" /> : t.auth.sendResetLink}
                                    </button>
                                </form>
                            </motion.div>
                        )}

                        <p className="text-center text-xs mt-6" style={{ color: '#64748b' }}>
                            {t.auth.noClub + ' '}
                            <Link to="/register" className="font-semibold hover:underline" style={{ color: '#4ade80' }}>{t.auth.createOne}</Link>
                        </p>
                    </>)}
                </div>
            </motion.div>
        </div>
    );
};

export default Login;
