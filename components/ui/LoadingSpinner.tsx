import React from 'react';
import { Loader2 } from 'lucide-react';

export function LoadingSpinner({ 
  message = "Loading...", 
  fullScreen = true 
}: { 
  message?: string;
  fullScreen?: boolean;
}) {
  const content = (
    <div className="flex flex-col items-center justify-center space-y-4 p-8">
      <Loader2 className="w-10 h-10 text-indigo-600 animate-spin" />
      <p className="text-sm font-medium text-slate-500 animate-pulse">{message}</p>
    </div>
  );

  if (fullScreen) {
    return (
      <div className="min-h-screen bg-slate-50/50 flex flex-col items-center justify-center w-full">
        {content}
      </div>
    );
  }

  return (
    <div className="w-full flex justify-center py-12">
      {content}
    </div>
  );
}
