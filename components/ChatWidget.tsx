'use client';

import { useState, useEffect, useRef } from 'react';
import { Send, Bot, X, Sparkles, User as UserIcon, Maximize2, Minimize2, MessageCircle, BarChart3, Package, TrendingUp, HelpCircle } from 'lucide-react';
import { useAuth } from '@/app/providers/AuthProvider';

function formatMessage(content: string) {
  return content.split('\n').map((line, i) => {
    const parts = line.split(/(\*\*.*?\*\*|_.*?_|₹[\d,]+\.?\d*)/g);
    return (
      <span key={i} className="block min-h-[1.4em]">
        {parts.map((part, j) => {
          if (part.startsWith('**') && part.endsWith('**')) {
            return <strong key={j} className="font-semibold">{part.slice(2, -2)}</strong>;
          }
          if (part.startsWith('_') && part.endsWith('_')) {
            return <em key={j} className="text-slate-500 text-xs">{part.slice(1, -1)}</em>;
          }
          if (part.startsWith('₹') || part.startsWith('Rs')) {
            return <span key={j} className="text-emerald-700 bg-emerald-50 px-1 py-0.5 rounded font-semibold">{part}</span>;
          }
          return part;
        })}
      </span>
    );
  });
}

function TypewriterText({ content, onComplete }: { content: string; onComplete?: () => void }) {
  const [displayedLength, setDisplayedLength] = useState(0);
  const [isComplete, setIsComplete] = useState(false);
  const intervalRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    setDisplayedLength(0);
    setIsComplete(false);

    const speed = content.length > 500 ? 5 : content.length > 200 ? 10 : 20;
    const charsPerTick = content.length > 500 ? 4 : content.length > 200 ? 2 : 1;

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
  }, [content, onComplete]);

  const visibleContent = content.slice(0, displayedLength);

  return (
    <div className="leading-relaxed text-sm">
      {formatMessage(visibleContent)}
      {!isComplete && <span className="inline-block w-1.5 h-3.5 ml-1 bg-indigo-400 animate-pulse align-middle"></span>}
    </div>
  );
}

