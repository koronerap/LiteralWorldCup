import { useEffect, useState } from 'react';
import api from '../api';
import { motion } from 'framer-motion';
import { User, Mail, Calendar, Lock, CheckCircle, AlertCircle, Shield, Gift, Copy, Pencil } from 'lucide-react';
import { useLocale } from '../context/LocaleContext';

const Profile = () => {
    const { t } = useLocale();
    const [user, setUser] = useState(null);
    const [loading, setLoading] = useState(true);

    const [currentPassword, setCurrentPassword] = useState('');
    const [newPassword, setNewPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [pwLoading, setPwLoading] = useState(false);
    const [pwMessage, setPwMessage] = useState('');
    const [pwError, setPwError] = useState('');
    const [copied, setCopied] = useState(false);

    const [renameOpen, setRenameOpen] = useState(false);
    const [newClubName, setNewClubName] = useState('');
    const [renameLoading, setRenameLoading] = useState(false);
    const [renameMsg, setRenameMsg] = useState('');
    const [renameErr, setRenameErr] = useState('');

    const inviteLink = user?.referralCode
        ? `${window.location.origin}/register?ref=${user.referralCode}`
        : null;

    const handleCopyInvite = () => {
        if (!inviteLink) return;
        navigator.clipboard.writeText(inviteLink).then(() => {
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
        });
    };

    const handleRename = async (e) => {
        e.preventDefault();
        setRenameMsg(''); setRenameErr('');
        if (!newClubName.trim() || newClubName.trim().length < 2) {
            setRenameErr('Club name must be at least 2 characters.');
            return;
        }
        setRenameLoading(true);
        try {
            const res = await api.put('/club/rename', { newName: newClubName.trim() });
            setRenameMsg(res.data.message);
            setUser(prev => ({ ...prev, club: { ...prev.club, name: res.data.name } }));
            setNewClubName('');
            setRenameOpen(false);
        } catch (err) {
            setRenameErr(err.response?.data?.error || 'Failed to rename club.');
        } finally { setRenameLoading(false); }
    };

    useEffect(() => {
        const fetchUser = async () => {
            try {
                const res = await api.get('/auth/me');
                setUser(res.data);
            } catch (err) { console.error(err); }
            finally { setLoading(false); }
        };
        fetchUser();
    }, []);

    const handleChangePassword = async (e) => {
        e.preventDefault();
        setPwMessage('');
        setPwError('');

        if (newPassword !== confirmPassword) {
            setPwError(t.profile.passwordMismatch);
            return;
        }
        if (newPassword.length < 6) {
            setPwError(t.profile.passwordMinLength);
            return;
        }

        setPwLoading(true);
        try {
            const res = await api.post('/auth/change-password', { currentPassword, newPassword });
            setPwMessage(res.data.message);
            setCurrentPassword('');
            setNewPassword('');
            setConfirmPassword('');
        } catch (err) {
            setPwError(err.response?.data?.error || 'Failed to change password.');
        } finally {
            setPwLoading(false);
        }
    };

    if (loading) return (
        <div className="flex items-center justify-center" style={{ minHeight: '60vh' }}>
            <div className="w-8 h-8 border-2 rounded-full animate-spin" style={{ borderColor: '#1e293b', borderTopColor: '#22c55e' }} />
        </div>
    );

    return (
        <div className="max-w-2xl mx-auto p-3 sm:p-6 space-y-4 sm:space-y-6">
            <motion.div initial={{ opacity: 0, y: -20 }} animate={{ opacity: 1, y: 0 }} className="flex items-center gap-3">
                <User size={22} style={{ color: '#4ade80' }} />
                <h1 className="text-xl font-bold" style={{ color: '#f1f5f9' }}>{t.profile.title}</h1>
            </motion.div>

            {/* User Info Card */}
            <motion.div initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }} className="card p-6 space-y-4">
                <h2 className="text-sm font-semibold" style={{ color: '#64748b' }}>{t.profile.accountInfo}</h2>
                <div className="space-y-3">
                    <div className="flex items-center gap-3 p-3 rounded-lg" style={{ background: '#0f172a' }}>
                        <Mail size={16} style={{ color: '#4ade80' }} />
                        <div className="flex-1">
                            <p className="text-xs" style={{ color: '#64748b' }}>{t.auth.email}</p>
                            <p className="text-sm font-medium" style={{ color: '#e2e8f0' }}>{user?.email}</p>
                        </div>
                        {user?.emailVerified ? (
                            <span className="flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full"
                                style={{ background: '#15803d33', color: '#4ade80' }}>
                                <CheckCircle size={10} /> {t.common.verified}
                            </span>
                        ) : (
                            <span className="flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full"
                                style={{ background: '#78350f33', color: '#fbbf24' }}>
                                {t.common.unverified}
                            </span>
                        )}
                    </div>
                    <div className="flex items-center gap-3 p-3 rounded-lg" style={{ background: '#0f172a' }}>
                        <Shield size={16} style={{ color: '#4ade80' }} />
                        <div className="flex-1">
                            <p className="text-xs" style={{ color: '#64748b' }}>{t.common.club}</p>
                            <p className="text-sm font-medium" style={{ color: '#e2e8f0' }}>{user?.club?.name || '—'}</p>
                        </div>
                        {user?.club && (
                            <button onClick={() => { setRenameOpen(!renameOpen); setRenameMsg(''); setRenameErr(''); }}
                                className="flex items-center gap-1 text-[10px] font-semibold px-2 py-1 rounded-lg transition-colors"
                                style={{ background: '#1e293b', color: '#94a3b8', border: '1px solid #334155' }}>
                                <Pencil size={10} /> {t.common.rename}
                            </button>
                        )}
                    </div>
                    {renameOpen && (
                        <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }}
                            className="overflow-hidden">
                            <form onSubmit={handleRename} className="p-3 rounded-lg space-y-2" style={{ background: '#0b1120', border: '1px solid #1e293b' }}>
                                <p className="text-[10px]" style={{ color: '#64748b' }}>{t.profile.renameHint}</p>
                                {renameMsg && <p className="text-xs p-2 rounded" style={{ background: '#15803d33', color: '#4ade80' }}>{renameMsg}</p>}
                                {renameErr && <p className="text-xs p-2 rounded" style={{ background: '#7f1d1d33', color: '#f87171' }}>{renameErr}</p>}
                                <div className="flex gap-2">
                                    <input type="text" value={newClubName} onChange={e => setNewClubName(e.target.value)}
                                        placeholder="New club name" maxLength={30}
                                        className="flex-1 px-3 py-1.5 rounded-lg text-sm"
                                        style={{ background: '#0f172a', color: '#e2e8f0', border: '1px solid #1e293b' }} />
                                    <button type="submit" disabled={renameLoading}
                                        className="px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors"
                                        style={{ background: '#22c55e22', color: '#4ade80', border: '1px solid #22c55e44' }}>
                                        {renameLoading ? '…' : 'Save'}
                                    </button>
                                </div>
                            </form>
                        </motion.div>
                    )}
                    <div className="flex items-center gap-3 p-3 rounded-lg" style={{ background: '#0f172a' }}>
                        <Calendar size={16} style={{ color: '#4ade80' }} />
                        <div>
                            <p className="text-xs" style={{ color: '#64748b' }}>{t.common.memberSince}</p>
                            <p className="text-sm font-medium" style={{ color: '#e2e8f0' }}>{user?.createdAt ? new Date(user.createdAt).toLocaleDateString() : '—'}</p>
                        </div>
                    </div>
                </div>
            </motion.div>

            {/* Invite Friends Card */}
            <motion.div initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 }} className="card p-6 space-y-4">
                <h2 className="text-sm font-semibold" style={{ color: '#64748b' }}>{t.profile.inviteFriends}</h2>
                <div className="p-3 rounded-lg" style={{ background: '#0f172a' }}>
                    <p className="text-xs mb-2" style={{ color: '#94a3b8' }}>
                        {t.profile.inviteDesc}
                    </p>
                    {inviteLink ? (
                        <div className="flex items-center gap-2">
                            <div className="flex-1 px-3 py-2 rounded-lg text-xs truncate" style={{ background: '#1e293b', color: '#94a3b8', border: '1px solid #334155' }}>
                                {inviteLink}
                            </div>
                            <button onClick={handleCopyInvite}
                                className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold transition-all"
                                style={{ background: copied ? '#15803d' : '#1e293b', color: copied ? '#fff' : '#94a3b8', border: '1px solid #334155' }}>
                                {copied ? <><CheckCircle size={13} /> Copied!</> : <><Copy size={13} /> Copy</>}
                            </button>
                        </div>
                    ) : (
                        <p className="text-xs" style={{ color: '#475569' }}>{t.profile.inviteNotAvailable}</p>
                    )}
                    {user?.referralCode && (
                        <p className="text-[10px] mt-2" style={{ color: '#475569' }}>
                            {t.profile.yourCode}: <span className="font-mono font-bold" style={{ color: '#94a3b8' }}>{user.referralCode}</span>
                        </p>
                    )}
                </div>
            </motion.div>

            {/* Change Password Card */}
            <motion.div initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }} className="card p-6">
                <h2 className="text-sm font-semibold mb-4" style={{ color: '#64748b' }}>{t.profile.changePassword}</h2>

                {pwMessage && (
                    <motion.div initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }}
                        className="p-3 mb-4 text-sm rounded-lg flex items-center gap-2" style={{ background: '#15803d33', color: '#4ade80', border: '1px solid #15803d55' }}>
                        <CheckCircle size={16} /> {pwMessage}
                    </motion.div>
                )}
                {pwError && (
                    <motion.div initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }}
                        className="p-3 mb-4 text-sm rounded-lg flex items-center gap-2" style={{ background: '#7f1d1d33', color: '#fca5a5', border: '1px solid #7f1d1d55' }}>
                        <AlertCircle size={16} /> {pwError}
                    </motion.div>
                )}

                <form className="space-y-4" onSubmit={handleChangePassword}>
                    <div>
                        <label className="block text-xs font-semibold mb-1.5" style={{ color: '#94a3b8' }}>{t.profile.currentPassword}</label>
                        <div className="relative">
                            <Lock size={16} className="absolute left-3 top-1/2 -translate-y-1/2" style={{ color: '#475569' }} />
                            <input type="password" required className="input-dark w-full" style={{ paddingLeft: '2.5rem' }}
                                placeholder="••••••••" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} />
                        </div>
                    </div>
                    <div>
                        <label className="block text-xs font-semibold mb-1.5" style={{ color: '#94a3b8' }}>{t.profile.newPassword}</label>
                        <div className="relative">
                            <Lock size={16} className="absolute left-3 top-1/2 -translate-y-1/2" style={{ color: '#475569' }} />
                            <input type="password" required className="input-dark w-full" style={{ paddingLeft: '2.5rem' }}
                                placeholder="••••••••" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} />
                        </div>
                    </div>
                    <div>
                        <label className="block text-xs font-semibold mb-1.5" style={{ color: '#94a3b8' }}>{t.profile.confirmNewPassword}</label>
                        <div className="relative">
                            <Lock size={16} className="absolute left-3 top-1/2 -translate-y-1/2" style={{ color: '#475569' }} />
                            <input type="password" required className="input-dark w-full" style={{ paddingLeft: '2.5rem' }}
                                placeholder="••••••••" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} />
                        </div>
                    </div>
                    <button type="submit" disabled={pwLoading} className="btn-primary w-full py-3 flex items-center justify-center gap-2">
                        {pwLoading ? <span className="inline-block w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" /> : t.profile.changePasswordBtn}
                    </button>
                </form>
            </motion.div>
        </div>
    );
};

export default Profile;
