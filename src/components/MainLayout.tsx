'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect } from 'react';
import { useStore } from '@/store/store';

interface MainLayoutProps {
  children: React.ReactNode;
}

const navItems = [
  { href: '/clusters', label: 'Кластеры', icon: 'M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10' },
  { href: '/map', label: 'Карта', icon: 'M9 20l-5.447-2.724A1 1 0 013 16.382V5.618a1 1 0 011.447-.894L9 7m0 13l6-3m-6 3V7m6 10l4.553 2.276A1 1 0 0021 18.382V7.618a1 1 0 00-.553-.894L15 4m0 13V4m0 0L9 7' },
  { href: '/models', label: 'Модели', icon: 'M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2' },
  { href: '/filters', label: 'Фильтры', icon: 'M3 4a1 1 0 011-1h16a1 1 0 011 1v2.586a1 1 0 01-.293.707l-6.414 6.414a1 1 0 00-.293.707V17l-4 4v-6.586a1 1 0 00-.293-.707L3.293 7.293A1 1 0 013 6.586V4z' },
  { href: '/result', label: 'Результат', icon: 'M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z' },
  { href: '/history', label: 'История', icon: 'M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z' },
];

export default function MainLayout({ children }: MainLayoutProps) {
  const pathname = usePathname();
  const { queries, filters, clusters, isLoading, loadData } = useStore();

  useEffect(() => {
    loadData();
  }, [loadData]);

  return (
    <div className="h-screen flex flex-col">
      {/* Header */}
      <header className="h-12 bg-[#1a1a1a] border-b border-white/5 flex items-center px-4">
        <Link href="/clusters" className="flex items-center gap-2 mr-6">
          <span className="text-lg tracking-wider font-black text-white" style={{ fontFamily: "'Orbitron', 'Rajdhani', system-ui, sans-serif", letterSpacing: '0.05em' }}>
            SLOVOLOV<span className="text-cyan-400">:</span><span className="text-cyan-400">PRO</span>
          </span>
        </Link>
        
        <nav className="flex gap-1">
          {navItems.map((item) => {
            const isActive = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs transition-all ${
                  isActive 
                    ? 'bg-blue-500/20 text-blue-400' 
                    : 'text-white/40 hover:text-white/70 hover:bg-white/5'
                }`}
              >
                <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path strokeLinecap="round" strokeLinejoin="round" d={item.icon}/>
                </svg>
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="flex-1" />
      </header>

      {/* Main Content */}
      <main className="flex-1 overflow-hidden bg-[#0d0d0d]">
        {children}
      </main>

      {/* Status Bar */}
      <footer className="h-6 bg-[#1a1a1a] border-t border-white/5 flex items-center px-4 text-[10px]">
        <div className="flex items-center gap-4 text-white/30">
          <span className="flex items-center gap-1">
            <span className="w-1.5 h-1.5 rounded-full bg-green-500"></span>
            Готово
          </span>
          <span>Кластеров: {clusters.length}</span>
          <span>Фильтров: {filters.length}</span>
        </div>
        <div className="flex-1" />
      </footer>
    </div>
  );
}
