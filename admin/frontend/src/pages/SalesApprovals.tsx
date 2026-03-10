import React, { useEffect, useState } from 'react';
import { 
    FileText, 
    CheckCircle, 
    XCircle, 
    Clock, 
    Download, 
    Trash2, 
    Search,
    Filter,
    AlertTriangle,
    Eye
} from 'lucide-react';
import client from '../api/client';
import { motion, AnimatePresence } from 'framer-motion';

interface Invoice {
    id: number;
    customer_name: string;
    category: string;
    total_amount: string;
    approval_status: string;
    invoice_date: string;
}

const SalesApprovals: React.FC = () => {
    const [invoices, setInvoices] = useState<Invoice[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [searchTerm, setSearchTerm] = useState('');
    const [statusFilter, setStatusFilter] = useState('all');
    const [showNotification, setShowNotification] = useState(false);
    const [lastPendingCount, setLastPendingCount] = useState<number | null>(null);

    const fetchInvoices = async (isPolling = false) => {
        if (!isPolling) setLoading(true);
        setError(null);
        try {
            const response = await client.get('/sales/invoices');
            const data = response.data;
            
            // Notification logic: Check if pending count increased
            const currentPending = data.filter((inv: Invoice) => inv.approval_status === 'pending').length;
            
            if (lastPendingCount !== null && currentPending > lastPendingCount) {
                setShowNotification(true);
                // Auto hide after 10 seconds
                setTimeout(() => setShowNotification(false), 10000);
            }
            
            setLastPendingCount(currentPending);
            setInvoices(data);
        } catch (err: any) {
            console.error('Error fetching invoices:', err);
            if (!isPolling) setError(err.response?.data?.message || 'Failed to load sales invoices.');
        } finally {
            if (!isPolling) setLoading(false);
        }
    };

    useEffect(() => {
        fetchInvoices();
        
        // Polling every 15 seconds to check for new invoices
        const interval = setInterval(() => {
            fetchInvoices(true);
        }, 15000);

        return () => clearInterval(interval);
    }, [lastPendingCount]);

    const handleUpdateStatus = async (id: number, status: string) => {
        try {
            await client.put(`/sales/invoices/${id}/status`, { status });
            fetchInvoices();
        } catch (err) {
            console.error('Error updating status:', err);
            alert('Failed to update status');
        }
    };

    const handleDelete = async (id: number) => {
        if (!window.confirm('Are you sure you want to delete this invoice record?')) return;
        try {
            await client.delete(`/sales/invoices/${id}`);
            fetchInvoices();
        } catch (err) {
            console.error('Error deleting invoice:', err);
            alert('Failed to delete invoice');
        }
    };

    const handleDownload = (id: number) => {
        // Points to the main backend server (3000) for PDF generation
        const url = `http://${window.location.hostname}:3000/sales/invoices/${id}/pdf?isAdmin=true`;
        window.open(url, '_blank');
    };

    const filteredInvoices = invoices.filter(inv => {
        const matchesSearch = inv.customer_name.toLowerCase().includes(searchTerm.toLowerCase()) || 
                             inv.id.toString().includes(searchTerm);
        const matchesStatus = statusFilter === 'all' || inv.approval_status === statusFilter;
        return matchesSearch && matchesStatus;
    });

    const getStatusConfig = (status: string) => {
        switch (status) {
            case 'approved':
                return { color: 'text-emerald-600 bg-emerald-50 dark:bg-emerald-900/20 border-emerald-100 dark:border-emerald-900/30', icon: CheckCircle, label: 'Approved' };
            case 'rejected':
                return { color: 'text-rose-600 bg-rose-50 dark:bg-rose-900/20 border-rose-100 dark:border-rose-900/30', icon: XCircle, label: 'Rejected' };
            default:
                return { color: 'text-amber-600 bg-amber-50 dark:bg-amber-900/20 border-amber-100 dark:border-amber-900/30', icon: Clock, label: 'Pending Approval' };
        }
    };

    return (
        <div className="max-w-7xl mx-auto space-y-10 animate-in fade-in duration-700 relative">
            <AnimatePresence>
                {showNotification && (
                    <motion.div
                        initial={{ opacity: 0, y: -50, scale: 0.95 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: -20, scale: 0.95 }}
                        className="fixed top-8 left-1/2 -translate-x-1/2 z-[100] w-full max-w-md px-4"
                    >
                        <div className="bg-blue-600 text-white p-5 rounded-[2rem] shadow-2xl shadow-blue-500/30 flex items-center justify-between border border-blue-400/30 backdrop-blur-xl">
                            <div className="flex items-center gap-4">
                                <div className="p-3 bg-white/20 rounded-2xl">
                                    <FileText size={20} className="text-white" />
                                </div>
                                <div>
                                    <h4 className="font-black text-sm uppercase tracking-widest">New Invoice Alert</h4>
                                    <p className="text-xs font-bold text-blue-100 mt-1">A new sales invoice is pending approval.</p>
                                </div>
                            </div>
                            <button 
                                onClick={() => setShowNotification(false)}
                                className="p-2 hover:bg-white/10 rounded-xl transition-colors"
                            >
                                <XCircle size={20} />
                            </button>
                        </div>
                    </motion.div>
                )}
            </AnimatePresence>

            <header className="flex flex-col md:flex-row md:items-end justify-between gap-6 pb-6 border-b border-slate-100 dark:border-slate-800">
                <div className="space-y-1">
                    <div className="flex items-center gap-2 text-indigo-600 dark:text-indigo-400 text-xs font-black uppercase tracking-[0.2em] mb-2">
                        <FileText size={14} /> Revenue Oversight
                    </div>
                    <h1 className="text-4xl font-black text-slate-900 dark:text-white tracking-tight">Sales Approvals</h1>
                    <p className="text-slate-500 dark:text-slate-400 font-medium">Verify and authorize sales invoices before distribution.</p>
                </div>
            </header>

            {/* Filters Bar */}
            <div className="flex flex-col md:flex-row gap-4">
                <div className="relative flex-1 group">
                    <Search className="absolute left-5 top-1/2 -translate-y-1/2 text-slate-400 group-focus-within:text-blue-500 transition-colors" size={18} />
                    <input 
                        type="text" 
                        placeholder="Search by customer or invoice ID..."
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        className="w-full pl-14 pr-6 py-4 bg-white dark:bg-slate-800 border border-slate-100 dark:border-slate-800 rounded-[1.5rem] text-sm font-bold text-slate-900 dark:text-white shadow-soft focus:ring-4 focus:ring-blue-500/5 outline-none transition-all"
                    />
                </div>
                <div className="relative min-w-[200px]">
                    <Filter className="absolute left-5 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
                    <select 
                        value={statusFilter}
                        onChange={(e) => setStatusFilter(e.target.value)}
                        className="w-full pl-14 pr-10 py-4 bg-white dark:bg-slate-800 border border-slate-100 dark:border-slate-800 rounded-[1.5rem] text-sm font-bold text-slate-900 dark:text-white shadow-soft focus:ring-4 focus:ring-blue-500/5 outline-none appearance-none cursor-pointer"
                    >
                        <option value="all">All Status</option>
                        <option value="pending">Pending</option>
                        <option value="approved">Approved</option>
                        <option value="rejected">Rejected</option>
                    </select>
                </div>
            </div>

            {/* Invoices Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                <AnimatePresence mode="popLayout">
                    {loading ? (
                        [1, 2, 3, 4, 5, 6].map(i => (
                            <div key={i} className="h-[280px] bg-slate-100 dark:bg-slate-800/50 rounded-[2.5rem] animate-pulse" />
                        ))
                    ) : error ? (
                        <div className="col-span-full py-20 text-center">
                            <div className="p-8 bg-rose-50 dark:bg-rose-900/10 rounded-3xl border border-rose-100 dark:border-rose-900/20 max-w-md mx-auto">
                                <AlertTriangle className="mx-auto text-rose-500 mb-4" size={48} />
                                <h2 className="text-xl font-black text-slate-900 dark:text-white mb-2">Sync Failure</h2>
                                <p className="text-slate-500 dark:text-slate-400 mb-6">{error}</p>
                                <button onClick={fetchInvoices} className="px-6 py-3 bg-slate-900 dark:bg-white dark:text-slate-900 text-white rounded-xl text-sm font-bold shadow-xl">Retry</button>
                            </div>
                        </div>
                    ) : filteredInvoices.length === 0 ? (
                        <div className="col-span-full py-20 text-center">
                            <FileText size={48} className="mx-auto text-slate-200 mb-4" />
                            <p className="text-slate-400 font-bold">No invoices found matching criteria</p>
                        </div>
                    ) : (
                        filteredInvoices.map((inv, idx) => {
                            const config = getStatusConfig(inv.approval_status);
                            const StatusIcon = config.icon;
                            
                            return (
                                <motion.div 
                                    layout
                                    initial={{ opacity: 0, scale: 0.9 }}
                                    animate={{ opacity: 1, scale: 1 }}
                                    transition={{ delay: idx * 0.05 }}
                                    key={inv.id}
                                    className="glass p-8 rounded-[2.5rem] border border-slate-100 dark:border-slate-800 shadow-soft group relative flex flex-col"
                                >
                                    <div className="absolute top-0 right-0 p-6 flex gap-2">
                                        <button onClick={() => handleDelete(inv.id)} className="p-3 bg-white dark:bg-slate-800 text-slate-400 hover:text-rose-600 rounded-xl shadow-soft transition-all active:scale-90 opacity-0 group-hover:opacity-100">
                                            <Trash2 size={14} />
                                        </button>
                                    </div>

                                    <div className="flex-1 space-y-6">
                                        <div className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-[10px] font-black uppercase tracking-widest border ${config.color}`}>
                                            <StatusIcon size={12} />
                                            {config.label}
                                        </div>

                                        <div>
                                            <h3 className="text-xl font-black text-slate-900 dark:text-white tracking-tight mb-1 group-hover:text-blue-600 transition-colors line-clamp-1">
                                                {inv.customer_name}
                                            </h3>
                                            <div className="flex items-center gap-2">
                                                <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest">INV #{inv.id.toString().padStart(5, '0')}</span>
                                                <span className="w-1 h-1 bg-slate-300 rounded-full" />
                                                <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest">{inv.category}</span>
                                            </div>
                                        </div>

                                        <div className="bg-slate-50 dark:bg-slate-800/50 p-4 rounded-2xl">
                                            <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1">Total Receivable</p>
                                            <p className="text-2xl font-black text-slate-900 dark:text-white">₹{inv.total_amount}</p>
                                        </div>
                                    </div>

                                    <div className="mt-8 flex items-center gap-3">
                                        {inv.approval_status === 'pending' ? (
                                            <>
                                                <button 
                                                    onClick={() => handleUpdateStatus(inv.id, 'approved')}
                                                    className="flex-1 py-3.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-2xl text-xs font-black uppercase tracking-widest shadow-lg shadow-emerald-500/20 transition-all active:scale-95"
                                                >
                                                    Approve
                                                </button>
                                                <button 
                                                    onClick={() => handleUpdateStatus(inv.id, 'rejected')}
                                                    className="px-4 py-3.5 bg-white dark:bg-slate-800 border border-slate-100 dark:border-slate-700 text-rose-500 rounded-2xl text-xs font-black uppercase tracking-widest hover:bg-rose-50 transition-all active:scale-95"
                                                >
                                                    Reject
                                                </button>
                                            </>
                                        ) : (
                                            <>
                                                <button 
                                                    onClick={() => handleDownload(inv.id)}
                                                    className="flex-1 flex items-center justify-center gap-2 py-3.5 bg-slate-900 dark:bg-white text-white dark:text-slate-900 rounded-2xl text-xs font-black uppercase tracking-widest shadow-xl transition-all active:scale-95"
                                                >
                                                    <Download size={14} />
                                                    Download PDF
                                                </button>
                                                {inv.approval_status === 'rejected' && (
                                                    <button 
                                                        onClick={() => handleUpdateStatus(inv.id, 'pending')}
                                                        className="px-4 py-3.5 bg-slate-100 dark:bg-slate-800 text-slate-500 rounded-2xl text-xs font-black uppercase tracking-widest hover:text-blue-600 transition-all"
                                                    >
                                                        Review
                                                    </button>
                                                )}
                                            </>
                                        )}
                                    </div>
                                </motion.div>
                            );
                        })
                    )}
                </AnimatePresence>
            </div>
        </div>
    );
};

export default SalesApprovals;
