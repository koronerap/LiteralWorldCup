import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { ChevronDown, Info } from 'lucide-react';

const CollapsibleInfo = ({ title, icon: Icon = Info, children, color = '#3b82f6' }) => {
    const [open, setOpen] = useState(false);
    return (
        <div className="rounded-lg overflow-hidden" style={{ border: `1px solid ${color}22`, background: `${color}08` }}>
            <button onClick={() => setOpen(!open)}
                className="w-full flex items-center gap-2 px-3 py-2.5 text-left"
                style={{ color: '#94a3b8' }}>
                <Icon size={14} style={{ color, flexShrink: 0 }} />
                <span className="text-xs font-semibold flex-1" style={{ color: '#e2e8f0' }}>{title}</span>
                <ChevronDown size={14} style={{ transform: open ? 'rotate(180deg)' : 'none', transition: 'transform 0.2s', flexShrink: 0 }} />
            </button>
            <AnimatePresence>
                {open && (
                    <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.2 }} className="overflow-hidden">
                        <div className="px-3 pb-3 text-xs leading-relaxed space-y-1" style={{ color: '#94a3b8' }}>
                            {children}
                        </div>
                    </motion.div>
                )}
            </AnimatePresence>
        </div>
    );
};

export default CollapsibleInfo;
