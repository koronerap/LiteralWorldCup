import Navbar from '../components/Navbar';

const Layout = ({ children }) => {
    return (
        <div className="min-h-screen" style={{ background: 'var(--bg-primary)' }}>
            <Navbar />
            <main className="max-w-7xl mx-auto px-3 sm:px-4 py-4 sm:py-6">
                {children}
            </main>
        </div>
    );
};

export default Layout;
