import React, { useState, useEffect, useCallback, Suspense, lazy } from 'react';
import { useNavigate } from 'react-router-dom';
import { Inbox, Flag, Building2, Users, Rss, UserPlus, TrendingUp, History, KeyRound, ShoppingBag, Tag, ShieldCheck, ListChecks, Gauge, MapPinned, Handshake, Bot, Github, Link2, Shuffle, Puzzle, LayoutTemplate, Bug, HandHeart } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { adminService, AdminCounts } from '../services/adminService.ts';

// Lazy load admin panels
const CompaniesPanel = lazy(() => import('./Admin/CompaniesPanel.tsx').then(m => ({ default: m.CompaniesPanel })));
const VerificationsPanel = lazy(() => import('./Admin/VerificationsPanel.tsx').then(m => ({ default: m.VerificationsPanel })));
const ImportsPanel = lazy(() => import('./Admin/ImportsPanel.tsx').then(m => ({ default: m.ImportsPanel })));
const MarketplacePanel = lazy(() => import('./Admin/MarketplacePanel.tsx').then(m => ({ default: m.MarketplacePanel })));
const ListingsPanel = lazy(() => import('./Admin/ListingsPanel.tsx').then(m => ({ default: m.ListingsPanel })));
const ApiKeysPanel = lazy(() => import('./Admin/ApiKeysPanel.tsx').then(m => ({ default: m.ApiKeysPanel })));
const MemberSeedPanel = lazy(() => import('./Admin/MemberSeedPanel.tsx').then(m => ({ default: m.MemberSeedPanel })));
const UsagePanel = lazy(() => import('./Admin/UsagePanel.tsx').then(m => ({ default: m.UsagePanel })));
const ModerationPanel = lazy(() => import('./Admin/ModerationPanel.tsx').then(m => ({ default: m.ModerationPanel })));
const UsersPanel = lazy(() => import('./Admin/UsersPanel.tsx').then(m => ({ default: m.UsersPanel })));
const PilotDashboard = lazy(() => import('./Admin/PilotDashboard.tsx').then(m => ({ default: m.PilotDashboard })));
const RoleReviewPanel = lazy(() => import('./Admin/RoleReviewPanel.tsx').then(m => ({ default: m.RoleReviewPanel })));
const OrgModerationPanel = lazy(() => import('./Admin/OrgModerationPanel.tsx').then(m => ({ default: m.OrgModerationPanel })));
const LegacyMigrationPanel = lazy(() => import('./Admin/LegacyMigrationPanel.tsx').then(m => ({ default: m.LegacyMigrationPanel })));
const DirectoryImportPanel = lazy(() => import('./Admin/DirectoryImportPanel.tsx').then(m => ({ default: m.DirectoryImportPanel })));
const PartnerAppsPanel = lazy(() => import('./Admin/PartnerAppsPanel.tsx').then(m => ({ default: m.PartnerAppsPanel })));
const ActivityPanel = lazy(() => import('./Admin/ActivityPanel.tsx').then(m => ({ default: m.ActivityPanel })));
const MarvinPanel = lazy(() => import('./Admin/MarvinPanel.tsx').then(m => ({ default: m.MarvinPanel })));
const GithubPanel = lazy(() => import('./Admin/GithubPanel.tsx').then(m => ({ default: m.GithubPanel })));
const AffiliatePanel = lazy(() => import('./Admin/AffiliatePanel.tsx').then(m => ({ default: m.AffiliatePanel })));
const MatchingPanel = lazy(() => import('./Admin/MatchingPanel.tsx').then(m => ({ default: m.MatchingPanel })));
const ToolsPanel = lazy(() => import('./Admin/ToolsPanel.tsx').then(m => ({ default: m.ToolsPanel })));
const ErrorsPanel = lazy(() => import('./Admin/ErrorsPanel.tsx').then(m => ({ default: m.ErrorsPanel })));
const ExchangeAdmin = lazy(() => import('./Exchange/ExchangeAdmin.tsx').then(m => ({ default: m.ExchangeAdmin })));
const LandingGenPanel = lazy(() => import('./Admin/LandingGenPanel.tsx').then(m => ({ default: m.LandingGenPanel })));

