import React from 'react';
import { AlertCircle } from 'lucide-react';

export function ErrorMessage({ 
  title = "Something went wrong", 
  message 
}: { 
  title?: string;
  message: string;
}) {
  return (
    <div className="w-full bg-red-50 rounded-xl border border-red-200 p-4 flex gap-3 items-start my-4">
      <AlertCircle className="text-red-600 shrink-0 mt-0.5" size={20} />
      <div>
        <h3 className="text-sm font-bold text-red-900">{title}</h3>
        <p className="text-sm text-red-700 mt-1 leading-relaxed">{message}</p>
      </div>
    </div>
  );
}
