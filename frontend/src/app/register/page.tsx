'use client';

import { useState } from 'react';
import Link from 'next/link';
import Alert from '@/components/Alert';
import type { AuthResponse } from '@/types/api';
import { apiFetch, errorMessage } from '@/utils/api';
import { login } from '@/utils/auth';

export default function RegisterPage() {
    const [businessName, setBusinessName] = useState('');
    const [fullName, setFullName] = useState('');
    const [email, setEmail] = useState('');
    const [username, setUsername] = useState('');
    const [password, setPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(false);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();

        if (password !== confirmPassword) {
            setError('Konfirmasi password tidak sama');
            return;
        }

        setLoading(true);
        setError('');

        try {
            login(await apiFetch<AuthResponse>('/auth/register', {
                method: 'POST',
                json: { businessName, fullName, email, username, password },
            }));
            // Tombol tetap terkunci sampai halaman berpindah.
            window.location.href = '/';
        } catch (err) {
            setError(errorMessage(err));
            setLoading(false);
        }
    };

    return (
        <div className="bg-[#f8f6f6] min-h-screen font-sans text-slate-900 flex items-center justify-center">
            {/* Inject Google Fonts */}
            <style jsx global>{`
                @import url('https://fonts.googleapis.com/css2?family=Public+Sans:wght@400;500;600;700;900&display=swap');
                body { font-family: 'Public Sans', sans-serif; }
            `}</style>

            <div className="flex min-h-screen w-full flex-col lg:flex-row">
                {/* Left Side: Branding / Illustration */}
                <div className="hidden lg:flex lg:w-1/2 flex-col justify-between p-12 bg-blue-600 relative overflow-hidden">
                    <div className="absolute inset-0 opacity-10 pointer-events-none">
                        <svg height="100%" width="100%" xmlns="http://www.w3.org/2000/svg">
                            <defs>
                                <pattern height="40" id="grid" patternUnits="userSpaceOnUse" width="40">
                                    <path d="M 40 0 L 0 0 0 40" fill="none" stroke="white" strokeWidth="1"></path>
                                </pattern>
                            </defs>
                            <rect fill="url(#grid)" height="100%" width="100%"></rect>
                        </svg>
                    </div>
                    {/* Logo */}
                    <div className="relative z-10 flex items-center gap-3">
                        <div className="bg-white/20 p-2 rounded-xl backdrop-blur-md">
                            <svg className="w-8 h-8 text-white" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                                <path d="M9 7h6m0 10v-3m-3 3h.01M9 17h.01M9 14h.01M12 14h.01M15 11h.01M12 11h.01M9 11h.01M7 21h10a2 2 0 002-2V5a2 2 0 00-2-2H7a2 2 0 00-2 2v14a2 2 0 002 2z" strokeLinecap="round" strokeLinejoin="round"></path>
                            </svg>
                        </div>
                        <h1 className="text-white text-2xl font-black tracking-tight">Warung POS</h1>
                    </div>
                    {/* Content */}
                    <div className="relative z-10">
                        <h2 className="text-white text-5xl font-black leading-tight mb-6">
                            Streamline your business <br /> with ease.
                        </h2>
                        <p className="text-white/80 text-lg max-w-md leading-relaxed">
                            Join thousands of small businesses managing their sales, inventory, and growth with our modern point of sale solution.
                        </p>
                    </div>
                    {/* Footer Quote/Social */}
                    <div className="relative z-10 flex items-center gap-4">
                        <div className="w-12 h-12 rounded-full bg-white/20 flex items-center justify-center">
                            <svg className="h-6 w-6 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z"></path>
                            </svg>
                        </div>
                        <div className="text-white">
                            <p className="text-sm font-bold">Trusted by 5000+ vendors</p>
                            <p className="text-xs text-white/60">Across Southeast Asia</p>
                        </div>
                    </div>
                    {/* Abstract Graphic Element */}
                    <div className="absolute -bottom-24 -right-24 w-96 h-96 bg-white/10 rounded-full blur-3xl"></div>
                    <div className="absolute -top-24 -left-24 w-64 h-64 bg-black/10 rounded-full blur-3xl"></div>
                </div>

                {/* Right Side: Registration Form */}
                <div className="flex-1 flex flex-col justify-center items-center px-6 py-12 lg:px-24 bg-[#f8f6f6]">
                    <div className="w-full max-w-md space-y-8">
                        {/* Mobile Logo */}
                        <div className="lg:hidden flex items-center gap-3 justify-center mb-8">
                            <div className="p-2 rounded-xl bg-blue-600">
                                <svg className="w-6 h-6 text-white" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                                    <path d="M9 7h6m0 10v-3m-3 3h.01M9 17h.01M9 14h.01M12 14h.01M15 11h.01M12 11h.01M9 11h.01M7 21h10a2 2 0 002-2V5a2 2 0 00-2-2H7a2 2 0 00-2 2v14a2 2 0 002 2z" strokeLinecap="round" strokeLinejoin="round"></path>
                                </svg>
                            </div>
                            <h1 className="text-slate-900 text-xl font-black tracking-tight">Warung POS</h1>
                        </div>

                        <div className="text-center lg:text-left">
                            <h2 className="text-3xl font-black text-slate-900 tracking-tight">Buat akun usaha</h2>
                            <p className="mt-2 text-slate-600">Start your 14-day free trial. No credit card required.</p>
                        </div>

                        {error && <Alert type="error" text={error} />}

                        <form onSubmit={handleSubmit} className="mt-8 space-y-6">
                            <div className="space-y-5">
                                {/* Business Name Field */}
                                <div className="flex flex-col gap-2">
                                    <label className="text-sm font-semibold text-slate-700 ml-1" htmlFor="business-name">Nama Usaha</label>
                                    <div className="relative flex items-center">
                                        <div className="absolute left-4 pointer-events-none text-slate-400">
                                            <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                                                <path d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2"></path>
                                            </svg>
                                        </div>
                                        <input
                                            className="block w-full rounded-xl border-slate-200 bg-white py-4 pl-12 pr-4 text-slate-900 focus:border-blue-600 focus:ring-blue-600 focus:ring-1 sm:text-sm transition-all shadow-sm outline-none"
                                            id="business-name"
                                            maxLength={100}
                                            name="business_name"
                                            placeholder="mis. Kopi Senja"
                                            required
                                            type="text"
                                            value={businessName}
                                            onChange={(e) => setBusinessName(e.target.value)}
                                        />
                                    </div>
                                </div>
                                {/* Full Name Field */}
                                <div className="flex flex-col gap-2">
                                    <label className="text-sm font-semibold text-slate-700 ml-1" htmlFor="full-name">Nama Pemilik</label>
                                    <div className="relative flex items-center">
                                        <div className="absolute left-4 pointer-events-none text-slate-400">
                                            <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                                                <path d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2"></path>
                                            </svg>
                                        </div>
                                        <input
                                            className="block w-full rounded-xl border-slate-200 bg-white py-4 pl-12 pr-4 text-slate-900 focus:border-blue-600 focus:ring-blue-600 focus:ring-1 sm:text-sm transition-all shadow-sm outline-none"
                                            id="full-name"
                                            maxLength={100}
                                            name="full_name"
                                            placeholder="mis. Budi Santoso"
                                            required
                                            type="text"
                                            value={fullName}
                                            onChange={(e) => setFullName(e.target.value)}
                                        />
                                    </div>
                                </div>
                                {/* Email Field */}
                                <div className="flex flex-col gap-2">
                                    <label className="text-sm font-semibold text-slate-700 ml-1" htmlFor="email">Email</label>
                                    <div className="relative flex items-center">
                                        <div className="absolute left-4 pointer-events-none text-slate-400">
                                            <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                                                <path d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2"></path>
                                            </svg>
                                        </div>
                                        <input
                                            className="block w-full rounded-xl border-slate-200 bg-white py-4 pl-12 pr-4 text-slate-900 focus:border-blue-600 focus:ring-blue-600 focus:ring-1 sm:text-sm transition-all shadow-sm outline-none"
                                            id="email"
                                            maxLength={254}
                                            name="email"
                                            placeholder="budi@contoh.com"
                                            required
                                            type="email"
                                            value={email}
                                            onChange={(e) => setEmail(e.target.value)}
                                        />
                                    </div>
                                </div>
                                {/* Username Field */}
                                <div className="flex flex-col gap-2">
                                    <label className="text-sm font-semibold text-slate-700 ml-1" htmlFor="username">Username</label>
                                    <div className="relative flex items-center">
                                        <div className="absolute left-4 pointer-events-none text-slate-400">
                                            <span className="font-bold text-lg">@</span>
                                        </div>
                                        <input
                                            className="block w-full rounded-xl border-slate-200 bg-white py-4 pl-12 pr-4 text-slate-900 focus:border-blue-600 focus:ring-blue-600 focus:ring-1 sm:text-sm transition-all shadow-sm outline-none"
                                            id="username"
                                            maxLength={50}
                                            name="username"
                                            placeholder="budisantoso"
                                            required
                                            type="text"
                                            value={username}
                                            onChange={(e) => setUsername(e.target.value)}
                                        />
                                    </div>
                                </div>
                                {/* Passwords Grid */}
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                    <div className="flex flex-col gap-2">
                                        <label className="text-sm font-semibold text-slate-700 ml-1" htmlFor="password">Password</label>
                                        <div className="relative flex items-center">
                                            <div className="absolute left-4 pointer-events-none text-slate-400">
                                                <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                                                    <path d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2"></path>
                                                </svg>
                                            </div>
                                            <input
                                                className="block w-full rounded-xl border-slate-200 bg-white py-4 pl-12 pr-4 text-slate-900 focus:border-blue-600 focus:ring-blue-600 focus:ring-1 sm:text-sm transition-all shadow-sm outline-none"
                                                id="password"
                                                name="password"
                                                placeholder="••••••••"
                                                required
                                                type="password"
                                                value={password}
                                                onChange={(e) => setPassword(e.target.value)}
                                            />
                                        </div>
                                    </div>
                                    <div className="flex flex-col gap-2">
                                        <label className="text-sm font-semibold text-slate-700 ml-1" htmlFor="confirm-password">Ulangi Password</label>
                                        <div className="relative flex items-center">
                                            <div className="absolute left-4 pointer-events-none text-slate-400">
                                                <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                                                    <path d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2"></path>
                                                </svg>
                                            </div>
                                            <input
                                                className="block w-full rounded-xl border-slate-200 bg-white py-4 pl-12 pr-4 text-slate-900 focus:border-blue-600 focus:ring-blue-600 focus:ring-1 sm:text-sm transition-all shadow-sm outline-none"
                                                id="confirm-password"
                                                name="confirm_password"
                                                placeholder="••••••••"
                                                required
                                                type="password"
                                                value={confirmPassword}
                                                onChange={(e) => setConfirmPassword(e.target.value)}
                                            />
                                        </div>
                                    </div>
                                </div>
                            </div>

                            <div className="pt-2">
                                <button
                                    className="group relative flex w-full justify-center rounded-xl bg-blue-600 px-4 py-4 text-sm font-bold text-white hover:opacity-90 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:ring-offset-2 transition-all shadow-lg shadow-blue-500/25 disabled:opacity-50"
                                    type="submit"
                                    disabled={loading}
                                >
                                    {loading ? 'Memproses...' : 'Daftar Sekarang'}
                                    {!loading && (
                                        <svg className="ml-2 h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                                            <path d="M14 5l7 7m0 0l-7 7m7-7H3" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2"></path>
                                        </svg>
                                    )}
                                </button>
                            </div>
                        </form>

                        <p className="mt-10 text-center text-sm text-slate-600">
                            Sudah punya akun?
                            <Link className="font-bold text-blue-600 hover:underline ml-1" href="/login">Masuk</Link>
                        </p>
                    </div>

                    <div className="mt-16 flex gap-6 text-xs text-slate-400 uppercase tracking-widest font-bold">
                        <a className="hover:text-blue-600 transition-colors" href="#">Terms of Service</a>
                        <a className="hover:text-blue-600 transition-colors" href="#">Privacy Policy</a>
                    </div>
                </div>
            </div>
        </div>
    );
}