export interface ConfirmConfig {
    title: string;
    message: string;
    /** Receives the typed reason (when `reason` is set) and the checkbox state (when `option` is set). */
    onConfirm: (reason?: string, option?: boolean) => void | Promise<void>;
    isDestructive?: boolean;
    confirmLabel?: string;
    reason?: { presets?: string[]; required?: boolean; placeholder?: string };
    option?: { label: string; defaultChecked?: boolean };
}
export type ConfirmAction = (config: ConfirmConfig) => void;

interface AdminDashboardProps {
    /** Tab slug from the URL (/admin/<tab>). */
    tab?: string;
    onClose?: () => void;
    onDataChange?: () => void;
}

const TABS = [
    { id: 'queue', label: 'Review queue', icon: Inbox },
    { id: 'organizations', label: 'Organizations', icon: ShieldCheck },
    { id: 'reviews', label: 'Reviews', icon: Flag },
    { id: 'firms', label: 'Firms', icon: Building2 },
    { id: 'users', label: 'Users', icon: Users },
    { id: 'pilot', label: 'Pilot', icon: Gauge },
    { id: 'roles', label: 'Role review', icon: ListChecks },
    { id: 'imports', label: 'Job imports', icon: Rss },
    { id: 'affiliates', label: 'Affiliate connections', icon: Link2 },
    { id: 'matching', label: 'Job matching', icon: Shuffle },
    { id: 'members', label: 'Member seed', icon: UserPlus },
    { id: 'directory', label: 'Directory import', icon: MapPinned },
    { id: 'legacy-migration', label: 'Legacy migration', icon: Link2 },
    { id: 'usage', label: 'Usage', icon: TrendingUp },
    { id: 'activity', label: 'Activity log', icon: History },
    { id: 'errors', label: 'Errors', icon: Bug },
    { id: 'marketplace', label: 'Marketplace', icon: ShoppingBag },
    { id: 'listings', label: 'Member listings', icon: Tag },
    { id: 'exchange', label: 'Equipment Exchange', icon: HandHeart },
    { id: 'programs', label: 'Recruiters & vendors', icon: Handshake },
    { id: 'tools', label: 'Tools', icon: Puzzle },
    { id: 'landing', label: 'Landing pages', icon: LayoutTemplate },
    { id: 'marvin', label: 'Marvin', icon: Bot },
    { id: 'keys', label: 'API keys', icon: KeyRound },
    { id: 'github', label: 'GitHub', icon: Github },
] as const;
type AdminTab = typeof TABS[number]['id'];

export const AdminPanel: React.FC<{ title: string; actions?: React.ReactNode; children: React.ReactNode }> = ({ title, actions, children }) => (
    <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        className="bg-black/40 backdrop-blur-md border border-gray-800 rounded-xl p-4 md:p-6"
    >
        <div className="flex flex-wrap items-center justify-between gap-3 mb-6 border-b border-gray-800 pb-4">
            <h3 className="text-xl font-bold text-white">{title}</h3>
            {actions}
        </div>
        {children}
    </motion.div>
);

