
import React from 'react';
import { BrandingConfig } from '../types';

interface SidebarProps {
  activeTab: 'dashboard' | 'individual' | 'group' | 'village-profile' | 'group-profile' | 'dpl' | 'profile' | 'branding';
  setActiveTab: (tab: any) => void;
  userRole: 'student' | 'dpl';
  branding?: BrandingConfig;
}

const Sidebar: React.FC<SidebarProps> = ({ activeTab, setActiveTab, userRole, branding }) => {
  const navItems = [
    { id: 'dashboard', label: 'Dashboard', icon: 'M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6' },
    { id: 'individual', label: 'Jurnal Individu', icon: 'M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z' },
    { id: 'group', label: 'Jurnal Kelompok', icon: 'M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0' },
    { id: 'village-profile', label: 'Profil Desa', icon: 'M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4' },
    { id: 'group-profile', label: 'Profil Kelompok', icon: 'M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197' },
    { id: 'dpl', label: 'Dashboard DPL', icon: 'M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2' },
    { id: 'profile', label: 'Profil DPL', icon: 'M10 6H5a2 2 0 00-2 2v9a2 2 0 002 2h14a2 2 0 002-2V8a2 2 0 00-2-2h-5m-4 0V5a2 2 0 012-2h2a2 2 0 012 2v1m-4 0h4' },
    { id: 'branding', label: 'Branding', icon: 'M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z' },
  ];

  return (
    <aside className="w-64 bg-white/80 backdrop-blur-xl h-screen border-r border-slate-100 hidden md:flex flex-col sticky top-0 z-50">
      <div className="p-8 border-b border-slate-50">
        <div className="flex items-center gap-4">
          {branding?.logo ? (
            <img src={branding.logo} className="w-11 h-11 rounded-2xl object-cover shadow-lg" alt="Logo" />
          ) : (
            <div className="w-11 h-11 bg-emerald-600 rounded-2xl flex items-center justify-center text-white font-black shadow-lg shadow-emerald-100 text-lg">7</div>
          )}
          <div>
            <h1 className="font-black text-slate-800 leading-tight text-[10px] uppercase tracking-tighter">{branding?.siteName || 'PORTAL JURNAL'}</h1>
            <p className="text-[8px] text-slate-500 font-bold uppercase tracking-tight leading-tight">{branding?.campusName || 'Univ. Komputama Cilacap'}</p>
            <p className="text-[9px] text-emerald-600 font-black uppercase tracking-widest mt-0.5">{branding?.groupInfo || 'Kelompok 7'}</p>
          </div>
        </div>
      </div>
      
      <nav className="flex-1 p-6 space-y-1 overflow-y-auto scrollbar-hide">
        {navItems.map((item) => (
          <button
            key={item.id}
            onClick={() => setActiveTab(item.id as any)}
            className={`w-full flex items-center gap-3 px-5 py-4 rounded-2xl transition-all duration-300 ${
              activeTab === item.id 
              ? 'bg-slate-900 text-white font-black shadow-xl shadow-slate-200' 
              : 'text-slate-400 hover:bg-slate-50 hover:text-slate-900'
            }`}
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d={item.icon} />
            </svg>
            <span className="text-[11px] font-black uppercase tracking-widest">{item.label}</span>
          </button>
        ))}
      </nav>

      <div className="p-6">
        <div className="bg-emerald-50 rounded-2xl p-4 border border-emerald-100">
          <p className="text-[8px] text-emerald-400 font-black uppercase mb-1">Status Sistem</p>
          <div className="flex items-center gap-2">
             <div className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></div>
             <span className="text-[10px] font-black text-emerald-600 uppercase tracking-widest">Active Database</span>
          </div>
        </div>
      </div>
    </aside>
  );
};

export default Sidebar;