export function ChatWidget() {
  const { user } = useAuth();
  const [isOpen, setIsOpen] = useState(false);
  const [isExpanded, setIsExpanded] = useState(false);
  const [loading, setLoading] = useState(false);
  const [question, setQuestion] = useState('');
  const [chatHistory, setChatHistory] = useState<{ role: 'user' | 'ai'; content: string; suggestions?: string[]; animated?: boolean }[]>([]);
  const [activeSuggestions, setActiveSuggestions] = useState<string[]>([]);
  
  const chatEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // Auto-scroll inside widget
  useEffect(() => {
    if (chatEndRef.current) {
      chatEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [chatHistory, loading, isOpen]);

  // Focus input when opened
  useEffect(() => {
    if (isOpen) {
      setTimeout(() => inputRef.current?.focus(), 100);
    }
  }, [isOpen]);

  if (!user) return null;

  const askAI = async (q: string) => {
    if (!q.trim()) return;

    setChatHistory(prev => [...prev, { role: 'user', content: q }]);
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

      setChatHistory(prev => [...prev, { role: 'ai', content: reply, suggestions, animated: false }]);
      setActiveSuggestions(suggestions);
    } catch (err: any) {
      console.error('ChatWidget AI Error:', err);
      // Surface actual errors instead of just "Failed to fetch insights"
      const errMsg = err?.message || 'Unknown error';
      setChatHistory(prev => [...prev, { role: 'ai', content: `Failed to fetch insights: ${errMsg}. Please try again.` }]);
      setActiveSuggestions([]);
    } finally {
      setLoading(false);
      setTimeout(() => inputRef.current?.focus(), 50);
    }
  };

  const handleSuggestionClick = (s: string) => askAI(s);

  return (
    <>
      <div className="fixed bottom-6 right-6 z-[9999] flex flex-col items-end">
        {/* Chatbot Window */}
        <div 
          className={`transition-all duration-300 ease-in-out origin-bottom-right rounded-2xl shadow-2xl flex flex-col overflow-hidden bg-white border border-slate-200/50 backdrop-blur-sm
            ${isOpen ? 'scale-100 opacity-100 mb-4' : 'scale-0 opacity-0 h-0 w-0 mb-0 pointer-events-none'}
            ${isExpanded ? 'w-[80vw] h-[80vh] max-w-4xl max-h-[800px]' : 'w-[380px] h-[600px] max-h-[calc(100vh-120px)]'}`}
        >
          {/* Header */}
          <div className="bg-gradient-to-r from-indigo-600 to-indigo-800 px-4 py-3 flex items-center justify-between shrink-0 shadow-sm relative overflow-hidden">
            <div className="absolute inset-0 bg-white/5 bg-[url('https://www.transparenttextures.com/patterns/cubes.png')] opacity-20"></div>
            <div className="flex items-center gap-3 relative z-10">
              <div className="w-10 h-10 rounded-full bg-white/20 flex items-center justify-center border border-white/20 backdrop-blur-md">
                <Bot size={22} className="text-white" />
              </div>
              <div>
                <h3 className="font-bold text-white text-sm">Stokkr AI</h3>
                <div className="flex items-center gap-1.5">
                  <div className="w-1.5 h-1.5 bg-green-400 rounded-full animate-pulse"></div>
                  <span className="text-xs text-indigo-100 font-medium tracking-wide">Online</span>
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2 relative z-10">
              <button 
                onClick={() => setIsExpanded(!isExpanded)}
                className="p-1.5 rounded-lg text-indigo-100 hover:text-white hover:bg-white/20 transition-colors"
                title={isExpanded ? "Collapse" : "Expand"}
              >
                {isExpanded ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
              </button>
              <button 
                onClick={() => setIsOpen(false)}
                className="p-1.5 rounded-lg text-indigo-100 hover:text-white hover:bg-white/20 transition-colors"
                title="Close"
              >
                <X size={18} />
              </button>
            </div>
          </div>

          {/* Messages Area */}
          <div className="flex-1 overflow-y-auto bg-slate-50/50 p-4 space-y-4">
            {chatHistory.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center px-4">
                <div className="w-16 h-16 bg-indigo-100/50 rounded-2xl flex items-center justify-center mb-4 text-indigo-500 shadow-sm ring-1 ring-indigo-200">
                  <Sparkles size={32} />
                </div>
                <h4 className="font-bold text-slate-800 mb-1 text-lg">Hello, {user.email?.split('@')[0]}!</h4>
                <p className="text-sm text-slate-500 mb-6 max-w-[240px]">
                  I am your AI assistant. Ask me anything about your ERP data, sales, or profits.
                </p>
                
                <div className="w-full space-y-2">
                  <div className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2 text-left px-1">Ask me about:</div>
                  <button onClick={() => askAI("What are my total sales?")} className="w-full flex items-center gap-3 p-3 text-sm text-slate-600 bg-white border border-slate-200 rounded-xl hover:border-indigo-300 hover:shadow-md transition-all group">
                    <BarChart3 className="text-emerald-500 group-hover:scale-110 transition-transform" size={18} />
                    Total Sales & Revenue
                  </button>
                  <button onClick={() => askAI("Top selling products")} className="w-full flex items-center gap-3 p-3 text-sm text-slate-600 bg-white border border-slate-200 rounded-xl hover:border-indigo-300 hover:shadow-md transition-all group">
                    <Package className="text-orange-500 group-hover:scale-110 transition-transform" size={18} />
                    Top Selling Products
                  </button>
                  <button onClick={() => askAI("Profit analysis")} className="w-full flex items-center gap-3 p-3 text-sm text-slate-600 bg-white border border-slate-200 rounded-xl hover:border-indigo-300 hover:shadow-md transition-all group">
                    <TrendingUp className="text-indigo-500 group-hover:scale-110 transition-transform" size={18} />
                    Profit Margin Analysis
                  </button>
                </div>
              </div>
            ) : (
              <>
                {chatHistory.map((msg, idx) => (
                  <div key={idx} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                    {msg.role === 'ai' && (
                      <div className="w-7 h-7 rounded-full bg-gradient-to-br from-indigo-500 to-indigo-700 flex items-center justify-center shrink-0 mr-2 mt-auto mb-1 shadow-sm border border-indigo-200/50">
                        <Bot size={14} className="text-white" />
                      </div>
                    )}
                    
                    <div className={`max-w-[85%] px-4 py-3 text-sm shadow-sm
                      ${msg.role === 'user' 
                        ? 'bg-indigo-600 text-white rounded-2xl rounded-br-sm' 
                        : 'bg-white text-slate-800 rounded-2xl rounded-bl-sm border border-slate-200'}`}
                    >
                      {msg.role === 'ai' ? (
                        msg.animated ? (
                           <div className="leading-relaxed">{formatMessage(msg.content)}</div>
                        ) : (
                          <TypewriterText 
                            content={msg.content} 
                            onComplete={() => setChatHistory(prev => prev.map((m, i) => i === idx ? { ...m, animated: true } : m))}
                          />
                        )
                      ) : (
                        <div className="leading-relaxed">{msg.content}</div>
                      )}
                    </div>
                  </div>
                ))}

                {loading && (
                  <div className="flex justify-start">
                    <div className="w-7 h-7 rounded-full bg-gradient-to-br from-indigo-500 to-indigo-700 flex items-center justify-center shrink-0 mr-2 mt-auto mb-1 shadow-sm">
                      <Bot size={14} className="text-white" />
                    </div>
                    <div className="bg-white border border-slate-200 rounded-2xl rounded-bl-sm px-4 py-3 shadow-sm flex items-center gap-1.5 h-[44px]">
                      <span className="w-1.5 h-1.5 bg-indigo-400 rounded-full animate-bounce [animation-delay:-0.3s]"></span>
                      <span className="w-1.5 h-1.5 bg-indigo-400 rounded-full animate-bounce [animation-delay:-0.15s]"></span>
                      <span className="w-1.5 h-1.5 bg-indigo-400 rounded-full animate-bounce"></span>
                    </div>
                  </div>
                )}
                <div ref={chatEndRef} className="h-1" />
              </>
            )}
          </div>

          {/* Suggestions Layer */}
          {activeSuggestions.length > 0 && !loading && (
            <div className="px-3 pb-2 pt-1 bg-slate-50/50 overflow-x-auto whitespace-nowrap scrollbar-hide border-t border-slate-100 flex gap-2">
              {activeSuggestions.map((s) => (
                <button
                  key={s}
                  onClick={() => handleSuggestionClick(s)}
                  className="inline-block px-3 py-1.5 text-[11px] font-medium text-indigo-700 bg-indigo-50 border border-indigo-200 rounded-full hover:bg-indigo-100 hover:border-indigo-300 transition-colors shadow-sm"
                >
                  {s}
                </button>
              ))}
            </div>
          )}

          {/* Input Area */}
          <div className="p-3 bg-white border-t border-slate-200 shrink-0">
            <div className="relative flex items-center">
              <input
                ref={inputRef}
                type="text"
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') askAI(question); }}
                placeholder="Ask about your business..."
                className="w-full bg-slate-100 border-none rounded-full pl-4 pr-12 py-3 text-sm focus:ring-2 focus:ring-indigo-500 focus:bg-white transition-all shadow-inner outline-none"
              />
              <button
                onClick={() => askAI(question)}
                disabled={loading || !question.trim()}
                className="absolute right-1 w-10 h-10 rounded-full bg-indigo-600 text-white flex items-center justify-center hover:bg-indigo-700 disabled:bg-slate-300 disabled:text-slate-500 transition-all shadow-sm group"
              >
                <Send size={16} className="ml-0.5 group-hover:translate-x-0.5 transition-transform" />
              </button>
            </div>
            <div className="text-center mt-2">
              <span className="text-[9px] text-slate-400 tracking-wider uppercase font-medium">Powered by local GenAI</span>
            </div>
          </div>
        </div>

        {/* Floating Action Button */}
        <button
          onClick={() => setIsOpen(!isOpen)}
          className={`w-14 h-14 rounded-full flex items-center justify-center shadow-2xl transition-all duration-300 hover:scale-110 active:scale-95 focus:outline-none focus:ring-4 focus:ring-indigo-500/30 z-50 overflow-hidden relative group
            ${isOpen ? 'bg-slate-800 rotate-90' : 'bg-gradient-to-tr from-indigo-600 to-indigo-500'}`}
        >
          {/* Shine effect */}
          {!isOpen && <div className="absolute inset-0 -translate-x-[150%] skew-x-[30deg] bg-white/20 w-1/2 h-full group-hover:animate-shine z-10" />}
          
          <div className={`absolute transition-all duration-300 transform ${isOpen ? 'scale-0 rotate-180 opacity-0' : 'scale-100 rotate-0 opacity-100'}`}>
            <MessageCircle size={26} className="text-white fill-white/20" />
            <span className="absolute -top-1 -right-1 w-3 h-3 bg-red-500 rounded-full border-2 border-indigo-600 group-hover:animate-ping" />
          </div>
          
          <div className={`absolute transition-all duration-300 transform ${isOpen ? 'scale-100 rotate-0 opacity-100' : 'scale-0 -rotate-180 opacity-0'}`}>
            <X size={26} className="text-white" />
          </div>
        </button>
      </div>

      <style jsx global>{`
        @keyframes shine {
          100% { transform: translateX(200%) skewX(30deg); }
        }
        .animate-shine {
          animation: shine 1.5s infinite;
        }
        .scrollbar-hide::-webkit-scrollbar {
          display: none;
        }
      `}</style>
    </>
  );
}
