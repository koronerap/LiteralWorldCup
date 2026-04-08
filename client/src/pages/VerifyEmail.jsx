import { useEffect, useState } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import api from '../api';
import { motion } from 'framer-motion';
import { Shield, CheckCircle, XCircle, Loader } from 'lucide-react';
import { useLocale } from '../context/LocaleContext';

const VerifyEmail = () => {
    const { t } = useLocale();
    const [searchParams] = useSearchParams();
    const [status, setStatus] = useState('loading'); // 'loading' | 'success' | 'error'
    const [message, setMessage] = useState('');

    useEffect(() => {
        const token = searchParams.get('token');
        if (!token) {
            setStatus('error');
            setMessage(t.verifyEmail.noToken);
            return;
        }
        api.get(`/auth/verify-email?token=${token}`)
            .then(res => {
                setStatus('success');
                setMessage(res.data.message);
            })
            .catch(err => {
                setStatus('error');
                setMessage(err.response?.data?.error || t.verifyEmail.failed);
            });
    }, [searchParams]);

    return (
        <div className="min-h-screen flex items-center justify-center px-4"
            style={{ background: 'linear-gradient(135deg, #0a0e17 0%, #0f1a2e 50%, #0a1628 100%)' }}>
            <motion.div initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} className="w-full max-w-md">
                <div className="text-center mb-8">
                    <div className="w-16 h-16 mx-auto rounded-2xl flex items-center justify-center mb-4"
                        style={{ background: 'linear-gradient(135deg, #15803d, #166534)', boxShadow: '0 0 40px rgba(34,197,94,0.3)' }}>
                        <Shield size={32} className="text-white" />
                    </div>
                    <h1 className="text-2xl font-bold" style={{ color: '#f1f5f9' }}>Literal World Cup</h1>
                </div>
                <div className="card p-8 text-center space-y-4">
                    {status === 'loading' && (
                        <>
                            <Loader size={40} className="mx-auto animate-spin" style={{ color: '#4ade80' }} />
                            <p className="text-sm" style={{ color: '#94a3b8' }}>{t.verifyEmail.verifying}</p>
                        </>
                    )}
                    {status === 'success' && (
                        <>
                            <CheckCircle size={48} className="mx-auto" style={{ color: '#4ade80' }} />
                            <h2 className="text-lg font-bold" style={{ color: '#f1f5f9' }}>{t.verifyEmail.success}</h2>
                            <p className="text-sm" style={{ color: '#94a3b8' }}>{message}</p>
                            <Link to="/login"
                                className="inline-block mt-4 px-6 py-2.5 rounded-lg text-sm font-semibold transition-all"
                                style={{ background: 'linear-gradient(135deg, #15803d, #166534)', color: '#fff' }}>
                                {t.auth.goToLogin}
                            </Link>
                        </>
                    )}
                    {status === 'error' && (
                        <>
                            <XCircle size={48} className="mx-auto" style={{ color: '#ef4444' }} />
                            <h2 className="text-lg font-bold" style={{ color: '#f1f5f9' }}>{t.verifyEmail.failedTitle}</h2>
                            <p className="text-sm" style={{ color: '#94a3b8' }}>{message}</p>
                            <Link to="/login"
                                className="inline-block mt-4 px-6 py-2.5 rounded-lg text-sm font-semibold transition-all"
                                style={{ background: '#1e293b', color: '#94a3b8' }}>
                                {t.auth.backToLogin}
                            </Link>
                        </>
                    )}
                </div>
            </motion.div>
        </div>
    );
};

export default VerifyEmail;