const ConfirmDialog: React.FC<{ config: ConfirmConfig; onClose: () => void }> = ({ config, onClose }) => {
    const [reason, setReason] = useState('');
    const [option, setOption] = useState(!!config.option?.defaultChecked);
    const [busy, setBusy] = useState(false);
    const needsReason = !!config.reason?.required && !reason.trim();

    const confirm = async () => {
        setBusy(true);
        try {
            await config.onConfirm(config.reason ? reason.trim() : undefined, config.option ? option : undefined);
        } finally {
            setBusy(false);
            onClose();
        }
    };

    return (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-labelledby="admin-confirm-title">
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} className="absolute inset-0 bg-black/60 backdrop-blur-sm" />
            <motion.div
                initial={{ scale: 0.95, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0.95, opacity: 0 }}
                className="relative bg-gray-900 border border-gray-800 p-6 rounded-2xl max-w-md w-full shadow-2xl"
            >
                <h4 id="admin-confirm-title" className="text-xl font-bold text-white mb-2">{config.title}</h4>
                <p className="text-gray-400 text-sm mb-4">{config.message}</p>
                {config.reason && (
                    <div className="mb-4 space-y-2">
                        {!!config.reason.presets?.length && (
                            <div className="flex flex-wrap gap-1.5">
                                {config.reason.presets.map((p) => (
                                    <button key={p} type="button" onClick={() => setReason(p)}
                                        className={`px-2.5 py-1 rounded-full text-xs border transition-colors ${reason === p ? 'bg-brand-accent text-black border-brand-accent' : 'border-gray-700 text-gray-300 hover:border-gray-500'}`}>
                                        {p}
                                    </button>
                                ))}
                            </div>
                        )}
                        <textarea
                            value={reason}
                            onChange={(e) => setReason(e.target.value)}
                            rows={2}
                            autoFocus
                            placeholder={config.reason.placeholder || (config.reason.required ? 'Reason (required)' : 'Reason (optional)')}
                            className="w-full bg-gray-950 border border-gray-700 rounded-lg px-3 py-2 text-sm text-white focus:border-brand-accent outline-none"
                        />
                    </div>
                )}
                {config.option && (
                    <label className="flex items-center gap-2 text-sm text-gray-300 mb-4">
                        <input type="checkbox" checked={option} onChange={(e) => setOption(e.target.checked)} className="accent-red-500" />
                        {config.option.label}
                    </label>
                )}
                <div className="flex justify-end gap-3">
                    <button onClick={onClose} className="px-4 py-2 text-gray-400 hover:text-white transition-colors">Cancel</button>
                    <button
                        onClick={confirm}
                        disabled={busy || needsReason}
                        className={`px-6 py-2 rounded-lg font-bold transition-colors disabled:opacity-50 ${config.isDestructive ? 'bg-red-600 hover:bg-red-500 text-white' : 'bg-brand-accent text-black'}`}
                    >
                        {busy ? 'Working…' : config.confirmLabel || 'Confirm'}
                    </button>
                </div>
            </motion.div>
        </div>
    );
};

