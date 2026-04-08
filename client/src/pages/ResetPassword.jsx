import { useState } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import api from '../api';
import { motion } from 'framer-motion';
import { Shield, Lock, CheckCircle, AlertCircle } from 'lucide-react';
import { useLocale } from '../context/LocaleContext';

const ResetPassword = () => {
    const { t } = useLocale();
    const [searchParams] = useSearchParams();
    const token = searchParams.get('token');

    const [newPassword, setNewPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [loading, setLoading] = useState(false);
    const [message, setMessage] = useState('');
    const [error, setError] = useState('');

    const handleReset = async (e) => {
        e.preventDefault();
        setMessage('');
        setError('');

        if (newPassword !== confirmPassword) {
            setError(t.resetPassword.mismatch);
            return;
        }
        if (newPassword.length < 6) {
            setError(t.resetPassword.minLength);
            return;
        }

        setLoading(true);
        try {
            const res = await api.post('/auth/reset-password', { token, newPassword });
            setMessage(res.data.message);
        } catch (err) {
            setError(err.response?.data?.error || t.resetPassword.failed);
        } finally {
            setLoading(false);
        }
    };

    if (!token) {
        return (
            <div className="min-h-screen flex items-center justify-center px-4" style={{ background: 'linear-gradient(135deg, #0a0e17 0%, #0f1a2e 50%, #0a1628 100%)' }}>
                <div className="card p-8 max-w-md w-full text-center">
                    <AlertCircle size={32} className="mx-auto mb-3" style={{ color: '#ef4444' }} />
                    <p className="text-sm mb-4" style={{ color: '#fca5a5' }}>{t.resetPassword.invalidLink}</p>
                    <Link to="/login" className="text-sm font-semibold hover:underline" style={{ color: '#4ade80' }}>{t.auth.backToLogin}</Link>
                </div>
            </div>
        );
    }

    return (
        <div className="min-h-screen flex items-center justify-center px-4" style={{ background: 'linear-gradient(135deg, #0a0e17 0%, #0f1a2e 50%, #0a1628 100%)' }}>
            <motion.div initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }} className="w-full max-w-md">
                <div className="text-center mb-8">
                    <motion.div initial={{ scale: 0.5 }} animate={{ scale: 1 }} transition={{ duration: 0.5, type: 'spring' }}
                        className="w-16 h-16 mx-auto rounded-2xl flex items-center justify-center mb-4"
                        style={{ background: 'linear-gradient(135deg, #15803d, #166534)', boxShadow: '0 0 40px rgba(34, 197, 94, 0.3)' }}>
                        <Shield size={32} className="text-white" />
                    </motion.div>
                    <h1 className="text-2xl font-bold" style={{ color: '#f1f5f9' }}>{t.resetPassword.title}</h1>
                    <p className="text-sm mt-1" style={{ color: '#64748b' }}>{t.resetPassword.subtitle}</p>
                </div>

                <div className="card p-8">
                    {message && (
                        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}
                            className="p-4 mb-4 text-sm rounded-lg flex flex-col items-center gap-2 text-center"
                            style={{ background: '#15803d33', color: '#4ade80', border: '1px solid #15803d55' }}>
                            <CheckCircle size={20} />
                            <span>{message}</span>
                            <Link to="/login" className="text-sm font-semibold hover:underline mt-2" style={{ color: '#f1f5f9' }}>{t.auth.goToLogin}</Link>
                        </motion.div>
                    )}

                    {error && (
                        <motion.div initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }}
                            className="p-3 mb-4 text-sm rounded-lg" style={{ background: '#7f1d1d33', color: '#fca5a5', border: '1px solid #7f1d1d55' }}>
                            {error}
                        </motion.div>
                    )}

                    {!message && (
                        <form className="space-y-4" onSubmit={handleReset}>
                            <div>
                                <label className="block text-xs font-semibold mb-1.5" style={{ color: '#94a3b8' }}>{t.resetPassword.newPassword}</label>
                                <div className="relative">
                                    <Lock size={16} className="absolute left-3 top-1/2 -translate-y-1/2" style={{ color: '#475569' }} />
                                    <input type="password" required className="input-dark w-full" style={{ paddingLeft: '2.5rem' }}
                                        placeholder="••••••••" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} />
                                </div>
                            </div>
                            <div>
                                <label className="block text-xs font-semibold mb-1.5" style={{ color: '#94a3b8' }}>{t.resetPassword.confirmPassword}</label>
                                <div className="relative">
                                    <Lock size={16} className="absolute left-3 top-1/2 -translate-y-1/2" style={{ color: '#475569' }} />
                                    <input type="password" required className="input-dark w-full" style={{ paddingLeft: '2.5rem' }}
                                        placeholder="••••••••" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} />
                                </div>
                            </div>
                            <button type="submit" disabled={loading} className="btn-primary w-full py-3 flex items-center justify-center gap-2">
                                {loading ? <span className="inline-block w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" /> : t.resetPassword.resetBtn}
                            </button>
                        </form>
                    )}

                    <p className="text-center text-xs mt-6" style={{ color: '#64748b' }}>
                        <Link to="/login" className="font-semibold hover:underline" style={{ color: '#4ade80' }}>{t.auth.backToLogin}</Link>
                    </p>
                </div>
            </motion.div>
        </div>
    );
};

export default ResetPassword;
