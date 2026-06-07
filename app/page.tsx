'use client';

import Link from 'next/link';
import { useState, useEffect, useRef, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { formatINR } from '@/lib/currency';
import { useAuth } from '@/app/providers/AuthProvider';
import { RoleGuard } from '@/components/RoleGuard';
import GlobalSearch from '@/components/GlobalSearch';
import { Send, Bot, Sparkles, User as UserIcon, Copy, Check, MessageCircle, Zap, BarChart3, Package, TrendingUp, HelpCircle } from 'lucide-react';

// ─── Markdown-like formatting for AI responses (with currency highlighting) ──

function formatMessage(content: string) {
  return content.split('\n').map((line, i) => {
    // Split by bold, italic, AND currency patterns
    const parts = line.split(/(\*\*.*?\*\*|_.*?_|₹[\d,]+\.?\d*)/g);
    return (
      <span key={i} className="block min-h-[1.4em]">
        {parts.map((part, j) => {
          if (part.startsWith('**') && part.endsWith('**')) {
            return <strong key={j} className="font-semibold">{part.slice(2, -2)}</strong>;
          }
          if (part.startsWith('_') && part.endsWith('_')) {
            return <em key={j} className="text-gray-500 text-xs">{part.slice(1, -1)}</em>;
          }
          // Highlight currency values
          if (part.startsWith('₹')) {
            return <span key={j} className="currency-highlight font-semibold">{part}</span>;
          }
          return part;
        })}
      </span>
    );
  });
}

// ─── Typewriter Animation Component ────────────────────────────────────────

function TypewriterText({ content, onComplete }: { content: string; onComplete?: () => void }) {
  const [displayedLength, setDisplayedLength] = useState(0);
  const [isComplete, setIsComplete] = useState(false);
  const intervalRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    setDisplayedLength(0);
    setIsComplete(false);

    // Speed: faster for longer messages
    const speed = content.length > 500 ? 4 : content.length > 200 ? 8 : 15;
    const charsPerTick = content.length > 500 ? 5 : content.length > 200 ? 3 : 1;

    intervalRef.current = setInterval(() => {
      setDisplayedLength(prev => {
        const next = prev + charsPerTick;
        if (next >= content.length) {
          if (intervalRef.current) clearInterval(intervalRef.current);
          setIsComplete(true);
          onComplete?.();
          return content.length;
        }
        return next;
      });
    }, speed);

    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, [content]);

  const visibleContent = content.slice(0, displayedLength);

  return (
    <div className="leading-relaxed ai-response-text">
      {formatMessage(visibleContent)}
      {!isComplete && <span className="typewriter-cursor">|</span>}
    </div>
  );
}

// ─── Time formatter ─────────────────────────────────────────────────────────

function formatTime(date: Date): string {
  return date.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true });
}

// ─── Quick-start suggestion categories ──────────────────────────────────────

const QUICK_START_CATEGORIES = [
  {
    icon: <BarChart3 size={18} />,
    label: 'Sales',
    color: 'text-emerald-600 bg-emerald-50 border-emerald-200',
    queries: ['Total sales', 'Sales in January', 'Monthly breakdown'],
  },
  {
    icon: <Package size={18} />,
    label: 'Stock',
    color: 'text-orange-600 bg-orange-50 border-orange-200',
    queries: ['Low stock items', 'Expiring products', 'Stock check'],
  },
  {
    icon: <TrendingUp size={18} />,
    label: 'Analytics',
    color: 'text-indigo-600 bg-indigo-50 border-indigo-200',
    queries: ['Top 5 products', 'Profit analysis', 'Top customers'],
  },
  {
    icon: <HelpCircle size={18} />,
    label: 'More',
    color: 'text-purple-600 bg-purple-50 border-purple-200',
    queries: ['Business summary', 'Predict next month', 'Help'],
  },
];

// ─── Copy to Clipboard Button ───────────────────────────────────────────────

function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // fallback
    }
  };

  return (
    <button
      onClick={handleCopy}
      className="opacity-0 group-hover:opacity-100 transition-opacity absolute -top-2 -right-2 p-1.5 rounded-lg bg-white border border-gray-200 shadow-sm hover:bg-gray-50"
      title="Copy response"
    >
      {copied ? <Check size={12} className="text-green-500" /> : <Copy size={12} className="text-gray-400" />}
    </button>
  );
}

// ─── Main Page Component ────────────────────────────────────────────────────