const AdminDashboard: React.FC<AdminDashboardProps> = ({ tab, onDataChange }) => {
    const navigate = useNavigate();
    const activeTab: AdminTab = (TABS.some((t) => t.id === tab) ? tab : 'queue') as AdminTab;
    const [counts, setCounts] = useState<AdminCounts | null>(null);
    const [confirmConfig, setConfirmConfig] = useState<ConfirmConfig | null>(null);

    const refreshCounts = useCallback(async () => {
        try {
            setCounts(await adminService.counts());
        } catch (error) {
            console.warn('Could not load admin counts:', error);
        }
    }, []);

    useEffect(() => {
        refreshCounts();
    }, [refreshCounts]);

    // Every admin change refreshes the badges and the main site's data.
    const changed = useCallback(() => {
        refreshCounts();
        onDataChange?.();
    }, [refreshCounts, onDataChange]);

    // Badges count only work that is waiting for an admin.
    const badges: Partial<Record<AdminTab, number>> = {
        queue: counts ? counts.claims + counts.verifications + (counts.recruiters || 0) : 0,
        reviews: counts?.reviews || 0,
        imports: counts?.matches || 0,
        listings: counts?.listings || 0,
    };

    const open = (id: AdminTab) => navigate(`/admin/${id}`);

    const panel = () => {
        switch (activeTab) {
            case 'queue': return <VerificationsPanel onDataChange={changed} confirmAction={setConfirmConfig} />;
            case 'organizations': return <OrgModerationPanel onDataChange={changed} />;
            case 'roles': return <RoleReviewPanel />;
            case 'pilot': return <PilotDashboard />;
            case 'reviews': return <ModerationPanel onDataChange={changed} confirmAction={setConfirmConfig} />;
            case 'firms': return <CompaniesPanel onDataChange={changed} confirmAction={setConfirmConfig} />;
            case 'users': return <UsersPanel onDataChange={changed} confirmAction={setConfirmConfig} />;
            case 'imports': return <ImportsPanel confirmAction={setConfirmConfig} onDataChange={changed} />;
            case 'affiliates': return <AffiliatePanel confirmAction={setConfirmConfig} />;
            case 'matching': return <MatchingPanel confirmAction={setConfirmConfig} />;
            case 'members': return <MemberSeedPanel confirmAction={setConfirmConfig} onDataChange={changed} />;
            case 'legacy-migration': return <LegacyMigrationPanel />;
            case 'directory': return <DirectoryImportPanel confirmAction={setConfirmConfig} onDataChange={changed} />;
            case 'usage': return <UsagePanel />;
            case 'errors': return <ErrorsPanel />;
            case 'activity': return <ActivityPanel onDataChange={changed} confirmAction={setConfirmConfig} />;
            case 'marketplace': return <MarketplacePanel />;
            case 'listings': return <ListingsPanel onDataChange={changed} confirmAction={setConfirmConfig} />;
            case 'exchange': return <AdminPanel title="A to Zenith Equipment Exchange"><ExchangeAdmin /></AdminPanel>;
            case 'programs': return <PartnerAppsPanel />;
            case 'tools': return <ToolsPanel confirmAction={setConfirmConfig} />;
            case 'landing': return <LandingGenPanel confirmAction={setConfirmConfig} />;
            case 'marvin': return <MarvinPanel />;
            case 'keys': return <ApiKeysPanel />;
            case 'github': return <GithubPanel />;
        }
    };

    const badge = (id: AdminTab, active: boolean) => {
        const n = badges[id] || 0;
        if (!n) return null;
        return (
            <span className={`ml-auto min-w-5 h-5 px-1.5 flex items-center justify-center text-xs font-bold rounded-full ${active ? 'bg-black text-brand-accent' : 'bg-amber-500/20 text-amber-300'}`}>
                {n > 99 ? '99+' : n}
            </span>
        );
    };

    return (
        <div className="w-full h-full flex flex-col md:flex-row min-h-0 bg-gray-950">
            {/* Desktop: sidebar. Mobile: a scrollable strip of labelled tabs. */}
            <nav aria-label="Admin sections" className="shrink-0 border-b md:border-b-0 md:border-r border-gray-800 bg-gray-900/40 md:w-56 md:overflow-y-auto">
                <p className="hidden md:block px-5 pt-5 pb-2 text-xs font-bold uppercase tracking-wider text-gray-400">Admin</p>
                <div className="flex md:flex-col gap-1 p-2 md:p-3 overflow-x-auto md:overflow-visible">
                    {TABS.map(({ id, label, icon: Icon }) => {
                        const active = activeTab === id;
                        return (
                            <button
                                key={id}
                                onClick={() => open(id)}
                                aria-current={active ? 'page' : undefined}
                                className={`shrink-0 flex items-center gap-2 md:gap-3 px-3 py-2 md:py-2.5 rounded-lg text-sm whitespace-nowrap transition-colors ${
                                    active ? 'bg-brand-accent text-black font-bold' : 'text-gray-400 hover:bg-white/5 hover:text-white'
                                }`}
                            >
                                <Icon className={`w-4 h-4 md:w-5 md:h-5 shrink-0 ${active ? 'text-black' : 'text-gray-400'}`} aria-hidden="true" />
                                <span>{label}</span>
                                {badge(id, active)}
                            </button>
                        );
                    })}
                </div>
            </nav>

            <div className="flex-1 overflow-y-auto p-3 pb-[calc(5rem+env(safe-area-inset-bottom))] md:p-8 min-h-0">
                <div className="max-w-6xl mx-auto">
                    <Suspense fallback={<div className="flex items-center justify-center p-12 text-gray-400">Loading…</div>}>
                        {panel()}
                    </Suspense>
                </div>
            </div>

            <AnimatePresence>
                {confirmConfig && <ConfirmDialog key={confirmConfig.title} config={confirmConfig} onClose={() => setConfirmConfig(null)} />}
            </AnimatePresence>
        </div>
    );
};

export { AdminDashboard };
