import React, { useEffect, useState } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { LocaleProvider } from './context/LocaleContext';
import Layout from './components/Layout';
import Register from './pages/Register';
import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import Squad from './pages/Squad';
import Training from './pages/Training';
import Transfers from './pages/Transfers';
import Matches from './pages/Matches';
import Scoreboard from './pages/Scoreboard';
import Tactics from './pages/Tactics';
import Scout from './pages/Scout';
import Profile from './pages/Profile';
import ResetPassword from './pages/ResetPassword';
import Admin from './pages/Admin';
import Leaderboard from './pages/Leaderboard';
import VerifyEmail from './pages/VerifyEmail';
import News from './pages/News';
import ClubStaff from './pages/ClubStaff';
import Betting from './pages/Betting';
import MatchAnalysis from './pages/MatchAnalysis';
import Tournaments from './pages/Tournaments';
import About from './pages/About';
import WatchMatch from './pages/WatchMatch';
import Maintenance from './pages/Maintenance';

const API_URL = import.meta.env.VITE_API_URL || (import.meta.env.PROD ? '/api' : 'http://localhost:5000/api');

function MaintenanceGuard({ children }) {
    const [maintenance, setMaintenance] = useState(null); // null = loading

    useEffect(() => {
        fetch(`${API_URL}/status`)
            .then(r => r.json())
            .then(d => setMaintenance(d.maintenance === true))
            .catch(() => setMaintenance(false));
    }, []);

    if (maintenance === null) return null; // brief loading flicker

    const user = JSON.parse(localStorage.getItem('user') || '{}');
    if (maintenance && !user.isAdmin) return <Maintenance />;
    return children;
}

function App() {
    return (
        <LocaleProvider>
            <Router>
                <Routes>
                    <Route path="/" element={<Navigate to="/login" />} />
                    <Route path="/register" element={<Register />} />
                    <Route path="/login" element={<Login />} />
                    <Route path="/watch/:matchId" element={<WatchMatch />} />
                    <Route path="/dashboard" element={<MaintenanceGuard><Layout><Dashboard /></Layout></MaintenanceGuard>} />
                    <Route path="/squad" element={<MaintenanceGuard><Layout><Squad /></Layout></MaintenanceGuard>} />
                    <Route path="/training" element={<MaintenanceGuard><Layout><Training /></Layout></MaintenanceGuard>} />
                    <Route path="/tactics" element={<MaintenanceGuard><Layout><Tactics /></Layout></MaintenanceGuard>} />
                    <Route path="/transfers" element={<MaintenanceGuard><Layout><Transfers /></Layout></MaintenanceGuard>} />
                    <Route path="/matches" element={<MaintenanceGuard><Layout><Matches /></Layout></MaintenanceGuard>} />
                    <Route path="/scoreboard" element={<MaintenanceGuard><Layout><Scoreboard /></Layout></MaintenanceGuard>} />
                    <Route path="/scout" element={<MaintenanceGuard><Layout><Scout /></Layout></MaintenanceGuard>} />
                    <Route path="/profile" element={<MaintenanceGuard><Layout><Profile /></Layout></MaintenanceGuard>} />
                    <Route path="/admin" element={<Layout><Admin /></Layout>} />
                    <Route path="/news" element={<MaintenanceGuard><Layout><News /></Layout></MaintenanceGuard>} />
                    <Route path="/staff" element={<MaintenanceGuard><Layout><ClubStaff /></Layout></MaintenanceGuard>} />
                    <Route path="/betting" element={<MaintenanceGuard><Layout><Betting /></Layout></MaintenanceGuard>} />
                    <Route path="/analysis" element={<MaintenanceGuard><Layout><MatchAnalysis /></Layout></MaintenanceGuard>} />
                    <Route path="/leaderboard" element={<MaintenanceGuard><Layout><Leaderboard /></Layout></MaintenanceGuard>} />
                    <Route path="/tournaments" element={<MaintenanceGuard><Layout><Tournaments /></Layout></MaintenanceGuard>} />
                    <Route path="/about" element={<MaintenanceGuard><Layout><About /></Layout></MaintenanceGuard>} />
                    <Route path="/reset-password" element={<ResetPassword />} />
                    <Route path="/verify-email" element={<VerifyEmail />} />
                </Routes>
            </Router>
        </LocaleProvider>
    );
}

export default App;