'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { 
  BarChart3, 
  Package, 
  ShoppingCart, 
  ShoppingBag, 
  FileText, 
  MessageSquare, 
  Truck, 
  Settings, 
  ChevronLeft, 
  ChevronRight,
  Menu,
  ClipboardList
} from 'lucide-react';
import { useAuth } from '@/app/providers/AuthProvider';

const NAV_ITEMS = [
  { href: '/dashboard', label: 'Dashboard', icon: BarChart3 },
  { href: '/inventory', label: 'Inventory', icon: Package },
  { href: '/transactions/sales', label: 'Sales', icon: ShoppingCart },
  { href: '/transactions/purchases', label: 'Purchases', icon: ShoppingBag },
  { href: '/reports/profit-loss', label: 'Reports', icon: FileText },
  { href: '/', label: 'Chatbot', icon: MessageSquare },
  { href: '/delivery-tracking', label: 'Delivery Tracking', icon: Truck },
  { href: '/audit-logs', label: 'Audit Logs', icon: ClipboardList },
  { href: '/settings/backup', label: 'Settings', icon: Settings },
];

export function Sidebar({ 
  collapsed, 
  setCollapsed,
  mobileOpen,
  setMobileOpen
}: { 
  collapsed: boolean; 
  setCollapsed: (v: boolean) => void;
  mobileOpen: boolean;
  setMobileOpen: (v: boolean) => void;
}) {
  const pathname = usePathname();
  const { user } = useAuth();

  // If no user is present, don't show the sidebar
  if (!user) return null;

  return (
    <>
      {/* Mobile Drawer Overlay */}
      {mobileOpen && (
        <div 
          className="fixed inset-0 bg-slate-900/50 z-40 lg:hidden backdrop-blur-sm"
          onClick={() => setMobileOpen(false)}
        />
      )}

      {/* Sidebar Container */}
      <aside 
        className={`fixed inset-y-0 left-0 z-50 flex flex-col bg-white text-slate-600 transition-all duration-300 ease-in-out
          ${collapsed ? 'w-20' : 'w-64'} 
          ${mobileOpen ? 'translate-x-0' : '-translate-x-full'} 
          lg:translate-x-0 lg:static lg:h-screen shadow-sm border-r border-slate-200`}
      >
        {/* Logo & Toggle Header */}
        <div className="flex h-16 items-center justify-between px-4 border-b border-slate-100 bg-white">
          {!collapsed && (
            <span className="text-xl font-bold text-indigo-700">
              Stokkr
            </span>
          )}
          {collapsed && (
            <span className="text-xl font-bold text-indigo-700 mx-auto">S</span>
          )}
          <button 
            onClick={() => setCollapsed(!collapsed)}
            className="hidden lg:flex items-center justify-center w-8 h-8 rounded-md text-slate-400 hover:text-slate-800 hover:bg-slate-100 transition-colors"
          >
            {collapsed ? <ChevronRight size={18} /> : <ChevronLeft size={18} />}
          </button>
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 overflow-y-auto py-4 px-3 space-y-1">
          {NAV_ITEMS.map((item) => {
            // Role Based Access Check for Audit Logs
            if (item.href === '/audit-logs' && user?.role === 'sales') return null;

            const isActive = pathname === item.href || pathname.startsWith(`${item.href}/`);
            const Icon = item.icon;
            return (
               <Link 
                key={item.href} 
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className={`flex items-center gap-3 px-3 py-2.5 rounded-lg transition-all duration-200 group
                  ${isActive 
                    ? 'bg-indigo-50 text-indigo-700 font-semibold shadow-sm border border-indigo-100/50' 
                    : 'text-slate-600 hover:bg-slate-50 hover:text-indigo-600 font-medium'
                  }`}
                title={collapsed ? item.label : undefined}
              >
                <Icon 
                  size={20} 
                  className={`shrink-0 transition-colors ${isActive ? 'text-indigo-600' : 'text-slate-400 group-hover:text-indigo-500'}`} 
                />
                {!collapsed && (
                  <span className={`truncate ${isActive ? 'text-indigo-700' : ''}`}>
                    {item.label}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>

        {/* User Footer */}
        <div className={`p-4 border-t border-slate-100 bg-slate-50/50 flex items-center ${collapsed ? 'justify-center' : 'gap-3'}`}>
          <div className="w-9 h-9 rounded-full bg-indigo-100 flex items-center justify-center shrink-0 font-bold text-indigo-700 shadow-sm border border-indigo-200">
            {user?.email?.[0].toUpperCase() || 'U'}
          </div>
          {!collapsed && (
            <div className="flex-1 min-w-0">
              <p className="text-sm font-bold text-slate-800 truncate">{user?.email}</p>
              <p className="text-xs font-medium text-slate-500 truncate">{user?.role || 'Admin User'}</p>
            </div>
          )}
        </div>
      </aside>
    </>
  );
}
