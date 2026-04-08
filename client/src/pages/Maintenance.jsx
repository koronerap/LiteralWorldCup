import { useEffect, useState } from 'react';
import { useLocale } from '../context/LocaleContext';
import { Wrench } from 'lucide-react';

const API_URL = import.meta.env.VITE_API_URL || (import.meta.env.PROD ? '/api' : 'http://localhost:5000/api');

export default function Maintenance() {
    const { t } = useLocale();
    const user = JSON.parse(localStorage.getItem('user') || '{}');

    // Poll every 10s; redirect when maintenance is off
    useEffect(() => {
        const check = async () => {
            try {
                const res = await fetch(`${API_URL}/status`);
                const json = await res.json();
                if (!json.maintenance) window.location.href = '/dashboard';
            } catch { /* ignore */ }
        };
        const interval = setInterval(check, 10000);
        return () => clearInterval(interval);
    }, []);

    return (
        <div className="min-h-screen flex flex-col items-center justify-center p-6" style={{ background: '#060d1a', color: '#f1f5f9' }}>
            <div className="text-center max-w-sm">
                <div className="w-16 h-16 rounded-2xl flex items-center justify-center mx-auto mb-6"
                    style={{ background: '#f59e0b22', border: '1px solid #f59e0b44' }}>
                    <Wrench size={28} style={{ color: '#f59e0b' }} />
                </div>
                <h1 className="text-2xl font-black mb-3">{t.maintenance.title}</h1>
                <p className="text-sm mb-2" style={{ color: '#94a3b8' }}>{t.maintenance.message}</p>
                <p className="text-xs" style={{ color: '#475569' }}>{t.maintenance.backWhenReady}</p>
                {user?.email && (
                    <p className="mt-6 text-xs" style={{ color: '#334155' }}>
                        {t.maintenance.signedInAs} <span style={{ color: '#64748b' }}>{user.email}</span>
                    </p>
                )}
            </div>
        </div>
    );
}