export default function HomePage() {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();

  useEffect(() => {
    if (!authLoading && !user) {
      router.replace('/login');
    }
  }, [user, authLoading, router]);

  const [chatHistory, setChatHistory] = useState<{ role: 'user' | 'ai'; content: string; time: Date; suggestions?: string[]; animated?: boolean }[]>([]);
  const [loading, setLoading] = useState(false);
  const [question, setQuestion] = useState('');
  const [mounted, setMounted] = useState(false);
  const [activeSuggestions, setActiveSuggestions] = useState<string[]>([]);
  const chatEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  // Auto-scroll to latest message
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chatHistory, loading]);

  const askAI = async (q: string) => {
    if (!q.trim()) return;

    const userMessage = { role: 'user' as const, content: q, time: new Date() };
    setChatHistory(prev => [...prev, userMessage]);
    setQuestion('');
    setActiveSuggestions([]);
    setLoading(true);

    try {
      const res = await fetch('/api/chatbot', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: q })
      });

      const data = await res.json();
      const reply = data.reply || 'I received an unexpected response format.';
      const suggestions = data.suggestions || [];

      setChatHistory(prev => [...prev, { role: 'ai' as const, content: reply, time: new Date(), suggestions, animated: false }]);
      setActiveSuggestions(suggestions);
    } catch (err: any) {
      console.error('HomePage: AI Error', err);
      const errMsg = err?.message || 'Unknown error';
      setChatHistory(prev => [...prev, { role: 'ai' as const, content: `Failed to fetch insights: ${errMsg}. Please try again.`, time: new Date() }]);
      setActiveSuggestions([]);
    } finally {
      setLoading(false);
      inputRef.current?.focus();
    }
  };

  const handleSuggestionClick = (suggestion: string) => {
    askAI(suggestion);
  };

  const modules = [
    { href: '/parties', label: 'Manage Parties', icon: '👥', desc: 'Customers & Suppliers', allowedRoles: ['admin', 'manager', 'sales'] },
    { href: '/sales/new', label: 'Create Sales Invoice', icon: '📋', desc: 'New Invoice', allowedRoles: ['admin', 'sales'] },
    { href: '/invoices', label: 'All Invoices', icon: '📄', desc: 'View & Filter Invoices', allowedRoles: ['admin', 'manager', 'sales', 'accountant'] },
    { href: '/transactions/sales', label: 'Sales History', icon: '🛒', desc: 'View Sales Items', allowedRoles: ['admin', 'manager', 'sales', 'accountant'] },
    { href: '/transactions/purchases', label: 'Purchase History', icon: '📥', desc: 'View Purchase Items', allowedRoles: ['admin', 'manager', 'accountant'] },
    { href: '/inventory', label: 'Manage Inventory', icon: '📦', desc: 'Stock & Products', allowedRoles: ['admin', 'manager'] },
    { href: '/accounts-receivable', label: 'Accounts Receivable', icon: '💰', desc: 'Customer Payments', allowedRoles: ['admin', 'accountant'] },
    { href: '/accounts-payable', label: 'Accounts Payable', icon: '💳', desc: 'Supplier Payments', allowedRoles: ['admin', 'accountant'] },
    { href: '/expenses', label: 'Track Expenses', icon: '💸', desc: 'Expense Management', allowedRoles: ['admin', 'manager', 'accountant'] },
    { href: '/import', label: 'Data Import', icon: '🚀', desc: 'Upload Sales/Purchase data', allowedRoles: ['admin'] },
    { href: '/dashboard', label: 'View Dashboard', icon: '📊', desc: 'Analytics', allowedRoles: ['admin', 'manager', 'accountant'] },
    { href: '/settings/backup', label: 'System Settings', icon: '⚙️', desc: 'Backup & Restore Database', allowedRoles: ['admin'] },
  ];

  if (authLoading) {
    return <div className="min-h-screen bg-gray-50 flex items-center justify-center">Loading...</div>;
  }

  if (!user) {
    return <div className="min-h-screen bg-gray-50 flex items-center justify-center">Redirecting to login...</div>;
  }

  return (
    <div className="min-h-screen bg-gray-50 p-8">
      <div className="max-w-6xl mx-auto">
        {/* Header */}
        <div className="flex flex-col md:flex-row md:items-center justify-between mb-12 gap-6 relative z-[60]">
          <div>
            <h1 className="text-3xl font-bold text-gray-900">Welcome to your ERP</h1>
            <p className="text-gray-600 mt-2">Manage your business operations efficiently</p>
          </div>
          <div className="w-full md:w-1/2">
            <GlobalSearch />
          </div>
        </div>

        {/* AI Chatbot Section */}
        {mounted && (
          <div className="mb-12">
            <h2 className="text-2xl font-bold text-gray-900 mb-6 flex items-center gap-2">
              <Sparkles className="text-indigo-500" size={24} /> AI Business Assistant
            </h2>
            <div className="grid grid-cols-1 gap-6">
              <div className="glass-card rounded-2xl shadow-lg overflow-hidden flex flex-col h-[650px]">

                {/* Chat Header — Gradient */}
                <div className="chat-header-gradient px-6 py-4 flex items-center gap-4">
                  <div className="w-11 h-11 bg-white/20 backdrop-blur-sm rounded-full flex items-center justify-center shrink-0 border border-white/30">
                    <Bot size={24} className="text-white" />
                  </div>
                  <div className="flex-1">
                    <h2 className="text-lg font-bold text-white">Stokkr AI Assistant</h2>
                    <div className="flex items-center gap-1.5">
                      <span className="w-2 h-2 bg-green-300 rounded-full animate-pulse"></span>
                      <p className="text-xs text-indigo-100">Online • Powered by Stokkr GenAI</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1 text-indigo-200">
                    <Zap size={14} />
                    <span className="text-xs font-medium">GenAI</span>
                  </div>
                </div>

                {/* Chat Messages Area */}
                <div className="flex-1 flex flex-col min-h-0 bg-gradient-to-b from-slate-50 to-white overflow-hidden">
                  <div className="flex-1 overflow-y-auto p-5 space-y-4 chat-scrollbar">

                    {/* Welcome Screen */}
                    {chatHistory.length === 0 ? (
                      <div className="h-full flex flex-col items-center justify-center text-center p-6 chat-welcome">
                        {/* Bot Avatar */}
                        <div className="w-16 h-16 bg-indigo-100 rounded-2xl flex items-center justify-center mb-4 shadow-sm border border-indigo-200">
                          <MessageCircle size={32} className="text-indigo-500" />
                        </div>
                        <h3 className="text-lg font-bold text-gray-800 mb-1">How can I help you today?</h3>
                        <p className="text-gray-400 text-sm mb-6 max-w-sm">
                          Ask me anything about your business data — sales, stock, profits, and more. All computed locally.
                        </p>

                        {/* Quick-start Categories */}
                        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 w-full max-w-2xl">
                          {QUICK_START_CATEGORIES.map((cat) => (
                            <div key={cat.label} className="space-y-2">
                              <div className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold ${cat.color}`}>
                                {cat.icon}
                                {cat.label}
                              </div>
                              <div className="space-y-1.5">
                                {cat.queries.map((q) => (
                                  <button
                                    key={q}
                                    onClick={() => askAI(q)}
                                    className="chat-suggestion w-full text-left px-3 py-2 text-xs text-gray-600 bg-white border border-gray-150 rounded-lg hover:bg-indigo-50 hover:text-indigo-700 hover:border-indigo-200 transition-all duration-200 shadow-sm"
                                  >
                                    {q}
                                  </button>
                                ))}
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    ) : (
                      <>
                        {chatHistory.map((msg, i) => (
                          <div
                            key={i}
                            className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'} ${msg.role === 'user' ? 'chat-msg-user' : 'chat-msg-ai'}`}
                          >
                            {/* AI Avatar */}
                            {msg.role === 'ai' && (
                              <div className="w-8 h-8 rounded-full bg-indigo-100 flex items-center justify-center mr-2.5 shrink-0 self-end mb-5 border border-indigo-200">
                                <Bot size={16} className="text-indigo-600" />
                              </div>
                            )}

                            {/* Message Bubble */}
                            <div className="flex flex-col max-w-[75%]">
                              <div
                                className={`group relative rounded-2xl px-5 py-3 text-sm shadow-sm ${msg.role === 'user'
                                  ? 'bg-indigo-600 text-white rounded-br-sm'
                                  : 'bg-white text-gray-800 border border-gray-200/80 rounded-bl-sm'
                                  }`}
                              >
                                {msg.role === 'ai' && <CopyButton text={msg.content} />}
                                {msg.role === 'ai' ? (
                                  msg.animated ? (
                                    <div className="leading-relaxed ai-response-text">{formatMessage(msg.content)}</div>
                                  ) : (
                                    <TypewriterText
                                      content={msg.content}
                                      onComplete={() => {
                                        setChatHistory(prev =>
                                          prev.map((m, idx) => idx === i ? { ...m, animated: true } : m)
                                        );
                                      }}
                                    />
                                  )
                                ) : (
                                  <div className="leading-relaxed">{msg.content}</div>
                                )}
                              </div>
                              {/* Timestamp */}
                              <span className={`text-[10px] mt-1 px-1 ${msg.role === 'user' ? 'text-gray-400 text-right' : 'text-gray-400'}`}>
                                {formatTime(msg.time)}
                              </span>
                            </div>

                            {/* User Avatar */}
                            {msg.role === 'user' && (
                              <div className="w-8 h-8 rounded-full bg-slate-200 flex items-center justify-center ml-2.5 shrink-0 self-end mb-5 border border-slate-300">
                                <UserIcon size={16} className="text-slate-600" />
                              </div>
                            )}
                          </div>
                        ))}

                        {/* Typing Indicator */}
                        {loading && (
                          <div className="flex justify-start chat-msg-ai">
                            <div className="w-8 h-8 rounded-full bg-indigo-100 flex items-center justify-center mr-2.5 shrink-0 self-end mb-1 border border-indigo-200">
                              <Bot size={16} className="text-indigo-600" />
                            </div>
                            <div className="bg-white border border-gray-200 rounded-2xl rounded-bl-sm px-5 py-3 shadow-sm">
                              <div className="flex items-center gap-1.5">
                                <span className="w-2 h-2 bg-indigo-400 rounded-full chat-typing-dot"></span>
                                <span className="w-2 h-2 bg-indigo-400 rounded-full chat-typing-dot"></span>
                                <span className="w-2 h-2 bg-indigo-400 rounded-full chat-typing-dot"></span>
                              </div>
                            </div>
                          </div>
                        )}
                      </>
                    )}
                    <div ref={chatEndRef} />
                  </div>

                  {/* Suggestion Chips */}
                  {activeSuggestions.length > 0 && !loading && chatHistory.length > 0 && (
                    <div className="px-5 py-2 border-t border-gray-100 bg-gray-50/50">
                      <div className="flex flex-wrap gap-2">
                        {activeSuggestions.map((s) => (
                          <button
                            key={s}
                            onClick={() => handleSuggestionClick(s)}
                            className="chat-suggestion px-3 py-1.5 text-xs font-medium text-indigo-600 bg-white border border-indigo-200 rounded-full hover:bg-indigo-50 hover:border-indigo-300 transition-all duration-200 shadow-sm"
                          >
                            {s}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Input Area */}
                  <div className="bg-white border-t border-gray-200 p-4">
                    <div className="flex gap-3 relative">
                      <input
                        ref={inputRef}
                        type="text"
                        id="chatbot-input"
                        value={question}
                        onChange={(e) => setQuestion(e.target.value)}
                        onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); askAI(question); } }}
                        placeholder="Ask about sales, stock, profits, or anything..."
                        className="flex-1 p-4 pr-14 bg-slate-50 border border-slate-200 rounded-full text-sm focus:ring-2 focus:ring-indigo-400 focus:border-indigo-300 focus:bg-white outline-none transition-all shadow-inner chat-input-glow"
                      />
                      <button
                        id="chatbot-send-btn"
                        onClick={() => askAI(question)}
                        disabled={loading || !question.trim()}
                        className="bg-indigo-600 text-white w-12 h-12 rounded-full flex items-center justify-center disabled:bg-gray-300 disabled:cursor-not-allowed hover:bg-indigo-700 active:scale-95 transition-all shadow-md shrink-0 absolute right-1 top-1/2 -translate-y-1/2"
                      >
                        <Send size={18} className={loading || !question.trim() ? 'text-gray-100' : 'text-white ml-0.5'} />
                      </button>
                    </div>
                    <p className="text-center text-[10px] text-gray-400 mt-2">
                      Press Enter to send • Powered by Stokkr GenAI (DistilGPT-2)
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Modules Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          {modules.map((module) => (
            <RoleGuard key={module.href} allowedRoles={module.allowedRoles}>
              <Link
                href={module.href}
                className="bg-white p-6 rounded-lg shadow-sm hover:shadow-md transition-shadow border border-gray-100 hover:border-gray-200 cursor-pointer block h-full"
              >
                <div className="text-3xl mb-3">{module.icon}</div>
                <h3 className="font-semibold text-gray-900 text-lg">{module.label}</h3>
                <p className="text-gray-500 text-sm mt-1">{module.desc}</p>
              </Link>
            </RoleGuard>
          ))}
        </div>
      </div>
    </div>
  );
}
