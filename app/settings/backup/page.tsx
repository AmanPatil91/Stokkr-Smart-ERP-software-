'use client';

import { useState } from 'react';

export default function BackupRestoreSettings() {
    const [downloading, setDownloading] = useState(false);
    const [restoring, setRestoring] = useState(false);
    const [file, setFile] = useState<File | null>(null);

    const [errorMsg, setErrorMsg] = useState('');
    const [successMsg, setSuccessMsg] = useState('');

    const clearMessages = () => {
        setErrorMsg('');
        setSuccessMsg('');
    };

    const handleDownloadBackup = async () => {
        clearMessages();
        setDownloading(true);

        try {
            const response = await fetch('/api/backup');

            if (!response.ok) {
                const errData = await response.json();
                throw new Error(errData.error || 'Backup failed');
            }

            // Create a blob and trigger browser download
            const blob = await response.blob();
            const url = window.URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;

            // Extract filename from the content-disposition header if available, else generate default
            const disposition = response.headers.get('content-disposition');
            let filename = `backup_${new Date().toISOString().split('T')[0].replace(/-/g, '_')}.json`;
            if (disposition && disposition.indexOf('attachment') !== -1) {
                const filenameRegex = /filename[^;=\n]*=((['"]).*?\2|[^;\n]*)/;
                const matches = filenameRegex.exec(disposition);
                if (matches != null && matches[1]) {
                    filename = matches[1].replace(/['"]/g, '');
                }
            }

            a.download = filename;
            document.body.appendChild(a);
            a.click();
            window.URL.revokeObjectURL(url);
            document.body.removeChild(a);

            setSuccessMsg(`Backup downloaded successfully: ${filename}`);
        } catch (err: any) {
            setErrorMsg(err.message);
        } finally {
            setDownloading(false);
        }
    };

    const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        if (e.target.files && e.target.files[0]) {
            setFile(e.target.files[0]);
        }
    };

    const handleRestoreBackup = async () => {
        clearMessages();
        if (!file) {
            setErrorMsg('Please select a backup file first.');
            return;
        }

        if (file.type !== 'application/json' && !file.name.endsWith('.json')) {
            setErrorMsg('Invalid backup file format. Please upload a .json file.');
            return;
        }

        const confirmRestore = window.confirm('Restoring a backup will completely overwrite your current database. This action cannot be undone. Continuation will destroy any data created since the backup.\n\nAre you absolutely sure you want to continue?');

        if (!confirmRestore) return;

        setRestoring(true);

        try {
            // Parse file on client to send as application/json
            const fileText = await file.text();
            let jsonData;
            try {
                jsonData = JSON.parse(fileText);
            } catch (e) {
                throw new Error('Invalid backup file format.');
            }

            const response = await fetch('/api/restore', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(jsonData)
            });

            const responseData = await response.json();

            if (!response.ok) {
                throw new Error(responseData.error || 'Restore failed');
            }

            setSuccessMsg('Database restored successfully from the backup file.');
            setFile(null); // Clear input

        } catch (err: any) {
            setErrorMsg(err.message);
        } finally {
            setRestoring(false);
        }
    };

    return (
        <div className="min-h-screen bg-gray-50 p-6">
            <div className="max-w-4xl mx-auto space-y-6">
                <div>
                    <h1 className="text-3xl font-bold text-gray-900">System Settings</h1>
                    <p className="text-gray-600 mt-1">Manage database backups and system restorations.</p>
                </div>

                {errorMsg && (
                    <div className="p-4 bg-red-50 border border-red-200 text-red-800 rounded-lg">
                        <strong>Error:</strong> {errorMsg}
                    </div>
                )}

                {successMsg && (
                    <div className="p-4 bg-green-50 border border-green-200 text-green-800 rounded-lg">
                        {successMsg}
                    </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">

                    {/* Export / Backup Section */}
                    <div className="bg-white p-6 rounded-lg shadow border border-gray-100 flex flex-col justify-between">
                        <div>
                            <div className="flex items-center gap-3 mb-2">
                                <div className="p-2 bg-blue-50 text-blue-600 rounded-lg">
                                    <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"></path>
                                    </svg>
                                </div>
                                <h2 className="text-xl font-semibold text-gray-900">Backup Database</h2>
                            </div>
                            <p className="text-gray-600 text-sm mb-6">
                                Export all your current users, products, invoices, and accounting entries to a secure local `.json` file. Highly recommended before major updates.
                            </p>
                        </div>
                        <button
                            onClick={handleDownloadBackup}
                            disabled={downloading}
                            className={`w-full py-3 rounded-lg font-medium text-white transition ${downloading ? 'bg-blue-400 cursor-not-allowed' : 'bg-blue-600 hover:bg-blue-700 active:bg-blue-800'}`}
                        >
                            {downloading ? 'Generating Backup File...' : 'Download Backup'}
                        </button>
                    </div>

                    {/* Import / Restore Section */}
                    <div className="bg-white p-6 rounded-lg shadow border border-gray-100 flex flex-col justify-between">
                        <div>
                            <div className="flex items-center gap-3 mb-2">
                                <div className="p-2 bg-red-50 text-red-600 rounded-lg">
                                    <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12"></path>
                                    </svg>
                                </div>
                                <h2 className="text-xl font-semibold text-gray-900">Restore Database</h2>
                            </div>
                            <p className="text-gray-600 text-sm mb-4">
                                Upload a previous `.json` backup file to revert the system. <br />
                                <span className="font-semibold text-red-600">Warning: This will permanently overwrite all existing data.</span>
                            </p>

                            <label className="block text-sm font-medium text-gray-700 mb-2">Select Backup File</label>
                            <input
                                type="file"
                                accept="application/json,.json"
                                onChange={handleFileChange}
                                disabled={restoring}
                                className="w-full text-sm text-gray-500 mb-6 file:mr-4 file:py-2 file:px-4 file:rounded-lg file:border-0 file:text-sm file:font-semibold file:bg-gray-50 file:text-gray-700 hover:file:bg-gray-100"
                            />
                        </div>

                        <button
                            onClick={handleRestoreBackup}
                            disabled={restoring || !file}
                            className={`w-full py-3 rounded-lg font-medium text-white transition ${(restoring || !file) ? 'bg-red-400 cursor-not-allowed' : 'bg-red-600 hover:bg-red-700 active:bg-red-800'}`}
                        >
                            {restoring ? 'Restoring System...' : 'Restore Backup'}
                        </button>
                    </div>

                </div>
            </div>
        </div>
    );
}
