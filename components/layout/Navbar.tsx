'use client';

import React from 'react';
import { Menu, Bell, Search, User } from 'lucide-react';
import GlobalSearch from '../GlobalSearch';
import { useAuth } from '@/app/providers/AuthProvider';

export function Navbar({ 
  setMobileOpen 
}: { 
  setMobileOpen: (v: boolean) => void;
}) {
  const { user } = useAuth();
  if (!user) return null;

  return (
    <header className="sticky top-0 z-30 flex h-16 shrink-0 items-center justify-between border-b border-gray-200 bg-white px-4 sm:px-6 shadow-sm">
      {/* Mobile Menu & Search */}
      <div className="flex flex-1 items-center gap-4">
        <button
          onClick={() => setMobileOpen(true)}
          className="lg:hidden p-2 text-gray-500 hover:text-gray-900 rounded-md hover:bg-gray-100 transition-colors"
        >
          <Menu size={24} />
        </button>
        <div className="hidden lg:block w-full max-w-md">
          <GlobalSearch />
        </div>
      </div>

      {/* Right side items */}
      <div className="flex items-center gap-4">
        {/* Notifications */}
        <button className="relative p-2 text-gray-400 hover:text-gray-600 rounded-full hover:bg-gray-100 transition-colors">
          <Bell size={20} />
          <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-red-500 border border-white"></span>
        </button>

        {/* Profile Dropdown */}
        <div className="flex items-center gap-2 border-l border-gray-200 pl-4">
          <div className="hidden md:flex flex-col items-end">
            <span className="text-sm font-medium text-gray-900">{user?.email?.split('@')[0]}</span>
            <span className="text-xs text-gray-500 uppercase">{user?.role || 'Role'}</span>
          </div>
          <button className="flex h-8 w-8 items-center justify-center rounded-full bg-indigo-100 text-indigo-700 ring-2 ring-white">
            <User size={16} />
          </button>
        </div>
      </div>
    </header>
  );
}
